"""Deferred note: pin carryover as a one-time deduction before settlement."""

from decimal import Decimal

from calc.zakat import PartnerZakatInput, compute_group_zakat


def test_phase12_carryover_zero_is_preserved() -> None:
    result = compute_group_zakat(
        partners=[PartnerZakatInput(1, Decimal("100000.00"), Decimal("0.00"), Decimal("0.00"))],
        group_investments_net=Decimal("0.00"),
        group_rent_advances=Decimal("0.00"),
        nisab=Decimal("10000.00"),
        zakat_rate=Decimal("0.025"),
        total_zakat_advances=Decimal("1000.00"),
    )
    p = result.by_person[1]
    assert p.carried_in == Decimal("0.00")
    assert p.remaining == Decimal("1500.00")


def test_carryover_is_applied_once_without_inflating_advances() -> None:
    result = compute_group_zakat(
        partners=[PartnerZakatInput(1, Decimal("100000.00"), Decimal("0.00"), Decimal("1000.00"))],
        group_investments_net=Decimal("0.00"),
        group_rent_advances=Decimal("0.00"),
        nisab=Decimal("10000.00"),
        zakat_rate=Decimal("0.025"),
        total_zakat_advances=Decimal("1000.00"),
    )
    p = result.by_person[1]
    assert p.due == Decimal("2500.00")
    assert p.advances_share == Decimal("1000.00")
    assert p.carried_in == Decimal("1000.00")
    assert p.remaining == Decimal("500.00")
    assert p.carried_out == Decimal("0.00")
