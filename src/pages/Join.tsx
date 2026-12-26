import { useEffect, useState } from "react";
import AuthCard from "../components/auth/AuthCard";
import AuthField from "../components/auth/AuthField";
import AuthMessage from "../components/auth/AuthMessage";
import { Button, LogoMark } from "../components/brand";
import { acceptInvite, checkInvite } from "../services/authService";

/** Opened from the login link an admin creates. The token is after the #, so it never reaches server logs. */
export default function Join() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [invite, setInvite] = useState<{ name: string; email: string; clinic: string } | null>(null);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    let active = true;
    checkInvite(token).then((i) => active && setInvite(i), (e: Error) => active && setError(e.message));
    return () => { active = false; };
  }, [token]);

  return (
    <main className="grid min-h-[100svh] place-items-center bg-paper p-3">
      {invite ? (
        <AuthCard
          title={`Hello, ${invite.name.split(" ").filter((w) => !/^dr\.?$/i.test(w))[0] ?? invite.name}.`}
          description={<>Choose a password to log in to <b className="font-semibold text-ink">{invite.clinic}</b> on ClinicFlow.</>}
          submitLabel="Save and log in"
          busyLabel="Logging in…"
          onSubmit={() => acceptInvite(token, password)}
          destination="/app/dashboard"
        >
          <AuthField label="Email" type="email" name="email" autoComplete="username" readOnly value={invite.email} hint="You’ll log in with this email." />
          <AuthField label="New password" type="password" name="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters." value={password} onChange={(e) => setPassword(e.target.value)} />
        </AuthCard>
      ) : (
        <div className="rise w-full max-w-[440px] rounded-3xl bg-white p-6 sm:p-9">
          <LogoMark />
          <h1 className="mt-7 text-4xl font-medium leading-none tracking-[-0.05em]">Your login link</h1>
          <div className="mt-6" aria-live="polite">
            {error ? <AuthMessage error title="This link can’t be used">{error}</AuthMessage> : <p className="rounded-2xl bg-paper p-4 text-sm">Checking your link…</p>}
          </div>
          {error && <Button href="/login" className="mt-6">Go to login</Button>}
        </div>
      )}
    </main>
  );
}
