"""Services for 2025 migration import (spec.md §19 & WORKFLOWS.md W2)."""

import json
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.assets.services import approve_asset, create_asset
from apps.budgets.models import Budget, BudgetItem, BudgetLine, CompanyResult
from apps.capital.services import opening_balance, verify_capital_balance
from apps.companies.models import Company, Participation
from apps.companies.services import (
    create_company,
    create_participation,
    create_person,
    rebalance_effort_assignments,
    set_company_split,
    validate_effort_ratios,
)
from apps.core.exceptions import CoreDomainError
from apps.core.models import FiscalYear
from apps.core.services import audit, create_fiscal_year, get_rule
from apps.distributions.models import Distribution, DistributionLine, Entitlement
from apps.distributions.services import record_payment
from apps.zakat.models import ZakatCalculation, ZakatCarryover
from calc.rounding import round_money

from .exceptions import ImportValidationError
from .models import ImportBatch

ZERO = Decimal("0.00")


def import_migration_2025_file(
    *,
    file_path: Path | str,
    imported_by: Any = None,
) -> ImportBatch:
    """Load JSON migration file from disk and execute atomic 2025 migration import."""
    path = Path(file_path)
    if not path.exists():
        raise ImportValidationError(f"ملف الاستيراد غير موجود: {path}")
    payload = json.loads(path.read_text(encoding="utf-8"))
    return import_migration_2025_payload(
        payload=payload,
        file_name=path.name,
        imported_by=imported_by,
    )


