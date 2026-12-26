import React, { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Stethoscope, Phone, Mail, Clock } from "lucide-react";
import { useApp } from "../context.jsx";
import { Badge, statusTone, Modal, ConfirmDialog, Field, EmptyState, SearchBar, Avatar } from "../components/ui.jsx";
import { api } from "../services/db.js";

const blank = { name: "", role: "Doctor", specialty: "", phone: "", email: "", availability: "", status: "Available", color: "#0F766E" };
const colors = ["#0F766E", "#2563EB", "#DB2777", "#D97706", "#7C3AED", "#059669", "#0891B2", "#65A30D"];

export default function Doctors() {
  const { db, run } = useApp();
  const [q, setQ] = useState(""); const [roleFilter, setRoleFilter] = useState("All");
  const [modal, setModal] = useState(null); const [form, setForm] = useState(blank); const [errors, setErrors] = useState({});
  const [confirmDel, setConfirmDel] = useState(null); const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    let list = [...db.doctors];
    if (roleFilter !== "All") list = list.filter(d => d.role === roleFilter);
    if (q.trim()) { const s = q.toLowerCase(); list = list.filter(d => [d.name, d.specialty, d.email].join(" ").toLowerCase().includes(s)); }
    return list;
  }, [db, q, roleFilter]);

  function openCreate() { setForm(blank); setErrors({}); setModal({ mode: "create" }); }
  function openEdit(d) { setForm({ ...d }); setErrors({}); setModal({ mode: "edit", id: d.id }); }
  function save() {
    setSaving(true);
    try {
      if (modal.mode === "create") run(() => api.createDoctor(form), "Staff member added");
      else run(() => api.updateDoctor(modal.id, form), "Staff updated");
      setModal(null);
    } catch (e) { if (e?.errors) setErrors(e.errors); }
    setSaving(false);
  }
  function doDelete() { try { run(() => api.deleteDoctor(confirmDel.id), "Staff removed"); setConfirmDel(null); } catch {} }

  return (
    <div>
      <div className="page-head">
        <div><h1>Doctors & Staff</h1><p>{db.doctors.length} team members · directory, roles & availability</p></div>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Add staff</button>
      </div>
      <div className="toolbar">
        <SearchBar value={q} onChange={setQ} placeholder="Search name, specialty, email…" />
        <select className="filter-select" value={roleFilter} onChange={e => setRoleFilter(e.target.value)} aria-label="Filter by role">
          <option>All</option><option>Doctor</option><option>Nurse</option><option>Receptionist</option><option>Pharmacist</option><option>Admin</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="card"><EmptyState icon={Stethoscope} title="No staff found" subtitle="Try a different search, or add a team member." action={<button className="btn btn-primary" onClick={openCreate}><Plus size={15} /> Add staff</button>} /></div>
      ) : (
        <div className="grid grid-3">
          {filtered.map(d => (
            <div key={d.id} className="card">
              <div className="flex" style={{ alignItems: "flex-start" }}>
                <Avatar name={d.name} color={d.color} size={46} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ fontSize: 15 }}>{d.name}</strong>
                  <div className="small muted">{d.role} · {d.specialty}</div>
                  <div className="mt"><Badge tone={statusTone(d.status)}>{d.status}</Badge></div>
                </div>
              </div>
              <div className="small mt" style={{ display: "grid", gap: 4 }}>
                <span><Phone size={12} style={{ verticalAlign: -2 }} /> {d.phone || "—"}</span>
                <span><Mail size={12} style={{ verticalAlign: -2 }} /> {d.email || "—"}</span>
                <span><Clock size={12} style={{ verticalAlign: -2 }} /> {d.availability || "—"}</span>
              </div>
              <div className="flex mt" style={{ justifyContent: "flex-end" }}>
                <button className="btn btn-ghost btn-sm" onClick={() => openEdit(d)}><Pencil size={13} /> Edit</button>
                <button className="btn btn-ghost btn-sm" style={{ color: "var(--red)" }} onClick={() => setConfirmDel(d)}><Trash2 size={13} /> Remove</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.mode === "create" ? "Add staff member" : "Edit staff member"}>
        <div className="form-grid">
          <Field label="Full name *" error={errors.name}><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Dr. Jane Smith" /></Field>
          <Field label="Role"><select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}><option>Doctor</option><option>Nurse</option><option>Receptionist</option><option>Pharmacist</option><option>Admin</option></select></Field>
          <Field label="Specialty / focus *" error={errors.specialty}><input value={form.specialty} onChange={e => setForm({ ...form, specialty: e.target.value })} placeholder="Internal Medicine" /></Field>
          <Field label="Status"><select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option>Available</option><option>On Leave</option><option>Inactive</option></select></Field>
          <Field label="Phone"><input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Email" error={errors.email}><input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Availability" full><input value={form.availability} onChange={e => setForm({ ...form, availability: e.target.value })} placeholder="Mon–Fri · 9:00–17:00" /></Field>
          <Field label="Avatar colour" full>
            <div className="flex">{colors.map(c => (
              <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => setForm({ ...form, color: c })} style={{ width: 30, height: 30, borderRadius: "50%", background: c, border: form.color === c ? "3px solid #0F172A" : "2px solid transparent" }} />
            ))}</div>
          </Field>
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save"}</button>
        </div>
      </Modal>

      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} onConfirm={doDelete} title="Remove staff member" message={`Remove ${confirmDel?.name}? Staff with upcoming appointments cannot be removed.`} confirmLabel="Remove" danger />
    </div>
  );
}
