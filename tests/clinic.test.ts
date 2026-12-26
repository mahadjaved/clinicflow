import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { appointment, doctor, expense, patient, setup, staff, today, type Client } from "./helpers";

let s: ReturnType<typeof setup>;
beforeEach(() => void (s = setup()));
afterEach(() => s.cleanup());

async function booked(c: Client) {
  const p = await c.must("createPatient", patient());
  const d = await c.must("saveDoctor", doctor());
  const a = await c.must("createAppointment", appointment(p.id, d.id));
  return { p, d, a };
}

test("nothing is available without signing in", async () => {
  const c = s.client();
  assert.equal((await c.get("/session")).body.data, undefined);
  assert.equal((await c.get("/data")).status, 401);
  assert.equal((await c.run("createPatient", patient())).status, 401);
});

test("changes are kept when the server restarts, in the same order", async () => {
  const c = await s.owner();
  const { p, a } = await booked(c);
  for (const username of ["first", "second", "third"]) await c.must("createLead", { name: username, username, inquiry: "Hello", phone: "", source: "Campaign" });
  const before = await c.db();
  s.restart();
  const again = s.client();
  again.cookie = c.cookie;
  const after = await again.db();
  assert.deepEqual(after, before);
  assert.equal(after.patients[0].id, p.id);
  assert.equal(after.appointments[0].id, a.id);
  assert.deepEqual(after.leads.map((l) => l.name), ["third", "second", "first"]);
});

test("each clinic sees and changes only its own data", async () => {
  const one = await s.owner("one@clinic.example", "One");
  const two = await s.owner("two@clinic.example", "Two");
  const p = await one.must("createPatient", patient());
  assert.equal((await two.db()).patients.length, 0);
  assert.equal((await two.run("updatePatient", p.id, patient({ name: "Changed Name" }))).status, 422);
  assert.equal((await one.db()).patients[0].name, "Ayla Sample");
});

test("two people booking the same slot at once: only one succeeds", async () => {
  const c = await s.owner();
  const d = await c.must("saveDoctor", doctor());
  const p1 = await c.must("createPatient", patient());
  const p2 = await c.must("createPatient", patient({ name: "Bilal Sample", phone: "0300 5550101" }));
  const replies = await Promise.all([p1, p2].map((p) => c.run("createAppointment", appointment(p.id, d.id))));
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 422]);
  assert.match(replies.find((r) => r.status === 422)!.body.error, /already booked/);
  assert.equal((await c.db()).appointments.length, 1);
});

test("a refused change saves nothing", async () => {
  const c = await s.owner();
  const { p, a } = await booked(c);
  const before = await c.db();
  const r = await c.run("savePayment", { patientId: p.id, appointmentId: a.id, amount: 999999, method: "Cash", date: today(), notes: "" });
  assert.equal(r.status, 422);
  assert.match(r.body.error, /remains on this appointment/);
  assert.deepEqual(await c.db(), before);
});

test("unexpected fields and values are not stored", async () => {
  const c = await s.owner();
  const p = await c.must("createPatient", { ...patient(), id: "PT-9999", isAdmin: true });
  assert.equal(p.id, "PT-0001");
  assert.ok(!("isAdmin" in p));
  await c.must("updatePatient", p.id, { ...patient({ address: "New street" }), id: "PT-7777" });
  assert.deepEqual((await c.db()).patients.map((x) => [x.id, x.address]), [["PT-0001", "New street"]]);
  for (const bad of [patient({ gender: "Robot" as never }), { ...patient(), name: 5 }, { ...patient(), name: "x".repeat(5000) }, null]) {
    assert.equal((await c.run("createPatient", bad)).status, 400);
  }
  assert.equal((await c.run("saveDoctor", doctor({ photo: "data:image/svg+xml;base64,PHN2Zz4=" }))).status, 400);
  assert.equal((await c.run("setAppointmentStatus", "APT-0001", "Whatever")).status, 400);
  assert.equal((await c.send("POST", "/commands/createPatient", "{not json")).status, 400);
});

test("very large requests are refused", async () => {
  const c = await s.owner();
  assert.equal((await c.run("addLeadNote", "LD-0001", "x".repeat(3_000_000))).status, 413);
});

test("unknown and demo-only commands don't exist on the server", async () => {
  const c = await s.owner();
  for (const name of ["simulateInquiry", "resetDemoData", "constructor", "nope"]) assert.equal((await c.run(name)).status, 404, name);
});

test("another device can ask whether anything changed", async () => {
  const c = await s.owner();
  const { revision } = (await c.get("/session")).body.data;
  assert.equal((await c.get(`/data?since=${revision}`)).status, 204);
  await c.must("saveExpense", expense());
  const r = await c.get(`/data?since=${revision}`);
  assert.equal(r.status, 200);
  assert.ok(r.body.revision > revision);
  assert.equal(r.body.db.expenses.length, 1);
});

test("profile preferences and read notifications belong to the person, not the clinic", async () => {
  const owner = await s.owner();
  const rita = await s.member(owner, "Receptionist");
  await owner.must("createPatient", patient());
  const mine = (await owner.db()).settings.account;
  await owner.must("saveSettings", "account", { ...mine, name: "Olive Renamed", pageSize: 50, role: "Doctor", email: "other@clinic.example" });
  await owner.must("markNotificationsRead");

  const a = await owner.db();
  assert.deepEqual([a.settings.account.name, a.settings.account.pageSize, a.settings.account.role, a.settings.account.email], ["Olive Renamed", 50, "Clinic Admin", "owner@clinic.example"]);
  assert.ok(a.notifications.every((n) => n.read));
  const b = await rita.db();
  assert.deepEqual([b.settings.account.name, b.settings.account.pageSize], ["Receptionist Person", 10]);
  assert.ok(b.notifications.some((n) => !n.read));
  await owner.must("createPatient", patient({ name: "Bilal Sample", phone: "0300 5550101" }));
  assert.equal((await owner.db()).notifications.filter((n) => !n.read).length, 1);
});

test("onboarding saves the clinic and its first doctor", async () => {
  const c = await s.owner();
  const db = await c.db();
  assert.equal(db.onboarding.completed, false);
  const draft = {
    clinic: { name: "Green Clinic", type: "Dental", phone: "0300 5550000", email: "hello@clinic.example", address: "1 Sample Street" },
    doctor: { name: "Dr. Dana Sample", specialty: "Dentistry", fee: "2500", schedule: doctor().schedule },
    hours: { defaultDuration: 30, openTime: "08:00", closeTime: "20:00", workingDays: Array(7).fill(true) },
    doctorSkipped: false, instagram: "skipped",
  };
  await c.must("saveOnboarding", 3, draft);
  assert.equal((await c.db()).onboarding.step, 3);
  await c.must("finishOnboarding", draft);
  const after = await c.db();
  assert.equal(after.onboarding.completed, true);
  assert.equal(after.settings.clinic.type, "Dental");
  assert.equal(after.doctors[0].fee, 2500);
});

test("who changed what is recorded", async () => {
  const c = await s.owner();
  await c.must("createPatient", patient());
  const log = s.store().auditLog();
  assert.ok(log.some((x) => x.action === "createPatient" && x.target === "PT-0001" && x.email === "owner@clinic.example"));
});

test("staff emails stay unique inside a clinic", async () => {
  const c = await s.owner();
  assert.equal((await c.run("saveStaff", staff({ email: "owner@clinic.example" }))).status, 422);
});
