import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { changeFor, commandNames } from "../src/services/clinic/kernel";
import { DEMO_ONLY, RULES } from "../src/services/clinic/permissions";
import { SCHEMAS } from "../server/schemas";
import { appointment, doctor, expense, patient, record, setup, staff, today, type Client } from "./helpers";

let s: ReturnType<typeof setup>;
let owner: Client;
let ids: { mine: string; other: string; drMine: string; drOther: string; aMine: string; aOther: string };

beforeEach(async () => {
  s = setup();
  owner = await s.owner();
  const drMine = (await owner.must("saveDoctor", doctor({ email: "doctor@clinic.example" }))).id;
  const drOther = (await owner.must("saveDoctor", doctor({ name: "Dr. Other", email: "other.dr@clinic.example" }))).id;
  const mine = (await owner.must("createPatient", patient({ doctorId: drMine }))).id;
  const other = (await owner.must("createPatient", patient({ name: "Bilal Sample", phone: "0300 5550101", doctorId: drOther }))).id;
  const aMine = (await owner.must("createAppointment", appointment(mine, drMine))).id;
  const aOther = (await owner.must("createAppointment", appointment(other, drOther))).id;
  await owner.must("saveRecord", record(mine, drMine));
  await owner.must("saveRecord", record(other, drOther));
  await owner.must("saveExpense", expense());
  await owner.must("savePayment", { patientId: mine, appointmentId: aMine, amount: 100, method: "Cash", date: today(), notes: "" });
  await owner.must("createLead", { name: "Lead", username: "lead.one", inquiry: "Hello", phone: "", source: "Campaign" });
  ids = { mine, other, drMine, drOther, aMine, aOther };
});
afterEach(() => s.cleanup());

const refused = async (c: Client, name: string, ...args: unknown[]) => assert.equal((await c.run(name, ...args)).status, 403, `${name} should be refused`);
const payment = () => ({ patientId: ids.mine, appointmentId: ids.aMine, amount: 100, method: "Cash", date: today(), notes: "" });

test("every command has an access rule and an input check, or is demo only", () => {
  const names = commandNames();
  assert.ok(names.length > 30);
  assert.throws(() => changeFor("nope", []));
  for (const name of names) {
    if (DEMO_ONLY.includes(name)) assert.ok(!(name in RULES) && !(name in SCHEMAS), name);
    else assert.ok(name in RULES && name in SCHEMAS, name);
  }
});

test("a receptionist runs the front desk but sees no medical records, expenses or staff controls", async () => {
  const c = await s.member(owner, "Receptionist");
  const db = await c.db();
  assert.equal(db.patients.length, 2);
  assert.equal(db.appointments.length, 2);
  assert.equal(db.payments.length, 1);
  assert.equal(db.leads.length, 1);
  assert.deepEqual([db.records, db.expenses], [[], []]);
  assert.ok(db.staff.every((x) => !x.phone && !x.email), "names only, for assigning leads");
  await c.must("createPatient", patient({ name: "Celia Sample", phone: "0300 5550102" }));
  await c.must("savePayment", payment());
  await refused(c, "saveRecord", record(ids.mine, ids.drMine));
  await refused(c, "saveExpense", expense());
  await refused(c, "saveStaff", staff());
  await refused(c, "saveDoctor", doctor({ email: "new@clinic.example" }));
  await refused(c, "saveSettings", "clinic", (await owner.db()).settings.clinic);
  await refused(c, "deletePayment", "TXN-0001");
});

test("finance staff see money, not health details", async () => {
  const c = await s.member(owner, "Finance Staff");
  const db = await c.db();
  assert.equal(db.expenses.length, 1);
  assert.equal(db.payments.length, 1);
  assert.ok(db.patients.length === 2 && db.patients.every((p) => p.name && !p.medicalHistory && !p.allergies && !p.conditions && !p.notes && !p.dob));
  assert.ok(db.appointments.every((a) => a.fee && !a.reason && !a.notes));
  assert.deepEqual([db.records, db.notes, db.leads], [[], [], []]);
  await c.must("saveExpense", expense({ name: "Rent" }));
  await c.must("savePayment", payment());
  await refused(c, "updatePatient", ids.mine, patient());
  await refused(c, "createAppointment", appointment(ids.mine, ids.drMine, { time: "12:00" }));
});

