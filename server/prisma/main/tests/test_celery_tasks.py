"""Celery tasks must raise/retry on failure instead of swallowing errors."""

from unittest.mock import patch

from django.test import TestCase, override_settings

from main.tasks import send_password_reset_email


@override_settings(SUPPORT_INTERNAL_API_KEY="test-internal-key")
class CeleryTaskFailureTests(TestCase):
    @patch("main.tasks.graph_send_mail")
    def test_send_password_reset_email_succeeds(self, mock_send):
        mock_send.return_value = None
        result = send_password_reset_email(
            "user@example.com", "User Name", "tok_abc"
        )
        self.assertIn("successfully", result)
        mock_send.assert_called_once()

    @patch("main.tasks.graph_send_mail", side_effect=RuntimeError("smtp down"))
    def test_send_password_reset_email_raises_on_failure(self, _mock_send):
        # Eager mode + EAGER_PROPAGATES: retry eventually raises MaxRetriesExceededError
        # or the original exception — either way it must not return a success string.
        with self.assertRaises(Exception):
            send_password_reset_email("user@example.com", "User Name", "tok_abc")
