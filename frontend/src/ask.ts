import "./style.css";
import { ApiError, createDraft, getCurrentUser, logout } from "./api";
import { setApiUsageVisible } from "./usage";

const logoutButton = document.querySelector<HTMLButtonElement>("#logout-button")!;
const userEmail = document.querySelector<HTMLElement>("#user-email")!;
const userRole = document.querySelector<HTMLElement>("#user-role")!;
const userInitial = document.querySelector<HTMLElement>("#user-initial")!;
const accountPill = document.querySelector<HTMLElement>(".account-pill")!;
const status = document.querySelector<HTMLElement>("#status")!;

const askPanel = document.querySelector<HTMLElement>("#ask-panel")!;
const askForm = document.querySelector<HTMLFormElement>("#ask-form")!;
const titleInput = document.querySelector<HTMLInputElement>("#question-title")!;
const bodyInput = document.querySelector<HTMLTextAreaElement>("#question-body")!;
const tagInput = document.querySelector<HTMLInputElement>("#tag-input")!;
const addTagButton = document.querySelector<HTMLButtonElement>("#add-tag-button")!;
const selectedTagsEl = document.querySelector<HTMLElement>("#selected-tags")!;
const submitButton = document.querySelector<HTMLButtonElement>("#question-submit")!;

const TAG_PATTERN = /^[a-z0-9][a-z0-9+#.-]*$/;
const MAX_TAGS = 5;
const tags: string[] = [];

function renderTags() {
  selectedTagsEl.replaceChildren();

  for (const tag of tags) {
    const pill = document.createElement("span");
    pill.className = "tag-badge";

    const label = document.createElement("span");
    label.textContent = tag;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "tag-remove";
    removeBtn.setAttribute("aria-label", `Remove tag ${tag}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      const idx = tags.indexOf(tag);
      if (idx !== -1) {
        tags.splice(idx, 1);
        renderTags();
      }
    });

    pill.append(label, removeBtn);
    selectedTagsEl.append(pill);
  }
}

function addTagsFromRaw(raw: string): boolean {
  const candidates = raw
    .split(/[,\s]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  for (const candidate of candidates) {
    if (tags.includes(candidate)) {
      continue;
    }

    if (tags.length >= MAX_TAGS) {
      status.textContent = `You can add up to ${MAX_TAGS} tags.`;
      return false;
    }

    if (candidate.length > 30 || !TAG_PATTERN.test(candidate)) {
      status.textContent = `Invalid tag "${candidate}". Use 1–30 lowercase letters, numbers, -, +, #, or .`;
      return false;
    }

    tags.push(candidate);
  }

  status.textContent = "";
  renderTags();
  return true;
}

tagInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === ",") {
    event.preventDefault();
    if (addTagsFromRaw(tagInput.value)) {
      tagInput.value = "";
    }
  }
});

addTagButton.addEventListener("click", () => {
  if (addTagsFromRaw(tagInput.value)) {
    tagInput.value = "";
    tagInput.focus();
  }
});

askForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  // Commit any text left in the tag input before submitting
  if (tagInput.value.trim()) {
    if (!addTagsFromRaw(tagInput.value)) {
      return;
    }
    tagInput.value = "";
  }

  const title = titleInput.value.trim();
  const body = bodyInput.value.trim();
  if (!title || !body) return;

  submitButton.disabled = true;
  status.textContent = "Posting question…";

  try {
    const { question } = await createDraft(title, body, tags);
    window.location.href = `./question.html?id=${encodeURIComponent(question.id)}`;
  } catch (error) {
    submitButton.disabled = false;
    if (error instanceof ApiError && error.status === 401) {
      window.location.href = "./auth.html?notice=expired";
    } else {
      status.textContent =
        error instanceof Error ? error.message : "Failed to post question.";
    }
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;

  try {
    await logout();
    window.location.href = "./";
  } catch (error) {
    logoutButton.disabled = false;
    status.textContent =
      error instanceof Error ? error.message : "Failed to log out.";
  }
});

async function init() {
  try {
    const { user } = await getCurrentUser();
    setApiUsageVisible(true);
    accountPill.hidden = false;
    logoutButton.hidden = false;
    userEmail.textContent = user.email;
    userInitial.textContent = user.email.charAt(0).toUpperCase();
    userRole.textContent = user.role === "admin" ? "Admin" : "User";

    askPanel.hidden = false;
    status.textContent = "";
    titleInput.focus();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      window.location.replace("./auth.html?notice=login-required");
    } else {
      status.textContent =
        error instanceof Error ? error.message : "Could not verify session.";
    }
  }
}

void init();
