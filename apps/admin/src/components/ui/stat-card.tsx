import type { LucideIcon } from "lucide-react";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Skeleton } from "./states";

const TONES = { neutral: "bg-tint text-on-tint", ok: "bg-ok-tint text-ok", no: "bg-no-tint text-no" };

export function IconTile({ icon: Icon, tone = "neutral", className }: { icon: LucideIcon; tone?: keyof typeof TONES; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)]", TONES[tone], className)}>
      <Icon className="size-[18px]" />
    </span>
  );
}

export function StatCard({ label, value, icon, tone }: { label: string; value?: number; icon: LucideIcon; tone?: keyof typeof TONES }) {
  return (
    <div className="flex items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
      <IconTile icon={icon} tone={tone} className="max-sm:hidden" />
      <div className="min-w-0">
        <p className="text-sm text-ink-2">{label}</p>
        {value === undefined ? <Skeleton className="mt-1 h-7 w-16" /> : <p className="tabular font-display text-2xl font-bold leading-8 text-ink">{num(value)}</p>}
      </div>
    </div>
  );
}
