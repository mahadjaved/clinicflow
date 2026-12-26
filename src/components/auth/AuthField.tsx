import { useId, useState, type InputHTMLAttributes } from "react";

export default function AuthField({ label, hint, type = "text", ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const password = type === "password";
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium">{label}</label>
      <div className="relative">
        <input id={id} type={password && shown ? "text" : type} aria-describedby={hint ? `${id}-hint` : undefined} {...input}
          className={`h-12 w-full rounded-2xl border border-transparent bg-paper px-4 text-[15px] outline-none transition-colors placeholder:text-ink/35 hover:border-ink/15 focus:border-ink focus:bg-white ${password ? "pr-16" : ""}`} />
        {password && (
          <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Hide password" : "Show password"} className="absolute inset-y-0 right-2 my-auto h-8 rounded-full px-2.5 text-xs font-semibold text-ink/65 hover:bg-mist">
            {shown ? "Hide" : "Show"}
          </button>
        )}
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-ink/55">{hint}</p>}
    </div>
  );
}
