import { useState } from "react";
import AuthCard from "../components/auth/AuthCard";
import AuthLayout from "../components/auth/AuthLayout";
import AuthField from "../components/auth/AuthField";
import AuthMessage from "../components/auth/AuthMessage";
import { useSession } from "../app/session";
import { signup } from "../services/authService";

const WORKSPACE = (
  <div className="glass rounded-3xl p-2.5 text-ink shadow-2xl shadow-black/20">
    <p className="px-2 pb-2 pt-1 text-xs font-semibold">Inside your workspace</p>
    <ul className="space-y-1.5">
      {[
        ["01", "Patients and records"],
        ["02", "Doctors and scheduling"],
        ["03", "Payments and expenses"],
      ].map(([n, label]) => (
        <li key={n} className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2.5 text-[13px] font-medium">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-[10px] font-semibold text-lime">{n}</span>
          {label}
        </li>
      ))}
    </ul>
  </div>
);

export default function Signup() {
  const open = useSession().signup;
  const [v, setV] = useState({ clinicName: "", name: "", email: "", password: "" });
  const field = (key: keyof typeof v) => ({ name: key, value: v[key], required: true, onChange: (e: { target: { value: string } }) => setV((x) => ({ ...x, [key]: e.target.value })) });

  return (
    <AuthLayout
      visual={{
        photoId: "1758691462863-9e1b8a863140",
        position: "68% 30%",
        headline: (
          <>
            One system.
            <br />
            <span className="font-serif font-normal italic tracking-[-0.02em] text-lime">Complete control.</span>
          </>
        ),
        text: "Spend less time managing your clinic and more time caring for patients.",
        card: WORKSPACE,
      }}
    >
      <AuthCard
        leaveIfSignedIn
        title="Start managing your clinic."
        description="Create your clinic’s workspace. You’ll be its admin and can add your team next."
        notice={!open && <AuthMessage title="Sign-ups are closed">New clinics can’t register right now. If you work at a clinic that uses ClinicFlow, ask its admin for a login link.</AuthMessage>}
        submitLabel="Create clinic"
        busyLabel="Creating your clinic…"
        onSubmit={() => signup(v)}
        destination="/onboarding/clinic"
        instagramLabel="Sign up with Instagram"
        footnote={
          <p className="mt-4 text-center text-xs leading-relaxed text-ink/55">
            By continuing, you agree to ClinicFlow’s <a href="/terms" className="font-medium text-ink underline underline-offset-2">Terms of Service</a> and{" "}
            <a href="/privacy" className="font-medium text-ink underline underline-offset-2">Privacy Policy</a>.
          </p>
        }
        switcher={{ prompt: "Already have an account?", label: "Log in", href: "/login" }}
      >
        <AuthField label="Clinic name" autoComplete="organization" {...field("clinicName")} />
        <AuthField label="Your name" autoComplete="name" {...field("name")} />
        <AuthField label="Email" type="email" autoComplete="username" {...field("email")} />
        <AuthField label="Password" type="password" autoComplete="new-password" minLength={10} hint="At least 10 characters." {...field("password")} />
      </AuthCard>
    </AuthLayout>
  );
}
