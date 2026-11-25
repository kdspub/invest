"""Migration: attach PostgreSQL append-only triggers for zakat tables."""

from django.db import migrations

from apps.core.triggers import (
    drop_append_only_trigger_sql,
    make_append_only_trigger_sql,
)


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_triggers_and_default_rules"),
        ("zakat", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(
            sql=make_append_only_trigger_sql("zakat_zakat_component")
            + make_append_only_trigger_sql("zakat_zakat_advance_allocation")
            + make_append_only_trigger_sql("zakat_zakat_carryover"),
            reverse_sql=drop_append_only_trigger_sql("zakat_zakat_component")
            + drop_append_only_trigger_sql("zakat_zakat_advance_allocation")
            + drop_append_only_trigger_sql("zakat_zakat_carryover"),
        ),
    ]
