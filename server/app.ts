import { randomUUID } from "node:crypto";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { changeFor } from "../src/services/clinic/kernel";
import type { Staff } from "../src/services/clinic/types";
// Loading the services registers their commands.
import "../src/services/clinic/appointmentService";
import "../src/services/clinic/doctorService";
import "../src/services/clinic/expenseService";
import "../src/services/clinic/inboxService";
import "../src/services/clinic/leadService";
import "../src/services/clinic/patientService";
import "../src/services/clinic/paymentService";
import "../src/services/clinic/settingsService";
import "../src/services/clinic/staffService";
import { authorise, Forbidden, personalise, viewFor, type Actor } from "./access";
import { cleanEmail, createClinic, EMAIL_TAKEN, passwordProblem } from "./accounts";
import { BadInput, SCHEMAS } from "./schemas";
import { checkPassword, hashPassword, hashToken, Limiter, newToken } from "./security";
import type { Store } from "./store";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const SESSION_IDLE = 12 * HOUR;
const SESSION_MAX = 7 * DAY;
const INVITE_LIFE = 7 * DAY;
const COOKIE = "clinicflow_session";

export type AppOptions = {
  store: Store;
  /** The address people open, such as https://clinic.example. */
  publicUrl: string;
  /** False stops new clinics from registering. */
  allowSignup?: boolean;
  /** Set only behind a reverse proxy that adds X-Forwarded-For. */
  trustProxy?: boolean;
  now?: () => number;
};

class Unauthorised extends Error {}
class TooMany extends Error {}

