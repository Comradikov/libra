from pathlib import Path
import os
import psycopg
from psycopg.rows import dict_row

ROOT = Path(__file__).resolve().parents[1]
STORE = Path(os.getenv("STORAGE_DIR", "/data"))
MAX_BYTES = int(os.getenv("MAX_UPLOAD_MB", "40")) * 1024 * 1024
if not 1024 * 1024 <= MAX_BYTES <= 256 * 1024 * 1024:
    raise RuntimeError("MAX_UPLOAD_MB должен быть от 1 до 256")


def connect():
    return psycopg.connect(os.getenv("DATABASE_URL", ""), row_factory=dict_row)


def database():
    with connect() as conn:
        yield conn


def cleanup(conn):
    for row in conn.execute(
        "SELECT storage_key FROM discarded_files FOR UPDATE SKIP LOCKED"
    ).fetchall():
        (STORE / row["storage_key"]).unlink(missing_ok=True)
        conn.execute(
            "DELETE FROM discarded_files WHERE storage_key=%s", (row["storage_key"],)
        )


def initialize():
    from .starter import seed
    from .teacher_config import provision

    STORE.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(19746001)")
        conn.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)"
        )
        for file in sorted((ROOT / "migrations").glob("*.sql")):
            if not conn.execute(
                "SELECT 1 FROM schema_migrations WHERE name=%s", (file.name,)
            ).fetchone():
                conn.execute(file.read_text())
                conn.execute("INSERT INTO schema_migrations VALUES(%s)", (file.name,))
        if os.getenv("STARTER_LIBRARY", "false").lower() == "true":
            seed(conn)
        provision(conn)
        cleanup(conn)
        # An interrupted upload can leave bytes on disk before the row is committed.
        # The exclusive startup lock waits for uploads in other processes.
        keys = {
            row["storage_key"]
            for row in conn.execute("SELECT storage_key FROM materials")
        }
        for path in STORE.iterdir():
            if (
                len(path.name) == 32
                and all(ch in "0123456789abcdef" for ch in path.name)
                and path.name not in keys
            ):
                path.unlink(missing_ok=True)
        conn.execute("DELETE FROM sessions WHERE expires < now()")
