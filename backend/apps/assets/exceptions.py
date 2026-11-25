"""Domain exceptions for assets and depreciation."""

from apps.core.exceptions import CoreDomainError


class AssetDomainError(CoreDomainError):
    """Base exception for assets domain errors."""


class AssetValidationError(AssetDomainError):
    """Raised when an asset violates ownership, category, value, or useful life rules."""
