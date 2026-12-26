import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { createSite } from "../server/site";
import { setup, staff } from "./helpers";
import { createApp } from "../server/app";

let dir: string;
let s: ReturnType<typeof setup>;
let site: ReturnType<typeof createSite>;
before(() => {
  dir = mkdtempSync(join(tmpdir(), "clinicflow-site-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<title>ClinicFlow</title>");
  writeFileSync(join(dir, "assets", "app-abc.js"), "1");
  s = setup();
  site = createSite(createApp({ store: s.store(), publicUrl: "https://clinic.test" }), dir, "https://clinic.test");
});
after(() => {
  s.cleanup();
  rmSync(dir, { recursive: true, force: true });
});

test("every page address opens the app, with protective headers", async () => {
  for (const path of ["/", "/login", "/app/patients/PT-0001"]) {
    const r = await site.request(path);
    assert.equal(r.status, 200);
    assert.match(await r.text(), /ClinicFlow/);
    assert.match(r.headers.get("content-security-policy")!, /script-src 'self'/);
    assert.match(r.headers.get("content-security-policy")!, /frame-ancestors 'none'/);
    assert.ok(r.headers.get("strict-transport-security"));
    assert.equal(r.headers.get("cache-control"), "no-cache");
  }
});

test("files are served, missing files and API addresses are not replaced by the app", async () => {
  const file = await site.request("/assets/app-abc.js");
  assert.equal(await file.text(), "1");
  assert.match(file.headers.get("cache-control")!, /immutable/);
  assert.equal((await site.request("/assets/missing.js")).status, 404);
  assert.equal((await site.request("/api/missing")).status, 404);
  assert.equal((await site.request("/api/health")).status, 200);
  assert.doesNotMatch(await (await site.request("/..%2f..%2f..%2fetc/passwd")).text(), /root:/);
});

test("when a login link is used, open admin screens hear about it", async () => {
  const owner = await s.owner();
  await owner.must("saveStaff", staff());
  const id = (await owner.db()).staff.find((x) => x.role === "Receptionist")!.id;
  const token = (await owner.post(`/staff/${id}/login-link`)).body.url.split("#")[1];
  const { revision } = (await owner.get("/session")).body.data;
  await s.client().post("/invite/accept", { token, password: "correct horse battery" });
  const r = await owner.get(`/data?since=${revision}`);
  assert.equal(r.status, 200);
  assert.ok(r.body.logins.includes(id));
});
