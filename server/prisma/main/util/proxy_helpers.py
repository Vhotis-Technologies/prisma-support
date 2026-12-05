"""Helpers for support BFF → client/detailer proxy requests and validation of incoming bridge requests."""

from __future__ import annotations

import hmac
import logging

from django.conf import settings
from rest_framework import status as http_status
from rest_framework.exceptions import (
    APIException,
    AuthenticationFailed,
    PermissionDenied,
)
from rest_framework.response import Response

SUPPORT_ACTOR_HEADER = "X-Support-Actor-Email"
INTERNAL_KEY_HEADER = "X-Support-Internal-Key"

logger = logging.getLogger(__name__)


class ServiceUnavailable(APIException):
    status_code = http_status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "Service temporarily unavailable."
    default_code = "service_unavailable"


def require_support_internal_key() -> str | None:
    """Return configured key, or None if missing (caller should return 503)."""
    return (getattr(settings, "SUPPORT_INTERNAL_API_KEY", None) or "").strip() or None


def assert_internal_key(request) -> None:
    """
    Validate ``X-Support-Internal-Key`` or raise a DRF exception.

    - missing config → 503
    - missing header → 401 (AuthenticationFailed)
    - wrong key → 403 (PermissionDenied)

    Emits ``support.bridge.auth_failed reason=…`` without logging the key.
    Prefer ``SupportInternalKeyAuthentication`` on views so missing keys
    become 401 via DRF's authenticator + permission flow.
    """
    expected_key = require_support_internal_key()
    if not expected_key:
        logger.warning("support.bridge.auth_failed reason=not_configured")
        raise ServiceUnavailable(
            detail="SUPPORT_INTERNAL_API_KEY not configured on support server"
        )

    received_key = request.headers.get(INTERNAL_KEY_HEADER, "").strip()
    if not received_key:
        logger.warning("support.bridge.auth_failed reason=missing")
        raise AuthenticationFailed(detail="Missing X-Support-Internal-Key header")

    if not hmac.compare_digest(received_key.encode("utf-8"), expected_key.encode("utf-8")):
        logger.warning("support.bridge.auth_failed reason=invalid")
        raise PermissionDenied(detail="Invalid X-Support-Internal-Key")


def validate_internal_key(request) -> tuple[bool, Response | None]:
    """
    Validate that incoming request has correct X-Support-Internal-Key header.

    Prefer ``assert_internal_key`` / ``HasSupportInternalKey`` for new code so
    DRF can negotiate renderers. Kept for callers that need a Response tuple.

    Returns:
        (True, None) if valid
        (False, error_response) if invalid or missing
    """
    try:
        assert_internal_key(request)
    except ServiceUnavailable as exc:
        return (
            False,
            Response({"error": str(exc.detail)}, status=http_status.HTTP_503_SERVICE_UNAVAILABLE),
        )
    except AuthenticationFailed as exc:
        return (
            False,
            Response({"error": str(exc.detail)}, status=http_status.HTTP_401_UNAUTHORIZED),
        )
    except PermissionDenied as exc:
        return (
            False,
            Response({"error": str(exc.detail)}, status=http_status.HTTP_403_FORBIDDEN),
        )
    return (True, None)


def attach_public_hop_headers(headers: dict) -> dict:
    """Add ngrok skip when client/detailer URLs are public tunnels."""
    hop = " ".join(
        [
            getattr(settings, "CLIENT_API_URL", None) or "",
            getattr(settings, "DETAILER_API_URL", None) or "",
        ]
    )
    if "ngrok" in hop:
        headers["ngrok-skip-browser-warning"] = "1"
    return headers


def internal_proxy_headers(
    request=None, *, content_type_json: bool = False, actor_email: str | None = None
) -> dict:
    """
    Build headers for BFF → client/detailer proxy calls.

    Always sends ``X-Support-Internal-Key``. Sets ``X-Support-Actor-Email`` from
    ``actor_email`` or the authenticated support user's email for audit on upstream.

    Args:
        request: Incoming DRF/Django request (for JWT user email). Optional.
        content_type_json: When True, add ``Content-Type: application/json``.
        actor_email: Override actor email (rare; default from ``request.user``).

    Returns:
        Header dict suitable for ``requests.get/post/patch``.
    """
    headers = {"Accept": "application/json"}
    if content_type_json:
        headers["Content-Type"] = "application/json"
    key = require_support_internal_key()
    if key:
        headers["X-Support-Internal-Key"] = key
    email = actor_email
    if not email and request is not None:
        user = getattr(request, "user", None)
        if user is not None and getattr(user, "is_authenticated", False):
            email = (getattr(user, "email", "") or "").strip()
    if email:
        headers[SUPPORT_ACTOR_HEADER] = email
    return attach_public_hop_headers(headers)
