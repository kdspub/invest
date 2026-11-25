"""Domain exceptions for distributions, entitlements, choices, and payments."""

from apps.core.exceptions import CoreDomainError


class DistributionDomainError(CoreDomainError):
    """Base exception for distributions domain errors."""


class DistributionValidationError(DistributionDomainError):
    """Raised when a distribution or its lines violate domain constraints."""


class EntitlementLimitViolationError(DistributionDomainError):
    """Raised when payments + reinvest_amount exceed the entitlement amount."""
