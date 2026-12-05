"""Staff auth: login, /me, public signup lock, admin invite."""

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from main.models.user import SupportStaff, User
from main.tests.helpers import DEFAULT_PASSWORD, auth_header, create_support_user


@override_settings(SUPPORT_INTERNAL_API_KEY="test-internal-key")
class StaffAuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.staff = create_support_user(
            email="staff@example.com",
            first_name="Sam",
            last_name="Staff",
            role="support",
        )
        self.admin = create_support_user(
            email="admin@example.com",
            first_name="Ada",
            last_name="Admin",
            role="admin",
            is_admin=True,
        )

    def test_login_returns_tokens_and_user_for_support_staff(self):
        response = self.client.post(
            "/api/v1/authentication/login/",
            {"email": "staff@example.com", "password": DEFAULT_PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["user"]["email"], "staff@example.com")
        self.assertEqual(response.data["user"]["role"], "support")

    def test_login_rejects_non_support_account(self):
        User.objects.create_user(
            email="outsider@example.com",
            password=DEFAULT_PASSWORD,
            first_name="Out",
            last_name="Sider",
            is_support=False,
        )
        response = self.client.post(
            "/api/v1/authentication/login/",
            {"email": "outsider@example.com", "password": DEFAULT_PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_me_requires_auth_and_returns_profile(self):
        unauthorized = self.client.get("/api/v1/me/")
        self.assertEqual(unauthorized.status_code, 401)

        headers = auth_header(self.client, email="staff@example.com")
        response = self.client.get(
            "/api/v1/me/",
            HTTP_AUTHORIZATION=headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["email"], "staff@example.com")

    def test_public_self_signup_is_disabled(self):
        response = self.client.post(
            "/api/v1/onboard/create_new_account/",
            {
                "credentials": {
                    "email": "newbie@example.com",
                    "password": DEFAULT_PASSWORD,
                    "first_name": "New",
                    "last_name": "Hire",
                }
            },
            format="json",
        )
        self.assertIn(response.status_code, (401, 403))
        self.assertFalse(User.objects.filter(email="newbie@example.com").exists())

    def test_non_admin_staff_cannot_invite(self):
        headers = auth_header(self.client, email="staff@example.com")
        response = self.client.post(
            "/api/v1/onboard/create_new_account/",
            {
                "credentials": {
                    "email": "invitee@example.com",
                    "password": DEFAULT_PASSWORD,
                    "first_name": "In",
                    "last_name": "Vitee",
                }
            },
            format="json",
            HTTP_AUTHORIZATION=headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 403)
        self.assertFalse(User.objects.filter(email="invitee@example.com").exists())

    def test_admin_can_invite_support_staff_without_returning_tokens(self):
        headers = auth_header(self.client, email="admin@example.com")
        response = self.client.post(
            "/api/v1/onboard/create_new_account/",
            {
                "credentials": {
                    "email": "invitee@example.com",
                    "password": DEFAULT_PASSWORD,
                    "first_name": "In",
                    "last_name": "Vitee",
                    "role": "support",
                }
            },
            format="json",
            HTTP_AUTHORIZATION=headers["HTTP_AUTHORIZATION"],
        )
        self.assertEqual(response.status_code, 201)
        self.assertNotIn("access", response.data)
        self.assertNotIn("refresh", response.data)
        invited = User.objects.get(email="invitee@example.com")
        self.assertTrue(invited.is_support)
        self.assertEqual(SupportStaff.objects.get(user=invited).role, "support")

        # Invited user can log in (existing accounts are not locked out).
        login = self.client.post(
            "/api/v1/authentication/login/",
            {"email": "invitee@example.com", "password": DEFAULT_PASSWORD},
            format="json",
        )
        self.assertEqual(login.status_code, 200)
