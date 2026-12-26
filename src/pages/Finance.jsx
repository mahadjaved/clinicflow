import React, { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Wallet, Receipt, Banknote, ArrowDownCircle } from "lucide-react";
import { useApp } from "../context.jsx";
import { Badge, statusTone, Modal, ConfirmDialog, Field, EmptyState, StatCard, SearchBar } from "../components/ui.jsx";
import { api, fmtPKR, fmtDate, invoiceTotal, invoicePaid, invoiceBalance, todayISO } from "../services/db.js";

export default function Finance() {
  const { db, run } = useApp();
  const [tab, setTab] = useState("invoices");
  const [q, setQ] = useState("");
  const [modal, setModal] = useState(null);
  const [invForm, setInvForm] = useState({ patientId: "", date: todayISO(), dueDate: "", items: [{ desc: "", qty: 1, price: "" }], tax: 0, discount: 0 });
  const [payForm, setPayForm] = useState({ invoiceId: "", amount: "", method: "Cash", date: todayISO(), reference: "" });
  const [expForm, setExpForm] = useState({ category: "Medical Supplies", description: "", amount: "", date: todayISO(), vendor: "", status: "Pending" });
  const [errors, setErrors] = useState({});
  const [confirmDel, setConfirmDel] = useState(null); const [saving, setSaving] = useState(false);
  const [detailInv, setDetailInv] = useState(null);

  const patientName = id => db.patients.find(p => p.id === id)?.name || "—";
  const totals = useMemo(() => {
    const billed = db.invoices.reduce((s, i) => s + invoiceTotal(i), 0);
    const collected = db.invoices.reduce((s, i) => s + invoicePaid(db, i.id), 0);
    const outstanding = billed - collected;
    const expenses = db.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    return { billed, collected, outstanding, expenses, net: collected - expenses };
  }, [db]);

  const filteredInvoices = useMemo(() => {
    let list = [...db.invoices];
    if (q.trim()) { const s = q.toLowerCase(); list = list.filter(i => patientName(i.patientId).toLowerCase().includes(s) || i.status.toLowerCase().includes(s)); }
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [db, q]);

  function openInvoice() { setInvForm({ patientId: "", date: todayISO(), dueDate: "", items: [{ desc: "", qty: 1, price: "" }], tax: 0, discount: 0 }); setErrors({}); setModal({ kind: "invoice", mode: "create" }); }
  function openEditInvoice(inv) { setInvForm({ ...inv, items: inv.items.map(i => ({ ...i })) }); setErrors({}); setModal({ kind: "invoice", mode: "edit", id: inv.id }); }
  function saveInvoice() {
    setSaving(true);
    const payload = { ...invForm, items: invForm.items.map(i => ({ ...i, qty: Number(i.qty) || 1, price: Number(i.price) || 0 })) };
    try {
      if (modal.mode === "create") run(() => api.createInvoice(payload), "Invoice created");
      else run(() => api.updateInvoice(modal.id, payload), "Invoice updated");
      setModal(null);
    } catch (e) { if (e?.errors) setErrors(e.errors); }
    setSaving(false);
  }
  function savePayment() {
    setSaving(true);
    try { run(() => api.recordPayment(payForm), "Payment recorded"); setModal(null); } catch {}
    setSaving(false);
  }
  function saveExpense() {
    setSaving(true);
    try {
      if (modal.mode === "create") run(() => api.createExpense(expForm), "Expense recorded");
      else run(() => api.updateExpense(modal.id, expForm), "Expense updated");
      setModal(null);
    } catch (e) { if (e?.errors) setErrors(e.errors); }
    setSaving(false);
  }
  function doDelete() {
    try {
      if (confirmDel.kind === "invoice") run(() => api.deleteInvoice(confirmDel.id), "Invoice deleted");
      else run(() => api.deleteExpense(confirmDel.id), "Expense deleted");
      setConfirmDel(null);
    } catch {}
  }
  function setItem(i, key, val) { const items = invForm.items.map((it, idx) => idx === i ? { ...it, [key]: val } : it); setInvForm({ ...invForm, items }); }
  const invTotalPreview = invForm.items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0) * (1 + (Number(invForm.tax) || 0) / 100) - (Number(invForm.discount) || 0);

  return (
    <div>
      <div className="page-head">
        <div><h1>Finance</h1><p>Invoices, payments, expenses & balances</p></div>
        <div className="spacer" />
        <div className="flex">
          {["invoices", "payments", "expenses"].map(t => <button key={t} className={`btn btn-sm ${tab === t ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
          <button className="btn btn-primary btn-sm" onClick={() => { if (tab === "invoices") openInvoice(); else if (tab === "payments") { setPayForm({ invoiceId: "", amount: "", method: "Cash", date: todayISO(), reference: "" }); setModal({ kind: "payment" }); } else { setExpForm({ category: "Medical Supplies", description: "", amount: "", date: todayISO(), vendor: "", status: "Pending" }); setModal({ kind: "expense", mode: "create" }); } }}>
            <Plus size={14} /> {tab === "invoices" ? "New invoice" : tab === "payments" ? "Record payment" : "Add expense"}
          </button>
        </div>
      </div>

      <div className="grid grid-4 mb">
        <StatCard icon={Receipt} label="Billed" value={fmtPKR(totals.billed)} tone="blue" />
        <StatCard icon={Banknote} label="Collected" value={fmtPKR(totals.collected)} tone="teal" />
        <StatCard icon={Wallet} label="Outstanding" value={fmtPKR(totals.outstanding)} tone="amber" />
        <StatCard icon={ArrowDownCircle} label="Net (collected − expenses)" value={fmtPKR(totals.net)} sub={`${fmtPKR(totals.expenses)} expenses`} tone="purple" />
      </div>

      {tab === "invoices" && (
        <>
          <div className="toolbar"><SearchBar value={q} onChange={setQ} placeholder="Search patient or status…" /></div>
          {filteredInvoices.length === 0 ? <div className="card"><EmptyState icon={Receipt} title="No invoices" subtitle="Create an invoice for a patient visit." action={<button className="btn btn-primary" onClick={openInvoice}><Plus size={15} /> New invoice</button>} /></div> : (
            <div className="table-wrap"><table>
              <thead><tr><th>Invoice</th><th>Patient</th><th>Date</th><th>Due</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
              <tbody>{filteredInvoices.map(inv => (
                <tr key={inv.id} className="clickable" onClick={() => setDetailInv(inv.id)}>
                  <td><strong>{inv.id.toUpperCase()}</strong></td><td>{patientName(inv.patientId)}</td><td>{fmtDate(inv.date)}</td><td>{fmtDate(inv.dueDate)}</td>
                  <td>{fmtPKR(invoiceTotal(inv))}</td><td>{fmtPKR(invoicePaid(db, inv.id))}</td><td><strong>{fmtPKR(invoiceBalance(db, inv))}</strong></td>
                  <td><Badge tone={statusTone(inv.status)}>{inv.status}</Badge></td>
                  <td><div className="row-actions" onClick={e => e.stopPropagation()}>
                    <button className="btn btn-ghost btn-sm" onClick={() => { setPayForm({ invoiceId: inv.id, amount: invoiceBalance(db, inv) || "", method: "Cash", date: todayISO(), reference: "" }); setModal({ kind: "payment" }); }}>Pay</button>
                    <button className="icon-btn" onClick={() => openEditInvoice(inv)}><Pencil size={15} /></button>
                    <button className="icon-btn danger" onClick={() => setConfirmDel({ ...inv, kind: "invoice" })}><Trash2 size={15} /></button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </>
      )}

      {tab === "payments" && (
        db.payments.length === 0 ? <div className="card"><EmptyState icon={Banknote} title="No payments yet" subtitle="Record a payment against an invoice." /></div> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Date</th><th>Invoice</th><th>Patient</th><th>Amount</th><th>Method</th><th>Reference</th></tr></thead>
            <tbody>{[...db.payments].sort((a, b) => b.date.localeCompare(a.date)).map(p => {
              const inv = db.invoices.find(i => i.id === p.invoiceId);
              return <tr key={p.id}><td>{fmtDate(p.date)}</td><td>{p.invoiceId.toUpperCase()}</td><td>{inv ? patientName(inv.patientId) : "—"}</td><td><strong>{fmtPKR(p.amount)}</strong></td><td>{p.method}</td><td>{p.reference}</td></tr>;
            })}</tbody>
          </table></div>
        )
      )}

      {tab === "expenses" && (
        db.expenses.length === 0 ? <div className="card"><EmptyState icon={ArrowDownCircle} title="No expenses" subtitle="Record clinic expenses here." /></div> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Vendor</th><th>Amount</th><th>Status</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
            <tbody>{[...db.expenses].sort((a, b) => b.date.localeCompare(a.date)).map(e => (
              <tr key={e.id}><td>{fmtDate(e.date)}</td><td>{e.category}</td><td>{e.description}</td><td>{e.vendor || "—"}</td><td><strong>{fmtPKR(e.amount)}</strong></td>
                <td><Badge tone={statusTone(e.status)}>{e.status}</Badge></td>
                <td><div className="row-actions">
                  <button className="icon-btn" onClick={() => { setExpForm({ ...e }); setModal({ kind: "expense", mode: "edit", id: e.id }); }}><Pencil size={15} /></button>
                  <button className="icon-btn danger" onClick={() => setConfirmDel({ ...e, kind: "expense" })}><Trash2 size={15} /></button>
                </div></td></tr>
            ))}</tbody>
          </table></div>
        )
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.kind === "invoice" ? (modal.mode === "create" ? "New invoice" : "Edit invoice") : modal?.kind === "payment" ? "Record payment" : (modal?.mode === "create" ? "Add expense" : "Edit expense")}>
        {modal?.kind === "invoice" && (
          <div>
            <div className="form-grid">
              <Field label="Patient *" error={errors.patientId}><select value={invForm.patientId} onChange={e => setInvForm({ ...invForm, patientId: e.target.value })}><option value="">Select…</option>{db.patients.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
              <Field label="Date"><input type="date" value={invForm.date} onChange={e => setInvForm({ ...invForm, date: e.target.value })} /></Field>
              <Field label="Due date"><input type="date" value={invForm.dueDate} onChange={e => setInvForm({ ...invForm, dueDate: e.target.value })} /></Field>
              <Field label="Tax %"><input type="number" min="0" value={invForm.tax} onChange={e => setInvForm({ ...invForm, tax: e.target.value })} /></Field>
              <Field label="Discount (PKR)"><input type="number" min="0" value={invForm.discount} onChange={e => setInvForm({ ...invForm, discount: e.target.value })} /></Field>
              <div />
            </div>
            {errors.items && <p className="field-error">{errors.items}</p>}
            <h3 style={{ fontSize: 14, margin: "14px 0 8px" }}>Line items</h3>
            {invForm.items.map((it, i) => (
              <div key={i} className="flex" style={{ marginBottom: 8 }}>
                <input style={{ flex: 2, border: "1px solid var(--line)", borderRadius: 8, padding: 8 }} placeholder="Description" value={it.desc} onChange={e => setItem(i, "desc", e.target.value)} />
                <input style={{ width: 70, border: "1px solid var(--line)", borderRadius: 8, padding: 8 }} type="number" min="1" value={it.qty} onChange={e => setItem(i, "qty", e.target.value)} aria-label="Quantity" />
                <input style={{ width: 110, border: "1px solid var(--line)", borderRadius: 8, padding: 8 }} type="number" min="0" placeholder="Price" value={it.price} onChange={e => setItem(i, "price", e.target.value)} aria-label="Price" />
                <button className="icon-btn danger" onClick={() => setInvForm({ ...invForm, items: invForm.items.filter((_, x) => x !== i) })} aria-label="Remove item"><Trash2 size={14} /></button>
              </div>
            ))}
            <button className="btn btn-ghost btn-sm" onClick={() => setInvForm({ ...invForm, items: [...invForm.items, { desc: "", qty: 1, price: "" }] })}><Plus size={13} /> Add item</button>
            <p className="mt"><strong>Total: {fmtPKR(Math.max(0, invTotalPreview))}</strong></p>
          </div>
        )}
        {modal?.kind === "payment" && (
          <div className="form-grid">
            <Field label="Invoice *"><select value={payForm.invoiceId} onChange={e => setPayForm({ ...payForm, invoiceId: e.target.value })}><option value="">Select…</option>{db.invoices.map(i => <option key={i.id} value={i.id}>{i.id.toUpperCase()} · {patientName(i.patientId)} · bal {fmtPKR(invoiceBalance(db, i))}</option>)}</select></Field>
            <Field label="Amount (PKR) *"><input type="number" min="0" value={payForm.amount} onChange={e => setPayForm({ ...payForm, amount: e.target.value })} /></Field>
            <Field label="Method"><select value={payForm.method} onChange={e => setPayForm({ ...payForm, method: e.target.value })}><option>Cash</option><option>Card</option><option>Bank Transfer</option><option>Mobile Wallet</option></select></Field>
            <Field label="Date"><input type="date" value={payForm.date} onChange={e => setPayForm({ ...payForm, date: e.target.value })} /></Field>
            <Field label="Reference" full><input value={payForm.reference} onChange={e => setPayForm({ ...payForm, reference: e.target.value })} placeholder="Auto-generated if blank" /></Field>
          </div>
        )}
        {modal?.kind === "expense" && (
          <div className="form-grid">
            <Field label="Category"><select value={expForm.category} onChange={e => setExpForm({ ...expForm, category: e.target.value })}><option>Staff Salaries</option><option>Medical Supplies</option><option>Laboratory</option><option>Utilities</option><option>Marketing</option><option>Maintenance</option><option>Other</option></select></Field>
            <Field label="Amount (PKR) *" error={errors.amount}><input type="number" min="0" value={expForm.amount} onChange={e => setExpForm({ ...expForm, amount: e.target.value })} /></Field>
            <Field label="Description *" error={errors.description} full><input value={expForm.description} onChange={e => setExpForm({ ...expForm, description: e.target.value })} /></Field>
            <Field label="Vendor"><input value={expForm.vendor} onChange={e => setExpForm({ ...expForm, vendor: e.target.value })} /></Field>
            <Field label="Date" error={errors.date}><input type="date" value={expForm.date} onChange={e => setExpForm({ ...expForm, date: e.target.value })} /></Field>
            <Field label="Status"><select value={expForm.status} onChange={e => setExpForm({ ...expForm, status: e.target.value })}><option>Pending</option><option>Paid</option></select></Field>
          </div>
        )}
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={saving} onClick={modal?.kind === "invoice" ? saveInvoice : modal?.kind === "payment" ? savePayment : saveExpense}>{saving ? "Saving…" : "Save"}</button>
        </div>
      </Modal>

      <Modal open={!!detailInv} onClose={() => setDetailInv(null)} title={`Invoice ${detailInv?.toUpperCase()}`}>
        {detailInv && (() => {
          const inv = db.invoices.find(i => i.id === detailInv); if (!inv) return null;
          const pays = db.payments.filter(p => p.invoiceId === inv.id);
          return (
            <div>
              <dl className="kv">
                <dt>Patient</dt><dd>{patientName(inv.patientId)}</dd>
                <dt>Date / Due</dt><dd>{fmtDate(inv.date)} / {fmtDate(inv.dueDate)}</dd>
                <dt>Status</dt><dd><Badge tone={statusTone(inv.status)}>{inv.status}</Badge></dd>
              </dl>
              <h3 style={{ fontSize: 14, margin: "14px 0 6px" }}>Items</h3>
              {inv.items.map((it, i) => <div key={i} className="list-row"><span style={{ flex: 1 }}>{it.desc} × {it.qty}</span><strong>{fmtPKR(it.qty * it.price)}</strong></div>)}
              <div className="list-row"><span style={{ flex: 1 }}>Total</span><strong>{fmtPKR(invoiceTotal(inv))}</strong></div>
              <div className="list-row"><span style={{ flex: 1 }}>Paid</span><strong>{fmtPKR(invoicePaid(db, inv.id))}</strong></div>
              <div className="list-row"><span style={{ flex: 1 }}>Balance</span><strong>{fmtPKR(invoiceBalance(db, inv))}</strong></div>
              <h3 style={{ fontSize: 14, margin: "14px 0 6px" }}>Payments</h3>
              {pays.length === 0 ? <p className="small muted">No payments recorded.</p> : pays.map(p => <div key={p.id} className="list-row"><span style={{ flex: 1 }}>{fmtDate(p.date)} · {p.method} · {p.reference}</span><strong>{fmtPKR(p.amount)}</strong></div>)}
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} onConfirm={doDelete} title="Delete" message="Delete this record permanently? Payments linked to an invoice will also be removed." confirmLabel="Delete" danger />
    </div>
  );
}
