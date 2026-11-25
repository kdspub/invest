"""Models for intercompany_loan and loan_repayment 🔒 (DATA_MODEL.md §8 & spec.md §13-أ)."""

from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.companies.models import Company
from apps.core.models import AppendOnlyModel, BaseAuditedModel


class IntercompanyLoan(BaseAuditedModel):
    """Interest-free loan between two distinct subsidiary companies."""

    class Status(models.TextChoices):
        DRAFT = "draft", "مسودة"
        ACTIVE = "active", "قائمة"
        SETTLED = "settled", "مسددة"

    lender = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="loans_given",
    )
    borrower = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="loans_received",
    )
    loan_date = models.DateField(db_index=True)
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    reason = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    due_date = models.DateField(null=True, blank=True)
    entered_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="loans_entered",
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="loans_approved",
    )
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "loans_intercompany_loan"
        ordering = ["loan_date", "id"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(lender=F("borrower")),
                name="chk_intercompany_loan_distinct_parties",
            ),
            models.CheckConstraint(
                condition=Q(amount__gt=Decimal("0.00")),
                name="chk_intercompany_loan_amount_positive",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"Loan#{self.pk} ({self.lender.name} -> {self.borrower.name}: "
            f"{self.amount} @ {self.loan_date})"
        )


class LoanRepayment(AppendOnlyModel):
    """Append-only repayment (partial or full) of an intercompany loan (DATA_MODEL.md §8 🔒)."""

    loan = models.ForeignKey(
        IntercompanyLoan,
        on_delete=models.PROTECT,
        related_name="repayments",
    )
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    repaid_on = models.DateField(db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "loans_loan_repayment"
        ordering = ["repaid_on", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=Decimal("0.00")),
                name="chk_loan_repayment_amount_positive",
            ),
        ]

    def __str__(self) -> str:
        return f"LoanRepayment#{self.pk} (Loan#{self.loan_id}: {self.amount} @ {self.repaid_on})"
