"""Core domain exceptions for GROUP KDS."""


class CoreDomainError(Exception):
    """Base exception for core domain violations."""


class AppendOnlyViolationError(CoreDomainError):
    """Raised when attempting to UPDATE or DELETE an append-only record."""


class RuleNotFoundError(CoreDomainError):
    """Raised when a required rule_set key has no active value on or before the requested date."""


class SingleAdminConstraintError(CoreDomainError):
    """Raised when attempting to create more than one admin user."""
