/**
 * Shared by the browser and the server. Every change to clinic data is a named
 * command: a function that validates its input and edits a draft of the data.
 * The server runs these same functions, so the booking, payment and patient
 * rules are written once. This file must not use browser or server APIs.
 */
import type { Database, NotificationKind } from "./types";
import { nowIn } from "./utils";

/** Applies a change to a draft. Throwing rejects the whole change. */
export type Change = (db: Database) => unknown;
export type CommandOptions = { /** Local demo only: skip the simulated delay. */ instant?: boolean };
type Executor = (name: string, args: unknown[], change: Change, options: CommandOptions) => Promise<unknown>;

const commands = new Map<string, (...args: never[]) => Change>();
let execute: Executor = async (name) => {
  throw new Error(`No data store is connected for ${name}.`);
};

/** The browser chooses where commands run: the local demo or the server. */
export const setExecutor = (next: Executor) => void (execute = next);

export function command<A extends unknown[], R>(name: string, handler: (...args: A) => (db: Database) => R, options: CommandOptions = {}) {
  commands.set(name, handler as unknown as (...args: never[]) => Change);
  return async (...args: A) => (await execute(name, args, handler(...args), options)) as R;
}

export const commandNames = () => [...commands.keys()];
/** Server only: the change a command would make, for already validated arguments. */
export function changeFor(name: string, args: unknown[]): Change {
  const handler = commands.get(name);
  if (!handler) throw new Error(`Unknown command: ${name}`);
  return handler(...(args as never[]));
}

/* ── helpers used by the services ─────────────────────────────────────── */

export function nextId(db: Database, prefix: string): string {
  db.counters[prefix] = (db.counters[prefix] ?? 0) + 1;
  return `${prefix}-${String(db.counters[prefix]).padStart(4, "0")}`;
}

export const today = (db: Database) => nowIn(db.settings.clinic.timezone).date;
export const stamp = (db: Database) => {
  const now = nowIn(db.settings.clinic.timezone);
  return `${now.date}T${now.time}`;
};

export function notify(db: Database, kind: NotificationKind, text: string, href: string) {
  if (!db.settings.notifications[kind]) return;
  db.notifications.unshift({ id: nextId(db, "NTF"), kind, text, href, at: stamp(db), read: false });
  db.notifications.length = Math.min(db.notifications.length, 40);
}

export function logActivity(db: Database, text: string) {
  db.activity.unshift({ id: nextId(db, "ACT"), text, at: stamp(db) });
  db.activity.length = Math.min(db.activity.length, 60);
}

export function find<T extends { id: string }>(rows: T[], id: string, label: string): T {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error(`${label} not found. It may have been removed.`);
  return row;
}
