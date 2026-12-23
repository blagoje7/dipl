"""
NetEngineer backend entrypoint -- basic edition.

Creates the FastAPI application, registers the API routers and
configures CORS so the Astro frontend can talk to the API.

Run in development with:

    uvicorn app.main:app --port 8100 --reload

Port 8100 rather than the full edition's 8000, so the two can run side
by side on one machine.
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import hardware, topology, validation
from app.config import FRONTEND_ORIGIN
from app.database import init_db

log = logging.getLogger("netengineer")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Application lifespan: create database tables before serving."""
    init_db()
    yield


app = FastAPI(
    title="NetEngineer API (basic edition)",
    description="Visual network design: devices, ports, addresses, cables, "
                "loopbacks and routes, with checks",
    version="0.1.0",
    lifespan=lifespan,
)

# The tool runs on the machine of the person using it, beside its own
# frontend, so that frontend's origin is the only one allowed.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(topology.router, prefix="/api/topology", tags=["topology"])
app.include_router(validation.router, prefix="/api/validation", tags=["validation"])
app.include_router(hardware.router, prefix="/api/hardware", tags=["port-naming"])


@app.exception_handler(Exception)
async def unhandled_exception(_request: Request, exc: Exception) -> JSONResponse:
    """
    Anything that got out of a route, as JSON the frontend can show.

    The frontend reads `detail`, so an unexpected failure says something
    true on screen instead of "API error 500". The traceback is logged
    rather than sent.
    """
    log.exception("Unhandled error in %s %s", _request.method, _request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": f"{type(exc).__name__}: {exc}"},
    )


@app.get("/api/health")
def health_check() -> dict:
    """Simple liveness endpoint used by the frontend to check API status."""
    return {"status": "ok", "edition": "basic"}
