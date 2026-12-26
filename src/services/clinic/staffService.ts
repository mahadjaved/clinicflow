/*
 * What each role is for, in words. The server enforces the matching rules in
 * permissions.ts. In the local demo roles don't restrict anything.
 */
import { find, nextId, today, command } from "./kernel";
import type { Database, Staff, StaffRole } from "./types";
import { isEmail, isPhone, isValidDate } from "./utils";

export const PERMISSIONS: Record<StaffRole, string[]> = {
  "Clinic Admin": ["All modules", "Settings", "Staff"],
  Manager: ["Patients", "Appointments", "Leads", "Reports", "Staff"],
  Receptionist: ["Patients", "Appointments", "Leads", "Payments"],
  Doctor: ["Own schedule", "Patient records"],
  "Finance Staff": ["Payments", "Expenses", "Financial reports"],
};

export const saveStaff = command("saveStaff", (input: Omit<Staff, "id">, id?: string) =>
  (db: Database) => {
    if (input.name.trim().length < 2) throw new Error("Enter a full name.");
    if (!isEmail(input.email)) throw new Error("Enter a valid email address.");
    if (!isPhone(input.phone)) throw new Error("Enter a valid phone number.");
    if (!isValidDate(input.joinDate) || input.joinDate > today(db)) throw new Error("Join date must be today or earlier.");
    if (db.staff.some((s) => s.id !== id && s.email.toLowerCase() === input.email.toLowerCase())) throw new Error("A staff member with this email already exists.");
    if (id) Object.assign(find(db.staff, id, "Staff member"), input);
    else db.staff.push({ ...input, id: nextId(db, "ST") });
  });

export const setStaffStatus = command("setStaffStatus", (id: string, status: Staff["status"]) => (db: Database) => void (find(db.staff, id, "Staff member").status = status));
