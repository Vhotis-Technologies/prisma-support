"""Crew chat REST flows that live on the support BFF (not proxied)."""

import uuid
from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from main.models.crew_chat import CrewChatMessage, CrewChatThread
from main.tests.helpers import auth_header, create_support_user


@override_settings(SUPPORT_INTERNAL_API_KEY="test-internal-key")
class CrewChatTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        create_support_user(email="chat@example.com", first_name="Casey", last_name="Chat")
        self.headers = auth_header(self.client, email="chat@example.com")
        self.thread = CrewChatThread.objects.create(
            crew_user_id=uuid.uuid4(),
            crew_name="Dana Detailer",
            crew_email="dana@example.com",
            status=CrewChatThread.Status.OPEN,
        )

    def test_list_threads(self):
        response = self.client.get(
            "/api/v1/crew-chat/list_threads/",
            HTTP_AUTHORIZATION=self.headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 200)
        threads = response.data["data"]["threads"]
        self.assertEqual(len(threads), 1)
        self.assertEqual(threads[0]["crew_email"], "dana@example.com")

    def test_get_thread_marks_support_unread_zero(self):
        self.thread.support_unread_count = 3
        self.thread.save(update_fields=["support_unread_count"])

        response = self.client.get(
            f"/api/v1/crew-chat/get_thread/?thread_id={self.thread.id}",
            HTTP_AUTHORIZATION=self.headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 200)
        self.thread.refresh_from_db()
        self.assertEqual(self.thread.support_unread_count, 0)

    @patch("main.views.crew_chat.notify_crew_new_support_message")
    def test_send_message_persists_and_increments_crew_unread(self, _notify):
        response = self.client.post(
            "/api/v1/crew-chat/send_message/",
            {"thread_id": str(self.thread.id), "body": "Hello from support"},
            format="json",
            HTTP_AUTHORIZATION=self.headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(CrewChatMessage.objects.filter(thread=self.thread).count(), 1)
        self.thread.refresh_from_db()
        self.assertEqual(self.thread.crew_unread_count, 1)
