import React from "react";
import { X, AlertCircle, CheckCircle2, Info, Loader2 } from "lucide-react";

export function Badge({ children, tone = "gray" }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
export function statusTone(s) {
  const map = { Active:"green", Available:"green", Paid:"green", Completed:"green", Converted:"green", Confirmed:"blue", Scheduled:"amber", Partial:"amber", Pending:"amber", Contacted:"blue", Qualified:"purple", New:"gray", Unpaid:"red", Overdue:"red", Cancelled:"red", "No-show":"red", Lost:"red", "On Leave":"amber", Inactive:"gray" };
  return map[s] || "gray";
}
export function EmptyState({ icon: Icon, title, subtitle, action }) {
  return (
    <div className="empty">
      {Icon && <div className="empty-icon"><Icon size={28} /></div>}
      <h3>{title}</h3>
      {subtitle && <p>{subtitle}</p>}
      {action}
    </div>
  );
}
export function LoadingState({ label = "Loading…" }) {
  return <div className="loading"><Loader2 className="spin" size={22} /><span>{label}</span></div>;
}
export function ErrorState({ message, onRetry }) {
  return (
    <div className="error-box" role="alert">
      <AlertCircle size={20} />
      <div><strong>Something went wrong</strong><p>{message || "An unexpected error occurred."}</p></div>
      {onRetry && <button className="btn btn-ghost" onClick={onRetry}>Retry</button>}
    </div>
  );
}
export function Modal({ open, onClose, title, children, wide }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`modal ${wide ? "modal-wide" : ""}`} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = "Confirm", danger }) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="confirm-msg">{message}</p>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className={`btn ${danger ? "btn-danger" : "btn-primary"}`} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}
export function Toasts({ toasts }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          {t.kind === "success" ? <CheckCircle2 size={16} /> : t.kind === "error" ? <AlertCircle size={16} /> : <Info size={16} />}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
export function Field({ label, error, children, hint, full }) {
  return (
    <label className={`field${full ? " full" : ""}`}>
      <span className="field-label">{label}</span>
      {children}
      {error && <span className="field-error">{error}</span>}
      {hint && !error && <span className="field-hint">{hint}</span>}
    </label>
  );
}
export function Avatar({ name, color, size = 36 }) {
  const initials = (name || "?").replace(/^Dr\.\s*/, "").split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
  return <span className="avatar" style={{ background: color || "#0F766E", width: size, height: size, fontSize: size * 0.36 }}>{initials}</span>;
}
export function Pagination({ page, total, perPage, onPage }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages <= 1) return null;
  return (
    <div className="pagination">
      <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>← Prev</button>
      <span>Page {page} of {pages} · {total} items</span>
      <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next →</button>
    </div>
  );
}
export function SearchBar({ value, onChange, placeholder }) {
  return (
    <div className="searchbar">
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}
export function StatCard({ icon: Icon, label, value, sub, tone }) {
  return (
    <div className={`stat-card tone-${tone || "teal"}`}>
      <div className="stat-icon">{Icon && <Icon size={20} />}</div>
      <div><div className="stat-value">{value}</div><div className="stat-label">{label}</div>{sub && <div className="stat-sub">{sub}</div>}</div>
    </div>
  );
}
