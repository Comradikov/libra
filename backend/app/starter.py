from shutil import copyfile
from .db import ROOT, STORE

CATALOG = [
    (
        "Геометрия в пространстве",
        "Сечения, объёмы и взаимное расположение фигур. Конспекты и задачи по стереометрии.",
        [
            ("Прямые и плоскости", "Взаимное расположение прямых", "lines"),
            ("Многогранники", "Объёмы призм и пирамид", "volume"),
            ("Сечения", "Построение сечения куба", "cube"),
        ],
    ),
    (
        "Основы механики",
        "Движение тел, законы Ньютона и энергия. От физических величин к решению задач.",
        [
            ("Кинематика", "Равноускоренное движение", "motion"),
            ("Динамика", "Второй закон Ньютона", "newton"),
            ("Энергия", "Работа и кинетическая энергия", "energy"),
        ],
    ),
    (
        "Алгоритмы и структуры данных",
        "Поиск, сортировка и способы организации данных с примерами и заданиями.",
        [
            ("Поиск", "Двоичный поиск", "search"),
            ("Структуры данных", "Стек и очередь", "stack"),
            ("Сортировка", "Сортировка вставками", "sort"),
        ],
    ),
]


def seed(db):
    if not db.execute(
        "INSERT INTO bootstrap VALUES('library-v1') ON CONFLICT DO NOTHING RETURNING name"
    ).fetchone():
        return
    owner = db.execute(
        "INSERT INTO users(email,name,role) VALUES('library@egelinavi.invalid','Редакция Egelinavi','teacher') RETURNING id"
    ).fetchone()["id"]
    for title, description, units in CATALOG:
        cid = db.execute(
            """INSERT INTO courses(owner_id,title,description,kind,public)
                          VALUES(%s,%s,%s,'course',true) RETURNING id""",
            (owner, title, description),
        ).fetchone()["id"]
        for section, name, key in units:
            uid = db.execute(
                "INSERT INTO units(course_id,title) VALUES(%s,%s) RETURNING id",
                (cid, section),
            ).fetchone()["id"]
            source = ROOT / "library" / (key + ".pdf")
            storage_key = "library-" + key
            copyfile(source, STORE / storage_key)
            db.execute(
                """INSERT INTO materials(course_id,unit_id,name,ext,storage_key,size)
                          VALUES(%s,%s,%s,'pdf',%s,%s)""",
                (cid, uid, name, storage_key, source.stat().st_size),
            )
