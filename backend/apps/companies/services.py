"""Services for companies, company_split, person, participation, and effort_assignment."""

from collections.abc import Sequence
from datetime import date, timedelta
from decimal import Decimal
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.core.services import audit

from .exceptions import (
    CompanyDeletionError,
    CompanySplitValidationError,
    EffortRatioValidationError,
    ParentCompanyConstraintError,
    ParticipationKindError,
)
from .models import Company, CompanySplit, EffortAssignment, Participation, Person

ONE = Decimal("1.00000000")
ZERO = Decimal("0.00000000")


@transaction.atomic
def create_company(
    *,
    name: str,
    founded_on: date,
    company_type: str,
    sector: str = "",
    actor: Any = None,
    decision_ref: str = "",
) -> Company:
    """Create a parent or subsidiary company and record an audit log entry."""
    if (
        company_type == Company.CompanyType.PARENT
        and Company.objects.filter(type=Company.CompanyType.PARENT).exists()
    ):
        raise ParentCompanyConstraintError("لا يمكن إنشاء أكثر من شركة أم واحدة في المجموعة.")

    company = Company.objects.create(
        name=name,
        founded_on=founded_on,
        sector=sector,
        type=company_type,
        created_by=actor,
        updated_by=actor,
    )
    audit(
        actor=actor,
        action="create_company",
        obj=company,
        old=None,
        new={
            "name": company.name,
            "founded_on": company.founded_on.isoformat(),
            "sector": company.sector,
            "type": company.type,
        },
        reason="إنشاء شركة",
        decision_ref=decision_ref,
        effective_on=founded_on,
    )
    return company


@transaction.atomic
def archive_company(
    *,
    company: Company,
    actor: Any = None,
    reason: str = "أرشفة شركة",
    decision_ref: str = "",
) -> Company:
    """Archive/deactivate a company instead of deleting it."""
    old_active = company.is_active
    company.is_active = False
    company.archived_at = timezone.now()
    company.updated_by = actor
    company.save(update_fields=["is_active", "archived_at", "updated_by", "updated_at"])

    audit(
        actor=actor,
        action="archive_company",
        obj=company,
        old={"is_active": old_active},
        new={"is_active": False, "archived_at": company.archived_at.isoformat()},
        reason=reason,
        decision_ref=decision_ref,
        effective_on=company.archived_at.date(),
    )
    return company


@transaction.atomic
def delete_company(*, company: Company) -> None:
    """Delete a company only if it has no linked participations, splits, or effort assignments."""
    if company.effort_assignments.exists() or company.splits.exists():
        raise CompanyDeletionError(
            f"لا يجوز حذف الشركة '{company.name}' لارتباطها بمشاركات أو حصص؛ استعمل الأرشفة."
        )
    if company.type == Company.CompanyType.PARENT and Participation.objects.exists():
        raise CompanyDeletionError("لا يجوز حذف الشركة الأم لوجود مشاركات مرتبطة بها.")
    company.delete()


@transaction.atomic
def set_company_split(
    *,
    subsidiary: Company,
    effort_share: Decimal,
    money_share: Decimal,
    effective_from: date,
    decision_ref: str,
    actor: Any = None,
) -> CompanySplit:
    """Append a new effort/money split row for a subsidiary (effort_share + money_share == 1)."""
    if subsidiary.type != Company.CompanyType.SUBSIDIARY:
        raise CompanySplitValidationError(
            "حصة الجهد والمال تخص الشركات الفرعية فقط ولا تخص الشركة الأم."
        )

    effort_dec = Decimal(str(effort_share))
    money_dec = Decimal(str(money_share))
    if effort_dec < ZERO or money_dec < ZERO or (effort_dec + money_dec) != ONE:
        raise CompanySplitValidationError(
            f"مجموع حصة الجهد ({effort_dec}) وحصة المال ({money_dec}) يجب أن يساوي 1 تماماً."
        )

    split = CompanySplit.objects.create(
        subsidiary=subsidiary,
        effort_share=effort_dec,
        money_share=money_dec,
        effective_from=effective_from,
        decision_ref=decision_ref,
    )
    audit(
        actor=actor,
        action="set_company_split",
        obj=split,
        old=None,
        new={
            "subsidiary_id": subsidiary.pk,
            "effort_share": str(effort_dec),
            "money_share": str(money_dec),
            "effective_from": effective_from.isoformat(),
        },
        reason="تحديد حصة الجهد وحصة المال",
        decision_ref=decision_ref,
        effective_on=effective_from,
    )
    return split


