const questionId = "f1a935ad-da2b-4706-a2cc-47f98507d922";
const email = "member@example.com";
const user = { id: "93a9b86c-de89-420f-b1f8-34d151b51f4b", email, role: "user" };
const draft = {
  id: questionId,
  title: "How do I send cookies with fetch?",
  body: "My frontend and API run on separate origins.",
  tags: ["javascript", "cors"],
};
const question = { ...draft, score: 4, viewCount: 16 };
const answer = { id: "48f298b0-de1e-4d2f-aaaa-2044a43aa8b4", body: "Set credentials to include.", authorEmail: email };

const questionIdParameter = {
  name: "id", in: "path", required: true, schema: { type: "string" }, example: questionId,
};

const requestHeader = {
  name: "X-Requested-With", in: "header", required: true,
  schema: { type: "string", enum: ["Q2AClient"] },
};

function json(example: unknown) {
  return { "application/json": { example } };
}

function body(properties: Record<string, object>, required: string[] = [], example: object = {}) {
  const schema = { type: "object", properties, required: required.length ? required : undefined };
  return {
    required: true,
    content: { "application/json": { schema, example } },
  };
}

const errors: Record<number, [string, string]> = {
  400: ["Invalid request", "Provide valid input."],
  401: ["Login required or the session expired", "Please log in."],
  403: ["Administrator access or an allowed request origin is required", "Access is denied."],
  404: ["Question is missing or unavailable to this account", "Question not found."],
  409: ["Email is already registered", "An account with that email already exists."],
  415: ["The request must use JSON", "Use Content-Type: application/json."],
  429: ["Rate limit reached", "Too many requests. Try again later."],
  500: ["Server error", "An internal server error occurred."],
  502: ["The AI provider failed or returned an invalid result", "Could not reach the AI service. Please try again."],
};

interface OperationOptions {
  session?: boolean;
  status?: number;
  requestBody?: ReturnType<typeof body>;
  parameters?: object[];
  errorCodes?: number[];
}

function operation(summary: string, example: unknown, options: OperationOptions = {}) {
  const { session, status = 200, requestBody, parameters = [], errorCodes = [] } = options;
  const responses = { [status]: { description: status === 201 ? "Created" : "Success", content: json(example) } };
  const codes = new Set([...errorCodes, 500]);
  if (session) codes.add(401);
  if (requestBody) {
    codes.add(400);
    codes.add(403);
    codes.add(415);
  }

  for (const code of [...codes].sort()) {
    const error = errors[code];
    if (error) responses[code] = { description: error[0], content: json({ error: error[1] }) };
  }

  return {
    summary,
    security: session ? [{ sessionCookie: [] }] : [],
    parameters: requestBody ? [...parameters, requestHeader] : parameters,
    requestBody,
    responses,
  };
}

const emailField = { type: "string", format: "email", maxLength: 254 };
const draftFields = {
  title: { type: "string", minLength: 1, maxLength: 200 },
  body: { type: "string", minLength: 1, maxLength: 2000 },
};
const tagField = { type: "string", maxLength: 30, pattern: "^[a-z0-9][a-z0-9+#.-]*$" };
const emptyBody = body({});
const questionAccess = { session: true, parameters: [questionIdParameter], errorCodes: [400, 404] };

