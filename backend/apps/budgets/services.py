"""Services for budgets, derived lines, submission reconciliation, and approval (DATA_MODEL.md §5)."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import timedelta
from decimal import Decimal
from typing import Any

from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from apps.assets.services import (
    generate_depreciation_entries_for_year,
    get_subsidiary_net_investments_by_category,
)
from apps.capital.services import (
    get_pool_weights_for_year,
    get_subsidiary_allocation_balance,
    record_loss_reduction,
)
from apps.companies.models import Company, Participation
from apps.core.exceptions import RuleNotFoundError
from apps.core.models import FiscalYear
from apps.core.services import audit, get_rule
from apps.loans.services import get_subsidiary_intercompany_balances
from calc.daily_split import InvestorWeight, compute_loss_distribution
from calc.results import CompanyResultCalculation, compute_company_result
from calc.rounding import round_money, round_ratio

from .exceptions import (
    BudgetApprovalSeparationError,
    BudgetLockedError,
    BudgetValidationError,
)
from .models import Budget, BudgetItem, BudgetLine, BudgetLineEdit, CompanyResult, GrantShare

ZERO = Decimal("0.00")

INVESTMENT_CATEGORY_TO_CODE: dict[str, str] = {
    "تهيئة المحلات": "inv_shop_fitout",
    "معدات النقل": "inv_transport_equip",
    "العتاد والتجهيزات": "inv_machinery_equip",
    "التجهيزات الاجتماعية": "inv_social_equip",
}

_UNPAID_ENTITLEMENTS_PROVIDER: Callable[[Company, FiscalYear], Decimal] | None = None


def register_unpaid_entitlements_provider(
    provider: Callable[[Company, FiscalYear], Decimal],
) -> None:
    """Register callback that computes derived unpaid entitlements for a subsidiary and year."""
    global _UNPAID_ENTITLEMENTS_PROVIDER
    _UNPAID_ENTITLEMENTS_PROVIDER = provider


def get_derived_unpaid_entitlements(subsidiary: Company, fiscal_year: FiscalYear) -> Decimal:
    """Return unpaid entitlements from prior years' distributions before withdraw deadline."""
    if _UNPAID_ENTITLEMENTS_PROVIDER is None:
        return ZERO
    return round_money(_UNPAID_ENTITLEMENTS_PROVIDER(subsidiary, fiscal_year))


@dataclass(frozen=True)
class BudgetTotals:
    """Computed totals and derived equation values for a budget."""

    total_assets: Decimal
    total_capital: Decimal
    total_debts: Decimal
    result_before_grants: Decimal
    grants: dict[str, Decimal]
    grants_total: Decimal
    net_result: Decimal
    result_type: str


def _is_admin_user(user: Any) -> bool:
    """Check whether `user` is the admin user."""
    if user is None:
        return False
    role = getattr(user, "role", None)
    if role == "admin":
        return True
    app_user = getattr(user, "app_user", None)
    if app_user is not None and getattr(app_user, "role", None) == "admin":
        return True
    return bool(getattr(user, "is_superuser", False) or getattr(user, "is_staff", False))


def _resolve_grant_rates(as_of: Any) -> tuple[dict[str, Decimal], int]:
    """Read grant rates from rule_set; default to 0 if not yet configured by admin."""
    mapping = {
        GrantShare.Category.STAFF: "grant_rate_staff",
        GrantShare.Category.CHARITY: "grant_rate_charity",
        GrantShare.Category.SADAQA: "grant_rate_sadaqa",
    }
    rates: dict[str, Decimal] = {}
    max_version = 1
    for cat, key in mapping.items():
        try:
            rule = get_rule(key, as_of)
            rates[cat] = Decimal(str(rule.value))
            max_version = max(max_version, rule.version)
        except RuleNotFoundError:
            rates[cat] = Decimal("0")
    return rates, max_version


