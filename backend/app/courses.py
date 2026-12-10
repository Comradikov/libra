from typing import Literal, Annotated
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from pydantic import BaseModel, Field, StringConstraints
from .db import database, connect, cleanup
from .auth import current, required, teacher
from .access import COURSE, MATERIAL, own, access, missing

router = APIRouter(prefix="/api")
Title = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)
]


class CourseForm(BaseModel):
    title: Title
    description: str = Field(default="", max_length=2000)
    kind: Literal["course", "collection"] = "course"
    public: bool = False


class UnitForm(BaseModel):
    title: Title
    parent_id: int | None = None


class MemberForm(BaseModel):
    student_id: int


@router.get("/library")
def library(
    mine: bool = False, user=Depends(current), db=Depends(database, scope="function")
):
    if mine and not user:
        raise HTTPException(401, "Войдите в аккаунт")
    uid = user["id"] if user else 0
    membership = "(c.owner_id=%(uid)s OR EXISTS(SELECT 1 FROM members e WHERE e.user_id=%(uid)s AND e.course_id=c.id))"
    scope = membership if mine else f"((c.public AND c.listed) OR {membership})"
    courses = db.execute(
        COURSE + " WHERE " + scope + " ORDER BY c.created_at DESC,c.id", {"uid": uid}
    ).fetchall()
    materials = db.execute(
        MATERIAL
        + " WHERE "
        + scope
        + " AND (m.visible OR c.owner_id=%(uid)s) ORDER BY m.created_at DESC,m.id",
        {"uid": uid},
    ).fetchall()
    return {"courses": courses, "materials": materials}


@router.post("/courses", status_code=201)
def create_course(
    data: CourseForm, user=Depends(teacher), db=Depends(database, scope="function")
):
    return db.execute(
        """INSERT INTO courses(owner_id,title,description,kind,public)
        VALUES(%s,%s,%s,%s,%s) RETURNING id""",
        (
            user["id"],
            data.title,
            data.description,
            data.kind,
            data.public,
        ),
    ).fetchone()


@router.get("/courses/{cid}")
def course(
    cid: int,
    share: str | None = None,
    user=Depends(current),
    db=Depends(database, scope="function"),
):
    c = access(db, cid, user, share)
    owner = bool(user and c["owner_id"] == user["id"])
    materials = db.execute(
        MATERIAL + " WHERE c.id=%s AND (m.visible OR %s) ORDER BY m.id", (cid, owner)
    ).fetchall()
    units = db.execute(
        "SELECT id,parent_id,title FROM units WHERE course_id=%s ORDER BY id", (cid,)
    ).fetchall()
    return {"course": c, "units": units, "materials": materials, "owner": owner}


@router.put("/courses/{cid}")
def edit(
    cid: int,
    data: CourseForm,
    user=Depends(teacher),
    db=Depends(database, scope="function"),
):
    own(db, cid, user)
    db.execute(
        "UPDATE courses SET title=%s,description=%s,kind=%s,public=%s WHERE id=%s",
        (data.title, data.description, data.kind, data.public, cid),
    )
    return {"ok": True}


def collect_files():
    with connect() as conn:
        cleanup(conn)


@router.delete("/courses/{cid}")
def delete(
    cid: int,
    tasks: BackgroundTasks,
    user=Depends(teacher),
    db=Depends(database, scope="function"),
):
    own(db, cid, user)
    db.execute("DELETE FROM courses WHERE id=%s", (cid,))
    db.commit()
    tasks.add_task(collect_files)
    return {"ok": True}


@router.post("/courses/{cid}/units", status_code=201)
def unit(
    cid: int,
    data: UnitForm,
    user=Depends(teacher),
    db=Depends(database, scope="function"),
):
    own(db, cid, user)
    if (
        data.parent_id is not None
        and not db.execute(
            "SELECT 1 FROM units WHERE id=%s AND course_id=%s AND parent_id IS NULL",
            (data.parent_id, cid),
        ).fetchone()
    ):
        raise HTTPException(422, "Выберите раздел этого курса")
    return db.execute(
        "INSERT INTO units(course_id,parent_id,title) VALUES(%s,%s,%s) RETURNING id",
        (cid, data.parent_id, data.title),
    ).fetchone()


@router.put("/courses/{cid}/units/{unit_id}")
def rename_unit(
    cid: int,
    unit_id: int,
    data: UnitForm,
    user=Depends(teacher),
    db=Depends(database, scope="function"),
):
    own(db, cid, user)
    if not db.execute(
        "UPDATE units SET title=%s WHERE id=%s AND course_id=%s",
        (data.title, unit_id, cid),
    ).rowcount:
        missing()
    return {"ok": True}


@router.delete("/courses/{cid}/units/{unit_id}")
def delete_unit(
    cid: int,
    unit_id: int,
    user=Depends(teacher),
    db=Depends(database, scope="function"),
):
    own(db, cid, user)
    if not db.execute(
        "DELETE FROM units WHERE id=%s AND course_id=%s", (unit_id, cid)
    ).rowcount:
        missing()
    return {"ok": True}


@router.post("/courses/{cid}/join")
def join(
    cid: int,
    share: str | None = None,
    user=Depends(required),
    db=Depends(database, scope="function"),
):
    if user["role"] != "student":
        raise HTTPException(403, "Присоединяться к курсу могут ученики")
    access(db, cid, user, share)
    db.execute(
        "INSERT INTO members VALUES(%s,%s) ON CONFLICT DO NOTHING", (cid, user["id"])
    )
    return {"id": cid}


@router.get("/courses/{cid}/members")
def students(cid: int, user=Depends(teacher), db=Depends(database, scope="function")):
    own(db, cid, user)
    return db.execute(
        """SELECT u.id,u.name,u.email FROM members e JOIN users u ON u.id=e.user_id
                         WHERE e.course_id=%s ORDER BY u.name,u.id""",
        (cid,),
    ).fetchall()


@router.post("/courses/{cid}/members")
def add_student(
    cid: int,
    data: MemberForm,
    user=Depends(teacher),
    db=Depends(database, scope="function"),
):
    own(db, cid, user)
    student = db.execute(
        """SELECT student_id AS id FROM library_keys WHERE student_id=%s AND owner_id=%s
        AND revoked_at IS NULL AND access_until>now()""",
        (data.student_id, user["id"]),
    ).fetchone()
    if not student:
        raise HTTPException(404, "Активный ключ ученика не найден")
    db.execute(
        "INSERT INTO members VALUES(%s,%s) ON CONFLICT DO NOTHING", (cid, student["id"])
    )
    return {"ok": True}


@router.delete("/courses/{cid}/members/{uid}")
def remove_student(
    cid: int, uid: int, user=Depends(teacher), db=Depends(database, scope="function")
):
    own(db, cid, user)
    db.execute("DELETE FROM members WHERE course_id=%s AND user_id=%s", (cid, uid))
    return {"ok": True}
