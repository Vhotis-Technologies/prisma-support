"""Shared factories and auth helpers for support BFF tests."""

from main.models.user import SupportStaff, User


DEFAULT_PASSWORD = "Support-Test-Pass-9!"


def create_support_user(
    *,
    email: str,
    password: str = DEFAULT_PASSWORD,
    first_name: str = "Test",
    last_name: str = "User",
    role: str = "support",
    is_admin: bool = False,
) -> User:
    """Create a support staff user with matching ``SupportStaff`` row."""
    user = User.objects.create_user(
        email=email,
        password=password,
        first_name=first_name,
        last_name=last_name,
        is_support=True,
        is_admin=is_admin or role == "admin",
    )
    SupportStaff.objects.create(user=user, role=role)
    return user


def auth_header(client, *, email: str, password: str = DEFAULT_PASSWORD) -> dict:
    """Log in via the JWT endpoint and return an Authorization header dict."""
    response = client.post(
        "/api/v1/authentication/login/",
        {"email": email, "password": password},
        format="json",
    )
    assert response.status_code == 200, response.content
    access = response.data["access"]
    return {
        "HTTP_AUTHORIZATION": f"Bearer {access}",
        "access": access,
        "refresh": response.data["refresh"],
        "login_payload": response.data,
    }
