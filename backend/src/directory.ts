import { Router } from "express";
import type { RequestHandler } from "express";
import type { Pool, RowDataPacket } from "mysql2/promise";

interface TagRow extends RowDataPacket {
  name: string;
  questionCount: number;
}

interface MemberRow extends RowDataPacket {
  displayName: string;
  role: "user" | "admin";
  joinedOn: string;
  questionCount: number;
  answeredQuestionCount: number;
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
    const [rows] = await pool.query<MemberRow[]>(`
      SELECT CONCAT('Member ', LEFT(u.id, 8)) AS displayName,
             u.role,
             DATE_FORMAT(u.created_at, '%Y-%m-%d') AS joinedOn,
             (SELECT COUNT(*) FROM questions AS q WHERE q.user_id = u.id) AS questionCount,
             (SELECT COUNT(DISTINCT a.question_id) FROM answers AS a WHERE a.user_id = u.id) AS answeredQuestionCount
      FROM users AS u
      ORDER BY u.created_at DESC, u.id DESC
    `);
    const users = rows.map((row) => ({
      displayName: row.displayName,
      role: row.role,
      joinedOn: row.joinedOn,
      questionCount: Number(row.questionCount),
      answeredQuestionCount: Number(row.answeredQuestionCount),
    }));
    res.json({ users });
  });

  return router;
}
