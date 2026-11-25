"""Day-by-day profit and loss distribution calculations (CALCULATIONS.md §3 & §4)."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from .rounding import distribute_rounded, round_money, round_ratio


@dataclass(frozen=True)
class DailySplitSegment:
    """Subsidiary effort/money split effective from a given date."""

    effective_from: date
    effort_share: Decimal
    money_share: Decimal


@dataclass(frozen=True)
class DailyEffortRatioSegment:
    """Effort partner ratio inside a subsidiary for [effective_from, effective_to]."""

    participation_id: int
    effort_ratio: Decimal
    effective_from: date
    effective_to: date | None


@dataclass(frozen=True)
class InvestorWeight:
    """Time-weighted capital of an investor in the parent pool for the fiscal year."""

    participation_id: int
    weighted_capital: Decimal


@dataclass(frozen=True)
class DailyProfitDistributionResult:
    """Full result of day-by-day profit distribution."""

    active_days: int
    total_effort_pool: Decimal
    total_money_pool: Decimal
    effort_shares: dict[int, Decimal]
    money_shares: dict[int, Decimal]
    weighted_money_share: Decimal


@dataclass(frozen=True)
class LossDistributionResult:
    """Result of loss distribution across capital partners only."""

    loss_shares: dict[int, Decimal]


def _resolve_split_on_day(
    splits: Sequence[DailySplitSegment],
    day: date,
) -> DailySplitSegment:
    eligible = [s for s in splits if s.effective_from <= day]
    if not eligible:
        raise ValueError(f"No company_split effective on or before {day.isoformat()}.")
    return max(eligible, key=lambda s: s.effective_from)


def compute_daily_profit_distribution(
    *,
    net_result: Decimal,
    activity_start: date,
    activity_end: date,
    company_splits: Sequence[DailySplitSegment],
    effort_segments: Sequence[DailyEffortRatioSegment],
    investor_weights: Sequence[InvestorWeight],
) -> DailyProfitDistributionResult:
    """Distribute net profit day-by-day by accumulating exact daily weights and dividing once."""
    net = round_money(net_result)
    if net <= Decimal("0.00"):
        raise ValueError("net_result must be positive for profit distribution.")
    if activity_end < activity_start:
        raise ValueError("activity_end must be on or after activity_start.")

    active_days = (activity_end - activity_start).days + 1
    active_days_dec = Decimal(active_days)

    effort_ids = sorted({seg.participation_id for seg in effort_segments})
    effort_daily_weight_sum: dict[int, Decimal] = {pid: Decimal("0") for pid in effort_ids}
    money_daily_weight_sum = Decimal("0")
    effort_pool_weight_sum = Decimal("0")

    current = activity_start
    while current <= activity_end:
        split = _resolve_split_on_day(company_splits, current)
        effort_share_d = Decimal(split.effort_share)
        money_share_d = Decimal(split.money_share)
        if effort_share_d + money_share_d != Decimal("1"):
            raise ValueError(f"effort_share + money_share != 1 on {current.isoformat()}.")

        effort_pool_weight_sum += effort_share_d
        money_daily_weight_sum += money_share_d

        day_ratio_sum = Decimal("0")
        for seg in effort_segments:
            if seg.effective_from <= current and (
                seg.effective_to is None or current <= seg.effective_to
            ):
                r = Decimal(seg.effort_ratio)
                effort_daily_weight_sum[seg.participation_id] += effort_share_d * r
                day_ratio_sum += r

        if day_ratio_sum != Decimal("1"):
            raise ValueError(
                f"Sum of effort ratios on {current.isoformat()} is {day_ratio_sum}, expected 1."
            )

        current += timedelta(days=1)

    # Exact unrounded shares (sum of daily weights * net / active_days)
    raw_effort_shares = [
        (net * effort_daily_weight_sum[pid]) / active_days_dec for pid in effort_ids
    ]

    investors_sorted = sorted(investor_weights, key=lambda iw: iw.participation_id)
    investor_ids = [iw.participation_id for iw in investors_sorted]
    total_investor_weight = sum(
        (Decimal(iw.weighted_capital) for iw in investors_sorted),
        Decimal("0"),
    )
    if total_investor_weight <= Decimal("0") and money_daily_weight_sum > Decimal("0"):
        raise ValueError("Total investor weighted capital must be positive when money_share > 0.")

    raw_money_pool = (net * money_daily_weight_sum) / active_days_dec
    raw_money_shares = [
        (raw_money_pool * Decimal(iw.weighted_capital)) / total_investor_weight
        if total_investor_weight > Decimal("0")
        else Decimal("0")
        for iw in investors_sorted
    ]

    # Distribute total net across all lines (effort + money) with distributed rounding
    # Tiebreak IDs are participation_id values across all lines so sum == net_result
    all_raw = raw_effort_shares + raw_money_shares
    all_tiebreaks = effort_ids + investor_ids
    all_rounded = distribute_rounded(
        total=net,
        raw_shares=all_raw,
        tiebreak_ids=all_tiebreaks,
    )

    n_effort = len(effort_ids)
    effort_rounded = all_rounded[:n_effort]
    money_rounded = all_rounded[n_effort:]

    effort_shares = {pid: amt for pid, amt in zip(effort_ids, effort_rounded, strict=True)}
    money_shares = {pid: amt for pid, amt in zip(investor_ids, money_rounded, strict=True)}

    total_effort_pool = sum(effort_shares.values(), Decimal("0.00"))
    total_money_pool = sum(money_shares.values(), Decimal("0.00"))
    weighted_money_share = round_ratio(money_daily_weight_sum / active_days_dec)

    return DailyProfitDistributionResult(
        active_days=active_days,
        total_effort_pool=total_effort_pool,
        total_money_pool=total_money_pool,
        effort_shares=effort_shares,
        money_shares=money_shares,
        weighted_money_share=weighted_money_share,
    )


def compute_loss_distribution(
    *,
    net_loss: Decimal,
    investor_weights: Sequence[InvestorWeight],
) -> LossDistributionResult:
    """Distribute net loss across capital partners only; effort partners receive 0 (§4)."""
    loss = round_money(net_loss)
    if loss >= Decimal("0.00"):
        raise ValueError("net_loss must be negative for loss distribution.")

    investors_sorted = sorted(investor_weights, key=lambda iw: iw.participation_id)
    investor_ids = [iw.participation_id for iw in investors_sorted]
    total_weight = sum(
        (Decimal(iw.weighted_capital) for iw in investors_sorted),
        Decimal("0"),
    )
    if total_weight <= Decimal("0"):
        raise ValueError("Total investor weighted capital must be positive to distribute loss.")

    raw_shares = [(loss * Decimal(iw.weighted_capital)) / total_weight for iw in investors_sorted]
    rounded_shares = distribute_rounded(
        total=loss,
        raw_shares=raw_shares,
        tiebreak_ids=investor_ids,
    )

    return LossDistributionResult(
        loss_shares={pid: amt for pid, amt in zip(investor_ids, rounded_shares, strict=True)}
    )
