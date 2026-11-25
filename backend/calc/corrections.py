"""Corrective budget/distribution difference calculations (CALCULATIONS.md §8)."""

from collections.abc import Mapping
from decimal import Decimal

from .rounding import round_money


def compute_correction_diff(
    *,
    old_shares: Mapping[int, Decimal],
    new_shares: Mapping[int, Decimal],
) -> dict[int, Decimal]:
    """Compute diff(p) = new_share(p) - old_share(p) for each participant (CALCULATIONS.md §8)."""
    all_ids = sorted(set(old_shares.keys()) | set(new_shares.keys()))
    diffs: dict[int, Decimal] = {}
    for pid in all_ids:
        old_val = round_money(old_shares.get(pid, Decimal("0.00")))
        new_val = round_money(new_shares.get(pid, Decimal("0.00")))
        diffs[pid] = round_money(new_val - old_val)
    return diffs