export function createApp({ store, publicUrl, allowSignup = true, trustProxy = false, now = Date.now }: AppOptions) {
  const site = new URL(publicUrl);
  const secure = site.protocol === "https:";
  const app = new Hono().basePath("/api");

  const loginByPerson = new Limiter(10, 15 * MINUTE, now);
  const loginByEmail = new Limiter(60, 15 * MINUTE, now);
  const loginByAddress = new Limiter(100, 15 * MINUTE, now);
  const signupByAddress = new Limiter(10, HOUR, now);
  const inviteByAddress = new Limiter(60, 15 * MINUTE, now);
  const passwordByUser = new Limiter(10, 15 * MINUTE, now);
  const limit = (...results: boolean[]) => {
    if (results.includes(false)) throw new TooMany();
  };
  const address = (c: Context) => {
    const forwarded = trustProxy ? c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim() : "";
    return forwarded || (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming?.socket?.remoteAddress || "unknown";
  };

  /* ── every request ──────────────────────────────────────────────────── */

  app.use(async (c, next) => {
    c.header("Cache-Control", "no-store");
    c.header("X-Content-Type-Options", "nosniff");
    if (c.req.method !== "GET") {
      // Browsers always say where a request comes from. Other websites are refused.
      const origin = c.req.header("origin") ?? "";
      const sameSite = origin === site.origin || (!!origin && URL.canParse(origin) && new URL(origin).host === c.req.header("host"));
      if (!sameSite || !c.req.header("content-type")?.startsWith("application/json")) return c.json({ error: "This request was refused." }, 403);
    }
    await next();
  });
  app.use(bodyLimit({ maxSize: 2_000_000, onError: (c) => c.json({ error: "That’s too large to save." }, 413) }));

  app.onError((error, c) => {
    if (error instanceof Unauthorised) return c.json({ error: "You’re signed out. Log in to continue." }, 401);
    if (error instanceof TooMany) return c.json({ error: "Too many attempts. Wait 15 minutes and try again." }, 429);
    if (error instanceof Forbidden) return c.json({ error: error.message }, 403);
    if (error instanceof BadInput) return c.json({ error: error.message }, 400);
    // Clinic rules throw plain errors with a message written for people. Anything else is a fault: log it and don't show it.
    if (error.constructor === Error) return c.json({ error: error.message }, 422);
    console.error(error);
    return c.json({ error: "Something went wrong on the server. Nothing was saved." }, 500);
  });

  async function body(c: Context): Promise<Record<string, unknown>> {
    const value: unknown = await c.req.json().catch(() => null);
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new BadInput("The request couldn’t be read.");
    return value as Record<string, unknown>;
  }
  const str = (value: unknown) => {
    if (typeof value !== "string" || value.length > 300) throw new BadInput("The request couldn’t be read.");
    return value;
  };

  /* ── sessions ───────────────────────────────────────────────────────── */

  function signIn(c: Context, userId: string) {
    const token = newToken();
    store.createSession(hashToken(token), userId, now());
    setCookie(c, COOKIE, token, { httpOnly: true, sameSite: "Lax", secure, path: "/", maxAge: SESSION_MAX / 1000 });
  }

  const activeStaff = (clinicId: string, staffId: string): Staff | undefined => store.clinic(clinicId).data.staff.find((s) => s.id === staffId && s.status === "Active");

  /** Role and status are read from the clinic on every request, so changes apply at once. */
  function currentActor(c: Context): (Actor & { tokenHash: string }) | null {
    const token = getCookie(c, COOKIE);
    if (!token) return null;
    const tokenHash = hashToken(token);
    const session = store.session(tokenHash);
    if (!session) return null;
    const at = now();
    if (at - session.createdAt > SESSION_MAX || at - session.seenAt > SESSION_IDLE) {
      store.endSession(tokenHash);
      return null;
    }
    const user = store.userById(session.userId);
    const staff = user && activeStaff(user.clinicId, user.staffId);
    if (!user || !staff) return null;
    if (at - session.seenAt > 5 * MINUTE) store.touchSession(tokenHash, at);
    return { user, staff, tokenHash };
  }
  const actorOf = (c: Context) => {
    const actor = currentActor(c);
    if (!actor) throw new Unauthorised();
    return actor;
  };

  function dataFor(actor: Actor) {
    const { data, revision } = store.clinic(actor.user.clinicId);
    const managesStaff = actor.staff.role === "Clinic Admin" || actor.staff.role === "Manager";
    return { revision, db: viewFor(data, actor), logins: managesStaff ? store.staffWithLogins(actor.user.clinicId) : [] };
  }
  const audit = (actor: { clinicId: string; id: string; email: string }, action: string, target = "") =>
    store.audit({ clinicId: actor.clinicId, userId: actor.id, email: actor.email, action, target, at: now() });

  app.get("/health", (c) => c.json({ ok: true }));

  app.get("/session", (c) => {
    const actor = currentActor(c);
    // Instagram login stays off until a Meta app exists: see "Adding Instagram login" in the README.
    const site = { signup: allowSignup, instagram: false };
    if (!actor) return c.json({ user: null, ...site });
    return c.json({ user: { name: actor.staff.name, email: actor.user.email, role: actor.staff.role, staffId: actor.staff.id }, ...site, data: dataFor(actor) });
  });

  app.post("/signup", async (c) => {
    if (!allowSignup) throw new Forbidden("New sign-ups are closed.");
    limit(signupByAddress.allow(address(c)));
    const b = await body(c);
    const { userId, clinicId } = await createClinic(store, { clinicName: str(b.clinicName), name: str(b.name), email: str(b.email), password: str(b.password) }, now());
    audit({ clinicId, id: userId, email: cleanEmail(str(b.email)) }, "signup");
    signIn(c, userId);
    return c.json({ ok: true });
  });

  app.post("/login", async (c) => {
    const b = await body(c);
    const email = cleanEmail(str(b.email));
    const password = str(b.password);
    const person = `${email} ${address(c)}`;
    limit(loginByAddress.allow(address(c)), loginByEmail.allow(email), loginByPerson.allow(person));
    const user = store.userByEmail(email);
    const ok = await checkPassword(password, user?.passwordHash);
    if (!ok || !user || !activeStaff(user.clinicId, user.staffId)) {
      if (user) audit(user, "login failed");
      return c.json({ error: "That email and password don’t match an active account." }, 401);
    }
    loginByPerson.clear(person);
    loginByEmail.clear(email);
    audit(user, "login");
    signIn(c, user.id);
    return c.json({ ok: true });
  });

  app.post("/logout", (c) => {
    const token = getCookie(c, COOKIE);
    if (token) store.endSession(hashToken(token));
    deleteCookie(c, COOKIE, { path: "/", secure });
    return c.json({ ok: true });
  });

  app.post("/password", async (c) => {
    const { user, tokenHash } = actorOf(c);
    limit(passwordByUser.allow(user.id));
    const b = await body(c);
    const next = str(b.next);
    if (!(await checkPassword(str(b.current), user.passwordHash))) throw new Error("Your current password isn’t right.");
    const weak = passwordProblem(next, user.email);
    if (weak) throw new Error(weak);
    const hash = await hashPassword(next);
    store.transaction(() => {
      store.setPassword(user.id, hash);
      store.endSessions(user.id, tokenHash);
      audit(user, "password changed");
    });
    passwordByUser.clear(user.id);
    return c.json({ ok: true });
  });

  /* ── staff logins ───────────────────────────────────────────────────── */

  app.post("/staff/:id/login-link", (c) => {
    const actor = actorOf(c);
    if (actor.staff.role !== "Clinic Admin") throw new Forbidden("Only a clinic admin can create login links.");
    const { clinicId } = actor.user;
    const staff = activeStaff(clinicId, c.req.param("id"));
    if (!staff) throw new Error("Choose an active staff member.");
    const owner = store.userByEmail(cleanEmail(staff.email));
    if (owner && (owner.clinicId !== clinicId || owner.staffId !== staff.id)) throw new Error(EMAIL_TAKEN);
    const token = newToken();
    store.transaction(() => {
      store.endInvites(clinicId, staff.id);
      store.createInvite(hashToken(token), { clinicId, staffId: staff.id, expiresAt: now() + INVITE_LIFE });
      audit(actor.user, "login link created", staff.id);
    });
    // After the #, so browsers never send the token to a server or in a referrer.
    return c.json({ url: `${site.origin}/join#${token}`, email: staff.email });
  });

  function openInvite(token: string) {
    const invite = store.invite(hashToken(token));
    const staff = invite && invite.expiresAt > now() ? activeStaff(invite.clinicId, invite.staffId) : undefined;
    if (!invite || !staff) throw new Error("This link has expired or was already used. Ask your clinic’s admin for a new one.");
    return { ...invite, staff, email: cleanEmail(staff.email) };
  }

  app.post("/invite/check", async (c) => {
    limit(inviteByAddress.allow(address(c)));
    const { staff, clinicId, email } = openInvite(str((await body(c)).token));
    return c.json({ name: staff.name, email, clinic: store.clinic(clinicId).data.settings.clinic.name });
  });

  app.post("/invite/accept", async (c) => {
    limit(inviteByAddress.allow(address(c)));
    const b = await body(c);
    const token = str(b.token);
    const password = str(b.password);
    const weak = passwordProblem(password, openInvite(token).email);
    if (weak) throw new Error(weak);
    const passwordHash = await hashPassword(password);
    const userId = store.transaction(() => {
      const { clinicId, staffId, email } = openInvite(token); // again, in case it was used meanwhile
      const existing = store.userByStaff(clinicId, staffId);
      const id = existing?.id ?? randomUUID();
      if (existing) {
        store.setPassword(id, passwordHash);
        store.endSessions(id);
      } else {
        if (store.userByEmail(email)) throw new Error(EMAIL_TAKEN);
        store.createUser({ id, clinicId, staffId, email, passwordHash }, now());
        store.bump(clinicId);
      }
      store.endInvites(clinicId, staffId);
      audit({ clinicId, id, email }, "login link used", staffId);
      return id;
    });
    signIn(c, userId);
    return c.json({ ok: true });
  });

  /* ── clinic data ────────────────────────────────────────────────────── */

  app.get("/data", (c) => {
    const actor = actorOf(c);
    if (c.req.query("since") === String(store.clinic(actor.user.clinicId).revision)) return c.body(null, 204);
    return c.json(dataFor(actor));
  });

  app.post("/commands/:name", async (c) => {
    const actor = actorOf(c);
    const name = c.req.param("name");
    if (!Object.hasOwn(SCHEMAS, name)) return c.json({ error: "Not found." }, 404);
    const args = SCHEMAS[name]((await body(c)).args);
    const { clinicId } = actor.user;

    const result = store.change(clinicId, (draft) => {
      authorise(draft, actor, name, args, (staffId) => !!store.userByStaff(clinicId, staffId));
      const { account } = draft.settings;
      const stored = draft.notifications;
      Object.assign(draft, personalise(draft, actor));

      const value = changeFor(name, args)(draft);

      // The profile and read markers belong to the person, so they are saved with their login.
      const mine = draft.settings.account;
      if (name === "saveSettings" && args[0] === "account") {
        const row = draft.staff.find((s) => s.id === actor.staff.id)!;
        row.name = mine.name.trim();
        store.setPreferences(actor.user.id, { pageSize: mine.pageSize, calendarView: mine.calendarView, readTo: actor.user.readTo });
      }
      if (name === "markNotificationsRead") {
        store.setPreferences(actor.user.id, { ...actor.user, readTo: draft.counters.NTF ?? 0 });
        draft.notifications = stored;
      }
      draft.settings.account = account;
      draft.notifications = draft.notifications.map((n) => ({ ...n, read: false }));

      if (name === "saveStaff" && args[1]) {
        const row = draft.staff.find((s) => s.id === args[1])!;
        const login = store.userByStaff(clinicId, row.id);
        const email = cleanEmail(row.email);
        if (login && login.email.toLowerCase() !== email) {
          if (store.userByEmail(email)) throw new Error(EMAIL_TAKEN);
          store.setEmail(login.id, email);
        }
      }
      const made = (value as { id?: unknown } | null | undefined)?.id;
      const target = typeof made === "string" ? made : typeof args[0] === "string" ? args[0] : typeof args[1] === "string" ? args[1] : "";
      if (name !== "markRead" && name !== "markNotificationsRead" && name !== "saveOnboarding") audit(actor.user, name, target);
      return value;
    });

    const fresh = currentActor(c);
    if (!fresh) throw new Unauthorised();
    return c.json({ result: result ?? null, data: dataFor(fresh) });
  });

  app.notFound((c) => c.json({ error: "Not found." }, 404));

  /** Call now and then to delete expired sessions and links. */
  return Object.assign(app, { sweep: () => store.sweep(now() - SESSION_MAX, now() - SESSION_IDLE, now()) });
}
