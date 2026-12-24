"""
Application configuration.

"""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


DATABASE_URL = os.environ.get(
    "NETENGINEER_DB_URL", f"sqlite:///{BASE_DIR / 'netengineer-osnovno.db'}"
)

# Where the frontend runs, the only origin allowed to call the API.
FRONTEND_ORIGIN = os.environ.get("NETENGINEER_FRONTEND_ORIGIN", "http://localhost:4400")
