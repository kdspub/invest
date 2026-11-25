"""Capital services and derived balance queries (DATA_MODEL.md §4 & spec.md §6)."""

from collections.abc import Sequence
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.companies.models import Company, Participation
from apps.core.services import audit
from calc.rounding import round_money
from calc.time_weight import CapitalMovementItem, PoolWeightResult, compute_pool_weights

from .exceptions import CapitalBalanceViolationError, CapitalValidationError
from .models import (
    AllocationMovement,
    CapitalMovement,
    CapitalOperation,
    allow_capital_writes,
)

ZERO = Decimal("0.00")


def _validate_subsidiary(company: Company) -> None:
    if company.type != Company.CompanyType.SUBSIDIARY:
        raise CapitalValidationError(
            f"الشركة '{company.name}' ليست شركة فرعية؛ التخصيص يكون للشركات الفرعية فقط."
        )


def _validate_money_participation(participation: Participation) -> None:
    if participation.kind == Participation.Kind.EFFORT_ONLY:
        raise CapitalValidationError(
            f"المشاركة #{participation.pk} من نوع 'effort_only' ولا يجوز تسجيل حركة رأسمالية لها."
        )


def get_pool_balance(*, as_of: date | None = None) -> Decimal:
    """Return derived total capital pool balance in the parent company up to `as_of`."""
    qs = CapitalMovement.objects.all()
    if as_of is not None:
        qs = qs.filter(effective_on__lte=as_of)
    total = qs.aggregate(s=Sum("amount"))["s"] or ZERO
    return round_money(total)


def get_total_allocated_balance(*, as_of: date | None = None) -> Decimal:
    """Return derived total allocated capital across all subsidiaries up to `as_of`."""
    qs = AllocationMovement.objects.all()
    if as_of is not None:
        qs = qs.filter(effective_on__lte=as_of)
    total = qs.aggregate(s=Sum("amount"))["s"] or ZERO
    return round_money(total)


def get_participant_balance(
    participation: Participation,
    *,
    as_of: date | None = None,
) -> Decimal:
    """Return derived capital balance for a single participation up to `as_of`."""
    qs = CapitalMovement.objects.filter(participation=participation)
    if as_of is not None:
        qs = qs.filter(effective_on__lte=as_of)
    total = qs.aggregate(s=Sum("amount"))["s"] or ZERO
    return round_money(total)


def get_subsidiary_allocation_balance(
    subsidiary: Company,
    *,
    as_of: date | None = None,
) -> Decimal:
    """Return derived allocated capital balance for a single subsidiary up to `as_of`."""
    _validate_subsidiary(subsidiary)
    qs = AllocationMovement.objects.filter(subsidiary=subsidiary)
    if as_of is not None:
        qs = qs.filter(effective_on__lte=as_of)
    total = qs.aggregate(s=Sum("amount"))["s"] or ZERO
    return round_money(total)


def get_pool_weights_for_year(
    *,
    year_start: date,
    year_end: date,
) -> PoolWeightResult:
    """Compute time-weighted capital and pool ratios for [year_start, year_end]."""
    rows = CapitalMovement.objects.filter(effective_on__lte=year_end).order_by(
        "effective_on", "id"
    )
    items = [
        CapitalMovementItem(
            participation_id=r.participation_id,
            amount=r.amount,
            effective_on=r.effective_on,
        )
        for r in rows
    ]
    return compute_pool_weights(
        movements=items,
        year_start=year_start,
        year_end=year_end,
    )


def verify_capital_balance(*, operation: CapitalOperation | None = None) -> None:
    """Verify sum(allocation_movement) == sum(capital_movement) globally and for `operation`."""
    if operation is not None:
        op_cap = operation.capital_movements.aggregate(s=Sum("amount"))["s"] or ZERO
        op_alloc = operation.allocation_movements.aggregate(s=Sum("amount"))["s"] or ZERO
        if round_money(op_cap) != round_money(op_alloc):
            raise CapitalBalanceViolationError(
                f"العملية الرأسمالية #{operation.pk} غير متوازنة: "
                f"حركات الأم ({op_cap}) ≠ تخصيصات الفرعيات ({op_alloc})."
            )

    pool_total = get_pool_balance()
    alloc_total = get_total_allocated_balance()
    if pool_total != alloc_total:
        raise CapitalBalanceViolationError(
            f"انكسر توازن رأس المال العام: مجموع الأم ({pool_total}) "
            f"≠ مجموع التخصيصات ({alloc_total})."
        )


