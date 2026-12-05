# Prisma Support

Support desk for Prisma Car Care: Expo mobile app (`support-app/`), Vite web desk (`support-web/`), and Django BFF (`server/`, project package `prisma`).

Staff authentication and crew chat live in this repo. Bookings, tickets, customers, and related domains are proxied to the client backend.

## Staff accounts

Public self-signup is disabled. Create support staff in either of these ways:

1. **Django admin** at `/support-admin/` (recommended for day-to-day invites). Tick `is_support` and add a Support staff role inline.
2. **Admin-only API** `POST /api/v1/onboard/create_new_account/` with a support-admin JWT and a `credentials` body (same shape as the former public register).

Existing users are unaffected and can keep signing in.

## Running tests

Backend tests use SQLite in-process. They do **not** need Postgres, Redis, GCS, or a running client API.

From the repository root:

```bash
make test
```

Or equivalently:

```bash
python3 scripts/run_tests.py
```

On Windows:

```bat
scripts\run_tests.bat
```

Optional: pass extra Django test args after the script, e.g. `python3 scripts/run_tests.py main.tests.test_auth`.

CI runs the same command on every push and pull request (see `.github/workflows/support-tests.yml`). The existing deploy workflow is unchanged.
