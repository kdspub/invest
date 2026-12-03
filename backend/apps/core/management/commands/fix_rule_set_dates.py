from datetime import date

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from apps.core.models import RuleSet
from apps.core.services import set_rule


class Command(BaseCommand):
    help = "D2: Append corrective rule_set versions for any latest rule still dated 1970-01-01."

    def handle(self, *args, **options):
        User = get_user_model()
        actor = User.objects.filter(is_superuser=True).order_by("id").first() or User.objects.order_by("id").first()
        if actor is None:
            self.stdout.write(self.style.WARNING("No user found; skipping."))
            return

        epoch = date(1970, 1, 1)
        target_date = date(2026, 1, 1)
        keys = RuleSet.objects.values_list("key", flat=True).distinct()
        updated = 0
        for key in keys:
            latest = RuleSet.objects.filter(key=key).order_by("-version").first()
            if latest and latest.effective_from == epoch:
                set_rule(
                    key=latest.key,
                    value=latest.value,
                    effective_from=target_date,
                    created_by=actor,
                    reason="تصحيح تاريخ السريان الافتراضي (D2)",
                )
                updated += 1
        self.stdout.write(self.style.SUCCESS(f"Updated {updated} rule_set keys to {target_date}."))
