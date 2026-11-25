"""Domain exceptions for zakat calculations, advances, and carryovers."""

from apps.core.exceptions import CoreDomainError


class ZakatDomainError(CoreDomainError):
    """Base exception for zakat domain errors."""


class ZakatValidationError(ZakatDomainError):
    """Raised when a zakat operation violates domain rules."""


class ZakatApprovalError(ZakatDomainError):
    """Raised when attempting to approve a draft_incomplete zakat calculation."""
