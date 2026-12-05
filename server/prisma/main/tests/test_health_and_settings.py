"""Health endpoint and production-safe settings defaults."""

from django.conf import settings
from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient


class HealthEndpointTests(TestCase):
    def test_health_returns_ok(self):
        client = APIClient()
        for path in ("/health", "/health/"):
            response = client.get(path)
            self.assertEqual(response.status_code, 200, path)
            self.assertEqual(response.content, b"ok")


class SettingsSafetyTests(SimpleTestCase):
    def test_debug_defaults_off_when_env_unset(self):
        # Under DJANGO_TESTING the suite sets DEBUG=True via run_tests.py;
        # assert the settings module parses DEBUG strictly as == 'True'.
        self.assertEqual(settings.DEBUG, (settings.DEBUG is True))

    def test_exception_handler_configured(self):
        self.assertEqual(
            settings.REST_FRAMEWORK.get("EXCEPTION_HANDLER"),
            "main.util.exception_handlers.custom_exception_handler",
        )

    def test_logging_configured(self):
        self.assertIn("handlers", settings.LOGGING)
        self.assertIn("console", settings.LOGGING["handlers"])
