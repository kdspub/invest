"""Daily straight-line depreciation via 'accumulated then difference' (CALCULATIONS.md §5)."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from .rounding import round_money


@dataclass(frozen=True)
class YearlyDepreciationRow:
    """Depreciation snapshot for an asset in a given fiscal year."""

    year_label: int
    days_counted: int
    amount: Decimal
    accumulated_after: Decimal
    net_after: Decimal


def _add_years(d: date, years: int) -> date:
    """Add `years` to `d`; if Feb 29 and target year is non-leap, return Feb 28 (§5)."""
    target_year = d.year + years
    try:
        return d.replace(year=target_year)
    except ValueError:
        return date(target_year, 2, 28)


def compute_useful_life_end_date(
    *,
    acquired_on: date,
    useful_life_years: int,
) -> tuple[date, int]:
    """Return (end_of_life_date, total_life_days) for an asset (CALCULATIONS.md §5).

    end_of_life = (acquired_on + N years) - 1 day
    total_life_days = (end_of_life - acquired_on) + 1
    """
    if useful_life_years <= 0:
        raise ValueError("useful_life_years must be positive.")
    end_of_life = _add_years(acquired_on, useful_life_years) - timedelta(days=1)
    total_days = (end_of_life - acquired_on).days + 1
    return end_of_life, total_days


def compute_accumulated_depreciation_at(
    *,
    original_value: Decimal,
    acquired_on: date,
    useful_life_years: int,
    as_of: date,
) -> tuple[Decimal, int]:
    """Compute (accumulated_depreciation, elapsed_capped_days) up to `as_of` inclusive."""
    val = round_money(original_value)
    if as_of < acquired_on or val <= Decimal("0.00"):
        return Decimal("0.00"), 0

    _, total_life_days = compute_useful_life_end_date(
        acquired_on=acquired_on,
        useful_life_years=useful_life_years,
    )
    elapsed_days = (as_of - acquired_on).days + 1
    capped_days = min(max(0, elapsed_days), total_life_days)

    accumulated = round_money((val * Decimal(capped_days)) / Decimal(total_life_days))
    return accumulated, capped_days


def compute_asset_depreciation_for_year(
    *,
    original_value: Decimal,
    acquired_on: date,
    useful_life_years: int,
    year_label: int,
    year_start: date,
    year_end: date,
) -> YearlyDepreciationRow:
    """Compute depreciation for a single fiscal year via accumulated(end) - accumulated(prev)."""
    val = round_money(original_value)
    prev_end = year_start - timedelta(days=1)

    acc_before, days_before = compute_accumulated_depreciation_at(
        original_value=val,
        acquired_on=acquired_on,
        useful_life_years=useful_life_years,
        as_of=prev_end,
    )
    acc_after, days_after = compute_accumulated_depreciation_at(
        original_value=val,
        acquired_on=acquired_on,
        useful_life_years=useful_life_years,
        as_of=year_end,
    )

    days_counted = max(0, days_after - days_before)
    amount = round_money(acc_after - acc_before)
    net_after = round_money(val - acc_after)

    return YearlyDepreciationRow(
        year_label=year_label,
        days_counted=days_counted,
        amount=amount,
        accumulated_after=acc_after,
        net_after=net_after,
    )


def compute_asset_schedule(
    *,
    original_value: Decimal,
    acquired_on: date,
    useful_life_years: int,
    fiscal_years: Sequence[tuple[int, date, date]],
) -> list[YearlyDepreciationRow]:
    """Compute depreciation schedule across a sequence of (year_label, start_date, end_date)."""
    return [
        compute_asset_depreciation_for_year(
            original_value=original_value,
            acquired_on=acquired_on,
            useful_life_years=useful_life_years,
            year_label=label,
            year_start=start,
            year_end=end,
        )
        for label, start, end in fiscal_years
    ]
