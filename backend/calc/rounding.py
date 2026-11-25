"""Pure Decimal rounding helpers (CALCULATIONS.md §0)."""

from collections.abc import Sequence
from decimal import ROUND_HALF_UP, Decimal

CENT = Decimal("0.01")
RATIO_QUANT = Decimal("0.00000001")


def round_money(value: Decimal) -> Decimal:
    """Round a Decimal to 2 decimal places using ROUND_HALF_UP."""
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def round_ratio(value: Decimal) -> Decimal:
    """Round a Decimal ratio to 8 decimal places using ROUND_HALF_UP."""
    return Decimal(value).quantize(RATIO_QUANT, rounding=ROUND_HALF_UP)


def distribute_rounded(
    total: Decimal,
    raw_shares: Sequence[Decimal],
    tiebreak_ids: Sequence[int],
) -> list[Decimal]:
    """Distribute `total` across recipients using high-precision raw_shares (CALCULATIONS.md §0).

    1. Round each share to 2 decimal places (ROUND_HALF_UP).
    2. Compute diff = total - sum(rounded_shares).
    3. Add diff to the largest absolute share; break ties by smallest tiebreak_id.
    """
    if len(raw_shares) != len(tiebreak_ids):
        raise ValueError("raw_shares and tiebreak_ids must have the same length.")

    target_total = round_money(total)
    if not raw_shares:
        if target_total != Decimal("0.00"):
            raise ValueError("Cannot distribute non-zero total across empty shares.")
        return []

    rounded = [round_money(s) for s in raw_shares]
    diff = target_total - sum(rounded, Decimal("0.00"))

    if diff != Decimal("0.00"):
        # Sort candidate indices by (-abs(raw_share), -abs(rounded_share), tiebreak_id)
        best_idx = min(
            range(len(raw_shares)),
            key=lambda i: (-abs(Decimal(raw_shares[i])), -abs(rounded[i]), tiebreak_ids[i]),
        )
        rounded[best_idx] = round_money(rounded[best_idx] + diff)

    return rounded
