import React, { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, CalendarCheck, Bell, Check, X, Clock } from "lucide-react";
import { useApp } from "../context.jsx";
import { Badge, statusTone, Modal, ConfirmDialog, Field, EmptyState, SearchBar, Avatar } from "../components/ui.jsx";
import { api, fmtDate, todayISO } from "../services/db.js";

const blank = { patientId: "", doctorId: "", date: todayISO(), time: "09:00", duration: 30, type: "Consultation", status: "Scheduled", reason: "", notes: "" };
const types = ["Consultation", "Follow-up", "Lab Review", "Antenatal", "Vaccination", "Wellness", "Procedure"];
const statuses = ["Scheduled", "Confirmed", "Completed", "Cancelled", "No-show"];

export default function Appointments() {
  const { db, run } = useApp();
  const [q, setQ] = useState(""); const [statusFilter, setStatusFilter] = useState("All");
  const [modal, setModal] = useState(null); const [form, setForm] = useState(blank); const [errors, setErrors] = useState({});
  const [confirmDel, setConfirmDel] = useState(null); const [saving, setSaving] = useState(false);

  const patientName = id => db.patients.find(p => p.id === id)?.name || "Unknown patient";
  const doctorName = id => db.doctors.find(d => d.id === id)?.name || "Unknown staff";

  const filtered = useMemo(() => {
    let list = [...db.appointments];
    if (statusFilter !== "All") list = list.filter(a => a.status === statusFilter);
    if (q.trim()) { const s = q.toLowerCase(); list = list.filter(a => [patientName(a.patientId), doctorName(a.doctorId), a.reason, a.type].join(" ").toLowerCase().includes(s)); }
    return list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }, [db, q, statusFilter]);

  function openCreate() { setForm({ ...blank, date: todayISO() }); setErrors({}); setModal({ mode: "create" }); }
  function openEdit(a) { setForm({ ...a }); setErrors({}); setModal({ mode: "edit", id: a.id }); }
  function save() {
    setSaving(true);
    try {
      if (modal.mode === "create") run(() => api.createAppointment(form), "Appointment booked");
      else run(() => api.updateAppointment(modal.id, form), "Appointment updated");
      setModal(null);
    } catch (e) { if (e?.errors) setErrors(e.errors); }
    setSaving(false);
  }
  function setStatus(a, s) { try { run(() => api.setAppointmentStatus(a.id, s), `Appointment ${s.toLowerCase()}`); } catch {} }
  function sendReminder(a) {
    try { run(() => api.markReminderSent(a.id), `Reminder sent to ${patientName(a.patientId)} (Demo/Mock)`); } catch {}
  }
  function doDelete() { try { run(() => api.deleteAppointment(confirmDel.id), "Appointment deleted"); setConfirmDel(null); } catch {} }

  return (
    <div>
      <div className="page-head">
        <div><h1>Appointments</h1><p>{db.appointments.length} appointments · create, confirm, reschedule & cancel</p></div>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={openCreate}><Plus size={16} /> New appointment</button>
      </div>
      <div className="toolbar">
        <SearchBar value={q} onChange={setQ} placeholder="Search patient, staff, reason…" />
        <select className="filter-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option>All</option>{statuses.map(s => <option key={s}>{s}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="card"><EmptyState icon={CalendarCheck} title="No appointments found" subtitle="Book a new appointment to get started." action={<button className="btn btn-primary" onClick={openCreate}><Plus size={15} /> New appointment</button>} /></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date & time</th><th>Patient</th><th>Staff</th><th>Type</th><th>Reason</th><th>Status</th><th>Reminder</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
            <tbody>
              {filtered.map(a => (
                <tr key={a.id}>
                  <td><strong>{fmtDate(a.date)}</strong><div className="small muted"><Clock size={11} style={{ verticalAlign: -1 }} /> {a.time} · {a.duration} min</div></td>
                  <td><div className="flex"><Avatar name={patientName(a.patientId)} size={30} /><span>{patientName(a.patientId)}</span></div></td>
                  <td>{doctorName(a.doctorId)}</td>
                  <td>{a.type}</td>
                  <td>{a.reason || "—"}</td>
                  <td><Badge tone={statusTone(a.status)}>{a.status}</Badge></td>
                  <td>{a.reminderSent ? <Badge tone="green">Sent</Badge> : <Badge tone="gray">Not sent</Badge>}</td>
                  <td>
                    <div className="row-actions">
                      {a.status === "Scheduled" && <button className="icon-btn" title="Confirm" onClick={() => setStatus(a, "Confirmed")}><Check size={15} /></button>}
                      {a.status === "Confirmed" && <button className="icon-btn" title="Mark completed" onClick={() => setStatus(a, "Completed")}><Check size={15} /></button>}
                      {["Scheduled", "Confirmed"].includes(a.status) && <button className="icon-btn" title="Cancel" onClick={() => setStatus(a, "Cancelled")}><X size={15} /></button>}
                      {!a.reminderSent && a.status !== "Cancelled" && <button className="icon-btn" title="Send reminder (Demo/Mock)" onClick={() => sendReminder(a)}><Bell size={15} /></button>}
                      <button className="icon-btn" title="Reschedule / edit" onClick={() => openEdit(a)}><Pencil size={15} /></button>
                      <button className="icon-btn danger" title="Delete" onClick={() => setConfirmDel(a)}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.mode === "create" ? "New appointment" : "Reschedule / edit appointment"}>
        <div className="form-grid">
          <Field label="Patient *" error={errors.patientId}>
            <select value={form.patientId} onChange={e => setForm({ ...form, patientId: e.target.value })}>
              <option value="">Select patient…</option>
              {db.patients.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Staff member *" error={errors.doctorId}>
            <select value={form.doctorId} onChange={e => setForm({ ...form, doctorId: e.target.value })}>
              <option value="">Select staff…</option>
              {db.doctors.map(d => <option key={d.id} value={d.id}>{d.name} — {d.specialty}</option>)}
            </select>
          </Field>
          <Field label="Date *" error={errors.date}><input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Time *" error={errors.time}><input type="time" value={form.time} onChange={e => setForm({ ...form, time: e.target.value })} /></Field>
          <Field label="Duration (minutes)" error={errors.duration}><input type="number" min="5" step="5" value={form.duration} onChange={e => setForm({ ...form, duration: e.target.value })} /></Field>
          <Field label="Type"><select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>{types.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Status"><select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{statuses.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Reason"><input value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="e.g. BP review" /></Field>
          <Field label="Notes" full><textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? "Saving…" : modal?.mode === "create" ? "Book appointment" : "Save changes"}</button>
        </div>
      </Modal>

      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} onConfirm={doDelete} title="Delete appointment" message="Delete this appointment permanently?" confirmLabel="Delete" danger />
    </div>
  );
}
