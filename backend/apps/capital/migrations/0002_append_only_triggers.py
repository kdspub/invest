"""Migration: attach PostgreSQL append-only triggers for capital movements."""

from django.db import migrations

from apps.core.triggers import (
    drop_append_only_trigger_sql,
    make_append_only_trigger_sql,
)


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_triggers_and_default_rules"),
        ("capital", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(
            sql=make_append_only_trigger_sql("capital_capital_movement")
            + make_append_only_trigger_sql("capital_allocation_movement"),
            reverse_sql=drop_append_only_trigger_sql("capital_capital_movement")
            + drop_append_only_trigger_sql("capital_allocation_movement"),
        ),
    ]
