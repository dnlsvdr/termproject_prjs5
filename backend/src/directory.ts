import { Router } from "express";
import type { RequestHandler } from "express";
import type { Pool, RowDataPacket } from "mysql2/promise";

interface TagRow extends RowDataPacket {
  name: string;
  questionCount: number;
}

export function createDirectoryRouter(pool: Pool, trackUsage: RequestHandler) {
  const router = Router();

  router.get("/tags", trackUsage, async (_req, res) => {
    const [rows] = await pool.query<TagRow[]>(`
      SELECT t.name, COUNT(qt.question_id) AS questionCount
      FROM tags AS t
      LEFT JOIN question_tags AS qt ON qt.tag_id = t.id
      GROUP BY t.id, t.name
      ORDER BY t.name
    `);
    const tags = rows.map((row) => ({
      name: row.name,
      questionCount: Number(row.questionCount),
    }));
    res.json({ tags });
  });

  router.get("/users", trackUsage, async (_req, res) => {
    const [users] = await pool.query<RowDataPacket[]>(`
      SELECT CONCAT('Member ', LEFT(id, 8)) AS displayName,
             role,
             DATE_FORMAT(created_at, '%Y-%m-%d') AS joinedOn
      FROM users
      ORDER BY created_at DESC, id DESC
    `);
    res.json({ users });
  });

  return router;
}
