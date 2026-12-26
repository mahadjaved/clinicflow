/**
 * DEMO MODE: anyone can open the portal with fictional data kept in their own
 * browser. It is not a login, and it never reads or changes data on the server.
 */
const KEY = "clinicflow_demo_session";

/* If browser storage is blocked, the flag lives in memory until the page reloads. */
let memorySession = false;

export const hasDemoSession = () => {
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
