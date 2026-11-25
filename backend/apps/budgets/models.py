"""Models for budget_item, budget, budget_line, budget_line_edit 🔒, company_result, and grant_share 🔒."""

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.companies.models import Company
from apps.core.models import AppendOnlyModel, BaseAuditedModel, FiscalYear


class BudgetItem(models.Model):
    """Fixed catalog of budget items with Arabic names in spec.md §7 order (DATA_MODEL.md §5)."""

    class Section(models.TextChoices):
        ASSET = "asset", "الأصول"
        LIABILITY = "liability", "الخصوم"

    code = models.CharField(max_length=80, primary_key=True)
    section = models.CharField(max_length=20, choices=Section.choices, db_index=True)
    group_code = models.CharField(max_length=60, db_index=True)
    name_ar = models.CharField(max_length=150)
    is_derived = models.BooleanField(default=False)
    derived_source = models.CharField(max_length=100, blank=True, default="")
    sort_order = models.PositiveSmallIntegerField(unique=True)

    class Meta:
        db_table = "budgets_budget_item"
        ordering = ["sort_order"]

    def __str__(self) -> str:
        return f"{self.sort_order}. {self.name_ar} ({self.code})"


class Budget(BaseAuditedModel):
    """Annual closing budget for a subsidiary company (DATA_MODEL.md §5 & spec.md §7)."""

    class Kind(models.TextChoices):
        ORIGINAL = "original", "أصلية"
        CORRECTION = "correction", "تصحيحية"

    class Status(models.TextChoices):
        DRAFT = "draft", "مسودة"
        SUBMITTED = "submitted", "مقدَّمة"
        APPROVED = "approved", "معتمدة"
        SUPERSEDED = "superseded", "مستبدَلة"

    subsidiary = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="budgets",
    )
    fiscal_year = models.ForeignKey(
        FiscalYear,
        on_delete=models.PROTECT,
        related_name="budgets",
    )
    version = models.PositiveIntegerField(default=1)
    kind = models.CharField(
        max_length=20,
        choices=Kind.choices,
        default=Kind.ORIGINAL,
        db_index=True,
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    supersedes = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="superseded_by",
    )
    correction_reason = models.TextField(blank=True, default="")
    prev_result = models.DecimalField(max_digits=18, decimal_places=2, null=True, blank=True)
    diff_ratio = models.DecimalField(max_digits=12, decimal_places=8, null=True, blank=True)
    needs_review = models.BooleanField(default=False)
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="budgets_submitted",
    )
    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="budgets_approved",
    )
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "budgets_budget"
        ordering = ["subsidiary_id", "fiscal_year_id", "version"]
        constraints = [
            models.UniqueConstraint(
                fields=["subsidiary", "fiscal_year", "version"],
                name="uq_budgets_subsidiary_year_version",
            ),
            models.UniqueConstraint(
                fields=["subsidiary", "fiscal_year"],
                condition=Q(kind="original", status="approved"),
                name="uq_budgets_one_approved_original_per_sub_year",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"Budget({self.subsidiary.name}, {self.fiscal_year.label}, "
            f"v{self.version}, {self.status})"
        )


class BudgetLine(models.Model):
    """Line item value in a budget; derived lines are snapshotted upon approval."""

    class Source(models.TextChoices):
        MANUAL = "manual", "يدوي"
        DERIVED = "derived", "مشتق"

    budget = models.ForeignKey(
        Budget,
        on_delete=models.CASCADE,
        related_name="lines",
    )
    item = models.ForeignKey(
        BudgetItem,
        on_delete=models.PROTECT,
        db_column="item_code",
        related_name="budget_lines",
    )
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    source = models.CharField(max_length=20, choices=Source.choices)
    last_edited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="budget_lines_edited",
    )

    class Meta:
        db_table = "budgets_budget_line"
        ordering = ["budget_id", "item__sort_order"]
        constraints = [
            models.UniqueConstraint(
                fields=["budget", "item"],
                name="uq_budgets_budget_line_item",
            ),
        ]

    def __str__(self) -> str:
        return f"BudgetLine(Budget#{self.budget_id}, {self.item_id}={self.amount})"


class BudgetLineEdit(AppendOnlyModel):
    """Append-only edit history for manual budget lines (DATA_MODEL.md §5 🔒)."""

    budget_line = models.ForeignKey(
        BudgetLine,
        on_delete=models.PROTECT,
        related_name="edits",
    )
    old_amount = models.DecimalField(max_digits=18, decimal_places=2)
    new_amount = models.DecimalField(max_digits=18, decimal_places=2)
    edited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="budget_line_edits",
    )
    edited_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "budgets_budget_line_edit"
        ordering = ["edited_at", "id"]

    def __str__(self) -> str:
        return f"BudgetLineEdit(Line#{self.budget_line_id}: {self.old_amount} -> {self.new_amount})"


class CompanyResult(BaseAuditedModel):
    """Approved financial result of a subsidiary company derived 1:1 from an approved budget."""

    class ResultType(models.TextChoices):
        PROFIT = "profit", "ربح"
        LOSS = "loss", "خسارة"
        ZERO = "zero", "صفر"

    budget = models.OneToOneField(
        Budget,
        on_delete=models.PROTECT,
        related_name="company_result",
    )
    result_before_grants = models.DecimalField(max_digits=18, decimal_places=2)
    grants_total = models.DecimalField(max_digits=18, decimal_places=2)
    net_result = models.DecimalField(max_digits=18, decimal_places=2)
    result_type = models.CharField(max_length=15, choices=ResultType.choices)
    status = models.CharField(max_length=20, default="approved")
    rule_set_version = models.PositiveIntegerField(default=1)

    class Meta:
        db_table = "budgets_company_result"
        ordering = ["budget_id"]

    def __str__(self) -> str:
        return (
            f"CompanyResult(Budget#{self.budget_id}, net={self.net_result}, "
            f"type={self.result_type})"
        )


class GrantShare(AppendOnlyModel):
    """Append-only grant share (PrimeShare) created only when result_before_grants > 0 (DATA_MODEL.md §5 🔒)."""

    class Category(models.TextChoices):
        STAFF = "staff", "منح الموظفين"
        CHARITY = "charity", "المشاريع الخيرية"
        SADAQA = "sadaqa", "صدقة جارية"

    result = models.ForeignKey(
        CompanyResult,
        on_delete=models.PROTECT,
        related_name="grant_shares",
    )
    category = models.CharField(max_length=20, choices=Category.choices)
    rate = models.DecimalField(max_digits=12, decimal_places=8)
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "budgets_grant_share"
        ordering = ["result_id", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["result", "category"],
                name="uq_budgets_grant_share_result_category",
            ),
        ]

    def __str__(self) -> str:
        return f"GrantShare(Result#{self.result_id}, {self.category}={self.amount})"
