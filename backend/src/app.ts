import express from "express";
import type { ErrorRequestHandler } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import type { Pool } from "mysql2/promise";
import type { Config } from "./config.js";
import { createAdminRouter } from "./admin.js";
import { createAuthRouter } from "./auth.js";
import { createQuestionsRouter } from "./questions.js";
import { createAiRouter } from "./ai.js";
import { createDirectoryRouter } from "./directory.js";
import { createUsageTracker, usageHeaders } from "./api-usage.js";
import { createOpenApiDocument } from "./openapi.js";

export async function createApp(pool: Pool, config: Config) {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", config.TRUST_PROXY_HOPS);

  app.use(helmet());

  app.use(
    cors({
      origin: config.CLIENT_ORIGIN,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-Requested-With"],
      exposedHeaders: usageHeaders,
    }),
  );

  app.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  // Protect mutation requests against cross-site submissions.
  app.use((req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      next();
      return;
    }

    if (
      req.get("Origin") !== config.CLIENT_ORIGIN ||
      req.get("X-Requested-With") !== "Q2AClient"
    ) {
      res.status(403).json({
        error: "Request origin or security header is invalid.",
      });
      return;
    }

    if (!req.is("application/json")) {
      res.status(415).json({
        error: "Use Content-Type: application/json.",
      });
      return;
    }

    next();
  });

  app.use(express.json({ limit: "16kb" }));
  app.use(cookieParser());

  app.get("/health", async (_req, res) => {
    await pool.query("SELECT 1");

    res.json({
      status: "ok",
      database: "connected",
    });
  });

  const trackUsage = createUsageTracker(pool);
  const auth = await createAuthRouter(pool, config, trackUsage);
  const openApiDocument = createOpenApiDocument(auth.cookieName);
  app.get("/doc/openapi.json", (_req, res) => { res.json(openApiDocument); });
  app.use("/doc", swaggerUi.serve, swaggerUi.setup(undefined, {
    swaggerOptions: { url: "./openapi.json", supportedSubmitMethods: [], validatorUrl: null },
  }));

  const api = express.Router();
  api.use(auth.readSession);
  api.use("/auth", auth.router);
  api.use("/admin", createAdminRouter(pool, auth.authenticate, trackUsage));
  api.use("/questions", createQuestionsRouter(pool, auth.authenticate, trackUsage));
  api.use("/ai", createAiRouter(config, auth.authenticate, trackUsage));
  api.use(createDirectoryRouter(pool, trackUsage));

  app.use("/api/v1", api);

  app.use((_req, res) => {
    res.status(404).json({ error: "Endpoint not found." });
  });

  const handleError: ErrorRequestHandler = (
    error,
    _req,
    res,
    _next,
  ) => {
    const status: unknown = error?.status;

    if (
      typeof status === "number" &&
      status >= 400 &&
      status < 500
    ) {
      res.status(status).json({
        error: "Invalid request or JSON body.",
      });
      return;
    }

    // Log a code/name without logging passwords or request bodies.
    console.error(
      "Request failed:",
      error?.code ?? error?.name ?? "Unknown error",
    );

    res.status(500).json({
      error: "An internal server error occurred.",
    });
  };

  app.use(handleError);

  return app;
}
