import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { checkSession, useSession } from "../../app/session";
import { navigate } from "../../router";
import { INSTAGRAM_START } from "../../services/authService";
import { openDemo } from "../../services/clinic/database";
import { Arrow, LogoMark } from "../brand";
import AuthMessage from "./AuthMessage";
import InstagramAuthButton from "./InstagramAuthButton";

export default function AuthCard({ title, description, notice, submitLabel, busyLabel, onSubmit, destination, children, footnote, switcher, instagramLabel, leaveIfSignedIn }: {
  title: string;
  description: ReactNode;
  notice?: ReactNode;
  submitLabel: string;
  busyLabel: string;
  /** Rejects with a message to show. */
  onSubmit: () => Promise<unknown>;
  destination: string;
  children: ReactNode;
  footnote?: ReactNode;
  switcher?: { prompt: string; label: string; href: string };
  instagramLabel?: string;
  leaveIfSignedIn?: boolean;
}) {
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);

  // Someone who is already signed in has no use for these screens. While the form is being sent, it decides where to go.
  useEffect(() => { if (leaveIfSignedIn) void checkSession(); }, [leaveIfSignedIn]);
  useEffect(() => { if (leaveIfSignedIn && session.state === "in" && !running.current) navigate("/app/dashboard", true); }, [leaveIfSignedIn, session.state]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await onSubmit();
      await checkSession();
      navigate(destination, true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  // Moves keyboard and screen reader users to the problem.
  const problem = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error) problem.current?.focus(); }, [error]);

  return (
    <div className="rise w-full max-w-[440px] rounded-3xl bg-white p-5 shadow-2xl shadow-ink/5 sm:p-9">
      <div className="flex items-center gap-2">
        <LogoMark className="h-8 w-8" />
        <span className="text-[15px] font-semibold tracking-[-0.03em]">ClinicFlow</span>
      </div>

      <h1 className="mt-7 text-[clamp(2.2rem,3.6vw,2.9rem)] font-medium leading-[0.98] tracking-[-0.055em]">{title}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink/60">{description}</p>
      {notice && <div className="mt-5">{notice}</div>}

      <form onSubmit={submit} className="mt-6 space-y-4">
        {children}
        <div ref={problem} tabIndex={-1} className="outline-none">
          {error && <AuthMessage error title="That didn’t work">{error}</AuthMessage>}
        </div>
        <button type="submit" disabled={busy} aria-busy={busy}
          className="group flex min-h-14 w-full items-center justify-between gap-3 rounded-full bg-ink p-2 pl-6 text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-black hover:shadow-xl hover:shadow-ink/20 active:translate-y-0 disabled:cursor-wait disabled:opacity-75">
          <span className="text-[15px] font-medium">{busy ? busyLabel : submitLabel}</span>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-ink transition-transform duration-300 group-enabled:group-hover:rotate-45">
            {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink/20 border-t-ink motion-reduce:animate-none" aria-hidden="true" /> : <Arrow />}
          </span>
        </button>
      </form>

      {session.instagram && instagramLabel && (
        <div className="mt-3"><InstagramAuthButton label={instagramLabel} loading={false} onClick={() => window.location.assign(INSTAGRAM_START)} /></div>
      )}
      {leaveIfSignedIn && (
        <div className="mt-3">
          <button type="button" disabled={busy} onClick={() => { openDemo(); navigate("/app/dashboard"); }}
            className="min-h-12 w-full rounded-full border border-ink/15 px-6 text-[15px] font-medium transition-colors hover:border-ink hover:bg-paper disabled:opacity-50">
            Explore the demo
          </button>
          <p className="mt-2 text-center text-xs text-ink/55">Made-up sample data. No account needed.</p>
        </div>
      )}
      {footnote}

      {switcher && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-paper py-2 pl-4 pr-2">
          <p className="text-[13px] text-ink/65">{switcher.prompt}</p>
          <a href={switcher.href} className="rounded-full bg-white px-4 py-2 text-[13px] font-semibold transition-colors hover:bg-ink hover:text-white">{switcher.label}</a>
        </div>
      )}
    </div>
  );
}