def _execute_capital_operation(
    *,
    kind: str,
    effective_on: date,
    decision_ref: str,
    capital_lines: Sequence[tuple[Participation, Decimal, int | None]],
    allocation_lines: Sequence[tuple[Company, Decimal]],
    performed_by: Any = None,
    note: str = "",
    entered_at: datetime | None = None,
) -> CapitalOperation:
    """Internal atomic executor creating CapitalOperation + movements + audit_log."""
    with transaction.atomic(), allow_capital_writes():
        op_kwargs: dict[str, Any] = {
            "kind": kind,
            "effective_on": effective_on,
            "decision_ref": decision_ref,
            "performed_by": performed_by,
            "note": note,
        }
        if entered_at is not None:
            op_kwargs["entered_at"] = entered_at

        op = CapitalOperation.objects.create(**op_kwargs)

        created_cap: list[CapitalMovement] = []
        for part, amt, source_ent_id in capital_lines:
            _validate_money_participation(part)
            amt_dec = round_money(Decimal(str(amt)))
            if amt_dec == ZERO:
                raise CapitalValidationError("قيمة الحركة الرأسمالية لا يجوز أن تساوي صفراً.")
            cm = CapitalMovement.objects.create(
                operation=op,
                participation=part,
                amount=amt_dec,
                effective_on=effective_on,
                source_entitlement_id=source_ent_id,
            )
            created_cap.append(cm)

        created_alloc: list[AllocationMovement] = []
        for sub, amt in allocation_lines:
            _validate_subsidiary(sub)
            amt_dec = round_money(Decimal(str(amt)))
            if amt_dec == ZERO:
                raise CapitalValidationError("قيمة حركة التخصيص لا يجوز أن تساوي صفراً.")
            am = AllocationMovement.objects.create(
                operation=op,
                subsidiary=sub,
                amount=amt_dec,
                effective_on=effective_on,
            )
            created_alloc.append(am)

        verify_capital_balance(operation=op)

        audit(
            actor=performed_by,
            action=f"capital_{kind}",
            obj=op,
            old=None,
            new={
                "kind": kind,
                "effective_on": effective_on.isoformat(),
                "entered_at": op.entered_at.isoformat(),
                "capital_movements": [
                    {
                        "id": c.pk,
                        "participation_id": c.participation_id,
                        "amount": str(c.amount),
                        "source_entitlement_id": c.source_entitlement_id,
                    }
                    for c in created_cap
                ],
                "allocation_movements": [
                    {
                        "id": a.pk,
                        "subsidiary_id": a.subsidiary_id,
                        "amount": str(a.amount),
                    }
                    for a in created_alloc
                ],
            },
            reason=note or f"عملية رأسمالية ({kind})",
            decision_ref=decision_ref,
            effective_on=effective_on,
        )
        return op


def add_capital(
    *,
    participation: Participation,
    amount: Decimal,
    effective_on: date,
    allocations: Sequence[tuple[Company, Decimal]],
    decision_ref: str,
    performed_by: Any = None,
    note: str = "",
    kind: str = CapitalOperation.Kind.ADDITION,
) -> CapitalOperation:
    """Record a capital addition in the parent company with matching subsidiary allocations."""
    amt_dec = round_money(Decimal(str(amount)))
    if amt_dec <= ZERO:
        raise CapitalValidationError("مبلغ الإضافة الرأسمالية يجب أن يكون موجباً.")
    if not allocations:
        raise CapitalBalanceViolationError(
            "لا تُقبل إضافة رأس مال في الشركة الأم بدون تخصيص مقابل للشركات الفرعية."
        )
    for _, sub_amt in allocations:
        if round_money(Decimal(str(sub_amt))) <= ZERO:
            raise CapitalValidationError("مبلغ التخصيص في عملية الإضافة يجب أن يكون موجباً.")

    return _execute_capital_operation(
        kind=kind,
        effective_on=effective_on,
        decision_ref=decision_ref,
        capital_lines=[(participation, amt_dec, None)],
        allocation_lines=allocations,
        performed_by=performed_by,
        note=note,
    )


def withdraw_capital(
    *,
    participation: Participation,
    amount: Decimal,
    from_subsidiary: Company,
    effective_on: date,
    decision_ref: str,
    performed_by: Any = None,
    note: str = "",
    kind: str = CapitalOperation.Kind.WITHDRAWAL,
) -> CapitalOperation:
    """Record a capital withdrawal from the parent pool and reduce chosen subsidiary allocation."""
    amt_dec = round_money(Decimal(str(amount)))
    if amt_dec <= ZERO:
        raise CapitalValidationError("مبلغ السحب يجب أن يكون موجباً (يُسجَّل سالباً تلقائياً).")

    current_part_balance = get_participant_balance(participation, as_of=effective_on)
    if amt_dec > current_part_balance:
        raise CapitalValidationError(
            f"مبلغ السحب ({amt_dec}) يتجاوز رصيد المشارك ({current_part_balance})."
        )

    current_sub_balance = get_subsidiary_allocation_balance(from_subsidiary, as_of=effective_on)
    if amt_dec > current_sub_balance:
        raise CapitalValidationError(
            f"مبلغ السحب ({amt_dec}) يتجاوز رأس المال المخصص للفرعية "
            f"'{from_subsidiary.name}' ({current_sub_balance})."
        )

    return _execute_capital_operation(
        kind=kind,
        effective_on=effective_on,
        decision_ref=decision_ref,
        capital_lines=[(participation, -amt_dec, None)],
        allocation_lines=[(from_subsidiary, -amt_dec)],
        performed_by=performed_by,
        note=note,
    )


