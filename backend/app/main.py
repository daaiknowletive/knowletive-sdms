import logging
import time

from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.api.v1.router import api_router

logger = logging.getLogger("knowletive.perf")

app = FastAPI(
    title=settings.APP_NAME,
    description="Student Development and Management System",
    version="1.0.0",
    debug=settings.DEBUG,
)

# Compress JSON and text responses larger than 500 bytes.
app.add_middleware(GZipMiddleware, minimum_size=500)


@app.middleware("http")
async def performance_timing_middleware(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - start) * 1000.0
    response.headers["X-Response-Time-Ms"] = f"{elapsed_ms:.2f}"
    response.headers["Server-Timing"] = f"app;dur={elapsed_ms:.2f}"
    if elapsed_ms >= settings.SLOW_REQUEST_THRESHOLD_MS:
        logger.warning(
            "Slow request: %s %s took %.2fms (status=%s)",
            request.method,
            request.url.path,
            elapsed_ms,
            response.status_code,
        )
    return response


@app.exception_handler(PermissionError)
async def permission_error_handler(_request: Request, exc: PermissionError):
    return JSONResponse(status_code=403, content={"detail": str(exc)})


@app.exception_handler(ValueError)
async def value_error_handler(_request: Request, exc: ValueError):
    message = str(exc)
    status_code = 404 if message.lower().endswith("not found.") else 400
    return JSONResponse(status_code=status_code, content={"detail": message})

# Register API v1 routes only once
app.include_router(
    api_router,
    prefix=settings.API_V1_PREFIX,
)


@app.get("/")
def root():
    return {
        "application": settings.APP_NAME,
        "status": "running",
        "version": "1.0.0",
        "docs": "/docs",
    }