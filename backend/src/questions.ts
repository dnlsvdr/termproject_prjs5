import { randomUUID } from "node:crypto";
import { Router } from "express";
import type { RequestHandler } from "express";
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { z } from "zod";

interface QuestionListRow extends RowDataPacket {
  id: string;
  title: string;
  body: string;
  tagList: string;
  score: number;
  answerCount: number;
  viewCount: number;
}

interface QuestionDetailRow extends RowDataPacket {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  authorEmail: string;
  tagList: string;
  score: number;
  viewCount: number;
}

interface AnswerRow extends RowDataPacket {
  id: string;
  body: string;
  createdAt: string;
  authorEmail: string;
}

interface TagIdRow extends RowDataPacket {
  id: string;
}

const idSchema = z.string().trim().min(1);

const tagSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(30)
  .regex(
    /^[a-z0-9][a-z0-9+#.-]*$/,
    "Tags may only contain letters, numbers, +, #, ., and -.",
  );

const tagsArraySchema = z
  .array(tagSchema)
  .max(5, "You can add up to 5 tags.")
  .transform((tags) => Array.from(new Set(tags)))
  .default([]);

const draftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(2000),
  tags: tagsArraySchema,
}).strict();

const updateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  body: z.string().trim().min(1).max(2000).optional(),
}).strict().refine(
  (draft) => draft.title !== undefined || draft.body !== undefined,
);

const answerSchema = z.object({
  body: z.string().trim().min(1).max(4000),
}).strict();

const listQuerySchema = z.object({
  tag: tagSchema.optional(),
  sort: z.enum(["newest", "votes", "answers", "views"]).default("newest"),
});

const questionSorts = {
  newest: "q.created_at DESC",
  votes: "score DESC, q.created_at DESC",
  answers: "answerCount DESC, q.created_at DESC",
  views: "viewCount DESC, q.created_at DESC",
};

const voteSchema = z.object({
  value: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
}).strict();

interface VoteRow extends RowDataPacket {
  value: number;
  score: number;
}

async function getVote(pool: Pool, questionId: string, userId: string) {
  const [[row]] = await pool.execute<VoteRow[]>(
    `SELECT COALESCE(SUM(v.value), 0) AS score,
            COALESCE(MAX(CASE WHEN v.user_id = ? THEN v.value END), 0) AS value
     FROM questions AS q
     LEFT JOIN question_votes AS v ON v.question_id = q.id
     WHERE q.id = ?
     GROUP BY q.id`,
    [userId, questionId],
  );
  return row && { score: Number(row.score), value: Number(row.value) };
}

function parseTagList(tagList: string): string[] {
  return tagList ? tagList.split(",") : [];
}

async function attachTags(
  connection: PoolConnection,
  questionId: string,
  tags: string[],
) {
  for (const tagName of tags) {
    await connection.execute(
      `INSERT IGNORE INTO tags (id, name)
       VALUES (?, ?)`,
      [randomUUID(), tagName],
    );

    const [tagRows] = await connection.execute<TagIdRow[]>(
      "SELECT id FROM tags WHERE name = ? LIMIT 1",
      [tagName],
    );

    const tagId = tagRows[0]?.id;
    if (tagId) {
      await connection.execute(
        `INSERT IGNORE INTO question_tags (question_id, tag_id)
         VALUES (?, ?)`,
        [questionId, tagId],
      );
    }
  }
}

