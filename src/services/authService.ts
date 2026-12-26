/**
 * Signing in and out. The server checks passwords and sets the session cookie;
 * this file only sends what the person typed.
 */
import { endLive, goLive, receive, setOffline, type ServerData } from "./clinic/database";
import type { StaffRole } from "./clinic/types";
import { ApiError, request } from "./api";

export type SessionUser = { name: string; email: string; role: StaffRole; staffId: string };
export type Site = { signup: boolean; instagram: boolean };
type SessionReply = Site & { user: SessionUser | null; data?: ServerData };

/** Asks the server who is signed in, and loads their clinic. */
export async function loadSession(): Promise<Site & { user: SessionUser | null }> {
  const { user, data, signup, instagram } = (await request<SessionReply>("GET", "/session"))!;
  if (user && data) goLive(data, async (name, args) => (await request<{ result: unknown; data: ServerData }>("POST", `/commands/${name}`, { args }))!);
  else endLive();
  return { user, signup, instagram };
}

export const login = (email: string, password: string) => request("POST", "/login", { email, password });
export const signup = (input: { clinicName: string; name: string; email: string; password: string }) => request("POST", "/signup", input);
export const changePassword = (current: string, next: string) => request("POST", "/password", { current, next });

export async function logout() {
  await request("POST", "/logout");
  endLive();
}

/** Picks up changes made by other people. Returns false when the session has ended. */
export async function refresh(revision: number): Promise<boolean> {
  try {
    const data = await request<ServerData>("GET", `/data?since=${revision}`);
    if (data) receive(data);
    setOffline(false);
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return false;
    setOffline(true);
    return true;
  }
}

/* ── staff logins ─────────────────────────────────────────────────────── */

export const createLoginLink = async (staffId: string) => (await request<{ url: string; email: string }>("POST", `/staff/${staffId}/login-link`))!;
export const checkInvite = async (token: string) => (await request<{ name: string; email: string; clinic: string }>("POST", "/invite/check", { token }))!;
export const acceptInvite = (token: string, password: string) => request("POST", "/invite/accept", { token, password });

/* ── Instagram: prepared, switched off ────────────────────────────────── */

/**
 * The Instagram button appears once the server reports `instagram: true`.
 * The server must run the whole exchange, because it needs the app secret:
 * never put that secret or an access token in this code or in a VITE_ variable.
 * The steps are in the README under "Adding Instagram login".
 */
export const INSTAGRAM_START = "/api/instagram/start";
