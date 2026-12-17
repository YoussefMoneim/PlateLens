"""Private loopback-only development server; never forward uploaded photos to a cloud API."""

import io
import threading
import time
from collections import deque
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from PIL import Image, ImageOps
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .engine import MODEL_URL, Label, Record, Turn, run, see
from .nutrition import lookup

app = FastAPI(title="PlateLens Local", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])
folder = Path(__file__).parent / "ui"
active = threading.Lock()
starts = deque()


@app.middleware("http")
async def boundaries(req: Request, next_call):
    if req.method == "POST":
        if req.headers.get("origin") not in [None, str(req.base_url).rstrip("/")]:
            return JSONResponse({"detail": "Use the local application."}, 403)
        size = req.headers.get("content-length", "")
        limit = 6_291_456 if req.url.path == "/scan" else 32000
        if not size.isdecimal() or len(size) > 9 or int(size) > limit:
            return JSONResponse({"detail": "Request too large."}, 413)
        if req.url.path in ("/scan", "/ask"):
            now = time.monotonic()
            while starts and starts[0] <= now - 60:
                starts.popleft()
            if len(starts) >= 18:
                return JSONResponse(
                    {"detail": "Local limit reached. Wait a minute."}, 429
                )
            starts.append(now)
    res = await next_call(req)
    res.headers["Cache-Control"] = "no-store"
    res.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"
    )
    res.headers["Referrer-Policy"] = "no-referrer"
    return res


@app.exception_handler(RequestValidationError)
async def invalid(req, error):
    return JSONResponse(
        {"detail": "Check the question, portions and selected USDA matches."}, 422
    )


def guarded(fn, arg):
    if not active.acquire(False):
        raise HTTPException(429, "The local model is busy. Please retry in a moment.")
    try:
        return fn(arg)
    except (ValueError, KeyError, TypeError, IndexError, httpx.HTTPError):
        raise HTTPException(
            503,
            "The local model could not finish a verified response. Retry with a clearer photo or shorter question.",
        ) from None
    finally:
        active.release()


@app.post("/scan")
async def scan(req: Request):
    from starlette.concurrency import run_in_threadpool

    if req.headers.get("content-type") not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(415, "Use a JPEG, PNG or WebP file.")
    data = await req.body()
    try:
        with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as src:
            if (
                src.width * src.height > 16_000_000
                or min(src.size) < 40
                or getattr(src, "is_animated", False)
            ):
                raise ValueError("size")
            preview = ImageOps.exif_transpose(src).convert("RGB")
            preview.thumbnail((448, 448))
            small = io.BytesIO()
            preview.info.clear()
            preview.save(small, format="JPEG", quality=91)
            del preview
            src.thumbnail((800, 800))
            im = ImageOps.exif_transpose(src).convert("RGB")
            im.info.clear()
            buf = io.BytesIO()
            im.save(buf, format="JPEG", quality=91)
    except (ValueError, OSError, Image.DecompressionBombError):
        raise HTTPException(400, "Choose a valid photo up to 16 megapixels.") from None
    start = time.monotonic()
    result = await run_in_threadpool(guarded, see, (small.getvalue(), buf.getvalue()))
    return {**result, "elapsed": round(time.monotonic() - start, 2)}


class Search(Record):
    name: Label


@app.post("/lookup")
def search(q: Search):
    return lookup(q.name)


@app.post("/ask")
def ask(t: Turn):
    return guarded(run, t)


@app.get("/")
def index():
    return FileResponse(folder / "index.html")


@app.get("/app.js")
def js():
    return FileResponse(folder / "app.js", media_type="text/javascript")


@app.get("/style.css")
def css():
    return FileResponse(folder / "style.css")


SAMPLES = {str(i): folder.parent / "samples" / f"{i}.jpg" for i in range(1, 5)}
SAMPLES.update(
    {
        "5": folder.parents[1] / "demo/assets/sushi.jpg",
        "6": folder.parents[1] / "demo/assets/pizza.jpg",
    }
)


@app.get("/samples/{key}.jpg")
def sample(key: str):
    if key not in SAMPLES:
        raise HTTPException(404, "No such example")
    return FileResponse(SAMPLES[key], media_type="image/jpeg")


@app.get("/health")
def health():
    try:
        with httpx.Client(timeout=2, trust_env=False) as client:
            ok = client.get(f"{MODEL_URL}/health").json().get("status") == "ok"
    except (ValueError, httpx.HTTPError):
        ok = False
    return {"ready": ok, "model": "Qwen3.5 2B · local"}
