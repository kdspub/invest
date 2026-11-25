"""Core models: abstract base models, FiscalYear, RuleSet, and AuditLog."""

from typing import Any

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from .exceptions import AppendOnlyViolationError


class AppendOnlyQuerySet(models.QuerySet):
    """QuerySet that forbids bulk update and delete on append-only tables."""

    def update(self, **kwargs: Any) -> int:
        raise AppendOnlyViolationError(
            f"Table '{self.model._meta.db_table}' is append-only: UPDATE is forbidden."
        )

    def delete(self) -> tuple[int, dict[str, int]]:
        raise AppendOnlyViolationError(
            f"Table '{self.model._meta.db_table}' is append-only: DELETE is forbidden."
        )


class AppendOnlyManager(models.Manager.from_queryset(AppendOnlyQuerySet)):  # type: ignore[misc]
    """Manager enforcing append-only behavior on QuerySets."""


class AppendOnlyModel(models.Model):
    """Abstract mixin/base model that forbids UPDATE and DELETE in the service/ORM layer."""

    objects = AppendOnlyManager()

    class Meta:
        abstract = True

    def save(self, *args: Any, **kwargs: Any) -> None:
        if self.pk is not None and not kwargs.get("force_insert", False):
            raise AppendOnlyViolationError(
                f"Model '{self.__class__.__name__}' is append-only: UPDATE is forbidden."
            )
        super().save(*args, **kwargs)

    def delete(self, *args: Any, **kwargs: Any) -> tuple[int, dict[str, int]]:
        raise AppendOnlyViolationError(
            f"Model '{self.__class__.__name__}' is append-only: DELETE is forbidden."
        )


class BaseAuditedModel(models.Model):
    """Abstract base model with common tracking fields (DATA_MODEL.md §1)."""

    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="%(app_label)s_%(class)s_created",
    )
    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="%(app_label)s_%(class)s_updated",
    )

    class Meta:
        abstract = True


class FiscalYear(BaseAuditedModel):
    """Commercial / fiscal year (DATA_MODEL.md §2)."""

    label = models.CharField(max_length=32, unique=True)
    start_date = models.DateField()
    end_date = models.DateField()
    days_count = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "core_fiscal_year"
        ordering = ["start_date"]

    def save(self, *args: Any, **kwargs: Any) -> None:
        if self.start_date and self.end_date:
            self.days_count = (self.end_date - self.start_date).days + 1
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.label} ({self.start_date} -> {self.end_date}, {self.days_count} days)"


class RuleSet(AppendOnlyModel):
    """Append-only versioned settings and rules (DATA_MODEL.md §2 🔒)."""

    key = models.CharField(max_length=100, db_index=True)
    value = models.JSONField()
    version = models.PositiveIntegerField()
    effective_from = models.DateField(db_index=True)
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="rule_sets_created",
    )

    class Meta:
        db_table = "core_rule_set"
        ordering = ["key", "-effective_from", "-version"]
        constraints = [
            models.UniqueConstraint(
                fields=["key", "version"],
                name="uq_core_rule_set_key_version",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.key}@v{self.version} (from {self.effective_from})"


class AuditLog(AppendOnlyModel):
    """Append-only audit log written inside the active transaction (DATA_MODEL.md §10 🔒)."""

    at = models.DateTimeField(default=timezone.now, editable=False, db_index=True)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    action = models.CharField(max_length=120, db_index=True)
    object_type = models.CharField(max_length=120, db_index=True)
    object_id = models.CharField(max_length=120, db_index=True)
    old_value = models.JSONField(null=True, blank=True)
    new_value = models.JSONField(null=True, blank=True)
    reason = models.TextField(blank=True, default="")
    decision_ref = models.CharField(max_length=150, blank=True, default="")
    effective_on = models.DateField(null=True, blank=True)
    entered_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        db_table = "core_audit_log"
        ordering = ["-at", "-id"]

    def __str__(self) -> str:
        return f"[{self.at}] {self.action} on {self.object_type}#{self.object_id}"


class AppUser(BaseAuditedModel):
    """Application user profile linking User to role and person (DATA_MODEL.md §10)."""

    class Role(models.TextChoices):
        ADMIN = "admin", "مدير النظام (admin)"
        EFFORT_PARTNER = "effort_partner", "شريك جهد"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="app_user",
    )
    role = models.CharField(max_length=25, choices=Role.choices, db_index=True)
    person = models.ForeignKey(
        "companies.Person",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="app_users",
    )

    class Meta:
        db_table = "core_app_user"
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(
                fields=["role"],
                condition=Q(role="admin"),
                name="uq_core_single_admin_app_user",
            ),
        ]

    def __str__(self) -> str:
        return f"AppUser({self.user.username}, role={self.role})"
