import type { ReactNode } from "react";

/** Inline feedback on the account screens. */
export default function AuthMessage({ title, children, error = false }: { title: string; children: ReactNode; error?: boolean }) {
  return (
    <div role={error ? "alert" : "status"} className={`rise rounded-2xl p-4 text-left ${error ? "border border-[#b42318]/30 bg-[#fdf0ee]" : "bg-lime"}`}>
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-[13px] leading-relaxed text-ink/75">{children}</p>
    </div>
  );
}