@transaction.atomic
def create_person(
    *,
    full_name: str,
    phone: str = "",
    notes: str = "",
    actor: Any = None,
) -> Person:
    """Create a Person record and audit it."""
    person = Person.objects.create(
        full_name=full_name,
        phone=phone,
        notes=notes,
        created_by=actor,
        updated_by=actor,
    )
    audit(
        actor=actor,
        action="create_person",
        obj=person,
        old=None,
        new={"full_name": full_name, "phone": phone},
        reason="تسجيل شخص جديد",
        effective_on=timezone.now().date(),
    )
    return person


@transaction.atomic
def create_participation(
    *,
    person: Person,
    kind: str,
    started_on: date,
    ended_on: date | None = None,
    actor: Any = None,
    decision_ref: str = "",
) -> Participation:
    """Create a participation in the parent company.

    A person with dual roles (investor + effort partner) has a single participation
    of kind 'effort_and_money'. Duplicate active participations are rejected.
    """
    valid_kinds = {choice[0] for choice in Participation.Kind.choices}
    if kind not in valid_kinds:
        raise ParticipationKindError(f"نوع المشاركة غير صالح: {kind}")

    if (
        ended_on is None
        and Participation.objects.filter(person=person, ended_on__isnull=True).exists()
    ):
        raise ParticipationKindError(
            f"الشخص '{person.full_name}' لديه مشاركة نشطة بالفعل؛ "
            "الشخص ذو الصفتين له مشاركة واحدة من نوع 'effort_and_money'."
        )

    part = Participation.objects.create(
        person=person,
        kind=kind,
        started_on=started_on,
        ended_on=ended_on,
        created_by=actor,
        updated_by=actor,
    )
    audit(
        actor=actor,
        action="create_participation",
        obj=part,
        old=None,
        new={
            "person_id": person.pk,
            "kind": kind,
            "started_on": started_on.isoformat(),
            "ended_on": ended_on.isoformat() if ended_on else None,
        },
        reason="إنشاء مشاركة في الشركة الأم",
        decision_ref=decision_ref,
        effective_on=started_on,
    )
    return part


def validate_effort_ratios(
    subsidiary: Company,
    start_date: date | None = None,
    end_date: date | None = None,
) -> None:
    """Verify that the subsidiary has effort partners summing to 100% on every day.

    Raises EffortRatioValidationError if:
    - The subsidiary has no effort assignments at all.
    - Any day in the range has no active effort partner or the active ratios do not sum to 1 (100%).
    """
    if subsidiary.type != Company.CompanyType.SUBSIDIARY:
        raise EffortRatioValidationError("فحص نسب الجهد يخص الشركات الفرعية فقط.")

    rows = list(
        EffortAssignment.objects.filter(subsidiary=subsidiary).order_by("effective_from", "id")
    )
    if not rows:
        raise EffortRatioValidationError(f"الشركة الفرعية '{subsidiary.name}' ليس لها أي شريك جهد.")

    for row in rows:
        if row.participation.kind == Participation.Kind.MONEY_ONLY:
            raise ParticipationKindError(
                f"المشاركة #{row.participation_id} من نوع 'money_only' ولا يجوز تعيينها كشريك جهد."
            )

    earliest = min(r.effective_from for r in rows)
    latest_Candidates = [r.effective_from for r in rows] + [
        r.effective_to for r in rows if r.effective_to is not None
    ]
    latest = max(latest_Candidates)

    check_start = start_date if start_date is not None else earliest
    check_end = end_date if end_date is not None else max(latest, earliest)

    if check_start < earliest:
        raise EffortRatioValidationError(
            f"الشركة الفرعية '{subsidiary.name}' بلا شريك جهد في التاريخ {check_start.isoformat()} "
            f"(أول تعيين يبدأ في {earliest.isoformat()})."
        )

    current = check_start
    while current <= check_end:
        active_sum = sum(
            (
                r.effort_ratio
                for r in rows
                if r.effective_from <= current
                and (r.effective_to is None or current <= r.effective_to)
            ),
            ZERO,
        )
        if active_sum != ONE:
            raise EffortRatioValidationError(
                f"مجموع نسب شركاء الجهد في '{subsidiary.name}' ليوم {current.isoformat()} "
                f"يساوي {active_sum} بدلاً من 1.00000000 (100%)."
            )
        current += timedelta(days=1)


