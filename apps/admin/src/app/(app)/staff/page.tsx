"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, UserCog, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { api, call, errorMessage, fieldErrors, get } from "@/lib/api";
import { useDebounced } from "@/lib/use-debounced";
import { num } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { ServiceTags } from "@/components/data/service-icon";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, Notice, TableSkeleton } from "@/components/ui/states";
import { Pagination } from "@/components/ui/pagination";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { CredentialDialog } from "@/components/data/credential";
import { emptyPerson, mapServerFields, PersonFields, validatePerson, type PersonValues } from "@/components/data/person-form";

const SIZE = 25;

export default function StaffPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const dq = useDebounced(q.trim());
  const list = useQuery({
    queryKey: ["staff", { q: dq, status, page }],
    queryFn: () => get(() => api.GET("/api/v1/admin/staff", { params: { query: { q: dq || undefined, status: status || undefined, page, size: SIZE } } })),
    placeholderData: keepPreviousData,
  });
  const items = list.data?.items ?? [];
  return (
    <>
      <PageHeader
        title="Staff"
        description="People who scan student codes. Each can scan only the services assigned to them."
        actions={<Button onClick={() => setAdding(true)}><UserPlus aria-hidden /> Add staff</Button>}
      />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <div className="relative min-w-60 flex-1">
            <label htmlFor="staff-search" className="sr-only">Search by name or staff ID</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <Input id="staff-search" type="search" placeholder="Search name or staff ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="pl-9" />
          </div>
          <div className="w-40">
            <label htmlFor="staff-status" className="sr-only">Status</label>
            <Select id="staff-status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </div>
        </div>
        {list.isError ? <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} /> :
          list.isLoading ? <TableSkeleton rows={6} cols={4} /> :
          items.length === 0 ? (
            <EmptyState icon={<UserCog className="size-5" aria-hidden />} title={dq || status ? "No staff match" : "No staff yet"} action={!dq && !status ? <Button onClick={() => setAdding(true)}><UserPlus aria-hidden /> Add staff</Button> : undefined} />
          ) : (
            <>
              <Table caption="Staff">
                <THead><tr><TH>Name</TH><TH>Staff ID</TH><TH>Can scan</TH><TH className="text-right">Scans today</TH><TH>Status</TH></tr></THead>
                <tbody>
                  {items.map((s) => (
                    <TR key={s.accountId}>
                      <TD>
                        <div className="flex items-center gap-3">
                          <Avatar name={s.fullName} />
                          <div className="min-w-0"><Link href={`/staff/${s.accountId}`} className="whitespace-nowrap font-medium hover:underline">{s.fullName}</Link>{s.email && <p className="text-xs text-ink-3">{s.email}</p>}</div>
                        </div>
                      </TD>
                      <TD className="font-mono text-[13.5px]">{s.staffId}</TD>
                      <TD><ServiceTags names={s.services} /></TD>
                      <TD className="tabular text-right">{num(s.scansToday)}</TD>
                      <TD><StatusBadge status={s.status} /></TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
              <Pagination page={page} size={SIZE} total={Number(list.data?.total ?? 0)} onPage={setPage} />
            </>
          )}
      </Card>
      <AddStaffDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}

function AddStaffDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [values, setValues] = useState<PersonValues>(emptyPerson());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [credential, setCredential] = useState<{ loginId?: string; temporaryPassword?: string; name?: string; id?: string } | null>(null);
  const create = useMutation({
    mutationFn: () => call(() => api.POST("/api/v1/admin/staff", { body: { staffId: values.id.trim(), fullName: values.fullName.trim(), email: values.email.trim() || undefined, mobile: values.mobile.trim() || undefined, status: values.status } })),
    onSuccess: ({ data }) => {
      qc.invalidateQueries({ queryKey: ["staff"] });
      onOpenChange(false);
      setValues(emptyPerson());
      setCredential({ loginId: data.loginId, temporaryPassword: data.temporaryPassword, name: data.record?.fullName, id: data.record?.accountId });
      toast.success("Staff member added");
    },
    onError: (e) => { setErrors(mapServerFields(fieldErrors(e), "staffId")); setFormError(errorMessage(e)); },
  });
  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
        <DialogContent
          title="Add staff member"
          description="Assign their services on the next screen."
          footer={<><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button form="add-staff" type="submit" loading={create.isPending}>Add staff</Button></>}
        >
          <form id="add-staff" noValidate className="flex flex-col gap-4" onSubmit={(e) => {
            e.preventDefault();
            const errs = validatePerson(values, "Staff ID");
            setErrors(errs);
            setFormError(null);
            if (!Object.keys(errs).length) create.mutate();
          }}>
            {formError && <Notice tone="no">{formError}</Notice>}
            <PersonFields values={values} onChange={setValues} errors={errors} idLabel="Staff ID" idHint="Also their login ID." />
          </form>
        </DialogContent>
      </Dialog>
      <CredentialDialog credential={credential} onClose={() => { const id = credential?.id; setCredential(null); if (id) router.push(`/staff/${id}`); }} />
    </>
  );
}
