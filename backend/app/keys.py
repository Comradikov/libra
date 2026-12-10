import secrets
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from .auth import attempt, reject, session, teacher
from .db import database
from .teacher_config import stamp

router = APIRouter(prefix="/api")
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class NewKey(BaseModel):
    label: str = Field(default="", max_length=80)


class Redeem(BaseModel):
    code: str = Field(max_length=64)


@router.get("/keys")
def keys(user=Depends(teacher), db=Depends(database, scope="function")):
    return db.execute(
        """SELECT id,label,student_id,created_at,redeem_until,access_until,
        CASE WHEN revoked_at IS NOT NULL THEN 'revoked'
             WHEN coalesce(access_until,redeem_until)<=now() THEN 'expired'
             WHEN activated_at IS NULL THEN 'ready' ELSE 'active' END AS status
        FROM library_keys WHERE owner_id=%s ORDER BY id DESC""",
        (user["id"],),
    ).fetchall()


@router.post("/keys", status_code=201)
def generate(
    data: NewKey, user=Depends(teacher), db=Depends(database, scope="function")
):
    while True:
        code = "".join(secrets.choice(ALPHABET) for _ in range(8))
        if code.isalpha() or code.isdigit():
            continue
        row = db.execute(
            """INSERT INTO library_keys(owner_id,code_hash,label) VALUES(%s,%s,%s)
                          ON CONFLICT(code_hash) DO NOTHING RETURNING id,redeem_until""",
            (user["id"], stamp("library-key:" + code), data.label.strip()),
        ).fetchone()
        if row:
            return {**row, "code": code}


@router.delete("/keys/{key_id}")
def revoke(key_id: int, user=Depends(teacher), db=Depends(database, scope="function")):
    row = db.execute(
        """UPDATE library_keys SET revoked_at=coalesce(revoked_at,now()) WHERE id=%s AND owner_id=%s
                      RETURNING student_id""",
        (key_id, user["id"]),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Ключ не найден")
    if row["student_id"]:
        db.execute("DELETE FROM sessions WHERE user_id=%s", (row["student_id"],))
    return {"ok": True}


@router.post("/auth/redeem")
def redeem(
    data: Redeem,
    request: Request,
    response: Response,
    db=Depends(database, scope="function"),
):
    buckets = attempt(db, request, "key", 10)
    raw = data.code.strip()
    code = raw.upper() if raw.isascii() and len(raw) == 8 else ""
    row = db.execute(
        """SELECT id,label FROM library_keys WHERE code_hash=%s AND activated_at IS NULL
                      AND revoked_at IS NULL AND redeem_until>now() FOR UPDATE""",
        (stamp("library-key:" + code),),
    ).fetchone()
    if not row:
        reject(
            db, buckets, "Ключ недействителен. Проверьте ввод или запросите новый ключ."
        )
    name = row["label"] or f"Ученик №{row['id']}"
    user = db.execute(
        """INSERT INTO users(email,name,role) VALUES(%s,%s,'student') RETURNING id,email,name,role""",
        (f"key-{row['id']}@students.invalid", name),
    ).fetchone()
    db.execute(
        """UPDATE library_keys SET student_id=%s,activated_at=now(),access_until=now()+interval '14 days' WHERE id=%s""",
        (user["id"], row["id"]),
    )
    return session(response, db, user, request)
