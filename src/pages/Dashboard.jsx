import React, { useMemo } from "react";
import { CalendarCheck, Users, Wallet, Instagram, ArrowRight, TrendingUp } from "lucide-react";
import { useApp } from "../context.jsx";
import { StatCard, Badge, statusTone, EmptyState } from "../components/ui.jsx";
import { invoiceTotal, invoicePaid, fmtPKR, fmtDate, todayISO } from "../services/db.js";

export default function Dashboard({ go }) {
  const { db } = useApp();
  const today = todayISO();
  const stats = useMemo(() => {
    const todays = db.appointments.filter(a => a.date === today && a.status !== "Cancelled");
    const revenue = db.invoices.reduce((s, inv) => s + invoicePaid(db, inv.id), 0);
    const outstanding = db.invoices.reduce((s, inv) => s + Math.max(0, invoiceTotal(inv) - invoicePaid(db, inv.id)), 0);
    const newLeads = db.leads.filter(l => l.status === "New").length;
    const monthRevenue = db.payments.filter(p => (p.date || "").startsWith(today.slice(0, 7))).reduce((s, p) => s + Number(p.amount), 0);
    return { todays, revenue, outstanding, newLeads, monthRevenue };
  }, [db, today]);

  const upcoming = [...db.appointments].filter(a => a.date >= today && ["Scheduled", "Confirmed"].includes(a.status)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 6);
  const recentActivity = (db.activity || []).slice(0, 8);
  const byStatus = ["Scheduled", "Confirmed", "Completed", "Cancelled", "No-show"].map(s => ({ s, n: db.appointments.filter(a => a.status === s).length }));
  const maxStatus = Math.max(1, ...byStatus.map(x => x.n));

  const patientName = id => db.patients.find(p => p.id === id)?.name || "—";
  const doctorName = id => db.doctors.find(d => d.id === id)?.name || "—";

  return (
    <div>
      <div className="page-head">
        <div><h1>Overview</h1><p>{db.clinic.name} · {fmtDate(today)} · Demo data (fictional records)</p></div>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={() => go("appointments")}>+ New appointment</button>
        <button className="btn btn-ghost" onClick={() => go("patients")}>+ Add patient</button>
      </div>

      <div className="grid grid-4 mb">
        <StatCard icon={CalendarCheck} label="Today's appointments" value={stats.todays.length} sub={`${stats.todays.filter(a=>a.status==="Confirmed").length} confirmed`} tone="teal" />
        <StatCard icon={Users} label="Total patients" value={db.patients.length} sub="Active records" tone="blue" />
        <StatCard icon={Wallet} label="Collected revenue" value={fmtPKR(stats.revenue)} sub={`${fmtPKR(stats.outstanding)} outstanding`} tone="amber" />
        <StatCard icon={Instagram} label="New IG leads" value={stats.newLeads} sub="Awaiting first contact" tone="purple" />
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h2>Upcoming appointments</h2>
          <p className="card-sub">Next scheduled & confirmed visits</p>
          {upcoming.length === 0 ? <EmptyState title="No upcoming appointments" subtitle="Book one from the Appointments page." /> : (
            <div>
              {upcoming.map(a => (
                <div key={a.id} className="list-row">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{patientName(a.patientId)}</strong> <span className="muted">with {doctorName(a.doctorId)}</span>
                    <div className="small muted">{fmtDate(a.date)} · {a.time} · {a.type} · {a.reason}</div>
                  </div>
                  <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                </div>
              ))}
              <button className="btn btn-ghost btn-sm mt" onClick={() => go("calendar")}>Open calendar <ArrowRight size={14} /></button>
            </div>
          )}
        </div>

        <div>
          <div className="card mb">
            <h2>Appointments by status</h2>
            <p className="card-sub">All-time distribution</p>
            {byStatus.map(({ s, n }) => (
              <div key={s} style={{ marginBottom: 10 }}>
                <div className="flex" style={{ justifyContent: "space-between" }}><span className="small"><Badge tone={statusTone(s)}>{s}</Badge></span><strong>{n}</strong></div>
                <div className="progress mt"><div style={{ width: `${(n / maxStatus) * 100}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="card">
            <h2>Recent activity</h2>
            <p className="card-sub">Latest actions in the mock backend</p>
            {recentActivity.length === 0 ? <EmptyState title="No activity yet" /> : recentActivity.map(a => (
              <div key={a.id} className="list-row"><div style={{ flex: 1 }}><div>{a.text}</div><div className="small muted">{fmtDate(a.time)} · {new Date(a.time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</div></div></div>
            ))}
          </div>
        </div>
      </div>

      <div className="card mt">
        <h2>Revenue this month</h2>
        <p className="card-sub">{fmtPKR(stats.monthRevenue)} collected from payments dated in {today.slice(0, 7)} · See Finance & Reports for detail</p>
        <div className="flex">
          <button className="btn btn-ghost" onClick={() => go("finance")}>Open finance <ArrowRight size={14} /></button>
          <button className="btn btn-ghost" onClick={() => go("reports")}>Open reports <ArrowRight size={14} /></button>
          <button className="btn btn-ghost" onClick={() => go("leads")}>Open lead inbox <ArrowRight size={14} /></button>
          <span className="small muted"><TrendingUp size={13} style={{ verticalAlign: -2 }} /> All figures derive from the local mock database.</span>
        </div>
      </div>
    </div>
  );
}
