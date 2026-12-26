import { useEffect } from "react";
import AuthMessage from "../components/auth/AuthMessage";
import { Button, LogoMark } from "../components/brand";

/**
 * Reserved for Instagram login, which is switched off. When it is added, Meta
 * should send people to the server, not to this page (see the README).
 */
export default function AuthCallback() {
  // Don't leave an authorization code in the address bar or browser history.
  useEffect(() => window.history.replaceState({}, "", window.location.pathname), []);
  return (
    <main className="grid min-h-[100svh] place-items-center bg-paper p-3">
      <div className="rise w-full max-w-[440px] rounded-3xl bg-white p-6 sm:p-9">
        <LogoMark />
        <h1 className="mt-8 text-4xl font-medium leading-none tracking-[-0.05em]">Instagram login</h1>
        <div className="mt-6"><AuthMessage title="Instagram login isn’t available yet">You are not signed in. Use your email and password instead.</AuthMessage></div>
        <Button href="/login" className="mt-6">Back to login</Button>
      </div>
    </main>
  );
}
