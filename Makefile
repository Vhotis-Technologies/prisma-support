.PHONY: test

# Run the support backend test suite (SQLite, no external services).
# Also works via: python3 scripts/run_tests.py  or  scripts\run_tests.bat
test:
	python3 scripts/run_tests.py
