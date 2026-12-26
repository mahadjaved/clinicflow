import { useState } from "react";
import { createLoginLink } from "../services/authService";
import { useLogins } from "../services/clinic/database";
import type { Staff } from "../services/clinic/types";
import { useAccess } from "./session";
import { useAction, useToast } from "./ui/overlays";
import { Btn, Input } from "./ui/ui";

/** Admins create a one-time link and send it themselves. ClinicFlow sends no email. */
export function StaffLogin({ staff }: { staff: Staff }) {
  const { role } = useAccess();
  const { busy, run } = useAction();
  const toast = useToast();
  const [url, setUrl] = useState("");
  const hasLogin = useLogins().includes(staff.id);
  const first = staff.name.replace(/^dr\.?\s+/i, "").split(" ")[0];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied.");
    } catch {
      toast("Couldn’t copy. Select the link and copy it yourself.", true);
    }
  };

  return (
    <section className="mt-5 rounded-2xl bg-paper p-4">
      <h3 className="text-xs font-semibold">Login</h3>
      <p className="mt-1 text-[13px] text-ink/65">
        {staff.status !== "Active" ? "Inactive staff can’t log in." : hasLogin ? `${first} can log in with ${staff.email}.` : `${first} can’t log in yet.`}
      </p>
      {role === "Clinic Admin" && staff.status === "Active" && (url ? (
        <div className="mt-3">
          <label className="text-xs font-medium">Login link for {first}<Input readOnly value={url} onFocus={(e) => e.target.select()} className="mt-1 !bg-white" /></label>
          <div className="mt-2 flex flex-wrap items-center gap-2"><Btn small variant="primary" onClick={copy}>Copy link</Btn><span className="text-[11px] text-ink/55">Works once, for 7 days. Send it only to {first}.</span></div>
        </div>
      ) : (
        <>
          <Btn small variant="primary" className="mt-3" loading={busy} onClick={async () => { const made = await run(() => createLoginLink(staff.id)); if (made) setUrl(made.value.url); }}>{hasLogin ? "Create password reset link" : "Create login link"}</Btn>
          {hasLogin && <p className="mt-2 text-[11px] text-ink/55">Their current password keeps working until they use the link.</p>}
        </>
      ))}
    </section>
  );
}
