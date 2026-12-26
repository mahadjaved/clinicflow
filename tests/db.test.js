// Unit tests for the mock backend service layer (src/services/db.js).
// Run with: npm test  (node --test tests/)
// No browser needed: we stub localStorage before importing the module.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

// --- minimal localStorage stub (must exist before db.js import) ---
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
  clear: () => store.clear(),
};

const dbMod = await import("../src/services/db.js");
const { api, resetDB, loadDB, DB_KEY, invoiceTotal, invoicePaid, invoiceBalance } = dbMod;

function fresh() { store.clear(); resetDB(); }

beforeEach(fresh);

test("seeds expected collections and persists under clinicflow_mock_db_v1", () => {
  const db = loadDB();
  assert.ok(db.patients.length >= 10, "seed patients");
  assert.ok(db.doctors.length >= 5, "seed doctors");
  assert.ok(db.appointments.length >= 10, "seed appointments");
  assert.ok(db.invoices.length >= 5, "seed invoices");
  assert.ok(db.leads.length >= 5, "seed leads");
  assert.ok(store.has(DB_KEY), "persisted under key");
  assert.equal(DB_KEY, "clinicflow_mock_db_v1");
});

test("resetDB restores seed data after changes", () => {
  const before = loadDB().patients.length;
  api.createPatient({ name: "Temp Person", age: 30, gender: "Male", phone: "+92 300 0000000" });
  assert.equal(loadDB().patients.length, before + 1);
  resetDB();
  assert.equal(loadDB().patients.length, before);
});

test("patient CRUD + validation", () => {
  const p = api.createPatient({ name: "Test Patient", age: "44", gender: "Female", phone: "+92 311 1111111", email: "t@example.com", conditions: "Diabetes" });
  assert.ok(p.id, "has id");
  assert.equal(p.age, 44, "age coerced to number");
  assert.equal(p.status, "Active");

  assert.throws(() => api.createPatient({ name: "", phone: "x" }), e => !!(e.errors && e.errors.name), "requires name");
  assert.throws(() => api.createPatient({ name: "Bad Email", phone: "+92 1", email: "not-an-email" }), e => !!(e.errors && e.errors.email), "rejects bad email");

  api.updatePatient(p.id, { ...p, name: "Renamed Patient", phone: "+92 311 1111111" });
  assert.equal(loadDB().patients.find(x => x.id === p.id).name, "Renamed Patient");

  api.deletePatient(p.id);
  assert.ok(!loadDB().patients.find(x => x.id === p.id), "deleted");
});

test("patient with appointments cannot be deleted", () => {
  const db = loadDB();
  const withAppt = db.patients.find(p => db.appointments.some(a => a.patientId === p.id));
  assert.ok(withAppt, "seed has a patient with appointments");
  assert.throws(() => api.deletePatient(withAppt.id), e => /Cannot delete/.test(e.message));
});

test("appointment validation: requires existing patient & doctor, no double-booking", () => {
  const db = loadDB();
  const p = db.patients[0], d = db.doctors[0];
  const free = api.createAppointment({ patientId: p.id, doctorId: d.id, date: "2099-01-01", time: "11:00", duration: 30, type: "Consultation" });
  assert.ok(free.id);
  assert.throws(() => api.createAppointment({ patientId: "ghost", doctorId: d.id, date: "2099-01-02", time: "11:00" }), e => !!(e.errors && e.errors.patientId), "invalid patient rejected");
  assert.throws(() => api.createAppointment({ patientId: p.id, doctorId: "ghost", date: "2099-01-02", time: "11:00" }), e => !!(e.errors && e.errors.doctorId), "invalid doctor rejected");
  assert.throws(() => api.createAppointment({ patientId: db.patients[1].id, doctorId: d.id, date: "2099-01-01", time: "11:00" }), e => !!(e.errors && (e.errors.time || e.errors.patientId || e.errors.doctorId)), "double-booking rejected");
  api.setAppointmentStatus(free.id, "Cancelled");
  assert.equal(loadDB().appointments.find(a => a.id === free.id).status, "Cancelled");
});

