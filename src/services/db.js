// Mock backend — typed entities + service methods over localStorage.
// Key: clinicflow_mock_db_v1. Replace this module with a real API later.
import { seedDB } from "../data/seed.js";

export const DB_KEY = "clinicflow_mock_db_v1";

function clone(x) { return JSON.parse(JSON.stringify(x)); }
function uid(prefix) { return prefix + Math.random().toString(36).slice(2, 8); }

let cache = null;
let listeners = new Set();

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach(fn => fn()); }

export function loadDB() {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) { const parsed = JSON.parse(raw); if (parsed && parsed.version === 1) { cache = parsed; return cache; } }
  } catch (e) { console.warn("DB load failed, reseeding", e); }
  cache = clone(seedDB);
  persist();
  return cache;
}
export function persist() { try { localStorage.setItem(DB_KEY, JSON.stringify(cache)); } catch(e){ console.error(e);} emit(); }
export function getDB() { return loadDB(); }
export function cloneDB() { return clone(loadDB()); }
export function resetDB() { cache = clone(seedDB); persist(); return cache; }

export function invoiceTotal(inv) {
  const sub = (inv.items||[]).reduce((s,i)=> s + (Number(i.qty)||0)*(Number(i.price)||0), 0);
  const taxAmt = sub * ((Number(inv.tax)||0)/100);
  return sub + taxAmt - (Number(inv.discount)||0);
}
export function invoicePaid(db, invoiceId) {
  return (db.payments||[]).filter(p=>p.invoiceId===invoiceId).reduce((s,p)=>s+(Number(p.amount)||0),0);
}
export function invoiceBalance(db, inv) { return Math.max(0, invoiceTotal(inv) - invoicePaid(db, inv.id)); }
export function refreshInvoiceStatus(db, inv) {
  const total = invoiceTotal(inv), paid = invoicePaid(db, inv.id);
  if (paid >= total && total > 0) inv.status = "Paid";
  else if (paid > 0) inv.status = "Partial";
  else if (inv.dueDate && inv.dueDate < new Date().toISOString().slice(0,10)) inv.status = "Overdue";
  else if (inv.status === "Overdue" && inv.dueDate >= new Date().toISOString().slice(0,10)) inv.status = "Unpaid";
  return inv;
}
export function logActivity(db, text, type="info") {
  db.activity = db.activity || [];
  db.activity.unshift({ id: uid("act"), text, time: new Date().toISOString(), type });
  db.activity = db.activity.slice(0, 60);
}

// ---- Generic CRUD with validation ----
function validatePatient(p) {
  const errs = {};
  if (!p.name || !p.name.trim()) errs.name = "Name is required";
  if (!p.phone || !p.phone.trim()) errs.phone = "Phone is required";
  if (p.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) errs.email = "Invalid email";
  if (p.age !== "" && p.age != null && (isNaN(Number(p.age)) || Number(p.age) < 0 || Number(p.age) > 120)) errs.age = "Age must be 0–120";
  return errs;
}
function validateDoctor(d) {
  const errs = {};
  if (!d.name || !d.name.trim()) errs.name = "Name is required";
  if (!d.specialty || !d.specialty.trim()) errs.specialty = "Specialty/role detail is required";
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errs.email = "Invalid email";
  return errs;
}
function validateAppointment(db, a) {
  const errs = {};
  if (!a.patientId || !db.patients.find(p=>p.id===a.patientId)) errs.patientId = "Select a valid patient";
  if (!a.doctorId || !db.doctors.find(d=>d.id===a.doctorId)) errs.doctorId = "Select a valid staff member";
  if (!a.date) errs.date = "Date is required";
  if (!a.time) errs.time = "Time is required";
  if (a.duration && (isNaN(Number(a.duration)) || Number(a.duration) <= 0)) errs.duration = "Duration must be positive";
  // double-booking check (same doctor, same date+time, active statuses)
  if (!errs.date && !errs.time && a.doctorId) {
    const clash = db.appointments.find(x => x.id !== a.id && x.doctorId===a.doctorId && x.date===a.date && x.time===a.time && ["Scheduled","Confirmed"].includes(x.status));
    if (clash) errs.time = "This staff member already has an appointment at that time";
  }
  return errs;
}
function validateInvoice(inv) {
  const errs = {};
  if (!inv.patientId) errs.patientId = "Select a patient";
  if (!inv.items || inv.items.length===0) errs.items = "Add at least one item";
  (inv.items||[]).forEach((it,i)=>{ if(!it.desc) errs[`item${i}`]="Description required"; if(Number(it.price)<0) errs[`item${i}`]="Price cannot be negative"; });
  return errs;
}
function validateExpense(e) {
  const errs = {};
  if (!e.description || !e.description.trim()) errs.description = "Description required";
  if (e.amount == null || isNaN(Number(e.amount)) || Number(e.amount) <= 0) errs.amount = "Amount must be greater than 0";
  if (!e.date) errs.date = "Date required";
  return errs;
}

