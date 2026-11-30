import "./style.css";
import {
  ApiError,
  createDraft,
  getAiUsage,
  getCurrentUser,
  getQuestions,
  logout,
  requestAiAssist,
} from "./api";
import type { AiSuggestion, User } from "./api";
import { loadAdminDashboard, resetAdminDashboard } from "./admin";
import { createTagLink, loadTags, loadUsers } from "./directory";

const logoutButton = document.querySelector<HTMLButtonElement>("#logout-button")!;
const userEmail = document.querySelector<HTMLElement>("#user-email")!;
const userRole = document.querySelector<HTMLElement>("#user-role")!;
const userInitial = document.querySelector<HTMLElement>("#user-initial")!;
const status = document.querySelector<HTMLElement>("#status")!;
const accountPill = document.querySelector<HTMLElement>(".account-pill")!;
const loginOpenButton = document.querySelector<HTMLAnchorElement>("#login-open-button")!;

const questionsList = document.querySelector<HTMLElement>("#questions-list")!;
const tagsList = document.querySelector<HTMLElement>("#tags-list")!;
const usersList = document.querySelector<HTMLElement>("#users-list")!;
const questionSort = document.querySelector<HTMLSelectElement>("#question-sort")!;
const clearTag = document.querySelector<HTMLAnchorElement>("#clear-tag")!;
const workspaceTitle = document.querySelector<HTMLElement>("#workspace-title")!;
const askQuestionButton = document.querySelector<HTMLAnchorElement>("#ask-question-button")!;
const pageQuery = new URLSearchParams(window.location.search);
const selectedTag = pageQuery.get("tag") ?? "";

const usageBadge = document.querySelector<HTMLElement>("#usage-badge")!;
const aiForm = document.querySelector<HTMLFormElement>("#ai-form")!;
const aiPromptInput = document.querySelector<HTMLTextAreaElement>("#ai-prompt")!;
const aiSubmitButton = document.querySelector<HTMLButtonElement>("#ai-submit")!;
const aiResult = document.querySelector<HTMLElement>("#ai-result")!;
const aiSuggestedTitle = document.querySelector<HTMLElement>("#ai-suggested-title")!;
const aiRefinedBody = document.querySelector<HTMLElement>("#ai-refined-body")!;
const aiGuidance = document.querySelector<HTMLElement>("#ai-guidance")!;
const saveDraftButton = document.querySelector<HTMLButtonElement>("#save-draft-button")!;

const adminNavButton = document.querySelector<HTMLButtonElement>("#admin-nav-button")!;
const navTabs = document.querySelectorAll<HTMLButtonElement>(".nav-tab");
const tabPanels = {
  assistant: document.querySelector<HTMLElement>("#tab-assistant")!,
  drafts: document.querySelector<HTMLElement>("#tab-drafts")!,
  admin: document.querySelector<HTMLElement>("#tab-admin")!,
  tags: document.querySelector<HTMLElement>("#tab-tags")!,
  users: document.querySelector<HTMLElement>("#tab-users")!,
};
type TabName = keyof typeof tabPanels;

const tabTitles: Record<TabName, string> = {
  drafts: selectedTag ? `Questions tagged ${selectedTag}` : "Questions",
  assistant: "Questions",
  admin: "Questions",
  tags: "Tags",
  users: "Users",
};

let latestSuggestion: AiSuggestion | null = null;
let currentUser: User | null = null;
let questionLoad = 0;

clearTag.hidden = !selectedTag;

function redirectToLogin(notice: "login-required" | "expired" = "login-required") {
  window.location.href = `./auth.html?notice=${notice}`;
}

async function loadPublicQuestions() {
  const load = ++questionLoad;
  questionsList.textContent = "Loading questions…";

  try {
    const { questions } = await getQuestions(questionSort.value, selectedTag);
    if (load !== questionLoad) return;
    questionsList.replaceChildren();

    if (questions.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = selectedTag ? "No questions have this tag." : "No questions yet. Be the first to ask one!";
      questionsList.append(empty);
      return;
    }

    for (const question of questions) {
      const card = document.createElement("article");
      card.className = "panel workspace-panel";

      const heading = document.createElement("h3");
      const link = document.createElement("a");
      link.href = `./question.html?id=${encodeURIComponent(question.id)}`;
      link.className = "question-link";
      link.textContent = question.title;
      heading.append(link);

      const body = document.createElement("p");
      body.className = "pre-wrap";
      body.textContent = question.body;

      card.append(heading, body);

      const tags = question.tags ?? [];
      if (tags.length > 0) {
        const tagList = document.createElement("div");
        tagList.className = "tag-list";
        for (const tag of tags) {
          tagList.append(createTagLink(tag));
        }
        card.append(tagList);
      }

      const metrics = document.createElement("p");
      metrics.className = "muted question-metrics";
      metrics.textContent = `Score: ${question.score} · Answers: ${question.answerCount} · Views: ${question.viewCount}`;
      card.append(metrics);
      questionsList.append(card);
    }
  } catch (error) {
    if (load !== questionLoad) return;
    questionsList.textContent = error instanceof Error ? error.message : "Could not load questions.";
  }
}

