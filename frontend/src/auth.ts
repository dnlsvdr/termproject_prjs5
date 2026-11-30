import "./style.css";
import { ApiError, getCurrentUser, login, register } from "./api";

const form = document.querySelector<HTMLFormElement>("#auth-form")!;
const title = document.querySelector<HTMLElement>("#form-title")!;
const formIntro = document.querySelector<HTMLElement>("#form-intro")!;
const emailInput = document.querySelector<HTMLInputElement>("#email")!;
const passwordInput = document.querySelector<HTMLInputElement>("#password")!;
const submitButton = document.querySelector<HTMLButtonElement>("#submit-button")!;
const switchLabel = document.querySelector<HTMLElement>("#switch-label")!;
const switchButton = document.querySelector<HTMLButtonElement>("#switch-mode")!;
const status = document.querySelector<HTMLElement>("#status")!;

let mode: "login" | "register" = "login";

const notices: Record<string, string> = {
  "login-required": "Please log in to continue.",
  expired: "Your session expired. Please log in again.",
};

function setMode(nextMode: "login" | "register", message = "") {
  mode = nextMode;
  const registering = mode === "register";

  title.textContent = registering ? "Create your account" : "Welcome back";
  formIntro.textContent = registering
    ? "Create an account to start asking questions."
    : "Log in to your account.";

  submitButton.textContent = registering ? "Create account" : "Log in";
  switchLabel.textContent = registering ? "Already have an account?" : "New here?";
  switchButton.textContent = registering ? "Log in" : "Create an account";

  passwordInput.value = "";
  passwordInput.minLength = registering ? 12 : 1;
  passwordInput.autocomplete = registering ? "new-password" : "current-password";
  passwordInput.placeholder = registering
    ? "Create a password (12+ characters)"
    : "Enter your password";

  status.textContent = message;
}

switchButton.addEventListener("click", () => {
  setMode(mode === "login" ? "register" : "login");
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  submitButton.disabled = true;
  switchButton.disabled = true;
  status.textContent = mode === "register" ? "Creating account…" : "Logging in…";

  try {
    if (mode === "register") {
      await register(email, password);
      setMode("login", "Account created. Enter your password to log in.");
      passwordInput.focus();
    } else {
      await login(email, password);
      window.location.href = "./";
    }
  } catch (error) {
    status.textContent =
      error instanceof Error ? error.message : "Something went wrong.";
  } finally {
    submitButton.disabled = false;
    switchButton.disabled = false;
  }
});

async function init() {
  const params = new URLSearchParams(window.location.search);

  if (params.get("mode") === "register") {
    setMode("register");
  }

  const noticeKey = params.get("notice");
  if (noticeKey && notices[noticeKey]) {
    status.textContent = notices[noticeKey];
  }

  // Redirect already-signed-in users straight to the main questions page.
  try {
    await getCurrentUser();
    window.location.replace("./");
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) {
      status.textContent =
        error instanceof Error ? error.message : "Could not check session.";
    }
  }
}

void init();