export const api = {
  // Patients
  listPatients: () => loadDB().patients,
  createPatient: (data) => {
    const db = loadDB(); const errs = validatePatient(data); if (Object.keys(errs).length) throw { errors: errs };
    const p = { ...data, id: uid("p"), age: Number(data.age)||0, status: data.status||"Active", createdAt: new Date().toISOString() };
    db.patients.unshift(p); logActivity(db, `Patient created — ${p.name}`, "patient"); persist(); return p;
  },
  updatePatient: (id, data) => {
    const db = loadDB(); const errs = validatePatient(data); if (Object.keys(errs).length) throw { errors: errs };
    const i = db.patients.findIndex(p=>p.id===id); if (i<0) throw { message:"Patient not found" };
    db.patients[i] = { ...db.patients[i], ...data, age: Number(data.age)||0 }; logActivity(db, `Patient updated — ${data.name}`, "patient"); persist(); return db.patients[i];
  },
  deletePatient: (id) => {
    const db = loadDB();
    const hasAppt = db.appointments.some(a=>a.patientId===id);
    if (hasAppt) throw { message: "Cannot delete: patient has appointments. Cancel or reassign them first." };
    db.patients = db.patients.filter(p=>p.id!==id);
    db.invoices = db.invoices.filter(i=>i.patientId!==id);
    db.treatments = db.treatments.filter(t=>t.patientId!==id);
    logActivity(db, "Patient deleted", "patient"); persist();
  },
  // Doctors
  listDoctors: () => loadDB().doctors,
  createDoctor: (data) => {
    const db = loadDB(); const errs = validateDoctor(data); if (Object.keys(errs).length) throw { errors: errs };
    const d = { ...data, id: uid("dr"), status: data.status||"Available", color: data.color||"#0F766E" };
    db.doctors.unshift(d); logActivity(db, `Staff added — ${d.name}`, "staff"); persist(); return d;
  },
  updateDoctor: (id, data) => {
    const db = loadDB(); const errs = validateDoctor(data); if (Object.keys(errs).length) throw { errors: errs };
    const i = db.doctors.findIndex(d=>d.id===id); if (i<0) throw { message:"Staff not found" };
    db.doctors[i] = { ...db.doctors[i], ...data }; logActivity(db, `Staff updated — ${data.name}`, "staff"); persist(); return db.doctors[i];
  },
  deleteDoctor: (id) => {
    const db = loadDB();
    if (db.appointments.some(a=>a.doctorId===id && ["Scheduled","Confirmed"].includes(a.status))) throw { message: "Cannot delete: staff has upcoming appointments." };
    db.doctors = db.doctors.filter(d=>d.id!==id); logActivity(db, "Staff removed", "staff"); persist();
  },
  // Appointments
  listAppointments: () => loadDB().appointments,
  createAppointment: (data) => {
    const db = loadDB(); const errs = validateAppointment(db, data); if (Object.keys(errs).length) throw { errors: errs };
    const a = { ...data, id: uid("a"), status: data.status||"Scheduled", duration: Number(data.duration)||30, reminderSent:false };
    db.appointments.unshift(a); logActivity(db, `Appointment booked — ${a.date} ${a.time}`, "appointment"); persist(); return a;
  },
  updateAppointment: (id, data) => {
    const db = loadDB(); const errs = validateAppointment(db, { ...data, id }); if (Object.keys(errs).length) throw { errors: errs };
    const i = db.appointments.findIndex(a=>a.id===id); if (i<0) throw { message:"Appointment not found" };
    db.appointments[i] = { ...db.appointments[i], ...data, duration: Number(data.duration)||30 }; logActivity(db, `Appointment updated — ${data.date} ${data.time}`, "appointment"); persist(); return db.appointments[i];
  },
  setAppointmentStatus: (id, status) => {
    const db = loadDB(); const a = db.appointments.find(x=>x.id===id); if (!a) throw { message:"Not found" };
    a.status = status; if (status==="Confirmed") a.reminderSent = true;
    logActivity(db, `Appointment ${status.toLowerCase()} — ${a.date} ${a.time}`, "appointment"); persist(); return a;
  },
  deleteAppointment: (id) => { const db=loadDB(); db.appointments=db.appointments.filter(a=>a.id!==id); logActivity(db,"Appointment deleted","appointment"); persist(); },
  markReminderSent: (id) => { const db=loadDB(); const a=db.appointments.find(x=>x.id===id); if(!a) throw {message:"Not found"}; a.reminderSent=true; logActivity(db,`Reminder sent (Demo/Mock) — ${a.date} ${a.time}`,"appointment"); persist(); return a; },
  // Services
  createService: (data) => { const db=loadDB(); const s={...data,id:uid("s"),price:Number(data.price)||0,duration:Number(data.duration)||30,active:data.active!==false}; db.services.unshift(s); persist(); return s; },
  updateService: (id,data) => { const db=loadDB(); const i=db.services.findIndex(s=>s.id===id); if(i<0) throw {message:"Not found"}; db.services[i]={...db.services[i],...data,price:Number(data.price)||0,duration:Number(data.duration)||30}; persist(); return db.services[i]; },
  deleteService: (id) => { const db=loadDB(); db.services=db.services.filter(s=>s.id!==id); persist(); },
  // Treatments
  createTreatment: (data) => { const db=loadDB(); if(!data.patientId) throw {message:"Select a patient"}; const t={...data,id:uid("t")}; db.treatments.unshift(t); logActivity(db,"Treatment record added","clinical"); persist(); return t; },
  deleteTreatment: (id) => { const db=loadDB(); db.treatments=db.treatments.filter(t=>t.id!==id); persist(); },
  // Invoices / Payments
  createInvoice: (data) => {
    const db=loadDB(); const errs=validateInvoice(data); if(Object.keys(errs).length) throw {errors:errs};
    const inv={...data,id:uid("inv"),tax:Number(data.tax)||0,discount:Number(data.discount)||0,status:"Unpaid"};
    db.invoices.unshift(inv); refreshInvoiceStatus(db,inv); logActivity(db,"Invoice created","finance"); persist(); return inv;
  },
  updateInvoice: (id,data) => {
    const db=loadDB(); const errs=validateInvoice(data); if(Object.keys(errs).length) throw {errors:errs};
    const i=db.invoices.findIndex(x=>x.id===id); if(i<0) throw {message:"Not found"};
    db.invoices[i]={...db.invoices[i],...data,tax:Number(data.tax)||0,discount:Number(data.discount)||0};
    refreshInvoiceStatus(db,db.invoices[i]); persist(); return db.invoices[i];
  },
  deleteInvoice: (id) => { const db=loadDB(); db.invoices=db.invoices.filter(i=>i.id!==id); db.payments=db.payments.filter(p=>p.invoiceId!==id); persist(); },
  recordPayment: (data) => {
    const db=loadDB(); const inv=db.invoices.find(i=>i.id===data.invoiceId); if(!inv) throw {message:"Invoice not found"};
    if(!data.amount || Number(data.amount)<=0) throw {message:"Amount must be greater than 0"};
    const bal=invoiceBalance(db,inv);
    if(Number(data.amount) > bal + 0.001) throw {message:`Payment exceeds balance (PKR ${bal.toLocaleString()})`};
    const p={...data,id:uid("pay"),amount:Number(data.amount),date:data.date||new Date().toISOString().slice(0,10),reference:data.reference||("TXN-"+Math.floor(1000+Math.random()*9000))};
    db.payments.unshift(p); refreshInvoiceStatus(db,inv); logActivity(db,`Payment PKR ${p.amount.toLocaleString()} recorded`,"finance"); persist(); return p;
  },
  // Expenses
  createExpense: (data) => { const db=loadDB(); const errs=validateExpense(data); if(Object.keys(errs).length) throw {errors:errs}; const e={...data,id:uid("e"),amount:Number(data.amount),status:data.status||"Pending"}; db.expenses.unshift(e); logActivity(db,`Expense PKR ${e.amount.toLocaleString()} recorded`,"finance"); persist(); return e; },
  updateExpense: (id,data) => { const db=loadDB(); const errs=validateExpense(data); if(Object.keys(errs).length) throw {errors:errs}; const i=db.expenses.findIndex(x=>x.id===id); if(i<0) throw {message:"Not found"}; db.expenses[i]={...db.expenses[i],...data,amount:Number(data.amount)}; persist(); return db.expenses[i]; },
  deleteExpense: (id) => { const db=loadDB(); db.expenses=db.expenses.filter(e=>e.id!==id); persist(); },
  // Leads
  updateLead: (id,data) => { const db=loadDB(); const i=db.leads.findIndex(l=>l.id===id); if(i<0) throw {message:"Lead not found"}; db.leads[i]={...db.leads[i],...data}; logActivity(db,`Lead updated — ${db.leads[i].name}`,"lead"); persist(); return db.leads[i]; },
  deleteLead: (id) => { const db=loadDB(); db.leads=db.leads.filter(l=>l.id!==id); persist(); },
  convertLead: (leadId, mode) => {
    const db=loadDB(); const lead=db.leads.find(l=>l.id===leadId); if(!lead) throw {message:"Lead not found"};
    if (lead.status==="Converted") throw {message:"Lead already converted"};
    // create patient from lead
    const patient = { id: uid("p"), name: lead.name, age: 0, gender: "—", phone: lead.phone||"", email: lead.email||"", address:"", bloodGroup:"—", allergies:"", conditions:[], status:"Active", notes:`Converted from Instagram lead ${lead.instagramHandle}. Interest: ${lead.interest}.`, createdAt: new Date().toISOString() };
    db.patients.unshift(patient);
    lead.convertedPatientId = patient.id; lead.status = "Converted"; lead.followUpStatus = "Converted";
    if (mode === "appointment") {
      const appt = { id: uid("a"), patientId: patient.id, doctorId: lead.assignedTo || db.doctors[0].id, date: new Date().toISOString().slice(0,10), time:"10:00", duration:30, type:"Consultation", status:"Scheduled", reason: lead.interest||"Initial consultation", notes:`Booked from Instagram lead ${lead.instagramHandle}`, reminderSent:false };
      db.appointments.unshift(appt);
      logActivity(db, `Lead converted + appointment booked — ${lead.name}`, "lead");
      persist(); return { patient, appointment: appt };
    }
    logActivity(db, `Lead converted to patient — ${lead.name}`, "lead"); persist(); return { patient };
  },
  // Integration (Zernio) — mock adapter, clearly labeled Demo/Mock
  zernioConnect: (apiKey, account) => {
    const db=loadDB();
    if (!apiKey || apiKey.trim().length < 8) throw { message: "Enter a valid Zernio API key (at least 8 characters). Demo mode accepts any key of 8+ characters." };
    if (!account) throw { message: "Select an Instagram account to connect." };
    // MOCK response — no real network call
    db.integration.zernio = { ...db.integration.zernio, apiKey: apiKey.trim(), connected: true, account, lastSync: new Date().toISOString(), status: "Connected (Demo/Mock)" };
    logActivity(db, "Zernio integration connected (Demo/Mock)", "lead"); persist(); return db.integration.zernio;
  },
  zernioDisconnect: () => { const db=loadDB(); db.integration.zernio={...db.integration.zernio, connected:false, status:"Not connected", lastSync:null}; persist(); return db.integration.zernio; },
  zernioSync: () => {
    const db=loadDB(); if(!db.integration.zernio.connected) throw {message:"Not connected — connect Zernio first."};
    db.integration.zernio.lastSync = new Date().toISOString();
    logActivity(db, "Zernio sync completed (Demo/Mock) — 0 new leads", "lead"); persist(); return db.integration.zernio;
  },
  updateSettings: (patch) => { const db=loadDB(); db.clinic={...db.clinic,...patch}; persist(); return db.clinic; },
  updateZernioSettings: (patch) => { const db=loadDB(); db.integration.zernio={...db.integration.zernio,...patch}; persist(); return db.integration.zernio; },
};

// Helpers
export function fmtPKR(n) { return "PKR " + Number(n||0).toLocaleString(); }
export function fmtDate(iso) { if(!iso) return "—"; try { return new Date(iso).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}); } catch { return iso; } }
export function todayISO() { return new Date().toISOString().slice(0,10); }
export function initials(name) { return (name||"?").split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase(); }
