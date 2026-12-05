"""Structured support audit / action logs (no PII, no tokens)."""

from __future__ import annotations

import logging

logger = logging.getLogger("main.audit")


def log_support_action(
    action: str,
    *,
    user_id=None,
    outcome: str = "ok",
    **fields,
) -> None:
    """
    Emit a single structured INFO line for a support staff mutation.

    Example: ``support.action action=delete_user_account user_id=… outcome=ok``
    """
    parts = [f"support.action action={action}", f"outcome={outcome}"]
    if user_id is not None:
        parts.append(f"user_id={user_id}")
    for key, value in fields.items():
        if value is None:
            continue
        parts.append(f"{key}={value}")
    logger.info(" ".join(parts))
