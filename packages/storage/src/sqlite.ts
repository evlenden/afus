import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type AfusDatabase = ReturnType<typeof Database>;

export function openAfusDb(cwd = process.cwd()): AfusDatabase {
  const dir = path.join(cwd, ".afus");
  fs.mkdirSync(dir, { recursive: true });
  const db = new Database(path.join(dir, "audit.sqlite"));
  db.exec(`CREATE TABLE IF NOT EXISTS cloud_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, task_summary TEXT NOT NULL, packet_hash TEXT NOT NULL, included TEXT NOT NULL, redactions TEXT NOT NULL, token_estimate INTEGER NOT NULL, approved INTEGER NOT NULL);`);
  return db;
}
