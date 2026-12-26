import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app";
import { openStore, type Store } from "../server/store";
import type { Database, Patient } from "../src/services/clinic/types";
import { addDays, nowIn } from "../src/services/clinic/utils";
import { defaultSchedule } from "../src/services/clinic/seed";

export const ORIGIN = "http://clinic.test";
export const PASSWORD = "correct horse battery";

type Reply = { status: number; body: any; headers: Headers };

/** One browser: keeps its own cookie. */
export class Client {
  cookie = "";
  constructor(private app: ReturnType<typeof createApp>) {}

  async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> {
    const res = await this.app.request(`${ORIGIN}/api${path}`, {
      method,
      headers: { host: "clinic.test", ...(method === "GET" ? {} : { origin: ORIGIN, "content-type": "application/json" }), ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
  }
  get = (path: string) => this.send("GET", path);
  post = (path: string, body: unknown = {}, headers?: Record<string, string>) => this.send("POST", path, body, headers);
  run = (name: string, ...args: unknown[]) => this.post(`/commands/${name}`, { args });
  async db(): Promise<Database> {
    return (await this.get("/session")).body.data.db;
  }
  /** Runs a command that the test needs to succeed. */
  async must(name: string, ...args: unknown[]) {
    const r = await this.run(name, ...args);
    if (r.status !== 200) throw new Error(`${name}: ${r.status} ${JSON.stringify(r.body)}`);
    return r.body.result;
  }
}

export function setup(options: Partial<Parameters<typeof createApp>[0]> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "clinicflow-"));
  const file = join(dir, "test.db");
  let store: Store = openStore(file);
  const time = { offset: 0 };
  const make = () => createApp({ store, publicUrl: ORIGIN, now: () => Date.now() + time.offset, ...options });
  let app = make();
  return {
    file,
    time,
    client: () => new Client(app),
    store: () => store,
    /** Stop and start the server on the same file. */
    restart() {
      store.close();
      store = openStore(file);
      app = make();
    },
    cleanup() {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    },
    async owner(email = "owner@clinic.example", clinicName = "Green Clinic") {
      const c = new Client(app);
      const r = await c.post("/signup", { clinicName, name: "Olive Owner", email, password: PASSWORD });
      if (r.status !== 200) throw new Error(JSON.stringify(r.body));
      return c;
    },
    /** Adds a staff member and signs them in through their invitation. */
    async member(owner: Client, role: string, email = `${role.toLowerCase().replace(/ /g, ".")}@clinic.example`) {
      await owner.must("saveStaff", staff({ role, email, name: `${role} Person` }));
      const id = (await owner.db()).staff.find((s) => s.email === email)!.id;
      const link = await owner.post(`/staff/${id}/login-link`);
      const c = new Client(app);
      const r = await c.post("/invite/accept", { token: link.body.url.split("#")[1], password: PASSWORD });
      if (r.status !== 200) throw new Error(JSON.stringify(r.body));
      return Object.assign(c, { staffId: id, email });
    },
  };
}

export const today = () => nowIn("Asia/Karachi").date;
export const future = (days = 7) => addDays(today(), days);

export const staff = (patch: object = {}) => ({ name: "Rita Reception", email: "rita@clinic.example", phone: "0300 5550001", role: "Receptionist", department: "", status: "Active", joinDate: today(), ...patch });

export const patient = (patch: Partial<Patient> = {}) => ({
  name: "Ayla Sample", dob: "1990-04-02", gender: "Female", phone: "0300 5550100", email: "", address: "", medicalHistory: "Asthma", allergies: "Penicillin",
  conditions: "", notes: "", doctorId: "", source: "Phone", registeredOn: today(), status: "Active", ...patch,
});

export const doctor = (patch: object = {}) => ({
  name: "Dr. Dana Sample", photo: "", phone: "0300 5550200", email: "dana@clinic.example", gender: "Female", specialty: "General", qualification: "MBBS",
  experience: 5, fee: 2000, bio: "", status: "Active", slotMinutes: 30, schedule: defaultSchedule().map((d) => ({ ...d, on: true })), ...patch,
});

export const appointment = (patientId: string, doctorId: string, patch: object = {}) => ({
  patientId, doctorId, date: future(), time: "10:00", duration: 30, type: "Consultation", reason: "Cough", notes: "", fee: 2000, status: "Scheduled", leadId: "", ...patch,
});

export const expense = (patch: object = {}) => ({ name: "Gloves", category: "Supplies", amount: 500, date: today(), method: "Cash", description: "", ...patch });
export const record = (patientId: string, doctorId: string, patch: object = {}) => ({ patientId, doctorId, date: today(), complaint: "Cough", assessment: "Mild", treatment: "Rest", prescription: "", followUp: "", ...patch });
