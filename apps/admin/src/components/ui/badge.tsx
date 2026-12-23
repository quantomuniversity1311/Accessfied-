import { cva, type VariantProps } from "class-variance-authority";
import { Check, X } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const badge = cva("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", {
  variants: {
    tone: {
      neutral: "bg-sunken text-ink-2",
      info: "bg-tint text-on-tint",
      ok: "bg-ok-tint text-ok",
      no: "bg-no-tint text-no",
      warn: "bg-warn-tint text-warn",
      live: "bg-live/10 text-live-ink",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export function Badge({ className, tone, dot, children, ...props }: ComponentProps<"span"> & VariantProps<typeof badge> & { dot?: boolean }) {
  return (
    <span className={cn(badge({ tone }), className)} {...props}>
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status?: string }) {
  return status === "ACTIVE" ? <Badge tone="ok" dot>Active</Badge> : <Badge tone="neutral" dot>Inactive</Badge>;
}

export function DecisionBadge({ decision }: { decision?: string }) {
  return decision === "GRANTED" ? <Badge tone="ok"><Check className="size-3.5" strokeWidth={2.5} aria-hidden />Granted</Badge> : <Badge tone="no"><X className="size-3.5" strokeWidth={2.5} aria-hidden />Denied</Badge>;
}
