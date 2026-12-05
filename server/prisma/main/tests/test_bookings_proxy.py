"""Booking proxy: forwards to client API with internal key; upstream mocked."""

from unittest.mock import MagicMock, patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from main.tests.helpers import auth_header, create_support_user


@override_settings(
    SUPPORT_INTERNAL_API_KEY="test-internal-key",
    CLIENT_API_URL="https://client.test.example",
)
class BookingsProxyTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        create_support_user(email="proxy@example.com", first_name="Pat", last_name="Proxy")
        self.headers = auth_header(self.client, email="proxy@example.com")

    @patch("main.views.bookings.requests.get")
    def test_get_bookings_list_proxies_with_internal_key(self, mock_get):
        upstream = MagicMock()
        upstream.status_code = 200
        upstream.content = b'{"data":{"bookings":[]}}'
        upstream.json.return_value = {"data": {"bookings": []}}
        mock_get.return_value = upstream

        response = self.client.get(
            "/api/v1/bookings/get_bookings_list/",
            HTTP_AUTHORIZATION=self.headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["bookings"], [])

        mock_get.assert_called_once()
        args, kwargs = mock_get.call_args
        self.assertEqual(
            args[0],
            "https://client.test.example/api/v1/support/bookings/get_bookings_list/",
        )
        self.assertEqual(kwargs["headers"]["X-Support-Internal-Key"], "test-internal-key")

    @patch("main.views.bookings.requests.patch")
    def test_reschedule_booking_proxy_forwards_json_body(self, mock_patch):
        upstream = MagicMock()
        upstream.status_code = 200
        upstream.content = b'{"message":"ok"}'
        upstream.json.return_value = {"message": "ok"}
        mock_patch.return_value = upstream

        body = {
            "bookingId": "bk_123",
            "new_date": "2026-04-01",
            "new_time": "10:00",
        }
        response = self.client.patch(
            "/api/v1/bookings/reschedule_booking/",
            body,
            format="json",
            HTTP_AUTHORIZATION=self.headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["message"], "ok")

        mock_patch.assert_called_once()
        _args, kwargs = mock_patch.call_args
        self.assertEqual(kwargs["json"], body)
        self.assertEqual(kwargs["headers"]["X-Support-Internal-Key"], "test-internal-key")

    def test_unknown_booking_action_is_rejected(self):
        response = self.client.get(
            "/api/v1/bookings/not_a_real_action/",
            HTTP_AUTHORIZATION=self.headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 400)

    def test_bookings_proxy_requires_authentication(self):
        response = self.client.get("/api/v1/bookings/get_bookings_list/")
        self.assertEqual(response.status_code, 401)