const paths = {
  "/auth/register": {
    post: operation("Register a user", { message: "Account created. You can now log in.", user }, {
      status: 201, errorCodes: [409, 429],
      requestBody: body({ email: emailField, password: { type: "string", minLength: 12, maxLength: 128 } },
        ["email", "password"], { email, password: "example-password" }),
    }),
  },
  "/auth/login": {
    post: operation("Log in and receive an HttpOnly session cookie", { message: "Logged in.", user }, {
      errorCodes: [401, 429],
      requestBody: body({ email: emailField, password: { type: "string", minLength: 1, maxLength: 128 } },
        ["email", "password"], { email, password: "example-password" }),
    }),
  },
  "/auth/me": { get: operation("Get the signed-in account", { user }, { session: true }) },
  "/auth/logout": {
    post: operation("End the current session", { message: "Logged out." }, { session: true, requestBody: emptyBody }),
  },
  "/questions": {
    get: operation("List and sort questions, optionally filtered by tag", { questions: [{ ...question, answerCount: 1 }] }, {
      errorCodes: [400],
      parameters: [
        { name: "tag", in: "query", schema: tagField, example: "javascript" },
        { name: "sort", in: "query", schema: { type: "string", enum: ["newest", "votes", "answers", "views"], default: "newest" } },
      ],
    }),
    post: operation("Post a question", { question: draft }, {
      session: true, status: 201,
      requestBody: body({ ...draftFields, tags: { type: "array", maxItems: 5, items: tagField } },
        ["title", "body"], { title: draft.title, body: draft.body, tags: draft.tags }),
    }),
  },
  "/questions/{id}": {
    get: operation("Read a question and its answers", {
      question: { ...question, authorEmail: email, createdAt: "2026-11-29 12:00 UTC" },
      answers: [{ ...answer, createdAt: "2026-11-29 12:15 UTC" }],
    }, { parameters: [questionIdParameter], errorCodes: [400, 404] }),
    patch: operation("Update your question (supply at least one field)", {
      question: { id: questionId, title: draft.title, body: draft.body },
    }, {
      ...questionAccess,
      requestBody: body(draftFields, [], { title: draft.title }),
    }),
    delete: operation("Delete your question and its answers", { message: "Question deleted." }, {
      ...questionAccess, requestBody: emptyBody,
    }),
  },
  "/questions/{id}/answers": {
    post: operation("Post an answer", { answer }, {
      ...questionAccess, status: 201,
      requestBody: body({ body: { type: "string", minLength: 1, maxLength: 4000 } }, ["body"], { body: answer.body }),
    }),
  },
  "/questions/{id}/views": {
    post: operation("Record a question view", { viewCount: 17 }, {
      parameters: [questionIdParameter], errorCodes: [404], requestBody: emptyBody,
    }),
  },
  "/questions/{id}/vote": {
    get: operation("Read your vote and the question score", { value: 1, score: 4 }, questionAccess),
    put: operation("Set your vote to 1 or -1, or remove it with 0", { value: -1, score: 2 }, {
      ...questionAccess, requestBody: body({ value: { type: "integer", enum: [-1, 0, 1] } }, ["value"], { value: -1 }),
    }),
  },
  "/tags": { get: operation("List tags and their question counts", { tags: [{ name: "javascript", questionCount: 8 }] }) },
  "/users": {
    get: operation("List public members and how many questions they asked and answered", {
      users: [{
        displayName: "Member 93a9b86c",
        role: "user",
        joinedOn: "2026-11-29",
        questionCount: 3,
        answeredQuestionCount: 8,
      }],
    }),
  },
  "/ai/usage": { get: operation("Read your API consumption, including this call", { usageCount: 20 }, { session: true }) },
  "/ai/assist": {
    post: operation("Generate a question draft and guidance with AI", {
      suggestion: { suggestedTitle: draft.title, refinedBody: draft.body, guidance: answer.body }, usageCount: 21,
    }, {
      session: true, errorCodes: [429, 502],
      requestBody: body({ prompt: { type: "string", minLength: 5, maxLength: 2000 } }, ["prompt"], { prompt: draft.body }),
    }),
  },
  "/admin/users": {
    get: operation("List each user's total requests (administrator)", {
      users: [{ email, role: "user", registeredOn: "2026-11-29", totalRequests: 0 }],
    }, { session: true, errorCodes: [403] }),
  },
  "/admin/usage": {
    get: operation("Read request totals by method and endpoint (administrator)", {
      totalRequests: 6, endpoints: [{ method: "GET", endpoint: "/api/v1/questions", totalRequests: 6 }],
    }, { session: true, errorCodes: [403] }),
  },
};

export const documentedEndpoints = Object.entries(paths).flatMap(([path, operations]) =>
  Object.keys(operations).map((method) => ({
    method: method.toUpperCase(),
    endpoint: `/api/v1${path.replace("{id}", ":id")}`,
  })),
);

export function createOpenApiDocument(cookieName: string) {
  return {
    openapi: "3.0.3",
    info: {
      title: "Q2A API",
      version: "1.0.0",
      description: "JSON writes require the configured frontend Origin and X-Requested-With: Q2AClient. " +
        "Responses to counted requests include X-API-Usage-Count, X-API-Free-Limit, and X-API-Allowance-Exhausted. " +
        "Registration, login, logout, documentation, and preflight do not consume the free allowance.",
    },
    servers: [{ url: "/api/v1" }],
    paths,
    components: {
      securitySchemes: {
        sessionCookie: { type: "apiKey", in: "cookie", name: cookieName, description: "HttpOnly JWT cookie issued by login." },
      },
    },
  };
}
