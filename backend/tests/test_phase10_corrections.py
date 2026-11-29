"""Phase 10 tests: post-approval budget corrections, diff entitlements, and corrective zakat."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model

from apps.budgets.models import Budget, BudgetLine
from apps.budgets.services import (
    approve_budget,
    create_budget,
    submit_budget,
    update_manual_budget_line,
)
from apps.capital.services import opening_balance
from apps.companies.models import Company, Participation
from apps.companies.services import (
    create_company,
    create_participation,
    create_person,
    rebalance_effort_assignments,
    set_company_split,
)
from apps.core.services import create_fiscal_year, set_rule
from apps.distributions.models import Distribution, Entitlement
from apps.distributions.services import (
    approve_distribution,
    compute_withdraw_deadline_for_entitlement,
    prepare_distribution,
    record_payment,
    review_distribution,
)
from apps.zakat.models import ZakatCalculation
from apps.zakat.services import approve_fiscal_year_zakat, compute_fiscal_year_zakat

User = get_user_model()


@pytest.fixture()
def correction_setup() -> dict[str, object]:
    """Set up parent, subsidiary, Investor X (20%), Investor Y (80%), and Effort Partner A."""
    admin_user = User.objects.create_user(username="admin_corr", is_staff=True, is_superuser=True)
    partner_user = User.objects.create_user(username="partner_corr")

    for k in ("grant_rate_staff", "grant_rate_charity", "grant_rate_sadaqa"):
        set_rule(
            key=k,
            value="0.00",
            effective_from=date(2025, 1, 1),
            created_by=admin_user,
        )

    set_rule(
        key="nisab",
        value="100000.00",
        effective_from=date(2026, 1, 1),
        created_by=admin_user,
    )

    parent = create_company(
        name="GROUP KDS Parent",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.PARENT,
    )
    sub = create_company(
        name="KDS Subsidiary",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.SUBSIDIARY,
    )

    person_x = create_person(full_name="Investor X (20%)")
    person_y = create_person(full_name="Investor Y (80%)")
    person_a = create_person(full_name="Effort Partner A")

    inv_x = create_participation(
        person=person_x,
        kind=Participation.Kind.MONEY_ONLY,
        started_on=date(2026, 1, 1),
    )
    inv_y = create_participation(
        person=person_y,
        kind=Participation.Kind.MONEY_ONLY,
        started_on=date(2026, 1, 1),
    )
    part_a = create_participation(
        person=person_a,
        kind=Participation.Kind.EFFORT_ONLY,
        started_on=date(2026, 1, 1),
    )

    opening_balance(
        effective_on=date(2026, 1, 1),
        capital_lines=[
            (inv_x, Decimal("200000.00")),
            (inv_y, Decimal("800000.00")),
        ],
        allocation_lines=[(sub, Decimal("1000000.00"))],
        decision_ref="DEC-OPEN-1M",
    )

    set_company_split(
        subsidiary=sub,
        effort_share=Decimal("0.00"),
        money_share=Decimal("1.00"),
        effective_from=date(2026, 1, 1),
        decision_ref="DEC-SPLIT-CORR",
    )
    rebalance_effort_assignments(
        subsidiary=sub,
        effective_from=date(2026, 1, 1),
        assignments=[(part_a, Decimal("1.00"))],
        decision_ref="DEC-EFF-CORR",
    )

    fy_2026 = create_fiscal_year(year=2026)
    fy_2027 = create_fiscal_year(year=2027)

    return {
        "admin_user": admin_user,
        "partner_user": partner_user,
        "parent": parent,
        "sub": sub,
        "person_x": person_x,
        "person_y": person_y,
        "inv_x": inv_x,
        "inv_y": inv_y,
        "part_a": part_a,
        "fy_2026": fy_2026,
        "fy_2027": fy_2027,
    }


def _create_initial_approved_2026_state(
    correction_setup: dict[str, object],
) -> Budget:
    """Approve 2026 original budget with profit 100,000 (X=20k, Y=80k), distribute, and zakat."""
    sub: Company = correction_setup["sub"]  # type: ignore[assignment]
    fy_2026 = correction_setup["fy_2026"]
    partner_user = correction_setup["partner_user"]
    admin_user = correction_setup["admin_user"]

    b_orig = create_budget(
        subsidiary=sub,
        fiscal_year=fy_2026,  # type: ignore[arg-type]
        actor=partner_user,
    )
    update_manual_budget_line(
        budget=b_orig,
        item_code="bank_current",
        new_amount=Decimal("1100000.00"),
        actor=partner_user,
    )
    submit_budget(budget=b_orig, actor=partner_user)
    approve_budget(budget=b_orig, actor=admin_user)

    dist = prepare_distribution(
        company_result=b_orig.company_result,
        idempotency_key="DIST-ORIG-2026",
        actor=admin_user,
    )
    review_distribution(distribution=dist, actor=admin_user)
    approve_distribution(distribution=dist, actor=admin_user)

    compute_fiscal_year_zakat(
        fiscal_year=fy_2026,  # type: ignore[arg-type]
        actor=admin_user,
    )
    approve_fiscal_year_zakat(
        fiscal_year=fy_2026,  # type: ignore[arg-type]
        actor=admin_user,
    )
    return b_orig


@pytest.mark.django_db
class TestPostApprovalCorrections:
    """Test T15 (Examples 8.1 & 8.2), adv_partners fallback, and corrective zakat."""

    def test_t15_example_8_1_downward_correction_after_full_withdrawal_and_adv_partners(
        self,
        correction_setup: dict[str, object],
    ) -> None:
        """T15 (Example 8.1): X share was 20,000 (withdrawn), corrected to 16,000 -> diff -4,000."""
        sub: Company = correction_setup["sub"]  # type: ignore[assignment]
        inv_x: Participation = correction_setup["inv_x"]  # type: ignore[assignment]
        inv_y: Participation = correction_setup["inv_y"]  # type: ignore[assignment]
        person_x = correction_setup["person_x"]
        fy_2026 = correction_setup["fy_2026"]
        fy_2027 = correction_setup["fy_2027"]
        partner_user = correction_setup["partner_user"]
        admin_user = correction_setup["admin_user"]

        b_orig = _create_initial_approved_2026_state(correction_setup)
        orig_dist = Distribution.objects.get(company_result=b_orig.company_result)

        ent_x_orig = Entitlement.objects.get(
            participation=inv_x,
            kind=Entitlement.Kind.NORMAL,
        )
        assert ent_x_orig.amount == Decimal("20000.00")
        record_payment(
            entitlement=ent_x_orig,
            amount=Decimal("20000.00"),
            paid_on=date(2027, 2, 1),
            created_by=admin_user,
        )

        # Open 2027 draft budget to verify X's uncovered negative diff (-4,000) in 'adv_partners'
        b_2027 = create_budget(
            subsidiary=sub,
            fiscal_year=fy_2027,  # type: ignore[arg-type]
            actor=partner_user,
        )

        # Issue corrective budget for 2026 reducing profit from 100,000 to 80,000
        b_corr = create_budget(
            subsidiary=sub,
            fiscal_year=fy_2026,  # type: ignore[arg-type]
            kind=Budget.Kind.CORRECTION,
            supersedes=b_orig,
            correction_reason="اكتشاف فاتورة مورد غير مسجلة بقيمة 20,000",
            actor=admin_user,
        )
        update_manual_budget_line(
            budget=b_corr,
            item_code="debts_suppliers",
            new_amount=Decimal("20000.00"),
            actor=partner_user,
        )
        submit_budget(budget=b_corr, actor=partner_user)
        approve_budget(budget=b_corr, actor=admin_user)

        # 1. Original budget is marked superseded, and its old records remain intact
        b_orig.refresh_from_db()
        assert b_orig.status == Budget.Status.SUPERSEDED
        ent_x_orig.refresh_from_db()
        assert ent_x_orig.amount == Decimal("20000.00")
        assert orig_dist.lines.count() == 2

        # 2. Correction diff entitlements created in current year (2027)
        diff_x = Entitlement.objects.get(
            participation=inv_x,
            kind=Entitlement.Kind.CORRECTION_DIFF,
        )
        diff_y = Entitlement.objects.get(
            participation=inv_y,
            kind=Entitlement.Kind.CORRECTION_DIFF,
        )
        assert diff_x.amount == Decimal("-4000.00")
        assert diff_x.correction_of_id == ent_x_orig.pk
        assert diff_x.fiscal_year == fy_2026
        assert diff_y.amount == Decimal("-16000.00")

        # 3. Only X's 4,000 uncovered negative diff is added to 'adv_partners' in 2027 budget
        adv_partners_line = BudgetLine.objects.get(budget=b_2027, item_id="adv_partners")
        assert adv_partners_line.amount == Decimal("4000.00")

        # 4. Corrective zakat version automatically created for affected partners for 2026
        zakat_versions_x = list(
            ZakatCalculation.objects.filter(
                person=person_x,  # type: ignore[arg-type]
                fiscal_year=fy_2026,  # type: ignore[arg-type]
            ).order_by("version")
        )
        assert len(zakat_versions_x) == 2
        assert zakat_versions_x[0].version == 1
        assert zakat_versions_x[0].own_funds == Decimal("220000.00")
        assert zakat_versions_x[1].version == 2
        assert zakat_versions_x[1].kind == ZakatCalculation.Kind.CORRECTION
        assert zakat_versions_x[1].supersedes_id == zakat_versions_x[0].pk
        assert zakat_versions_x[1].own_funds == Decimal("216000.00")

    def test_t15_example_8_2_upward_correction_creates_positive_diff_entitlement(
        self,
        correction_setup: dict[str, object],
    ) -> None:
        """T15 (Example 8.2): Profit corrected from 100,000 to 120,000 -> X diff +4,000."""
        sub: Company = correction_setup["sub"]  # type: ignore[assignment]
        inv_x: Participation = correction_setup["inv_x"]  # type: ignore[assignment]
        inv_y: Participation = correction_setup["inv_y"]  # type: ignore[assignment]
        fy_2026 = correction_setup["fy_2026"]
        fy_2027 = correction_setup["fy_2027"]
        partner_user = correction_setup["partner_user"]
        admin_user = correction_setup["admin_user"]

        b_orig = _create_initial_approved_2026_state(correction_setup)

        b_corr = create_budget(
            subsidiary=sub,
            fiscal_year=fy_2026,  # type: ignore[arg-type]
            kind=Budget.Kind.CORRECTION,
            supersedes=b_orig,
            correction_reason="إضافة مستحقات زبائن منسية بقيمة 20,000",
            actor=admin_user,
        )
        update_manual_budget_line(
            budget=b_corr,
            item_code="rec_customers",
            new_amount=Decimal("20000.00"),
            actor=partner_user,
        )
        submit_budget(budget=b_corr, actor=partner_user)
        approve_budget(budget=b_corr, actor=admin_user)

        diff_x = Entitlement.objects.get(
            participation=inv_x,
            kind=Entitlement.Kind.CORRECTION_DIFF,
        )
        diff_y = Entitlement.objects.get(
            participation=inv_y,
            kind=Entitlement.Kind.CORRECTION_DIFF,
        )
        assert diff_x.amount == Decimal("4000.00")
        assert diff_x.fiscal_year == fy_2026
        assert diff_y.amount == Decimal("16000.00")

    @pytest.mark.django_db
    def test_correction_diff_keeps_original_budget_fiscal_year(
        self,
        correction_setup: dict[str, object],
    ) -> None:
        """Correction diffs stay in 2026 and keep the 2027-08-01 withdrawal deadline."""
        sub: Company = correction_setup["sub"]  # type: ignore[assignment]
        inv_x: Participation = correction_setup["inv_x"]  # type: ignore[assignment]
        fy_2026 = correction_setup["fy_2026"]
        fy_2027 = correction_setup["fy_2027"]
        partner_user = correction_setup["partner_user"]
        admin_user = correction_setup["admin_user"]

        b_orig = _create_initial_approved_2026_state(correction_setup)
        b_corr = create_budget(
            subsidiary=sub,
            fiscal_year=fy_2026,  # type: ignore[arg-type]
            kind=Budget.Kind.CORRECTION,
            supersedes=b_orig,
            correction_reason="إضافة مستحقات زبائن منسية بقيمة 20,000",
            actor=admin_user,
        )
        update_manual_budget_line(
            budget=b_corr,
            item_code="rec_customers",
            new_amount=Decimal("20000.00"),
            actor=partner_user,
        )
        submit_budget(budget=b_corr, actor=partner_user)
        approve_budget(budget=b_corr, actor=admin_user)

        diff = Entitlement.objects.get(
            participation=inv_x,
            kind=Entitlement.Kind.CORRECTION_DIFF,
        )
        assert diff.fiscal_year == fy_2026
        assert compute_withdraw_deadline_for_entitlement(diff) == date(2027, 8, 1)
