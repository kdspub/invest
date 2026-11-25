"""Domain exceptions for 2025 migration imports."""

from apps.core.exceptions import CoreDomainError


class ImportDomainError(CoreDomainError):
    """Base exception for imports domain errors."""


class ImportValidationError(ImportDomainError):
    """Raised when an import batch fails validation or consistency checks."""