test("invoice totals, payments and derived status", () => {
  const db = loadDB();
  const p = db.patients[0];
  const inv = api.createInvoice({
    patientId: p.id, date: "2099-02-01", dueDate: "2099-02-15", tax: 0, discount: 0,
    items: [{ desc: "Consultation", qty: 2, price: 1500 }, { desc: "Lab panel", qty: 1, price: 3000 }],
  });
  assert.equal(invoiceTotal(inv), 6000);
  assert.equal(inv.status, "Unpaid");

  const part = api.recordPayment({ invoiceId: inv.id, amount: 2000, method: "Cash", date: "2099-02-02" });
  assert.equal(invoicePaid(loadDB(), inv.id), 2000);
  let cur = loadDB().invoices.find(i => i.id === inv.id);
  assert.equal(invoiceBalance(loadDB(), cur), 4000);
  assert.equal(cur.status, "Partial");

  api.recordPayment({ invoiceId: inv.id, amount: 4000, method: "Card", date: "2099-02-03" });
  cur = loadDB().invoices.find(i => i.id === inv.id);
  assert.equal(cur.status, "Paid");
  assert.equal(invoiceBalance(loadDB(), cur), 0);

  assert.throws(() => api.recordPayment({ invoiceId: inv.id, amount: 100 }), e => /exceeds balance/i.test(e.message), "overpayment rejected");
  assert.throws(() => api.recordPayment({ invoiceId: "nope", amount: 100 }), e => /Invoice not found/.test(e.message));
  assert.equal(part.reference.startsWith("TXN-"), true, "auto reference");
});

test("deleting an invoice removes its payments", () => {
  const db = loadDB();
  const inv = api.createInvoice({ patientId: db.patients[0].id, date: "2099-03-01", items: [{ desc: "X", qty: 1, price: 500 }] });
  api.recordPayment({ invoiceId: inv.id, amount: 500 });
  assert.equal(loadDB().payments.filter(p => p.invoiceId === inv.id).length, 1);
  api.deleteInvoice(inv.id);
  assert.equal(loadDB().payments.filter(p => p.invoiceId === inv.id).length, 0);
});

test("expense CRUD + validation", () => {
  const e = api.createExpense({ category: "Utilities", description: "Electricity", amount: "12000", date: "2099-03-01" });
  assert.equal(e.amount, 12000);
  assert.throws(() => api.createExpense({ description: "", amount: -5 }), err => !!(err.errors && err.errors.description && err.errors.amount));
  api.updateExpense(e.id, { ...e, status: "Paid" });
  assert.equal(loadDB().expenses.find(x => x.id === e.id).status, "Paid");
  api.deleteExpense(e.id);
  assert.ok(!loadDB().expenses.find(x => x.id === e.id));
});

test("lead conversion creates patient (and appointment on request)", () => {
  const db = loadDB();
  const lead = db.leads.find(l => l.status !== "Converted");
  const r1 = api.convertLead(lead.id, "patient");
  assert.ok(loadDB().patients.find(p => p.id === r1.patient.id), "patient created");
  assert.equal(loadDB().leads.find(l => l.id === lead.id).status, "Converted");
  assert.throws(() => api.convertLead(lead.id, "patient"), e => /already converted/.test(e.message));

  const lead2 = loadDB().leads.find(l => l.status !== "Converted");
  const r2 = api.convertLead(lead2.id, "appointment");
  assert.ok(r2.appointment, "appointment created");
  assert.ok(loadDB().appointments.find(a => a.id === r2.appointment.id));
});

test("zernio integration is mock-only and validates input", () => {
  assert.throws(() => api.zernioConnect("short", "@a"), e => /API key/.test(e.message), "rejects short key");
  assert.throws(() => api.zernioConnect("zernio_valid_key", ""), e => /account/i.test(e.message), "requires account");
  const z = api.zernioConnect("zernio_valid_key", "@clinicflow.medical");
  assert.equal(z.connected, true);
  assert.match(z.status, /Demo\/Mock/, "status labeled Demo/Mock");
  const sync = api.zernioSync();
  assert.ok(sync.lastSync, "lastSync set");
  api.zernioDisconnect();
  assert.equal(loadDB().integration.zernio.connected, false);
  assert.throws(() => api.zernioSync(), e => /Not connected/.test(e.message));
});

test("data survives a simulated page reload (persistence round-trip)", () => {
  const created = api.createPatient({ name: "Persist Me", age: 20, gender: "Male", phone: "+92 322 2222222" });
  const parsed = JSON.parse(store.get(DB_KEY));
  assert.ok(parsed.patients.some(p => p.id === created.id), "written to localStorage JSON");
  assert.ok(parsed.version, "persisted DB carries a version marker");
});
