import { Router } from "express";
import type { RequestHandler } from "express";
import type { Pool, RowDataPacket } from "mysql2/promise";
import { documentedEndpoints } from "./openapi.js";

interface RegisteredUser extends RowDataPacket {
  email: string;
  role: "user" | "admin";
  registeredOn: string;
  totalRequests: number;
}

interface EndpointTotal extends RowDataPacket {
  method: string;
  endpoint: string;
  totalRequests: number;
}

export function createAdminRouter(pool: Pool, authenticate: RequestHandler, trackUsage: RequestHandler) {
  const router = Router();

  const requireAdmin: RequestHandler = (_req, res, next) => {
    if (res.locals.user?.role !== "admin") {
      res.status(403).json({ error: "Administrator access is required." });
      return;
    }

    next();
  };

  router.get("/users", trackUsage, authenticate, requireAdmin, async (_req, res) => {
    const [users] = await pool.query<RegisteredUser[]>(`
      SELECT u.email, u.role, DATE_FORMAT(u.created_at, '%Y-%m-%d') AS registeredOn,
             COUNT(a.id) AS totalRequests
      FROM users AS u
      LEFT JOIN api_usage AS a ON a.user_id = u.id
      GROUP BY u.id, u.email, u.role, u.created_at
      ORDER BY u.created_at DESC, u.email ASC
    `);

    res.json({ users: users.map((user) => ({ ...user, totalRequests: Number(user.totalRequests) })) });
  });

  router.get("/usage", trackUsage, authenticate, requireAdmin, async (_req, res) => {
    const [rows] = await pool.query<EndpointTotal[]>(`
      SELECT method, endpoint, COUNT(*) AS totalRequests
      FROM api_usage
      GROUP BY method, endpoint
    `);
    const totals = new Map<string, number>();
    for (const row of rows) {
      totals.set(`${row.method} ${row.endpoint}`, Number(row.totalRequests));
    }
    const endpoints = documentedEndpoints.map(({ method, endpoint }) => ({
      method,
      endpoint,
      totalRequests: totals.get(`${method} ${endpoint}`) ?? 0,
    }));

    const totalRequests = endpoints.reduce((total, entry) => total + entry.totalRequests, 0);
    res.json({ totalRequests, endpoints });
  });

  return router;
}
