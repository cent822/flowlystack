import sqlite3
from .config import DB_PATH

PARSER_VERSION = 1   # 1: /context reports and compaction markers

SCHEMA = """
CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, offset INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, project TEXT, cwd TEXT, title TEXT, entrypoint TEXT, version TEXT,
  first_ts REAL, last_ts REAL, cost_usd REAL DEFAULT 0
);
-- one row per assistant API message (deduped by message id; streaming repeats overwrite)
CREATE TABLE IF NOT EXISTS messages (
  session_id TEXT NOT NULL, msg_id TEXT NOT NULL, ts REAL NOT NULL, model TEXT,
  sidechain INTEGER DEFAULT 0,
  input INTEGER DEFAULT 0, output INTEGER DEFAULT 0,
  cache_read INTEGER DEFAULT 0, cache_create INTEGER DEFAULT 0, thinking INTEGER DEFAULT 0,
  PRIMARY KEY (session_id, msg_id)
);
CREATE INDEX IF NOT EXISTS idx_messages_ts ON messages(ts);
CREATE TABLE IF NOT EXISTS prompts (uuid TEXT PRIMARY KEY, session_id TEXT, ts REAL);
CREATE TABLE IF NOT EXISTS tool_calls (id TEXT PRIMARY KEY, session_id TEXT, ts REAL, name TEXT);
-- Claude Code's own `/context` reports: totals per category only, never the names of files, skills, agents or tools
CREATE TABLE IF NOT EXISTS context_reports (
  uuid TEXT PRIMARY KEY, session_id TEXT, ts REAL, model TEXT, total INTEGER, window INTEGER, categories TEXT
);
CREATE INDEX IF NOT EXISTS idx_context_reports ON context_reports(session_id, ts);
CREATE TABLE IF NOT EXISTS compactions (uuid TEXT PRIMARY KEY, session_id TEXT, ts REAL, trigger TEXT, pre_tokens INTEGER);
CREATE INDEX IF NOT EXISTS idx_compactions ON compactions(session_id, ts);
"""


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode=WAL")
    con.executescript(SCHEMA)
    if con.execute("PRAGMA user_version").fetchone()[0] < PARSER_VERSION:
        # The reader learned new record types: forget how far each transcript was read so every one is read again once.
        # Only `files` is cleared (the other tables may hold history whose transcripts are gone), and every insert is replace or
        # ignore, so reading twice adds what was missed and changes no total.
        con.execute("DELETE FROM files")
        con.execute(f"PRAGMA user_version = {PARSER_VERSION}")
        con.commit()
    return con
