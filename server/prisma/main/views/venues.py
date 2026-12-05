"""
HTTP proxy: support-app → client Prisma ``support/venues/{action}/``.

**Auth:** JWT on the BFF; upstream ``X-Support-Internal-Key`` and the actor email.
"""
import logging

import requests
from django.conf import settings
from main.permissions import enforce_admin_action
from main.util.audit import log_support_action
from main.util.proxy_helpers import internal_proxy_headers
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)

GET_ACTIONS = frozenset({"list_venues", "get_venue_detail"})
POST_ACTIONS = frozenset({"create_venue"})
PATCH_ACTIONS = frozenset({"update_venue", "replace_terms"})
DELETE_ACTIONS = frozenset({"delete_venue"})


class SupportVenuesProxyView(APIView):
    """Authenticated BFF for venue and terms CRUD via the client API."""

    permission_classes = [IsAuthenticated]

    def _client_url(self, action: str) -> str:
        base = (settings.CLIENT_API_URL or "").rstrip("/")
        return f"{base}/api/v1/support/venues/{action}/"

    def _headers(self, request, content_type_json: bool = False) -> dict:
        return internal_proxy_headers(request, content_type_json=content_type_json)

    def _forward_response(self, resp: requests.Response) -> Response:
        try:
            payload = resp.json() if resp.content else {}
        except ValueError:
            payload = {"error": resp.text or "Invalid JSON from client"}
        return Response(payload, status=resp.status_code)

    def _no_client_url(self):
        return Response(
            {"error": "CLIENT_API_URL is not configured"},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    def get(self, request, action, *args, **kwargs):
        if action not in GET_ACTIONS:
            return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)
        if not (settings.CLIENT_API_URL or "").rstrip("/"):
            return self._no_client_url()
        try:
            resp = requests.get(
                self._client_url(action),
                params=dict(request.query_params),
                headers=self._headers(request),
                timeout=60,
            )
        except requests.RequestException:
            logger.warning("Support venues proxy GET failed", exc_info=True)
            return Response(
                {"error": "Client API unavailable"},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        return self._forward_response(resp)

    def post(self, request, action, *args, **kwargs):
        if action not in POST_ACTIONS:
            return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)
        enforce_admin_action(request, "venues", action)
        if not (settings.CLIENT_API_URL or "").rstrip("/"):
            return self._no_client_url()
        try:
            resp = requests.post(
                self._client_url(action),
                json=request.data,
                headers=self._headers(request, content_type_json=True),
                timeout=60,
            )
        except requests.RequestException:
            logger.warning("Support venues proxy POST failed", exc_info=True)
            return Response(
                {"error": "Client API unavailable"},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        log_support_action(
            action,
            user_id=getattr(request.user, "id", None),
            outcome="ok" if resp.ok else f"upstream_{resp.status_code}",
            domain="venues",
        )
        return self._forward_response(resp)

    def patch(self, request, action, *args, **kwargs):
        if action not in PATCH_ACTIONS:
            return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)
        enforce_admin_action(request, "venues", action)
        if not (settings.CLIENT_API_URL or "").rstrip("/"):
            return self._no_client_url()
        try:
            resp = requests.patch(
                self._client_url(action),
                json=request.data,
                headers=self._headers(request, content_type_json=True),
                timeout=60,
            )
        except requests.RequestException:
            logger.warning("Support venues proxy PATCH failed", exc_info=True)
            return Response(
                {"error": "Client API unavailable"},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        log_support_action(
            action,
            user_id=getattr(request.user, "id", None),
            outcome="ok" if resp.ok else f"upstream_{resp.status_code}",
            domain="venues",
        )
        return self._forward_response(resp)

    def delete(self, request, action, *args, **kwargs):
        if action not in DELETE_ACTIONS:
            return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)
        enforce_admin_action(request, "venues", action)
        if not (settings.CLIENT_API_URL or "").rstrip("/"):
            return self._no_client_url()
        try:
            resp = requests.delete(
                self._client_url(action),
                params=dict(request.query_params),
                headers=self._headers(request),
                timeout=60,
            )
        except requests.RequestException:
            logger.warning("Support venues proxy DELETE failed", exc_info=True)
            return Response(
                {"error": "Client API unavailable"},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        log_support_action(
            action,
            user_id=getattr(request.user, "id", None),
            outcome="ok" if resp.ok else f"upstream_{resp.status_code}",
            domain="venues",
        )
        return self._forward_response(resp)
