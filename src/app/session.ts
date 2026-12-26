import { useSyncExternalStore } from "react";
import { isLive, liveRevision, useDb } from "../services/clinic/database";
import { mayOpen, mayRun, SEES } from "../services/clinic/permissions";
import { loadSession, logout, refresh, type SessionUser, type Site } from "../services/authService";
import { endDemoSession } from "./access";

export type Session = Site & {
  /** out: signed out. offline: the server didn't answer, so we don't know. */
  state: "checking" | "in" | "out" | "offline";
  user: SessionUser | null;
};

let session: Session = { state: "checking", user: null, signup: true, instagram: false };
const listeners = new Set<() => void>();
const set = (next: Partial<Session>) => {
  session = { ...session, ...next };
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useSession = () => useSyncExternalStore(subscribe, () => session);

let checking: Promise<void> | null = null;
/** Safe to call from several screens at once. */
export const checkSession = () =>
  (checking ??= loadSession()
    .then(({ user, ...site }) => {
      if (user) endDemoSession();
      set({ user, ...site, state: user ? "in" : "out" });
    })
    .catch(() => {
      if (!isLive()) set({ state: "offline", user: null });
    })
    .finally(() => void (checking = null)));

export async function signOut() {
  await logout();
  set({ state: "out", user: null });
}

/** Keeps this screen up to date with changes other people make. */
export function keepFresh(onSignedOut: () => void) {
  let busy = false;
  const check = async () => {
    if (busy || document.hidden || !isLive()) return;
    busy = true;
    const signedIn = await refresh(liveRevision());
    busy = false;
    if (signedIn) return;
    await checkSession();
    onSignedOut();
  };
  const timer = window.setInterval(check, 15_000);
  window.addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", check);
    document.removeEventListener("visibilitychange", check);
  };
}

/** What the signed-in person may see and do. The server decides; this only hides what it would refuse. */
export function useAccess() {
  const { role } = useDb().settings.account;
  const live = isLive();
  const as = role as SessionUser["role"];
  return {
    live,
    role,
    may: (command: string) => !live || mayRun(as, command),
    opens: (path: string) => !live || mayOpen(as, path),
    sees: (what: keyof typeof SEES) => !live || SEES[what].includes(as),
  };
}

