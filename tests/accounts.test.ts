import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import { PASSWORD, setup, staff } from "./helpers";

let s: ReturnType<typeof setup>;
beforeEach(() => void (s = setup()));
afterEach(() => s.cleanup());

const signup = { clinicName: "Green Clinic", name: "Olive Owner", email: "Olive@Clinic.example", password: PASSWORD };

test("signing up creates an empty clinic with the owner as its admin", async () => {
  const c = s.client();
  const r = await c.post("/signup", signup);
  assert.equal(r.status, 200);
  const session = (await c.get("/session")).body;
  assert.equal(session.user.email, "olive@clinic.example");
  assert.equal(session.user.role, "Clinic Admin");
  assert.equal(session.data.db.settings.clinic.name, "Green Clinic");
  assert.equal(session.data.db.patients.length, 0);
  assert.deepEqual(session.data.db.staff.map((x: any) => [x.name, x.role, x.status]), [["Olive Owner", "Clinic Admin", "Active"]]);
});

test("the session cookie can't be read by scripts or sent from other sites", async () => {
  const r = await s.client().post("/signup", signup);
  const cookie = r.headers.get("set-cookie")!;
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.doesNotMatch(cookie, /Secure/i, "plain http address in this test");
});

test("the cookie is Secure when the site is served over https", async () => {
  const https = setup({ publicUrl: "https://clinic.test" });
  const r = await https.client().post("/signup", signup, { origin: "https://clinic.test" });
  assert.match(r.headers.get("set-cookie")!, /Secure/i);
  https.cleanup();
});

test("passwords and session tokens are not stored in readable form", async () => {
  const c = s.client();
  await c.post("/signup", signup);
  s.store().checkpoint();
  const raw = readFileSync(s.file).toString("latin1");
  assert.ok(raw.includes("olive@clinic.example"));
  assert.ok(!raw.includes(PASSWORD));
  assert.ok(!raw.includes(c.cookie.split("=")[1]));
});

test("sign-up refuses unusable details", async () => {
  const c = s.client();
  for (const [patch, message] of [
    [{ email: "nope" }, /valid email/], [{ password: "short" }, /at least 10/], [{ name: " " }, /your name/], [{ clinicName: "" }, /clinic/], [{ password: "olive@clinic.example" }, /email/],
  ] as const) {
    const r = await c.post("/signup", { ...signup, ...patch });
    assert.equal(r.status, 422);
    assert.match(r.body.error, message);
  }
  assert.equal((await c.get("/session")).body.user, null);
});

test("one email can't have two accounts, whatever its capitals", async () => {
  await s.client().post("/signup", signup);
  const r = await s.client().post("/signup", { ...signup, email: "OLIVE@clinic.example" });
  assert.equal(r.status, 422);
  assert.match(r.body.error, /already/);
});

test("sign-up can be switched off", async () => {
  const closed = setup({ allowSignup: false });
  assert.equal((await closed.client().post("/signup", signup)).status, 403);
  assert.equal((await closed.client().get("/session")).body.signup, false);
  closed.cleanup();
});

test("login works with the right password and gives the same answer for a wrong password and an unknown email", async () => {
  await s.owner();
  const c = s.client();
  const wrong = await c.post("/login", { email: "owner@clinic.example", password: "wrong password" });
  const unknown = await c.post("/login", { email: "nobody@clinic.example", password: "wrong password" });
  assert.equal(wrong.status, 401);
  assert.deepEqual([unknown.status, unknown.body], [wrong.status, wrong.body]);
  const ok = await c.post("/login", { email: " Owner@Clinic.example ", password: PASSWORD });
  assert.equal(ok.status, 200);
  assert.equal((await c.get("/session")).body.user.name, "Olive Owner");
});

test("repeated wrong passwords are blocked for a while, even with the right one", async () => {
  await s.owner();
  const c = s.client();
  for (let i = 0; i < 10; i++) assert.equal((await c.post("/login", { email: "owner@clinic.example", password: "wrong password" })).status, 401);
  const blocked = await c.post("/login", { email: "owner@clinic.example", password: PASSWORD });
  assert.equal(blocked.status, 429);
  s.time.offset = 16 * 60_000;
  assert.equal((await c.post("/login", { email: "owner@clinic.example", password: PASSWORD })).status, 200);
});

test("logging out ends the session on the server", async () => {
  const c = await s.owner();
  const old = c.cookie;
  await c.post("/logout");
  c.cookie = old;
  assert.equal((await c.get("/session")).body.user, null);
  assert.equal((await c.run("deleteExpense", "EXP-0001")).status, 401);
});

test("an unused session ends after 12 hours, and every session after 7 days", async () => {
  const c = await s.owner();
  s.time.offset = 11 * 3600_000;
  assert.ok((await c.get("/session")).body.user);
  s.time.offset = 24 * 3600_000;
  assert.equal((await c.get("/session")).body.user, null);

  s.time.offset = 0;
  await c.post("/login", { email: "owner@clinic.example", password: PASSWORD });
  for (let h = 8; h < 7 * 24; h += 8) {
    s.time.offset = h * 3600_000;
    assert.ok((await c.get("/session")).body.user, `still in use at ${h}h`);
  }
  s.time.offset = 7 * 24 * 3600_000 + 60_000;
  assert.equal((await c.get("/session")).body.user, null);
});

