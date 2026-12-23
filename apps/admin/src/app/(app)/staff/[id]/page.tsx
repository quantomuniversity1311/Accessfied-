"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { api, call, errorMessage, fieldErrors, get } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { ErrorState, Notice, Skeleton, TableSkeleton } from "@/components/ui/states";
import { ConfirmDialog } from "@/components/ui/confirm";
import { CredentialDialog } from "@/components/data/credential";
import { AssignmentList } from "@/components/data/assignments";
import { mapServerFields, PersonFields, validatePerson, type PersonValues } from "@/components/data/person-form";

export default function StaffMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const key = ["staff-member", id];
  const staff = useQuery({ queryKey: key, queryFn: () => get(() => api.GET("/api/v1/admin/staff/{id}", { params: { path: { id } } })) });
  const s = staff.data;
  const [values, setValues] = useState<PersonValues | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [credential, setCredential] = useState<{ loginId?: string; temporaryPassword?: string; name?: string } | null>(null);

  useEffect(() => {
    if (s && !values) setValues({ id: s.staffId ?? "", fullName: s.fullName ?? "", email: s.email ?? "", mobile: s.mobile ?? "", status: s.status ?? "ACTIVE" });
  }, [s, values]);
  const dirty = !!(s && values && (values.id !== s.staffId || values.fullName !== s.fullName || values.email !== (s.email ?? "") || values.mobile !== (s.mobile ?? "") || values.status !== s.status));

  const save = useMutation({
    mutationFn: (v: PersonValues) => call(() => api.PATCH("/api/v1/admin/staff/{id}", {
      params: { path: { id }, header: { "If-Match": String(s!.version) } },
      body: { staffId: v.id.trim(), fullName: v.fullName.trim(), email: v.email.trim() || undefined, mobile: v.mobile.trim() || undefined, status: v.status },
    })),
    onSuccess: ({ data }) => {
      qc.setQueryData(key, data);
      qc.invalidateQueries({ queryKey: ["staff"] });
      setValues(null);
      setErrors({});
      setFormError(null);
      toast.success("Changes saved");
    },
    onError: (e) => { setErrors(mapServerFields(fieldErrors(e), "staffId")); setFormError(errorMessage(e)); },
  });

  if (staff.isError) return <Card><ErrorState message={errorMessage(staff.error)} onRetry={() => staff.refetch()} /></Card>;

  return (
    <>
      <PageHeader
        back={<Link href="/staff" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Staff</Link>}
        media={s && <Avatar name={s.fullName} size="lg" />}
        title={s ? s.fullName : <Skeleton className="h-8 w-64" />}
        description={s ? <span className="flex items-center gap-2"><span className="font-mono">{s.staffId}</span><StatusBadge status={s.status} /></span> : undefined}
        actions={s && <Button variant="secondary" onClick={() => setConfirmReset(true)}><KeyRound aria-hidden /> Reset password</Button>}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Details" description={s ? `Updated ${formatDateTime(s.updatedAt)}` : undefined} />
          <CardBody>
            {!values ? <Skeleton className="h-60" /> : (
              <form noValidate className="flex flex-col gap-5" onSubmit={(e) => {
                e.preventDefault();
                const errs = validatePerson(values, "Staff ID");
                setErrors(errs);
                setFormError(null);
                if (Object.keys(errs).length) return;
                if (values.status === "INACTIVE" && s?.status === "ACTIVE") setConfirmDeactivate(true);
                else save.mutate(values);
              }}>
                {formError && <Notice tone="no">{formError}</Notice>}
                <PersonFields values={values} onChange={setValues} errors={errors} idLabel="Staff ID" idHint="Also their login ID." />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="secondary" disabled={!dirty || save.isPending} onClick={() => { setValues(null); setErrors({}); setFormError(null); }}>Discard</Button>
                  <Button type="submit" disabled={!dirty} loading={save.isPending}>Save changes</Button>
                </div>
              </form>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Services they can scan" description="Staff see and scan only these services. They can read session times but not change them." />
          {!s ? <TableSkeleton rows={3} cols={2} /> : <AssignmentList kind="staff" accountId={id} assignments={s.services ?? []} queryKey={key} />}
        </Card>
      </div>
      <ConfirmDialog
        open={confirmDeactivate}
        onOpenChange={setConfirmDeactivate}
        title="Deactivate this staff member?"
        description="They're logged out everywhere and can't scan until reactivated."
        confirmLabel="Deactivate"
        onConfirm={() => save.mutateAsync(values!)}
      />
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        tone="primary"
        title="Reset this staff member's password?"
        description="Their current password stops working and they're logged out on every device."
        confirmLabel="Reset password"
        onConfirm={async () => {
          try {
            const { data } = await call(() => api.POST("/api/v1/admin/staff/{id}/reset-password", { params: { path: { id } } }));
            setCredential({ ...data, name: s?.fullName });
            qc.invalidateQueries({ queryKey: key });
          } catch (e) { toast.error(errorMessage(e)); throw e; }
        }}
      />
      <CredentialDialog credential={credential} onClose={() => setCredential(null)} />
    </>
  );
}