@transaction.atomic
def refresh_derived_budget_lines(budget: Budget) -> CompanyResultCalculation:
    """Recompute and update all derived BudgetLine rows for a non-locked budget."""
    if budget.status in {Budget.Status.APPROVED, Budget.Status.SUPERSEDED}:
        raise BudgetLockedError("لا يمكن تحديث البنود المشتقة لميزانية معتمدة أو مستبدَلة.")

    sub = budget.subsidiary
    fy = budget.fiscal_year

    inv_by_cat = get_subsidiary_net_investments_by_category(
        subsidiary=sub,
        fiscal_year=fy,
    )
    derived_amounts: dict[str, Decimal] = {}
    for cat_ar, item_code in INVESTMENT_CATEGORY_TO_CODE.items():
        derived_amounts[item_code] = round_money(inv_by_cat.get(cat_ar, ZERO))

    loan_balances = get_subsidiary_intercompany_balances(
        subsidiary=sub,
        fiscal_year=fy,
    )
    derived_amounts["rec_other_units"] = loan_balances.receivables_from_other_units
    derived_amounts["debts_other_units"] = loan_balances.debts_to_other_units

    allocated_cap = get_subsidiary_allocation_balance(sub, as_of=fy.end_date)
    derived_amounts["partners_capital"] = allocated_cap

    derived_amounts["debts_misc_derived"] = get_derived_unpaid_entitlements(sub, fy)

    for code, amt in derived_amounts.items():
        BudgetLine.objects.filter(budget=budget, item_id=code).update(
            amount=amt,
            source=BudgetLine.Source.DERIVED,
        )

    lines = list(budget.lines.select_related("item").all())
    total_assets = sum(
        (line.amount for line in lines if line.item.section == BudgetItem.Section.ASSET),
        ZERO,
    )
    total_capital = sum(
        (line.amount for line in lines if line.item.group_code == "capital"),
        ZERO,
    )
    total_debts = sum(
        (line.amount for line in lines if line.item.group_code == "debts"),
        ZERO,
    )

    grant_rates, _ = _resolve_grant_rates(fy.end_date)
    calc = compute_company_result(
        total_assets=total_assets,
        total_capital=total_capital,
        total_debts=total_debts,
        grant_rates=grant_rates,
    )

    result_lines = {
        "result_before_grants": calc.result_before_grants,
        "grant_staff": calc.grants.get(GrantShare.Category.STAFF, ZERO),
        "grant_charity": calc.grants.get(GrantShare.Category.CHARITY, ZERO),
        "grant_sadaqa": calc.grants.get(GrantShare.Category.SADAQA, ZERO),
        "net_result": calc.net_result,
    }
    for code, amt in result_lines.items():
        BudgetLine.objects.filter(budget=budget, item_id=code).update(
            amount=amt,
            source=BudgetLine.Source.DERIVED,
        )

    return calc


def compute_budget_totals(*, budget: Budget) -> BudgetTotals:
    """Return current budget totals (refreshing derived lines if draft/submitted)."""
    if budget.status in {Budget.Status.DRAFT, Budget.Status.SUBMITTED}:
        calc = refresh_derived_budget_lines(budget)
        return BudgetTotals(
            total_assets=calc.total_assets,
            total_capital=calc.total_capital,
            total_debts=calc.total_debts,
            result_before_grants=calc.result_before_grants,
            grants=calc.grants,
            grants_total=calc.grants_total,
            net_result=calc.net_result,
            result_type=calc.result_type,
        )

    lines = list(budget.lines.select_related("item").all())
    by_code = {line.item_id: line.amount for line in lines}
    total_assets = sum(
        (line.amount for line in lines if line.item.section == BudgetItem.Section.ASSET),
        ZERO,
    )
    total_capital = sum(
        (line.amount for line in lines if line.item.group_code == "capital"),
        ZERO,
    )
    total_debts = sum(
        (line.amount for line in lines if line.item.group_code == "debts"),
        ZERO,
    )
    rbg = by_code.get("result_before_grants", ZERO)
    grants = {
        "staff": by_code.get("grant_staff", ZERO),
        "charity": by_code.get("grant_charity", ZERO),
        "sadaqa": by_code.get("grant_sadaqa", ZERO),
    }
    grants_total = sum(grants.values(), ZERO)
    net = by_code.get("net_result", ZERO)
    r_type = "profit" if net > ZERO else ("loss" if net < ZERO else "zero")

    return BudgetTotals(
        total_assets=round_money(total_assets),
        total_capital=round_money(total_capital),
        total_debts=round_money(total_debts),
        result_before_grants=round_money(rbg),
        grants=grants,
        grants_total=round_money(grants_total),
        net_result=round_money(net),
        result_type=r_type,
    )


