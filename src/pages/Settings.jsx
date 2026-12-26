import React, { useState } from "react";
import { Building2, Users, SlidersHorizontal, Database, RotateCcw, ShieldAlert } from "lucide-react";
import { useApp } from "../context.jsx";
import { Field, ConfirmDialog, Badge } from "../components/ui.jsx";
import { api, DB_KEY, resetDB } from "../services/db.js";

export default function Settings({ go }) {
  const { db, run, toast } = useApp();
  const [tab, setTab] = useState("clinic");
  const [form, setForm] = useState({ ...db.clinic });
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  function saveClinic() { try { run(() => api.updateSettings(form), "Clinic profile saved"); } catch {} }

  return (
    <div>
      <div className="page-head">
        <div><h1>Settings</h1><p>Clinic profile, staff, preferences & demo data</p></div>
        <div className="spacer" />
        <div className="flex">
          {[["clinic", "Clinic profile"], ["staff", "Staff"], ["prefs", "Preferences"], ["data", "Demo data"]].map(([k, label]) => (
            <button key={k} className={`btn btn-sm ${tab === k ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>
      </div>

      {tab === "clinic" && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h2><Building2 size={16} style={{ verticalAlign: -3 }} /> Clinic profile</h2>
          <p className="card-sub">Shown across the app header and reports</p>
          <div className="form-grid">
            <Field label="Clinic name"><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Tagline"><input value={form.tagline} onChange={e => setForm({ ...form, tagline: e.target.value })} /></Field>
            <Field label="Address" full><input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></Field>
            <Field label="Phone"><input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Email"><input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Opening hours"><input value={form.hours} onChange={e => setForm({ ...form, hours: e.target.value })} /></Field>
            <Field label="Timezone"><input value={form.timezone} onChange={e => setForm({ ...form, timezone: e.target.value })} /></Field>
            <Field label="Currency"><input value={form.currency} onChange={e => setForm({ ...form, currency: e.target.value })} /></Field>
          </div>
          <div className="modal-actions"><button className="btn btn-primary" onClick={saveClinic}>Save profile</button></div>
        </div>
      )}

      {tab === "staff" && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h2><Users size={16} style={{ verticalAlign: -3 }} /> Staff management</h2>
          <p className="card-sub">Add, edit or remove team members from the Doctors & Staff page</p>
          <div className="table-wrap"><table>
            <thead><tr><th>Name</th><th>Role</th><th>Specialty</th><th>Status</th></tr></thead>
            <tbody>{db.doctors.map(d => <tr key={d.id}><td><strong>{d.name}</strong></td><td>{d.role}</td><td>{d.specialty}</td><td><Badge tone={d.status === "Available" ? "green" : "amber"}>{d.status}</Badge></td></tr>)}</tbody>
          </table></div>
          <div className="modal-actions"><button className="btn btn-primary" onClick={() => go("doctors")}>Open Doctors & Staff</button></div>
        </div>
      )}

      {tab === "prefs" && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h2><SlidersHorizontal size={16} style={{ verticalAlign: -3 }} /> Preferences & configuration</h2>
          <p className="card-sub">Demo preferences (stored locally)</p>
          <div className="form-grid">
            <Field label="Default appointment duration (minutes)"><input type="number" defaultValue={30} min="5" /></Field>
            <Field label="Reminder lead time"><select defaultValue="24 hours before"><option>24 hours before</option><option>2 hours before</option><option>1 hour before</option></select></Field>
            <Field label="Date format"><select defaultValue="DD MMM YYYY"><option>DD MMM YYYY</option><option>MM/DD/YYYY</option><option>YYYY-MM-DD</option></select></Field>
            <Field label="Currency symbol"><input defaultValue="PKR" /></Field>
          </div>
          <div className="modal-actions"><button className="btn btn-primary" onClick={() => toast("Preferences saved (Demo)")}>Save preferences</button></div>
          <p className="small muted mt">Note: preferences above are illustrative in this prototype; clinic profile, staff and all clinical/financial data persist fully.</p>
        </div>
      )}

      {tab === "data" && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h2><Database size={16} style={{ verticalAlign: -3 }} /> Demo data</h2>
          <p className="card-sub">All data is stored locally under the key <code>{DB_KEY}</code> in your browser.</p>
          <div className="banner banner-info"><ShieldAlert size={15} style={{ flexShrink: 0, marginTop: 2 }} /><span>Reset restores the original fictional seed dataset (12 patients, 8 staff, 20 appointments, invoices, leads, etc.). Your changes will be lost.</span></div>
          <div className="flex">
            <button className="btn btn-danger" onClick={() => setConfirmReset(true)}><RotateCcw size={15} /> Reset demo data</button>
            <button className="btn btn-ghost" onClick={() => setConfirmClear(true)}>Clear all local data</button>
          </div>
          <p className="small muted mt">No real patient data is stored. No external backend is used in this demo.</p>
        </div>
      )}

      <ConfirmDialog open={confirmReset} onClose={() => setConfirmReset(false)} onConfirm={() => {
        resetDB();
        toast("Demo data reset to seed records");
        setConfirmReset(false);
      }} title="Reset demo data?" message="This restores all fictional seed records and discards your changes. Continue?" confirmLabel="Reset data" danger />
      <ConfirmDialog open={confirmClear} onClose={() => setConfirmClear(false)} onConfirm={() => {
        localStorage.removeItem(DB_KEY);
        resetDB();
        toast("Local data cleared & reseeded");
        setConfirmClear(false);
      }} title="Clear local data?" message="Removes the local mock database and reseeds fresh demo data." confirmLabel="Clear & reseed" danger />
    </div>
  );
}