@transaction.atomic
def import_migration_2025_payload(
    *,
    payload: dict[str, Any],
    file_name: str,
    imported_by: Any = None,
) -> ImportBatch:
    """Atomically import 1/1/2026 opening balances and 2025 final results (WORKFLOWS.md W2).

    - Idempotent on `batch_key`: re-importing the same batch returns the existing completed batch.
    - Opening capital on 1/1/2026 is imported as a single balanced `opening_balance` operation
      (net of 2025 losses and reinvestments, with NO 2025 capital movements).
    - 2025 results, distributions, entitlements, and zakat are imported as final approved records
      without recalculation.
    - Runs `verify_capital_balance()` and `validate_effort_ratios()` before committing.
    """
    batch_key = str(payload.get("batch_key") or file_name)
    existing = ImportBatch.objects.filter(batch_key=batch_key).first()
    if existing is not None:
        return existing

    try:
        row_count = 0
        fy_2025 = FiscalYear.objects.filter(label="2025").first()
        if fy_2025 is None:
            fy_2025 = create_fiscal_year(year=2025, created_by=imported_by)
        fy_2026 = FiscalYear.objects.filter(label="2026").first()
        if fy_2026 is None:
            fy_2026 = create_fiscal_year(year=2026, created_by=imported_by)

        # 1. Parent company and subsidiaries
        parent_data = payload["parent_company"]
        create_company(
            name=str(parent_data["name"]),
            founded_on=date.fromisoformat(str(parent_data["founded_on"])),
            company_type=Company.CompanyType.PARENT,
            sector=str(parent_data.get("sector", "")),
            actor=imported_by,
            decision_ref=f"IMPORT-{batch_key}",
        )
        row_count += 1

        subs_by_name: dict[str, Company] = {}
        for sub_data in payload.get("subsidiaries", []):
            sub = create_company(
                name=str(sub_data["name"]),
                founded_on=date.fromisoformat(str(sub_data["founded_on"])),
                company_type=Company.CompanyType.SUBSIDIARY,
                sector=str(sub_data.get("sector", "")),
                actor=imported_by,
                decision_ref=f"IMPORT-{batch_key}",
            )
            subs_by_name[sub.name] = sub
            set_company_split(
                subsidiary=sub,
                effort_share=Decimal(str(sub_data["effort_share"])),
                money_share=Decimal(str(sub_data["money_share"])),
                effective_from=date(2026, 1, 1),
                decision_ref=f"IMPORT-SPLIT-{batch_key}",
                actor=imported_by,
            )
            row_count += 1

        # 2. Persons, participations, effort ratios, and opening capital lines
        parts_by_code: dict[str, Participation] = {}
        capital_lines: list[tuple[Participation, Decimal]] = []
        effort_by_sub: dict[str, list[tuple[Participation, Decimal]]] = {
            name: [] for name in subs_by_name
        }

        for p_data in payload.get("participants", []):
            code = str(p_data["code"])
            person = create_person(
                full_name=str(p_data["full_name"]),
                phone=str(p_data.get("phone", "")),
                actor=imported_by,
            )
            part = create_participation(
                person=person,
                kind=str(p_data["kind"]),
                started_on=date.fromisoformat(str(p_data["started_on"])),
                actor=imported_by,
                decision_ref=f"IMPORT-PART-{batch_key}",
            )
            parts_by_code[code] = part
            row_count += 1

            cap_amt = round_money(Decimal(str(p_data.get("opening_capital_2026", "0.00"))))
            if cap_amt > ZERO:
                capital_lines.append((part, cap_amt))

            for eff_item in p_data.get("effort_ratios", []):
                sub_name = str(eff_item["subsidiary"])
                ratio = Decimal(str(eff_item["ratio"]))
                effort_by_sub[sub_name].append((part, ratio))

        for sub_name, assignments in effort_by_sub.items():
            rebalance_effort_assignments(
                subsidiary=subs_by_name[sub_name],
                effective_from=date(2026, 1, 1),
                assignments=assignments,
                decision_ref=f"IMPORT-EFF-{batch_key}",
                actor=imported_by,
            )

        # 3. Opening capital balance on 1/1/2026 (single balanced operation, NO 2025 movements)
        allocation_lines: list[tuple[Company, Decimal]] = []
        for alloc_item in payload.get("opening_allocations_2026", []):
            sub = subs_by_name[str(alloc_item["subsidiary"])]
            amt = round_money(Decimal(str(alloc_item["amount"])))
            allocation_lines.append((sub, amt))
            row_count += 1

        opening_balance(
            effective_on=date(2026, 1, 1),
            capital_lines=capital_lines,
            allocation_lines=allocation_lines,
            decision_ref=f"IMPORT-OPENING-2026-{batch_key}",
            performed_by=imported_by,
            note="الأرصدة الافتتاحية الصافية في 1 جانفي 2026 (ترحيل 2025)",
        )

        # 4. Assets at original value and original acquired_on date
        for asset_data in payload.get("assets", []):
            sub = subs_by_name[str(asset_data["subsidiary"])]
            asset = create_asset(
                subsidiary=sub,
                category=str(asset_data["category"]),
                name=str(asset_data["name"]),
                original_value=Decimal(str(asset_data["original_value"])),
                acquired_on=date.fromisoformat(str(asset_data["acquired_on"])),
                useful_life_years=int(asset_data["useful_life_years"]),
                entered_by=imported_by,
                decision_ref=f"IMPORT-ASSET-{batch_key}",
            )
            approve_asset(asset=asset, approved_by=imported_by)
            row_count += 1

        # 5. 2025 final results, distributions, and entitlements (imported without recalculation)
        now = timezone.now()
        catalog_items = list(BudgetItem.objects.all().order_by("sort_order"))

        for res_data in payload.get("results_2025", []):
            sub = subs_by_name[str(res_data["subsidiary"])]
            rbg = round_money(Decimal(str(res_data["result_before_grants"])))
            grants_total = round_money(Decimal(str(res_data.get("grants_total", "0.00"))))
            net_res = round_money(Decimal(str(res_data["net_result"])))
            r_type = (
                CompanyResult.ResultType.PROFIT
                if net_res > ZERO
                else (
                    CompanyResult.ResultType.LOSS
                    if net_res < ZERO
                    else CompanyResult.ResultType.ZERO
                )
            )

            b_2025 = Budget.objects.create(
                subsidiary=sub,
                fiscal_year=fy_2025,
                version=1,
                kind=Budget.Kind.ORIGINAL,
                status=Budget.Status.APPROVED,
                submitted_by=imported_by,
                submitted_at=now,
                approved_by=imported_by,
                approved_at=now,
                created_by=imported_by,
                updated_by=imported_by,
            )

            # Populate snapshot lines satisfying Assets == Capital + Debts + ResultBeforeGrants
            cap_2025 = round_money(Decimal(str(res_data.get("capital_2025", "500000.00"))))
            debts_2025 = round_money(
                Decimal(
                    str(
                        res_data.get(
                            "debts_2025",
                            str(abs(rbg)) if rbg < ZERO else "0.00",
                        )
                    )
                )
            )
            assets_2025 = round_money(cap_2025 + debts_2025 + rbg)

            for item in catalog_items:
                amt = ZERO
                if item.code == "bank_current":
                    amt = assets_2025
                elif item.code == "partners_capital":
                    amt = cap_2025
                elif item.code == "debts_suppliers":
                    amt = debts_2025
                elif item.code == "result_before_grants":
                    amt = rbg
                elif item.code == "net_result":
                    amt = net_res
                BudgetLine.objects.create(
                    budget=b_2025,
                    item=item,
                    amount=amt,
                    source=BudgetLine.Source.DERIVED
                    if item.is_derived
                    else BudgetLine.Source.MANUAL,
                    last_edited_by=imported_by,
                )

            comp_res = CompanyResult.objects.create(
                budget=b_2025,
                result_before_grants=rbg,
                grants_total=grants_total,
                net_result=net_res,
                result_type=r_type,
                status="approved",
                rule_set_version=1,
                created_by=imported_by,
                updated_by=imported_by,
            )

            dist = Distribution.objects.create(
                company_result=comp_res,
                status=Distribution.Status.APPROVED,
                rule_set_version=1,
                idempotency_key=f"IMPORT-2025-DIST-{sub.name}-{batch_key}",
                approved_by=imported_by,
                approved_at=now,
                calc_details={"imported_from_2025": True, "batch_key": batch_key},
                created_by=imported_by,
                updated_by=imported_by,
            )

            for line_data in res_data.get("distribution_lines", []):
                part = parts_by_code[str(line_data["participant_code"])]
                comp_kind = str(line_data["component"])
                share_amt = round_money(Decimal(str(line_data["share_amount"])))
                d_line = DistributionLine.objects.create(
                    distribution=dist,
                    participation=part,
                    component=comp_kind,
                    share_amount=share_amt,
                    basis={"imported_from_2025": True},
                )
                if share_amt > ZERO:
                    ent = Entitlement.objects.create(
                        distribution_line=d_line,
                        participation=part,
                        fiscal_year=fy_2025,
                        kind=Entitlement.Kind.NORMAL,
                        amount=share_amt,
                    )
                    paid_amt = round_money(Decimal(str(line_data.get("paid_amount", "0.00"))))
                    if paid_amt > ZERO:
                        record_payment(
                            entitlement=ent,
                            amount=paid_amt,
                            paid_on=date(2025, 12, 31),
                            method="opening_import",
                            note="مدفوعات مسددة في 2025 قبل الترحيل",
                            created_by=imported_by,
                        )
            row_count += 1

        # 6. 2025 final Zakat and carryover to 2026
        for z_data in payload.get("zakat_2025", []):
            part = parts_by_code[str(z_data["participant_code"])]
            own_funds = round_money(Decimal(str(z_data["own_funds"])))
            non_zakat = round_money(Decimal(str(z_data["non_zakat_share"])))
            base = round_money(Decimal(str(z_data["base"])))
            nisab = round_money(Decimal(str(z_data["nisab"])))
            zakat_rate_rule = get_rule("zakat_rate", date(2025, 12, 31))
            rate = (
                Decimal(str(z_data["rate"]))
                if "rate" in z_data
                else Decimal(str(zakat_rate_rule.value))
            )
            due = round_money(Decimal(str(z_data["due"])))
            adv_share = round_money(Decimal(str(z_data.get("advances_share", "0.00"))))
            remaining = round_money(Decimal(str(z_data.get("remaining", "0.00"))))
            carried_out = round_money(Decimal(str(z_data.get("carried_out_to_2026", "0.00"))))

            z_calc = ZakatCalculation.objects.create(
                person=part.person,
                fiscal_year=fy_2025,
                version=1,
                kind=ZakatCalculation.Kind.ORIGINAL,
                status=ZakatCalculation.Status.APPROVED,
                own_funds=own_funds,
                non_zakat_share=non_zakat,
                base=base,
                nisab=nisab,
                rate=rate,
                due=due,
                advances_share=adv_share,
                carried_in=ZERO,
                remaining=remaining,
                carried_out=carried_out,
                rule_set_version=zakat_rate_rule.version,
                approved_by=imported_by,
                approved_at=now,
                created_by=imported_by,
                updated_by=imported_by,
            )
            if carried_out > ZERO:
                ZakatCarryover.objects.create(
                    person=part.person,
                    from_year=fy_2025,
                    to_year=fy_2026,
                    amount=carried_out,
                    source_calculation=z_calc,
                )
            row_count += 1

        # 7. Mandatory consistency checks (failure cancels entire import transaction)
        verify_capital_balance()
        for sub in subs_by_name.values():
            validate_effort_ratios(subsidiary=sub)

        batch = ImportBatch.objects.create(
            batch_key=batch_key,
            kind="migration_2025",
            file_name=file_name,
            imported_by=imported_by,
            status=ImportBatch.Status.COMPLETED,
            row_count=row_count,
        )

        audit(
            actor=imported_by,
            action="import_migration_2025",
            obj=batch,
            old=None,
            new={
                "batch_key": batch_key,
                "file_name": file_name,
                "row_count": row_count,
                "status": batch.status,
            },
            reason="ترحيل بيانات 2025 والأرصدة الافتتاحية في 1/1/2026",
            decision_ref=f"IMPORT-{batch_key}",
            effective_on=date(2026, 1, 1),
        )
        return batch

    except (CoreDomainError, KeyError, ValueError) as exc:
        raise ImportValidationError(f"فشل استيراد دفعة الترحيل: {exc}") from exc
