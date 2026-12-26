/**
 * Starts the server, or runs one of the tools:
 *   reset-password <email>   prints a new temporary password
 *   sample-clinic            adds a clinic full of fictional data, for trying things out
 *   backup [file]            copies the database while the server keeps running
 */
import { serve } from "@hono/node-server";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildSeedDatabase } from "../src/services/clinic/seed";
import type { StaffRole } from "../src/services/clinic/types";
import { cleanEmail, createClinic } from "./accounts";
import { createApp } from "./app";
import { hashPassword } from "./security";
import { createSite } from "./site";
import { openStore } from "./store";

if (existsSync(".env")) process.loadEnvFile(".env");
const env = process.env;
const production = env.NODE_ENV === "production";
const port = Number(env.PORT || 8787);
const publicUrl = env.PUBLIC_URL || (production ? `http://localhost:${port}` : "http://localhost:5178");
const dataDir = resolve(env.DATA_DIR || "data");
const store = openStore(join(dataDir, "clinicflow.db"));
const temporaryPassword = () => randomBytes(12).toString("base64url");

const tools: Record<string, (arg?: string) => Promise<void>> = {
  async "reset-password"(email = "") {
    const user = store.userByEmail(cleanEmail(email));
    if (!user) throw new Error(`No login uses the email “${email}”.`);
    const password = temporaryPassword();
    store.setPassword(user.id, await hashPassword(password));
    store.endSessions(user.id);
    console.log(`Temporary password for ${user.email}: ${password}\nLog in and change it under Settings → Account.`);
  },
  async "sample-clinic"() {
    const suffix = randomBytes(3).toString("hex");
    const data = buildSeedDatabase();
    const password = temporaryPassword();
    const email = `admin.${suffix}@example.com`;
    // Sample staff get addresses that are unique to this clinic, so the tool can run twice.
    const logins: [StaffRole, string, string][] = [];
    for (const role of ["Manager", "Receptionist", "Doctor", "Finance Staff"] as StaffRole[]) {
      const person = data.staff.find((s) => s.role === role && s.status === "Active");
      if (!person) continue;
      const previous = person.email;
      person.email = `${role.split(" ")[0].toLowerCase()}.${suffix}@example.com`;
      if (role === "Doctor") {
        const doctor = data.doctors.find((d) => d.email === previous) ?? data.doctors.find((d) => d.name === person.name) ?? data.doctors.find((d) => d.status === "Active")!;
        person.name = doctor.name;
        doctor.email = person.email;
      }
      logins.push([role, person.id, person.email]);
    }
    const { clinicId } = await createClinic(store, { clinicName: "Sample Clinic", name: "Sample Admin", email, password }, Date.now(), data);
    const passwordHash = await hashPassword(password);
    for (const [, staffId, address] of logins) store.createUser({ id: `${clinicId}-${staffId}`, clinicId, staffId, email: address, passwordHash }, Date.now());
    console.log(`Added “Sample Clinic” with fictional data. Password for every login below: ${password}\n`);
    for (const [role, , address] of [["Clinic Admin", "", email], ...logins]) console.log(`  ${role.padEnd(14)} ${address}`);
    console.log("\nIf the server is running, these logins work straight away.");
  },
  async backup(file) {
    const folder = join(dataDir, "backups");
    mkdirSync(folder, { recursive: true });
    const to = file ? resolve(file) : join(folder, `clinicflow-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
    await store.backup(to);
    console.log(`Saved a copy to ${to}`);
  },
};

const [command, argument] = process.argv.slice(2);
if (command) {
  try {
    if (!tools[command]) throw new Error(`Unknown command “${command}”. Use one of: ${Object.keys(tools).join(", ")}.`);
    await tools[command](argument);
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  } finally {
    store.close();
  }
} else {
  const api = createApp({ store, publicUrl, allowSignup: env.ALLOW_SIGNUP !== "false", trustProxy: env.TRUST_PROXY === "true" });
  const dist = resolve("dist");
  if (production && !existsSync(join(dist, "index.html"))) throw new Error("The website isn’t built yet. Run: npm run build");
  const app = production ? createSite(api, dist, publicUrl) : api;
  const { protocol, hostname } = new URL(publicUrl);
  if (production && protocol !== "https:" && hostname !== "localhost") console.warn("Warning: PUBLIC_URL isn’t https. Passwords and patient data would travel unprotected.");

  api.sweep();
  const sweeper = setInterval(api.sweep, 3600_000);
  const server = serve({ fetch: app.fetch, port, hostname: env.HOST || "127.0.0.1" }, () => console.log(production ? `ClinicFlow is running at ${publicUrl}` : `ClinicFlow API ready on port ${port}`));
  const stop = () => {
    clearInterval(sweeper);
    server.close(() => {
      store.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
