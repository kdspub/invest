"""Management command: import_migration_2025 (WORKFLOWS.md W2 & PHASES.md Phase 12)."""

from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.core.models import AppUser
from apps.imports.exceptions import ImportDomainError
from apps.imports.services import import_migration_2025_file


class Command(BaseCommand):
    help = "Import 2025 migration data and 1/1/2026 opening balances atomically."

    def add_arguments(self, parser: Any) -> None:
        default_sample = Path(settings.ROOT_DIR) / "docs" / "samples" / "migration_2025_sample.json"
        parser.add_argument(
            "--file",
            type=str,
            default=str(default_sample),
            help="Path to the 2025 migration JSON file.",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        file_path = Path(options["file"])
        admin_app_user = AppUser.objects.filter(role=AppUser.Role.ADMIN).first()
        actor = admin_app_user.user if admin_app_user else None

        try:
            batch = import_migration_2025_file(
                file_path=file_path,
                imported_by=actor,
            )
        except ImportDomainError as exc:
            raise CommandError(str(exc)) from exc

        self.stdout.write(
            self.style.SUCCESS(
                f"OK: Imported batch '{batch.batch_key}' "
                f"({batch.row_count} rows, status={batch.status})."
            )
        )
