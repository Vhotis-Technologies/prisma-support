"""DRF permission classes for support staff RBAC."""

from rest_framework.permissions import BasePermission

from main.models.user import SupportStaff


def user_is_support_admin(user) -> bool:
    """True when the user may invite/create other support staff accounts."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if getattr(user, "is_superuser", False) or getattr(user, "is_admin", False):
        return True
    staff = SupportStaff.objects.filter(user=user).first()
    return bool(staff and staff.role == "admin")


class IsSupportAdmin(BasePermission):
    """Allow only support admins (``is_admin``, superuser, or SupportStaff role=admin)."""

    message = "Only support admins can perform this action."

    def has_permission(self, request, view):
        return user_is_support_admin(request.user)