@transaction.atomic
def create_budget(
    *,
    subsidiary: Company,
    fiscal_year: FiscalYear,
    kind: str = Budget.Kind.ORIGINAL,
    supersedes: Budget | None = None,
    correction_reason: str = "",
    actor: Any = None,
    decision_ref: str = "",
) -> Budget:
    """Create a draft budget for a subsidiary and initialize all catalog lines."""
    if subsidiary.type != Company.CompanyType.SUBSIDIARY:
        raise BudgetValidationError(
            "الميزانيات تخص الشركات الفرعية فقط؛ الشركة الأم ليس لها ميزانية."
        )

    if kind == Budget.Kind.ORIGINAL:
        if (
            Budget.objects.filter(
                subsidiary=subsidiary,
                fiscal_year=fiscal_year,
                kind=Budget.Kind.ORIGINAL,
            )
            .exclude(status=Budget.Status.SUPERSEDED)
            .exists()
        ):
            raise BudgetValidationError(
                f"توجد ميزانية أصلية بالفعل للفرعية '{subsidiary.name}' عن سنة {fiscal_year.label}."
            )
        next_version = 1
    elif kind == Budget.Kind.CORRECTION:
        if supersedes is None or supersedes.status != Budget.Status.APPROVED:
            raise BudgetValidationError("النسخة التصحيحية يجب أن تستند إلى ميزانية معتمدة.")
        if not correction_reason or not correction_reason.strip():
            raise BudgetValidationError("سبب إصدار النسخة التصحيحية إلزامي.")
        max_ver = (
            Budget.objects.filter(
                subsidiary=subsidiary,
                fiscal_year=fiscal_year,
            ).aggregate(m=Max("version"))["m"]
            or 1
        )
        next_version = max_ver + 1
    else:
        raise BudgetValidationError(f"نوع الميزانية غير صالح: {kind}")

    budget = Budget.objects.create(
        subsidiary=subsidiary,
        fiscal_year=fiscal_year,
        version=next_version,
        kind=kind,
        status=Budget.Status.DRAFT,
        supersedes=supersedes,
        correction_reason=correction_reason.strip(),
        created_by=actor,
        updated_by=actor,
    )

    prev_manual: dict[str, Decimal] = {}
    if supersedes is not None:
        prev_manual = {
            line.item_id: line.amount
            for line in supersedes.lines.filter(source=BudgetLine.Source.MANUAL)
        }

    items = list(BudgetItem.objects.all().order_by("sort_order"))
    for item in items:
        source = BudgetLine.Source.DERIVED if item.is_derived else BudgetLine.Source.MANUAL
        initial_amt = ZERO if item.is_derived else prev_manual.get(item.code, ZERO)
        BudgetLine.objects.create(
            budget=budget,
            item=item,
            amount=initial_amt,
            source=source,
            last_edited_by=actor if not item.is_derived else None,
        )

    refresh_derived_budget_lines(budget)

    audit(
        actor=actor,
        action="create_budget",
        obj=budget,
        old=None,
        new={
            "subsidiary_id": subsidiary.pk,
            "fiscal_year": fiscal_year.label,
            "version": next_version,
            "kind": kind,
            "supersedes_id": supersedes.pk if supersedes else None,
            "correction_reason": budget.correction_reason,
        },
        reason=budget.correction_reason or "إنشاء مسودة ميزانية",
        decision_ref=decision_ref,
        effective_on=fiscal_year.end_date,
    )
    return budget


