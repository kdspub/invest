"""Domain exceptions for intercompany loans."""

from apps.core.exceptions import CoreDomainError


class LoanDomainError(CoreDomainError):
    """Base exception for intercompany loans domain errors."""


class LoanValidationError(LoanDomainError):
    """Raised when an intercompany loan or repayment violates domain rules."""
