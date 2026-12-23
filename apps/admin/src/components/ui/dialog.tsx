"use client";

import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({
  title,
  description,
  children,
  footer,
  size = "md",
  side,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Render as a right-side sheet (forms that need more room). */
  side?: boolean;
}) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-ink/40 data-[state=open]:animate-[fade-in_150ms_ease-out]" />
      <D.Content
        className={cn(
          "fixed z-50 flex flex-col bg-surface shadow-[var(--shadow-pop)] focus:outline-none",
          side
            ? "inset-y-0 right-0 w-full max-w-lg border-l border-line data-[state=open]:animate-[sheet-in_200ms_cubic-bezier(0.2,0.8,0.2,1)]"
            : cn(
                "left-1/2 top-1/2 max-h-[85vh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-card)] data-[state=open]:animate-[pop-in_160ms_cubic-bezier(0.2,0.8,0.2,1)]",
                size === "sm" ? "max-w-md" : size === "lg" ? "max-w-3xl" : "max-w-xl",
              ),
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <D.Title className="text-lg font-semibold text-ink">{title}</D.Title>
            {description ? (
              <D.Description className="mt-1 text-sm text-ink-2">{description}</D.Description>
            ) : (
              <D.Description className="sr-only">{typeof title === "string" ? title : "Dialog"}</D.Description>
            )}
          </div>
          <D.Close className="-mr-2 grid size-9 cursor-pointer place-items-center rounded-lg text-ink-2 hover:bg-sunken" aria-label="Close">
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </D.Content>
    </D.Portal>
  );
}
