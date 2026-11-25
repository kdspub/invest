"""Migration: attach PostgreSQL append-only triggers and seed budget_item catalog (spec.md §7)."""

from typing import Any

from django.db import migrations

from apps.core.triggers import (
    drop_append_only_trigger_sql,
    make_append_only_trigger_sql,
)

# Exact order and Arabic names from spec.md §7
BUDGET_ITEMS: list[tuple[str, str, str, str, bool, str, int]] = [
    # أولاً: الأصول - 1. الاستثمارات (مشتقة من سجل الأصول)
    ("inv_shop_fitout", "asset", "investments", "تهيئة المحلات", True, "assets", 1),
    ("inv_transport_equip", "asset", "investments", "معدات النقل", True, "assets", 2),
    ("inv_machinery_equip", "asset", "investments", "العتاد والتجهيزات", True, "assets", 3),
    ("inv_social_equip", "asset", "investments", "التجهيزات الاجتماعية", True, "assets", 4),
    # 2. المخزونات
    ("stock_raw_goods", "asset", "inventories", "المواد الأولية والسلع", False, "", 5),
    ("stock_semi_finished", "asset", "inventories", "المخزونات نصف المصنعة", False, "", 6),
    # 3. الحقوق والمستحقات
    ("rec_customers", "asset", "receivables", "مستحقات لدى الزبائن", False, "", 7),
    ("rec_other_units", "asset", "receivables", "مستحقات الوحدات الأخرى", True, "loans", 8),
    ("adv_suppliers", "asset", "receivables", "تسبيقات للموردين", False, "", 9),
    ("rec_other", "asset", "receivables", "مستحقات أخرى", False, "", 10),
    ("adv_collaborators", "asset", "receivables", "تسبيق رواتب المتعاونين", False, "", 11),
    ("adv_rent", "asset", "receivables", "تسبيق الكراء", False, "", 12),
    ("adv_partners", "asset", "receivables", "تسبيقات للشركاء", False, "", 13),
    ("adv_sadaqa", "asset", "receivables", "تسبيقات الصدقة", False, "", 14),
    ("adv_zakat", "asset", "receivables", "تسبيقات الزكاة", False, "", 15),
    # 4. السيولة
    ("cash_treasury", "asset", "liquidity", "الخزينة", False, "", 16),
    ("bank_current", "asset", "liquidity", "الحساب الجاري البنكي", False, "", 17),
    # ثانياً: الخصوم - 1. رؤوس الأموال والأموال الخاصة
    ("partners_capital", "liability", "capital", "رؤوس أموال الشركاء", True, "allocation", 18),
    # 2. الديون
    ("debts_suppliers", "liability", "debts", "ديون الموردين", False, "", 19),
    ("debts_other_units", "liability", "debts", "ديون الوحدات الأخرى", True, "loans", 20),
    ("debts_collaborators", "liability", "debts", "ديون المتعاونين", False, "", 21),
    ("debts_customers", "liability", "debts", "ديون الزبائن", False, "", 22),
    ("debts_rent", "liability", "debts", "ديون الكراء", False, "", 23),
    ("debts_social_security", "liability", "debts", "الضمان الاجتماعي", False, "", 24),
    ("debts_misc", "liability", "debts", "ديون مختلفة", False, "", 25),
    (
        "debts_misc_derived",
        "liability",
        "debts",
        "ديون مختلفة (مكوّن مشتق - مستحقات غير مسحوبة)",
        True,
        "entitlements",
        26,
    ),
    # 3. النتيجة قبل خصم المنح
    (
        "result_before_grants",
        "liability",
        "result_before_grants",
        "النتيجة قبل خصم المنح",
        True,
        "equation",
        27,
    ),
    # 4. المنح
    ("grant_staff", "liability", "grants", "منح الموظفين", True, "rule_set", 28),
    ("grant_charity", "liability", "grants", "المشاريع الخيرية", True, "rule_set", 29),
    ("grant_sadaqa", "liability", "grants", "صدقة جارية", True, "rule_set", 30),
    # 5. النتيجة الصافية للدورة
    ("net_result", "liability", "net_result", "النتيجة الصافية للدورة", True, "equation", 31),
]


def seed_budget_items(apps: Any, schema_editor: Any) -> None:
    """Seed the fixed catalog of Arabic budget items."""
    BudgetItem = apps.get_model("budgets", "BudgetItem")
    for code, section, group_code, name_ar, is_derived, derived_source, order in BUDGET_ITEMS:
        BudgetItem.objects.update_or_create(
            code=code,
            defaults={
                "section": section,
                "group_code": group_code,
                "name_ar": name_ar,
                "is_derived": is_derived,
                "derived_source": derived_source,
                "sort_order": order,
            },
        )


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_triggers_and_default_rules"),
        ("budgets", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(
            sql=make_append_only_trigger_sql("budgets_budget_line_edit")
            + make_append_only_trigger_sql("budgets_grant_share"),
            reverse_sql=drop_append_only_trigger_sql("budgets_budget_line_edit")
            + drop_append_only_trigger_sql("budgets_grant_share"),
        ),
        migrations.RunPython(seed_budget_items, reverse_code=migrations.RunPython.noop),
    ]
