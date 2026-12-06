"""Graph sendMail payload: From alias, Reply-To support, mailbox stays GRAPH_USER."""

import os
from unittest.mock import Mock, patch

from django.template.loader import render_to_string
from django.test import SimpleTestCase, override_settings

from main.util.graph_mail import send_mail

_BLANK_FROM = {
    "GRAPH_FROM_EMAIL": "",
    "GRAPH_FROM_NAME": "",
    "GRAPH_REPLY_TO": "",
    "GRAPH_USER": "",
    "GRAPH_SENDER": "",
}


def _accepted_response():
    response = Mock()
    response.status_code = 202
    response.text = ""
    return response


class GraphMailPayloadTests(SimpleTestCase):
    def setUp(self):
        self.post_patch = patch("main.util.graph_mail.requests.post")
        self.token_patch = patch(
            "main.util.graph_mail.get_access_token", return_value="test-token"
        )
        self.mock_post = self.post_patch.start()
        self.token_patch.start()
        self.mock_post.return_value = _accepted_response()
        self.addCleanup(self.post_patch.stop)
        self.addCleanup(self.token_patch.stop)

    def _message(self):
        self.assertEqual(self.mock_post.call_count, 1)
        args, kwargs = self.mock_post.call_args
        self.assertEqual(kwargs["headers"]["Authorization"], "Bearer test-token")
        return args[0], kwargs["json"]["message"]

    @override_settings(
        GRAPH_USER="support@prismavalet.com",
        GRAPH_FROM_EMAIL="",
        GRAPH_FROM_NAME="",
        GRAPH_REPLY_TO="",
        GRAPH_SENDER="",
    )
    def test_default_from_and_reply_to(self):
        with patch.dict(os.environ, _BLANK_FROM, clear=False):
            self.assertTrue(send_mail("Subject", "<p>Hi</p>", "user@example.com"))

        url, message = self._message()
        self.assertEqual(
            url,
            "https://graph.microsoft.com/v1.0/users/support@prismavalet.com/sendMail",
        )
        self.assertEqual(
            message["from"]["emailAddress"],
            {
                "address": "noreply@prismavalet.com",
                "name": "Prisma Car Care",
            },
        )
        self.assertEqual(
            message["replyTo"],
            [{"emailAddress": {"address": "support@prismavalet.com"}}],
        )
        self.assertEqual(
            message["toRecipients"],
            [{"emailAddress": {"address": "user@example.com"}}],
        )
        self.assertNotIn("noreply@prismavalet.com", url)

    @override_settings(
        GRAPH_USER="support@prismavalet.com",
        GRAPH_FROM_EMAIL="custom-from@prismavalet.com",
        GRAPH_FROM_NAME="Custom Care",
        GRAPH_REPLY_TO="custom-reply@prismavalet.com",
    )
    def test_settings_override_from_and_reply_to(self):
        with patch.dict(
            os.environ,
            {
                "GRAPH_FROM_EMAIL": "env-from@example.com",
                "GRAPH_FROM_NAME": "Env Name",
                "GRAPH_REPLY_TO": "env-reply@example.com",
                "GRAPH_USER": "env-user@example.com",
            },
            clear=False,
        ):
            send_mail("Subject", "<p>Hi</p>", "user@example.com")

        url, message = self._message()
        self.assertTrue(url.endswith("/users/support@prismavalet.com/sendMail"))
        self.assertEqual(
            message["from"]["emailAddress"],
            {
                "address": "custom-from@prismavalet.com",
                "name": "Custom Care",
            },
        )
        self.assertEqual(
            message["replyTo"],
            [{"emailAddress": {"address": "custom-reply@prismavalet.com"}}],
        )

    @override_settings(
        GRAPH_USER="",
        GRAPH_SENDER="",
        GRAPH_FROM_EMAIL="",
        GRAPH_FROM_NAME="",
        GRAPH_REPLY_TO="",
    )
    def test_env_used_when_settings_blank(self):
        with patch.dict(
            os.environ,
            {
                "GRAPH_USER": "support@prismavalet.com",
                "GRAPH_FROM_EMAIL": "env-from@prismavalet.com",
                "GRAPH_FROM_NAME": "Env Care",
                "GRAPH_REPLY_TO": "env-reply@prismavalet.com",
            },
            clear=False,
        ):
            send_mail("Subject", "<p>Hi</p>", "user@example.com")

        url, message = self._message()
        self.assertTrue(url.endswith("/users/support@prismavalet.com/sendMail"))
        self.assertEqual(
            message["from"]["emailAddress"],
            {"address": "env-from@prismavalet.com", "name": "Env Care"},
        )
        self.assertEqual(
            message["replyTo"],
            [{"emailAddress": {"address": "env-reply@prismavalet.com"}}],
        )

    @override_settings(GRAPH_USER="", GRAPH_SENDER="support@prismavalet.com")
    def test_graph_sender_fallback_when_graph_user_unset(self):
        with patch.dict(os.environ, {"GRAPH_USER": "", "GRAPH_SENDER": ""}, clear=False):
            send_mail("Subject", "<p>Hi</p>", "user@example.com")

        url, message = self._message()
        self.assertTrue(url.endswith("/users/support@prismavalet.com/sendMail"))
        self.assertEqual(
            message["from"]["emailAddress"]["address"],
            "noreply@prismavalet.com",
        )

    @override_settings(GRAPH_USER="", GRAPH_SENDER="")
    def test_missing_mailbox_raises_without_posting(self):
        with patch.dict(os.environ, {"GRAPH_USER": "", "GRAPH_SENDER": ""}, clear=False):
            with self.assertRaises(Exception) as caught:
                send_mail("Subject", "<p>Hi</p>", "user@example.com")
        self.assertIn("GRAPH_USER", str(caught.exception))
        self.mock_post.assert_not_called()


class BaseEmailFooterTests(SimpleTestCase):
    def test_footer_contact_is_support_mailto_once(self):
        html = render_to_string("base_email.html", {})
        self.assertEqual(html.count("Contact us: support@prismavalet.com"), 1)
        self.assertEqual(html.count('href="mailto:support@prismavalet.com"'), 1)
        self.assertNotIn("noreply@prismavalet.com", html)

    def test_password_reset_keeps_body_contact_and_one_footer_line(self):
        html = render_to_string(
            "password_reset_email.html",
            {
                "user_name": "Ada",
                "web_reset_url": "https://desk.prismavalet.com/reset-password?token=abc",
                "expires_in": "1 hour",
            },
        )
        # Shared footer line, once. Body help box uses different wording.
        self.assertEqual(html.count("Contact us: support@prismavalet.com"), 1)
        self.assertIn("Contact us at", html)
        self.assertEqual(html.count('href="mailto:support@prismavalet.com"'), 2)
        self.assertNotIn("noreply@", html)
