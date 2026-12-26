/**
 * Who may do what. The server enforces this on every request (see
 * server/access.ts, which also limits which records each person receives).
 * The screens use the same table only to hide what someone can't use.
 */
import type { NotificationKind, StaffRole } from "./types";

const ADMIN: StaffRole[] = ["Clinic Admin"];
const MANAGERS: StaffRole[] = ["Clinic Admin", "Manager"];
const FRONT_DESK: StaffRole[] = ["Clinic Admin", "Manager", "Receptionist"];
const CARE: StaffRole[] = [...FRONT_DESK, "Doctor"];
const EVERYONE: StaffRole[] = [...CARE, "Finance Staff"];
const CASHIERS: StaffRole[] = ["Clinic Admin", "Receptionist", "Finance Staff"];
const ACCOUNTS: StaffRole[] = ["Clinic Admin", "Finance Staff"];
const CLINICAL: StaffRole[] = ["Clinic Admin", "Doctor"];

/** Commands. Doctors are further limited to their own schedule and patients. */
export const RULES: Record<string, StaffRole[]> = {
  createPatient: FRONT_DESK, updatePatient: CARE, deletePatient: MANAGERS, assignPatient: FRONT_DESK,
  saveRecord: CLINICAL, deleteRecord: CLINICAL, addNote: CARE, deleteNote: CARE,
  saveDoctor: MANAGERS, deleteDoctor: MANAGERS,
  createAppointment: CARE, updateAppointment: CARE, setAppointmentStatus: CARE,
  savePayment: CASHIERS, deletePayment: ACCOUNTS, saveExpense: ACCOUNTS, deleteExpense: ACCOUNTS,
  createLead: FRONT_DESK, setLeadStatus: FRONT_DESK, assignLead: FRONT_DESK, scheduleFollowUp: FRONT_DESK, clearFollowUp: FRONT_DESK,
  addLeadNote: FRONT_DESK, deleteLead: FRONT_DESK, convertLead: FRONT_DESK, linkLead: FRONT_DESK, markRead: FRONT_DESK, addReply: FRONT_DESK,
  saveStaff: MANAGERS, setStaffStatus: MANAGERS,
  /* Everyone may save their own "account" section; the rest is for admins. */
  saveSettings: EVERYONE, markNotificationsRead: EVERYONE,
  saveOnboarding: ADMIN, restartOnboarding: ADMIN, finishOnboarding: ADMIN,
};

/** These create fictional data, so the server refuses them. */
export const DEMO_ONLY = ["simulateInquiry"];

/** Data each role receives. */
export const SEES = {
  records: CLINICAL,
  notes: CARE,
  leads: FRONT_DESK,
  payments: [...FRONT_DESK, "Finance Staff"] as StaffRole[],
  expenses: [...MANAGERS, "Finance Staff"] as StaffRole[],
  staffDetails: MANAGERS,
};

export const NOTIFIES: Record<NotificationKind, StaffRole[]> = {
  newPatient: FRONT_DESK, newLead: FRONT_DESK, appointmentBooked: FRONT_DESK, appointmentCancelled: FRONT_DESK, followUpReminder: FRONT_DESK,
  paymentReceived: SEES.payments,
};

const PAGES: [string, StaffRole[]][] = [
  ["/app/dashboard", EVERYONE], ["/app/patients", CARE], ["/app/doctors", CARE], ["/app/appointments", CARE], ["/app/calendar", CARE],
  ["/app/instagram-leads", FRONT_DESK], ["/app/inbox", FRONT_DESK], ["/app/integrations/instagram", ADMIN],
  ["/app/finance", SEES.expenses], ["/app/payments", CASHIERS], ["/app/expenses", ACCOUNTS],
  ["/app/staff", MANAGERS], ["/app/reports", SEES.expenses], ["/app/settings", EVERYONE], ["/onboarding/clinic", ADMIN],
];

export const mayRun = (role: StaffRole, command: string) => !!RULES[command]?.includes(role);
export const mayOpen = (role: StaffRole, path: string) => {
  const page = PAGES.find(([p]) => path === p || path.startsWith(`${p}/`));
  return !page || page[1].includes(role);
};