@transaction.atomic
def rebalance_effort_assignments(
    *,
    subsidiary: Company,
    effective_from: date,
    assignments: Sequence[tuple[Participation, Decimal]],
    decision_ref: str,
    actor: Any = None,
) -> list[EffortAssignment]:
    """Rebalance effort ratios for a subsidiary starting on effective_from in a single transaction.

    - Closes currently open assignments (effective_to = effective_from - 1 day).
    - Opens new assignment rows starting at effective_from.
    - Rejects money_only participations, empty assignments, duplicate participations,
      or any configuration that breaks the 100% daily invariant.
    """
    if subsidiary.type != Company.CompanyType.SUBSIDIARY:
        raise EffortRatioValidationError("تعيين شركاء الجهد يخص الشركات الفرعية فقط.")

    if not assignments:
        raise EffortRatioValidationError(
            f"لا يجوز ترك الشركة الفرعية '{subsidiary.name}' بدون شريك جهد."
        )

    seen_participations: set[int] = set()
    total_ratio = ZERO
    normalized: list[tuple[Participation, Decimal]] = []

    for part, ratio in assignments:
        if part.kind == Participation.Kind.MONEY_ONLY:
            raise ParticipationKindError(
                f"المشاركة #{part.pk} من نوع 'money_only' ولا يمكن أن تكون شريك جهد."
            )
        if part.pk in seen_participations:
            raise EffortRatioValidationError(
                f"تكرار المشاركة #{part.pk} في نفس عملية توزيع نسب الجهد."
            )
        seen_participations.add(part.pk)

        ratio_dec = Decimal(str(ratio))
        if ratio_dec <= ZERO or ratio_dec > ONE:
            raise EffortRatioValidationError(
                f"نسبة الجهد للمشاركة #{part.pk} يجب أن تكون بين 0 و 1 (القيمة: {ratio_dec})."
            )
        total_ratio += ratio_dec
        normalized.append((part, ratio_dec))

    if total_ratio != ONE:
        raise EffortRatioValidationError(
            f"مجموع نسب شركاء الجهد يجب أن يساوي 100% (1.00000000)، المجموع المدخل: {total_ratio}."
        )

    # Close existing open rows for this subsidiary
    open_rows = list(
        EffortAssignment.objects.select_for_update().filter(
            subsidiary=subsidiary,
            effective_to__isnull=True,
        )
    )
    close_date = effective_from - timedelta(days=1)
    for row in open_rows:
        if effective_from <= row.effective_from:
            raise EffortRatioValidationError(
                f"تاريخ السريان الجديد ({effective_from.isoformat()}) يجب أن يكون بعد "
                f"تاريخ السريان القائم ({row.effective_from.isoformat()})."
            )
        row.effective_to = close_date
        row._allow_close_effective_to = True  # type: ignore[attr-defined]
        row.save(update_fields=["effective_to"])

    created_rows: list[EffortAssignment] = []
    for part, ratio_dec in normalized:
        new_row = EffortAssignment.objects.create(
            participation=part,
            subsidiary=subsidiary,
            effort_ratio=ratio_dec,
            effective_from=effective_from,
            effective_to=None,
            decision_ref=decision_ref,
        )
        created_rows.append(new_row)

    # Validate daily continuity from earliest assignment through effective_from
    validate_effort_ratios(subsidiary=subsidiary, end_date=effective_from)

    audit(
        actor=actor,
        action="rebalance_effort_assignments",
        obj=subsidiary,
        old=[
            {
                "id": r.pk,
                "participation_id": r.participation_id,
                "effort_ratio": str(r.effort_ratio),
                "closed_at": close_date.isoformat(),
            }
            for r in open_rows
        ],
        new=[
            {
                "id": r.pk,
                "participation_id": r.participation_id,
                "effort_ratio": str(r.effort_ratio),
                "effective_from": effective_from.isoformat(),
            }
            for r in created_rows
        ],
        reason="تعيين / إعادة موازنة نسب شركاء الجهد",
        decision_ref=decision_ref,
        effective_on=effective_from,
    )
    return created_rows
