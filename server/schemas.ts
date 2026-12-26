/**
 * Checks the shape of everything a browser sends, before any clinic rule runs.
 * Objects are rebuilt field by field, so unknown fields are dropped.
 */
import {
  APPOINTMENT_STATUSES, APPOINTMENT_TYPES, CLINIC_TYPES, CURRENCIES, DOCTOR_STATUSES, EXPENSE_CATEGORIES, GENDERS, LEAD_SOURCES, LEAD_STATUSES,
  PATIENT_SOURCES, PATIENT_STATUSES, PAYMENT_METHODS, STAFF_ROLES, TIMEZONES,
} from "../src/services/clinic/types";

export class BadInput extends Error {}
type Check<T = unknown> = (value: unknown, at: string) => T;

const fail = (at: string): never => {
  throw new BadInput(`Invalid value for ${at}.`);
};

const text = (max: number, pattern?: RegExp): Check<string> => (v, at) => (typeof v === "string" && v.length <= max && (!pattern || pattern.test(v)) ? v : fail(at));
const line = text(200);
const long = text(5000);
const id = text(40, /^[A-Za-z0-9-]+$/);
const maybeId = text(40, /^[A-Za-z0-9-]*$/);
const date = text(10, /^(\d{4}-\d{2}-\d{2})?$/);
const time = text(5, /^([01]\d|2[0-3]):[0-5]\d$/);
const maybeTime = text(5, /^(([01]\d|2[0-3]):[0-5]\d)?$/);
/* Uploads are resized in the browser to small pictures. SVG is refused because it can contain scripts. */
const image = text(400_000, /^(|https:\/\/[^\s"'<>]{1,1000}|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/);
const num: Check<number> = (v, at) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e12 ? v : fail(at));
const bool: Check<boolean> = (v, at) => (typeof v === "boolean" ? v : fail(at));
const one = <T extends string | number>(...options: readonly T[]): Check<T> => (v, at) => (options.includes(v as T) ? (v as T) : fail(at));
const list = (item: Check, length: number): Check => (v, at) => (Array.isArray(v) && v.length === length ? v.map((x, i) => item(x, `${at} ${i + 1}`)) : fail(at));
const obj = (shape: Record<string, Check>): Check => (v, at) => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return fail(at);
  return Object.fromEntries(Object.entries(shape).map(([key, check]) => [key, check((v as Record<string, unknown>)[key], key)]));
};
/** JSON turns a missing argument into null. */
const optional = (check: Check): Check => (v, at) => (v === undefined || v === null ? undefined : check(v, at));
const args = (...checks: Check[]) => (v: unknown): unknown[] => {
  if (!Array.isArray(v) || v.length > checks.length) return fail("the request");
  return checks.map((check, i) => check(v[i], "the request"));
};

const daySchedule = obj({ on: bool, start: maybeTime, end: maybeTime, breakStart: maybeTime, breakEnd: maybeTime });
const schedule = list(daySchedule, 7);
const workingDays = list(bool, 7);

const patient = obj({
  name: line, dob: date, gender: one(...GENDERS), phone: line, email: line, address: line, medicalHistory: long, allergies: long, conditions: long, notes: long,
  doctorId: maybeId, source: one(...PATIENT_SOURCES), registeredOn: date, status: one(...PATIENT_STATUSES),
});
const doctor = obj({
  name: line, photo: image, phone: line, email: line, gender: one(...GENDERS), specialty: line, qualification: line, experience: num, fee: num, bio: long,
  status: one(...DOCTOR_STATUSES), slotMinutes: num, schedule,
});
const appointmentWith = (status: Check) =>
  obj({ patientId: id, doctorId: id, date, time, duration: num, type: one(...APPOINTMENT_TYPES), reason: long, notes: long, fee: num, status, leadId: maybeId });
const record = obj({ patientId: id, date, doctorId: maybeId, complaint: long, assessment: long, treatment: long, prescription: long, followUp: long });
const payment = obj({ patientId: id, appointmentId: id, amount: num, method: one(...PAYMENT_METHODS), date, notes: long });
const expense = obj({ name: line, category: one(...EXPENSE_CATEGORIES), amount: num, date, method: one(...PAYMENT_METHODS), description: long });
const staff = obj({ name: line, email: line, phone: line, role: one(...STAFF_ROLES), department: line, status: one("Active", "Inactive"), joinDate: date });
const lead = obj({ name: line, username: line, inquiry: long, phone: line, source: one(...LEAD_SOURCES) });

const settings: Record<string, Check> = {
  clinic: obj({
    name: line, logo: image, type: one(...CLINIC_TYPES), phone: line, email: line, address: line, website: line, description: long,
    currency: one(...CURRENCIES), timezone: one(...TIMEZONES),
  }),
  appointments: obj({
    defaultDuration: num, buffer: num, cancellationPolicy: long, defaultFee: num, bookingWindowDays: num, openTime: time, closeTime: time, workingDays,
  }),
  notifications: obj({ newPatient: bool, newLead: bool, appointmentBooked: bool, appointmentCancelled: bool, paymentReceived: bool, followUpReminder: bool }),
  integration: obj({
    autoCreate: bool, defaultStatus: one("New", "Contacted", "Follow-up"), assignStaffId: maybeId, notifyStaff: bool, sourceTracking: bool, autoFollowUp: bool, mockAccountLabel: line,
  }),
  account: obj({ name: line, email: line, role: line, pageSize: one(5, 10, 20, 50), calendarView: one("month", "week", "day") }),
};

const draft = obj({
  clinic: obj({ name: line, type: one(...CLINIC_TYPES), phone: line, email: line, address: line }),
  doctor: obj({ name: line, specialty: line, fee: line, schedule }),
  hours: obj({ defaultDuration: num, openTime: maybeTime, closeTime: maybeTime, workingDays }),
  doctorSkipped: bool,
  instagram: one("", "setup", "skipped"),
});

export const SCHEMAS: Record<string, (args: unknown) => unknown[]> = {
  createPatient: args(patient), updatePatient: args(id, patient), deletePatient: args(id), assignPatient: args(id, maybeId),
  saveRecord: args(record, optional(id)), deleteRecord: args(id), addNote: args(id, long), deleteNote: args(id),
  saveDoctor: args(doctor, optional(id)), deleteDoctor: args(id),
  createAppointment: args(appointmentWith(one("Scheduled", "Confirmed"))), updateAppointment: args(id, appointmentWith(one(...APPOINTMENT_STATUSES))),
  setAppointmentStatus: args(id, one(...APPOINTMENT_STATUSES)),
  savePayment: args(payment, optional(id)), deletePayment: args(id), saveExpense: args(expense, optional(id)), deleteExpense: args(id),
  createLead: args(lead), setLeadStatus: args(id, one(...LEAD_STATUSES)), assignLead: args(id, maybeId), scheduleFollowUp: args(id, date), clearFollowUp: args(id),
  addLeadNote: args(id, long), deleteLead: args(id), convertLead: args(id, patient), linkLead: args(id, id), markRead: args(id), addReply: args(id, long),
  saveStaff: args(staff, optional(id)), setStaffStatus: args(id, one("Active", "Inactive")),
  saveSettings: (value) => {
    const [section, content] = args(one(...Object.keys(settings)), (v) => v)(value);
    return [section, settings[section as string](content, "settings")];
  },
  markNotificationsRead: args(), saveOnboarding: args(one(1, 2, 3, 4, 5), draft), restartOnboarding: args(), finishOnboarding: args(draft),
};
