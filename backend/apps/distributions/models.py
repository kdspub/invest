"""Models for distribution, distribution_line, entitlement, entitlement_choice, and payment."""

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.budgets.models import CompanyResult
from apps.companies.models import Participation
from apps.core.models import AppendOnlyModel, BaseAuditedModel, FiscalYear


class Distribution(BaseAuditedModel):
    """Profit/loss distribution calculation for an approved CompanyResult (DATA_MODEL.md §7)."""

    class Status(models.TextChoices):
        DRAFT = "draft", "مسودة"
        REVIEWED = "reviewed", "مراجَعة"
        APPROVED = "approved", "معتمدة"

    company_result = models.OneToOneField(
        CompanyResult,
        on_delete=models.PROTECT,
        related_name="distribution",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    rule_set_version = models.PositiveIntegerField(default=1)
    idempotency_key = models.CharField(max_length=120, unique=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="distributions_approved",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    calc_details = models.JSONField(default=dict)

    class Meta:
        db_table = "distributions_distribution"
        ordering = ["company_result_id"]

    def __str__(self) -> str:
        return f"Distribution#{self.pk} (Result#{self.company_result_id}, {self.status})"


class DistributionLine(AppendOnlyModel):
    """Append-only partner share line in a distribution (DATA_MODEL.md §7 🔒)."""

    class Component(models.TextChoices):
        EFFORT = "effort", "جهد"
        MONEY = "money", "مال"
        LOSS = "loss", "خسارة"

    distribution = models.ForeignKey(
        Distribution,
        on_delete=models.PROTECT,
        related_name="lines",
    )
    participation = models.ForeignKey(
        Participation,
        on_delete=models.PROTECT,
        related_name="distribution_lines",
    )
    component = models.CharField(max_length=15, choices=Component.choices, db_index=True)
    share_amount = models.DecimalField(max_digits=18, decimal_places=2)
    basis = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "distributions_distribution_line"
        ordering = ["distribution_id", "component", "participation_id", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["distribution", "participation", "component"],
                name="uq_distributions_line_dist_part_comp",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"DistributionLine#{self.pk} (Part#{self.participation_id}, "
            f"{self.component}={self.share_amount})"
        )


class Entitlement(AppendOnlyModel):
    """Append-only partner entitlement (normal, correction_diff, or zakat_advance_settlement)."""

    class Kind(models.TextChoices):
        NORMAL = "normal", "استحقاق عادي"
        CORRECTION_DIFF = "correction_diff", "فرق نسخة تصحيحية"
        ZAKAT_ADVANCE_SETTLEMENT = "zakat_advance_settlement", "تسوية تسبيق زكاة"

    distribution_line = models.ForeignKey(
        DistributionLine,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="entitlements",
    )
    participation = models.ForeignKey(
        Participation,
        on_delete=models.PROTECT,
        related_name="entitlements",
    )
    fiscal_year = models.ForeignKey(
        FiscalYear,
        on_delete=models.PROTECT,
        related_name="entitlements",
    )
    kind = models.CharField(
        max_length=35,
        choices=Kind.choices,
        default=Kind.NORMAL,
        db_index=True,
    )
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    correction_of = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="corrections",
    )
    zakat_advance_allocation_id = models.BigIntegerField(
        null=True,
        blank=True,
        unique=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "distributions_entitlement"
        ordering = ["fiscal_year_id", "participation_id", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["distribution_line", "kind"],
                condition=Q(distribution_line__isnull=False),
                name="uq_distributions_entitlement_line_kind",
            ),
        ]

    def __str__(self) -> str:
        return f"Entitlement#{self.pk} (Part#{self.participation_id}, {self.kind}={self.amount})"


class EntitlementChoice(models.Model):
    """Partner choice (or automatic deadline action) to withdraw or reinvest an entitlement."""

    entitlement = models.ForeignKey(
        Entitlement,
        on_delete=models.PROTECT,
        related_name="choices",
    )
    withdraw_amount = models.DecimalField(max_digits=18, decimal_places=2)
    reinvest_amount = models.DecimalField(max_digits=18, decimal_places=2)
    decided_by = models.CharField(max_length=100, default="admin")
    decided_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "distributions_entitlement_choice"
        ordering = ["entitlement_id", "id"]

    def __str__(self) -> str:
        return (
            f"EntitlementChoice#{self.pk} (Ent#{self.entitlement_id}: "
            f"withdraw={self.withdraw_amount}, reinvest={self.reinvest_amount})"
        )


class Payment(AppendOnlyModel):
    """Append-only payment against an entitlement (corrections via negative reversal row)."""

    entitlement = models.ForeignKey(
        Entitlement,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    paid_on = models.DateField(db_index=True)
    method = models.CharField(max_length=80, blank=True, default="")
    note = models.TextField(blank=True, default="")
    reverses = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="reversed_by",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="payments_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "distributions_payment"
        ordering = ["paid_on", "id"]

    def __str__(self) -> str:
        return f"Payment#{self.pk} (Ent#{self.entitlement_id}: {self.amount} @ {self.paid_on})"
