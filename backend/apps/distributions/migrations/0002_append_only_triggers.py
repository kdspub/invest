"""Migration: attach PostgreSQL append-only triggers for distributions tables."""

from django.db import migrations

from apps.core.triggers import (
    drop_append_only_trigger_sql,
    make_append_only_trigger_sql,
)


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_triggers_and_default_rules"),
        ("distributions", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(
            sql=make_append_only_trigger_sql("distributions_distribution_line")
            + make_append_only_trigger_sql("distributions_entitlement")
            + make_append_only_trigger_sql("distributions_payment"),
            reverse_sql=drop_append_only_trigger_sql("distributions_distribution_line")
            + drop_append_only_trigger_sql("distributions_entitlement")
            + drop_append_only_trigger_sql("distributions_payment"),
        ),
    ]
