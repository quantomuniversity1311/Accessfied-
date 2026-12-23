"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarRange } from "lucide-react";
import { toast } from "sonner";
import type { Assignment } from "@quantum-access/api-client";
import { api, call, errorMessage } from "@/lib/api";
import { addDays, campusDate, formatDate } from "@/lib/format";
import { useServices } from "./hooks";
import { ServiceTile } from "./service-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { EmptyState, Notice, TableSkeleton } from "@/components/ui/states";

/** Campus midnight of a YYYY-MM-DD date as an instant. */
const campusMidnight = (date: string) => new Date(`${date}T00:00:00+05:30`).toISOString();

type Kind = "students" | "staff";

/**
 * Assigned services for one person: a switch per service plus an optional validity period. Only the
 * generic service is assigned (no room, route or slot).
 */
export function AssignmentList({ kind, accountId, assignments, queryKey, disabled }: {
  kind: Kind;
  accountId: string;
  assignments: Assignment[];
  queryKey: unknown[];
  disabled?: boolean;
}) {
  const services = useServices();
  const [editing, setEditing] = useState<{ serviceId: string; name: string; current?: Assignment } | null>(null);
  const qc = useQueryClient();

  const put = useMutation({
    mutationFn: (v: { serviceId: string; enabled: boolean; validFrom?: string; validTo?: string | null }) => {
      const body = { enabled: v.enabled, validFrom: v.validFrom, validTo: v.validTo ?? undefined };
      return kind === "students"
        ? call(() => api.PUT("/api/v1/admin/students/{id}/services/{serviceId}", { params: { path: { id: accountId, serviceId: v.serviceId } }, body }))
        : call(() => api.PUT("/api/v1/admin/staff/{id}/services/{serviceId}", { params: { path: { id: accountId, serviceId: v.serviceId } }, body }));
    },
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey });
      qc.invalidateQueries({ queryKey: [kind] });
      toast.success(v.enabled ? "Service access saved" : "Service removed");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (services.isLoading) return <TableSkeleton rows={3} cols={3} />;
  const rows = (services.data ?? []).filter((s) => !s.archivedAt || assignments.some((a) => a.serviceId === s.id));
  if (!rows.length) return <EmptyState title="No services yet" body="Create services first, then assign them here." />;

  return (
    <>
      <ul className="divide-y divide-line">
        {rows.map((s) => {
          const a = assignments.find((x) => x.serviceId === s.id);
          const on = !!a?.enabled;
          const pending = put.isPending && put.variables?.serviceId === s.id;
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
              <ServiceTile name={s.name} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                  {s.name}
                  {!s.active && <Badge tone="warn">Service paused</Badge>}
                  {on && a && !a.current && <Badge tone="neutral">Not in effect now</Badge>}
                </p>
                <p className="text-[13px] text-ink-3">
                  {on && a
                    ? a.validTo
                      ? `From ${formatDate(a.validFrom)} until ${formatDate(new Date(new Date(a.validTo).getTime() - 1).toISOString())}`
                      : `Since ${formatDate(a.validFrom)}, no end date`
                    : "Not assigned"}
                </p>
              </div>
              {on && (
                <Button variant="ghost" size="sm" disabled={disabled || pending} onClick={() => setEditing({ serviceId: s.id!, name: s.name!, current: a })}>
                  <CalendarRange aria-hidden /> Dates
                </Button>
              )}
              <Switch
                label={`${s.name} access`}
                checked={on}
                busy={pending}
                disabled={disabled || pending}
                onChange={(v) => put.mutate({ serviceId: s.id!, enabled: v })}
              />
            </li>
          );
        })}
      </ul>
      <DatesDialog
        target={editing}
        onClose={() => setEditing(null)}
        onSave={async (from, to) => {
          await put.mutateAsync({ serviceId: editing!.serviceId, enabled: true, validFrom: campusMidnight(from), validTo: to ? campusMidnight(addDays(to, 1)) : null });
          setEditing(null);
        }}
      />
    </>
  );
}

function DatesDialog({ target, onClose, onSave }: {
  target: { name: string; current?: Assignment } | null;
  onClose: () => void;
  onSave: (from: string, to: string | null) => Promise<void>;
}) {
  const initialFrom = target?.current?.validFrom ? campusDate(new Date(target.current.validFrom)) : campusDate();
  const initialTo = target?.current?.validTo ? campusDate(new Date(new Date(target.current.validTo).getTime() - 1)) : "";
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  if (target && key !== target.name) {
    setKey(target.name);
    setFrom(initialFrom);
    setTo(initialTo);
    setError(null);
  }
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent
        size="sm"
        title={`${target?.name ?? ""} dates`}
        description="Access applies from the start of the first day to the end of the last day, campus time."
        footer={
          <>
            <DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose>
            <Button
              loading={busy}
              onClick={async () => {
                if (!from) return setError("Choose a start date.");
                if (to && to < from) return setError("The last day can't be before the first day.");
                setBusy(true);
                try { await onSave(from, to || null); } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
              }}
            >
              Save dates
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {error && <Notice tone="no">{error}</Notice>}
          <Field label="First day" required><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="Last day" hint="Leave empty for no end date."><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function Switch({ checked, onChange, label, disabled, busy }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; busy?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-busy={busy || undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${checked ? "border-primary bg-primary" : "border-outline bg-sunken"}`}
    >
      <span className={`inline-block size-[18px] rounded-full bg-white shadow transition-transform duration-150 ${checked ? "translate-x-[22px]" : "translate-x-[2px]"}`} />
    </button>
  );
}

export function AssignmentsNotice() {
  return <Notice tone="info">Changes apply to the next scan. A scan already in progress is decided by the state at that moment.</Notice>;
}
