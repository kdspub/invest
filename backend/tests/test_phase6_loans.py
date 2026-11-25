"""Phase 6 tests: intercompany_loan, loan_repayment 🔒, and derived receivables/payables."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import DatabaseError, connection, transaction

from apps.companies.models import Company
from apps.companies.services import create_company
from apps.core.exceptions import AppendOnlyViolationError
from apps.core.services import create_fiscal_year
from apps.loans.exceptions import LoanValidationError
from apps.loans.models import IntercompanyLoan, LoanRepayment
from apps.loans.services import (
    approve_loan,
    create_intercompany_loan,
    get_loan_remaining_balance,
    get_subsidiary_intercompany_balances,
    record_loan_repayment,
)

User = get_user_model()


@pytest.fixture()
def loan_setup() -> dict[str, object]:
    """Create parent company, two subsidiaries (A and B), users, and fiscal year 2026."""
    parent = create_company(
        name="Parent Holding",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.PARENT,
    )
    sub_a = create_company(
        name="Subsidiary Lender A",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.SUBSIDIARY,
    )
    sub_b = create_company(
        name="Subsidiary Borrower B",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.SUBSIDIARY,
    )
    partner_user = User.objects.create_user(username="lender_partner")
    admin_user = User.objects.create_user(username="admin_loan")
    fy_2026 = create_fiscal_year(year=2026)
    return {
        "parent": parent,
        "sub_a": sub_a,
        "sub_b": sub_b,
        "partner_user": partner_user,
        "admin_user": admin_user,
        "fy_2026": fy_2026,
    }


@pytest.mark.django_db
class TestIntercompanyLoans:
    """Test IntercompanyLoan and LoanRepayment rules, balance derivation, and triggers."""

    def test_parent_as_party_or_identical_parties_rejected(
        self,
        loan_setup: dict[str, object],
    ) -> None:
        """Parent company cannot be lender or borrower, and lender cannot equal borrower."""
        parent: Company = loan_setup["parent"]  # type: ignore[assignment]
        sub_a: Company = loan_setup["sub_a"]  # type: ignore[assignment]
        partner_user = loan_setup["partner_user"]

        # Parent as lender -> rejected
        with pytest.raises(LoanValidationError):
            create_intercompany_loan(
                lender=parent,
                borrower=sub_a,
                loan_date=date(2026, 2, 1),
                amount=Decimal("50000.00"),
                reason="تمويل سيولة",
                entered_by=partner_user,
            )

        # Parent as borrower -> rejected
        with pytest.raises(LoanValidationError):
            create_intercompany_loan(
                lender=sub_a,
                borrower=parent,
                loan_date=date(2026, 2, 1),
                amount=Decimal("50000.00"),
                reason="تمويل سيولة",
                entered_by=partner_user,
            )

        # Identical lender and borrower -> rejected
        with pytest.raises(LoanValidationError):
            create_intercompany_loan(
                lender=sub_a,
                borrower=sub_a,
                loan_date=date(2026, 2, 1),
                amount=Decimal("50000.00"),
                reason="تمويل سيولة",
                entered_by=partner_user,
            )

        # Verify no interest field exists on IntercompanyLoan
        field_names = {f.name for f in IntercompanyLoan._meta.get_fields()}
        assert "interest" not in field_names
        assert "interest_rate" not in field_names

    def test_loan_approval_repayments_and_derived_budget_balances(
        self,
        loan_setup: dict[str, object],
    ) -> None:
        """Partial and full repayments update derived balance; over-repayment is rejected."""
        sub_a: Company = loan_setup["sub_a"]  # type: ignore[assignment]
        sub_b: Company = loan_setup["sub_b"]  # type: ignore[assignment]
        partner_user = loan_setup["partner_user"]
        admin_user = loan_setup["admin_user"]
        fy_2026 = loan_setup["fy_2026"]

        loan = create_intercompany_loan(
            lender=sub_a,
            borrower=sub_b,
            loan_date=date(2026, 3, 10),
            amount=Decimal("100000.00"),
            reason="شراء مواد أولية",
            due_date=date(2026, 9, 10),
            entered_by=partner_user,
        )
        assert loan.status == IntercompanyLoan.Status.DRAFT

        # Cannot repay before approval
        with pytest.raises(LoanValidationError):
            record_loan_repayment(
                loan=loan,
                amount=Decimal("20000.00"),
                repaid_on=date(2026, 4, 1),
                actor=admin_user,
            )

        approve_loan(loan=loan, approved_by=admin_user)
        assert loan.status == IntercompanyLoan.Status.ACTIVE
        assert get_loan_remaining_balance(loan) == Decimal("100000.00")

        # Partial repayment of 40,000
        rep1 = record_loan_repayment(
            loan=loan,
            amount=Decimal("40000.00"),
            repaid_on=date(2026, 5, 1),
            actor=admin_user,
        )
        assert get_loan_remaining_balance(loan) == Decimal("60000.00")

        # Check derived budget balances for Lender A and Borrower B in 2026
        balances_a = get_subsidiary_intercompany_balances(
            subsidiary=sub_a,
            fiscal_year=fy_2026,  # type: ignore[arg-type]
        )
        assert balances_a.receivables_from_other_units == Decimal("60000.00")
        assert balances_a.debts_to_other_units == Decimal("0.00")

        balances_b = get_subsidiary_intercompany_balances(
            subsidiary=sub_b,
            fiscal_year=fy_2026,  # type: ignore[arg-type]
        )
        assert balances_b.receivables_from_other_units == Decimal("0.00")
        assert balances_b.debts_to_other_units == Decimal("60000.00")

        # Over-repayment (70,000 > remaining 60,000) is rejected
        with pytest.raises(LoanValidationError):
            record_loan_repayment(
                loan=loan,
                amount=Decimal("70000.00"),
                repaid_on=date(2026, 6, 1),
                actor=admin_user,
            )

        # Final repayment of 60,000 settles the loan
        record_loan_repayment(
            loan=loan,
            amount=Decimal("60000.00"),
            repaid_on=date(2026, 7, 1),
            actor=admin_user,
        )
        loan.refresh_from_db()
        assert get_loan_remaining_balance(loan) == Decimal("0.00")
        assert loan.status == IntercompanyLoan.Status.SETTLED

        # LoanRepayment is append-only in ORM and PostgreSQL trigger
        rep1.amount = Decimal("10000.00")
        with pytest.raises(AppendOnlyViolationError):
            rep1.save()
        with pytest.raises(AppendOnlyViolationError):
            rep1.delete()

        with pytest.raises(DatabaseError, match="append-only"):
            with transaction.atomic(), connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE loans_loan_repayment SET amount = 0 WHERE id = %s;",
                    [rep1.pk],
                )
        assert LoanRepayment.objects.filter(loan=loan).count() == 2
