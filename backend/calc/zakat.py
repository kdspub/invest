"""Zakat base, non-zakat deductions, advances allocation, and carryover (CALCULATIONS.md §7)."""

from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal

from .rounding import distribute_rounded, round_money


@dataclass(frozen=True)
class PartnerZakatInput:
    """Input for a single person's zakat calculation in a fiscal year."""

    person_id: int
    capital_end_of_year: Decimal
    result_share: Decimal  # profit (+) or loss (-), combined effort + money
    carried_in: Decimal = Decimal("0.00")


@dataclass(frozen=True)
class PartnerZakatResult:
    """Computed zakat breakdown for a single person."""

    person_id: int
    capital_end_of_year: Decimal
    result_share: Decimal
    own_funds: Decimal
    non_zakat_share: Decimal
    base: Decimal
    is_zakatable: bool
    due: Decimal
    advances_share: Decimal
    carried_in: Decimal
    remaining: Decimal
    carried_out: Decimal
    settlement_entitlement_amount: Decimal


@dataclass(frozen=True)
class GroupZakatResult:
    """Group-wide zakat calculation results for a fiscal year."""

    group_non_zakat_total: Decimal
    by_person: dict[int, PartnerZakatResult]
    advances_needs_review: bool


def compute_group_zakat(
    *,
    partners: Sequence[PartnerZakatInput],
    group_investments_net: Decimal,
    group_rent_advances: Decimal,
    nisab: Decimal,
    zakat_rate: Decimal,
    total_zakat_advances: Decimal = Decimal("0.00"),
) -> GroupZakatResult:
    """Compute zakat for all partners in a fiscal year (CALCULATIONS.md §7)."""
    partners_sorted = sorted(partners, key=lambda p: p.person_id)
    person_ids = [p.person_id for p in partners_sorted]

    non_zakat_total = round_money(Decimal(group_investments_net) + Decimal(group_rent_advances))
    nisab_dec = round_money(nisab)
    rate_dec = Decimal(zakat_rate)
    advances_total = round_money(total_zakat_advances)

    # 1. Own funds per partner (clamped at 0 for non-zakat ratio weighting if negative)
    own_funds_map: dict[int, Decimal] = {}
    positive_own_funds_weights: list[Decimal] = []

    for p in partners_sorted:
        own = round_money(Decimal(p.capital_end_of_year) + Decimal(p.result_share))
        own_funds_map[p.person_id] = own
        positive_own_funds_weights.append(max(Decimal("0.00"), own))

    total_positive_own_funds = sum(positive_own_funds_weights, Decimal("0.00"))

    # 2. Non-zakat share per partner (sum of shares == group_non_zakat_total)
    if total_positive_own_funds > Decimal("0.00") and non_zakat_total > Decimal("0.00"):
        raw_non_zakat = [
            (non_zakat_total * w) / total_positive_own_funds for w in positive_own_funds_weights
        ]
        non_zakat_shares_list = distribute_rounded(
            total=non_zakat_total,
            raw_shares=raw_non_zakat,
            tiebreak_ids=person_ids,
        )
    else:
        non_zakat_shares_list = [Decimal("0.00") for _ in partners_sorted]

    non_zakat_map = {pid: amt for pid, amt in zip(person_ids, non_zakat_shares_list, strict=True)}

    # 3. Base and zakat due
    base_map: dict[int, Decimal] = {}
    zakatable_map: dict[int, bool] = {}
    due_map: dict[int, Decimal] = {}

    for p in partners_sorted:
        pid = p.person_id
        raw_base = own_funds_map[pid] - non_zakat_map[pid]
        base = max(Decimal("0.00"), round_money(raw_base))
        base_map[pid] = base
        if base >= nisab_dec:
            zakatable_map[pid] = True
            due_map[pid] = round_money(base * rate_dec)
        else:
            zakatable_map[pid] = False
            due_map[pid] = Decimal("0.00")

    # 4. Zakat advances allocation (only across partners with base >= nisab)
    eligible_ids = [pid for pid in person_ids if zakatable_map[pid]]
    eligible_bases = [base_map[pid] for pid in eligible_ids]
    total_eligible_base = sum(eligible_bases, Decimal("0.00"))

    advances_map: dict[int, Decimal] = {pid: Decimal("0.00") for pid in person_ids}
    advances_needs_review = False

    if advances_total > Decimal("0.00"):
        if eligible_ids and total_eligible_base > Decimal("0.00"):
            raw_advances = [(advances_total * b) / total_eligible_base for b in eligible_bases]
            rounded_advances = distribute_rounded(
                total=advances_total,
                raw_shares=raw_advances,
                tiebreak_ids=eligible_ids,
            )
            for pid, amt in zip(eligible_ids, rounded_advances, strict=True):
                advances_map[pid] = amt
        else:
            advances_needs_review = True

    # 5. Remaining, carryover, and negative settlement entitlement
    by_person: dict[int, PartnerZakatResult] = {}
    for p in partners_sorted:
        pid = p.person_id
        due = due_map[pid]
        adv_share = advances_map[pid]
        carried_in = round_money(p.carried_in)
        net_remaining = round_money(due - adv_share - carried_in)

        if net_remaining < Decimal("0.00"):
            remaining = Decimal("0.00")
            carried_out = abs(net_remaining)
        else:
            remaining = net_remaining
            carried_out = Decimal("0.00")

        settlement = round_money(-adv_share) if adv_share > Decimal("0.00") else Decimal("0.00")

        by_person[pid] = PartnerZakatResult(
            person_id=pid,
            capital_end_of_year=round_money(p.capital_end_of_year),
            result_share=round_money(p.result_share),
            own_funds=own_funds_map[pid],
            non_zakat_share=non_zakat_map[pid],
            base=base_map[pid],
            is_zakatable=zakatable_map[pid],
            due=due,
            advances_share=adv_share,
            carried_in=carried_in,
            remaining=remaining,
            carried_out=carried_out,
            settlement_entitlement_amount=settlement,
        )

    return GroupZakatResult(
        group_non_zakat_total=non_zakat_total,
        by_person=by_person,
        advances_needs_review=advances_needs_review,
    )
