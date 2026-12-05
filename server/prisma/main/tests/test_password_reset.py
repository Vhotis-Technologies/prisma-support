"""Password-reset validate must not leak user_email."""

from datetime import timedelta

from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from main.models.user import PasswordResetToken
from main.tests.helpers import create_support_user


@override_settings(SUPPORT_INTERNAL_API_KEY="test-internal-key")
class PasswordResetValidateTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = create_support_user(email="resetme@example.com")
        self.token = PasswordResetToken.objects.create(
            user=self.user,
            token="valid-reset-token-abc",
            expires_at=timezone.now() + timedelta(hours=1),
        )

    def test_validate_token_does_not_return_user_email(self):
        response = self.client.post(
            "/api/v1/auth/validate-reset-token/",
            {"token": self.token.token},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data.get("valid"))
        self.assertNotIn("user_email", response.data)
        self.assertNotIn("resetme@example.com", str(response.content))
