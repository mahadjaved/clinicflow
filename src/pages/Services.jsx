import React, { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, ClipboardList, Stethoscope } from "lucide-react";
import { useApp } from "../context.jsx";
import { Badge, Modal, ConfirmDialog, Field, EmptyState, SearchBar } from "../components/ui.jsx";
import { api, fmtPKR, fmtDate } from "../services/db.js";

export default function Services() {
  const { db, run } = useApp();
  const [tab, setTab] = useState("services");
  const [q, setQ] = useState("");
  const [modal, setModal] = useState(null); const [form, setForm] = useState({ name: "", category: "Consultation", price: "", duration: 30, description: "", active: true });
  const [tForm, setTForm] = useState({ patientId: "", doctorId: "", date: new Date().toISOString().slice(0, 10), diagnosis: "", treatment: "", notes: "", followUp: "" });
  const [confirmDel, setConfirmDel] = useState(null); const [saving, setSaving] = useState(false);

  const patientName = id => db.patients.find(p => p.id === id)?.name || "—";
  const doctorName = id => db.doctors.find(d => d.id === id)?.name || "—";

  const services = useMemo(() => {
    let list = [...db.services];
    if (q.trim()) { const s = q.toLowerCase(); list = list.filter(x => [x.name, x.category, x.description].join(" ").toLowerCase().includes(s)); }
    return list;
  }, [db, q]);

  function saveService() {
    setSaving(true);
    try {
      if (modal.mode === "create") run(() => api.createService({ ...form, price: Number(form.price) || 0, duration: Number(form.duration) || 30 }), "Service created");
      else run(() => api.updateService(modal.id, { ...form, price: Number(form.price) || 0, duration: Number(form.duration) || 30 }), "Service updated");
      setModal(null);
    } catch {}
    setSaving(false);
  }
  function saveTreatment() {
    setSaving(true);
    try { run(() => api.createTreatment(tForm), "Treatment record added"); setTForm({ patientId: "", doctorId: "", date: new Date().toISOString().slice(0, 10), diagnosis: "", treatment: "", notes: "", followUp: "" }); setModal(null); } catch {}
    setSaving(false);
  }
  function doDelete() {
    try { if (tab === "services") run(() => api.deleteService(confirmDel.id), "Service deleted"); else run(() => api.deleteTreatment(confirmDel.id), "Record deleted"); setConfirmDel(null); } catch {}
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>Services & Treatment Records</h1><p>Clinic services catalogue and clinical notes</p></div>
        <div className="spacer" />
        <div className="flex">
          <button className={`btn btn-sm ${tab === "services" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab("services")}>Services</button>
          <button className={`btn btn-sm ${tab === "treatments" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab("treatments")}>Treatment records</button>
          <button className="btn btn-primary btn-sm" onClick={() => { if (tab === "services") { setForm({ name: "", category: "Consultation", price: "", duration: 30, description: "", active: true }); setModal({ mode: "create", kind: "service" }); } else { setTForm({ patientId: "", doctorId: "", date: new Date().toISOString().slice(0, 10), diagnosis: "", treatment: "", notes: "", followUp: "" }); setModal({ mode: "create", kind: "treatment" }); } }}>
            <Plus size={14} /> {tab === "services" ? "Add service" : "Add record"}
          </button>
        </div>
      </div>

      {tab === "services" ? (
        <>
          <div className="toolbar"><SearchBar value={q} onChange={setQ} placeholder="Search services…" /></div>
          {services.length === 0 ? <div className="card"><EmptyState icon={ClipboardList} title="No services found" subtitle="Add a service to your catalogue." /></div> : (
            <div className="table-wrap"><table>
              <thead><tr><th>Service</th><th>Category</th><th>Price</th><th>Duration</th><th>Status</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
              <tbody>{services.map(s => (
                <tr key={s.id}><td><strong>{s.name}</strong><div className="small muted">{s.description}</div></td><td>{s.category}</td><td>{fmtPKR(s.price)}</td><td>{s.duration} min</td>
                  <td><Badge tone={s.active ? "green" : "gray"}>{s.active ? "Active" : "Inactive"}</Badge></td>
                  <td><div className="row-actions">
                    <button className="icon-btn" onClick={() => { setForm({ ...s }); setModal({ mode: "edit", kind: "service", id: s.id }); }}><Pencil size={15} /></button>
                    <button className="icon-btn danger" onClick={() => setConfirmDel({ ...s, kind: "service" })}><Trash2 size={15} /></button>
                  </div></td></tr>
              ))}</tbody>
            </table></div>
          )}
        </>
      ) : (
        db.treatments.length === 0 ? <div className="card"><EmptyState icon={Stethoscope} title="No treatment records" subtitle="Add the first clinical record." /></div> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Date</th><th>Patient</th><th>Staff</th><th>Diagnosis</th><th>Treatment</th><th>Follow-up</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
            <tbody>{[...db.treatments].sort((a, b) => b.date.localeCompare(a.date)).map(t => (
              <tr key={t.id}><td>{fmtDate(t.date)}</td><td>{patientName(t.patientId)}</td><td>{doctorName(t.doctorId)}</td>
                <td><strong>{t.diagnosis}</strong><div className="small muted">{t.notes}</div></td><td>{t.treatment}</td><td>{t.followUp ? fmtDate(t.followUp) : "—"}</td>
                <td><div className="row-actions"><button className="icon-btn danger" onClick={() => setConfirmDel({ ...t, kind: "treatment" })}><Trash2 size={15} /></button></div></td></tr>
            ))}</tbody>
          </table></div>
        )
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.kind === "service" ? (modal.mode === "create" ? "Add service" : "Edit service") : "Add treatment record"}>
        {modal?.kind === "service" ? (
          <div className="form-grid">
            <Field label="Service name *"><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Category"><select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option>Consultation</option><option>Specialist</option><option>Laboratory</option><option>Diagnostics</option><option>Preventive</option><option>Procedure</option></select></Field>
            <Field label="Price (PKR)"><input type="number" min="0" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} /></Field>
            <Field label="Duration (minutes)"><input type="number" min="5" value={form.duration} onChange={e => setForm({ ...form, duration: e.target.value })} /></Field>
            <Field label="Status"><select value={form.active} onChange={e => setForm({ ...form, active: e.target.value === "true" })}><option value="true">Active</option><option value="false">Inactive</option></select></Field>
            <Field label="Description" full><textarea rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></Field>
          </div>
        ) : (
          <div className="form-grid">
            <Field label="Patient *"><select value={tForm.patientId} onChange={e => setTForm({ ...tForm, patientId: e.target.value })}><option value="">Select…</option>{db.patients.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Staff"><select value={tForm.doctorId} onChange={e => setTForm({ ...tForm, doctorId: e.target.value })}><option value="">Select…</option>{db.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
            <Field label="Date"><input type="date" value={tForm.date} onChange={e => setTForm({ ...tForm, date: e.target.value })} /></Field>
            <Field label="Follow-up date"><input type="date" value={tForm.followUp} onChange={e => setTForm({ ...tForm, followUp: e.target.value })} /></Field>
            <Field label="Diagnosis" full><input value={tForm.diagnosis} onChange={e => setTForm({ ...tForm, diagnosis: e.target.value })} /></Field>
            <Field label="Treatment" full><textarea rows={2} value={tForm.treatment} onChange={e => setTForm({ ...tForm, treatment: e.target.value })} /></Field>
            <Field label="Notes" full><textarea rows={2} value={tForm.notes} onChange={e => setTForm({ ...tForm, notes: e.target.value })} /></Field>
          </div>
        )}
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={saving} onClick={modal?.kind === "service" ? saveService : saveTreatment}>{saving ? "Saving…" : "Save"}</button>
        </div>
      </Modal>

      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} onConfirm={doDelete} title="Delete" message="Delete this record permanently?" confirmLabel="Delete" danger />
    </div>
  );
}
