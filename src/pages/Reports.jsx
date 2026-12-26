import React, { useMemo, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { useApp } from "../context.jsx";
import { Badge, statusTone, EmptyState } from "../components/ui.jsx";
import { fmtPKR, fmtDate, invoiceTotal, invoicePaid, todayISO } from "../services/db.js";

export default function Reports() {
  const { db, toast } = useApp();
  const [from, setFrom] = useState(todayISO().slice(0, 7) + "-01");
  const [to, setTo] = useState(todayISO());
  const [kind, setKind] = useState("all");

  const inRange = iso => iso >= from && iso <= to;
  const data = useMemo(() => {
    const appts = db.appointments.filter(a => inRange(a.date));
    const invs = db.invoices.filter(i => inRange(i.date));
    const pays = db.payments.filter(p => inRange(p.date));
    const exps = db.expenses.filter(e => inRange(e.date));
    const billed = invs.reduce((s, i) => s + invoiceTotal(i), 0);
    const collected = pays.reduce((s, p) => s + Number(p.amount), 0);
    const expTotal = exps.reduce((s, e) => s + Number(e.amount), 0);
    const byDay = {};
    pays.forEach(p => { byDay[p.date] = (byDay[p.date] || 0) + Number(p.amount); });
    const days = Object.keys(byDay).sort();
    const maxDay = Math.max(1, ...days.map(d => byDay[d]));
    const byCategory = {};
    exps.forEach(e => { byCategory[e.category] = (byCategory[e.category] || 0) + Number(e.amount); });
    const apptByStatus = {};
    appts.forEach(a => { apptByStatus[a.status] = (apptByStatus[a.status] || 0) + 1; });
    return { appts, invs, pays, exps, billed, collected, expTotal, net: collected - expTotal, days, byDay, maxDay, byCategory, apptByStatus };
  }, [db, from, to]);

  function exportCSV() {
    const rows = [["Type", "Date", "Detail", "Amount"]];
    data.invs.forEach(i => rows.push(["Invoice", i.date, i.id, invoiceTotal(i)]));
    data.pays.forEach(p => rows.push(["Payment", p.date, p.invoiceId, p.amount]));
    data.exps.forEach(e => rows.push(["Expense", e.date, e.description, -Number(e.amount)]));
    const csv = rows.map(r => r.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = `clinicflow-report-${from}-to-${to}.csv`; a.click();
    URL.revokeObjectURL(url);
    toast("Report CSV downloaded");
  }

  const show = k => kind === "all" || kind === k;

  return (
    <div>
      <div className="page-head">
        <div><h1>Reports</h1><p>Operational & financial reporting with date filters</p></div>
        <div className="spacer" />
        <button className="btn btn-ghost" onClick={exportCSV}><Download size={15} /> Export CSV</button>
      </div>

      <div className="card mb">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <label className="small">From <input type="date" className="filter-select" value={from} onChange={e => setFrom(e.target.value)} /></label>
          <label className="small">To <input type="date" className="filter-select" value={to} onChange={e => setTo(e.target.value)} /></label>
          <select className="filter-select" value={kind} onChange={e => setKind(e.target.value)} aria-label="Report type">
            <option value="all">All reports</option><option value="financial">Financial</option><option value="operational">Operational</option>
          </select>
          <span className="small muted">{data.appts.length} appointments · {data.invs.length} invoices · {data.pays.length} payments · {data.exps.length} expenses in range</span>
        </div>
      </div>

      {data.appts.length + data.invs.length + data.pays.length + data.exps.length === 0 ? (
        <div className="card"><EmptyState icon={BarChart3} title="No data in this range" subtitle="Widen the date range to see results." /></div>
      ) : (
        <div className="grid grid-2">
          {show("financial") && (
            <div className="card">
              <h2>Financial summary</h2>
              <p className="card-sub">{fmtDate(from)} → {fmtDate(to)}</p>
              <dl className="kv">
                <dt>Billed</dt><dd>{fmtPKR(data.billed)}</dd>
                <dt>Collected</dt><dd>{fmtPKR(data.collected)}</dd>
                <dt>Expenses</dt><dd>{fmtPKR(data.expTotal)}</dd>
                <dt>Net</dt><dd><strong>{fmtPKR(data.net)}</strong></dd>
                <dt>Collection rate</dt><dd>{data.billed ? Math.round((data.collected / data.billed) * 100) : 0}%</dd>
              </dl>
              <h3 style={{ fontSize: 14, margin: "16px 0 8px" }}>Daily collections</h3>
              {data.days.length === 0 ? <p className="small muted">No payments in range.</p> : (
                <div className="chart-bar">
                  {data.days.map(d => (
                    <div key={d} className="chart-col">
                      <span className="chart-val">{fmtPKR(data.byDay[d])}</span>
                      <div className="chart-fill" style={{ height: `${Math.max(4, (data.byDay[d] / data.maxDay) * 100)}px` }} />
                      <span className="chart-label">{d.slice(5)}</span>
                    </div>
                  ))}
                </div>
              )}
              <h3 style={{ fontSize: 14, margin: "16px 0 8px" }}>Expenses by category</h3>
              {Object.keys(data.byCategory).length === 0 ? <p className="small muted">No expenses in range.</p> : Object.entries(data.byCategory).map(([c, v]) => (
                <div key={c} className="list-row"><span style={{ flex: 1 }}>{c}</span><strong>{fmtPKR(v)}</strong></div>
              ))}
            </div>
          )}
          {show("operational") && (
            <div className="card">
              <h2>Operational summary</h2>
              <p className="card-sub">Appointments & workload in range</p>
              <dl className="kv">
                <dt>Total appointments</dt><dd>{data.appts.length}</dd>
                <dt>Completed</dt><dd>{data.apptByStatus["Completed"] || 0}</dd>
                <dt>Cancelled</dt><dd>{data.apptByStatus["Cancelled"] || 0}</dd>
                <dt>No-shows</dt><dd>{data.apptByStatus["No-show"] || 0}</dd>
                <dt>New patients</dt><dd>{db.patients.filter(p => inRange((p.createdAt || "").slice(0, 10))).length}</dd>
                <dt>New IG leads</dt><dd>{db.leads.filter(l => inRange((l.createdAt || "").slice(0, 10))).length}</dd>
              </dl>
              <h3 style={{ fontSize: 14, margin: "16px 0 8px" }}>Appointments by status</h3>
              {Object.keys(data.apptByStatus).length === 0 ? <p className="small muted">No appointments in range.</p> : Object.entries(data.apptByStatus).map(([s, n]) => (
                <div key={s} className="list-row"><span style={{ flex: 1 }}><Badge tone={statusTone(s)}>{s}</Badge></span><strong>{n}</strong></div>
              ))}
              <h3 style={{ fontSize: 14, margin: "16px 0 8px" }}>Top staff by appointments</h3>
              {(() => {
                const counts = {};
                data.appts.forEach(a => { counts[a.doctorId] = (counts[a.doctorId] || 0) + 1; });
                const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
                if (!top.length) return <p className="small muted">No data.</p>;
                return top.map(([id, n]) => <div key={id} className="list-row"><span style={{ flex: 1 }}>{db.doctors.find(d => d.id === id)?.name || "—"}</span><strong>{n}</strong></div>);
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
