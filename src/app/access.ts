/**
 * DEMO MODE, for development only: opens the portal with fictional data kept in
 * this browser. It is not a login. Production builds always need a real one.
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
