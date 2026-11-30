import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Pool } from "mysql2/promise";

const SQL_DIR = resolve(process.cwd(), "sql");

const MIGRATION_FILES = [
  "initial.sql",
  "api-usage.sql",
  "answers.sql",
  "tags.sql",
  "question-engagement.sql",
];

export async function runMigrations(pool: Pool) {
  for (const file of MIGRATION_FILES) {
    const filePath = resolve(SQL_DIR, file);
    const rawSql = await readFile(filePath, "utf8");

    const statements = rawSql
      .replace(/--.*$/gm, "")
      .split(";")
      .map((stmt) => stmt.trim())
      .filter(Boolean);

    for (const statement of statements) {
      await pool.query(statement);
    }
  }
}
