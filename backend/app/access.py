from fastapi import HTTPException

COURSE = """SELECT c.id,c.title,c.owner_id,c.description,c.kind,c.public,c.created_at,c.upload_folder,u.name AS author,
 (SELECT count(*) FROM materials m WHERE m.course_id=c.id AND (m.visible OR c.owner_id=%(uid)s)) AS material_count,
 (SELECT count(*) FROM units t WHERE t.course_id=c.id AND t.parent_id IS NULL) AS section_count,
 EXISTS(SELECT 1 FROM members e WHERE e.course_id=c.id AND e.user_id=%(uid)s) AS enrolled
 FROM courses c JOIN users u ON u.id=c.owner_id"""
MATERIAL = """SELECT m.id,m.name,m.ext,m.size,m.visible,m.unit_id,m.course_id,m.created_at,
 c.title AS course_title,c.owner_id FROM materials m JOIN courses c ON c.id=m.course_id"""


def missing():
    raise HTTPException(404, "Запись не найдена или доступ закрыт")


def own(db, cid, user):
    row = db.execute(
        "SELECT * FROM courses WHERE id=%s AND owner_id=%s FOR UPDATE",
        (cid, user["id"]),
    ).fetchone()
    if not row:
        missing()
    return row


def access(db, cid, user, token=None, mid=None):
    uid = user["id"] if user else 0
    course = db.execute(
        COURSE + " WHERE c.id=%(cid)s", {"uid": uid, "cid": cid}
    ).fetchone()
    if not course:
        missing()
    if course["owner_id"] == uid or course["enrolled"] or course["public"]:
        return course
    if (
        token
        and db.execute(
            """SELECT 1 FROM share_links WHERE course_id=%s AND token=%s
        AND scope='open' AND (material_id IS NULL OR material_id=%s)""",
            (cid, token, mid),
        ).fetchone()
    ):
        return course
    missing()
