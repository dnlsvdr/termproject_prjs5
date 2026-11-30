import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Pool, RowDataPacket } from "mysql2/promise";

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

  const [[methodColumn]] = await pool.query<RowDataPacket[]>(`
    SELECT COLUMN_NAME FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'api_usage' AND COLUMN_NAME = 'method'
  `);
  if (!methodColumn) {
    // Before endpoint tracking, every row represented a POST to AI assist.
    await pool.query(`
      ALTER TABLE api_usage
        MODIFY COLUMN user_id CHAR(36) NULL,
        ADD COLUMN method VARCHAR(10) NOT NULL DEFAULT 'POST'
    `);
  }
  await pool.execute(
    "UPDATE api_usage SET endpoint = ? WHERE endpoint = ?",
    ["/api/v1/ai/assist", "/api/ai/assist"],
  );
}
