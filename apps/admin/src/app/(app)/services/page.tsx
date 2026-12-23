"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import type { ServiceSummary } from "@quantum-access/api-client";
import { api, call, errorMessage, fieldErrors } from "@/lib/api";
import { MODE_LABEL, num } from "@/lib/format";
import { useServices } from "@/components/data/hooks";
import { PageHeader } from "@/components/ui/page-header";
import { ServiceTile } from "@/components/data/service-icon";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, Notice, TableSkeleton } from "@/components/ui/states";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm";

export default function ServicesPage() {
  const [showArchived, setShowArchived] = useState(false);
  const services = useServices(showArchived);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ServiceSummary | null>(null);

  return (
    <>
      <PageHeader
        title="Services"
        description="Campus services students can access with their QR code, and their schedules."
        actions={<Button onClick={() => setCreating(true)}><Plus aria-hidden /> Add service</Button>}
      />
      <Card>
        <div className="flex items-center justify-end border-b border-line px-4 py-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
            <Checkbox checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived
          </label>
        </div>
        {services.isError ? <ErrorState message={errorMessage(services.error)} onRetry={() => services.refetch()} /> :
          services.isLoading ? <TableSkeleton rows={4} cols={5} /> :
          !services.data?.length ? (
            <EmptyState icon={<CalendarClock className="size-5" aria-hidden />} title="No services yet" body="Add a service such as Mess or Transport, then publish its schedule." action={<Button onClick={() => setCreating(true)}><Plus aria-hidden /> Add service</Button>} />
          ) : (
            <Table caption="Services">
              <THead><tr><TH>Service</TH><TH>Usage rule</TH><TH>Status</TH><TH className="text-right">Students</TH><TH className="text-right">Staff</TH><TH><span className="sr-only">Actions</span></TH></tr></THead>
              <tbody>
                {services.data.map((s) => (
                  <TR key={s.id}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <ServiceTile name={s.name} />
                        <div className="min-w-0">
                          <Link href={`/services/${s.id}/schedule`} className="font-medium hover:underline">{s.name}</Link>
                          <p className="font-mono text-xs text-ink-3">{s.code}</p>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      {s.currentMode ? (
                        <span>{MODE_LABEL[s.currentMode]}{s.currentMode === "DAILY" && s.currentDailyLimit ? ` · ${s.currentDailyLimit} a day` : ""}</span>
                      ) : <span className="text-ink-3">No schedule published</span>}
                      {s.hasDraft && <Badge tone="info" className="ml-2">Draft</Badge>}
                    </TD>
                    <TD>
                      {s.archivedAt ? <Badge>Archived</Badge> : s.active ? <Badge tone="ok" dot>Active</Badge> : <Badge tone="warn" dot>Paused</Badge>}
                    </TD>
                    <TD className="tabular text-right">{num(s.assignedStudents)}</TD>
                    <TD className="tabular text-right">{num(s.assignedStaff)}</TD>
                    <TD className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="ghost" size="sm"><Link href={`/services/${s.id}/schedule`}><CalendarClock aria-hidden /> Schedule</Link></Button>
                        <Button variant="ghost" size="sm" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}><Pencil aria-hidden /> Edit</Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          )}
      </Card>
      <CreateServiceDialog open={creating} onOpenChange={setCreating} />
      <EditServiceDialog service={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function CreateServiceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useMutation({
    mutationFn: () => call(() => api.POST("/api/v1/admin/services", { body: { code: code.trim().toUpperCase(), name: name.trim(), active: true } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["services"] });
      toast.success("Service added. Publish a schedule before it can be used.");
      onOpenChange(false);
      setCode("");
      setName("");
    },
    onError: (e) => setErrors({ ...fieldErrors(e), form: errorMessage(e) }),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
      <DialogContent
        size="sm"
        title="Add service"
        description="Only the generic service is created (for example Mess). No rooms, routes or slots."
        footer={<><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button form="create-service" type="submit" loading={create.isPending}>Add service</Button></>}
      >
        <form
          id="create-service"
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const errs: Record<string, string> = {};
            if (!/^[A-Z0-9_]{2,32}$/.test(code.trim().toUpperCase())) errs.code = "Use 2–32 capital letters, numbers or underscores.";
            if (!name.trim()) errs.name = "Enter a name.";
            setErrors(errs);
            if (!Object.keys(errs).length) create.mutate();
          }}
        >
          {errors.form && <Notice tone="no">{errors.form}</Notice>}
          <Field label="Name" required error={errors.name}><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="Mess" /></Field>
          <Field label="Code" required error={errors.code} hint="Short and permanent. Used in imports, e.g. MESS."><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={32} className="font-mono uppercase" /></Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditServiceDialog({ service, onClose }: { service: ServiceSummary | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [loaded, setLoaded] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "pause" | "archive">(null);
  const [error, setError] = useState<string | null>(null);
  if (service && loaded !== service.id) {
    setLoaded(service.id!);
    setName(service.name ?? "");
    setError(null);
  }
  const update = useMutation({
    mutationFn: (v: { name: string; active: boolean; archived: boolean }) =>
      call(() => api.PATCH("/api/v1/admin/services/{id}", { params: { path: { id: service!.id! }, header: { "If-Match": String(service!.version) } }, body: v })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["services"] });
      toast.success("Service saved");
      setLoaded(null);
      onClose();
    },
    onError: (e) => setError(errorMessage(e)),
  });
  if (!service) return null;
  const base = { name: name.trim(), active: !!service.active, archived: !!service.archivedAt };
  return (
    <>
      <Dialog open={!!service} onOpenChange={(o) => { if (!o && !update.isPending) { setLoaded(null); onClose(); } }}>
        <DialogContent
          title={`Edit ${service.name}`}
          footer={<><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button loading={update.isPending} disabled={!name.trim() || name.trim() === service.name} onClick={() => update.mutate(base)}>Save name</Button></>}
        >
          <div className="flex flex-col gap-6">
            {error && <Notice tone="no">{error}</Notice>}
            <Field label="Name" required><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></Field>
            <div className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-line p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-medium">{service.active ? "Pause service" : "Resume service"}</p>
                  <p className="text-sm text-ink-2">{service.active ? "Emergency stop: every scan is denied until you resume. Schedules stay as they are." : "Scans are decided by the schedule again."}</p>
                </div>
                {service.active ? (
                  <Button variant="danger-outline" size="sm" onClick={() => setConfirm("pause")} disabled={!!service.archivedAt}>Pause</Button>
                ) : (
                  <Button variant="secondary" size="sm" loading={update.isPending} onClick={() => update.mutate({ ...base, name: service.name!, active: true })} disabled={!!service.archivedAt}>Resume</Button>
                )}
              </div>
              <div className="flex items-start justify-between gap-4 border-t border-line pt-3">
                <div>
                  <p className="font-medium">{service.archivedAt ? "Restore service" : "Archive service"}</p>
                  <p className="text-sm text-ink-2">{service.archivedAt ? "Bring it back to the active list." : "Hides it and stops all scans. History and reports are kept; nothing is deleted."}</p>
                </div>
                {service.archivedAt ? (
                  <Button variant="secondary" size="sm" loading={update.isPending} onClick={() => update.mutate({ ...base, name: service.name!, archived: false })}>Restore</Button>
                ) : (
                  <Button variant="danger-outline" size="sm" onClick={() => setConfirm("archive")}>Archive</Button>
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm === "pause"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Pause ${service.name}?`}
        description="Every scan for this service is denied from now until you resume it."
        confirmLabel="Pause service"
        onConfirm={() => update.mutateAsync({ ...base, name: service.name!, active: false })}
      />
      <ConfirmDialog
        open={confirm === "archive"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Archive ${service.name}?`}
        description="The service disappears from lists and all scans are denied. Past scans stay in reports."
        confirmLabel="Archive service"
        onConfirm={() => update.mutateAsync({ ...base, name: service.name!, archived: true })}
      />
    </>
  );
}
