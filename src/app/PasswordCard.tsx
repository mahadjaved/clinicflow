import { useState, type FormEvent } from "react";
import { navigate } from "../router";
import { changePassword } from "../services/authService";
import { signOut } from "./session";
import { useAction } from "./ui/overlays";
import { Btn, Card, CardTitle, FormField, FormGrid, Input } from "./ui/ui";

export function PasswordCard() {
  const { busy, run } = useAction();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => changePassword(current, next), "Password changed. Other devices were logged out.")) {
      setCurrent("");
      setNext("");
    }
  };
  return (
    <>
      <Card>
        <CardTitle title="Password" />
        <form onSubmit={submit}>
          <FormGrid>
            <FormField label="Current password"><Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></FormField>
            <FormField label="New password" hint="At least 10 characters"><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></FormField>
          </FormGrid>
          <Btn type="submit" variant="primary" className="mt-4" loading={busy} disabled={!current || next.length < 10}>Change password</Btn>
        </form>
      </Card>
      <Card><CardTitle title="Log out" hint="Log out when you finish on a shared computer." /><Btn onClick={() => run(async () => { await signOut(); navigate("/login"); })}>Log out</Btn></Card>
    </>
  );
}
