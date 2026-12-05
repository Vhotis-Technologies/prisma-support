"""Admin-only gates on destructive support BFF proxies."""

from unittest.mock import MagicMock, patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from main.tests.helpers import auth_header, create_support_user


@override_settings(
    SUPPORT_INTERNAL_API_KEY="test-internal-key",
    CLIENT_API_URL="https://client.test.example",
    DETAILER_API_URL="https://crew.test.example",
)
class AdminActionGateTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        create_support_user(email="staff@example.com", role="support")
        create_support_user(
            email="admin@example.com", role="admin", is_admin=True
        )
        self.staff_headers = auth_header(self.client, email="staff@example.com")
        self.admin_headers = auth_header(self.client, email="admin@example.com")

    def test_staff_cannot_delete_user_account(self):
        response = self.client.post(
            "/api/v1/customers/delete_user_account/",
            {"user_id": "u1"},
            format="json",
            HTTP_AUTHORIZATION=self.staff_headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 403)

    @patch("main.views.customers.requests.post")
    def test_admin_can_delete_user_account(self, mock_post):
        upstream = MagicMock()
        upstream.status_code = 200
        upstream.ok = True
        upstream.content = b'{"ok":true}'
        upstream.json.return_value = {"ok": True}
        mock_post.return_value = upstream

        response = self.client.post(
            "/api/v1/customers/delete_user_account/",
            {"user_id": "u1"},
            format="json",
            HTTP_AUTHORIZATION=self.admin_headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 200)
        mock_post.assert_called_once()

    def test_staff_cannot_mark_partner_payout_paid(self):
        response = self.client.post(
            "/api/v1/payouts/mark_partner_payout_paid/",
            {"payout_id": "p1"},
            format="json",
            HTTP_AUTHORIZATION=self.staff_headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 403)

    def test_staff_cannot_delete_venue(self):
        response = self.client.delete(
            "/api/v1/venues/delete_venue/?venue_id=v1",
            HTTP_AUTHORIZATION=self.staff_headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 403)

    @patch("main.views.bookings.requests.patch")
    def test_staff_can_still_cancel_booking(self, mock_patch):
        """Cancel booking remains available to all support staff."""
        upstream = MagicMock()
        upstream.status_code = 200
        upstream.ok = True
        upstream.content = b'{"ok":true}'
        upstream.json.return_value = {"ok": True}
        mock_patch.return_value = upstream

        response = self.client.patch(
            "/api/v1/bookings/cancel_booking/",
            {"bookingId": "bk_1"},
            format="json",
            HTTP_AUTHORIZATION=self.staff_headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 200)
