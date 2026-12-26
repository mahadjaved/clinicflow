import { useEffect, useState } from "react";
import { LogoMark } from "../components/brand";
import { navigate } from "../router";
import { demoAvailable, hasDemoSession, startDemoSession } from "./access";
import { DialogHost } from "./DialogHost";
import { AppShell } from "./layout/AppShell";
import { Appointments } from "./pages/Appointments";
import { CalendarPage } from "./pages/Calendar";
import { Dashboard } from "./pages/Dashboard";
import { DoctorDetail, Doctors } from "./pages/Doctors";
import { Expenses, Finance, Payments } from "./pages/Finance";
import { Inbox, InstagramIntegration, InstagramLeads } from "./pages/Growth";
import { Onboarding } from "./pages/Onboarding";
import { PatientDetail, Patients } from "./pages/Patients";
import { Reports } from "./pages/Reports";
import { Settings } from "./pages/Settings";
import { StaffPage } from "./pages/Staff";
import { checkSession, keepFresh, useAccess, useSession } from "./session";
import { FeedbackProvider } from "./ui/overlays";
import { Btn, EmptyState } from "./ui/ui";

const PAGES: Record<string, [string, () => React.ReactNode]> = {
  "/app/dashboard": ["Dashboard", () => <Dashboard />],
  "/app/patients": ["Patients", () => <Patients />],
  "/app/doctors": ["Doctors", () => <Doctors />],
  "/app/appointments": ["Appointments", () => <Appointments />],
  "/app/calendar": ["Calendar", () => <CalendarPage />],
  "/app/instagram-leads": ["Instagram Leads", () => <InstagramLeads />],
  "/app/inbox": ["Lead Inbox", () => <Inbox />],
  "/app/integrations/instagram": ["Instagram Integration", () => <InstagramIntegration />],
  "/app/finance": ["Financial Overview", () => <Finance />],
  "/app/payments": ["Payments", () => <Payments />],
  "/app/expenses": ["Expenses", () => <Expenses />],
  "/app/staff": ["Staff", () => <StaffPage />],
  "/app/reports": ["Reports", () => <Reports />],
  "/app/settings": ["Settings", () => <Settings />],
};

function resolve(path: string): [string, React.ReactNode] {
  const detail = path.match(/^\/app\/(patients|doctors)\/([^/]+)$/);
  if (detail) return detail[1] === "patients" ? ["Patient", <PatientDetail key={detail[2]} id={detail[2]} />] : ["Doctor", <DoctorDetail key={detail[2]} id={detail[2]} />];
  const page = PAGES[path];
  return page ? [page[0], page[1]()] : ["Page not found", <EmptyState title="Page not found" text="That address doesn’t match any screen." action={<a className="text-sm font-semibold underline" href="/app/dashboard">Go to dashboard</a>} />];
}

function DemoGate({ onEnter }: { onEnter: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-paper p-3">
      <div className="rise w-full max-w-md rounded-3xl bg-white p-6 sm:p-9">
        <LogoMark />
        <p className="mt-6 inline-block rounded-full bg-lime px-3 py-1 text-xs font-semibold">Development only</p>
        <h1 className="mt-3 text-4xl font-medium leading-none tracking-[-0.05em]">Demo Mode</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink/65">Explore ClinicFlow with fictional data saved in this browser. <b>This is not a login,</b> and no account is created. Don’t enter real patient information.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Btn variant="primary" onClick={onEnter}>Enter Demo Mode</Btn>
          <a href="/login" className="rounded-full bg-paper px-4 py-2.5 text-[13px] font-medium">Log in instead</a>
        </div>
      </div>
    </main>
  );
}

function Offline() {
  const [busy, setBusy] = useState(false);
  return (
    <main className="grid min-h-dvh place-items-center bg-paper p-3">
      <div className="rise w-full max-w-md rounded-3xl bg-white p-6 sm:p-9" role="alert">
        <LogoMark />
        <h1 className="mt-6 text-3xl font-medium leading-none tracking-[-0.05em]">Can’t reach the server</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink/65">Your clinic’s data is safe on the server. Check your internet connection and try again.</p>
        <Btn variant="primary" className="mt-6" loading={busy} onClick={async () => { setBusy(true); await checkSession(); setBusy(false); }}>Try again</Btn>
      </div>
    </main>
  );
}

export default function AppRoot({ path }: { path: string }) {
  const { state } = useSession();
  const [demo, setDemo] = useState(hasDemoSession);
  useEffect(() => { void checkSession(); }, []);
  useEffect(() => setDemo(hasDemoSession()), [path, state]);
  useEffect(() => { if (path === "/app") navigate("/app/dashboard", true); }, [path]);

  const signedIn = state === "in";
  useEffect(() => (signedIn ? keepFresh(() => navigate("/login?ended", true)) : undefined), [signedIn]);
  // In development the demo gate offers both ways in, so only production goes straight to the login.
  useEffect(() => { if (state === "out" && !demoAvailable) navigate("/login", true); }, [state]);

  if (state === "checking") return <div className="min-h-dvh bg-paper" aria-busy="true" />;
  if (!signedIn && !(demoAvailable && demo)) {
    if (demoAvailable) return <DemoGate onEnter={() => { startDemoSession(); setDemo(true); }} />;
    return state === "offline" ? <Offline /> : null;
  }
  return <Portal key={state} path={path} />;
}

function Portal({ path }: { path: string }) {
  const { opens } = useAccess();
  const allowed = opens(path);
  const onboarding = path === "/onboarding/clinic" && allowed;
  const [title, page] = !allowed
    ? ["No access", <EmptyState title="Your role doesn’t include this page" text="Ask your clinic’s admin if you need it." action={<a className="text-sm font-semibold underline" href="/app/dashboard">Go to dashboard</a>} />] as const
    : onboarding ? ["Clinic onboarding", <Onboarding />] as const : resolve(path === "/app" ? "/app/dashboard" : path);
  useEffect(() => { document.title = `${title} — ClinicFlow`; }, [title]);

  return (
    <FeedbackProvider>
      <DialogHost path={path}>
        {onboarding ? page : <AppShell path={path}>{/* keyed on the query too, so links like ?tab= apply on the same page */}<div key={path + window.location.search}>{page}</div></AppShell>}
      </DialogHost>
    </FeedbackProvider>
  );
}
