"""Management command: check_approver_separation (DATA_MODEL.md §11)."""

from typing import Any

from django.core.management.base import BaseCommand, CommandError

from apps.assets.models import Asset
from apps.budgets.models import Budget
from apps.core.models import AppUser
from apps.core.permissions import is_admin_user
from apps.distributions.models import Distribution
from apps.loans.models import IntercompanyLoan
from apps.zakat.models import ZakatCalculation


class Command(BaseCommand):
    help = "Verify that only the single admin user has approved any record."

    def handle(self, *args: Any, **options: Any) -> None:
        errors: list[str] = []

        admin_count = AppUser.objects.filter(role=AppUser.Role.ADMIN).count()
        if admin_count > 1:
            errors.append(f"Found {admin_count} admin AppUser records (maximum 1 allowed).")

        checks: list[tuple[str, Any]] = [
            (
                "Budget",
                Budget.objects.filter(approved_by__isnull=False).select_related("approved_by"),
            ),
            (
                "Asset",
                Asset.objects.filter(approved_by__isnull=False).select_related("approved_by"),
            ),
            (
                "IntercompanyLoan",
                IntercompanyLoan.objects.filter(approved_by__isnull=False).select_related(
                    "approved_by"
                ),
            ),
            (
                "Distribution",
                Distribution.objects.filter(approved_by__isnull=False).select_related(
                    "approved_by"
                ),
            ),
            (
                "ZakatCalculation",
                ZakatCalculation.objects.filter(approved_by__isnull=False).select_related(
                    "approved_by"
                ),
            ),
        ]

        total_checked = 0
        for label, qs in checks:
            for obj in qs:
                total_checked += 1
                approver = obj.approved_by
                if not is_admin_user(approver):
                    uname = getattr(approver, "username", approver)
                    errors.append(
                        f"[{label}#{obj.pk}] approved by non-admin user '{uname}'."
                    )

        if errors:
            raise CommandError("فشل فحص فصل صلاحية الاعتماد:\n" + "\n".join(errors))

        self.stdout.write(
            self.style.SUCCESS(
                f"OK: check_approver_separation passed ({total_checked} approved records checked)."
            )
        )
