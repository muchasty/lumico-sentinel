"""Event log in SQLite (/config/lumico_sentinel.db).

This module does not import Home Assistant — all methods are synchronous
and are called by the integration in the executor
(hass.async_add_executor_job).

Terms:
- "open" event     = active (cleared_at IS NULL) OR unacknowledged
  (acked_at IS NULL) -> shown on the active list,
- "archived" event = cleared and acknowledged,
- "hidden" event   = a no_ack event the user acknowledged while it is still
  active: open, but left off the active list and the summary. It is deleted
  when it clears, and a new raise shows it again.
There is at most one open event per `key`.
"""

from __future__ import annotations

import json
import sqlite3
import threading
from typing import Any

SCHEMA_VERSION = 2
WAL_AUTOCHECKPOINT = 1000  # SQLite default (pages)
# An event raised over and over (an automation every few minutes) that is never
# archived would grow its history forever: keep only the newest repeats.
MAX_REPEATS_KEPT = 200

_OPEN = "(cleared_at IS NULL OR acked_at IS NULL)"
# no_ack event acknowledged ("hidden") by the user while still active
_HIDDEN = "(no_ack = 1 AND acked_at IS NOT NULL)"
_VISIBLE = f"({_OPEN} AND NOT {_HIDDEN})"

_SCHEMA = f"""
CREATE TABLE IF NOT EXISTS meta (
    name  TEXT PRIMARY KEY,
    value TEXT
);
CREATE TABLE IF NOT EXISTS events (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    key         TEXT NOT NULL,
    type        TEXT NOT NULL,
    severity    TEXT NOT NULL,
    msg_key     TEXT,
    params      TEXT,          -- JSON
    title       TEXT,          -- JSON: string or {{"en": ..., "pl": ...}}
    message     TEXT,          -- JSON: string or {{"en": ..., "pl": ...}}
    icon        TEXT,
    image       TEXT,
    source      TEXT,
    tap_action  TEXT,          -- JSON
    raised_at   TEXT NOT NULL, -- first occurrence in this episode
    last_at     TEXT NOT NULL, -- latest occurrence
    cleared_at  TEXT,
    acked_at    TEXT,
    count       INTEGER NOT NULL DEFAULT 1,
    no_ack      INTEGER NOT NULL DEFAULT 0  -- shown while active, removed when cleared
);
CREATE UNIQUE INDEX IF NOT EXISTS events_open_key
    ON events(key) WHERE {_OPEN};
CREATE INDEX IF NOT EXISTS events_key ON events(key);
CREATE INDEX IF NOT EXISTS events_archive
    ON events(acked_at) WHERE cleared_at IS NOT NULL AND acked_at IS NOT NULL;
CREATE TABLE IF NOT EXISTS occurrences (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id  INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    ts        TEXT NOT NULL,
    kind      TEXT NOT NULL,   -- raise / repeat / reraise / clear / ack / unack
    data      TEXT             -- JSON
);
CREATE INDEX IF NOT EXISTS occurrences_event ON occurrences(event_id, ts);
"""

# Active list order: priority, type, unacknowledged first, newest first
_ORDER_ACTIVE = """
ORDER BY
  CASE severity WHEN 'alarm' THEN 3 WHEN 'warning' THEN 2 WHEN 'info' THEN 1 ELSE 0 END DESC,
  CASE type WHEN 'safety' THEN 6 WHEN 'detection' THEN 5 WHEN 'offline' THEN 4
            WHEN 'battery' THEN 3 WHEN 'maintenance' THEN 2 ELSE 1 END DESC,
  (acked_at IS NULL) DESC,
  last_at DESC
"""

_JSON_COLS = ("params", "title", "message", "tap_action")


class SentinelError(Exception):
    """Event operation error (code = translation key)."""

    def __init__(self, code: str, detail: str = "") -> None:
        super().__init__(f"{code}: {detail}" if detail else code)
        self.code = code


