import { ACCESS_MODE } from "./config.js?v=access-layer-3";

// Frontend gating is a user-experience control only; the deploying team must restrict workspace endpoints on the backend.
const allowedModes = ["open", "session", "dev"];
if (!allowedModes.includes(ACCESS_MODE)) {
  throw new Error(`Unsupported ACCESS_MODE: ${ACCESS_MODE}`);
}

let currentUser = null;
let accessError = null;
const accessListeners = new Set();

// Returns the current access snapshot; callbacks use it to update tabs and the development badge.
function currentAccessState() {
  return {
    user: currentUser,
    hasAccess: hasWorkspaceAccess(),
    isDev: ACCESS_MODE === "dev",
    error: accessError
  };
}

// Publishes access changes to the app and optional session UI.
function publishAccessChange() {
  const state = currentAccessState();
  accessListeners.forEach((callback) => callback(state));
  window.dispatchEvent(new CustomEvent("jalpragya:access-change", { detail: state }));
}

// Updates the signed-in user and publishes the resulting access state.
function setCurrentUser(user, error = null) {
  currentUser = user && typeof user === "object" ? user : null;
  accessError = error;
  publishAccessChange();
}

// Returns true when the current access mode permits the scientist workspace.
export function hasWorkspaceAccess() {
  if (ACCESS_MODE === "open" || ACCESS_MODE === "dev") return true;
  return currentUser !== null;
}

// Returns the session user, or null when access is open or no session exists.
export function getCurrentUser() {
  return currentUser;
}

// Subscribes to access changes and immediately provides the current state; returns an unsubscribe callback.
export function onAccessChange(callback) {
  if (typeof callback !== "function") {
    throw new TypeError("onAccessChange requires a callback function.");
  }
  accessListeners.add(callback);
  callback(currentAccessState());
  return () => accessListeners.delete(callback);
}

if (ACCESS_MODE === "session") {
  window.addEventListener("jalpragya:api-unauthorized", () => setCurrentUser(null));

  import("./auth.js?v=access-layer-3")
    .then(({ initializeAuth }) => initializeAuth(setCurrentUser))
    .catch((error) => {
      console.error("Session access could not be initialized.", error);
      setCurrentUser(null, "Sign-in is unavailable. Refresh the page and try again.");
    });
}
