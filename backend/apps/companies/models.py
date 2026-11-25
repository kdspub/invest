"""Models for companies, company_split, person, participation, and effort_assignment."""

from decimal import Decimal
from typing import Any

from django.db import models
from django.db.models import Q

from apps.core.exceptions import AppendOnlyViolationError
from apps.core.models import AppendOnlyManager, AppendOnlyModel, BaseAuditedModel

from .exceptions import CompanyDeletionError


class Company(BaseAuditedModel):
    """Group company: one parent holding company and multiple operating subsidiaries."""

    class CompanyType(models.TextChoices):
        PARENT = "parent", "شركة أم"
        SUBSIDIARY = "subsidiary", "شركة فرعية"

    name = models.CharField(max_length=150, unique=True)
    founded_on = models.DateField()
    sector = models.CharField(max_length=150, blank=True, default="")
    type = models.CharField(max_length=20, choices=CompanyType.choices, db_index=True)
    is_active = models.BooleanField(default=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "companies_company"
        ordering = ["type", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["type"],
                condition=Q(type="parent"),
                name="uq_companies_single_parent_company",
            ),
        ]

    def delete(self, *args: Any, **kwargs: Any) -> tuple[int, dict[str, int]]:
        if self.effort_assignments.exists() or self.splits.exists():
            raise CompanyDeletionError(
                f"لا يجوز حذف الشركة '{self.name}' لارتباطها بمشاركات أو حصص؛ استعمل الأرشفة."
            )
        if self.type == self.CompanyType.PARENT and Participation.objects.exists():
            raise CompanyDeletionError("لا يجوز حذف الشركة الأم لوجود مشاركات مرتبطة بها.")
        return super().delete(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.get_type_display()})"


class CompanySplit(AppendOnlyModel):
    """Append-only history of effort_share and money_share for a subsidiary (DATA_MODEL §3 🔒)."""

    subsidiary = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="splits",
    )
    effort_share = models.DecimalField(max_digits=12, decimal_places=8)
    money_share = models.DecimalField(max_digits=12, decimal_places=8)
    effective_from = models.DateField(db_index=True)
    decision_ref = models.CharField(max_length=150)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "companies_company_split"
        ordering = ["subsidiary_id", "effective_from", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(effort_share__gte=Decimal("0"))
                & Q(money_share__gte=Decimal("0"))
                & Q(effort_share__lte=Decimal("1"))
                & Q(money_share__lte=Decimal("1")),
                name="chk_company_split_bounds",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"{self.subsidiary.name}: effort={self.effort_share} / "
            f"money={self.money_share} (from {self.effective_from})"
        )


class Person(BaseAuditedModel):
    """Natural person separate from their participation (DATA_MODEL.md §3)."""

    full_name = models.CharField(max_length=200)
    phone = models.CharField(max_length=50, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "companies_person"
        ordering = ["id"]

    def __str__(self) -> str:
        return self.full_name


class Participation(BaseAuditedModel):
    """Participation in the parent company: money_only, effort_only, or effort_and_money."""

    class Kind(models.TextChoices):
        MONEY_ONLY = "money_only", "مستثمر (مال فقط)"
        EFFORT_ONLY = "effort_only", "شريك جهد فقط"
        EFFORT_AND_MONEY = "effort_and_money", "شريك جهد ومال"

    person = models.ForeignKey(
        Person,
        on_delete=models.PROTECT,
        related_name="participations",
    )
    kind = models.CharField(max_length=25, choices=Kind.choices, db_index=True)
    started_on = models.DateField()
    ended_on = models.DateField(null=True, blank=True)

    class Meta:
        db_table = "companies_participation"
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(
                fields=["person"],
                condition=Q(ended_on__isnull=True),
                name="uq_companies_one_active_participation_per_person",
            ),
        ]

    def __str__(self) -> str:
        return f"Participation#{self.pk} ({self.person.full_name} - {self.kind})"


class EffortAssignment(models.Model):
    """Append-only history of an effort partner's ratio in a subsidiary (DATA_MODEL.md §3 🔒).

    Rebalancing closes the open row by setting effective_to (once, from NULL to a date)
    and inserts new rows summing to 100%. No other field may ever be updated, and rows
    may never be deleted.
    """

    objects = AppendOnlyManager()

    participation = models.ForeignKey(
        Participation,
        on_delete=models.PROTECT,
        related_name="effort_assignments",
    )
    subsidiary = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="effort_assignments",
    )
    effort_ratio = models.DecimalField(max_digits=12, decimal_places=8)
    effective_from = models.DateField(db_index=True)
    effective_to = models.DateField(null=True, blank=True, db_index=True)
    decision_ref = models.CharField(max_length=150)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "companies_effort_assignment"
        ordering = ["subsidiary_id", "effective_from", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(effort_ratio__gt=Decimal("0")) & Q(effort_ratio__lte=Decimal("1")),
                name="chk_effort_assignment_ratio_bounds",
            ),
        ]

    def save(self, *args: Any, **kwargs: Any) -> None:
        if self.pk is not None and not kwargs.get("force_insert", False):
            update_fields = kwargs.get("update_fields")
            allow_close = getattr(self, "_allow_close_effective_to", False)
            if not allow_close or update_fields != ["effective_to"]:
                raise AppendOnlyViolationError(
                    "Model 'EffortAssignment' is append-only: UPDATE is forbidden."
                )
        super().save(*args, **kwargs)

    def delete(self, *args: Any, **kwargs: Any) -> tuple[int, dict[str, int]]:
        raise AppendOnlyViolationError(
            "Model 'EffortAssignment' is append-only: DELETE is forbidden."
        )

    def __str__(self) -> str:
        return (
            f"{self.subsidiary.name} / Participation#{self.participation_id}: "
            f"{self.effort_ratio} ({self.effective_from} -> {self.effective_to or 'open'})"
        )
