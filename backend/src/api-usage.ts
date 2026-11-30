import type { RequestHandler } from "express";
import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";

const FREE_CALL_LIMIT = 20;
export const usageHeaders = ["X-API-Usage-Count", "X-API-Free-Limit", "X-API-Allowance-Exhausted"];

const allowanceExclusions = new Set([
  "/api/v1/auth/register",
  "/api/v1/auth/login",
  "/api/v1/auth/logout",
]);

interface UsageTotal extends RowDataPacket {
  total: number;
}

export function createUsageTracker(pool: Pool): RequestHandler {
  return async (req, res, next) => {
    if (req.method === "HEAD") {
      next();
      return;
    }

    const route = req.route.path;
    const baseUrl = req.baseUrl.toLowerCase();
    const endpoint = route === "/" ? baseUrl : `${baseUrl}${route}`;
    const userId = allowanceExclusions.has(endpoint) ? null : res.locals.user?.id ?? null;

    // Record the call before serving it so its total includes the current request.
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO api_usage (user_id, method, endpoint, status_code)
       VALUES (?, ?, ?, 0)`,
      [userId, req.method, endpoint],
    );
    res.once("finish", () => {
      void pool.execute(
        "UPDATE api_usage SET status_code = ? WHERE id = ?",
        [res.statusCode, result.insertId],
      ).catch((error) => console.error("Could not record API response status:", error.code));
    });

    if (userId) {
      const [[row]] = await pool.execute<UsageTotal[]>(
        "SELECT COUNT(*) AS total FROM api_usage WHERE user_id = ?",
        [userId],
      );
      const usageCount = Number(row?.total ?? 0);
      const allowanceExhausted = usageCount >= FREE_CALL_LIMIT;
      res.locals.usageCount = usageCount;
      res.set({
        "X-API-Usage-Count": String(usageCount),
        "X-API-Free-Limit": String(FREE_CALL_LIMIT),
        "X-API-Allowance-Exhausted": String(allowanceExhausted),
      });
    }

    next();
  };
}
