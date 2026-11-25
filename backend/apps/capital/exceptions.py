"""Domain exceptions for capital operations, movements, and allocation balance."""

from apps.core.exceptions import CoreDomainError


class CapitalDomainError(CoreDomainError):
    """Base exception for capital domain errors."""


class CapitalBalanceViolationError(CapitalDomainError):
    """Raised when sum(allocation_movement) != sum(capital_movement)."""


class CapitalValidationError(CapitalDomainError):
    """Raised when a capital operation or movement violates domain rules."""
