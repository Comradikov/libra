import secrets
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from .auth import required, teacher
from .db import database
from .access import own, missing

router = APIRouter(prefix="/api")


class ShareForm(BaseModel):
    material_id: int | None = None
    scope: Literal["open", "members"] = "open"


@router.get("/courses/{cid}/links")
def links(cid: int, user=Depends(teacher), db=Depends(database, scope="function")):
    own(db, cid, user)
    return db.execute(
        "SELECT token,course_id,material_id,scope,created_at FROM share_links WHERE course_id=%s ORDER BY created_at DESC",
        (cid,),
    ).fetchall()


@router.post("/courses/{cid}/links", status_code=201)
def create_link(
    cid: int,
    data: ShareForm,
    user=Depends(teacher),
    db=Depends(database, scope="function"),
):
    own(db, cid, user)
    if data.material_id is not None:
        row = db.execute(
            "SELECT visible FROM materials WHERE id=%s AND course_id=%s",
            (data.material_id, cid),
        ).fetchone()
        if not row:
            missing()
        if not row["visible"]:
            raise HTTPException(
                422, "Откройте материал для учеников перед созданием ссылки"
            )
    return db.execute(
        """INSERT INTO share_links(token,course_id,material_id,scope) VALUES(%s,%s,%s,%s)
                         RETURNING token,course_id,material_id,scope,created_at""",
        (secrets.token_urlsafe(24), cid, data.material_id, data.scope),
    ).fetchone()


@router.delete("/courses/{cid}/links/{token}")
def revoke(
    cid: int, token: str, user=Depends(teacher), db=Depends(database, scope="function")
):
    own(db, cid, user)
    db.execute("DELETE FROM share_links WHERE course_id=%s AND token=%s", (cid, token))
    return {"ok": True}


def resolve(row, user, db):
    if not row:
        raise HTTPException(404, "Ссылка недействительна")
    cid = row["course_id"]
    is_owner = (
        user
        and db.execute(
            "SELECT 1 FROM courses WHERE id=%s AND owner_id=%s", (cid, user["id"])
        ).fetchone()
    )
    if row["scope"] == "members" and not is_owner:
        if not user:
            raise HTTPException(401, "Войдите в аккаунт, чтобы открыть ссылку")
        if not db.execute(
            "SELECT 1 FROM members WHERE course_id=%s AND user_id=%s", (cid, user["id"])
        ).fetchone():
            raise HTTPException(403, "Доступ открыт только ученикам этого курса")
    if (
        row["material_id"]
        and not is_owner
        and not db.execute(
            "SELECT 1 FROM materials WHERE id=%s AND visible", (row["material_id"],)
        ).fetchone()
    ):
        missing()
    return {k: row[k] for k in ("course_id", "material_id", "token", "scope")}


@router.get("/shares/{token}")
def share(token: str, user=Depends(required), db=Depends(database, scope="function")):
    return resolve(
        db.execute("SELECT * FROM share_links WHERE token=%s", (token,)).fetchone(),
        user,
        db,
    )
