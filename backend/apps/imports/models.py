"""Models for import_batch (DATA_MODEL.md §10 & spec.md §19)."""

from django.conf import settings
from django.db import models


class ImportBatch(models.Model):
    """Tracks a migration import batch linking 1/1/2026 opening balances and 2025 final results."""

    class Status(models.TextChoices):
        PENDING = "pending", "قيد التنفيذ"
        COMPLETED = "completed", "مكتملة"
        FAILED = "failed", "فاشلة"

    batch_key = models.CharField(max_length=120, unique=True)
    kind = models.CharField(max_length=50, default="migration_2025", db_index=True)
    file_name = models.CharField(max_length=255)
    imported_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="import_batches",
    )
    imported_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    row_count = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "imports_import_batch"
        ordering = ["-imported_at", "-id"]

    def __str__(self) -> str:
        return f"ImportBatch#{self.pk} ({self.batch_key}, {self.status})"
