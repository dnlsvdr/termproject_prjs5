const API_VERSION_PATH = "/api/v1";
const API_BASE = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "");

export interface User {
  id: string;
  email: string;
  role: "user" | "admin";
}

export interface RegisteredUser {
  email: string;
  role: User["role"];
  registeredOn: string;
  password: string;
}

export interface AiSuggestion {
  suggestedTitle: string;
  refinedBody: string;
  guidance: string;
}

export interface AiSuggestion {
  suggestedTitle: string;
  refinedBody: string;
  guidance: string;
}

export interface QuestionDetail {
  id: string;
  title: string;
  body: string;
  tags: string[];
  createdAt: string;
  authorEmail: string;
}

export interface Answer {
  id: string;
  body: string;
  createdAt?: string;
  authorEmail: string;
}

async function request<T>(
  path: string,
  body?: Record<string, unknown>,
  method: "GET" | "POST" | "PATCH" | "DELETE" =
    body === undefined ? "GET" : "POST",
): Promise<T> {
  const options: RequestInit = {
    method,
    credentials: "include",
  };

  if (body !== undefined) {
    options.headers = {
      "Content-Type": "application/json",
      "X-Requested-With": "Q2AClient",
    };
    options.body = JSON.stringify(body);
  }

  let response: Response;

  try {
    response = await fetch(`${API_BASE}${API_VERSION_PATH}${path}`, options);
  } catch {
    throw new Error("Could not reach the API. Check that the backend is running.");
  }

  const data = await response.json();

  if (!response.ok) {
    throw new ApiError(response.status, data.error ?? "Request failed.");
  }

  return data as T;
}
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function register(email: string, password: string) {
  return request<{ user: User }>("/auth/register", { email, password });
}

export function login(email: string, password: string) {
  return request<{ user: User }>("/auth/login", { email, password });
}

export function getCurrentUser() {
  return request<{ user: User }>("/auth/me");
}

export function logout() {
  return request<{ message: string }>("/auth/logout", {});
}

export function getAdminUsers() {
  return request<{ users: RegisteredUser[] }>("/admin/users");
}

export function getAdminUsage() {
  return request<{ totalRequests: number }>("/admin/usage");
}

export interface Draft {
  id: string;
  title: string;
  body: string;
  tags: string[];
}

export function getDrafts() {
  return request<{ questions: Draft[] }>("/questions");
}

export function createDraft(title: string, body: string, tags: string[] = []) {
  return request<{ question: Draft }>("/questions", { title, body, tags });
}

export function updateDraft(id: string, title: string, body: string) {
  return request<{ question: { id: string; title: string; body: string } }>(
    `/questions/${encodeURIComponent(id)}`,
    { title, body },
    "PATCH",
  );
}

export function deleteDraft(id: string) {
  return request<{ message: string }>(
    `/questions/${encodeURIComponent(id)}`,
    {},
    "DELETE",
  );
}

// AI assistant functions
export function getAiUsage() {
  return request<{ usageCount: number }>("/ai/usage");
}

export function requestAiAssist(prompt: string) {
  return request<{ suggestion: AiSuggestion; usageCount: number }>(
    "/ai/assist",
    { prompt },
  );
}

export function getQuestionById(id: string) {
  return request<{ question: QuestionDetail; answers: Answer[] }>(
    `/questions/${encodeURIComponent(id)}`,
  );
}

export function createAnswer(questionId: string, body: string) {
  return request<{ answer: Answer }>(
    `/questions/${encodeURIComponent(questionId)}/answers`,
    { body },
  );
}
