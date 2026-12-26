/** What each signed-in person receives, and which records they may touch. */
import { NOTIFIES, RULES, SEES } from "../src/services/clinic/permissions";
import type { Appointment, Database, MedicalRecord, Patient, Staff } from "../src/services/clinic/types";
import type { User } from "./store";

export class Forbidden extends Error {
  constructor(message = "Your role doesn’t allow this.") {
    super(message);
  }
}

export type Actor = { user: User; staff: Staff };

/** A doctor's login belongs to the doctor profile with the same email. */
const ownDoctorId = (db: Database, actor: Actor) => db.doctors.find((d) => d.email.toLowerCase() === actor.staff.email.toLowerCase())?.id ?? "";

function ownPatientIds(db: Database, doctorId: string) {
  if (!doctorId) return new Set<string>();
  return new Set([...db.patients.filter((p) => p.doctorId === doctorId).map((p) => p.id), ...db.appointments.filter((a) => a.doctorId === doctorId).map((a) => a.patientId)]);
}

const idNumber = (id: string) => Number(id.slice(id.lastIndexOf("-") + 1));

/** The clinic's data with this person's own profile and read notifications. */
export function personalise(db: Database, { user, staff }: Actor): Database {
  return {
    ...db,
    settings: { ...db.settings, account: { name: staff.name, email: user.email, role: staff.role, pageSize: user.pageSize, calendarView: user.calendarView } },
    notifications: db.notifications.map((n) => ({ ...n, read: idNumber(n.id) <= user.readTo })),
  };
}

/** Only what this person's role may see. Everything the browser gets passes through here. */
export function viewFor(clinic: Database, actor: Actor): Database {
  const role = actor.staff.role;
  const db = personalise(clinic, actor);
  const sees = (what: keyof typeof SEES) => SEES[what].includes(role);
  const view: Database = {
    ...db,
    counters: {},
    records: sees("records") ? db.records : [],
    notes: sees("notes") ? db.notes : [],
    leads: sees("leads") ? db.leads : [],
    activity: sees("leads") ? db.activity : [],
    payments: sees("payments") ? db.payments : [],
    expenses: sees("expenses") ? db.expenses : [],
    staff: sees("staffDetails") ? db.staff : db.staff.map((s) => ({ ...s, email: "", phone: "", joinDate: "", department: "" })),
    notifications: db.notifications.filter((n) => NOTIFIES[n.kind].includes(role)),
    onboarding: role === "Clinic Admin" ? db.onboarding : { ...db.onboarding, draft: null },
  };
  if (role === "Doctor") {
    const doctorId = ownDoctorId(db, actor);
    const patients = ownPatientIds(db, doctorId);
    view.patients = db.patients.filter((p) => patients.has(p.id));
    view.appointments = db.appointments.filter((a) => a.doctorId === doctorId);
    view.records = db.records.filter((r) => patients.has(r.patientId));
    view.notes = db.notes.filter((n) => patients.has(n.patientId));
  }
  if (role === "Finance Staff") {
    view.patients = db.patients.map((p) => ({ ...p, dob: "", address: "", medicalHistory: "", allergies: "", conditions: "", notes: "" }));
    view.appointments = db.appointments.map((a) => ({ ...a, reason: "", notes: "" }));
  }
  return view;
}

/** Refuses commands this person may not run on these records. Runs inside the same transaction as the change. */
export function authorise(db: Database, actor: Actor, name: string, args: unknown[], hasLogin: (staffId: string) => boolean) {
  const role = actor.staff.role;
  if (!RULES[name]?.includes(role)) throw new Forbidden();
  if (name === "saveSettings" && args[0] !== "account" && role !== "Clinic Admin") throw new Forbidden();
  if (name === "saveStaff" || name === "setStaffStatus") staffRules(db, actor, name, args, hasLogin);
  if (role === "Doctor") doctorRules(db, actor, name, args);
}

function staffRules(db: Database, actor: Actor, name: string, args: unknown[], hasLogin: (staffId: string) => boolean) {
  const input = name === "saveStaff" ? (args[0] as Omit<Staff, "id">) : undefined;
  const id = (name === "saveStaff" ? args[1] : args[0]) as string | undefined;
  const target = db.staff.find((s) => s.id === id);
  const role = input?.role ?? target?.role;
  const status = input?.status ?? (args[1] as Staff["status"]);

  if (actor.staff.role !== "Clinic Admin") {
    if (role === "Clinic Admin" || target?.role === "Clinic Admin") throw new Forbidden("Only a clinic admin can do this.");
    if (target && role !== target.role) throw new Forbidden("Only a clinic admin can change someone’s role.");
    if (target && input && input.email.toLowerCase() !== target.email.toLowerCase() && hasLogin(target.id)) throw new Forbidden("Only a clinic admin can change the email someone signs in with.");
  }
  // Every clinic therefore always keeps at least one active admin.
  if (id === actor.staff.id && (role !== actor.staff.role || status !== "Active")) throw new Error("You can’t remove your own access. Ask another admin to do it.");
}

function doctorRules(db: Database, actor: Actor, name: string, args: unknown[]) {
  const doctorId = ownDoctorId(db, actor);
  const patients = ownPatientIds(db, doctorId);
  const need = (ok: unknown) => {
    if (!ok) throw new Forbidden("You can only change your own schedule and patients.");
  };
  const appointment = (id: unknown) => db.appointments.find((a) => a.id === id);
  const record = (id: unknown) => db.records.find((r) => r.id === id);
  const owns = (row?: { doctorId: string }) => !!doctorId && row?.doctorId === doctorId;

  switch (name) {
    case "createAppointment": {
      const input = args[0] as Appointment;
      return need(owns(input) && patients.has(input.patientId));
    }
    case "updateAppointment":
      return need(owns(appointment(args[0])) && owns(args[1] as Appointment));
    case "setAppointmentStatus":
      return need(owns(appointment(args[0])));
    case "saveRecord": {
      const input = args[0] as MedicalRecord;
      return need(owns(input) && patients.has(input.patientId) && (!args[1] || owns(record(args[1]))));
    }
    case "deleteRecord":
      return need(owns(record(args[0])));
    case "addNote":
      return need(patients.has(args[0] as string));
    case "deleteNote":
      return need(patients.has(db.notes.find((n) => n.id === args[0])?.patientId ?? ""));
    case "updatePatient":
      return need(patients.has(args[0] as string) && (args[1] as Patient).doctorId === db.patients.find((p) => p.id === args[0])?.doctorId);
  }
}
