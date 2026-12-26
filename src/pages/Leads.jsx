import React, { useMemo, useState } from "react";
import { Instagram, Pencil, Trash2, UserPlus, CalendarPlus, Phone, Mail, MessageCircle, RefreshCw, Unplug, Plug, Eye, EyeOff } from "lucide-react";
import { useApp } from "../context.jsx";
import { Badge, statusTone, Modal, ConfirmDialog, Field, EmptyState, SearchBar, StatCard } from "../components/ui.jsx";
import { api, fmtDate } from "../services/db.js";

const leadStatuses = ["New", "Contacted", "Qualified", "Converted", "Lost"];
const followUps = ["Not contacted", "Follow-up scheduled", "Ready to book", "Converted", "No response"];
const accounts = ["@clinicflow.medical", "@clinicflow.islamabad", "@clinicflow.wellness"];

export default function Leads() {
  const { db, run, toast } = useApp();
  const [q, setQ] = useState(""); const [statusFilter, setStatusFilter] = useState("All");
  const [detail, setDetail] = useState(null);
  const [editForm, setEditForm] = useState({ status: "", followUpStatus: "", notes: "", assignedTo: "", phone: "", email: "" });
  const [confirmDel, setConfirmDel] = useState(null);
  const [convertMode, setConvertMode] = useState(null); // 'patient' | 'appointment'
  const [apiKey, setApiKey] = useState(""); const [showKey, setShowKey] = useState(false);
  const [account, setAccount] = useState(accounts[0]);
  const [zernioMsg, setZernioMsg] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const z = db.integration.zernio;
  const maskedKey = z.apiKey ? z.apiKey.slice(0, 4) + "••••••••" + z.apiKey.slice(-4) : "—";

  const filtered = useMemo(() => {
    let list = [...db.leads];
    if (statusFilter !== "All") list = list.filter(l => l.status === statusFilter);
    if (q.trim()) { const s = q.toLowerCase(); list = list.filter(l => [l.name, l.instagramHandle, l.phone, l.interest, l.message].join(" ").toLowerCase().includes(s)); }
    return list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  }, [db, q, statusFilter]);

  const counts = useMemo(() => ({
    total: db.leads.length,
    newOnes: db.leads.filter(l => l.status === "New").length,
    qualified: db.leads.filter(l => l.status === "Qualified").length,
    converted: db.leads.filter(l => l.status === "Converted").length,
  }), [db]);

  const detailLead = detail ? db.leads.find(l => l.id === detail) : null;
  function openDetail(l) { setDetail(l.id); setEditForm({ status: l.status, followUpStatus: l.followUpStatus, notes: l.notes || "", assignedTo: l.assignedTo || "", phone: l.phone || "", email: l.email || "" }); }
  function saveLead() { try { run(() => api.updateLead(detail, editForm), "Lead updated"); } catch {} }
  function doDelete() { try { run(() => api.deleteLead(confirmDel.id), "Lead deleted"); setConfirmDel(null); setDetail(null); } catch {} }
  function doConvert() {
    try {
      const r = run(() => api.convertLead(detail, convertMode), convertMode === "appointment" ? "Lead converted + appointment booked" : "Lead converted to patient");
      setConvertMode(null); setDetail(null);
      toast(`Created patient: ${r.patient.name}`);
    } catch {}
  }
  function connect() {
    setZernioMsg(null);
    try { run(() => api.zernioConnect(apiKey, account), "Zernio connected (Demo/Mock)"); setZernioMsg({ kind: "success", text: "Connected in Demo/Mock mode. No real API request was made — responses are simulated locally." }); setApiKey(""); }
    catch (e) { setZernioMsg({ kind: "error", text: e?.message || "Connection failed" }); }
  }
  function disconnect() { run(() => api.zernioDisconnect(), "Zernio disconnected"); setZernioMsg({ kind: "info", text: "Disconnected. The stored API key remains masked locally for demo purposes." }); }
  function sync() {
    setSyncing(true);
    setTimeout(() => {
      try { run(() => api.zernioSync(), "Sync completed (Demo/Mock)"); setZernioMsg({ kind: "success", text: "Sync completed (Demo/Mock) — 0 new leads fetched. This is a simulated response; no live Instagram data was retrieved." }); }
      catch (e) { setZernioMsg({ kind: "error", text: e?.message }); }
      setSyncing(false);
    }, 900);
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>Instagram Lead Inbox</h1><p>Leads from Instagram DMs, comments & story replies · Demo/Mock data</p></div>
      </div>

      <div className="banner banner-demo"><Instagram size={16} style={{ flexShrink: 0, marginTop: 2 }} /><div><strong>Demo/Mock mode.</strong> Leads below are fictional sample records. The Zernio adapter is replaceable — no live Instagram connection exists until a real supported API request succeeds.</div></div>

      <div className="grid grid-4 mb">
        <StatCard icon={Instagram} label="Total leads" value={counts.total} tone="purple" />
        <StatCard icon={MessageCircle} label="New" value={counts.newOnes} tone="amber" />
        <StatCard icon={Phone} label="Qualified" value={counts.qualified} tone="blue" />
        <StatCard icon={UserPlus} label="Converted" value={counts.converted} tone="teal" />
      </div>

      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <div>
          <div className="toolbar">
            <SearchBar value={q} onChange={setQ} placeholder="Search name, handle, interest…" />
            <select className="filter-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} aria-label="Filter by status">
              <option>All</option>{leadStatuses.map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
          {filtered.length === 0 ? <div className="card"><EmptyState icon={Instagram} title="No leads found" subtitle="Try a different search or filter." /></div> : (
            <div className="table-wrap"><table>
              <thead><tr><th>Lead</th><th>Interest</th><th>Source</th><th>Status</th><th>Follow-up</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
              <tbody>{filtered.map(l => (
                <tr key={l.id} className="clickable" onClick={() => openDetail(l)}>
                  <td><strong>{l.name}</strong><div className="small muted">{l.instagramHandle} · {fmtDate(l.createdAt)}</div></td>
                  <td>{l.interest}</td><td>{l.source}</td>
                  <td><Badge tone={statusTone(l.status)}>{l.status}</Badge></td>
                  <td><span className="small">{l.followUpStatus}</span></td>
                  <td><div className="row-actions" onClick={e => e.stopPropagation()}>
                    <button className="icon-btn" title="View" onClick={() => openDetail(l)}><Pencil size={15} /></button>
                    <button className="icon-btn danger" title="Delete" onClick={() => setConfirmDel(l)}><Trash2 size={15} /></button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>

        <div className="card">
          <h2>Zernio integration</h2>
          <p className="card-sub">Instagram lead sync via Zernio · adapter is replaceable</p>
          <div className="flex mb">
            <Badge tone={z.connected ? "green" : "gray"}>{z.connected ? "● Connected (Demo/Mock)" : "○ Not connected"}</Badge>
            <span className="small muted">{z.status}</span>
          </div>
          {zernioMsg && <div className={`banner ${zernioMsg.kind === "success" ? "banner-success" : zernioMsg.kind === "error" ? "banner-error" : "banner-info"}`}>{zernioMsg.text}</div>}
          <dl className="kv mb">
            <dt>API key</dt><dd className="masked">{z.apiKey ? (showKey ? z.apiKey : maskedKey) : "Not set"}</dd>
            <dt>Account</dt><dd>{z.account || "—"}</dd>
            <dt>Last sync</dt><dd>{z.lastSync ? fmtDate(z.lastSync) + " " + new Date(z.lastSync).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "Never"}</dd>
            <dt>Webhook</dt><dd className="small" style={{ wordBreak: "break-all" }}>{z.webhookUrl}</dd>
          </dl>
          <div className="form-grid">
            <Field label="Zernio API key" hint="Demo mode: any key of 8+ characters. Never share real keys.">
              <div className="flex">
                <input type={showKey ? "text" : "password"} value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="zernio_…" style={{ flex: 1, border: "1px solid var(--line)", borderRadius: 10, padding: 9 }} />
                <button className="icon-btn" onClick={() => setShowKey(!showKey)} aria-label="Show/hide key">{showKey ? <EyeOff size={15} /> : <Eye size={15} />}</button>
              </div>
            </Field>
            <Field label="Instagram account">
              <select value={account} onChange={e => setAccount(e.target.value)}>{accounts.map(a => <option key={a}>{a}</option>)}</select>
            </Field>
          </div>
          <div className="flex mt">
            {!z.connected ? <button className="btn btn-primary" onClick={connect}><Plug size={15} /> Connect (Demo/Mock)</button> : (
              <>
                <button className="btn btn-primary" disabled={syncing} onClick={sync}><RefreshCw size={15} className={syncing ? "spin" : ""} /> {syncing ? "Syncing…" : "Sync now (Demo/Mock)"}</button>
                <button className="btn btn-ghost" onClick={disconnect}><Unplug size={15} /> Disconnect</button>
              </>
            )}
          </div>
          <div className="form-grid mt">
            <Field label="Auto-sync"><select value={z.autoSync ? "on" : "off"} onChange={e => run(() => api.updateZernioSettings({ autoSync: e.target.value === "on" }), "Setting saved")}><option value="on">Enabled</option><option value="off">Disabled</option></select></Field>
            <Field label="Sync frequency"><select value={z.syncFrequency} onChange={e => run(() => api.updateZernioSettings({ syncFrequency: e.target.value }), "Setting saved")}><option>Every 15 minutes</option><option>Every hour</option><option>Daily</option><option>Manual only</option></select></Field>
          </div>
          <p className="small muted mt"><Mail size={12} style={{ verticalAlign: -2 }} /> Permissions requested (Demo): read Instagram DMs, comments & story replies; write replies. Errors will surface here with clear messaging — the app never claims a live connection without a successful real request.</p>
        </div>
      </div>

      <Modal open={!!detailLead} onClose={() => setDetail(null)} title={`Lead — ${detailLead?.name || ""}`} wide>
        {detailLead && (
          <div className="grid grid-2">
            <div>
              <dl className="kv">
                <dt>Instagram</dt><dd>{detailLead.instagramHandle}</dd>
                <dt>Source</dt><dd>{detailLead.source}</dd>
                <dt>Interest</dt><dd>{detailLead.interest}</dd>
                <dt>Received</dt><dd>{fmtDate(detailLead.createdAt)}</dd>
                <dt>Message</dt><dd>“{detailLead.message}”</dd>
              </dl>
              <h3 style={{ fontSize: 14, margin: "16px 0 8px" }}>Update lead</h3>
              <div className="form-grid">
                <Field label="Contact status"><select value={editForm.status} onChange={e => setEditForm({ ...editForm, status: e.target.value })}>{leadStatuses.map(s => <option key={s}>{s}</option>)}</select></Field>
                <Field label="Follow-up status"><select value={editForm.followUpStatus} onChange={e => setEditForm({ ...editForm, followUpStatus: e.target.value })}>{followUps.map(s => <option key={s}>{s}</option>)}</select></Field>
                <Field label="Phone"><input value={editForm.phone} onChange={e => setEditForm({ ...editForm, phone: e.target.value })} /></Field>
                <Field label="Email"><input value={editForm.email} onChange={e => setEditForm({ ...editForm, email: e.target.value })} /></Field>
                <Field label="Assigned staff"><select value={editForm.assignedTo} onChange={e => setEditForm({ ...editForm, assignedTo: e.target.value })}><option value="">Unassigned</option>{db.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
                <Field label="Notes" full><textarea rows={3} value={editForm.notes} onChange={e => setEditForm({ ...editForm, notes: e.target.value })} /></Field>
              </div>
              <div className="flex mt">
                <button className="btn btn-primary" onClick={saveLead}>Save changes</button>
                {detailLead.status !== "Converted" && (
                  <>
                    <button className="btn btn-ghost" onClick={() => setConvertMode("patient")}><UserPlus size={14} /> Convert to patient</button>
                    <button className="btn btn-ghost" onClick={() => setConvertMode("appointment")}><CalendarPlus size={14} /> Convert + book appointment</button>
                  </>
                )}
                {detailLead.status === "Converted" && <Badge tone="green">Converted ✓</Badge>}
              </div>
            </div>
            <div>
              <h3 style={{ fontSize: 14 }}>Qualification checklist</h3>
              <ul className="small" style={{ paddingLeft: 18, margin: "8px 0" }}>
                <li>Has phone number: <strong>{detailLead.phone ? "Yes" : "No"}</strong></li>
                <li>Has stated interest: <strong>{detailLead.interest ? "Yes" : "No"}</strong></li>
                <li>Assigned staff: <strong>{detailLead.assignedTo ? db.doctors.find(d => d.id === detailLead.assignedTo)?.name || "—" : "No"}</strong></li>
                <li>Follow-up: <strong>{detailLead.followUpStatus}</strong></li>
              </ul>
              <div className="banner banner-info"><MessageCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} /><span>Conversion creates a real patient record (and optionally an appointment) in the mock backend. The lead is then marked Converted.</span></div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!convertMode} onClose={() => setConvertMode(null)} onConfirm={doConvert} title="Convert lead?" message={convertMode === "appointment" ? `Create a patient record for ${detailLead?.name} AND book an appointment today at 10:00 with the assigned staff member?` : `Create a patient record for ${detailLead?.name} from this Instagram lead?`} confirmLabel="Convert" />
      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} onConfirm={doDelete} title="Delete lead" message={`Delete lead ${confirmDel?.name}?`} confirmLabel="Delete" danger />
    </div>
  );
}