function setActiveTab(tabName: TabName) {
  if (tabName === "admin" && currentUser?.role !== "admin") {
    return;
  }

  if (tabName === "assistant" && !currentUser) {
    redirectToLogin("login-required");
    return;
  }

  for (const button of navTabs) {
    const isSelected = button.dataset.tab === tabName;
    if (isSelected) {
      button.setAttribute("aria-current", "page");
    } else {
      button.removeAttribute("aria-current");
    }
  }

  for (const [name, panel] of Object.entries(tabPanels)) {
    panel.hidden = name !== tabName;
  }
  workspaceTitle.textContent = tabTitles[tabName];

  if (tabName === "drafts") {
    void loadPublicQuestions();
  } else if (tabName === "admin") {
    void loadAdminDashboard();
  } else if (tabName === "tags") {
    void loadTags(tagsList);
  } else if (tabName === "users") {
    void loadUsers(usersList);
  }
}

function openingTab(user: User | null): TabName {
  if (selectedTag) return "drafts";
  const tab = pageQuery.get("tab");
  if (tab === "tags" || tab === "users") return tab;
  if (tab === "questions") return "drafts";
  return user?.role === "admin" ? "admin" : "drafts";
}

function showGuestView(message = "") {
  currentUser = null;
  latestSuggestion = null;
  aiResult.hidden = true;
  aiPromptInput.value = "";
  resetAdminDashboard();

  accountPill.hidden = true;
  logoutButton.hidden = true;
  loginOpenButton.hidden = false;
  adminNavButton.hidden = true;

  askQuestionButton.href = "./auth.html?notice=login-required";
  askQuestionButton.textContent = "Log in to ask a question";
  userEmail.textContent = "";

  setActiveTab(openingTab(null));
  status.textContent = message;
}

function showWorkspace(user: User) {
  currentUser = user;
  latestSuggestion = null;
  aiResult.hidden = true;
  aiPromptInput.value = "";

  accountPill.hidden = false;
  logoutButton.hidden = false;
  loginOpenButton.hidden = true;

  askQuestionButton.href = "./ask.html";
  askQuestionButton.textContent = "Ask a Question";

  userEmail.textContent = user.email;
  userInitial.textContent = user.email.charAt(0).toUpperCase();
  userRole.textContent = user.role === "admin" ? "Admin" : "User";
  adminNavButton.hidden = user.role !== "admin";

  setActiveTab(openingTab(user));
  status.textContent = "";

  void getAiUsage()
    .then(({ usageCount }) => {
      usageBadge.textContent = `API calls: ${usageCount}`;
    })
    .catch(() => {
      usageBadge.textContent = "API calls: —";
    });
}

function showError(error: unknown) {
  status.textContent =
    error instanceof Error ? error.message : "Something went wrong.";
}

for (const button of navTabs) {
  button.addEventListener("click", () => {
    const tab = button.dataset.tab;
    if (tab === "assistant" || tab === "drafts" || tab === "admin" || tab === "tags" || tab === "users") {
      setActiveTab(tab);
    }
  });
}

questionSort.addEventListener("change", () => void loadPublicQuestions());

aiForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser) {
    redirectToLogin("login-required");
    return;
  }

  const prompt = aiPromptInput.value.trim();
  if (!prompt) return;

  aiSubmitButton.disabled = true;
  status.textContent = "Generating AI response…";

  try {
    const { suggestion, usageCount } = await requestAiAssist(prompt);
    latestSuggestion = suggestion;

    aiSuggestedTitle.textContent = suggestion.suggestedTitle;
    aiRefinedBody.textContent = suggestion.refinedBody;
    aiGuidance.textContent = suggestion.guidance;
    usageBadge.textContent = `API calls: ${usageCount}`;

    aiResult.hidden = false;
    saveDraftButton.disabled = false;
    saveDraftButton.textContent = "Post Refined Question";
    status.textContent = "";
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirectToLogin("expired");
    } else {
      showError(error);
    }
  } finally {
    aiSubmitButton.disabled = false;
  }
});

saveDraftButton.addEventListener("click", async () => {
  if (!latestSuggestion) return;

  if (!currentUser) {
    redirectToLogin("login-required");
    return;
  }

  saveDraftButton.disabled = true;

  try {
    await createDraft(
      latestSuggestion.suggestedTitle,
      latestSuggestion.refinedBody,
    );
    saveDraftButton.textContent = "Posted";
    status.textContent = "Refined question posted.";
    void loadPublicQuestions();
  } catch (error) {
    saveDraftButton.disabled = false;
    if (error instanceof ApiError && error.status === 401) {
      redirectToLogin("expired");
    } else {
      showError(error);
    }
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;

  try {
    await logout();
    showGuestView("You’re logged out.");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      showGuestView("Your session has ended.");
    } else {
      showError(error);
    }
  } finally {
    logoutButton.disabled = false;
  }
});

async function restoreSession() {
  try {
    const { user } = await getCurrentUser();
    showWorkspace(user);
  } catch (error) {
    showGuestView();

    if (!(error instanceof ApiError && error.status === 401)) {
      showError(error);
    }
  }
}

void restoreSession();
