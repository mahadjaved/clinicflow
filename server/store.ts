/**
 * All SQL lives here, so moving to another database means rewriting one file.
 * Each patient, appointment, payment and so on is its own row, holding JSON.
 */
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { buildEmptyDatabase } from "../src/services/clinic/seed";
import type { Database as Clinic } from "../src/services/clinic/types";

const LISTS = ["patients", "doctors", "appointments", "records", "notes", "leads", "payments", "expenses", "staff", "activity", "notifications"] as const;
type List = (typeof LISTS)[number];
/** New entries go to the front of these lists. */
const NEWEST_FIRST: readonly List[] = ["leads", "activity", "notifications"];

const SCHEMA = `
  CREATE TABLE clinics (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, meta TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE records (
    clinic_id TEXT NOT NULL REFERENCES clinics(id), list TEXT NOT NULL, id TEXT NOT NULL, position INTEGER NOT NULL, body TEXT NOT NULL,
    PRIMARY KEY (clinic_id, list, id)
  ) WITHOUT ROWID;
  CREATE TABLE users (
    id TEXT PRIMARY KEY, clinic_id TEXT NOT NULL REFERENCES clinics(id), staff_id TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL, page_size INTEGER NOT NULL DEFAULT 10, calendar_view TEXT NOT NULL DEFAULT 'week', read_to INTEGER NOT NULL DEFAULT 0,
    instagram_id TEXT UNIQUE, created_at INTEGER NOT NULL, UNIQUE (clinic_id, staff_id)
  );
  CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL);
  CREATE INDEX sessions_user ON sessions(user_id);
  CREATE TABLE invites (token_hash TEXT PRIMARY KEY, clinic_id TEXT NOT NULL REFERENCES clinics(id), staff_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
  CREATE TABLE audit (id INTEGER PRIMARY KEY, clinic_id TEXT NOT NULL, user_id TEXT, email TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, at INTEGER NOT NULL);
  CREATE INDEX audit_clinic ON audit(clinic_id, at);
`;

export type User = { id: string; clinicId: string; staffId: string; email: string; passwordHash: string; pageSize: number; calendarView: "month" | "week" | "day"; readTo: number };
export type Session = { userId: string; createdAt: number; seenAt: number };
export type Invite = { clinicId: string; staffId: string; expiresAt: number };
export type AuditEntry = { clinicId: string; userId: string | null; email: string; action: string; target: string; at: number };

type Row = { position: number; body: string };
type Loaded = { revision: number; data: Clinic; meta: string; rows: Record<List, Map<string, Row>> };

const USER = "SELECT id, clinic_id clinicId, staff_id staffId, email, password_hash passwordHash, page_size pageSize, calendar_view calendarView, read_to readTo FROM users";
const metaOf = (db: Clinic) => JSON.stringify({ counters: db.counters, settings: db.settings, onboarding: db.onboarding });

