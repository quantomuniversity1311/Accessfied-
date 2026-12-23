import { Check, Circle } from "lucide-react";

/** Mirrors the server policy (PasswordPolicy): 8–128 characters, a number, not the login ID. */
export function passwordProblems(pw: string, loginId?: string): string[] {
  const out: string[] = [];
  if (pw.length < 8) out.push("Use at least 8 characters.");
  if (pw.length > 128) out.push("Use at most 128 characters.");
  if (!/[0-9]/.test(pw)) out.push("Include a number.");
  if (loginId && pw.trim().toLowerCase() === loginId.trim().toLowerCase()) out.push("Don't use your ID as the password.");
  return out;
}

export function PasswordChecklist({ password, confirm }: { password: string; confirm: string }) {
  const items = [
    { ok: password.length >= 8, label: "At least 8 characters" },
    { ok: /[0-9]/.test(password), label: "Includes a number" },
    { ok: password.length > 0 && password === confirm, label: "Both passwords match" },
  ];
  return (
    <ul className="-mt-2 flex flex-col gap-1 text-[13px]" aria-label="Password requirements">
      {items.map((i) => (
        <li key={i.label} className={i.ok ? "flex items-center gap-2 text-ok" : "flex items-center gap-2 text-ink-3"}>
          {i.ok ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-3.5" aria-hidden />}
          {i.label}
          <span className="sr-only">{i.ok ? "(met)" : "(not met)"}</span>
        </li>
      ))}
    </ul>
  );
}
