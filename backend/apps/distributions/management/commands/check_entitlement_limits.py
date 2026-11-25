"""Management command: check_entitlement_limits (DATA_MODEL.md §11)."""

from decimal import Decimal
from typing import Any

from django.core.management.base import BaseCommand, CommandError

from apps.distributions.models import Entitlement
from apps.distributions.services import (
    get_entitlement_paid_total,
    get_entitlement_reinvested_total,
)
from calc.rounding import round_money

ZERO = Decimal("0.00")


class Command(BaseCommand):
    help = "Verify that payments + reinvest_amount <= entitlement.amount."

    def handle(self, *args: Any, **options: Any) -> None:
        entitlements = list(Entitlement.objects.filter(amount__gt=ZERO).order_by("id"))
        errors: list[str] = []

        for ent in entitlements:
            paid = get_entitlement_paid_total(ent)
            reinvested = get_entitlement_reinvested_total(ent)
            used = round_money(paid + reinvested)
            if used > round_money(ent.amount):
                errors.append(
                    f"[Entitlement#{ent.pk}] paid ({paid}) + reinvested ({reinvested}) "
                    f"= {used} > amount ({ent.amount})"
                )

        if errors:
            raise CommandError("فشل فحص حدود الاستحقاقات:\n" + "\n".join(errors))

        self.stdout.write(
            self.style.SUCCESS(
                f"OK: check_entitlement_limits passed for {len(entitlements)} entitlements."
            )
        )
