import { useSyncExternalStore } from "react";
import { hasDemoSession, startDemoSession } from "../../app/access";
import { setExecutor, type Change } from "./kernel";
import { buildEmptyDatabase, buildSeedDatabase } from "./seed";
import type { Database } from "./types";

/**
 * The clinic data every screen reads. It has two modes:
 *   live  signed in: the server owns the data, and this is the copy it sent.
 *   demo  no sign-in: fictional data in localStorage, never sent anywhere.
 * Without a sign-in or an open demo, there is no data and nothing can be saved.
 */
export const STORAGE_KEY = "clinicflow_mock_db_v1";

const LISTS = ["patients", "doctors", "appointments", "records", "notes", "leads", "payments", "expenses", "staff", "activity", "notifications"] as const;

type Snapshot = { db: Database; problem: "" | "corrupt" | "unavailable" | "offline"; /** Staff who can sign in. Sent to admins and managers only. */ logins?: string[] };
export type ServerData = { db: Database; revision: number; logins: string[] };
export type Send = (name: string, args: unknown[]) => Promise<{ result: unknown; data: ServerData }>;

let snapshot: Snapshot | null = null;
let live: { revision: number } | null = null;
const listeners = new Set<() => void>();

function isDatabase(value: unknown): value is Database {
  const db = value as Database | null;
  return !!db && db.version === 1 && LISTS.every((key) => Array.isArray(db[key])) && !!db.settings?.clinic && !!db.onboarding && !!db.counters;
}

function read(): Snapshot {
  if (!hasDemoSession()) return { db: buildEmptyDatabase(), problem: "" };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      const db = buildSeedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      return { db, problem: "" };
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isDatabase(parsed)) return { db: parsed, problem: "" };
    } catch {
      /* handled below */
    }
    // Don't silently overwrite: the UI offers a restore.
    return { db: buildEmptyDatabase(), problem: "corrupt" };
  } catch {
    return { db: buildSeedDatabase(), problem: "unavailable" };
  }
}

const current = (): Snapshot => (snapshot ??= read());

function publish(next: Snapshot | null) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

/* ── live data ────────────────────────────────────────────────────────── */

export const isLive = () => live !== null;
export const liveRevision = () => live?.revision ?? 0;

/** Replaces the local copy with newer data from the server. */
export function receive(data: ServerData) {
  // A slow response must not undo a newer one.
  if (!live || data.revision < live.revision) return;
  live.revision = data.revision;
  publish({ db: data.db, problem: "", logins: data.logins });
}

export const setOffline = (offline: boolean) => {
  if (live && (current().problem === "offline") !== offline) publish({ ...current(), problem: offline ? "offline" : "" });
};

/** Signed in: show the server's data and send every change to the server. */
export function goLive(data: ServerData, send: Send) {
  live = { revision: data.revision };
  publish({ db: data.db, problem: "", logins: data.logins });
  let queue: Promise<unknown> = Promise.resolve();
  setExecutor((name, args) => {
    // One at a time, so changes arrive in the order they were made.
    const next = queue.then(async () => {
      const { result, data: fresh } = await send(name, args);
      receive(fresh);
      return result;
    });
    queue = next.catch(() => undefined);
    return next;
  });
}

/** Signed out: forget everything the server sent. */
export function endLive() {
  if (!live) return;
  live = null;
  setExecutor(runDemo);
  publish(null);
}

/* ── demo ─────────────────────────────────────────────────── */

/** Opens the demo. Someone who is signed in keeps their real clinic. */
export function openDemo() {
  if (live) return;
  startDemoSession();
  publish(null);
}

/** Applies a change atomically: if `change` throws, nothing is saved. */
function mutate(change: Change) {
  if (current().problem === "corrupt") throw new Error("Demo data is damaged. Restore the seed data first.");
  const draft = structuredClone(current().db);
  const result = change(draft);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  } catch {
    throw new Error("Couldn’t save: browser storage is full or blocked. Try a smaller image or reset the demo data.");
  }
  publish({ db: draft, problem: "" });
  return result;
}

async function runDemo(_name: string, _args: unknown[], change: Change, { instant }: { instant?: boolean }) {
  // A signed-in page whose session just ended must not save real details into the demo.
  if (!hasDemoSession()) throw new Error("You’re signed out. Log in to continue.");
  // Simulated network latency so loading states are real.
  if (!instant) await new Promise<void>((resolve) => setTimeout(resolve, 300));
  return mutate(change);
}
setExecutor(runDemo);

function replace(db: Database) {
  if (live) throw new Error("This is only available in the demo.");
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    throw new Error("Couldn’t save: browser storage is full or blocked.");
  }
  publish({ db, problem: "" });
}

/** Reload the sample clinic. */
export const restoreSeedData = () => replace(buildSeedDatabase());
/** Remove every record and start with an empty clinic. */
export const resetDemoData = () => replace(buildEmptyDatabase());

/* ── React ────────────────────────────────────────────────────────────── */

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (!live && e.key === STORAGE_KEY) publish(read());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const useDb = () => useSyncExternalStore(subscribe, () => current()).db;
export const useDbProblem = () => useSyncExternalStore(subscribe, () => current()).problem;
const NOBODY: string[] = [];
export const useLogins = () => useSyncExternalStore(subscribe, () => current()).logins ?? NOBODY;
