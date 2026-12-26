/**
 * DEMO MODE. Authentication isn't connected, so the app is reachable only
 * through this development-only switch. It is not a login: no identity exists.
 *
 * Production builds don't include the app at all (see Root.tsx).
 * TODO(integration): when real sign-in works, replace these checks with
 * `await getCurrentUser()` from services/authService, enforce access on the
 * server, and send new signups to /onboarding/clinic.
 */
const KEY = "clinicflow_demo_session";

export const demoAvailable = import.meta.env.DEV;
/* If browser storage is blocked, the flag lives in memory until the page reloads. */
let memorySession = false;

export const hasDemoSession = () => {
  if (!demoAvailable) return false;
  try {
    return localStorage.getItem(KEY) === "1" || memorySession;
  } catch {
    return memorySession;
  }
};
export const startDemoSession = () => {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    memorySession = true;
  }
};
export const endDemoSession = () => {
  memorySession = false;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing was stored */
  }
};
