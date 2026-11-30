import "./style.css";
import {
  ApiError,
  createAnswer,
  deleteDraft,
  getCurrentUser,
  getQuestionById,
  getQuestionVote,
  logout,
  recordQuestionView,
  saveQuestionVote,
  updateDraft,
} from "./api";
import type { Answer, QuestionVote, User, VoteValue } from "./api";
import { createTagLink } from "./directory";
import { setApiUsageVisible } from "./usage";
import { questionMessages } from "./messages";

const logoutButton = document.querySelector<HTMLButtonElement>("#logout-button")!;
const userEmail = document.querySelector<HTMLElement>("#user-email")!;
const userRole = document.querySelector<HTMLElement>("#user-role")!;
const userInitial = document.querySelector<HTMLElement>("#user-initial")!;
const accountPill = document.querySelector<HTMLElement>(".account-pill")!;
const loginOpenButton = document.querySelector<HTMLAnchorElement>("#login-open-button")!;
const status = document.querySelector<HTMLElement>("#status")!;

const questionPanel = document.querySelector<HTMLElement>("#question-panel")!;
const questionTitle = document.querySelector<HTMLElement>("#question-title")!;
const questionMeta = document.querySelector<HTMLElement>("#question-meta")!;
const questionBody = document.querySelector<HTMLElement>("#question-body")!;
const questionActions = document.querySelector<HTMLElement>("#question-actions")!;
const editQuestionButton = document.querySelector<HTMLButtonElement>("#edit-question")!;
const deleteQuestionButton = document.querySelector<HTMLButtonElement>("#delete-question")!;
const editQuestionForm = document.querySelector<HTMLFormElement>("#edit-question-form")!;
const editTitleInput = document.querySelector<HTMLInputElement>("#edit-question-title")!;
const editBodyInput = document.querySelector<HTMLTextAreaElement>("#edit-question-body")!;
const saveQuestionButton = document.querySelector<HTMLButtonElement>("#save-question")!;
const cancelEditButton = document.querySelector<HTMLButtonElement>("#cancel-edit")!;
const questionScore = document.querySelector<HTMLElement>("#question-score")!;
const questionViews = document.querySelector<HTMLElement>("#question-views")!;
const voteActions = document.querySelector<HTMLElement>("#vote-actions")!;
const loginToVote = document.querySelector<HTMLAnchorElement>("#login-to-vote")!;
const upvoteButton = document.querySelector<HTMLButtonElement>("#upvote")!;
const downvoteButton = document.querySelector<HTMLButtonElement>("#downvote")!;
const voteStatus = document.querySelector<HTMLElement>("#vote-status")!;

const answersSection = document.querySelector<HTMLElement>("#answers-section")!;
const answersHeading = document.querySelector<HTMLElement>("#answers-heading")!;
const answersList = document.querySelector<HTMLElement>("#answers-list")!;

const replySection = document.querySelector<HTMLElement>("#reply-section")!;
const guestAnswerPrompt = document.querySelector<HTMLElement>("#guest-answer-prompt")!;
const answerForm = document.querySelector<HTMLFormElement>("#answer-form")!;
const answerBodyInput = document.querySelector<HTMLTextAreaElement>("#answer-body")!;
const answerSubmitButton = document.querySelector<HTMLButtonElement>("#answer-submit")!;

const questionId = new URLSearchParams(window.location.search).get("id")?.trim() ?? "";
let currentUser: User | null = null;
let currentVote: VoteValue = 0;

function setAuthState(user: User | null) {
  currentUser = user;
  setApiUsageVisible(!!user);
  voteActions.hidden = !user;
  loginToVote.hidden = !!user;
  voteStatus.textContent = "";

  if (user) {
    accountPill.hidden = false;
    logoutButton.hidden = false;
    loginOpenButton.hidden = true;

    userEmail.textContent = user.email;
    userInitial.textContent = user.email.charAt(0).toUpperCase();
    userRole.textContent = user.role === "admin" ? "Admin" : "User";

    guestAnswerPrompt.hidden = true;
    answerForm.hidden = false;
  } else {
    questionActions.hidden = true;
    editQuestionForm.hidden = true;
    accountPill.hidden = true;
    logoutButton.hidden = true;
    loginOpenButton.hidden = false;
    userEmail.textContent = "";

    guestAnswerPrompt.hidden = false;
    answerForm.hidden = true;
  }
}

