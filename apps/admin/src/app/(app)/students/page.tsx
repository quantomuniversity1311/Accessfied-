"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, Plus, Search, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { api, call, errorMessage, fieldErrors, get } from "@/lib/api";
import { useDebounced } from "@/lib/use-debounced";
import { uuid } from "@/lib/utils";
import { plural } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { ServiceTags } from "@/components/data/service-icon";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, Notice, TableSkeleton } from "@/components/ui/states";
import { Pagination } from "@/components/ui/pagination";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { useServices } from "@/components/data/hooks";
import { CredentialDialog } from "@/components/data/credential";
import { emptyPerson, mapServerFields, PersonFields, validatePerson, type PersonValues } from "@/components/data/person-form";

const SIZE = 25;

export default function StudentsPage() {
  return <Suspense><Students /></Suspense>;
}

function Students() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [serviceId, setServiceId] = useState(params.get("serviceId") ?? "");
  const [page, setPage] = useState(Number(params.get("page") ?? 0) || 0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const dq = useDebounced(q.trim());
  const services = useServices();

  // Keep filters in the URL so the list is linkable and Back restores it.
  useEffect(() => {
    const sp = new URLSearchParams();
    if (dq) sp.set("q", dq);
    if (status) sp.set("status", status);
    if (serviceId) sp.set("serviceId", serviceId);
    if (page) sp.set("page", String(page));
    router.replace(`/students${sp.size ? `?${sp}` : ""}`, { scroll: false });
  }, [dq, status, serviceId, page, router]);

  const list = useQuery({
    queryKey: ["students", { q: dq, status, serviceId, page }],
    queryFn: () =>
      get(() =>
        api.GET("/api/v1/admin/students", {
          params: { query: { q: dq || undefined, status: status || undefined, serviceId: serviceId || undefined, page, size: SIZE } },
        }),
      ),
    placeholderData: keepPreviousData,
  });

  const items = list.data?.items ?? [];
  const allOnPage = items.length > 0 && items.every((s) => selected.has(s.studentId!));

  return (
    <>
      <PageHeader
        title="Students"
        description="Search, add and manage student accounts and their service access."
        actions={
          <>
            <Button asChild variant="secondary"><Link href="/students/import"><FileUp aria-hidden /> Import</Link></Button>
            <Button onClick={() => setAdding(true)}><UserPlus aria-hidden /> Add student</Button>
          </>
        }
      />
      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          <div className="relative min-w-60 flex-1">
            <label htmlFor="student-search" className="sr-only">Search by name or student ID</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <Input id="student-search" type="search" placeholder="Search name or student ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="pl-9" />
          </div>
          <div className="w-40">
            <label htmlFor="status-filter" className="sr-only">Status</label>
            <Select id="status-filter" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </div>
          <div className="w-48">
            <label htmlFor="service-filter" className="sr-only">Service</label>
            <Select id="service-filter" value={serviceId} onChange={(e) => { setServiceId(e.target.value); setPage(0); }}>
              <option value="">All services</option>
              {services.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-tint px-4 py-2.5" role="region" aria-label="Bulk actions">
            <p className="text-sm font-medium text-on-tint">{plural(selected.size, "student")} selected</p>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
              <Button size="sm" onClick={() => setBulkOpen(true)}>Assign or remove service</Button>
            </div>
          </div>
        )}

        {list.isError ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
        ) : list.isLoading ? (
          <TableSkeleton rows={8} cols={5} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Users className="size-5" aria-hidden />}
            title={dq || status || serviceId ? "No students match" : "No students yet"}
            body={dq || status || serviceId ? "Try a different search or clear the filters." : "Add students one by one or import a spreadsheet."}
            action={!dq && !status && !serviceId ? <Button onClick={() => setAdding(true)}><Plus aria-hidden /> Add student</Button> : undefined}
          />
        ) : (
          <>
            <Table caption="Students" aria-busy={list.isFetching}>
              <THead>
                <tr>
                  <TH className="w-10">
                    <Checkbox
                      aria-label="Select all students on this page"
                      checked={allOnPage}
                      onChange={(e) => {
                        const next = new Set(selected);
                        items.forEach((s) => (e.target.checked ? next.add(s.studentId!) : next.delete(s.studentId!)));
                        setSelected(next);
                      }}
                    />
                  </TH>
                  <TH>Student</TH>
                  <TH>Student ID</TH>
                  <TH>Services</TH>
                  <TH>Status</TH>
                </tr>
              </THead>
              <tbody>
                {items.map((s) => (
                  <TR key={s.accountId}>
                    <TD>
                      <Checkbox
                        aria-label={`Select ${s.fullName}`}
                        checked={selected.has(s.studentId!)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(s.studentId!);
                          else next.delete(s.studentId!);
                          setSelected(next);
                        }}
                      />
                    </TD>
                    <TD>
                      <div className="flex items-center gap-3">
                        <Avatar name={s.fullName} />
                        <div className="min-w-0">
                          <Link href={`/students/${s.accountId}`} className="whitespace-nowrap font-medium text-ink hover:underline">{s.fullName}</Link>
                          {s.email && <p className="text-xs text-ink-3">{s.email}</p>}
                        </div>
                      </div>
                    </TD>
                    <TD className="font-mono text-[13.5px]">{s.studentId}</TD>
                    <TD>
                      <ServiceTags names={s.services} />
                    </TD>
                    <TD><StatusBadge status={s.status} /></TD>
                  </TR>
                ))}
              </tbody>
            </Table>
            <Pagination page={page} size={SIZE} total={Number(list.data?.total ?? 0)} onPage={setPage} />
          </>
        )}
      </Card>

      <AddStudentDialog open={adding} onOpenChange={setAdding} />
      <BulkAssignDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        studentIds={[...selected]}
        onDone={() => setSelected(new Set())}
      />
    </>
  );
}

function AddStudentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [values, setValues] = useState<PersonValues>(emptyPerson());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [credential, setCredential] = useState<{ loginId?: string; temporaryPassword?: string; name?: string; id?: string } | null>(null);

  const create = useMutation({
    mutationFn: () =>
      call(() =>
        api.POST("/api/v1/admin/students", {
          body: { studentId: values.id.trim(), fullName: values.fullName.trim(), email: values.email.trim() || undefined, mobile: values.mobile.trim() || undefined, status: values.status },
        }),
      ),
    onSuccess: ({ data }) => {
      qc.invalidateQueries({ queryKey: ["students"] });
      onOpenChange(false);
      setValues(emptyPerson());
      setCredential({ loginId: data.loginId, temporaryPassword: data.temporaryPassword, name: data.record?.fullName, id: data.record?.accountId });
      toast.success("Student added");
    },
    onError: (e) => {
      setErrors(mapServerFields(fieldErrors(e), "studentId"));
      setFormError(errorMessage(e));
    },
  });

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
        <DialogContent
          title="Add student"
          description="The student logs in with their student ID and a temporary password."
          footer={
            <>
              <DialogClose asChild><Button variant="secondary" disabled={create.isPending}>Cancel</Button></DialogClose>
              <Button form="add-student" type="submit" loading={create.isPending}>Add student</Button>
            </>
          }
        >
          <form
            id="add-student"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const errs = validatePerson(values, "Student ID");
              setErrors(errs);
              setFormError(null);
              if (!Object.keys(errs).length) create.mutate();
            }}
            className="flex flex-col gap-4"
          >
            {formError && <Notice tone="no">{formError}</Notice>}
            <PersonFields values={values} onChange={setValues} errors={errors} idLabel="Student ID" idHint="Kept exactly as typed, including leading zeros." />
          </form>
        </DialogContent>
      </Dialog>
      <CredentialDialog
        credential={credential}
        onClose={() => {
          const id = credential?.id;
          setCredential(null);
          if (id) router.push(`/students/${id}`);
        }}
      />
    </>
  );
}

function BulkAssignDialog({ open, onOpenChange, studentIds, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; studentIds: string[]; onDone: () => void }) {
  const qc = useQueryClient();
  const services = useServices();
  const [serviceId, setServiceId] = useState("");
  const [action, setAction] = useState<"ASSIGN" | "REMOVE">("ASSIGN");
  const [result, setResult] = useState<{ applied?: number; requested?: number; results?: { studentId?: string; result?: string }[] } | null>(null);
  const requestId = useMemo(() => uuid(), [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = useMutation({
    mutationFn: () =>
      call(() =>
        api.POST("/api/v1/admin/services/{id}/student-assignments/bulk", {
          params: { path: { id: serviceId } },
          body: { requestId, action, studentIds },
        }),
      ),
    onSuccess: ({ data }) => {
      setResult(data);
      qc.invalidateQueries({ queryKey: ["students"] });
      toast.success(`${data.applied} of ${data.requested} updated`);
    },
  });

  const problems = result?.results?.filter((r) => r.result === "NOT_FOUND") ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (run.isPending) return;
        onOpenChange(o);
        if (!o) {
          if (result) onDone();
          setResult(null);
          run.reset();
        }
      }}
    >
      <DialogContent
        title="Assign or remove a service"
        description={`${plural(studentIds.length, "selected student")}. Only the service is assigned — no room, route or slot.`}
        footer={
          result ? (
            <DialogClose asChild><Button>Done</Button></DialogClose>
          ) : (
            <>
              <DialogClose asChild><Button variant="secondary" disabled={run.isPending}>Cancel</Button></DialogClose>
              <Button disabled={!serviceId} loading={run.isPending} onClick={() => run.mutate()}>
                {action === "ASSIGN" ? "Assign service" : "Remove service"}
              </Button>
            </>
          )
        }
      >
        {result ? (
          <div className="flex flex-col gap-3">
            <Notice tone="ok" title="Saved">
              {result.applied} of {result.requested} students updated.
            </Notice>
            {problems.length > 0 && (
              <Notice tone="warn" title="Not found">
                {problems.map((p) => p.studentId).join(", ")}
              </Notice>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {run.isError && <Notice tone="no">{errorMessage(run.error)}</Notice>}
            <fieldset className="flex gap-3">
              <legend className="mb-2 text-sm font-medium">Action</legend>
              {(["ASSIGN", "REMOVE"] as const).map((a) => (
                <label key={a} className="flex flex-1 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-line px-3 py-2.5 has-[:checked]:border-primary has-[:checked]:bg-tint">
                  <input type="radio" name="bulk-action" value={a} checked={action === a} onChange={() => setAction(a)} className="accent-primary" />
                  <span className="text-sm font-medium">{a === "ASSIGN" ? "Assign" : "Remove"}</span>
                </label>
              ))}
            </fieldset>
            <Field label="Service" required>
              <Select value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                <option value="">Choose a service</option>
                {services.data?.filter((s) => !s.archivedAt).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
