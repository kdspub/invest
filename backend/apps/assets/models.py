"""Models for asset and depreciation_entry 🔒 (DATA_MODEL.md §6 & spec.md §8)."""

from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.companies.models import Company
from apps.core.models import AppendOnlyModel, BaseAuditedModel, FiscalYear


class Asset(BaseAuditedModel):
    """Fixed asset owned by a subsidiary company (no sale/disposal tracking per spec.md §8)."""

    subsidiary = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="assets",
    )
    category = models.CharField(max_length=120, db_index=True)
    name = models.CharField(max_length=200)
    original_value = models.DecimalField(max_digits=18, decimal_places=2)
    acquired_on = models.DateField(db_index=True)
    useful_life_years = models.PositiveSmallIntegerField()
    entered_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="assets_entered",
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="assets_approved",
    )
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "assets_asset"
        ordering = ["subsidiary_id", "acquired_on", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(original_value__gt=Decimal("0.00")),
                name="chk_asset_original_value_positive",
            ),
            models.CheckConstraint(
                condition=Q(useful_life_years__gt=0),
                name="chk_asset_useful_life_positive",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.subsidiary.name} - {self.category})"


class DepreciationEntry(AppendOnlyModel):
    """Append-only yearly depreciation snapshot for an asset (DATA_MODEL.md §6 🔒)."""

    asset = models.ForeignKey(
        Asset,
        on_delete=models.PROTECT,
        related_name="depreciation_entries",
    )
    fiscal_year = models.ForeignKey(
        FiscalYear,
        on_delete=models.PROTECT,
        related_name="depreciation_entries",
    )
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    accumulated_after = models.DecimalField(max_digits=18, decimal_places=2)
    net_after = models.DecimalField(max_digits=18, decimal_places=2)
    days_counted = models.PositiveSmallIntegerField()
    budget_id = models.BigIntegerField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "assets_depreciation_entry"
        ordering = ["asset_id", "fiscal_year_id", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["asset", "fiscal_year"],
                name="uq_assets_depreciation_entry_asset_year",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"DepreciationEntry(Asset#{self.asset_id}, Year={self.fiscal_year.label}, "
            f"amount={self.amount}, net={self.net_after})"
        )