function renderTags(tags: string[]) {
  questionPanel.querySelector(".tag-list")?.remove();

  if (tags.length === 0) return;

  const tagList = document.createElement("div");
  tagList.className = "tag-list";

  for (const tag of tags) {
    tagList.append(createTagLink(tag));
  }

  questionBody.after(tagList);
}

function renderVote(vote: QuestionVote) {
  currentVote = vote.value;
  questionScore.textContent = String(vote.score);
  upvoteButton.setAttribute("aria-pressed", String(currentVote === 1));
  downvoteButton.setAttribute("aria-pressed", String(currentVote === -1));
}

function disableVoteButtons(disabled: boolean) {
  upvoteButton.disabled = disabled;
  downvoteButton.disabled = disabled;
}

async function loadVote(user: User) {
  voteStatus.textContent = "Loading your vote…";
  try {
    const vote = await getQuestionVote(questionId);
    if (currentUser !== user) return;
    renderVote(vote);
    voteStatus.textContent = "";
    disableVoteButtons(false);
  } catch (error) {
    if (currentUser !== user) return;
    voteStatus.textContent = error instanceof Error ? error.message : "Could not load your vote.";
  }
}

async function voteForQuestion(direction: 1 | -1) {
  const user = currentUser;
  if (!user) return;

  const value = currentVote === direction ? 0 : direction;
  disableVoteButtons(true);
  voteStatus.textContent = "Saving vote…";

  try {
    const vote = await saveQuestionVote(questionId, value);
    if (currentUser !== user) return;
    renderVote(vote);
    voteStatus.textContent = vote.value === 0 ? "Vote removed." : "Vote saved.";
  } catch (error) {
    if (currentUser !== user) return;
    if (error instanceof ApiError && error.status === 401) {
      setAuthState(null);
    }
    voteStatus.textContent = error instanceof Error ? error.message : "Could not save your vote.";
  } finally {
    disableVoteButtons(false);
  }
}

async function countView() {
  try {
    const { viewCount } = await recordQuestionView(questionId);
    questionViews.textContent = String(viewCount);
  } catch {
    // Keep the last recorded view count if this visit could not be recorded.
  }
}

function renderAnswers(answers: Answer[]) {
  answersHeading.textContent =
    answers.length === 1 ? "1 Answer" : `${answers.length} Answers`;
  answersList.replaceChildren();

  if (answers.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No answers yet. Be the first to answer!";
    answersList.append(empty);
    return;
  }

  for (const answer of answers) {
    const item = document.createElement("article");
    item.className = "ai-result";

    const meta = document.createElement("p");
    meta.className = "muted";
    meta.style.marginBottom = "8px";
    meta.textContent = answer.createdAt
      ? `Answered by ${answer.authorEmail} on ${answer.createdAt}`
      : `Answered by ${answer.authorEmail}`;

    const body = document.createElement("p");
    body.className = "pre-wrap";
    body.textContent = answer.body;

    item.append(meta, body);
    answersList.append(item);
  }
}

