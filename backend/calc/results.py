"""Company result before grants, grants, and net result (CALCULATIONS.md §2)."""

from collections.abc import Mapping
from dataclasses import dataclass
from decimal import Decimal

from .rounding import round_money


@dataclass(frozen=True)
class CompanyResultCalculation:
    """Computed budget equation and grant deductions."""

    total_assets: Decimal
    total_capital: Decimal
    total_debts: Decimal
    result_before_grants: Decimal
    grants: dict[str, Decimal]
    grants_total: Decimal
    net_result: Decimal
    result_type: str  # 'profit' | 'loss' | 'zero'


def compute_company_result(
    *,
    total_assets: Decimal,
    total_capital: Decimal,
    total_debts: Decimal,
    grant_rates: Mapping[str, Decimal],
) -> CompanyResultCalculation:
    """Compute result_before_grants, grants (if profit), and net_result (CALCULATIONS.md §2)."""
    assets = round_money(total_assets)
    capital = round_money(total_capital)
    debts = round_money(total_debts)

    result_before_grants = round_money(assets - (capital + debts))

    if result_before_grants > Decimal("0.00"):
        grants: dict[str, Decimal] = {}
        for category, rate in grant_rates.items():
            rate_dec = Decimal(rate)
            if rate_dec > Decimal("0"):
                grants[category] = round_money(result_before_grants * rate_dec)
            else:
                grants[category] = Decimal("0.00")
        grants_total = sum(grants.values(), Decimal("0.00"))
        net_result = round_money(result_before_grants - grants_total)
        result_type = "profit" if net_result > Decimal("0.00") else "zero"
    elif result_before_grants < Decimal("0.00"):
        grants = {}
        grants_total = Decimal("0.00")
        net_result = result_before_grants
        result_type = "loss"
    else:
        grants = {}
        grants_total = Decimal("0.00")
        net_result = Decimal("0.00")
        result_type = "zero"

    return CompanyResultCalculation(
        total_assets=assets,
        total_capital=capital,
        total_debts=debts,
        result_before_grants=result_before_grants,
        grants=grants,
        grants_total=grants_total,
        net_result=net_result,
        result_type=result_type,
    )
