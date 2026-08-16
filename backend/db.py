import sqlite3
import numpy as np
import threading
from pathlib import Path

DB_PATH = Path(__file__).parent / "data" / "soundmap.db"

_lock = threading.Lock()


def get_conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("""
        CREATE TABLE IF NOT EXISTS songs (
            song_id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            album_art TEXT,
            full_duration INTEGER DEFAULT 0,
            vector BLOB NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.commit()
    return conn


_conn = None


def _get_conn():
    global _conn
    if _conn is None:
        _conn = get_conn()
    return _conn


def upsert_song(song_id: str, title: str, artist: str, album_art: str,
                full_duration: int, vector: np.ndarray) -> None:
    with _lock:
        conn = _get_conn()
        conn.execute(
            "INSERT OR IGNORE INTO songs (song_id, title, artist, album_art, full_duration, vector) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (song_id, title, artist, album_art, full_duration, vector.astype(np.float64).tobytes())
        )
        conn.commit()


def get_song(song_id: str) -> dict | None:
    conn = _get_conn()
    row = conn.execute(
        "SELECT song_id, title, artist, album_art, full_duration, vector FROM songs WHERE song_id = ?",
        (song_id,)
    ).fetchone()
    if row is None:
        return None
    return {
        "song_id": row[0],
        "title": row[1],
        "artist": row[2],
        "album_art": row[3],
        "full_duration": row[4],
        "vector": np.frombuffer(row[5], dtype=np.float64),
    }


def get_vector(song_id: str) -> np.ndarray | None:
    conn = _get_conn()
    row = conn.execute("SELECT vector FROM songs WHERE song_id = ?", (song_id,)).fetchone()
    if row is None:
        return None
    return np.frombuffer(row[0], dtype=np.float64)


def get_all_songs() -> list[dict]:
    conn = _get_conn()
    rows = conn.execute("SELECT song_id, vector FROM songs").fetchall()
    return [
        {"song_id": r[0], "vector": np.frombuffer(r[1], dtype=np.float64)}
        for r in rows
    ]


def song_count() -> int:
    conn = _get_conn()
    return conn.execute("SELECT COUNT(*) FROM songs").fetchone()[0]
