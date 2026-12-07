import { api, ROUTES } from "./api.js?v=sample-flow-2";

const SIGN_IN_FAILURE_MESSAGE = "Unable to sign in. Check your credentials and try again.";
let authButton;
let authStatus;
let loginForm;
let loginEmail;
let loginPassword;
let modalInstance;
let currentUser = null;
let onUserChange = () => {};
let operationSequence = 0;

// Calls POST /auth/login with a session cookie and returns the user; the modal submits that user to the access layer.
export async function login(email, password) {
  try {
    const response = await api.request(ROUTES.authLogin, {
      method: "POST",
      credentials: "include",
      body: JSON.stringify({ email, password })
    });
    const user = response?.data?.user;
    if (!user || typeof user !== "object") {
      throw new Error("The session response did not contain a user.");
    }
    return user;
  } catch {
    throw new Error(SIGN_IN_FAILURE_MESSAGE);
  }
}

// Calls POST /auth/logout and returns true; the navbar handler then clears the current access-layer user.
export async function logout() {
  await api.request(ROUTES.authLogout, {
    method: "POST",
    credentials: "include"
  });
  return true;
}

// Calls GET /auth/me and returns the current user or null; initialization uses it to set the workspace gate.
export async function checkSession() {
  try {
    const response = await api.request(ROUTES.authMe, { credentials: "include" });
    return response?.data?.user || null;
  } catch (error) {
    if (error.status === 401 || error.status === 403) return null;
    throw new Error("The scientist session could not be checked.");
  }
}

// Called only in session mode; creates the sign-in button/modal and checks the existing backend session.
export async function initializeAuth(accessChangeCallback) {
  onUserChange = accessChangeCallback;
  mountAuthInterface();
  window.addEventListener("jalpragya:access-change", handleAccessChange);

  const sequence = ++operationSequence;
  try {
    const user = await checkSession();
    if (sequence === operationSequence) onUserChange(user);
  } catch {
    setAuthStatus("Sign-in status could not be checked. Try again.");
    if (sequence === operationSequence) onUserChange(null);
  }
}

// Called by the access layer after session state changes; updates the dynamically-created navbar button.
function handleAccessChange(event) {
  renderAuthButton(event.detail?.user || null);
}

// Called once in session mode; creates the optional sign-in controls and Bootstrap modal.
function mountAuthInterface() {
  if (authButton) return;

  const actions = document.querySelector(".topbar-actions");
  if (!actions || !window.bootstrap?.Modal) {
    throw new Error("The sign-in interface could not be mounted.");
  }

  authButton = document.createElement("button");
  authButton.className = "auth-nav-button";
  authButton.type = "button";
  authButton.addEventListener("click", handleAuthButtonClick);
  const themeButton = document.querySelector("#theme-toggle");
  actions.insertBefore(authButton, themeButton);
  renderAuthButton(currentUser);

  authStatus = document.createElement("span");
  authStatus.className = "auth-nav-status";
  authStatus.setAttribute("role", "status");
  authStatus.hidden = true;
  actions.insertBefore(authStatus, themeButton);

  const modal = document.createElement("div");
  modal.className = "modal fade auth-modal";
  modal.id = "scientist-sign-in-modal";
  modal.tabIndex = -1;
  modal.setAttribute("aria-labelledby", "scientist-sign-in-title");
  modal.setAttribute("aria-hidden", "true");
  modal.innerHTML = `
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-header">
          <h2 class="modal-title fs-5" id="scientist-sign-in-title">Scientist sign in</h2>
          <button type="button" class="auth-modal-close" data-bs-dismiss="modal" aria-label="Close">
            <i class="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>
        <div class="modal-body">
          <form id="scientist-sign-in-form" novalidate>
            <label class="form-label" for="scientist-sign-in-email">Email</label>
            <input id="scientist-sign-in-email" class="form-control auth-input" name="email" type="email" autocomplete="username" required>
            <label class="form-label mt-3" for="scientist-sign-in-password">Password</label>
            <input id="scientist-sign-in-password" class="form-control auth-input" name="password" type="password" autocomplete="current-password" required>
            <p class="auth-modal-note">Accounts are created by an administrator.</p>
            <p id="scientist-sign-in-status" class="auth-modal-status" role="status" hidden></p>
            <button id="scientist-sign-in-submit" class="btn btn-primary w-100 mt-2" type="submit">Sign in</button>
          </form>
        </div>
      </div>
    </div>`;
  document.body.append(modal);

  loginForm = modal.querySelector("#scientist-sign-in-form");
  loginEmail = modal.querySelector("#scientist-sign-in-email");
  loginPassword = modal.querySelector("#scientist-sign-in-password");
  loginForm.addEventListener("submit", handleLoginSubmit);
  modalInstance = window.bootstrap.Modal.getOrCreateInstance(modal);
}

// Called on the navbar action; opens the modal or signs out, then reports failures without exposing account details.
async function handleAuthButtonClick() {
  if (!currentUser) {
    setAuthStatus("");
    modalInstance.show();
    return;
  }

  authButton.disabled = true;
  const sequence = ++operationSequence;
  try {
    await logout();
    if (sequence === operationSequence) {
      currentUser = null;
      onUserChange(null);
      setAuthStatus("");
    }
  } catch {
    setAuthStatus("Unable to sign out. Try again.");
  } finally {
    authButton.disabled = false;
  }
}

// Called when the modal form is submitted; validates credentials, calls login, and passes successful users to the access layer.
async function handleLoginSubmit(event) {
  event.preventDefault();
  setModalStatus("");
  if (!loginForm.reportValidity()) return;

  const submitButton = loginForm.querySelector("#scientist-sign-in-submit");
  submitButton.disabled = true;
  const sequence = ++operationSequence;
  try {
    const user = await login(loginEmail.value.trim(), loginPassword.value);
    if (sequence !== operationSequence) return;
    currentUser = user;
    onUserChange(user);
    loginForm.reset();
    modalInstance.hide();
    setAuthStatus("");
  } catch (error) {
    setModalStatus(error.message);
  } finally {
    submitButton.disabled = false;
  }
}

// Called by auth actions and session checks; shows or clears a concise navbar status message.
function setAuthStatus(message) {
  if (!authStatus) return;
  authStatus.textContent = message;
  authStatus.hidden = !message;
}

// Called by the login handler; shows or clears a message inside the sign-in modal.
function setModalStatus(message) {
  const status = document.querySelector("#scientist-sign-in-status");
  if (!status) return;
  status.textContent = message;
  status.hidden = !message;
}

// Called after an access-state event; keeps the optional navbar action synchronized with the current user.
function renderAuthButton(user) {
  if (!authButton) return;
  currentUser = user;
  authButton.textContent = user ? "Sign out" : "Scientist sign in";
  authButton.setAttribute("aria-label", user ? "Sign out of scientist workspace" : "Scientist sign in");
}
