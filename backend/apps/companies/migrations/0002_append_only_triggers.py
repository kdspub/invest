"""Migration: attach PostgreSQL append-only triggers for companies tables."""

from django.db import migrations

from apps.core.triggers import (
    drop_append_only_trigger_sql,
    make_append_only_trigger_sql,
)

EFFORT_ASSIGNMENT_TRIGGER_SQL = """
CREATE OR REPLACE FUNCTION prevent_effort_assignment_mutation()
RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Table "%" is append-only: DELETE is forbidden.', TG_TABLE_NAME
            USING ERRCODE = 'integrity_constraint_violation';
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF OLD.effective_to IS NULL
           AND NEW.effective_to IS NOT NULL
           AND NEW.id = OLD.id
           AND NEW.participation_id = OLD.participation_id
           AND NEW.subsidiary_id = OLD.subsidiary_id
           AND NEW.effort_ratio = OLD.effort_ratio
           AND NEW.effective_from = OLD.effective_from
           AND NEW.decision_ref = OLD.decision_ref
           AND NEW.created_at = OLD.created_at
        THEN
            RETURN NEW;
        END IF;

        RAISE EXCEPTION 'Table "%" is append-only: UPDATE is forbidden.', TG_TABLE_NAME
            USING ERRCODE = 'integrity_constraint_violation';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_companies_effort_assignment_append_only ON companies_effort_assignment;
CREATE TRIGGER trg_companies_effort_assignment_append_only
BEFORE UPDATE OR DELETE ON companies_effort_assignment
FOR EACH ROW
EXECUTE FUNCTION prevent_effort_assignment_mutation();
"""

EFFORT_ASSIGNMENT_REVERSE_SQL = """
DROP TRIGGER IF EXISTS trg_companies_effort_assignment_append_only ON companies_effort_assignment;
DROP FUNCTION IF EXISTS prevent_effort_assignment_mutation();
"""


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_triggers_and_default_rules"),
        ("companies", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(
            sql=make_append_only_trigger_sql("companies_company_split")
            + EFFORT_ASSIGNMENT_TRIGGER_SQL,
            reverse_sql=drop_append_only_trigger_sql("companies_company_split")
            + EFFORT_ASSIGNMENT_REVERSE_SQL,
        ),
    ]
