"""Phase 2 tests: companies, company_split, person, participation, and effort_assignment."""

from datetime import date
from decimal import Decimal
from io import StringIO

import pytest
from django.core.management import call_command
from django.db import DatabaseError, IntegrityError, connection, transaction

from apps.companies.exceptions import (
    CompanyDeletionError,
    CompanySplitValidationError,
    EffortRatioValidationError,
    ParentCompanyConstraintError,
    ParticipationKindError,
)
from apps.companies.models import (
    Company,
    EffortAssignment,
    Participation,
)
from apps.companies.services import (
    archive_company,
    create_company,
    create_participation,
    create_person,
    delete_company,
    rebalance_effort_assignments,
    set_company_split,
    validate_effort_ratios,
)
from apps.core.exceptions import AppendOnlyViolationError


@pytest.mark.django_db
class TestCompanyAndCompanySplit:
    """Test Company constraints (single parent, no delete with relations) and CompanySplit."""

    def test_single_parent_company_enforced(self) -> None:
        """Only one parent company can exist (service check + partial unique index)."""
        parent1 = create_company(
            name="GROUP KDS Holding",
            founded_on=date(2025, 1, 1),
            sector="Holding",
            company_type=Company.CompanyType.PARENT,
        )
        assert parent1.type == Company.CompanyType.PARENT

        with pytest.raises(ParentCompanyConstraintError):
            create_company(
                name="Second Holding",
                founded_on=date(2025, 1, 1),
                sector="Holding",
                company_type=Company.CompanyType.PARENT,
            )

        # Also verify database partial unique index directly
        with pytest.raises(IntegrityError), transaction.atomic():
            Company.objects.create(
                name="Direct DB Second Holding",
                founded_on=date(2025, 1, 1),
                sector="Holding",
                type=Company.CompanyType.PARENT,
            )

    def test_company_split_validation_and_append_only(self) -> None:
        """CompanySplit requires subsidiary and effort + money == 1, and is append-only."""
        parent = create_company(
            name="KDS Parent",
            founded_on=date(2025, 1, 1),
            sector="Holding",
            company_type=Company.CompanyType.PARENT,
        )
        sub = create_company(
            name="KDS Sub",
            founded_on=date(2025, 1, 1),
            sector="Tech",
            company_type=Company.CompanyType.SUBSIDIARY,
        )

        # Parent cannot have a company_split
        with pytest.raises(CompanySplitValidationError):
            set_company_split(
                subsidiary=parent,
                effort_share=Decimal("0.65000000"),
                money_share=Decimal("0.35000000"),
                effective_from=date(2026, 1, 1),
                decision_ref="DEC-1",
            )

        # Sum != 1 is rejected
        with pytest.raises(CompanySplitValidationError):
            set_company_split(
                subsidiary=sub,
                effort_share=Decimal("0.60000000"),
                money_share=Decimal("0.35000000"),
                effective_from=date(2026, 1, 1),
                decision_ref="DEC-1",
            )

        split = set_company_split(
            subsidiary=sub,
            effort_share=Decimal("0.65000000"),
            money_share=Decimal("0.35000000"),
            effective_from=date(2026, 1, 1),
            decision_ref="DEC-1",
        )
        assert split.pk is not None

        # Append-only in ORM
        split.effort_share = Decimal("0.50000000")
        with pytest.raises(AppendOnlyViolationError):
            split.save()
        with pytest.raises(AppendOnlyViolationError):
            split.delete()

        # Append-only in PostgreSQL trigger
        with pytest.raises(DatabaseError, match="append-only"):
            with transaction.atomic(), connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE companies_company_split SET effort_share = 0.5 WHERE id = %s;",
                    [split.pk],
                )

    def test_cannot_delete_company_with_participations_or_assignments(self) -> None:
        """Deleting a company with linked participations/assignments is blocked; archiving works."""
        create_company(
            name="Parent",
            founded_on=date(2025, 1, 1),
            sector="Holding",
            company_type=Company.CompanyType.PARENT,
        )
        sub = create_company(
            name="5G",
            founded_on=date(2025, 1, 1),
            sector="Telecom",
            company_type=Company.CompanyType.SUBSIDIARY,
        )
        person = create_person(full_name="أحمد")
        part = create_participation(
            person=person,
            kind=Participation.Kind.EFFORT_ONLY,
            started_on=date(2026, 1, 1),
        )
        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=date(2026, 1, 1),
            assignments=[(part, Decimal("1.00000000"))],
            decision_ref="DEC-INIT",
        )

        with pytest.raises(CompanyDeletionError):
            delete_company(company=sub)

        archived = archive_company(company=sub)
        assert archived.is_active is False
        assert archived.archived_at is not None


