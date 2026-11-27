"""Management command: check_capital_balance (DATA_MODEL.md §11)."""

from typing import Any

from django.core.management.base import BaseCommand, CommandError

from apps.capital.exceptions import CapitalDomainError
from apps.capital.models import CapitalOperation
from apps.capital.services import (
    get_pool_balance,
    get_total_allocated_balance,
    get_total_unallocated_balance,
    verify_capital_balance,
)


class Command(BaseCommand):
    help = "Verify that Investor Capital == Allocated + Unallocated and Unallocated >= 0 globally."

    def handle(self, *args: Any, **options: Any) -> None:
        errors: list[str] = []

        for op in CapitalOperation.objects.all().order_by("id"):
            try:
                verify_capital_balance(operation=op)
            except CapitalDomainError as exc:
                errors.append(str(exc))

        try:
            verify_capital_balance()
        except CapitalDomainError as exc:
            errors.append(str(exc))

        if errors:
            raise CommandError("فشل فحص توازن رأس المال:\n" + "\n".join(errors))

        pool = get_pool_balance()
        allocated = get_total_allocated_balance()
        unallocated = get_total_unallocated_balance()
        self.stdout.write(
            self.style.SUCCESS(
                f"OK: check_capital_balance passed (pool={pool} == allocated={allocated} + unallocated={unallocated})."
            )
        )
