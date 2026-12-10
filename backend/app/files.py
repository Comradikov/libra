import zipfile
from pathlib import Path
from uuid import uuid4
from typing import Annotated
from urllib.parse import quote
from fastapi import APIRouter, Depends, HTTPException, Form, UploadFile, BackgroundTasks
from fastapi.responses import FileResponse
from pydantic import BaseModel
from .db import database, STORE, MAX_BYTES
from .auth import current, teacher
from .access import MATERIAL, access, missing, own
from .courses import Title, collect_files

router = APIRouter(prefix="/api")
TYPES = {
    "pdf": "application/pdf",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "gif": "image/gif",
    "txt": "text/plain",
    "csv": "text/csv",
    "md": "text/plain",
    "zip": "application/zip",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}
INLINE = {"pdf", "png", "jpg", "jpeg", "webp", "gif", "txt", "md"}
SIGNATURES = {
    "pdf": b"%PDF-",
    "png": b"\x89PNG\r\n\x1a\n",
    "jpg": b"\xff\xd8\xff",
    "jpeg": b"\xff\xd8\xff",
}
OFFICE = {
    "docx": "word/document.xml",
    "pptx": "ppt/presentation.xml",
    "xlsx": "xl/workbook.xml",
}


def validate(path, ext):
    with path.open("rb") as stream:
        header = stream.read(16)
    if ext in SIGNATURES:
        valid = header.startswith(SIGNATURES[ext])
    elif ext == "gif":
        valid = header.startswith((b"GIF87a", b"GIF89a"))
    elif ext == "webp":
        valid = header[:4] == b"RIFF" and header[8:12] == b"WEBP"
    elif ext == "zip" or ext in OFFICE:
        try:
            with zipfile.ZipFile(path) as archive:
                valid = ext == "zip" or (
                    OFFICE[ext] in archive.namelist()
                    and "[Content_Types].xml" in archive.namelist()
                )
        except (zipfile.BadZipFile, ValueError):
            valid = False
    else:
        try:
            with path.open(encoding="utf-8-sig") as stream:
                valid = all(
                    "\x00" not in part for part in iter(lambda: stream.read(65536), "")
                )
        except UnicodeError:
            valid = False
    if not valid:
        raise HTTPException(415, "Содержимое файла не соответствует формату")


def check_unit(db, cid, unit_id):
    if (
        unit_id is not None
        and not db.execute(
            "SELECT 1 FROM units WHERE id=%s AND course_id=%s", (unit_id, cid)
        ).fetchone()
    ):
        raise HTTPException(422, "Выберите раздел или тему этого курса")


@router.get("/formats")
def formats():
    return {
        "extensions": list(TYPES),
        "inline": sorted(INLINE),
        "max_mb": MAX_BYTES // (1024 * 1024),
    }


@router.post("/courses/{cid}/materials", status_code=201)
def upload(
    cid: int,
    file: UploadFile,
    unit_id: Annotated[int | None, Form()] = None,
    visible: Annotated[bool, Form()] = True,
    user=Depends(teacher),
    db=Depends(database, scope="function"),
):
    own(db, cid, user)
    check_unit(db, cid, unit_id)
    return store_upload(db, cid, unit_id, file, visible)


@router.post("/materials", status_code=201)
def quick_upload(
    file: UploadFile, user=Depends(teacher), db=Depends(database, scope="function")
):
    # One destination per teacher, including during concurrent first uploads.
    course = db.execute(
        """INSERT INTO courses(owner_id,title,kind,upload_folder,public)
        VALUES(%s,'Мои файлы','collection',true,true)
        ON CONFLICT (owner_id) WHERE upload_folder DO UPDATE SET upload_folder=true
        RETURNING id""",
        (user["id"],),
    ).fetchone()
    return store_upload(db, course["id"], None, file, True)


def store_upload(db, cid, unit_id, file, visible):
    name = Path((file.filename or "").replace("\\", "/")).name.strip()
    if len(name) > 180 or any(ord(ch) < 32 for ch in name):
        raise HTTPException(422, "Недопустимое имя файла")
    ext = Path(name).suffix[1:].lower()
    if ext not in TYPES:
        raise HTTPException(415, "Этот формат не поддерживается")
    db.execute("SELECT pg_advisory_xact_lock_shared(19746001)")
    key = uuid4().hex
    target = STORE / key
    size = 0
    try:
        with target.open("xb") as out:
            while chunk := file.file.read(256 * 1024):
                size += len(chunk)
                if size > MAX_BYTES:
                    raise HTTPException(413, "Файл превышает ограничение размера")
                out.write(chunk)
        if not size:
            raise HTTPException(422, "Файл пуст")
        validate(target, ext)
        result = db.execute(
            """INSERT INTO materials(course_id,unit_id,name,ext,storage_key,size,visible)
                             VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
            (cid, unit_id, Path(name).stem, ext, key, size, visible),
        ).fetchone()
        db.commit()
    except BaseException:
        target.unlink(missing_ok=True)
        raise
    return result


def lookup(db, mid, user, share):
    row = db.execute(MATERIAL + " WHERE m.id=%s", (mid,)).fetchone()
    if not row:
        missing()
    course = access(db, row["course_id"], user, share, mid)
    if not row["visible"] and not (user and user["id"] == course["owner_id"]):
        missing()
    return row


@router.get("/materials/{mid}")
def metadata(
    mid: int,
    share: str | None = None,
    user=Depends(current),
    db=Depends(database, scope="function"),
):
    return lookup(db, mid, user, share)


@router.get("/materials/{mid}/file")
def serve(
    mid: int,
    share: str | None = None,
    download: bool = False,
    user=Depends(current),
    db=Depends(database, scope="function"),
):
    row = lookup(db, mid, user, share)
    key = db.execute("SELECT storage_key FROM materials WHERE id=%s", (mid,)).fetchone()
    if not key or not (STORE / key["storage_key"]).is_file():
        missing()
    ext = row["ext"]
    action = "inline" if not download and ext in INLINE else "attachment"
    fullname = quote(row["name"] + "." + ext, safe="")
    return FileResponse(
        STORE / key["storage_key"],
        media_type=TYPES[ext],
        headers={
            "Content-Disposition": f"{action}; filename*=UTF-8''{fullname}",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
            "Content-Security-Policy": "default-src 'none'; object-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'",
        },
    )


class MaterialForm(BaseModel):
    name: Title
    visible: bool
    unit_id: int | None = None


def owned_file(db, mid, user):
    row = db.execute("SELECT course_id FROM materials WHERE id=%s", (mid,)).fetchone()
    if not row:
        missing()
    own(db, row["course_id"], user)
    return row["course_id"]


@router.put("/materials/{mid}")
def edit_material(
    mid: int,
    data: MaterialForm,
    user=Depends(teacher),
    db=Depends(database, scope="function"),
):
    cid = owned_file(db, mid, user)
    check_unit(db, cid, data.unit_id)
    if any(ord(ch) < 32 or ch in "/\\" for ch in data.name):
        raise HTTPException(422, "Недопустимое имя")
    db.execute(
        "UPDATE materials SET name=%s,visible=%s,unit_id=%s WHERE id=%s",
        (data.name, data.visible, data.unit_id, mid),
    )
    return {"ok": True}


@router.delete("/materials/{mid}")
def delete_material(
    mid: int,
    tasks: BackgroundTasks,
    user=Depends(teacher),
    db=Depends(database, scope="function"),
):
    owned_file(db, mid, user)
    db.execute("DELETE FROM materials WHERE id=%s", (mid,))
    db.commit()
    tasks.add_task(collect_files)
    return {"ok": True}
