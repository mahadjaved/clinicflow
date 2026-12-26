// Render smoke tests — every page component renders without throwing.
// Bundles src/ with esbuild (already a Vite dependency), then renders each page
// with react-dom/server against the seed database. No jsdom required.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ENTRY = `
import React from "react";
import { renderToString } from "react-dom/server";
import { AppCtx } from "../src/context.jsx";
import { cloneSeed } from "../tests/seed-bridge.js";
import Dashboard from "../src/pages/Dashboard.jsx";
import Patients from "../src/pages/Patients.jsx";
import Doctors from "../src/pages/Doctors.jsx";
import Appointments from "../src/pages/Appointments.jsx";
import Calendar from "../src/pages/Calendar.jsx";
import Services from "../src/pages/Services.jsx";
import Finance from "../src/pages/Finance.jsx";
import Reports from "../src/pages/Reports.jsx";
import Leads from "../src/pages/Leads.jsx";
import Settings from "../src/pages/Settings.jsx";

export const PAGES = { Dashboard, Patients, Doctors, Appointments, Calendar, Services, Finance, Reports, Leads, Settings };
export function renderPage(name) {
  const db = cloneSeed();
  const noop = () => {};
  const value = { db, toast: noop, run: (fn) => fn(), toasts: [] };
  const Page = PAGES[name];
  return renderToString(React.createElement(AppCtx.Provider, { value }, React.createElement(Page, { go: noop })));
}
`;

let mod = null;
before(async () => {
  mkdirSync(".smoke", { recursive: true });
  writeFileSync("tests/seed-bridge.js", `import { seedDB } from "../src/data/seed.js";\nexport function cloneSeed(){ return JSON.parse(JSON.stringify(seedDB)); }\n`);
  writeFileSync(".smoke/entry.jsx", ENTRY);
  await build({
    entryPoints: [".smoke/entry.jsx"],
    bundle: true, format: "esm", platform: "node", outfile: ".smoke/bundle.mjs",
    jsx: "automatic", loader: { ".js": "jsx" }, logLevel: "silent",
    external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"],
  });
  mod = await import(pathToFileURL(path.resolve(".smoke/bundle.mjs")).href);
});

for (const name of ["Dashboard", "Patients", "Doctors", "Appointments", "Calendar", "Services", "Finance", "Reports", "Leads", "Settings"]) {
  test(`page renders: ${name}`, () => {
    const html = mod.renderPage(name);
    assert.ok(html.length > 200, `${name} produced substantial markup`);
  });
}

test("dashboard shows seeded totals", () => {
  const html = mod.renderPage("Dashboard");
  assert.match(html, /Overview|Dashboard/i);
  assert.match(html, /PKR/);
});

test("leads page flags demo/mock mode", () => {
  const html = mod.renderPage("Leads");
  assert.match(html, /Demo\/Mock/);
});
