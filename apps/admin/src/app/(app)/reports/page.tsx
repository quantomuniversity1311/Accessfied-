"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { CalendarClock, Check, Download, FileSpreadsheet, Filter, ScanLine, X } from "lucide-react";
import { toast } from "sonner";
import { REASONS, reasonCopy } from "@quantum-access/api-client";
import { api, ensureOk, errorMessage, get, qa } from "@/lib/api";
import { addDays, campusDate, formatDateTime, num } from "@/lib/format";
import { downloadResponse } from "@/lib/utils";
import { useServices } from "@/components/data/hooks";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { DecisionBadge } from "@/components/ui/badge";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, Notice, TableSkeleton } from "@/components/ui/states";

interface Filters { from: string; to: string; serviceId: string; session: string; decision: string; reasonCode: string; studentId: string; staffId: string }

export default function ReportsPage() {
  return <Suspense><Reports /></Suspense>;
}

function Reports() {
  const params = useSearchParams();
  const today = campusDate();
  const initial: Filters = { from: addDays(today, -6), to: today, serviceId: "", session: "", decision: "", reasonCode: "", studentId: params.get("studentId") ?? "", staffId: "" };
  const [draft, setDraft] = useState<Filters>(initial);
  const [filters, setFilters] = useState<Filters>(initial);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const services = useServices(true);

  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as Partial<Filters>;

  const summary = useQuery({
    queryKey: ["report-summary", filters.from, filters.to, filters.serviceId],
    queryFn: () => get(() => api.GET("/api/v1/admin/reports/summary", { params: { query: { from: filters.from, to: filters.to, serviceId: filters.serviceId || undefined } } })),
  });

  const scans = useInfiniteQuery({
    queryKey: ["report-scans", query],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => get(() => api.GET("/api/v1/admin/reports/scans", { params: { query: { ...query, cursor: pageParam, limit: 50 } } })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const rows = scans.data?.pages.flatMap((p) => p.items ?? []) ?? [];

  const exportFile = useMutation({
    mutationFn: async (format: "csv" | "xlsx") => {
      const sp = new URLSearchParams({ format, ...query } as Record<string, string>);
      const res = await ensureOk(await qa.fetch(`/api/v1/admin/reports/scans/export?${sp}`));
      await downloadResponse(res, `scans.${format}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  function apply(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.from || !draft.to || draft.to < draft.from) return setRangeError("Choose a start date on or before the end date.");
    const days = (new Date(draft.to).getTime() - new Date(draft.from).getTime()) / 86_400_000;
    if (days > 92) return setRangeError("Choose a range of at most 93 days.");
    setRangeError(null);
    setFilters({ ...draft, studentId: draft.studentId.trim(), staffId: draft.staffId.trim(), session: draft.session.trim() });
  }

  const set = (k: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setDraft({ ...draft, [k]: e.target.value });
  const s = summary.data;

  return (
    <>
      <PageHeader
        title="Reports"
        description="Every committed scan decision, filtered by date, service, session, result or person. Dates are campus dates (IST)."
        actions={
          <>
            <Button variant="secondary" loading={exportFile.isPending && exportFile.variables === "csv"} onClick={() => exportFile.mutate("csv")}><Download aria-hidden /> CSV</Button>
            <Button variant="secondary" loading={exportFile.isPending && exportFile.variables === "xlsx"} onClick={() => exportFile.mutate("xlsx")}><FileSpreadsheet aria-hidden /> Excel</Button>
          </>
        }
      />
      <Card className="mb-6">
        <form onSubmit={apply} className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Report filters">
          <Field label="From"><Input type="date" value={draft.from} max={draft.to} onChange={set("from")} /></Field>
          <Field label="To"><Input type="date" value={draft.to} min={draft.from} onChange={set("to")} /></Field>
          <Field label="Service">
            <Select value={draft.serviceId} onChange={set("serviceId")}>
              <option value="">All services</option>
              {services.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </Field>
          <Field label="Session"><Input value={draft.session} onChange={set("session")} placeholder="e.g. Lunch" /></Field>
          <Field label="Result">
            <Select value={draft.decision} onChange={set("decision")}>
              <option value="">Granted and denied</option>
              <option value="GRANTED">Granted</option>
              <option value="DENIED">Denied</option>
            </Select>
          </Field>
          <Field label="Reason">
            <Select value={draft.reasonCode} onChange={set("reasonCode")}>
              <option value="">Any reason</option>
              {Object.entries(REASONS).map(([code, r]) => <option key={code} value={code}>{code === "OK" ? "Granted" : r.title}</option>)}
            </Select>
          </Field>
          <Field label="Student ID"><Input value={draft.studentId} onChange={set("studentId")} className="font-mono" spellCheck={false} /></Field>
          <Field label="Staff ID"><Input value={draft.staffId} onChange={set("staffId")} className="font-mono" spellCheck={false} /></Field>
          {rangeError && <div className="sm:col-span-2 lg:col-span-4"><Notice tone="no">{rangeError}</Notice></div>}
          <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="button" variant="ghost" onClick={() => { setDraft(initial); setFilters(initial); setRangeError(null); }}>Reset</Button>
            <Button type="submit"><Filter aria-hidden /> Apply filters</Button>
          </div>
        </form>
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Granted" value={s && (s.granted ?? 0)} icon={Check} tone="ok" />
        <StatCard label="Denied" value={s && (s.denied ?? 0)} icon={X} tone="no" />
        <StatCard label="Total scans" value={s && (s.granted ?? 0) + (s.denied ?? 0)} icon={ScanLine} />
        <StatCard label="Services with activity" value={s && (s.byService?.length ?? 0)} icon={CalendarClock} />
      </div>
      <p className="-mt-3 mb-4 text-[13px] text-ink-3">Totals cover the date range and service; the table below also applies the other filters.</p>

      <Card>
        {scans.isError ? <ErrorState message={errorMessage(scans.error)} onRetry={() => scans.refetch()} /> :
          scans.isLoading ? <TableSkeleton rows={8} cols={6} /> :
          rows.length === 0 ? <EmptyState title="No scans match these filters" /> : (
            <>
              <Table caption="Scan decisions">
                <THead><tr><TH>When</TH><TH>Student</TH><TH>Service</TH><TH>Session</TH><TH>Result</TH><TH>Usage</TH><TH>Scanned by</TH></tr></THead>
                <tbody>
                  {rows.map((r) => (
                    <TR key={r.id}>
                      <TD className="tabular whitespace-nowrap text-ink-2">{formatDateTime(r.scannedAt)}</TD>
                      <TD>
                        <div className="flex items-center gap-3">
                          <Avatar name={r.studentId ? r.studentName : undefined} />
                          {r.studentId ? <div className="min-w-0"><p className="whitespace-nowrap font-medium">{r.studentName}</p><p className="font-mono text-xs text-ink-3">{r.studentId}</p></div> : <span className="text-ink-3">Unidentified code</span>}
                        </div>
                      </TD>
                      <TD>{r.serviceName}</TD>
                      <TD className="text-ink-2">{r.sessionName ?? "—"}</TD>
                      <TD>
                        <DecisionBadge decision={r.decision} />
                        {r.decision !== "GRANTED" && <p className="mt-0.5 text-xs text-ink-2">{reasonCopy(r.reasonCode).title}</p>}
                      </TD>
                      <TD className="tabular text-ink-2">{r.usedAfter != null ? `${r.usedAfter}${r.maxScans ? ` of ${r.maxScans}` : ""}` : "—"}</TD>
                      <TD><span>{r.staffName}</span><p className="font-mono text-xs text-ink-3">{r.staffId}</p></TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
              <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-ink-2">
                <span aria-live="polite">Showing {num(rows.length)} scans</span>
                {scans.hasNextPage && <Button variant="secondary" size="sm" loading={scans.isFetchingNextPage} onClick={() => scans.fetchNextPage()}>Load more</Button>}
              </div>
            </>
          )}
      </Card>
    </>
  );
}