test("requests from another website are refused", async () => {
  const c = await s.owner();
  for (const headers of [{ origin: "https://evil.example" }, { origin: "" }, { "content-type": "text/plain" }] as Record<string, string>[]) {
    assert.equal((await c.post("/commands/restartOnboarding", { args: [] }, headers)).status, 403);
  }
});

test("changing the password needs the current one and signs out other devices", async () => {
  const c = await s.owner();
  const other = s.client();
  await other.post("/login", { email: "owner@clinic.example", password: PASSWORD });
  assert.equal((await c.post("/password", { current: "wrong password", next: "a brand new secret" })).status, 422);
  assert.equal((await c.post("/password", { current: PASSWORD, next: "a brand new secret" })).status, 200);
  assert.ok((await c.get("/session")).body.user);
  assert.equal((await other.get("/session")).body.user, null);
  assert.equal((await other.post("/login", { email: "owner@clinic.example", password: PASSWORD })).status, 401);
  assert.equal((await other.post("/login", { email: "owner@clinic.example", password: "a brand new secret" })).status, 200);
});

/* ── staff logins ─────────────────────────────────────────────────────── */

async function invite() {
  const owner = await s.owner();
  await owner.must("saveStaff", staff());
  const id = (await owner.db()).staff.find((x) => x.role === "Receptionist")!.id;
  const link = await owner.post(`/staff/${id}/login-link`);
  return { owner, id, link, token: link.body.url?.split("#")[1] as string };
}

test("an admin can give a staff member a login link that works once", async () => {
  const { token, link } = await invite();
  assert.match(link.body.url, /^http:\/\/clinic\.test\/join#[\w-]{40,}$/);
  const c = s.client();
  assert.deepEqual((await c.post("/invite/check", { token })).body, { name: "Rita Reception", email: "rita@clinic.example", clinic: "Green Clinic" });
  assert.equal((await c.post("/invite/accept", { token, password: PASSWORD })).status, 200);
  assert.equal((await c.get("/session")).body.user.role, "Receptionist");
  assert.equal((await s.client().post("/invite/accept", { token, password: "another password" })).status, 422);
  assert.equal((await s.client().post("/login", { email: "rita@clinic.example", password: PASSWORD })).status, 200);
});

test("a login link expires after 7 days, and a newer link replaces it", async () => {
  const { owner, id, token } = await invite();
  const newer = (await owner.post(`/staff/${id}/login-link`)).body.url.split("#")[1];
  assert.equal((await s.client().post("/invite/accept", { token, password: PASSWORD })).status, 422);
  s.time.offset = 8 * 24 * 3600_000;
  assert.equal((await s.client().post("/invite/accept", { token: newer, password: PASSWORD })).status, 422);
});

test("a new link for someone who already has a login resets their password and signs them out", async () => {
  const owner = await s.owner();
  const rita = await s.member(owner, "Receptionist");
  const token = (await owner.post(`/staff/${rita.staffId}/login-link`)).body.url.split("#")[1];
  assert.ok((await rita.get("/session")).body.user, "the old password works until the link is used");
  assert.equal((await s.client().post("/invite/accept", { token, password: "a brand new secret" })).status, 200);
  assert.equal((await rita.get("/session")).body.user, null);
  assert.equal((await s.client().post("/login", { email: rita.email, password: PASSWORD })).status, 401);
});

test("only admins can create login links", async () => {
  const owner = await s.owner();
  const manager = await s.member(owner, "Manager");
  assert.equal((await manager.post(`/staff/${manager.staffId}/login-link`)).status, 403);
});

test("an email that already belongs to another clinic can't be invited", async () => {
  await s.owner("taken@clinic.example", "Other Clinic");
  const owner = await s.owner();
  await owner.must("saveStaff", staff({ email: "taken@clinic.example" }));
  const id = (await owner.db()).staff.find((x) => x.email === "taken@clinic.example")!.id;
  const r = await owner.post(`/staff/${id}/login-link`);
  assert.equal(r.status, 422);
  assert.match(r.body.error, /already/);
});

test("deactivating someone cuts off their access immediately", async () => {
  const owner = await s.owner();
  const rita = await s.member(owner, "Receptionist");
  await owner.must("setStaffStatus", rita.staffId, "Inactive");
  assert.equal((await rita.get("/session")).body.user, null);
  assert.equal((await rita.run("addLeadNote", "LD-0001", "x")).status, 401);
  assert.equal((await rita.post("/login", { email: rita.email, password: PASSWORD })).status, 401);
});

test("staff with a login are marked, so an admin can see who has access", async () => {
  const owner = await s.owner();
  const rita = await s.member(owner, "Receptionist");
  await owner.must("saveStaff", staff({ email: "nologin@clinic.example" }));
  const { logins } = (await owner.get("/session")).body.data;
  assert.equal(logins.length, 2);
  assert.ok(logins.includes(rita.staffId));
});