export function openStore(file: string) {
  mkdirSync(dirname(file), { recursive: true });
  const sql = new Database(file);
  sql.pragma("journal_mode = WAL");
  sql.pragma("synchronous = FULL");
  sql.pragma("foreign_keys = ON");
  sql.pragma("busy_timeout = 5000");
  sql.transaction(() => {
    const version = sql.pragma("user_version", { simple: true }) as number;
    if (version > 1) throw new Error("This database was made by a newer version of ClinicFlow.");
    if (version < 1) {
      sql.exec(SCHEMA);
      sql.pragma("user_version = 1");
    }
  }).immediate();

  /* This process is the only writer of clinic data, so it can keep a copy in memory. */
  const cache = new Map<string, Loaded>();

  function load(clinicId: string): Loaded {
    const cached = cache.get(clinicId);
    if (cached) return cached;
    const clinic = sql.prepare("SELECT revision, meta FROM clinics WHERE id = ?").get(clinicId) as { revision: number; meta: string } | undefined;
    if (!clinic) throw new Error("Clinic not found.");
    const rows = Object.fromEntries(LISTS.map((list) => [list, new Map()])) as Loaded["rows"];
    const data = { ...buildEmptyDatabase(), ...JSON.parse(clinic.meta) } as Clinic;
    for (const r of sql.prepare("SELECT list, id, position, body FROM records WHERE clinic_id = ? ORDER BY list, position").iterate(clinicId) as Iterable<{ list: List; id: string } & Row>) {
      rows[r.list].set(r.id, { position: r.position, body: r.body });
      (data[r.list] as unknown[]).push(JSON.parse(r.body));
    }
    const loaded = { revision: clinic.revision, data, meta: clinic.meta, rows };
    cache.set(clinicId, loaded);
    return loaded;
  }

  /** Writes only the rows that changed. Runs inside the caller's transaction. */
  function save(clinicId: string, data: Clinic): Loaded {
    const before = load(clinicId);
    const put = sql.prepare("INSERT INTO records (clinic_id, list, id, position, body) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET body = excluded.body");
    const remove = sql.prepare("DELETE FROM records WHERE clinic_id = ? AND list = ? AND id = ?");
    const rows = {} as Loaded["rows"];
    const meta = metaOf(data);
    let changed = meta !== before.meta;
    for (const list of LISTS) {
      const old = before.rows[list];
      const next = (rows[list] = new Map<string, Row>());
      const front = NEWEST_FIRST.includes(list);
      const positions = [...old.values()].map((r) => r.position);
      let edge = positions.length ? positions.reduce((a, b) => (front ? Math.min(a, b) : Math.max(a, b))) : 0;
      const items = data[list] as { id: string }[];
      for (const item of front ? [...items].reverse() : items) {
        const body = JSON.stringify(item);
        const existing = old.get(item.id);
        const position = existing?.position ?? (front ? --edge : ++edge);
        next.set(item.id, { position, body });
        if (existing?.body === body) continue;
        put.run(clinicId, list, item.id, position, body);
        changed = true;
      }
      for (const id of old.keys()) {
        if (next.has(id)) continue;
        remove.run(clinicId, list, id);
        changed = true;
      }
    }
    if (!changed) return before;
    sql.prepare("UPDATE clinics SET revision = revision + 1, meta = ? WHERE id = ?").run(meta, clinicId);
    return { revision: before.revision + 1, data, meta, rows };
  }

  const store = {
    /** All or nothing. The callback must not be async. */
    transaction: <T>(work: () => T): T => sql.transaction(work).immediate(),

    clinic: (clinicId: string) => {
      const { data, revision } = load(clinicId);
      return { data, revision };
    },
    createClinic(clinicId: string, data: Clinic, at: number) {
      sql.prepare("INSERT INTO clinics (id, revision, meta, created_at) VALUES (?, 0, '{}', ?)").run(clinicId, at);
      save(clinicId, data);
      cache.delete(clinicId);
    },
    /** Edits a copy of the clinic. If anything throws, the file and the copy in memory stay as they were. */
    change<T>(clinicId: string, edit: (draft: Clinic) => T): T {
      let saved: Loaded | undefined;
      const result = store.transaction(() => {
        const draft = structuredClone(load(clinicId).data);
        const value = edit(draft);
        saved = save(clinicId, draft);
        return value;
      });
      cache.set(clinicId, saved!);
      return result;
    },

    /** Tells open screens to fetch again after something outside the clinic's records changed. */
    bump(clinicId: string) {
      sql.prepare("UPDATE clinics SET revision = revision + 1 WHERE id = ?").run(clinicId);
      cache.delete(clinicId);
    },

    userById: (id: string) => sql.prepare(`${USER} WHERE id = ?`).get(id) as User | undefined,
    userByEmail: (email: string) => sql.prepare(`${USER} WHERE email = ?`).get(email) as User | undefined,
    userByStaff: (clinicId: string, staffId: string) => sql.prepare(`${USER} WHERE clinic_id = ? AND staff_id = ?`).get(clinicId, staffId) as User | undefined,
    staffWithLogins: (clinicId: string) => sql.prepare("SELECT staff_id FROM users WHERE clinic_id = ?").pluck().all(clinicId) as string[],
    createUser: (u: Pick<User, "id" | "clinicId" | "staffId" | "email" | "passwordHash">, at: number) =>
      sql.prepare("INSERT INTO users (id, clinic_id, staff_id, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(u.id, u.clinicId, u.staffId, u.email, u.passwordHash, at),
    setPassword: (userId: string, hash: string) => sql.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, userId),
    setEmail: (userId: string, email: string) => sql.prepare("UPDATE users SET email = ? WHERE id = ?").run(email, userId),
    setPreferences: (userId: string, p: { pageSize: number; calendarView: string; readTo: number }) =>
      sql.prepare("UPDATE users SET page_size = ?, calendar_view = ?, read_to = ? WHERE id = ?").run(p.pageSize, p.calendarView, p.readTo, userId),

    createSession: (tokenHash: string, userId: string, at: number) => sql.prepare("INSERT INTO sessions VALUES (?, ?, ?, ?)").run(tokenHash, userId, at, at),
    session: (tokenHash: string) => sql.prepare("SELECT user_id userId, created_at createdAt, seen_at seenAt FROM sessions WHERE token_hash = ?").get(tokenHash) as Session | undefined,
    touchSession: (tokenHash: string, at: number) => sql.prepare("UPDATE sessions SET seen_at = ? WHERE token_hash = ?").run(at, tokenHash),
    endSession: (tokenHash: string) => sql.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash),
    endSessions: (userId: string, exceptHash = "") => sql.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?").run(userId, exceptHash),
    /** Clears out sessions and invitations that can no longer be used. */
    sweep(startedBefore: number, seenBefore: number, now: number) {
      sql.prepare("DELETE FROM sessions WHERE created_at < ? OR seen_at < ?").run(startedBefore, seenBefore);
      sql.prepare("DELETE FROM invites WHERE expires_at < ?").run(now);
    },

    createInvite: (tokenHash: string, i: Invite) => sql.prepare("INSERT INTO invites VALUES (?, ?, ?, ?)").run(tokenHash, i.clinicId, i.staffId, i.expiresAt),
    invite: (tokenHash: string) => sql.prepare("SELECT clinic_id clinicId, staff_id staffId, expires_at expiresAt FROM invites WHERE token_hash = ?").get(tokenHash) as Invite | undefined,
    endInvites: (clinicId: string, staffId: string) => sql.prepare("DELETE FROM invites WHERE clinic_id = ? AND staff_id = ?").run(clinicId, staffId),

    audit: (e: AuditEntry) => sql.prepare("INSERT INTO audit (clinic_id, user_id, email, action, target, at) VALUES (?, ?, ?, ?, ?, ?)").run(e.clinicId, e.userId, e.email, e.action, e.target, e.at),
    auditLog: () => sql.prepare("SELECT clinic_id clinicId, user_id userId, email, action, target, at FROM audit ORDER BY id").all() as AuditEntry[],

    backup: (to: string) => sql.backup(to),
    checkpoint: () => sql.pragma("wal_checkpoint(TRUNCATE)"),
    close: () => sql.close(),
  };
  return store;
}

export type Store = ReturnType<typeof openStore>;
