import { ScanLine } from "lucide-react";
import { cn } from "@/lib/utils";

/** Initials beside a name. Decorative: the name is always written next to it. */
export function Avatar({ name, size = "md", className }: { name?: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const initials = [words[0], words.length > 1 ? words[words.length - 1] : undefined].map((w) => (w ? [...w][0] : "")).join("").toUpperCase();
  const sizes = { sm: "size-8 text-xs", md: "size-9 text-[13px]", lg: "size-14 text-xl" };
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 select-none place-items-center rounded-full font-display font-bold", initials ? "bg-tint text-on-tint" : "bg-sunken text-ink-3", sizes[size], className)}
    >
      {initials || <ScanLine className="size-4" />}
    </span>
  );
}
