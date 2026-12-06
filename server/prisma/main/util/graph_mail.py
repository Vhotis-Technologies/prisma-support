"""
Microsoft Graph client-credentials mail sender for support transactional email.

``POST /users/{GRAPH_USER}/sendMail`` always targets the real mailbox
(``GRAPH_USER``, falling back to legacy ``GRAPH_SENDER``). ``noreply@`` is a
send-as alias on that mailbox: it is ``message.from`` only. Replies are
directed to ``GRAPH_REPLY_TO`` (support@).
"""
import os

import msal
import requests

GRAPH_API_ENDPOINT = "https://graph.microsoft.com/v1.0"
CLIENT_ID = os.getenv("GRAPH_CLIENT_ID")
CLIENT_SECRET = os.getenv("GRAPH_CLIENT_SECRET")
TENANT_ID = os.getenv("GRAPH_TENANT_ID")

DEFAULT_FROM_EMAIL = "noreply@prismavalet.com"
DEFAULT_FROM_NAME = "Prisma Car Care"
DEFAULT_REPLY_TO = "support@prismavalet.com"


def _clean(value):
    if value is None:
        return ""
    return str(value).strip()


def _configured(name):
    """Non-empty Django setting, otherwise the same-named environment variable."""
    try:
        from django.conf import settings
        from django.core.exceptions import ImproperlyConfigured
    except ImportError:
        return _clean(os.getenv(name))

    try:
        if settings.configured:
            text = _clean(getattr(settings, name, ""))
            if text:
                return text
    except ImproperlyConfigured:
        pass
    return _clean(os.getenv(name))


def mailbox_user():
    """Mailbox for the Graph sendMail path. ``GRAPH_SENDER`` is a legacy alias."""
    return _configured("GRAPH_USER") or _configured("GRAPH_SENDER")


def from_email_address():
    return {
        "address": _configured("GRAPH_FROM_EMAIL") or DEFAULT_FROM_EMAIL,
        "name": _configured("GRAPH_FROM_NAME") or DEFAULT_FROM_NAME,
    }


def reply_to_recipients():
    address = _configured("GRAPH_REPLY_TO") or DEFAULT_REPLY_TO
    return [{"emailAddress": {"address": address}}]


def get_access_token():
    """Acquire app-only Graph API bearer token (silent cache, else client credentials)."""
    authority = f"https://login.microsoftonline.com/{TENANT_ID}"
    app = msal.ConfidentialClientApplication(
        CLIENT_ID, authority=authority, client_credential=CLIENT_SECRET
    )

    result = app.acquire_token_silent(
        ["https://graph.microsoft.com/.default"], account=None
    )

    if not result:
        result = app.acquire_token_for_client(
            scopes=["https://graph.microsoft.com/.default"]
        )

    if "access_token" in result:
        return result["access_token"]
    raise Exception(
        f"Failed to acquire access token: {result.get('error')}, {result.get('error_description')}"
    )


def send_mail(subject, body_html, recipient):
    """
    Send HTML email via Graph ``sendMail`` for the configured mailbox user.

    The Graph user stays the real mailbox. ``message.from`` is the noreply
    alias (display name Prisma Car Care unless overridden) and ``replyTo``
    is the support inbox.

    Args:
        subject: Email subject line.
        body_html: HTML body content.
        recipient: To-address string.

    Returns:
        True on HTTP 202; raises on Graph errors.
    """
    user = mailbox_user()
    if not user:
        raise Exception(
            "GRAPH_USER is not set. Set GRAPH_USER to the sending mailbox "
            "(GRAPH_SENDER is accepted as a fallback)."
        )

    access_token = get_access_token()
    headers = {"Authorization": f"Bearer {access_token}"}
    email_msg = {
        "message": {
            "subject": subject,
            "body": {"contentType": "HTML", "content": body_html},
            "from": {"emailAddress": from_email_address()},
            "replyTo": reply_to_recipients(),
            "toRecipients": [{"emailAddress": {"address": recipient}}],
        }
    }

    response = requests.post(
        f"{GRAPH_API_ENDPOINT}/users/{user}/sendMail",
        headers=headers,
        json=email_msg,
    )

    if response.status_code == 202:
        return True
    raise Exception(f"Graph API error {response.status_code}: {response.text}")
