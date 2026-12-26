import React, { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Users, Eye } from "lucide-react";
import { useApp } from "../context.jsx";
import { Badge, statusTone, Modal, ConfirmDialog, Field, EmptyState, Pagination, SearchBar, Avatar } from "../components/ui.jsx";
import { api, fmtDate } from "../services/db.js";

const blank = { name: "", age: "", gender: "Female", phone: "", email: "", address: "", bloodGroup: "—", allergies: "", conditions: "", status: "Active", notes: "" };

export default function Patients() {
  const { db, run } = useApp();
  const [q, setQ] = useState(""); const [filter, setFilter] = useState("All");
  const [page, setPage] = useState(1); const perPage = 8;
  const [modal, setModal] = useState(null); // {mode:'create'|'edit', data}
  const [form, setForm] = useState(blank); const [errors, setErrors] = useState({});
  const [detail, setDetail] = useState(null); const [confirmDel, setConfirmDel] = useState(null);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    let list = [...db.patients];
    if (filter !== "All") list = list.filter(p => p.status === filter);
    if (q.trim()) { const s = q.toLowerCase(); list = list.filter(p => [p.name, p.phone, p.email, (p.conditions||[]).join(" ")].join(" ").toLowerCase().includes(s)); }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [db, q, filter]);
  const paged = filtered.slice((page - 1) * perPage, page * perPage);

  function openCreate() { setForm(blank); setErrors({}); setModal({ mode: "create" }); }
  function openEdit(p) { setForm({ ...p, conditions: (p.conditions || []).join(", ") }); setErrors({}); setModal({ mode: "edit", id: p.id }); }
  function save() {
    setSaving(true);
    const payload = { ...form, conditions: form.conditions ? form.conditions.split(",").map(s => s.trim()).filter(Boolean) : [] };
    try {
      if (modal.mode === "create") run(() => api.createPatient(payload), "Patient created");
      else run(() => api.updatePatient(modal.id, payload), "Patient updated");
      setModal(null);
    } catch (e) { if (e?.errors) setErrors(e.errors); }
    setSaving(false);
  }
  function doDelete() { try { run(() => api.deletePatient(confirmDel.id), "Patient deleted"); setConfirmDel(null); setDetail(null); } catch {} }

  const detailPatient = detail ? db.patients.find(p => p.id === detail) : null;
  const visits = detailPatient ? db.appointments.filter(a => a.patientId === detailPatient.id).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)) : [];
  const records = detailPatient ? db.treatments.filter(t => t.patientId === detailPatient.id) : [];
  const invoices = detailPatient ? db.invoices.filter(i => i.patientId === detailPatient.id) : [];

  return (
    <div>
      <div className="page-head">
        <div><h1>Patients</h1><p>{db.patients.length} records · fictional demo data</p></div>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Add patient</button>
      </div>

      <div className="toolbar">
        <SearchBar value={q} onChange={v => { setQ(v); setPage(1); }} placeholder="Search name, phone, email, condition…" />
        <select className="filter-select" value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }} aria-label="Filter by status">
          <option>All</option><option>Active</option><option>Inactive</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="card"><EmptyState icon={Users} title="No patients found" subtitle={q ? "Try a different search or filter." : "Add your first patient to get started."} action={<button className="btn btn-primary" onClick={openCreate}><Plus size={15} /> Add patient</button>} /></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Patient</th><th>Contact</th><th>Age / Sex</th><th>Blood</th><th>Conditions</th><th>Status</th><th>Since</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
            <tbody>
              {paged.map(p => (
                <tr key={p.id} className="clickable" onClick={() => setDetail(p.id)}>
                  <td><div className="flex"><Avatar name={p.name} /><div><strong>{p.name}</strong><div className="small muted">{p.allergies && p.allergies !== "None known" ? `⚠ ${p.allergies}` : ""}</div></div></div></td>
                  <td><div>{p.phone}</div><div className="small muted">{p.email}</div></td>
                  <td>{p.age} / {p.gender}</td><td>{p.bloodGroup}</td>
                  <td>{(p.conditions || []).length ? (p.conditions || []).join(", ") : "—"}</td>
                  <td><Badge tone={statusTone(p.status)}>{p.status}</Badge></td>
                  <td>{fmtDate(p.createdAt)}</td>
                  <td><div className="row-actions" onClick={e => e.stopPropagation()}>
                    <button className="icon-btn" title="View" onClick={() => setDetail(p.id)}><Eye size={15} /></button>
                    <button className="icon-btn" title="Edit" onClick={() => openEdit(p)}><Pencil size={15} /></button>
                    <button className="icon-btn danger" title="Delete" onClick={() => setConfirmDel(p)}><Trash2 size={15} /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} total={filtered.length} perPage={perPage} onPage={setPage} />
        </div>
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.mode === "create" ? "Add patient" : "Edit patient"}>
        <div className="form-grid">
          <Field label="Full name *" error={errors.name}><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Ayesha Khan" /></Field>
          <Field label="Phone *" error={errors.phone}><input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+92 3xx xxx xxxx" /></Field>
          <Field label="Age" error={errors.age}><input type="number" min="0" max="120" value={form.age} onChange={e => setForm({ ...form, age: e.target.value })} /></Field>
          <Field label="Gender"><select value={form.gender} onChange={e => setForm({ ...form, gender: e.target.value })}><option>Female</option><option>Male</option><option>Other</option><option>—</option></select></Field>
          <Field label="Email" error={errors.email}><input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="name@example.com" /></Field>
          <Field label="Blood group"><select value={form.bloodGroup} onChange={e => setForm({ ...form, bloodGroup: e.target.value })}><option>—</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>O+</option><option>O-</option><option>AB+</option><option>AB-</option></select></Field>
          <Field label="Address"><input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></Field>
          <Field label="Allergies"><input value={form.allergies} onChange={e => setForm({ ...form, allergies: e.target.value })} placeholder="None known" /></Field>
          <Field label="Conditions (comma separated)"><input value={form.conditions} onChange={e => setForm({ ...form, conditions: e.target.value })} placeholder="Hypertension, Diabetes" /></Field>
          <Field label="Status"><select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option>Active</option><option>Inactive</option></select></Field>
          <Field label="Medical-history notes" full><textarea rows={3} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Relevant history, medications, preferences…" /></Field>
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save patient"}</button>
        </div>
      </Modal>

      <Modal open={!!detailPatient} onClose={() => setDetail(null)} title={detailPatient?.name || "Patient"} wide>
        {detailPatient && (
          <div className="grid grid-2">
            <div>
              <dl className="kv">
                <dt>Phone</dt><dd>{detailPatient.phone}</dd>
                <dt>Email</dt><dd>{detailPatient.email || "—"}</dd>
                <dt>Age / Sex</dt><dd>{detailPatient.age} / {detailPatient.gender}</dd>
                <dt>Blood group</dt><dd>{detailPatient.bloodGroup}</dd>
                <dt>Allergies</dt><dd>{detailPatient.allergies || "—"}</dd>
                <dt>Conditions</dt><dd>{(detailPatient.conditions || []).join(", ") || "—"}</dd>
                <dt>Address</dt><dd>{detailPatient.address || "—"}</dd>
                <dt>Status</dt><dd><Badge tone={statusTone(detailPatient.status)}>{detailPatient.status}</Badge></dd>
              </dl>
              <h3 style={{ marginTop: 18, fontSize: 15 }}>Medical-history notes</h3>
              <p className="small">{detailPatient.notes || "No notes recorded."}</p>
              <div className="flex mt"><button className="btn btn-ghost btn-sm" onClick={() => { setDetail(null); openEdit(detailPatient); }}><Pencil size={13} /> Edit</button></div>
            </div>
            <div>
              <h3 style={{ fontSize: 15 }}>Visit history ({visits.length})</h3>
              {visits.length === 0 ? <p className="small muted">No appointments yet.</p> : visits.slice(0, 6).map(a => (
                <div key={a.id} className="list-row"><div style={{ flex: 1 }}><div>{fmtDate(a.date)} · {a.time} · {a.type}</div><div className="small muted">{a.reason}</div></div><Badge tone={statusTone(a.status)}>{a.status}</Badge></div>
              ))}
              <h3 style={{ marginTop: 16, fontSize: 15 }}>Treatment records ({records.length})</h3>
              {records.length === 0 ? <p className="small muted">No treatment records.</p> : records.map(t => (
                <div key={t.id} className="list-row"><div><strong>{t.diagnosis}</strong><div className="small muted">{fmtDate(t.date)} — {t.treatment}</div></div></div>
              ))}
              <h3 style={{ marginTop: 16, fontSize: 15 }}>Invoices ({invoices.length})</h3>
              {invoices.length === 0 ? <p className="small muted">No invoices.</p> : invoices.map(i => (
                <div key={i.id} className="list-row"><div style={{ flex: 1 }}>Invoice · {fmtDate(i.date)}</div><Badge tone={statusTone(i.status)}>{i.status}</Badge></div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} onConfirm={doDelete} title="Delete patient" message={`Delete ${confirmDel?.name}? This cannot be undone. Patients with appointments cannot be deleted.`} confirmLabel="Delete" danger />
    </div>
  );
}
