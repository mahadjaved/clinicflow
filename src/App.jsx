import React, { useEffect, useState } from "react";
import {
  LayoutDashboard, Users, Stethoscope, CalendarCheck, CalendarDays,
  ClipboardList, Wallet, BarChart3, Instagram, Settings as SettingsIcon, Menu,
} from "lucide-react";
import { AppProvider, useApp } from "./context.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Patients from "./pages/Patients.jsx";
import Doctors from "./pages/Doctors.jsx";
import Appointments from "./pages/Appointments.jsx";
import Calendar from "./pages/Calendar.jsx";
import Services from "./pages/Services.jsx";
import Finance from "./pages/Finance.jsx";
import Reports from "./pages/Reports.jsx";
import Leads from "./pages/Leads.jsx";
import Settings from "./pages/Settings.jsx";

const NAV = [
  { key: "dashboard", label: "Overview", icon: LayoutDashboard, comp: Dashboard },
  { key: "patients", label: "Patients", icon: Users, comp: Patients },
  { key: "doctors", label: "Doctors & Staff", icon: Stethoscope, comp: Doctors },
  { key: "appointments", label: "Appointments", icon: CalendarCheck, comp: Appointments },
  { key: "calendar", label: "Calendar", icon: CalendarDays, comp: Calendar },
  { key: "services", label: "Services & Records", icon: ClipboardList, comp: Services },
  { key: "finance", label: "Finance", icon: Wallet, comp: Finance },
  { key: "reports", label: "Reports", icon: BarChart3, comp: Reports },
  { key: "leads", label: "Instagram Leads", icon: Instagram, comp: Leads },
  { key: "settings", label: "Settings", icon: SettingsIcon, comp: Settings },
];

function routeFromHash() {
  const h = window.location.hash.replace(/^#\/?/, "");
  return NAV.some(n => n.key === h) ? h : "dashboard";
}

function Shell() {
  const { db } = useApp();
  const [page, setPage] = useState(routeFromHash);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onHash = () => setPage(routeFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = key => { window.location.hash = "#/" + key; setPage(key); setMenuOpen(false); };
  const current = NAV.find(n => n.key === page) || NAV[0];
  const Page = current.comp;
  const newLeads = db.leads.filter(l => l.status === "New").length;
  const todayLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="app">
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
      <aside className={`sidebar ${menuOpen ? "open" : ""}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div className="logo">ClinicFlow</div>
          <div className="tag">{db.clinic.tagline || "Clinic Management CRM"}</div>
        </div>
        <nav className="nav">
          <div className="nav-section">Clinic</div>
          {NAV.slice(0, 6).map(n => (
            <button key={n.key} className={`nav-item ${page === n.key ? "active" : ""}`} onClick={() => go(n.key)} aria-current={page === n.key ? "page" : undefined}>
              <n.icon size={17} /><span>{n.label}</span>
            </button>
          ))}
          <div className="nav-section">Business</div>
          {NAV.slice(6, 8).map(n => (
            <button key={n.key} className={`nav-item ${page === n.key ? "active" : ""}`} onClick={() => go(n.key)} aria-current={page === n.key ? "page" : undefined}>
              <n.icon size={17} /><span>{n.label}</span>
            </button>
          ))}
          <div className="nav-section">Growth & Setup</div>
          <button className={`nav-item ${page === "leads" ? "active" : ""}`} onClick={() => go("leads")} aria-current={page === "leads" ? "page" : undefined}>
            <Instagram size={17} /><span>Instagram Leads</span>
            {newLeads > 0 && <span className="count">{newLeads}</span>}
          </button>
          {NAV.slice(9).map(n => (
            <button key={n.key} className={`nav-item ${page === n.key ? "active" : ""}`} onClick={() => go(n.key)} aria-current={page === n.key ? "page" : undefined}>
              <n.icon size={17} /><span>{n.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          Demo build · all data is fictional.<br />Persisted locally in your browser.
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={18} /></button>
          <div>
            <h1>{current.label}</h1>
            <div className="subtitle">{db.clinic.name} · {todayLabel}</div>
          </div>
          <div className="topbar-actions">
            <span className="badge badge-teal" title="All integrations and data in this prototype are mocked locally">Demo/Mock</span>
            <button className="btn btn-primary btn-sm" onClick={() => go("appointments")}><CalendarCheck size={14} /> New appointment</button>
            <button className="btn btn-ghost btn-sm" onClick={() => go("settings")} aria-label="Settings"><SettingsIcon size={15} /></button>
          </div>
        </header>
        <div className="content">
          <Page go={go} />
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
