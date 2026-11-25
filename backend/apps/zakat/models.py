"""Models for zakat_calculation, zakat_component, zakat_advance, allocation, and carryover."""

from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.companies.models import Company, Person
from apps.core.models import AppendOnlyModel, BaseAuditedModel, FiscalYear


class ZakatCalculation(BaseAuditedModel):
    """Zakat calculation record per person and fiscal year (DATA_MODEL.md §9)."""

    class Kind(models.TextChoices):
        ORIGINAL = "original", "أصلية"
        CORRECTION = "correction", "تصحيحية"

    class Status(models.TextChoices):
        DRAFT_INCOMPLETE = "draft_incomplete", "مسودة غير مكتملة"
        DRAFT = "draft", "مسودة"
        APPROVED = "approved", "معتمدة"
        SUPERSEDED = "superseded", "مستبدَلة"

    person = models.ForeignKey(
        Person,
        on_delete=models.PROTECT,
        related_name="zakat_calculations",
    )
    fiscal_year = models.ForeignKey(
        FiscalYear,
        on_delete=models.PROTECT,
        related_name="zakat_calculations",
    )
    version = models.PositiveIntegerField(default=1)
    kind = models.CharField(
        max_length=20,
        choices=Kind.choices,
        default=Kind.ORIGINAL,
        db_index=True,
    )
    supersedes = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="superseded_by",
    )
    status = models.CharField(
        max_length=25,
        choices=Status.choices,
        default=Status.DRAFT_INCOMPLETE,
        db_index=True,
    )
    own_funds = models.DecimalField(max_digits=18, decimal_places=2, default=Decimal("0.00"))
    non_zakat_share = models.DecimalField(max_digits=18, decimal_places=2, default=Decimal("0.00"))
    base = models.DecimalField(max_digits=18, decimal_places=2, default=Decimal("0.00"))
    nisab = models.DecimalField(max_digits=18, decimal_places=2, null=True, blank=True)
    rate = models.DecimalField(max_digits=12, decimal_places=8)
    due = models.DecimalField(max_digits=18, decimal_places=2, default=Decimal("0.00"))
    advances_share = models.DecimalField(max_digits=18, decimal_places=2, default=Decimal("0.00"))
    carried_in = models.DecimalField(max_digits=18, decimal_places=2, default=Decimal("0.00"))
    remaining = models.DecimalField(max_digits=18, decimal_places=2, default=Decimal("0.00"))
    carried_out = models.DecimalField(max_digits=18, decimal_places=2, default=Decimal("0.00"))
    rule_set_version = models.PositiveIntegerField(default=1)
    computed_at = models.DateTimeField(auto_now=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="zakat_calculations_approved",
    )
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "zakat_zakat_calculation"
        ordering = ["fiscal_year_id", "person_id", "version"]
        constraints = [
            models.UniqueConstraint(
                fields=["person", "fiscal_year", "version"],
                name="uq_zakat_calculation_person_year_version",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"ZakatCalculation({self.person.full_name}, {self.fiscal_year.label}, "
            f"v{self.version}, {self.status})"
        )


class ZakatComponent(AppendOnlyModel):
    """Append-only breakdown component of a person's zakat calculation (DATA_MODEL.md §9 🔒)."""

    class Kind(models.TextChoices):
        CAPITAL_END_OF_YEAR = "capital_end_of_year", "رأس المال آخر السنة"
        RESULT_SHARE = "result_share", "نصيب النتيجة"
        GROUP_INVESTMENTS = "group_investments", "استثمارات المجموعة الصافية"
        GROUP_RENT_ADVANCES = "group_rent_advances", "تسبيقات كراء المجموعة"
        NON_ZAKAT_SHARE = "non_zakat_share", "نصيب الشريك من الأموال غير الزكوية"

    calculation = models.ForeignKey(
        ZakatCalculation,
        on_delete=models.PROTECT,
        related_name="components",
    )
    kind = models.CharField(max_length=35, choices=Kind.choices)
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    source_ref = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "zakat_zakat_component"
        ordering = ["calculation_id", "id"]

    def __str__(self) -> str:
        return f"ZakatComponent(Calc#{self.calculation_id}, {self.kind}={self.amount})"


class ZakatAdvance(BaseAuditedModel):
    """Zakat advance paid mid-year by a subsidiary company (DATA_MODEL.md §9)."""

    fiscal_year = models.ForeignKey(
        FiscalYear,
        on_delete=models.PROTECT,
        related_name="zakat_advances",
    )
    payer_subsidiary = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="zakat_advances_paid",
    )
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    paid_on = models.DateField(db_index=True)

    class Meta:
        db_table = "zakat_zakat_advance"
        ordering = ["paid_on", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=Decimal("0.00")),
                name="chk_zakat_advance_amount_positive",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"ZakatAdvance#{self.pk} ({self.payer_subsidiary.name}: {self.amount} @ {self.paid_on})"
        )


class ZakatAdvanceAllocation(AppendOnlyModel):
    """Append-only allocation of a zakat advance across eligible partners (DATA_MODEL.md §9 🔒)."""

    advance = models.ForeignKey(
        ZakatAdvance,
        on_delete=models.PROTECT,
        related_name="allocations",
    )
    calculation = models.ForeignKey(
        ZakatCalculation,
        on_delete=models.PROTECT,
        related_name="advance_allocations",
    )
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "zakat_zakat_advance_allocation"
        ordering = ["advance_id", "calculation_id", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["advance", "calculation"],
                name="uq_zakat_advance_allocation_adv_calc",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"ZakatAdvanceAllocation(Adv#{self.advance_id}, "
            f"Calc#{self.calculation_id}={self.amount})"
        )


class ZakatCarryover(AppendOnlyModel):
    """Append-only carryover of surplus zakat advances to the next year (DATA_MODEL.md §9 🔒)."""

    person = models.ForeignKey(
        Person,
        on_delete=models.PROTECT,
        related_name="zakat_carryovers",
    )
    from_year = models.ForeignKey(
        FiscalYear,
        on_delete=models.PROTECT,
        related_name="zakat_carryovers_out",
    )
    to_year = models.ForeignKey(
        FiscalYear,
        on_delete=models.PROTECT,
        related_name="zakat_carryovers_in",
    )
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    source_calculation = models.ForeignKey(
        ZakatCalculation,
        on_delete=models.PROTECT,
        related_name="carryovers_generated",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "zakat_zakat_carryover"
        ordering = ["from_year_id", "person_id", "id"]

    def __str__(self) -> str:
        return (
            f"ZakatCarryover({self.person.full_name}: "
            f"{self.from_year.label}->{self.to_year.label}={self.amount})"
        )
