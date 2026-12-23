"""
Print the API's OpenAPI document to stdout.

The frontend's types are generated from this (see
frontend/scripts/generate-types.mjs), and a generator that needs a
running server is a generator nobody runs -- so the document comes from
importing the application rather than from asking it over HTTP. That
also means it works in CI, where there is no server and no port.

    cd backend && python tools/openapi_schema.py > openapi.json
"""

import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))

from app.main import app  # noqa: E402

json.dump(app.openapi(), sys.stdout, indent=2)
sys.stdout.write("\n")