def reallocate(
    *,
    from_subsidiary: Company,
    to_subsidiary: Company,
    amount: Decimal,
    effective_on: date,
    decision_ref: str,
    performed_by: Any = None,
    note: str = "",
) -> CapitalOperation:
    """Reallocate capital between two subsidiaries (no parent movement, two allocation lines)."""
    _validate_subsidiary(from_subsidiary)
    _validate_subsidiary(to_subsidiary)
    if from_subsidiary.pk == to_subsidiary.pk:
        raise CapitalValidationError("لا يمكن إعادة التخصيص من الشركة الفرعية إلى نفسها.")

    amt_dec = round_money(Decimal(str(amount)))
    if amt_dec <= ZERO:
        raise CapitalValidationError("مبلغ إعادة التخصيص يجب أن يكون موجباً.")

    current_source_balance = get_subsidiary_allocation_balance(from_subsidiary, as_of=effective_on)
    if amt_dec > current_source_balance:
        raise CapitalValidationError(
            f"مبلغ إعادة التخصيص ({amt_dec}) يتجاوز تخصيص الفرعية المصدر "
            f"'{from_subsidiary.name}' ({current_source_balance})."
        )

    return _execute_capital_operation(
        kind=CapitalOperation.Kind.REALLOCATION,
        effective_on=effective_on,
        decision_ref=decision_ref,
        capital_lines=[],
        allocation_lines=[
            (from_subsidiary, -amt_dec),
            (to_subsidiary, amt_dec),
        ],
        performed_by=performed_by,
        note=note,
    )


def record_loss_reduction(
    *,
    subsidiary: Company,
    effective_on: date,
    investor_reductions: Sequence[tuple[Participation, Decimal]],
    total_loss: Decimal,
    decision_ref: str,
    performed_by: Any = None,
    note: str = "",
) -> CapitalOperation:
    """Record automatic loss reduction on investors and matching reduction on the subsidiary."""
    loss_abs = abs(round_money(Decimal(str(total_loss))))
    if loss_abs <= ZERO:
        raise CapitalValidationError("مبلغ الخسارة لتخفيض رأس المال يجب أن يكون أكبر من الصفر.")
    if not investor_reductions:
        raise CapitalBalanceViolationError("تخفيض الخسارة يتطلب تحديد أنصبة المستثمرين.")

    cap_lines: list[tuple[Participation, Decimal, int | None]] = []
    for part, share in investor_reductions:
        share_abs = abs(round_money(Decimal(str(share))))
        if share_abs > ZERO:
            cap_lines.append((part, -share_abs, None))

    return _execute_capital_operation(
        kind=CapitalOperation.Kind.LOSS_REDUCTION,
        effective_on=effective_on,
        decision_ref=decision_ref,
        capital_lines=cap_lines,
        allocation_lines=[(subsidiary, -loss_abs)],
        performed_by=performed_by,
        note=note,
    )


def record_profit_reinvest(
    *,
    participation: Participation,
    amount: Decimal,
    source_subsidiary: Company,
    effective_on: date,
    decision_ref: str,
    source_entitlement_id: int | None = None,
    performed_by: Any = None,
    note: str = "",
    entered_at: datetime | None = None,
) -> CapitalOperation:
    """Record profit reinvestment in parent and allocate it to the profit-generating subsidiary."""
    amt_dec = round_money(Decimal(str(amount)))
    if amt_dec <= ZERO:
        raise CapitalValidationError("مبلغ إعادة ضخ الأرباح يجب أن يكون موجباً.")

    return _execute_capital_operation(
        kind=CapitalOperation.Kind.PROFIT_REINVEST,
        effective_on=effective_on,
        decision_ref=decision_ref,
        capital_lines=[(participation, amt_dec, source_entitlement_id)],
        allocation_lines=[(source_subsidiary, amt_dec)],
        performed_by=performed_by,
        note=note,
        entered_at=entered_at or timezone.now(),
    )


def opening_balance(
    *,
    effective_on: date,
    capital_lines: Sequence[tuple[Participation, Decimal]],
    allocation_lines: Sequence[tuple[Company, Decimal]],
    decision_ref: str,
    performed_by: Any = None,
    note: str = "",
) -> CapitalOperation:
    """Record opening balances (e.g. 1/1/2026 migration) as a single balanced operation."""
    if not capital_lines or not allocation_lines:
        raise CapitalBalanceViolationError(
            "الرصيد الافتتاحي يتطلب حركات رأس مال في الأم وتخصيصات مقابلة للفرعيات."
        )

    cap_with_source = [(part, amt, None) for part, amt in capital_lines]
    return _execute_capital_operation(
        kind=CapitalOperation.Kind.OPENING_BALANCE,
        effective_on=effective_on,
        decision_ref=decision_ref,
        capital_lines=cap_with_source,
        allocation_lines=allocation_lines,
        performed_by=performed_by,
        note=note,
    )
