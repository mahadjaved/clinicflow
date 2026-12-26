/** Creating logins, used by the web server and the command-line tools. */
import { randomUUID } from "node:crypto";
import { buildEmptyDatabase } from "../src/services/clinic/seed";
import { nextId, today } from "../src/services/clinic/kernel";
import type { Database, StaffRole } from "../src/services/clinic/types";
import { isEmail } from "../src/services/clinic/utils";
import { hashPassword } from "./security";
import type { Store } from "./store";

export const cleanEmail = (email: string) => email.trim().toLowerCase();
export const EMAIL_TAKEN = "There is already an account with this email.";

export function passwordProblem(password: string, email: string) {
  if (password.length < 10) return "Use a password with at least 10 characters.";
  if (password.length > 200) return "Use a password with fewer than 200 characters.";
  if (password.toLowerCase() === email) return "Don’t use your email as your password.";
  return "";
}

/** Adds the first admin to a clinic's staff list and returns their staff ID. */
export function addAdmin(db: Database, name: string, email: string) {
  const id = nextId(db, "ST");
  const role: StaffRole = "Clinic Admin";
  db.staff.push({ id, name, email, phone: "", role, department: "", status: "Active", joinDate: today(db) });
  return id;
}

export async function createClinic(store: Store, input: { clinicName: string; name: string; email: string; password: string }, at: number, data = buildEmptyDatabase()) {
  const email = cleanEmail(input.email);
  if (!input.clinicName.trim()) throw new Error("Enter your clinic’s name.");
  if (!input.name.trim()) throw new Error("Enter your name.");
  if (!isEmail(email)) throw new Error("Enter a valid email address.");
  const weak = passwordProblem(input.password, email);
  if (weak) throw new Error(weak);
  if (store.userByEmail(email)) throw new Error(EMAIL_TAKEN);
  const passwordHash = await hashPassword(input.password);

  return store.transaction(() => {
    if (store.userByEmail(email)) throw new Error(EMAIL_TAKEN);
    const clinicId = randomUUID();
    const userId = randomUUID();
    data.settings.clinic.name = input.clinicName.trim();
    const staffId = addAdmin(data, input.name.trim(), email);
    store.createClinic(clinicId, data, at);
    store.createUser({ id: userId, clinicId, staffId, email, passwordHash }, at);
    return { clinicId, userId, staffId };
  });
}
