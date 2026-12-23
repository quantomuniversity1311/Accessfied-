"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";
import { api, call, ensureOk, errorMessage, qa } from "@/lib/api";
import { downloadResponse } from "@/lib/utils";
import { num } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/input";
import { Notice } from "@/components/ui/states";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/ui/confirm";

type Step = "upload" | "preview" | "done";

export default function ImportPage() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [applyServices, setApplyServices] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [credentialsTaken, setCredentialsTaken] = useState(false);

  const preview = useMutation({
    mutationFn: async (f: File) => {
      const form = new FormData();
      form.append("file", f);
      return (await call(() => api.POST("/api/v1/admin/students/import/preview", { body: form as never, bodySerializer: (b) => b as unknown as FormData }))).data;
    },
    onSuccess: () => setStep("preview"),
  });
  const p = preview.data;

  const commit = useMutation({
    mutationFn: () => call(() => api.POST("/api/v1/admin/students/import/{jobId}/commit", { params: { path: { jobId: p!.jobId! } }, body: { applyServices } })),
    onSuccess: () => {
      setStep("done");
      qc.invalidateQueries({ queryKey: ["students"] });
    },
  });
  const result = commit.data?.data;

  const credentials = useMutation({
    mutationFn: async () => {
      const res = await ensureOk(await qa.fetch(`/api/v1/admin/students/import/${p!.jobId}/credentials`, { method: "POST" }));
      await downloadResponse(res, "student-credentials.csv");
    },
    onSuccess: () => {
      setCredentialsTaken(true);
      toast.success("Credentials downloaded");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const counts = p?.counts;

  return (
    <>
      <PageHeader
        back={<Link href="/students" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Students</Link>}
        title="Import students"
        description="Add or update many students from a spreadsheet. Nothing is saved until you confirm."
      />
      <ol className="mb-6 flex flex-wrap gap-2 text-sm" aria-label="Import steps">
        {(["upload", "preview", "done"] as const).map((s, i) => {
          const reached = ["upload", "preview", "done"].indexOf(step) >= i;
          return (
            <li key={s} aria-current={step === s ? "step" : undefined} className={`flex items-center gap-2 rounded-full px-3 py-1 font-medium ${step === s ? "bg-primary text-on-primary" : reached ? "bg-tint text-on-tint" : "bg-sunken text-ink-3"}`}>
              {i + 1}. {s === "upload" ? "Upload file" : s === "preview" ? "Check changes" : "Finish"}
            </li>
          );
        })}
      </ol>

      {step === "upload" && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader title="Choose a file" description="CSV or Excel (.xlsx), up to 10 MB and 10,000 rows." />
            <CardBody className="flex flex-col gap-4">
              {preview.isError && <Notice tone="no">{errorMessage(preview.error)}</Notice>}
              <button
                type="button"
                onClick={() => input.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) setFile(f); }}
                className="flex cursor-pointer flex-col items-center gap-2 rounded-[var(--radius-card)] border-2 border-dashed border-line-strong bg-sunken/40 px-6 py-10 text-center transition-colors hover:border-primary hover:bg-tint/50"
              >
                <FileSpreadsheet className="size-8 text-ink-2" aria-hidden />
                {file ? (
                  <><span className="font-semibold text-ink">{file.name}</span><span className="text-sm text-ink-2">{(file.size / 1024).toFixed(0)} KB · choose another file</span></>
                ) : (
                  <><span className="font-semibold text-ink">Drop a file here or browse</span><span className="text-sm text-ink-2">.csv or .xlsx</span></>
                )}
              </button>
              <input ref={input} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label="Choose import file" />
              <div className="flex justify-end">
                <Button disabled={!file} loading={preview.isPending} onClick={() => file && preview.mutate(file)}><Upload aria-hidden /> Check file</Button>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Columns" />
            <CardBody>
              <Table caption="Expected columns">
                <THead><tr><TH>Column</TH><TH>Notes</TH></tr></THead>
                <tbody className="text-[13.5px]">
                  <TR><TD className="font-mono">student_id</TD><TD>Required. Leading zeros are kept.</TD></TR>
                  <TR><TD className="font-mono">full_name</TD><TD>Required.</TD></TR>
                  <TR><TD className="font-mono">email</TD><TD>Optional.</TD></TR>
                  <TR><TD className="font-mono">mobile</TD><TD>Optional.</TD></TR>
                  <TR><TD className="font-mono">status</TD><TD>ACTIVE or INACTIVE. Empty keeps the current status.</TD></TR>
                  <TR><TD className="font-mono">services</TD><TD>Service codes separated by |, e.g. MESS|TRANSPORT.</TD></TR>
                </tbody>
              </Table>
              <p className="mt-3 text-[13px] text-ink-3">Format ID columns as text in Excel so leading zeros aren&apos;t lost before upload.</p>
            </CardBody>
          </Card>
        </div>
      )}

      {step === "preview" && p && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Rows" value={counts?.total} />
            <Stat label="New students" value={counts?.insert} />
            <Stat label="Updates" value={counts?.update} />
            <Stat label="Rows with errors" value={counts?.error} tone={counts?.error ? "no" : undefined} />
          </div>
          {!!counts?.error && (
            <Card>
              <CardHeader title="Rows that won't be imported" description="Fix these in the file and upload again, or continue to import only the valid rows." />
              <Table caption="Row errors">
                <THead><tr><TH>Row</TH><TH>Column</TH><TH>Problem</TH></tr></THead>
                <tbody>
                  {p.errors?.slice(0, 200).map((e, i) => (
                    <TR key={i}><TD className="tabular">{e.row}</TD><TD className="font-mono text-[13px]">{e.field}</TD><TD className="text-no">{e.message}</TD></TR>
                  ))}
                </tbody>
              </Table>
              {(p.errors?.length ?? 0) > 200 && <p className="px-5 py-3 text-sm text-ink-2">Showing the first 200 of {num(p.errors?.length)} errors.</p>}
            </Card>
          )}
          <Card>
            <CardHeader title="Preview" description={`First ${p.sample?.length ?? 0} valid rows`} />
            <Table caption="Import preview">
              <THead><tr><TH>Row</TH><TH>Change</TH><TH>Student ID</TH><TH>Name</TH><TH>Status</TH><TH>Services</TH></tr></THead>
              <tbody>
                {p.sample?.map((r) => (
                  <TR key={r.row}>
                    <TD className="tabular text-ink-2">{r.row}</TD>
                    <TD>{r.action === "INSERT" ? <Badge tone="ok">New</Badge> : <Badge tone="info">Update</Badge>}</TD>
                    <TD className="font-mono text-[13.5px]">{r.studentId}</TD>
                    <TD>{r.fullName}</TD>
                    <TD className="text-ink-2">{r.status ?? "—"}</TD>
                    <TD className="text-ink-2">{r.services?.join(", ") || "—"}</TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          </Card>
          <Card>
            <CardBody className="flex flex-wrap items-center justify-between gap-4">
              <label className="flex cursor-pointer items-start gap-3">
                <Checkbox checked={applyServices} onChange={(e) => setApplyServices(e.target.checked)} className="mt-1" />
                <span>
                  <span className="font-medium">Apply the services column</span>
                  <span className="block text-sm text-ink-2">Each student&apos;s services are set to exactly the listed ones. Rows with an empty column are left unchanged.</span>
                </span>
              </label>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => { setStep("upload"); preview.reset(); }}>Upload a different file</Button>
                <Button disabled={!((counts?.insert ?? 0) + (counts?.update ?? 0))} onClick={() => setConfirm(true)}>
                  Import {num((counts?.insert ?? 0) + (counts?.update ?? 0))} rows
                </Button>
              </div>
            </CardBody>
          </Card>
          {commit.isError && <Notice tone="no" title="Nothing was imported">{errorMessage(commit.error)}</Notice>}
        </div>
      )}

      {step === "done" && result && (
        <Card>
          <CardBody className="flex flex-col items-start gap-5 py-8">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="size-7 text-ok" aria-hidden />
              <h2 className="text-xl font-semibold">Import complete</h2>
            </div>
            <p className="text-ink-2">
              Saved {num(result.inserted)} new and {num(result.updated)} updated students
              {applyServices ? `, with ${num(result.assignmentsChanged)} service changes` : ""}.
            </p>
            {(result.inserted ?? 0) > 0 && (
              <Notice tone="warn" title="Download the temporary passwords now">
                New students need these to log in for the first time. The file can be downloaded once; keep it private and delete it after handing passwords over.
              </Notice>
            )}
            <div className="flex flex-wrap gap-2">
              {(result.inserted ?? 0) > 0 && (
                <Button onClick={() => credentials.mutate()} loading={credentials.isPending} disabled={credentialsTaken}>
                  <Download aria-hidden /> {credentialsTaken ? "Downloaded" : "Download passwords (CSV)"}
                </Button>
              )}
              <Button asChild variant="secondary"><Link href="/students">Go to students</Link></Button>
            </div>
          </CardBody>
        </Card>
      )}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        tone="primary"
        title="Import these students?"
        description={`${num(counts?.insert)} will be added and ${num(counts?.update)} updated${counts?.error ? `; ${num(counts.error)} rows with errors are skipped` : ""}. The import is all-or-nothing: if anything changed since the check, nothing is saved.`}
        confirmLabel="Import"
        onConfirm={() => commit.mutateAsync()}
      />
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value?: number; tone?: "no" }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
      <p className="text-sm text-ink-2">{label}</p>
      <p className={`tabular mt-1 font-display text-2xl font-bold ${tone === "no" ? "text-no" : "text-ink"}`}>{num(value)}</p>
    </div>
  );
}
