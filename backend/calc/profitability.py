"""Capital and project profitability calculations (CALCULATIONS.md §6)."""

from dataclasses import dataclass
from decimal import Decimal

from .rounding import round_ratio


@dataclass(frozen=True)
class ProfitabilityResult:
    """Capital and project profitability ratios."""

    capital_profitability: Decimal
    project_profitability: Decimal


def compute_profitability(
    *,
    net_result: Decimal,
    weighted_money_share: Decimal,
    allocated_capital: Decimal,
) -> ProfitabilityResult:
    """Compute capital profitability and project profitability (CALCULATIONS.md §6).

    capital_profitability = (net_result * weighted_money_share) / allocated_capital
    project_profitability = net_result / allocated_capital
    """
    cap = Decimal(allocated_capital)
    if cap <= Decimal("0"):
        return ProfitabilityResult(
            capital_profitability=Decimal("0.00000000"),
            project_profitability=Decimal("0.00000000"),
        )

    net = Decimal(net_result)
    money_share = Decimal(weighted_money_share)

    cap_prof = round_ratio((net * money_share) / cap)
    proj_prof = round_ratio(net / cap)

    return ProfitabilityResult(
        capital_profitability=cap_prof,
        project_profitability=proj_prof,
    )
