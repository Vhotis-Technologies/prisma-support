#!/usr/bin/env python3
"""
Run the Prisma support backend test suite.

Works on macOS, Linux, and Windows. No Postgres, Redis, or GCS required.

Usage (from repo root):
  python scripts/run_tests.py
  make test
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
DJANGO_DIR = REPO_ROOT / "server" / "prisma"


def main() -> int:
    if not DJANGO_DIR.is_dir():
        print(f"Could not find Django project at {DJANGO_DIR}", file=sys.stderr)
        return 1

    env = os.environ.copy()
    env["DJANGO_TESTING"] = "1"
    env.setdefault("DJANGO_SETTINGS_MODULE", "prisma.settings")
    env.setdefault("PRISMA_ENV", "staging")
    env.setdefault("DEBUG", "True")
    # Ensure a secret exists even if the shell has an empty DJANGO_SECRET_KEY.
    env.setdefault("DJANGO_SECRET_KEY", "test-insecure-django-secret-key")
    env.setdefault("SUPPORT_INTERNAL_API_KEY", "test-internal-key")

    cmd = [sys.executable, "manage.py", "test", "main.tests", "-v", "2", *sys.argv[1:]]
    print("Running:", " ".join(cmd))
    print("cwd:", DJANGO_DIR)
    completed = subprocess.run(cmd, cwd=str(DJANGO_DIR), env=env)
    return completed.returncode


if __name__ == "__main__":
    raise SystemExit(main())
