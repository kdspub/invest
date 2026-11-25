"""Migration: attach PostgreSQL append-only triggers and seed default settings from SETTINGS.md."""

from datetime import date
from typing import Any

from django.db import migrations

from apps.core.triggers import (
    APPEND_ONLY_FUNCTION_SQL,
    drop_append_only_trigger_sql,
    make_append_only_trigger_sql,
)

DEFAULT_RULES: list[tuple[str, Any]] = [
    ("fiscal_year_start", {"month": 1, "day": 1}),
    ("zakat_rate", "0.026"),
    (
        "asset_categories",
        [
            "تهيئة المحلات",
            "معدات النقل",
            "العتاد والتجهيزات",
            "التجهيزات الاجتماعية",
        ],
    ),
    ("reconciliation_threshold", "0.5"),
    ("withdraw_deadline", {"month": 8, "day": 1}),
    ("withdraw_grace_days", 30),
]


def seed_default_rules(apps: Any, schema_editor: Any) -> None:
    """Seed default settings defined in SETTINGS.md (excluding nisab and grant rates)."""
    RuleSet = apps.get_model("core", "RuleSet")
    effective_from = date(2025, 1, 1)
    for key, value in DEFAULT_RULES:
        if not RuleSet.objects.filter(key=key).exists():
            RuleSet.objects.create(
                key=key,
                value=value,
                version=1,
                effective_from=effective_from,
            )


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(
            sql=APPEND_ONLY_FUNCTION_SQL
            + make_append_only_trigger_sql("core_rule_set")
            + make_append_only_trigger_sql("core_audit_log"),
            reverse_sql=drop_append_only_trigger_sql("core_rule_set")
            + drop_append_only_trigger_sql("core_audit_log")
            + "DROP FUNCTION IF EXISTS prevent_append_only_mutation();",
        ),
        migrations.RunPython(seed_default_rules, reverse_code=migrations.RunPython.noop),
    ]
