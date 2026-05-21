"""数据库模块：SQLite 历史记录 CRUD（WAL模式 + 写锁，线程安全）"""

import sqlite3
import threading
from pathlib import Path

from config import EXE_DIR

DB_PATH = EXE_DIR / "history.db"
_write_lock = threading.Lock()


def _get_conn() -> sqlite3.Connection:
    """获取数据库连接（WAL模式，check_same_thread=False）"""
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    return conn


def init_db():
    """初始化数据库表"""
    conn = _get_conn()
    try:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                text TEXT NOT NULL,
                store_id TEXT NOT NULL,
                store_name TEXT NOT NULL,
                style_id TEXT NOT NULL,
                style_name TEXT NOT NULL,
                angle TEXT DEFAULT '',
                thumbnail TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        conn.execute("CREATE INDEX IF NOT EXISTS idx_history_created_at ON history(created_at DESC)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_history_store_id ON history(store_id)")
        conn.commit()
    finally:
        conn.close()


def get_history(page: int = 1, page_size: int = 20, store_id: str = "", keyword: str = ""):
    """获取历史记录列表（分页 + 筛选，只读不需要锁）"""
    conn = _get_conn()
    try:
        conn.row_factory = sqlite3.Row
        conditions = []
        params = []

        if store_id:
            conditions.append("store_id = ?")
            params.append(store_id)
        if keyword:
            conditions.append("text LIKE ?")
            params.append(f"%{keyword}%")

        where = ("WHERE " + " AND ".join(conditions)) if conditions else ""
        offset = (page - 1) * page_size

        count_row = conn.execute(f"SELECT COUNT(*) as total FROM history {where}", params).fetchone()
        total = count_row["total"] if count_row else 0

        rows = conn.execute(
            f"SELECT * FROM history {where} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            params + [page_size, offset],
        ).fetchall()

        items = [
            {
                "id": r["id"],
                "text": r["text"],
                "store_id": r["store_id"],
                "store_name": r["store_name"],
                "style_id": r["style_id"],
                "style_name": r["style_name"],
                "angle": r["angle"],
                "thumbnail": r["thumbnail"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]
    finally:
        conn.close()

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


def save_history(text: str, store_id: str, store_name: str, style_id: str,
                 style_name: str, angle: str = "", thumbnail: str = "") -> int:
    """保存一条历史记录，返回记录 ID"""
    with _write_lock:
        conn = _get_conn()
        try:
            cursor = conn.execute(
                """INSERT INTO history (text, store_id, store_name, style_id, style_name, angle, thumbnail)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (text, store_id, store_name, style_id, style_name, angle, thumbnail),
            )
            record_id = cursor.lastrowid
            conn.commit()
        finally:
            conn.close()
    return record_id


def delete_history(record_id: int):
    """删除单条记录"""
    with _write_lock:
        conn = _get_conn()
        try:
            conn.execute("DELETE FROM history WHERE id = ?", (record_id,))
            conn.commit()
        finally:
            conn.close()


def clear_all_history():
    """清空全部历史记录"""
    with _write_lock:
        conn = _get_conn()
        try:
            conn.execute("DELETE FROM history")
            conn.commit()
        finally:
            conn.close()
