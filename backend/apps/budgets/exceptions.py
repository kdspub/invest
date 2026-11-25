"""Domain exceptions for budgets, results, and grants."""

from apps.core.exceptions import CoreDomainError


class BudgetDomainError(CoreDomainError):
    """Base exception for budgets domain errors."""


class BudgetValidationError(BudgetDomainError):
    """Raised when a budget violates domain rules (e.g., parent company, missing correction reason)."""


class BudgetLockedError(BudgetDomainError):
    """Raised when attempting to modify an approved or superseded budget."""


class BudgetApprovalSeparationError(BudgetDomainError):
    """Raised when an effort partner attempts to approve a budget (or one they created/edited)."""
