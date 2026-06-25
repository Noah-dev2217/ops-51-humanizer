"""Vercel serverless entrypoint (ASGI).

Vercel's Python runtime serves the `app` object exposed here, and vercel.json
rewrites every path to this function so FastAPI's own routes (/score, /health)
handle the request.

Local dev is unaffected — it still runs `uvicorn app.main:app`. This file only
matters on Vercel.
"""
import os
import sys

# When Vercel runs this file from the /api directory, the project root (which
# holds the `app` package) isn't on sys.path yet. Add it so `import app.*` works.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.main import app  # noqa: E402  (path bootstrap must run first)

# Re-export for Vercel's ASGI detection.
__all__ = ["app"]