test("a doctor sees and changes only their own schedule and patients", async () => {
  const c = await s.member(owner, "Doctor", "doctor@clinic.example");
  const db = await c.db();
  assert.deepEqual(db.patients.map((p) => p.id), [ids.mine]);
  assert.deepEqual(db.appointments.map((a) => a.id), [ids.aMine]);
  assert.deepEqual(db.records.map((r) => r.patientId), [ids.mine]);
  assert.deepEqual([db.payments, db.expenses, db.leads, db.notifications], [[], [], [], []]);

  await c.must("saveRecord", record(ids.mine, ids.drMine));
  await c.must("addNote", ids.mine, "Reviewed");
  await c.must("setAppointmentStatus", ids.aMine, "Confirmed");
  await refused(c, "saveRecord", record(ids.other, ids.drMine));
  await refused(c, "saveRecord", record(ids.mine, ids.drOther));
  await refused(c, "saveRecord", record(ids.mine, ids.drMine), "REC-0002");
  await refused(c, "deleteRecord", "REC-0002");
  await refused(c, "addNote", ids.other, "Hello");
  await refused(c, "setAppointmentStatus", ids.aOther, "Cancelled");
  await refused(c, "createAppointment", appointment(ids.mine, ids.drOther, { time: "12:00" }));
  await refused(c, "createAppointment", appointment(ids.other, ids.drMine, { time: "12:00" }));
  await refused(c, "updateAppointment", ids.aMine, appointment(ids.mine, ids.drOther));
  await refused(c, "createPatient", patient({ name: "New", phone: "0300 5550109" }));
  await refused(c, "updatePatient", ids.other, patient());
  await refused(c, "updatePatient", ids.mine, patient({ doctorId: ids.drOther }));
  await refused(c, "savePayment", payment());
});

test("a doctor login without a matching doctor profile sees no patients", async () => {
  const c = await s.member(owner, "Doctor", "unlinked@clinic.example");
  const db = await c.db();
  assert.deepEqual([db.patients, db.appointments, db.records], [[], [], []]);
});

test("a manager can't give themselves or others more power", async () => {
  const c = await s.member(owner, "Manager");
  const db = await c.db();
  const boss = db.staff.find((x) => x.role === "Clinic Admin")!;
  const me = db.staff.find((x) => x.role === "Manager")!;
  await refused(c, "saveStaff", { ...staff(me), role: "Clinic Admin" }, me.id);
  await refused(c, "saveStaff", staff({ role: "Clinic Admin", email: "x@clinic.example" }));
  await refused(c, "setStaffStatus", boss.id, "Inactive");
  await refused(c, "saveStaff", { ...staff(boss), phone: "0300 5550999", email: "hijack@clinic.example" }, boss.id);
  await refused(c, "saveSettings", "clinic", db.settings.clinic);
  assert.deepEqual(db.records, []);
  await c.must("saveStaff", staff({ email: "front@clinic.example" }));
});

test("a manager can't change the email someone signs in with", async () => {
  const rita = await s.member(owner, "Receptionist");
  const c = await s.member(owner, "Manager");
  const row = (await c.db()).staff.find((x) => x.id === rita.staffId)!;
  await refused(c, "saveStaff", { ...staff(row), email: "hijack@clinic.example" }, rita.staffId);
});

test("when an admin changes a staff email, the login email changes with it", async () => {
  const rita = await s.member(owner, "Receptionist");
  const row = (await owner.db()).staff.find((x) => x.id === rita.staffId)!;
  await owner.must("saveStaff", { ...staff(row), email: "rita.new@clinic.example" }, rita.staffId);
  assert.equal((await rita.get("/session")).body.user.email, "rita.new@clinic.example");
  await s.owner("taken@clinic.example", "Other");
  assert.equal((await owner.run("saveStaff", { ...staff(row), email: "taken@clinic.example" }, rita.staffId)).status, 422);
});

test("admins can't lock themselves out", async () => {
  const me = (await owner.db()).staff[0];
  assert.equal((await owner.run("setStaffStatus", me.id, "Inactive")).status, 422);
  assert.equal((await owner.run("saveStaff", { ...staff(me), phone: "0300 5550999", role: "Manager" }, me.id)).status, 422);
});

test("a role change applies to the very next request", async () => {
  const rita = await s.member(owner, "Receptionist");
  const row = (await owner.db()).staff.find((x) => x.id === rita.staffId)!;
  await owner.must("saveStaff", { ...staff(row), role: "Finance Staff" }, rita.staffId);
  assert.equal((await rita.db()).expenses.length, 1);
  await refused(rita, "createPatient", patient({ name: "New", phone: "0300 5550109" }));
});