async function loadThread() {
  if (!questionId) {
    status.textContent = "No question ID was provided.";
    return;
  }

  status.textContent = "Loading question…";

  const [threadResult, userResult] = await Promise.allSettled([
    getQuestionById(questionId),
    getCurrentUser(),
  ]);

  if (userResult.status === "fulfilled") {
    setAuthState(userResult.value.user);
  } else {
    setAuthState(null);
  }

  if (threadResult.status === "rejected") {
    const err = threadResult.reason;
    status.textContent =
      err instanceof Error ? err.message : "Could not load question.";
    return;
  }

  const { question, answers } = threadResult.value;

  document.title = `${question.title} — Q2A Question Assistant`;
  questionTitle.textContent = question.title;
  questionMeta.textContent = `Asked by ${question.authorEmail} on ${question.createdAt}`;
  questionBody.textContent = question.body;
  questionActions.hidden = currentUser?.email !== question.authorEmail;
  questionScore.textContent = String(question.score);
  questionViews.textContent = String(question.viewCount);

  renderTags(question.tags ?? []);
  renderAnswers(answers);

  questionPanel.hidden = false;
  answersSection.hidden = false;
  replySection.hidden = false;
  status.textContent = "";
  void countView();
  if (currentUser) void loadVote(currentUser);
}

upvoteButton.addEventListener("click", () => void voteForQuestion(1));
downvoteButton.addEventListener("click", () => void voteForQuestion(-1));

editQuestionButton.addEventListener("click", () => {
  editTitleInput.value = questionTitle.textContent ?? "";
  editBodyInput.value = questionBody.textContent ?? "";
  questionActions.hidden = true;
  editQuestionForm.hidden = false;
  status.textContent = "";
  editTitleInput.focus();
});

function closeQuestionEditor() {
  editQuestionForm.hidden = true;
  questionActions.hidden = currentUser === null;
  editQuestionButton.focus();
}

cancelEditButton.addEventListener("click", closeQuestionEditor);

editQuestionForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = editTitleInput.value.trim();
  const body = editBodyInput.value.trim();
  if (!title || !body) {
    status.textContent = "Enter a title and question before saving.";
    return;
  }

  saveQuestionButton.disabled = true;
  cancelEditButton.disabled = true;
  status.textContent = "Saving question…";

  try {
    const { question } = await updateDraft(questionId, title, body);
    questionTitle.textContent = question.title;
    questionBody.textContent = question.body;
    document.title = `${question.title} — Q2A Question Assistant`;
    closeQuestionEditor();
    status.textContent = questionMessages.updated;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      window.location.href = "./auth.html?notice=expired";
    } else {
      status.textContent = error instanceof Error ? error.message : "Failed to update question.";
    }
  } finally {
    saveQuestionButton.disabled = false;
    cancelEditButton.disabled = false;
  }
});

deleteQuestionButton.addEventListener("click", async () => {
  if (!window.confirm(questionMessages.confirmDelete)) return;

  editQuestionButton.disabled = true;
  deleteQuestionButton.disabled = true;
  status.textContent = "Deleting question…";

  try {
    await deleteDraft(questionId);
    window.location.href = "./";
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      window.location.href = "./auth.html?notice=expired";
    } else {
      status.textContent = error instanceof Error ? error.message : "Failed to delete question.";
    }
  } finally {
    editQuestionButton.disabled = false;
    deleteQuestionButton.disabled = false;
  }
});

answerForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser) {
    window.location.href = "./auth.html?notice=login-required";
    return;
  }

  const body = answerBodyInput.value.trim();
  if (!body) return;

  answerSubmitButton.disabled = true;
  status.textContent = "Posting answer…";

  try {
    await createAnswer(questionId, body);
    answerBodyInput.value = "";
    const { answers } = await getQuestionById(questionId);
    renderAnswers(answers);
    status.textContent = "Answer posted.";
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      window.location.href = "./auth.html?notice=expired";
    } else {
      status.textContent =
        error instanceof Error ? error.message : "Failed to post answer.";
    }
  } finally {
    answerSubmitButton.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;

  try {
    await logout();
    setAuthState(null);
    status.textContent = "You’re logged out.";
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      setAuthState(null);
      status.textContent = "Your session has ended.";
    } else {
      status.textContent =
        error instanceof Error ? error.message : "Failed to log out.";
    }
  } finally {
    logoutButton.disabled = false;
  }
});

void loadThread();
