"""
Celery tasks for the support Django app (transactional email via Microsoft Graph).
"""
import logging

from celery import shared_task
from django.conf import settings
from django.template.loader import render_to_string

from main.util.graph_mail import send_mail as graph_send_mail

logger = logging.getLogger(__name__)


def _password_reset_link(reset_token: str) -> str:
    """SPA reset URL when ``SUPPORT_WEB_BASE_URL`` is set; else Django HTML form."""
    web = (getattr(settings, "SUPPORT_WEB_BASE_URL", None) or "").strip().rstrip("/")
    if web:
        return f"{web}/reset-password?token={reset_token}"
    base = (getattr(settings, "SUPPORT_API_URL", None) or "").strip().rstrip("/")
    if not base:
        base = (getattr(settings, "BASE_URL", None) or "").strip().rstrip("/")
    if not base:
        base = "https://support.prismavalet.com"
    return f"{base}/api/v1/auth/web-reset-password/?token={reset_token}"


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_password_reset_email(self, user_email, user_name, reset_token):
    """
    Queue HTML password-reset email.

    Prefers the support-web SPA (``SUPPORT_WEB_URL`` / ``SUPPORT_WEB_BASE_URL``)
    at ``/reset-password?token=``. Falls back to Django
    ``/api/v1/auth/web-reset-password/`` until that env is set.

    Failures are logged and retried (Celery must not mark them succeeded).
    """
    subject = "Reset Your Prisma Support Password"
    web_reset_url = _password_reset_link(reset_token)

    html_message = render_to_string(
        "password_reset_email.html",
        {
            "user_name": user_name,
            "web_reset_url": web_reset_url,
            "expires_in": "1 hour",
        },
    )

    try:
        graph_send_mail(subject, html_message, user_email)
        logger.info("task_ok task=send_password_reset_email")
        return "Password reset email sent successfully"
    except Exception as exc:
        logger.exception(
            "task_failed task=send_password_reset_email retries=%s",
            self.request.retries,
        )
        raise self.retry(exc=exc)
