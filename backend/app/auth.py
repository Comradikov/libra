import hashlib
import secrets
import os
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from .db import database
from .teacher_config import TEACHER_LOGIN_PATH, derive, stamp
from .themes import PALETTES

router = APIRouter()
COOKIE = "egelinavi_session"
DAYS = 14
PROFILE = "u.id,u.email,u.name,u.role"
GLOBAL_FAILURE_LIMITS = {"key": 300, "teacher": 100}


def digest(raw):
    return hashlib.sha256(raw.encode()).hexdigest()


def current(request: Request, db=Depends(database, scope="function")):
    raw = request.cookies.get(COOKIE)
    if not raw:
        return None
    return db.execute(
        f"""SELECT {PROFILE} FROM sessions s JOIN users u ON u.id=s.user_id
        WHERE s.token=%s AND s.verified AND s.expires>now() AND (
            EXISTS(SELECT 1 FROM teacher_identity i WHERE i.user_id=u.id)
            OR EXISTS(SELECT 1 FROM library_keys k WHERE k.student_id=u.id AND k.revoked_at IS NULL AND k.access_until>now()))""",
        (digest(raw),),
    ).fetchone()


def required(user=Depends(current)):
    if not user:
        raise HTTPException(401, "Введите ключ доступа")
    return user


def teacher(user=Depends(required)):
    if user["role"] != "teacher":
        raise HTTPException(403, "Доступно преподавателю")
    return user


def set_cookie(response, name, value, age, path="/"):
    response.set_cookie(
        name,
        value,
        httponly=True,
        secure=os.getenv("COOKIE_SECURE", "false").lower() == "true",
        samesite="lax",
        max_age=age,
        path=path,
    )


def session(response, db, user, request):
    old = request.cookies.get(COOKIE, "")
    db.execute("DELETE FROM sessions WHERE token=%s OR expires<now()", (digest(old),))
    raw = secrets.token_urlsafe(32)
    db.execute(
        "INSERT INTO sessions(token,user_id,expires,verified) VALUES(%s,%s,now()+interval '14 days',true)",
        (digest(raw), user["id"]),
    )
    set_cookie(response, COOKIE, raw, DAYS * 86400)
    return user


def attempt(db, request, kind, limit):
    # Only nginx can reach the backend from outside Compose. It overwrites X-Real-IP.
    ip = request.headers.get("x-real-ip") or (
        request.client.host if request.client else "local"
    )
    buckets = [
        (stamp(kind + "s:all"), GLOBAL_FAILURE_LIMITS[kind]),
        (stamp(kind + ":" + ip), limit),
    ]
    for bucket, cap in buckets:
        row = db.execute(
            """INSERT INTO auth_attempts(bucket,expires) VALUES(%s,now()+interval '10 minutes')
            ON CONFLICT(bucket) DO UPDATE SET
              failures=CASE WHEN auth_attempts.expires<=now() THEN 0 ELSE auth_attempts.failures END,
              expires=CASE WHEN auth_attempts.expires<=now() THEN excluded.expires ELSE auth_attempts.expires END
            RETURNING failures, greatest(1,ceil(extract(epoch FROM expires-now())))::int AS retry""",
            (bucket,),
        ).fetchone()
        if row["failures"] >= cap:
            raise HTTPException(
                429,
                "Слишком много попыток. Попробуйте позже.",
                headers={"Retry-After": str(row["retry"])},
            )
    db.execute("DELETE FROM auth_attempts WHERE expires < now()-interval '1 day'")
    return [b for b, _ in buckets]


def reject(db, buckets, reason):
    db.execute(
        "UPDATE auth_attempts SET failures=failures+1 WHERE bucket=ANY(%s)", (buckets,)
    )
    db.commit()  # Keep failure counts even though this request returns an error.
    raise HTTPException(401, reason)


@router.get("/auth/{entry:path}", include_in_schema=False)
def open_teacher(entry: str):
    if not secrets.compare_digest(digest("/auth/" + entry), digest(TEACHER_LOGIN_PATH)):
        raise HTTPException(404, "Страница не найдена")
    return RedirectResponse("/?role=teacher", status_code=303)


@router.get("/api/auth/me")
def me(user=Depends(current), db=Depends(database, scope="function")):
    if user and user["role"] == "teacher":
        row = db.execute(
            "SELECT theme FROM teacher_identity WHERE user_id=%s", (user["id"],)
        ).fetchone()
        return {
            "user": user,
            "appearance": {"selected": row["theme"], "palettes": PALETTES},
        }
    return {"user": user}


class ThemeChoice(BaseModel):
    theme: str = Field(min_length=1, max_length=32)


@router.put("/api/teacher/theme")
def set_theme(
    data: ThemeChoice, user=Depends(teacher), db=Depends(database, scope="function")
):
    if data.theme not in PALETTES:
        raise HTTPException(422, "Выберите одну из доступных тем")
    db.execute(
        "UPDATE teacher_identity SET theme=%s WHERE user_id=%s", (data.theme, user["id"])
    )
    return {"theme": data.theme}


class Login(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(min_length=1, max_length=256)


@router.post("/api/auth/teacher")
def login(
    data: Login,
    response: Response,
    request: Request,
    db=Depends(database, scope="function"),
):
    buckets = attempt(db, request, "teacher", 5)
    user = db.execute(
        f"SELECT {PROFILE},u.password FROM users u JOIN teacher_identity i ON i.user_id=u.id"
    ).fetchone()
    salt, hashed = user.pop("password").split(":")
    if (
        not secrets.compare_digest(derive(data.password, salt), hashed)
        or data.email.strip().lower() != user["email"]
    ):
        reject(db, buckets, "Неверный логин или пароль")
    return session(response, db, user, request)


@router.post("/api/auth/logout")
def logout(
    request: Request, response: Response, db=Depends(database, scope="function")
):
    db.execute(
        "DELETE FROM sessions WHERE token=%s",
        (digest(request.cookies.get(COOKIE, "")),),
    )
    response.delete_cookie(COOKIE)
    return {"ok": True}
