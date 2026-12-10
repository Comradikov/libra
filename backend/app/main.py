from contextlib import asynccontextmanager
from urllib.parse import urlsplit
from fastapi import FastAPI, Request, Depends
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from . import auth, courses, files, keys, shares
from .db import initialize, database, MAX_BYTES


@asynccontextmanager
async def lifespan(app):
    initialize()
    yield


app = FastAPI(
    title="Egelinavi",
    lifespan=lifespan,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
)


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        if origin and urlsplit(origin).netloc != request.headers.get("host"):
            return JSONResponse({"detail": "Недопустимый источник запроса"}, 403)
        length = request.headers.get("content-length", "0")
        if not length.isdecimal() or int(length) > MAX_BYTES + 1024 * 1024:
            return JSONResponse({"detail": "Слишком большой запрос"}, 413)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse({"detail": "Проверьте значения полей и формат данных"}, 422)


@app.get("/api/health")
def health(db=Depends(database, scope="function")):
    db.execute("SELECT 1")
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(keys.router)
for module in (courses, files, shares):
    app.include_router(module.router, dependencies=[Depends(auth.required)])
