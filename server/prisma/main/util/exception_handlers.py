"""JSON-safe exception handlers — never leak tracebacks or paths when DEBUG is off."""

from __future__ import annotations

import logging
import uuid

from django.conf import settings
from django.http import JsonResponse
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def custom_exception_handler(exc, context):
    """
    DRF exception handler: keep default APIException responses, convert unexpected
    errors to opaque JSON 500s when DEBUG is False.
    """
    response = exception_handler(exc, context)
    if response is not None:
        return response

    if settings.DEBUG:
        return None

    error_id = uuid.uuid4().hex[:12]
    request = context.get("request")
    path = getattr(request, "path", "") if request is not None else ""
    logger.exception(
        "unhandled_api_error error_id=%s path=%s",
        error_id,
        path,
        exc_info=exc,
    )
    return Response(
        {"error": "Internal server error", "error_id": error_id},
        status=500,
    )


def json_server_error(request):
    """Django handler500: JSON body with an opaque error id (no traceback)."""
    error_id = uuid.uuid4().hex[:12]
    logger.exception(
        "unhandled_server_error error_id=%s path=%s",
        error_id,
        getattr(request, "path", ""),
    )
    return JsonResponse(
        {"error": "Internal server error", "error_id": error_id},
        status=500,
    )
