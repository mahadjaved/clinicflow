import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays, Plus } from "lucide-react";
import { useApp } from "../context.jsx";
import { Badge, statusTone, Modal, EmptyState } from "../components/ui.jsx";
import { fmtDate, todayISO } from "../services/db.js";

function addDays(iso, n) { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
function startOfWeek(iso) { const d = new Date(iso + "T00:00:00"); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); return d.toISOString().slice(0, 10); }
function startOfMonth(iso) { return iso.slice(0, 7) + "-01"; }
const colorFor = s => ({ Scheduled: "#FEF3C7", Confirmed: "#DBEAFE", Completed: "#D1FAE5", Cancelled: "#FEE2E2", "No-show": "#FEE2E2" }[s] || "#F1F5F9");

export default function Calendar({ go }) {
  const { db } = useApp();
  const [view, setView] = useState("month");
  const [cursor, setCursor] = useState(todayISO());
  const [selected, setSelected] = useState(null);

  const patientName = id => db.patients.find(p => p.id === id)?.name || "—";
  const doctorName = id => db.doctors.find(d => d.id === id)?.name || "—";
  const byDate = useMemo(() => {
    const m = {};
    db.appointments.forEach(a => { (m[a.date] = m[a.date] || []).push(a); });
    Object.values(m).forEach(list => list.sort((a, b) => a.time.localeCompare(b.time)));
    return m;
  }, [db]);

  let days = [];
  if (view === "day") days = [cursor];
  else if (view === "week") { const s = startOfWeek(cursor); days = Array.from({ length: 7 }, (_, i) => addDays(s, i)); }
  else { const s = startOfMonth(cursor); const first = new Date(s + "T00:00:00"); const startDay = (first.getDay() + 6) % 7; const base = addDays(s, -startDay); days = Array.from({ length: 42 }, (_, i) => addDays(base, i)); }

  function move(dir) {
    if (view === "day") setCursor(addDays(cursor, dir));
    else if (view === "week") setCursor(addDays(cursor, dir * 7));
    else { const d = new Date(cursor + "T00:00:00"); d.setMonth(d.getMonth() + dir); setCursor(d.toISOString().slice(0, 10)); }
  }
  const title = view === "day" ? fmtDate(cursor) : view === "week" ? `Week of ${fmtDate(days[0])}` : new Date(cursor + "T00:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <div>
      <div className="page-head">
        <div><h1>Calendar</h1><p>{title} · click an appointment for details</p></div>
        <div className="spacer" />
        <div className="flex">
          <button className="icon-btn" onClick={() => move(-1)} aria-label="Previous"><ChevronLeft size={16} /></button>
          <button className="btn btn-ghost btn-sm" onClick={() => setCursor(todayISO())}>Today</button>
          <button className="icon-btn" onClick={() => move(1)} aria-label="Next"><ChevronRight size={16} /></button>
          {(["day", "week", "month"]).map(v => (
            <button key={v} className={`btn btn-sm ${view === v ? "btn-primary" : "btn-ghost"}`} onClick={() => setView(v)}>{v[0].toUpperCase() + v.slice(1)}</button>
          ))}
          <button className="btn btn-primary btn-sm" onClick={() => go("appointments")}><Plus size={14} /> New</button>
        </div>
      </div>

      {view === "month" && <div className="grid" style={{ gridTemplateColumns: "repeat(7,1fr)", gap: 6, marginBottom: 6 }}>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => <div key={d} className="small muted" style={{ textAlign: "center", fontWeight: 700 }}>{d}</div>)}</div>}

      <div className="cal-grid" style={{ gridTemplateColumns: view === "day" ? "1fr" : view === "week" ? "repeat(7,1fr)" : "repeat(7,1fr)" }}>
        {days.map(date => {
          const list = byDate[date] || [];
          const inMonth = view !== "month" || date.startsWith(cursor.slice(0, 7));
          return (
            <div key={date} className={`cal-cell ${!inMonth ? "other" : ""} ${date === todayISO() ? "today" : ""}`} style={view === "day" ? { minHeight: 320 } : {}}>
              <div className="cal-day">{new Date(date + "T00:00:00").getDate()}{view !== "month" && <span className="muted"> {new Date(date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short" })}</span>}</div>
              {list.slice(0, view === "day" ? 20 : 3).map(a => (
                <button key={a.id} className="cal-appt" style={{ background: colorFor(a.status) }} onClick={() => setSelected(a)} title={`${patientName(a.patientId)} · ${a.time}`}>
                  {a.time} {patientName(a.patientId)}
                </button>
              ))}
              {view !== "day" && list.length > 3 && <div className="small muted">+{list.length - 3} more</div>}
              {view === "day" && list.length === 0 && <EmptyState icon={CalendarDays} title="No appointments" subtitle="Nothing scheduled for this day." />}
            </div>
          );
        })}
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} title="Appointment details">
        {selected && (
          <div>
            <dl className="kv">
              <dt>Patient</dt><dd>{patientName(selected.patientId)}</dd>
              <dt>Staff</dt><dd>{doctorName(selected.doctorId)}</dd>
              <dt>When</dt><dd>{fmtDate(selected.date)} · {selected.time} ({selected.duration} min)</dd>
              <dt>Type</dt><dd>{selected.type}</dd>
              <dt>Reason</dt><dd>{selected.reason || "—"}</dd>
              <dt>Notes</dt><dd>{selected.notes || "—"}</dd>
              <dt>Status</dt><dd><Badge tone={statusTone(selected.status)}>{selected.status}</Badge></dd>
              <dt>Reminder</dt><dd>{selected.reminderSent ? "Sent" : "Not sent"}</dd>
            </dl>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => { setSelected(null); go("appointments"); }}>Manage in Appointments</button>
              <button className="btn btn-primary" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
