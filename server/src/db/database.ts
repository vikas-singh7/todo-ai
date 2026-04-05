import Database from "better-sqlite3";
import path from "path";

const DB_PATH = path.join(__dirname, "../../data/todos.db");

// Singleton connection — reused across all requests (like a Java connection pool of 1)
let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    const { mkdirSync } = require("fs");
    mkdirSync(path.dirname(DB_PATH), { recursive: true });
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL"); // Better concurrent read performance
    db.pragma("foreign_keys = ON");
    runMigrations(db);
  }
  return db;
}

function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS todos (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT    NOT NULL,
      description TEXT,
      completed   INTEGER NOT NULL DEFAULT 0,
      priority    TEXT    NOT NULL DEFAULT 'medium',
      category    TEXT    NOT NULL DEFAULT 'other',
      parent_id   INTEGER REFERENCES todos(id) ON DELETE CASCADE,
      due_date    TEXT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id  TEXT    NOT NULL,
      role        TEXT    NOT NULL,
      content     TEXT    NOT NULL,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_todos_parent    ON todos(parent_id);
    CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos(completed);
    CREATE INDEX IF NOT EXISTS idx_chat_session    ON chat_messages(session_id);
  `);

  console.log("Database ready at", DB_PATH);
}