class EventStore:
    """Thin layer over SQLite; thread-safe (single connection + lock)."""

    def __init__(self, path: str) -> None:
        self._path = path
        self._lock = threading.RLock()
        self._conn: sqlite3.Connection | None = None

    # ------------------------------------------------------------ lifecycle
    def open(self) -> None:
        with self._lock:
            conn = sqlite3.connect(self._path, check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA synchronous=NORMAL")
            conn.execute("PRAGMA foreign_keys=ON")
            conn.executescript(_SCHEMA)
            cols = {r[1] for r in conn.execute("PRAGMA table_info(events)").fetchall()}
            if "no_ack" not in cols:  # schema 1 -> 2
                conn.execute("ALTER TABLE events ADD COLUMN no_ack INTEGER NOT NULL DEFAULT 0")
            conn.execute(
                "INSERT OR REPLACE INTO meta(name, value) VALUES('schema', ?)",
                (str(SCHEMA_VERSION),),
            )
            conn.commit()
            self._conn = conn

    def close(self) -> None:
        with self._lock:
            if self._conn is not None:
                self._conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")
                self._conn.close()
                self._conn = None

    def begin_backup(self) -> None:
        """Freezes the main database file for the duration of a backup.

        Moves the WAL into the main file, then turns automatic checkpoints
        off. Until end_backup() new writes only append to the -wal file, so
        the main file the backup copies does not change. A -wal file copied
        in the middle of a write is safe: on restore SQLite keeps only the
        frames up to the last complete commit (frames carry checksums).
        Writes (and notifications) are not paused.
        """
        with self._lock:
            self._db.execute("PRAGMA wal_autocheckpoint=0")
            self._db.execute("PRAGMA wal_checkpoint(TRUNCATE)")

    def end_backup(self) -> None:
        """Turns automatic checkpoints back on after a backup."""
        with self._lock:
            if self._conn is not None:
                self._conn.execute(f"PRAGMA wal_autocheckpoint={WAL_AUTOCHECKPOINT}")

    @property
    def _db(self) -> sqlite3.Connection:
        if self._conn is None:
            raise SentinelError("db_closed")
        return self._conn

    # ------------------------------------------------------------ helpers
    @staticmethod
    def _row(row: sqlite3.Row | None) -> dict[str, Any] | None:
        if row is None:
            return None
        d = dict(row)
        for col in _JSON_COLS:
            if d.get(col) is not None:
                d[col] = json.loads(d[col])
        d["no_ack"] = bool(d.get("no_ack"))
        d["active"] = d["cleared_at"] is None
        d["acked"] = d["acked_at"] is not None
        d["archived"] = (not d["active"]) and d["acked"]
        return d

    def _get(self, event_id: int) -> dict[str, Any] | None:
        cur = self._db.execute("SELECT * FROM events WHERE id = ?", (event_id,))
        return self._row(cur.fetchone())

    def _open_by_key(self, key: str) -> sqlite3.Row | None:
        cur = self._db.execute(
            f"SELECT * FROM events WHERE key = ? AND {_OPEN}", (key,)
        )
        return cur.fetchone()

    def _log(self, event_id: int, ts: str, kind: str, data: Any = None) -> None:
        self._db.execute(
            "INSERT INTO occurrences(event_id, ts, kind, data) VALUES(?,?,?,?)",
            (event_id, ts, kind, json.dumps(data) if data is not None else None),
        )

    # ------------------------------------------------------------ operations
    def raise_event(self, ev: dict[str, Any], now: str) -> dict[str, Any]:
        """Raises an event, deduplicated by `key`.

        - no open event                       -> new event (raise),
        - open and active                     -> count+1 (repeat),
        - open, cleared, unacknowledged       -> active again, count+1 (reraise).
        Description (severity, icon, text) follows the latest raise.
        """
        with self._lock:
            key = ev["key"]
            row = self._open_by_key(key)
            fields = {
                "type": ev.get("type", "custom"),
                "severity": ev.get("severity", "warning"),
                "msg_key": ev.get("msg_key"),
                "params": json.dumps(ev.get("params") or {}),
                "title": json.dumps(ev.get("title")) if ev.get("title") is not None else None,
                "message": json.dumps(ev.get("message")) if ev.get("message") is not None else None,
                "icon": ev.get("icon"),
                "image": ev.get("image"),
                "source": ev.get("source"),
                "tap_action": json.dumps(ev.get("tap_action")) if ev.get("tap_action") else None,
                "no_ack": 1 if ev.get("no_ack") else 0,
            }
            if row is None:
                cols = ["key", *fields.keys(), "raised_at", "last_at", "count"]
                vals = [key, *fields.values(), now, now, 1]
                cur = self._db.execute(
                    f"INSERT INTO events({','.join(cols)}) "
                    f"VALUES({','.join('?' * len(cols))})",
                    vals,
                )
                event_id = cur.lastrowid
                self._log(event_id, now, "raise", ev.get("params"))
            else:
                event_id = row["id"]
                kind = "repeat" if row["cleared_at"] is None else "reraise"
                sets = ", ".join(f"{c} = ?" for c in fields)
                # A hidden no_ack event comes back on the list when it is raised again.
                unhide = ", acked_at = NULL" if row["no_ack"] and row["acked_at"] is not None else ""
                self._db.execute(
                    f"UPDATE events SET {sets}, last_at = ?, cleared_at = NULL{unhide}, "
                    "count = count + 1 WHERE id = ?",
                    [*fields.values(), now, event_id],
                )
                self._log(event_id, now, kind, ev.get("params"))
                if kind == "repeat" and (row["count"] + 1) % 50 == 0:
                    self._trim_repeats(event_id)
            self._db.commit()
            return self._get(event_id)

    def _trim_repeats(self, event_id: int) -> None:
        """Keeps the newest MAX_REPEATS_KEPT "repeat" entries (raise/clear/ack entries stay)."""
        self._db.execute(
            "DELETE FROM occurrences WHERE event_id = ? AND kind = 'repeat' AND id NOT IN ("
            "SELECT id FROM occurrences WHERE event_id = ? AND kind = 'repeat' ORDER BY id DESC LIMIT ?)",
            (event_id, event_id, MAX_REPEATS_KEPT),
        )

    def clear_event(self, key: str, now: str) -> dict[str, Any] | None:
        """The event cleared. Returns None if it was not active."""
        with self._lock:
            row = self._open_by_key(key)
            if row is None or row["cleared_at"] is not None:
                return None
            if row["no_ack"]:
                # Informational event: gone without a trace once it clears.
                ev = self._row(row)
                self._db.execute("DELETE FROM events WHERE id = ?", (row["id"],))
                self._db.commit()
                ev["cleared_at"] = now
                ev["active"] = False
                ev["deleted"] = True
                return ev
            self._db.execute(
                "UPDATE events SET cleared_at = ? WHERE id = ?", (now, row["id"])
            )
            self._log(row["id"], now, "clear")
            self._db.commit()
            return self._get(row["id"])

    def ack_event(self, event_id: int, now: str, user: str | None = None) -> dict[str, Any]:
        with self._lock:
            ev = self._get(event_id)
            if ev is None:
                raise SentinelError("not_found", str(event_id))
            if ev["acked"]:
                return ev
            self._db.execute(
                "UPDATE events SET acked_at = ? WHERE id = ?", (now, event_id)
            )
            self._log(event_id, now, "ack", {"user": user} if user else None)
            self._db.commit()
            return self._get(event_id)

    def ack_by_key(self, key: str, now: str, user: str | None = None) -> dict[str, Any] | None:
        with self._lock:
            row = self._open_by_key(key)
            if row is None:
                return None
            return self.ack_event(row["id"], now, user)

    def unack_event(self, event_id: int, now: str, user: str | None = None) -> dict[str, Any]:
        """Restores an event to the active list (unacknowledged)."""
        with self._lock:
            ev = self._get(event_id)
            if ev is None:
                raise SentinelError("not_found", str(event_id))
            if not ev["acked"]:
                return ev
            if ev["archived"]:
                other = self._open_by_key(ev["key"])
                if other is not None:
                    raise SentinelError("already_open", ev["key"])
            self._db.execute(
                "UPDATE events SET acked_at = NULL WHERE id = ?", (event_id,)
            )
            self._log(event_id, now, "unack", {"user": user} if user else None)
            self._db.commit()
            return self._get(event_id)

    # ------------------------------------------------------------ reads
    def get(self, event_id: int) -> dict[str, Any] | None:
        with self._lock:
            return self._get(event_id)

    def last_raised(self, key: str) -> str | None:
        with self._lock:
            row = self._db.execute("SELECT MAX(last_at) FROM events WHERE key = ?", (key,)).fetchone()
            return row[0] if row else None

    def active_keys(self) -> set[str]:
        """Keys of events that are still active (not cleared)."""
        with self._lock:
            cur = self._db.execute("SELECT key FROM events WHERE cleared_at IS NULL")
            return {r[0] for r in cur.fetchall()}

    def list_open(self) -> list[dict[str, Any]]:
        with self._lock:
            cur = self._db.execute(f"SELECT * FROM events WHERE {_VISIBLE} {_ORDER_ACTIVE}")
            return [self._row(r) for r in cur.fetchall()]

    def list_archive(self, offset: int = 0, limit: int = 50) -> tuple[list[dict[str, Any]], int]:
        with self._lock:
            total = self._db.execute(
                f"SELECT COUNT(*) FROM events WHERE NOT {_OPEN}"
            ).fetchone()[0]
            cur = self._db.execute(
                f"SELECT * FROM events WHERE NOT {_OPEN} "
                "ORDER BY COALESCE(acked_at, cleared_at) DESC, id DESC LIMIT ? OFFSET ?",
                (limit, offset),
            )
            return [self._row(r) for r in cur.fetchall()], total

    def history(self, event_id: int) -> list[dict[str, Any]]:
        with self._lock:
            cur = self._db.execute(
                "SELECT ts, kind, data FROM occurrences WHERE event_id = ? ORDER BY ts, id",
                (event_id,),
            )
            return [
                {"ts": r["ts"], "kind": r["kind"],
                 "data": json.loads(r["data"]) if r["data"] else None}
                for r in cur.fetchall()
            ]

    def summary(self) -> dict[str, Any]:
        """Summary for sensor.lumico_sentinel_active."""
        with self._lock:
            rows = self._db.execute(
                f"SELECT severity, acked_at, cleared_at, no_ack FROM events WHERE {_VISIBLE}"
            ).fetchall()
        open_count = len(rows)
        unacked = [r for r in rows if r["acked_at"] is None and not r["no_ack"]]
        active = [r for r in rows if r["cleared_at"] is None]
        rank = {"reminder": 0, "info": 1, "warning": 2, "alarm": 3}
        pool = unacked or rows
        top = max((r["severity"] for r in pool), key=lambda s: rank.get(s, -1), default=None)
        return {
            "open": open_count,
            "unacked": len(unacked),
            "active": len(active),
            "alarms_unacked": sum(1 for r in unacked if r["severity"] == "alarm"),
            "top_severity": top,
        }

    def purge(self, before: str) -> int:
        """Deletes archived events older than `before` (ISO)."""
        with self._lock:
            cur = self._db.execute(
                f"DELETE FROM events WHERE NOT {_OPEN} AND acked_at < ? AND cleared_at < ?",
                (before, before),
            )
            self._db.commit()
            return cur.rowcount
