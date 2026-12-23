"""
Application configuration.

Values can be overridden with environment variables so no code change
is needed between development and production.
"""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# A database of its own, so the basic edition never opens a project the
# full edition saved: that one may use settings this edition does not
# have, and saving it here would be refused anyway.
DATABASE_URL = os.environ.get(
    "NETENGINEER_DB_URL", f"sqlite:///{BASE_DIR / 'netengineer-osnovno.db'}"
)

# Where the frontend runs, the only origin allowed to call the API.
FRONTEND_ORIGIN = os.environ.get("NETENGINEER_FRONTEND_ORIGIN", "http://localhost:4400")
