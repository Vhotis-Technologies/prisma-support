"""HTTP proxy: support-app → client Prisma ``places/{action}/``.

The Google key stays on the client service. Support only forwards the search.
"""
import logging

import requests
from django.conf import settings
from main.util.proxy_helpers import internal_proxy_headers
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)

GET_ACTIONS = frozenset({"autocomplete", "details"})


class SupportPlacesProxyView(APIView):
    """Authenticated address search for venue setup."""

    permission_classes = [IsAuthenticated]

    def get(self, request, action, *args, **kwargs):
        if action not in GET_ACTIONS:
            return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)
        base = (settings.CLIENT_API_URL or "").rstrip("/")
        if not base:
            return Response({"error": "CLIENT_API_URL is not configured"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        params = dict(request.query_params)
        if action == "autocomplete" and not params.get("components"):
            params["components"] = "country:ie"
        try:
            resp = requests.get(
                f"{base}/api/v1/places/{action}/",
                params=params,
                headers=internal_proxy_headers(request),
                timeout=15,
            )
        except requests.RequestException as exc:
            logger.warning("Support places proxy failed: %s", exc)
            return Response({"error": "Address search is temporarily unavailable."}, status=status.HTTP_502_BAD_GATEWAY)
        try:
            payload = resp.json() if resp.content else {}
        except ValueError:
            payload = {"error": resp.text or "Invalid JSON from client"}
        return Response(payload, status=resp.status_code)
