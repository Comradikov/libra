"""The backend receives the teacher credentials from the project .env via Compose."""

import hashlib
import hmac
import os
import re
import secrets
from urllib.parse import urlsplit

TEACHER_EMAIL = os.environ["TEACHER_EMAIL"].strip().lower()
TEACHER_PASSWORD = os.environ["TEACHER_PASSWORD"]

if (
    not re.fullmatch(r"[a-z0-9][a-z0-9._+-]*@gmail\.com", TEACHER_EMAIL)
    or len(TEACHER_EMAIL) > 254
):
    raise RuntimeError("Укажите Gmail-логин в TEACHER_EMAIL")
local_test_password = os.getenv(
    "ALLOW_SHORT_TEST_PASSWORD", "false"
).lower() == "true" and os.getenv("BIND_ADDRESS") in {"127.0.0.1", "::1"}
minimum_length = 1 if local_test_password else 12
if not minimum_length <= len(TEACHER_PASSWORD) <= 256:
    raise RuntimeError(
        f"TEACHER_PASSWORD должен содержать от {minimum_length} до 256 символов"
    )
try:
    ACCESS_KEY_SECRET = bytes.fromhex(os.getenv("ACCESS_KEY_SECRET", "").strip())
except ValueError:
    ACCESS_KEY_SECRET = b""
if len(ACCESS_KEY_SECRET) != 32:
    raise RuntimeError(
        "ACCESS_KEY_SECRET должен содержать 32 байта в hex. Выполните ./start в каталоге проекта на хосте для проверки и настройки .env."
    )


def teacher_login_path(configured: str) -> str:
    try:
        path = urlsplit(configured.strip()).path.rstrip("/")
    except ValueError:
        path = ""
    if len(path) <= 512 and re.fullmatch(
        r"/auth/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]{32,128}", path
    ):
        return path

    # An incomplete path is a prefix. Only the derived address opens the form.
    if len(path) > 447 or not re.fullmatch(r"/auth(?:/[A-Za-z0-9_-]+)*", path):
        path = "/auth/portal/teacher"
    token = hmac.digest(
        ACCESS_KEY_SECRET, b"teacher-entry:v1\0" + path.encode(), "sha256"
    ).hex()
    return f"{path}/{token}"


TEACHER_LOGIN_PATH = teacher_login_path(os.getenv("TEACHER_LOGIN_PATH", ""))


def derive(password, salt):
    return hashlib.scrypt(
        password.encode(), salt=bytes.fromhex(salt), n=2**15, r=8, p=1, maxmem=64 << 20
    ).hex()


def provision(db):
    # Keep the same user id and course ownership when the operator changes the login.
    existing = db.execute(
        """SELECT u.* FROM teacher_identity i JOIN users u ON u.id=i.user_id"""
    ).fetchone()
    if not existing:
        existing = db.execute(
            "SELECT * FROM users WHERE email=%s", (TEACHER_EMAIL,)
        ).fetchone()
        if existing and existing["role"] != "teacher":
            raise RuntimeError("Gmail-логин уже принадлежит ученику")
    uid = existing["id"] if existing else None
    stored = existing["password"] if existing else None
    if stored:
        salt, expected = stored.split(":")
        matches = hmac.compare_digest(derive(TEACHER_PASSWORD, salt), expected)
    else:
        matches = False
    if not matches or existing["email"] != TEACHER_EMAIL:
        salt = secrets.token_hex(16)
        encoded = salt + ":" + derive(TEACHER_PASSWORD, salt)
        if uid:
            db.execute(
                "UPDATE users SET email=%s,password=%s WHERE id=%s",
                (TEACHER_EMAIL, encoded, uid),
            )
            db.execute("DELETE FROM sessions WHERE user_id=%s", (uid,))
            db.execute("DELETE FROM teacher_entries")
        else:
            uid = db.execute(
                """INSERT INTO users(email,name,role,password) VALUES(%s,'Преподаватель','teacher',%s) RETURNING id""",
                (TEACHER_EMAIL, encoded),
            ).fetchone()["id"]
    db.execute(
        "INSERT INTO teacher_identity(user_id) VALUES(%s) ON CONFLICT(singleton) DO NOTHING",
        (uid,),
    )


def stamp(value):
    return hmac.digest(ACCESS_KEY_SECRET, value.encode(), "sha256").hex()


def show_login(base):
    print("Вход:", base.rstrip("/") + TEACHER_LOGIN_PATH)
    print("Логин:", TEACHER_EMAIL)
    print("Пароль Egelinavi:", TEACHER_PASSWORD)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://localhost:8095")
    parser.add_argument(
        "--path-only", action="store_true", help="Показать только путь входа"
    )
    args = parser.parse_args()
    if args.path_only:
        print(TEACHER_LOGIN_PATH)
    else:
        show_login(args.base_url)
