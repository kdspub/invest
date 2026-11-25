"""Migration: attach PostgreSQL append-only trigger for assets_depreciation_entry."""

from django.db import migrations

from apps.core.triggers import (
    drop_append_only_trigger_sql,
    make_append_only_trigger_sql,
)


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_triggers_and_default_rules"),
        ("assets", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(
            sql=make_append_only_trigger_sql("assets_depreciation_entry"),
            reverse_sql=drop_append_only_trigger_sql("assets_depreciation_entry"),
        ),
    ]
