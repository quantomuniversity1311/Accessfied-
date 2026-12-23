"use client";

import { Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/states";

/** Shows a temporary password exactly once. It is not stored anywhere in the browser. */
export function CredentialDialog({
  credential,
  onClose,
  title = "Temporary password",
}: {
  credential: { loginId?: string; temporaryPassword?: string; name?: string } | null;
  onClose: () => void;
  title?: string;
}) {
  return (
    <Dialog open={!!credential} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="sm"
        title={title}
        description={credential?.name ? `For ${credential.name}` : undefined}
        footer={<DialogClose asChild><Button>I&apos;ve handed it over</Button></DialogClose>}
      >
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 rounded-[var(--radius-control)] border border-line bg-sunken/50 p-4">
            <dt className="text-sm text-ink-2">Login ID</dt>
            <dd className="font-mono text-[15px] font-semibold">{credential?.loginId}</dd>
            <dt className="text-sm text-ink-2">Password</dt>
            <dd className="flex items-center justify-between gap-2">
              <span className="font-mono text-[17px] font-semibold tracking-wide">{credential?.temporaryPassword}</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(credential?.temporaryPassword ?? "");
                  toast.success("Password copied");
                }}
              >
                <Copy aria-hidden /> Copy
              </Button>
            </dd>
          </dl>
          <Notice tone="warn">
            <span className="flex gap-2">
              <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />
              This is the only time it&apos;s shown. They must choose a new password when they first log in.
            </span>
          </Notice>
        </div>
      </DialogContent>
    </Dialog>
  );
}
