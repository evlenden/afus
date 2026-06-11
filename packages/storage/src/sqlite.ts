import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type AfusDatabase = ReturnType<typeof Database>;

export function openAfusDb(cwd = process.cwd()): AfusDatabase {
  const dir = path.join(cwd, ".afus");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(dir, 0o700);
  const dbPath = path.join(dir, "audit.sqlite");
  const db = new Database(dbPath);
  fs.chmodSync(dbPath, 0o600);
  db.exec(`CREATE TABLE IF NOT EXISTS cloud_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, task_summary TEXT NOT NULL, packet_hash TEXT NOT NULL, included TEXT NOT NULL, redactions TEXT NOT NULL, token_estimate INTEGER NOT NULL, approved INTEGER NOT NULL);`);
  const columns = new Set(db.prepare(`PRAGMA table_info(cloud_audit)`).all().map((column: any) => column.name));
  if (!columns.has("status")) db.exec(`ALTER TABLE cloud_audit ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'`);
  if (!columns.has("response_hash")) db.exec(`ALTER TABLE cloud_audit ADD COLUMN response_hash TEXT`);
  if (!columns.has("error")) db.exec(`ALTER TABLE cloud_audit ADD COLUMN error TEXT`);
  if (!columns.has("completed_at")) db.exec(`ALTER TABLE cloud_audit ADD COLUMN completed_at TEXT`);
  db.exec(`UPDATE cloud_audit SET status = 'cancelled' WHERE approved = 0 AND status = 'pending'`);
  return db;
}
