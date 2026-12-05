"""DRF permission classes for support staff RBAC."""

from django.contrib.auth.models import AnonymousUser
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission

from main.models.user import SupportStaff

# Destructive / financial actions that require support admin (not flat staff).
ADMIN_ONLY_ACTIONS: dict[str, frozenset[str]] = {
    "bookings": frozenset(),  # cancel/reschedule remain available to all staff
    "customers": frozenset(
        {
            "delete_user_account",
            "terminate_fleet_subscription",
            "terminate_b2c_subscription",
        }
    ),
    "payouts": frozenset(
        {
            "mark_partner_payout_paid",
            "mark_crew_payout_paid",
            "create_crew_payout",
            "record_crew_payment_made",
        }
    ),
    "venues": frozenset({"delete_venue"}),
    "valet_days": frozenset({"mark_earning_paid", "cancel_valet_day"}),
}


def user_is_support_admin(user) -> bool:
    """True when the user may invite/create other support staff accounts."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if getattr(user, "is_superuser", False) or getattr(user, "is_admin", False):
        return True
    staff = SupportStaff.objects.filter(user=user).first()
    return bool(staff and staff.role == "admin")


def action_requires_admin(domain: str, action: str) -> bool:
    """True when ``action`` on the given BFF domain is admin-only."""
    return action in ADMIN_ONLY_ACTIONS.get(domain, frozenset())


def enforce_admin_action(request, domain: str, action: str) -> None:
    """
    Raise ``PermissionDenied`` when a non-admin attempts an admin-only action.

    No-op for actions that are allowed for all authenticated support staff.
    """
    if not action_requires_admin(domain, action):
        return
    if user_is_support_admin(request.user):
        return
    raise PermissionDenied(
        detail="Only support admins can perform this action.",
    )


class IsSupportAdmin(BasePermission):
    """Allow only support admins (``is_admin``, superuser, or SupportStaff role=admin)."""

    message = "Only support admins can perform this action."

    def has_permission(self, request, view):
        return user_is_support_admin(request.user)


class SupportInternalKeyAuthentication(BaseAuthentication):
    """
    Authenticate crew→support bridge calls via ``X-Support-Internal-Key``.

    - Missing header → return None (unauthenticated) so permission → **401**
    - Invalid key → ``PermissionDenied`` → **403**
    - Missing config → 503

    ``authenticate_header`` is required so DRF keeps 401 (without it, DRF
    coerces NotAuthenticated to 403).
    """

    keyword = "internal_key"

    def authenticate_header(self, request):
        return 'X-Support-Internal-Key'

    def authenticate(self, request):
        import hmac
        import logging

        from main.util.proxy_helpers import (
            INTERNAL_KEY_HEADER,
            ServiceUnavailable,
            require_support_internal_key,
        )

        log = logging.getLogger("main.util.proxy_helpers")
        expected_key = require_support_internal_key()
        if not expected_key:
            log.warning("support.bridge.auth_failed reason=not_configured")
            raise ServiceUnavailable(
                detail="SUPPORT_INTERNAL_API_KEY not configured on support server"
            )

        received_key = request.headers.get(INTERNAL_KEY_HEADER, "").strip()
        if not received_key:
            log.warning("support.bridge.auth_failed reason=missing")
            return None

        if not hmac.compare_digest(
            received_key.encode("utf-8"), expected_key.encode("utf-8")
        ):
            log.warning("support.bridge.auth_failed reason=invalid")
            raise PermissionDenied(detail="Invalid X-Support-Internal-Key")

        return (AnonymousUser(), self.keyword)


class HasSupportInternalKey(BasePermission):
    """
    Require a successful ``SupportInternalKeyAuthentication``.

    With the authenticator registered on the view, a missing key yields
    ``NotAuthenticated`` (401); an invalid key already raised 403 during auth.
    """

    message = "Missing X-Support-Internal-Key header"

    def has_permission(self, request, view):
        return getattr(request, "auth", None) == SupportInternalKeyAuthentication.keyword