@transaction.atomic
def update_manual_budget_line(
    *,
    budget: Budget,
    item_code: str,
    new_amount: Decimal,
    actor: Any = None,
) -> BudgetLine:
    """Update a manual budget line, record BudgetLineEdit 🔒, and refresh derived lines."""
    if budget.status in {Budget.Status.APPROVED, Budget.Status.SUPERSEDED}:
        raise BudgetLockedError("لا يجوز تعديل بنود ميزانية معتمدة أو مستبدَلة.")

    line = (
        BudgetLine.objects.select_for_update()
        .select_related("item")
        .filter(budget=budget, item_id=item_code)
        .first()
    )
    if line is None:
        raise BudgetValidationError(f"بند الميزانية '{item_code}' غير موجود.")
    if line.item.is_derived:
        raise BudgetValidationError(
            f"البند '{line.item.name_ar}' بند مشتق يُحسب تلقائياً ولا يُدخل يدوياً."
        )

    amt_dec = round_money(Decimal(str(new_amount)))
    if amt_dec < ZERO:
        raise BudgetValidationError("قيمة بند الميزانية اليدوي لا يجوز أن تكون سالبة.")

    old_amt = line.amount
    line.amount = amt_dec
    line.last_edited_by = actor
    line.save(update_fields=["amount", "last_edited_by"])

    edit_entry = BudgetLineEdit.objects.create(
        budget_line=line,
        old_amount=old_amt,
        new_amount=amt_dec,
        edited_by=actor,
    )

    budget.updated_by = actor
    budget.save(update_fields=["updated_by", "updated_at"])

    refresh_derived_budget_lines(budget)

    audit(
        actor=actor,
        action="update_budget_line",
        obj=edit_entry,
        old={"item_code": item_code, "amount": str(old_amt)},
        new={"item_code": item_code, "amount": str(amt_dec)},
        reason=f"تعديل بند ميزانية: {line.item.name_ar}",
        effective_on=budget.fiscal_year.end_date,
    )
    return line


@transaction.atomic
def submit_budget(
    *,
    budget: Budget,
    actor: Any = None,
) -> Budget:
    """Transition budget from draft to submitted and compute reconciliation with prior year."""
    if budget.status != Budget.Status.DRAFT:
        raise BudgetValidationError("لا يمكن تقديم ميزانية ليست في حالة مسودة.")

    calc = refresh_derived_budget_lines(budget)

    prior_result_obj = (
        CompanyResult.objects.filter(
            budget__subsidiary=budget.subsidiary,
            budget__fiscal_year__end_date__lt=budget.fiscal_year.start_date,
            budget__status=Budget.Status.APPROVED,
        )
        .order_by("-budget__fiscal_year__end_date", "-budget__version")
        .first()
    )

    threshold_rule = get_rule("reconciliation_threshold", budget.fiscal_year.end_date)
    threshold = Decimal(str(threshold_rule.value))

    prev_result: Decimal | None = None
    diff_ratio: Decimal | None = None
    needs_review = False

    if prior_result_obj is not None:
        prev_result = prior_result_obj.result_before_grants
        if prev_result != ZERO:
            raw_ratio = abs(calc.result_before_grants - prev_result) / abs(prev_result)
            diff_ratio = round_ratio(raw_ratio)
            if diff_ratio > threshold:
                needs_review = True
        elif calc.result_before_grants != ZERO:
            needs_review = True

    now = timezone.now()
    budget.status = Budget.Status.SUBMITTED
    budget.prev_result = prev_result
    budget.diff_ratio = diff_ratio
    budget.needs_review = needs_review
    budget.submitted_by = actor
    budget.submitted_at = now
    budget.updated_by = actor
    budget.save(
        update_fields=[
            "status",
            "prev_result",
            "diff_ratio",
            "needs_review",
            "submitted_by",
            "submitted_at",
            "updated_by",
            "updated_at",
        ]
    )

    audit(
        actor=actor,
        action="submit_budget",
        obj=budget,
        old={"status": Budget.Status.DRAFT},
        new={
            "status": Budget.Status.SUBMITTED,
            "result_before_grants": str(calc.result_before_grants),
            "prev_result": str(prev_result) if prev_result is not None else None,
            "diff_ratio": str(diff_ratio) if diff_ratio is not None else None,
            "needs_review": needs_review,
        },
        reason="تقديم الميزانية للاعتماد",
        effective_on=budget.fiscal_year.end_date,
    )
    return budget