@pytest.mark.django_db
class TestPersonAndParticipation:
    """Test Person and Participation rules (dual role = single effort_and_money participation)."""

    def test_dual_role_person_has_single_active_participation(self) -> None:
        """A person with both effort and money has a single effort_and_money participation."""
        person = create_person(full_name="محمد")
        p1 = create_participation(
            person=person,
            kind=Participation.Kind.EFFORT_AND_MONEY,
            started_on=date(2026, 1, 1),
        )
        assert p1.kind == Participation.Kind.EFFORT_AND_MONEY

        # Attempting to create a second active participation for the same person is rejected
        with pytest.raises(ParticipationKindError):
            create_participation(
                person=person,
                kind=Participation.Kind.MONEY_ONLY,
                started_on=date(2026, 2, 1),
            )

    def test_money_only_cannot_have_effort_assignment(self) -> None:
        """Participation of kind money_only cannot be assigned to effort in any subsidiary."""
        sub = create_company(
            name="Phonist",
            founded_on=date(2025, 1, 1),
            sector="Retail",
            company_type=Company.CompanyType.SUBSIDIARY,
        )
        investor_person = create_person(full_name="خالد المستثمر")
        investor_part = create_participation(
            person=investor_person,
            kind=Participation.Kind.MONEY_ONLY,
            started_on=date(2026, 1, 1),
        )

        with pytest.raises(ParticipationKindError):
            rebalance_effort_assignments(
                subsidiary=sub,
                effective_from=date(2026, 1, 1),
                assignments=[(investor_part, Decimal("1.00000000"))],
                decision_ref="DEC-INV",
            )


