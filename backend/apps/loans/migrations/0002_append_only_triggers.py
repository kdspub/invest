"""Migration: attach PostgreSQL append-only trigger for loans_loan_repayment."""

from django.db import migrations

from apps.core.triggers import (
    drop_append_only_trigger_sql,
    make_append_only_trigger_sql,
)


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_triggers_and_default_rules"),
        ("loans", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(
            sql=make_append_only_trigger_sql("loans_loan_repayment"),
            reverse_sql=drop_append_only_trigger_sql("loans_loan_repayment"),
        ),
    ]
