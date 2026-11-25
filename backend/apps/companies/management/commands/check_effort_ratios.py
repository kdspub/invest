"""Management command: check_effort_ratios (DATA_MODEL.md §11)."""

from typing import Any

from django.core.management.base import BaseCommand, CommandError

from apps.companies.exceptions import CompanyDomainError
from apps.companies.models import Company
from apps.companies.services import validate_effort_ratios


class Command(BaseCommand):
    help = "Verify that sum(effort_ratio) == 100% on every day for all active subsidiaries."

    def handle(self, *args: Any, **options: Any) -> None:
        subsidiaries = list(
            Company.objects.filter(
                type=Company.CompanyType.SUBSIDIARY,
                is_active=True,
            ).order_by("id")
        )
        errors: list[str] = []

        for sub in subsidiaries:
            try:
                validate_effort_ratios(subsidiary=sub)
            except CompanyDomainError as exc:
                errors.append(f"[{sub.name}] {exc}")

        if errors:
            raise CommandError("فشل فحص نسب شركاء الجهد:\n" + "\n".join(errors))

        self.stdout.write(
            self.style.SUCCESS(
                f"OK: check_effort_ratios passed for {len(subsidiaries)} subsidiary companies."
            )
        )