export function createQuestionsRouter(pool: Pool, authenticate: RequestHandler, trackUsage: RequestHandler) {
  const router = Router();

  // GET /api/v1/questions (Public)
  router.get("/", trackUsage, async (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Choose a valid tag or question sort." });
      return;
    }

    const { tag, sort } = parsed.data;
    const tagFilter = tag ? `WHERE EXISTS (
      SELECT 1
      FROM question_tags AS selected
      JOIN tags AS selected_tag ON selected_tag.id = selected.tag_id
      WHERE selected.question_id = q.id AND selected_tag.name = ?
    )` : "";

    const [rows] = await pool.execute<QuestionListRow[]>(
      `SELECT q.id,
              q.title,
              q.body,
              COALESCE((
                SELECT GROUP_CONCAT(t.name ORDER BY t.name SEPARATOR ',')
                FROM question_tags AS qt
                JOIN tags AS t ON t.id = qt.tag_id
                WHERE qt.question_id = q.id
              ), '') AS tagList,
              COALESCE((SELECT SUM(v.value) FROM question_votes AS v WHERE v.question_id = q.id), 0) AS score,
              (SELECT COUNT(*) FROM answers AS a WHERE a.question_id = q.id) AS answerCount,
              COALESCE(qv.view_count, 0) AS viewCount
       FROM questions AS q
       LEFT JOIN question_views AS qv ON qv.question_id = q.id
       ${tagFilter}
       ORDER BY ${questionSorts[sort]}, q.id DESC`,
      tag ? [tag] : [],
    );

    const questions = rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      tags: parseTagList(row.tagList),
      score: Number(row.score),
      answerCount: Number(row.answerCount),
      viewCount: Number(row.viewCount),
    }));

    res.json({ questions });
  });

  // GET /api/v1/questions/:id (Public - single question + tags + answers)
  router.get("/:id", trackUsage, async (req, res) => {
    const idParsed = idSchema.safeParse(req.params.id);

    if (!idParsed.success) {
      res.status(400).json({ error: "Invalid question ID." });
      return;
    }

    const questionId = idParsed.data;

    const [questions] = await pool.execute<QuestionDetailRow[]>(
      `SELECT q.id,
              q.title,
              q.body,
              DATE_FORMAT(q.created_at, '%Y-%m-%d %H:%i UTC') AS createdAt,
              u.email AS authorEmail,
              COALESCE(GROUP_CONCAT(t.name ORDER BY t.name SEPARATOR ','), '') AS tagList,
              COALESCE((SELECT SUM(v.value) FROM question_votes AS v WHERE v.question_id = q.id), 0) AS score,
              COALESCE(qv.view_count, 0) AS viewCount
       FROM questions AS q
       JOIN users AS u ON u.id = q.user_id
       LEFT JOIN question_tags AS qt ON qt.question_id = q.id
       LEFT JOIN tags AS t ON t.id = qt.tag_id
       LEFT JOIN question_views AS qv ON qv.question_id = q.id
       WHERE q.id = ?
       GROUP BY q.id, q.title, q.body, q.created_at, u.email, qv.view_count
       LIMIT 1`,
      [questionId],
    );

    const row = questions[0];

    if (!row) {
      res.status(404).json({ error: "Question not found." });
      return;
    }

    const [answers] = await pool.execute<AnswerRow[]>(
      `SELECT a.id,
              a.body,
              DATE_FORMAT(a.created_at, '%Y-%m-%d %H:%i UTC') AS createdAt,
              u.email AS authorEmail
       FROM answers AS a
       JOIN users AS u ON u.id = a.user_id
       WHERE a.question_id = ?
       ORDER BY a.created_at ASC, a.id ASC`,
      [questionId],
    );

    res.json({
      question: {
        id: row.id,
        title: row.title,
        body: row.body,
        createdAt: row.createdAt,
        authorEmail: row.authorEmail,
        tags: parseTagList(row.tagList),
        score: Number(row.score),
        viewCount: Number(row.viewCount),
      },
      answers,
    });
  });

  router.post("/:id/views", trackUsage, async (req, res) => {
    const idParsed = idSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      res.status(400).json({ error: "Invalid question ID." });
      return;
    }
    const questionId = idParsed.data;
    await pool.execute(
      `INSERT INTO question_views (question_id, view_count)
       SELECT id, 1 FROM questions WHERE id = ?
       ON DUPLICATE KEY UPDATE view_count = view_count + 1`,
      [questionId],
    );

    const [[row]] = await pool.execute<RowDataPacket[]>(
      "SELECT view_count AS viewCount FROM question_views WHERE question_id = ?",
      [questionId],
    );
    if (!row) {
      res.status(404).json({ error: "Question not found." });
      return;
    }
    res.json({ viewCount: Number(row.viewCount) });
  });

  router.get("/:id/vote", trackUsage, authenticate, async (req, res) => {
    const idParsed = idSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      res.status(400).json({ error: "Invalid question ID." });
      return;
    }
    const vote = await getVote(pool, idParsed.data, res.locals.user.id);
    if (!vote) {
      res.status(404).json({ error: "Question not found." });
      return;
    }
    res.json(vote);
  });

  router.put("/:id/vote", trackUsage, authenticate, async (req, res) => {
    const idParsed = idSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      res.status(400).json({ error: "Invalid question ID." });
      return;
    }

    const parsed = voteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Vote must be -1, 0, or 1." });
      return;
    }

    const questionId = idParsed.data;
    const userId: string = res.locals.user.id;
    const { value } = parsed.data;
    if (value === 0) {
      await pool.execute(
        "DELETE FROM question_votes WHERE question_id = ? AND user_id = ?",
        [questionId, userId],
      );
    } else {
      await pool.execute(
        `INSERT INTO question_votes (question_id, user_id, value)
         SELECT id, ?, ? FROM questions WHERE id = ?
         ON DUPLICATE KEY UPDATE value = ?`,
        [userId, value, questionId, value],
      );
    }

    const vote = await getVote(pool, questionId, userId);
    if (!vote) {
      res.status(404).json({ error: "Question not found." });
      return;
    }
    res.json(vote);
  });

  // POST /api/v1/questions (Requires login)
  router.post("/", trackUsage, authenticate, async (req, res) => {
    const parsed = draftSchema.safeParse(req.body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      res.status(400).json({
        error: firstIssue ?? "Enter a valid title, question body, and up to 5 tags.",
      });
      return;
    }

    const userId: string = res.locals.user.id;
    const id = randomUUID();
    const { title, body, tags } = parsed.data;

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await connection.execute(
        `INSERT INTO questions (id, user_id, title, body)
         VALUES (?, ?, ?, ?)`,
        [id, userId, title, body],
      );

      if (tags.length > 0) {
        await attachTags(connection, id, tags);
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    res.status(201).json({ question: { id, title, body, tags } });
  });

  // POST /api/v1/questions/:id/answers (Requires login)
  router.post("/:id/answers", trackUsage, authenticate, async (req, res) => {
    const idParsed = idSchema.safeParse(req.params.id);

    if (!idParsed.success) {
      res.status(400).json({ error: "Invalid question ID." });
      return;
    }

    const parsed = answerSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: "Enter an answer of 1–4000 characters.",
      });
      return;
    }

    const questionId = idParsed.data;

    const [existing] = await pool.execute<RowDataPacket[]>(
      "SELECT id FROM questions WHERE id = ? LIMIT 1",
      [questionId],
    );

    if (!existing[0]) {
      res.status(404).json({ error: "Question not found." });
      return;
    }

    const userId: string = res.locals.user.id;
    const id = randomUUID();
    const { body } = parsed.data;

    await pool.execute(
      `INSERT INTO answers (id, question_id, user_id, body)
       VALUES (?, ?, ?, ?)`,
      [id, questionId, userId, body],
    );

    res.status(201).json({
      answer: {
        id,
        body,
        authorEmail: res.locals.user.email,
      },
    });
  });

  // PATCH /api/v1/questions/:id (Requires login)
  router.patch("/:id", trackUsage, authenticate, async (req, res) => {
    const idParsed = idSchema.safeParse(req.params.id);

    if (!idParsed.success) {
      res.status(400).json({ error: "Invalid question ID." });
      return;
    }

    const parsed = updateSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: "Provide a valid title or question to update.",
      });
      return;
    }

    const userId: string = res.locals.user.id;
    const id = idParsed.data;
    const { title, body } = parsed.data;

    await pool.execute(
      `UPDATE questions
       SET title = COALESCE(?, title),
           body = COALESCE(?, body)
       WHERE id = ? AND user_id = ?`,
      [title ?? null, body ?? null, id, userId],
    );

    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, title, body
       FROM questions
       WHERE id = ? AND user_id = ?`,
      [id, userId],
    );

    if (!rows[0]) {
      res.status(404).json({ error: "Question not found." });
      return;
    }

    res.json({ question: rows[0] });
  });

  // DELETE /api/v1/questions/:id (Requires login)
  router.delete("/:id", trackUsage, authenticate, async (req, res) => {
    const idParsed = idSchema.safeParse(req.params.id);

    if (!idParsed.success) {
      res.status(400).json({ error: "Invalid question ID." });
      return;
    }

    const userId: string = res.locals.user.id;

    const [result] = await pool.execute<ResultSetHeader>(
      "DELETE FROM questions WHERE id = ? AND user_id = ?",
      [idParsed.data, userId],
    );

    if (result.affectedRows === 0) {
      res.status(404).json({ error: "Question not found." });
      return;
    }

    res.json({ message: "Question deleted." });
  });

  return router;
}
