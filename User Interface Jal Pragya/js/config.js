// Frontend-only development settings. Never put API keys or private credentials here.
// ACCESS_MODE accepts "open", "session", or "dev"; never deploy with "dev".
export const ACCESS_MODE = "open";
export const DEMO_MODE = false;

// Never deploy with demo mode enabled; fail loudly unless served from a local development host.
if (
  DEMO_MODE &&
  (typeof window === "undefined" || !["localhost", "127.0.0.1"].includes(window.location.hostname))
) {
  throw new Error("DEMO_MODE is restricted to localhost and 127.0.0.1.");
}

export const config = Object.freeze({
  apiBaseUrl: typeof window === "undefined" ? "http://127.0.0.1:8001" : window.location.origin,
  demoMode: DEMO_MODE,
  pageSize: 10,
  apiCredentials: ACCESS_MODE === "session" ? "include" : "same-origin"
});
