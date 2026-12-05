"""Crew chat bridge: auth status codes, sender binding, no DEBUG 500 on bad key."""

import uuid
from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from main.models.crew_chat import CrewChatMessage, CrewChatThread


@override_settings(SUPPORT_INTERNAL_API_KEY="test-internal-key")
class CrewChatBridgeAuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.crew_id = uuid.uuid4()
        self.thread = CrewChatThread.objects.create(
            crew_user_id=self.crew_id,
            crew_name="Dana Detailer",
            crew_email="dana@example.com",
            status=CrewChatThread.Status.OPEN,
        )

    def test_missing_internal_key_returns_401_not_500(self):
        response = self.client.post(
            "/api/v1/crew-chat-bridge/get_or_create_thread/",
            {"crew_user_id": str(self.crew_id)},
            format="json",
        )
        self.assertEqual(response.status_code, 401)
        self.assertNotIn(b"Traceback", response.content)
        self.assertNotIn(b"accepted_renderer", response.content)

    def test_invalid_internal_key_returns_403_not_500(self):
        response = self.client.post(
            "/api/v1/crew-chat-bridge/get_or_create_thread/",
            {"crew_user_id": str(self.crew_id)},
            format="json",
            HTTP_X_SUPPORT_INTERNAL_KEY="wrong-key",
        )
        self.assertEqual(response.status_code, 403)
        self.assertNotIn(b"Traceback", response.content)

    @override_settings(SUPPORT_INTERNAL_API_KEY="")
    def test_unconfigured_key_returns_503(self):
        response = self.client.post(
            "/api/v1/crew-chat-bridge/get_or_create_thread/",
            {"crew_user_id": str(self.crew_id)},
            format="json",
            HTTP_X_SUPPORT_INTERNAL_KEY="anything",
        )
        self.assertEqual(response.status_code, 503)

    @patch("main.views.crew_chat.broadcast_thread_message", create=True)
    def test_send_message_binds_sender_to_thread_crew(self, *_mocks):
        response = self.client.post(
            "/api/v1/crew-chat-bridge/send_message/",
            {
                "thread_id": str(self.thread.id),
                "body": "Hello from crew",
                # Intentionally omit sender_id — server must bind to thread.crew_user_id
            },
            format="json",
            HTTP_X_SUPPORT_INTERNAL_KEY="test-internal-key",
        )
        self.assertEqual(response.status_code, 200)
        msg = CrewChatMessage.objects.get(thread=self.thread)
        self.assertEqual(str(msg.sender_id), str(self.crew_id))

    def test_spoofed_sender_id_is_rejected(self):
        response = self.client.post(
            "/api/v1/crew-chat-bridge/send_message/",
            {
                "thread_id": str(self.thread.id),
                "body": "Impersonation attempt",
                "sender_id": str(uuid.uuid4()),
            },
            format="json",
            HTTP_X_SUPPORT_INTERNAL_KEY="test-internal-key",
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(CrewChatMessage.objects.filter(thread=self.thread).count(), 0)

    def test_matching_sender_id_accepted(self):
        response = self.client.post(
            "/api/v1/crew-chat-bridge/send_message/",
            {
                "thread_id": str(self.thread.id),
                "body": "Legit message",
                "sender_id": str(self.crew_id),
                "sender_name": "Dana Detailer",
            },
            format="json",
            HTTP_X_SUPPORT_INTERNAL_KEY="test-internal-key",
        )
        self.assertEqual(response.status_code, 200)
        msg = CrewChatMessage.objects.get(thread=self.thread)
        self.assertEqual(str(msg.sender_id), str(self.crew_id))
