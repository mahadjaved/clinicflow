import { lazy, Suspense, useEffect } from "react";
import App from "./App";
import AuthCallback from "./pages/AuthCallback";
import Join from "./pages/Join";
import Legal from "./pages/Legal";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import { usePath } from "./router";

/* Loaded only when someone opens it, so visitors to the website don't download the portal. */
const ClinicApp = lazy(() => import("./app/AppRoot"));
const isAppPath = (path: string) => path === "/app" || path.startsWith("/app/") || path.startsWith("/onboarding/");

const ROUTES: Record<string, { title: string; element: () => React.ReactNode }> = {
  "/": { title: "ClinicFlow — Clinic Management, Simplified", element: () => <App /> },
  "/login": { title: "Log in — ClinicFlow", element: () => <Login /> },
  "/signup": { title: "Sign up — ClinicFlow", element: () => <Signup /> },
  "/join": { title: "Your login link — ClinicFlow", element: () => <Join /> },
  "/auth/instagram/callback": { title: "Instagram login — ClinicFlow", element: () => <AuthCallback /> },
  "/terms": { title: "Terms of Service — ClinicFlow", element: () => <Legal doc="terms" /> },
  "/privacy": { title: "Privacy Policy — ClinicFlow", element: () => <Legal doc="privacy" /> },
};

export default function Root() {
  const path = usePath();
  if (isAppPath(path)) {
    return (
      <Suspense fallback={<div className="min-h-dvh bg-paper" />}>
        <ClinicApp path={path} />
      </Suspense>
    );
  }
  return <SiteRoute path={path} />;
}

function SiteRoute({ path }: { path: string }) {
  const route = ROUTES[path] ?? ROUTES["/"];

  useEffect(() => {
    document.title = route.title;
  }, [route]);

  return <div key={path}>{route.element()}</div>;
}
