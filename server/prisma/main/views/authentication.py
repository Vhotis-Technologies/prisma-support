"""
Authentication API for the support mobile app and web BFF.

**CustomTokenObtainPairView**
    Issues JWT access/refresh pairs. Serializer enforces support-staff eligibility and
    embeds a normalized user payload for the client.

**AuthenticationView**
    Admin-only staff invite (``create_new_account``). Public self-signup is disabled;
    existing admins create accounts here or via Django admin (``/support-admin/``).

**LogoutView**
    Blacklists the submitted refresh token so logout/refresh rotation take effect.

Login/invite/logout POSTs are IP rate-limited (see ``ratelimit`` decorators) to reduce brute force.
"""
from datetime import datetime

from django.db import transaction
from django.http import JsonResponse
from django.utils.decorators import method_decorator
from django_ratelimit.decorators import ratelimit
from rest_framework import status
from rest_framework.generics import CreateAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView as BaseTokenRefreshView

from main.models.user import SupportStaff, User
from main.permissions import IsSupportAdmin
from main.serializers import (
    CustomTokenObtainPairSerializer,
    support_app_user_payload,
)
from main.util.ratelimit_helpers import rate_limit_json_response


def _auth_rate_limit_block(request):
    """Stricter 429 response for login/register endpoints (5/min per IP)."""
    return JsonResponse({"detail": "Too many requests. Try again later."}, status=429)


@method_decorator(
    ratelimit(key="ip", rate="5/m", method="POST", block=_auth_rate_limit_block),
    name="post",
)
class CustomTokenObtainPairView(TokenObtainPairView):
    permission_classes = [AllowAny]
    serializer_class = CustomTokenObtainPairSerializer


@method_decorator(
    ratelimit(key="ip", rate="30/m", method="POST", block=rate_limit_json_response),
    name="post",
)
class TokenRefreshView(BaseTokenRefreshView):
    permission_classes = [AllowAny]


@method_decorator(
    ratelimit(key="ip", rate="5/m", method="POST", block=_auth_rate_limit_block),
    name="post",
)
class AuthenticationView(CreateAPIView):
    """
    Staff onboarding actions. Public self-signup is not available.

    ``create_new_account`` invites a support staff user and requires an authenticated
    support admin (or Django superuser). Prefer Django admin for day-to-day invites.
    """

    permission_classes = [IsAuthenticated, IsSupportAdmin]
    action_handlers = {
        "create_new_account": "invite_staff",
    }

    def post(self, request, *args, **kwargs):
        """Route ``action`` URL segment to invite or other onboarding handlers."""
        action = kwargs.get("action")
        if action not in self.action_handlers:
            return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)

        handler = getattr(self, self.action_handlers[action])
        return handler(request)

    def invite_staff(self, request):
        """
        Admin-only support staff invite. Expects request.data.credentials:
        email, password, first_name, last_name (same shape as the former public register).

        Optional ``role`` in credentials: ``support`` (default) or ``admin``.
        Creates User (is_support) + SupportStaff. Does not issue tokens for the new user.
        """
        try:
            data = request.data.get("credentials")
            if not data or not isinstance(data, dict):
                return Response(
                    {"error": "credentials object is required"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            email = (data.get("email") or "").strip().lower()
            password = data.get("password") or ""
            first_name = (data.get("first_name") or "").strip()
            last_name = (data.get("last_name") or "").strip()
            gender = (data.get("gender") or "").strip().lower()
            dob_raw = data.get("dob")
            role = (data.get("role") or "support").strip().lower()

            if not all([email, password, first_name, last_name]):
                return Response(
                    {"error": "email, password, first_name, and last_name are required"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if len(password) < 8:
                return Response(
                    {"error": "Password must be at least 8 characters."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if role not in ("support", "admin"):
                return Response(
                    {"error": "role must be support or admin."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if User.objects.filter(email__iexact=email).exists():
                return Response(
                    {"error": "A user with this email already exists."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            dob = None
            if dob_raw not in (None, ""):
                if not isinstance(dob_raw, str):
                    return Response(
                        {"error": "dob must be an ISO date string (YYYY-MM-DD)."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                try:
                    dob = datetime.strptime(dob_raw[:10], "%Y-%m-%d").date()
                except ValueError:
                    return Response(
                        {"error": "Invalid date of birth."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            if gender and gender not in ("male", "female"):
                return Response(
                    {"error": "gender must be male or female."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            with transaction.atomic():
                user = User.objects.create_user(
                    email=email,
                    password=password,
                    first_name=first_name,
                    last_name=last_name,
                )
                user.is_support = True
                update_fields = ["is_support"]
                if role == "admin":
                    user.is_admin = True
                    update_fields.append("is_admin")
                if gender:
                    user.gender = gender
                    update_fields.append("gender")
                if dob is not None:
                    user.dob = dob
                    update_fields.append("dob")
                user.save(update_fields=update_fields)
                SupportStaff.objects.create(user=user, role=role)

            return Response(
                {
                    "message": "Support staff account created successfully.",
                    "user": support_app_user_payload(user),
                },
                status=status.HTTP_201_CREATED,
            )
        except Exception:
            import logging

            logging.getLogger(__name__).exception(
                "support.invite_failed actor_id=%s",
                getattr(request.user, "id", None),
            )
            return Response(
                {"error": "Failed to create support staff account."},
                status=status.HTTP_400_BAD_REQUEST,
            )


@method_decorator(
    ratelimit(key="ip", rate="30/m", method="POST", block=rate_limit_json_response),
    name="post",
)
class LogoutView(APIView):
    """
    Blacklist a refresh token so it cannot be reused after logout.

    Accepts ``{"refresh": "<token>"}``. Authentication is optional so a client can
    still blacklist after clearing local access state; a valid refresh is required.
    """

    permission_classes = [AllowAny]

    def post(self, request, *args, **kwargs):
        refresh = request.data.get("refresh")
        if not refresh:
            return Response(
                {"error": "refresh token is required"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            token = RefreshToken(refresh)
            token.blacklist()
        except TokenError:
            return Response(
                {"error": "Invalid or expired refresh token."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except AttributeError:
            return Response(
                {
                    "error": (
                        "Token blacklist is not configured. "
                        "Ensure rest_framework_simplejwt.token_blacklist is installed."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        # Optionally revoke the short-lived access token so WS disconnects immediately.
        access = request.data.get("access")
        if access:
            try:
                from django.core.cache import cache
                from rest_framework_simplejwt.tokens import AccessToken

                access_token = AccessToken(access)
                jti = access_token.get("jti")
                exp = access_token.get("exp")
                if jti and exp:
                    from django.utils import timezone

                    ttl = max(int(exp - timezone.now().timestamp()), 1)
                    cache.set(f"blacklist_access_{jti}", True, timeout=ttl)
            except Exception:
                # Access revoke is best-effort; refresh blacklist already succeeded.
                pass

        return Response({"message": "Logged out successfully."}, status=status.HTTP_200_OK)
