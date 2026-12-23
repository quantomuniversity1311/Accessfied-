"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, Camera, KeyRound, QrCode, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { reasonCopy } from "@quantum-access/api-client";
import { api, call, errorMessage, fieldErrors, get } from "@/lib/api";
import { addDays, campusDate, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DecisionBadge, StatusBadge } from "@/components/ui/badge";
import { EmptyState, ErrorState, Notice, Skeleton, TableSkeleton } from "@/components/ui/states";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/ui/confirm";
import { CredentialDialog } from "@/components/data/credential";
import { AssignmentList } from "@/components/data/assignments";
import { mapServerFields, PersonFields, validatePerson, type PersonValues } from "@/components/data/person-form";

export default function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const key = ["student", id];
  const student = useQuery({ queryKey: key, queryFn: () => get(() => api.GET("/api/v1/admin/students/{id}", { params: { path: { id } } })) });
  const s = student.data;

  const [values, setValues] = useState<PersonValues | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [credential, setCredential] = useState<{ loginId?: string; temporaryPassword?: string; name?: string } | null>(null);

  useEffect(() => {
    if (s && !values) setValues({ id: s.studentId ?? "", fullName: s.fullName ?? "", email: s.email ?? "", mobile: s.mobile ?? "", status: s.status ?? "ACTIVE" });
  }, [s, values]);

  const dirty = !!(s && values && (values.id !== s.studentId || values.fullName !== s.fullName || values.email !== (s.email ?? "") || values.mobile !== (s.mobile ?? "") || values.status !== s.status));

  const save = useMutation({
    mutationFn: (v: PersonValues) =>
      call(() =>
        api.PATCH("/api/v1/admin/students/{id}", {
          params: { path: { id }, header: { "If-Match": String(s!.version) } },
          body: { studentId: v.id.trim(), fullName: v.fullName.trim(), email: v.email.trim() || undefined, mobile: v.mobile.trim() || undefined, status: v.status },
        }),
      ),
    onSuccess: ({ data }) => {
      qc.setQueryData(key, data);
      qc.invalidateQueries({ queryKey: ["students"] });
      setValues({ id: data.studentId ?? "", fullName: data.fullName ?? "", email: data.email ?? "", mobile: data.mobile ?? "", status: data.status ?? "ACTIVE" });
      setErrors({});
      setFormError(null);
      toast.success("Changes saved");
    },
    onError: (e) => {
      setErrors(mapServerFields(fieldErrors(e), "studentId"));
      setFormError(errorMessage(e));
    },
  });

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!values) return;
    const errs = validatePerson(values, "Student ID");
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) return;
    if (values.status === "INACTIVE" && s?.status === "ACTIVE") setConfirmDeactivate(true);
    else save.mutate(values);
  }

  if (student.isError) {
    return <Card><ErrorState message={errorMessage(student.error)} onRetry={() => student.refetch()} /></Card>;
  }

  return (
    <>
      <PageHeader
        back={<Link href="/students" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Students</Link>}
        media={s && <Avatar name={s.fullName} size="lg" />}
        title={s ? s.fullName : <Skeleton className="h-8 w-64" />}
        description={s ? <span className="flex items-center gap-2"><span className="font-mono">{s.studentId}</span><StatusBadge status={s.status} /></span> : undefined}
        actions={
          s && (
            <>
              <Button variant="secondary" onClick={() => setConfirmReset(true)}><KeyRound aria-hidden /> Reset password</Button>
              <Button variant="danger-outline" onClick={() => setConfirmRevoke(true)}><QrCode aria-hidden /> Reset QR code</Button>
            </>
          )
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Details" description={s ? `Updated ${formatDateTime(s.updatedAt)}` : undefined} />
            <CardBody>
              {!values ? (
                <div className="grid gap-4 sm:grid-cols-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div>
              ) : (
                <form onSubmit={submit} noValidate className="flex flex-col gap-5">
                  {formError && <Notice tone="no">{formError}</Notice>}
                  {s?.mustChangePassword && <Notice tone="info">The student must set a new password at their next login.</Notice>}
                  <PersonFields values={values} onChange={setValues} errors={errors} idLabel="Student ID" idHint="Also their login ID. Kept exactly as typed." />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" disabled={!dirty || save.isPending} onClick={() => { setValues(null); setErrors({}); setFormError(null); }}>
                      Discard
                    </Button>
                    <Button type="submit" disabled={!dirty} loading={save.isPending}>Save changes</Button>
                  </div>
                </form>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Services" description="Which campus services this student can use." />
            {!s ? <TableSkeleton rows={3} cols={2} /> : (
              <AssignmentList kind="students" accountId={id} assignments={s.services ?? []} queryKey={key} />
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <PhotoCard id={id} hasPhoto={!!s?.hasPhoto} version={s?.updatedAt} loading={!s} />
          <HistoryCard studentId={s?.studentId} />
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeactivate}
        onOpenChange={setConfirmDeactivate}
        title="Deactivate this student?"
        description="They're logged out everywhere, their QR code stops working and every scan is denied until you reactivate them."
        confirmLabel="Deactivate"
        onConfirm={() => save.mutateAsync(values!)}
      />
      <ConfirmDialog
        open={confirmRevoke}
        onOpenChange={setConfirmRevoke}
        title="Give this student a new QR code?"
        description="The current code stops working at once, including screenshots and printed copies. The app shows the new code within a minute, and that one stays the same until you reset it again."
        confirmLabel="Reset code"
        onConfirm={async () => {
          try {
            await call(() => api.POST("/api/v1/admin/students/{id}/revoke-qr", { params: { path: { id } } }));
            toast.success("QR code reset");
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        tone="primary"
        title="Reset this student's password?"
        description="Their current password stops working and they're logged out on every device. You'll get a temporary password to hand over."
        confirmLabel="Reset password"
        onConfirm={async () => {
          try {
            const { data } = await call(() => api.POST("/api/v1/admin/students/{id}/reset-password", { params: { path: { id } } }));
            setCredential({ ...data, name: s?.fullName });
            qc.invalidateQueries({ queryKey: key });
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
      <CredentialDialog credential={credential} onClose={() => setCredential(null)} />
    </>
  );
}

function PhotoCard({ id, hasPhoto, version, loading }: { id: string; hasPhoto: boolean; version?: string; loading: boolean }) {
  const qc = useQueryClient();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("photo", file);
      return call(() => api.PUT("/api/v1/admin/students/{id}/photo", { params: { path: { id } }, body: form as never, bodySerializer: (b) => b as unknown as FormData }));
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["student", id] }); toast.success("Photo updated"); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Card>
      <CardHeader title="Photo" description="Optional. Shown to staff after a scan to confirm identity." />
      <CardBody className="flex items-center gap-5">
        <div className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-sunken">
          {loading ? <Skeleton className="size-full" /> : hasPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/v1/admin/students/${id}/photo?v=${encodeURIComponent(version ?? "")}`} alt="Student photo" className="size-full object-cover" />
          ) : <Camera className="size-7 text-ink-3" aria-hidden />}
        </div>
        <div className="flex flex-col items-start gap-2">
          <label className="inline-flex">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="peer sr-only"
              disabled={upload.isPending}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                if (f.size > 2 * 1024 * 1024) return void toast.error("Choose an image under 2 MB.");
                upload.mutate(f);
              }}
            />
            <span className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-sm font-medium hover:bg-sunken peer-focus-visible:outline-2 peer-focus-visible:outline-live">
              {upload.isPending ? "Uploading…" : hasPhoto ? "Replace photo" : "Upload photo"}
            </span>
          </label>
          {hasPhoto && (
            <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(true)}><Trash2 aria-hidden /> Remove</Button>
          )}
          <p className="text-xs text-ink-3">JPEG, PNG or WebP, up to 2 MB.</p>
        </div>
      </CardBody>
      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title="Remove the photo?"
        confirmLabel="Remove photo"
        onConfirm={async () => {
          try {
            await call(() => api.DELETE("/api/v1/admin/students/{id}/photo", { params: { path: { id } } }));
            qc.invalidateQueries({ queryKey: ["student", id] });
            toast.success("Photo removed");
          } catch (e) { toast.error(errorMessage(e)); throw e; }
        }}
      />
    </Card>
  );
}

function HistoryCard({ studentId }: { studentId?: string }) {
  const to = campusDate();
  const from = addDays(to, -30);
  const history = useQuery({
    queryKey: ["student-history", studentId, from],
    enabled: !!studentId,
    queryFn: () => get(() => api.GET("/api/v1/admin/reports/scans", { params: { query: { studentId, from, to, limit: 20 } } })),
  });
  return (
    <Card>
      <CardHeader
        title="Recent scans"
        description="Last 30 days"
        actions={studentId && <Button asChild variant="ghost" size="sm"><Link href={`/reports?studentId=${encodeURIComponent(studentId)}`}>All</Link></Button>}
      />
      {history.isError ? <ErrorState message={errorMessage(history.error)} onRetry={() => history.refetch()} /> :
        !history.data ? <TableSkeleton rows={4} cols={3} /> :
        !history.data.items?.length ? <EmptyState icon={<Ban className="size-5" aria-hidden />} title="No scans in the last 30 days" /> : (
          <Table caption="Recent scans for this student">
            <THead><tr><TH>When</TH><TH>Service</TH><TH>Result</TH></tr></THead>
            <tbody>
              {history.data.items.map((r) => (
                <TR key={r.id}>
                  <TD className="tabular whitespace-nowrap text-ink-2">{formatDateTime(r.scannedAt)}</TD>
                  <TD><p>{r.serviceName}</p>{r.sessionName && <p className="text-xs text-ink-3">{r.sessionName}</p>}</TD>
                  <TD>
                    <DecisionBadge decision={r.decision} />
                    {r.decision !== "GRANTED" && <p className="mt-0.5 text-xs text-ink-2">{reasonCopy(r.reasonCode).title}</p>}
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        )}
    </Card>
  );
}
