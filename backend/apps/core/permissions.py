"""DRF permissions and role helpers for GROUP KDS (DATA_MODEL.md §10, spec.md §18, UI.md §5)."""

from typing import Any

from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView

from apps.companies.models import EffortAssignment
from apps.core.models import AppUser


def is_admin_user(user: Any) -> bool:
    """Return True if `user` is authenticated and has role=='admin' (or Django superuser)."""
    if user is None or not getattr(user, "is_authenticated", False):
        return False
    app_user = getattr(user, "app_user", None)
    if app_user is not None and app_user.role == AppUser.Role.ADMIN:
        return True
    return bool(getattr(user, "is_superuser", False))


def get_effort_partner_subsidiary_ids(user: Any) -> set[int]:
    """Return set of subsidiary IDs where `user` has an active effort_assignment."""
    if user is None or not getattr(user, "is_authenticated", False):
        return set()
    app_user = getattr(user, "app_user", None)
    if app_user is None or app_user.person_id is None:
        return set()

    return set(
        EffortAssignment.objects.filter(
            participation__person_id=app_user.person_id,
            effective_to__isnull=True,
        ).values_list("subsidiary_id", flat=True)
    )


def user_can_manage_subsidiary(user: Any, subsidiary_id: int) -> bool:
    """Return True if `user` is admin or an effort partner assigned to `subsidiary_id`."""
    if is_admin_user(user):
        return True
    return int(subsidiary_id) in get_effort_partner_subsidiary_ids(user)


class IsAdminRole(BasePermission):
    """Allow access only to the single admin user."""

    message = "هذه العملية محصورة بمستخدم admin فقط."

    def has_permission(self, request: Request, view: APIView) -> bool:
        return is_admin_user(request.user)


class IsAuthenticatedReadPermission(BasePermission):
    """Allow read access to any authenticated user (admin or effort_partner)."""

    message = "يجب تسجيل الدخول للوصول إلى البيانات."

    def has_permission(self, request: Request, view: APIView) -> bool:
        return bool(request.user and request.user.is_authenticated)
