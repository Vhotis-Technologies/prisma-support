"""HTTP proxy: support-app → client Prisma ``support/valet-days/{action}/``."""
import logging

import requests
from django.conf import settings
from main.util.proxy_helpers import internal_proxy_headers
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)

GET_ACTIONS = frozenset({"list_valet_days", "get_valet_day_detail", "earnings_csv"})
PATCH_ACTIONS = frozenset({"update_valet_day", "open_valet_day", "cancel_valet_day", "reassign_valet_day", "mark_earning_paid"})
POST_ACTIONS = frozenset({"create_valet_day", "redeem_free_wash"})


class SupportValetDaysProxyView(APIView):
    """Authenticated BFF for valet day scheduling via the client API."""

    permission_classes = [IsAuthenticated]

    def _url(self, action: str) -> str:
        base = (settings.CLIENT_API_URL or "").rstrip("/")
        return f"{base}/api/v1/support/valet-days/{action}/"

    def _headers(self, request, content_type_json: bool = False) -> dict:
        return internal_proxy_headers(request, content_type_json=content_type_json)

    def _forward(self, resp: requests.Response) -> Response:
        try:
            payload = resp.json() if resp.content else {}
        except ValueError:
            payload = {"error": resp.text or "Invalid JSON from client"}
        return Response(payload, status=resp.status_code)

    def _missing(self):
        return Response({"error": "CLIENT_API_URL is not configured"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

    def _send(self, request, action, method: str):
        if not (settings.CLIENT_API_URL or "").rstrip("/"):
            return self._missing()
        kwargs = {"headers": self._headers(request, content_type_json=method != "get"), "timeout": 60}
        try:
            if method == "get":
                resp = requests.get(self._url(action), params=dict(request.query_params), **kwargs)
            else:
                resp = requests.request(method.upper(), self._url(action), json=request.data, **kwargs)
        except requests.RequestException as exc:
            logger.warning("Support valet day proxy failed: %s", exc)
            return Response({"error": "Client API unavailable", "detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        return self._forward(resp)

    def get(self, request, action, *args, **kwargs):
        if action not in GET_ACTIONS:
            return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)
        return self._send(request, action, "get")

    def post(self, request, action, *args, **kwargs):
        if action not in POST_ACTIONS:
            return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)
        return self._send(request, action, "post")

    def patch(self, request, action, *args, **kwargs):
        if action not in PATCH_ACTIONS:
            return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)
        return self._send(request, action, "patch")
