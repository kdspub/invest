"""Time-weighted capital pool calculations (CALCULATIONS.md §1)."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from .rounding import round_money, round_ratio


@dataclass(frozen=True)
class CapitalMovementItem:
    """A single capital movement in the parent company."""

    participation_id: int
    amount: Decimal
    effective_on: date


@dataclass(frozen=True)
class PoolWeightResult:
    """Result of time-weighted pool calculation across a fiscal year."""

    weighted_amounts: dict[int, Decimal]
    total_weighted: Decimal
    display_ratios: dict[int, Decimal]


def count_effective_days_in_period(
    *,
    deposit_date: date,
    withdrawal_date: date | None,
    period_start: date,
    period_end: date,
) -> int:
    """Count days an amount remained active inside [period_start, period_end].

    - Deposit day is counted in full.
    - Withdrawal day is NOT counted (last active day is withdrawal_date - 1 day).
    """
    start = max(deposit_date, period_start)
    end = period_end
    if withdrawal_date is not None:
        end = min(end, withdrawal_date - timedelta(days=1))
    if end < start:
        return 0
    return (end - start).days + 1


def compute_pool_weights(
    *,
    movements: Sequence[CapitalMovementItem],
    year_start: date,
    year_end: date,
) -> PoolWeightResult:
    """Compute time-weighted capital and pool ratios for all participations (CALCULATIONS.md §1).

    Participant balance on day d = sum(m.amount for m with effective_on <= d).
    Weighted(i) = sum over days d in [year_start, year_end] of balance_i(d).
    """
    if year_end < year_start:
        raise ValueError("year_end must be on or after year_start.")

    participation_ids = sorted({m.participation_id for m in movements})
    weighted_amounts: dict[int, Decimal] = {pid: Decimal("0.00") for pid in participation_ids}

    total_days = (year_end - year_start).days + 1
    for m in movements:
        if m.effective_on > year_end:
            continue
        start = max(m.effective_on, year_start)
        active_days = (year_end - start).days + 1
        if active_days > 0 and active_days <= total_days:
            weighted_amounts[m.participation_id] += Decimal(m.amount) * Decimal(active_days)

    for pid in participation_ids:
        weighted_amounts[pid] = round_money(weighted_amounts[pid])

    total_weighted = sum(weighted_amounts.values(), Decimal("0.00"))
    display_ratios: dict[int, Decimal] = {}

    if total_weighted > Decimal("0.00"):
        for pid in participation_ids:
            display_ratios[pid] = round_ratio(weighted_amounts[pid] / total_weighted)
    else:
        for pid in participation_ids:
            display_ratios[pid] = Decimal("0.00000000")

    return PoolWeightResult(
        weighted_amounts=weighted_amounts,
        total_weighted=total_weighted,
        display_ratios=display_ratios,
    )
