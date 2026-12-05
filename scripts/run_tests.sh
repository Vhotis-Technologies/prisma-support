#!/usr/bin/env bash
# Unix wrapper for the support backend tests.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
exec python3 "$ROOT/run_tests.py" "$@"
