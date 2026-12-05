"""JWT refresh rotation and logout blacklist require token_blacklist installed."""

from django.apps import apps
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from main.tests.helpers import DEFAULT_PASSWORD, auth_header, create_support_user


@override_settings(SUPPORT_INTERNAL_API_KEY="test-internal-key")
class JwtBlacklistTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        create_support_user(email="jwt@example.com", first_name="Jay", last_name="Tee")

    def test_token_blacklist_app_is_installed(self):
        self.assertTrue(apps.is_installed("rest_framework_simplejwt.token_blacklist"))
        # Tables from package migrations must exist after migrate.
        self.assertEqual(OutstandingToken.objects.count(), 0)
        self.assertEqual(BlacklistedToken.objects.count(), 0)

    def test_refresh_rotation_blacklists_previous_refresh_token(self):
        headers = auth_header(self.client, email="jwt@example.com")
        old_refresh = headers["refresh"]

        rotated = self.client.post(
            "/api/v1/authentication/refresh/",
            {"refresh": old_refresh},
            format="json",
        )
        self.assertEqual(rotated.status_code, 200)
        self.assertIn("access", rotated.data)
        self.assertIn("refresh", rotated.data)
        self.assertNotEqual(rotated.data["refresh"], old_refresh)

        reuse = self.client.post(
            "/api/v1/authentication/refresh/",
            {"refresh": old_refresh},
            format="json",
        )
        self.assertEqual(reuse.status_code, 401)

    def test_logout_blacklists_refresh_token(self):
        headers = auth_header(self.client, email="jwt@example.com")
        refresh = headers["refresh"]

        logout = self.client.post(
            "/api/v1/authentication/logout/",
            {"refresh": refresh},
            format="json",
        )
        self.assertEqual(logout.status_code, 200)
        self.assertGreaterEqual(BlacklistedToken.objects.count(), 1)

        reuse = self.client.post(
            "/api/v1/authentication/refresh/",
            {"refresh": refresh},
            format="json",
        )
        self.assertEqual(reuse.status_code, 401)

    def test_logout_requires_refresh_token(self):
        response = self.client.post("/api/v1/authentication/logout/", {}, format="json")
        self.assertEqual(response.status_code, 400)
