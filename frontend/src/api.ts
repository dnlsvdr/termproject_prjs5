import { updateApiUsage } from "./usage";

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
  totalRequests: number;
}

export interface EndpointUsage {
  method: string;
  endpoint: string;
  totalRequests: number;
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
  score: number;
  viewCount: number;
}

export type VoteValue = -1 | 0 | 1;

export interface QuestionVote {
  score: number;
  value: VoteValue;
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
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" =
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

  updateApiUsage(response.headers);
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
  return request<{ totalRequests: number; endpoints: EndpointUsage[] }>("/admin/usage");
}

export interface Draft {
  id: string;
  title: string;
  body: string;
  tags: string[];
}

interface QuestionSummary extends Draft {
  score: number;
  answerCount: number;
  viewCount: number;
}

export function getQuestions(sort: string, tag: string) {
  const query = new URLSearchParams({ sort });
  if (tag) query.set("tag", tag);
  return request<{ questions: QuestionSummary[] }>(`/questions?${query}`);
}

export function getTags() {
  return request<{ tags: { name: string; questionCount: number }[] }>("/tags");
}

export function getUsers() {
  return request<{ users: DirectoryMember[] }>("/users");
}

export interface DirectoryMember {
  displayName: string;
  role: User["role"];
  joinedOn: string;
  questionCount: number;
  answeredQuestionCount: number;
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

export function recordQuestionView(id: string) {
  return request<{ viewCount: number }>(`/questions/${encodeURIComponent(id)}/views`, {});
}

export function getQuestionVote(id: string) {
  return request<QuestionVote>(`/questions/${encodeURIComponent(id)}/vote`);
}

export function saveQuestionVote(id: string, value: VoteValue) {
  return request<QuestionVote>(`/questions/${encodeURIComponent(id)}/vote`, { value }, "PUT");
}
