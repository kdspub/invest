"""PostgreSQL trigger helpers to enforce append-only tables at the database level."""


APPEND_ONLY_FUNCTION_SQL = """
CREATE OR REPLACE FUNCTION prevent_append_only_mutation()
RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'Table "%" is append-only: % is forbidden.', TG_TABLE_NAME, TG_OP
        USING ERRCODE = 'integrity_constraint_violation';
END;
$$ LANGUAGE plpgsql;
"""


def make_append_only_trigger_sql(table_name: str) -> str:
    """Return SQL that attaches BEFORE UPDATE OR DELETE trigger to table_name."""
    trigger_name = f"trg_{table_name}_append_only"
    return f"""
    DROP TRIGGER IF EXISTS {trigger_name} ON {table_name};
    CREATE TRIGGER {trigger_name}
    BEFORE UPDATE OR DELETE ON {table_name}
    FOR EACH ROW
    EXECUTE FUNCTION prevent_append_only_mutation();
    """


def drop_append_only_trigger_sql(table_name: str) -> str:
    """Return SQL that removes the append-only trigger from table_name."""
    trigger_name = f"trg_{table_name}_append_only"
    return f"DROP TRIGGER IF EXISTS {trigger_name} ON {table_name};"