@pytest.mark.django_db
class TestEffortAssignmentsAndExample31:
    """Test effort_assignment history, daily 100% invariant, and CALCULATIONS.md Example 3.1."""

    def test_terminating_last_effort_partner_without_replacement_rejected(self) -> None:
        """Leaving a subsidiary without an effort partner on any day is rejected."""
        sub = create_company(
            name="Tirget",
            founded_on=date(2025, 1, 1),
            sector="Services",
            company_type=Company.CompanyType.SUBSIDIARY,
        )
        p_a = create_participation(
            person=create_person(full_name="الشريك أ"),
            kind=Participation.Kind.EFFORT_ONLY,
            started_on=date(2026, 1, 1),
        )
        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=date(2026, 1, 1),
            assignments=[(p_a, Decimal("1.00000000"))],
            decision_ref="DEC-1",
        )

        # Attempt to end last partner without replacement (empty assignments) -> rejected
        with pytest.raises(EffortRatioValidationError):
            rebalance_effort_assignments(
                subsidiary=sub,
                effective_from=date(2026, 6, 1),
                assignments=[],
                decision_ref="DEC-EMPTY",
            )

        # Attempt to set ratios summing to 80% -> rejected
        with pytest.raises(EffortRatioValidationError):
            rebalance_effort_assignments(
                subsidiary=sub,
                effective_from=date(2026, 6, 1),
                assignments=[(p_a, Decimal("0.80000000"))],
                decision_ref="DEC-80",
            )

    def test_terminating_partner_with_replacement_in_same_transaction_succeeds(self) -> None:
        """Replacing an effort partner in the same transaction keeps sum == 100% on every day."""
        sub = create_company(
            name="KDS",
            founded_on=date(2025, 1, 1),
            sector="Tech",
            company_type=Company.CompanyType.SUBSIDIARY,
        )
        p_a = create_participation(
            person=create_person(full_name="الشريك أ"),
            kind=Participation.Kind.EFFORT_ONLY,
            started_on=date(2026, 1, 1),
        )
        p_b = create_participation(
            person=create_person(full_name="الشريك ب البديل"),
            kind=Participation.Kind.EFFORT_ONLY,
            started_on=date(2026, 7, 1),
        )

        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=date(2026, 1, 1),
            assignments=[(p_a, Decimal("1.00000000"))],
            decision_ref="DEC-JAN",
        )

        # On July 1, A leaves and B takes 100% in the same operation
        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=date(2026, 7, 1),
            assignments=[(p_b, Decimal("1.00000000"))],
            decision_ref="DEC-JUL",
        )

        validate_effort_ratios(
            subsidiary=sub,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 12, 31),
        )

        # History is preserved (2 rows total: 1 closed for A, 1 open for B)
        rows = list(EffortAssignment.objects.filter(subsidiary=sub).order_by("id"))
        assert len(rows) == 2
        assert rows[0].participation == p_a
        assert rows[0].effective_from == date(2026, 1, 1)
        assert rows[0].effective_to == date(2026, 6, 30)
        assert rows[1].participation == p_b
        assert rows[1].effective_from == date(2026, 7, 1)
        assert rows[1].effective_to is None

    def test_mid_year_partner_c_joins_with_rebalance_example_3_1(self) -> None:
        """Example 3.1: Days 1-100 A/B 50/50; Day 101 (Apr 11) C joins -> A 40%, B 30%, C 30%."""
        sub = create_company(
            name="Sub Ex 3.1",
            founded_on=date(2026, 1, 1),
            sector="General",
            company_type=Company.CompanyType.SUBSIDIARY,
        )
        p_a = create_participation(
            person=create_person(full_name="A"),
            kind=Participation.Kind.EFFORT_ONLY,
            started_on=date(2026, 1, 1),
        )
        p_b = create_participation(
            person=create_person(full_name="B"),
            kind=Participation.Kind.EFFORT_ONLY,
            started_on=date(2026, 1, 1),
        )
        p_c = create_participation(
            person=create_person(full_name="C"),
            kind=Participation.Kind.EFFORT_ONLY,
            started_on=date(2026, 4, 11),
        )

        # Day 1 (Jan 1, 2026): split 65/35, A=50%, B=50%
        set_company_split(
            subsidiary=sub,
            effort_share=Decimal("0.65000000"),
            money_share=Decimal("0.35000000"),
            effective_from=date(2026, 1, 1),
            decision_ref="DEC-SPLIT-1",
        )
        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=date(2026, 1, 1),
            assignments=[
                (p_a, Decimal("0.50000000")),
                (p_b, Decimal("0.50000000")),
            ],
            decision_ref="DEC-EFF-1",
        )

        # Day 101 of 2026 is April 11, 2026 (31+28+31+10 = 100 days -> 101st is Apr 11)
        day_101 = date(2026, 4, 11)
        set_company_split(
            subsidiary=sub,
            effort_share=Decimal("0.50000000"),
            money_share=Decimal("0.50000000"),
            effective_from=day_101,
            decision_ref="DEC-SPLIT-2",
        )
        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=day_101,
            assignments=[
                (p_a, Decimal("0.40000000")),
                (p_b, Decimal("0.30000000")),
                (p_c, Decimal("0.30000000")),
            ],
            decision_ref="DEC-EFF-2",
        )

        # Validate across full year 2026
        validate_effort_ratios(
            subsidiary=sub,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 12, 31),
        )

        # Verify management command check_effort_ratios succeeds
        out = StringIO()
        call_command("check_effort_ratios", stdout=out)
        assert "OK" in out.getvalue()

    def test_effort_assignment_append_only_forbid_in_place_update_and_delete(self) -> None:
        """EffortAssignment forbids arbitrary UPDATE and DELETE."""
        sub = create_company(
            name="Sub Lock",
            founded_on=date(2026, 1, 1),
            sector="General",
            company_type=Company.CompanyType.SUBSIDIARY,
        )
        p_a = create_participation(
            person=create_person(full_name="A Lock"),
            kind=Participation.Kind.EFFORT_ONLY,
            started_on=date(2026, 1, 1),
        )
        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=date(2026, 1, 1),
            assignments=[(p_a, Decimal("1.00000000"))],
            decision_ref="DEC-LOCK",
        )
        assignment = EffortAssignment.objects.get(subsidiary=sub)

        # Attempting to modify effort_ratio in ORM raises AppendOnlyViolationError
        assignment.effort_ratio = Decimal("0.50000000")
        with pytest.raises(AppendOnlyViolationError):
            assignment.save()

        # Attempting to delete in ORM raises AppendOnlyViolationError
        with pytest.raises(AppendOnlyViolationError):
            assignment.delete()

        # Raw SQL update of effort_ratio or delete is blocked by PostgreSQL trigger
        with pytest.raises(DatabaseError, match="append-only"):
            with transaction.atomic(), connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE companies_effort_assignment SET effort_ratio = 0.5 WHERE id = %s;",
                    [assignment.pk],
                )

        with pytest.raises(DatabaseError, match="append-only"):
            with transaction.atomic(), connection.cursor() as cursor:
                cursor.execute(
                    "DELETE FROM companies_effort_assignment WHERE id = %s;",
                    [assignment.pk],
                )
