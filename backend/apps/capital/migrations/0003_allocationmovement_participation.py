"""Migration: add participation and source_capital_movement to AllocationMovement and backfill existing rows dynamically."""

from decimal import Decimal
import django.db.models.deletion
from django.db import migrations, models

from apps.core.triggers import (
    drop_append_only_trigger_sql,
    make_append_only_trigger_sql,
)


def backfill_allocation_participations(apps, schema_editor) -> None:
    """Dynamically link existing allocation movements to their matching operation capital movements."""
    CapitalOperation = apps.get_model("capital", "CapitalOperation")
    AllocationMovement = apps.get_model("capital", "AllocationMovement")
    CapitalMovement = apps.get_model("capital", "CapitalMovement")

    for op in CapitalOperation.objects.all().order_by("id"):
        cap_movs = list(CapitalMovement.objects.filter(operation=op).order_by("id"))
        alloc_movs = list(AllocationMovement.objects.filter(operation=op).order_by("id"))
        if not alloc_movs or not cap_movs:
            continue

        cap_sum = sum((cm.amount for cm in cap_movs), Decimal("0.00"))
        alloc_sum = sum((am.amount for am in alloc_movs), Decimal("0.00"))
        if cap_sum != alloc_sum:
            raise RuntimeError(
                f"Operation #{op.id} has mismatched capital_movements sum ({cap_sum}) vs allocation_movements sum ({alloc_sum})."
            )

        if len(cap_movs) == 1:
            cm = cap_movs[0]
            for am in alloc_movs:
                if am.effective_on != cm.effective_on:
                    raise RuntimeError(
                        f"Operation #{op.id} has mismatched effective_on between CapitalMovement#{cm.id} ({cm.effective_on}) and AllocationMovement#{am.id} ({am.effective_on})."
                    )
                AllocationMovement.objects.filter(pk=am.pk).update(
                    participation_id=cm.participation_id,
                    source_capital_movement_id=cm.pk,
                )


class Migration(migrations.Migration):
    dependencies = [
        ("companies", "0002_append_only_triggers"),
        ("capital", "0002_append_only_triggers"),
    ]

    operations = [
        migrations.AddField(
            model_name="allocationmovement",
            name="participation",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="allocation_movements",
                to="companies.participation",
            ),
        ),
        migrations.AddField(
            model_name="allocationmovement",
            name="source_capital_movement",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="derived_allocations",
                to="capital.capitalmovement",
            ),
        ),
        migrations.RunSQL(
            sql=drop_append_only_trigger_sql("capital_allocation_movement"),
            reverse_sql=make_append_only_trigger_sql("capital_allocation_movement"),
        ),
        migrations.RunPython(
            backfill_allocation_participations,
            reverse_code=migrations.RunPython.noop,
        ),
        migrations.RunSQL(
            sql=make_append_only_trigger_sql("capital_allocation_movement"),
            reverse_sql=drop_append_only_trigger_sql("capital_allocation_movement"),
        ),
    ]