@transaction.atomic
def approve_budget(
    *,
    budget: Budget,
    actor: Any,
    decision_ref: str = "",
) -> Budget:
    """Approve a submitted budget in a single transaction (WORKFLOWS.md W4)."""
    locked_budget = Budget.objects.select_for_update().get(pk=budget.pk)
    if locked_budget.status != Budget.Status.SUBMITTED:
        raise BudgetValidationError("لا يمكن اعتماد ميزانية لم تُقدَّم للاعتماد بعد.")

    is_admin = _is_admin_user(actor)
    if not is_admin:
        actor_id = getattr(actor, "pk", None)
        edited_by_actor = BudgetLineEdit.objects.filter(
            budget_line__budget=locked_budget,
            edited_by_id=actor_id,
        ).exists()
        if (
            locked_budget.created_by_id == actor_id
            or locked_budget.submitted_by_id == actor_id
            or edited_by_actor
        ):
            raise BudgetApprovalSeparationError(
                "قاعدة الفصل: لا يجوز لشريك الجهد اعتماد ميزانية أنشأها أو عدّل أي بند فيها."
            )
        raise BudgetApprovalSeparationError("اعتماد الميزانيات محصور بمستخدم admin فقط.")

    calc = refresh_derived_budget_lines(locked_budget)

    if calc.total_assets != round_money(
        calc.total_capital + calc.total_debts + calc.result_before_grants
    ):
        raise BudgetValidationError("معادلة توازن الميزانية غير متحققة.")

    generate_depreciation_entries_for_year(
        subsidiary=locked_budget.subsidiary,
        fiscal_year=locked_budget.fiscal_year,
        budget_id=locked_budget.pk,
        actor=actor,
    )

    grant_rates, rule_version = _resolve_grant_rates(locked_budget.fiscal_year.end_date)
    comp_result = CompanyResult.objects.create(
        budget=locked_budget,
        result_before_grants=calc.result_before_grants,
        grants_total=calc.grants_total,
        net_result=calc.net_result,
        result_type=calc.result_type,
        status="approved",
        rule_set_version=rule_version,
        created_by=actor,
        updated_by=actor,
    )

    if calc.result_before_grants > ZERO:
        for category, amt in calc.grants.items():
            rate = grant_rates.get(category, Decimal("0"))
            if amt > ZERO or rate > Decimal("0"):
                GrantShare.objects.create(
                    result=comp_result,
                    category=category,
                    rate=rate,
                    amount=amt,
                )

    if (
        calc.result_type == CompanyResult.ResultType.LOSS
        and locked_budget.kind == Budget.Kind.ORIGINAL
    ):
        fy = locked_budget.fiscal_year
        next_year_start = fy.end_date + timedelta(days=1)
        weights = get_pool_weights_for_year(
            year_start=fy.start_date,
            year_end=fy.end_date,
        )
        investor_weights = [
            InvestorWeight(participation_id=pid, weighted_capital=w)
            for pid, w in weights.weighted_amounts.items()
            if w > ZERO
        ]
        loss_dist = compute_loss_distribution(
            net_loss=calc.net_result,
            investor_weights=investor_weights,
        )
        part_map = {
            p.pk: p
            for p in Participation.objects.filter(pk__in=loss_dist.loss_shares.keys())
        }
        reductions = [
            (part_map[pid], abs(share))
            for pid, share in loss_dist.loss_shares.items()
            if abs(share) > ZERO
        ]
        record_loss_reduction(
            subsidiary=locked_budget.subsidiary,
            effective_on=next_year_start,
            investor_reductions=reductions,
            total_loss=abs(calc.net_result),
            decision_ref=decision_ref or f"BUDGET-LOSS-{locked_budget.pk}",
            performed_by=actor,
            note=f"تخفيض تلقائي بسبب خسارة ميزانية {locked_budget.subsidiary.name} لسنة {fy.label}",
        )

    now = timezone.now()
    locked_budget.status = Budget.Status.APPROVED
    locked_budget.approved_by = actor
    locked_budget.approved_at = now
    locked_budget.updated_by = actor
    locked_budget.save(
        update_fields=[
            "status",
            "approved_by",
            "approved_at",
            "updated_by",
            "updated_at",
        ]
    )

    # Sync the passed-in budget instance in memory
    budget.status = locked_budget.status
    budget.approved_by = locked_budget.approved_by
    budget.approved_at = locked_budget.approved_at
    budget.updated_by = locked_budget.updated_by
    budget.updated_at = locked_budget.updated_at

    audit(
        actor=actor,
        action="approve_budget",
        obj=locked_budget,
        old={"status": Budget.Status.SUBMITTED},
        new={
            "status": Budget.Status.APPROVED,
            "result_before_grants": str(calc.result_before_grants),
            "grants_total": str(calc.grants_total),
            "net_result": str(calc.net_result),
            "result_type": calc.result_type,
        },
        reason="اعتماد الميزانية الختامية والنتيجة",
        decision_ref=decision_ref,
        effective_on=locked_budget.fiscal_year.end_date,
    )
    return locked_budget
