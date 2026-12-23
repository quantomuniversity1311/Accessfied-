"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { reasonCopy } from "@quantum-access/api-client";
import { api, errorMessage, get } from "@/lib/api";
import { formatDate, formatTime, num } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DecisionBadge } from "@/components/ui/badge";
import { EmptyState, ErrorState, Skeleton, TableSkeleton } from "@/components/ui/states";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";

export default function DashboardPage() {
  const summary = useQuery({
    queryKey: ["summary", "today"],
    queryFn: () => get(() => api.GET("/api/v1/admin/reports/summary")),
    refetchInterval: 30_000,
  });
  const s = summary.data;
  const total = (s?.granted ?? 0) + (s?.denied ?? 0);

  return (
    <>
      <PageHeader
        title="Today"
        description={s ? `${formatDate(s.serverTime)} · campus time (IST) · updated ${formatTime(s.serverTime)}` : "Campus time (IST)"}
        actions={
          <Button variant="secondary" onClick={() => summary.refetch()} loading={summary.isFetching} aria-label="Refresh dashboard">
            {!summary.isFetching && <RefreshCw aria-hidden />} Refresh
          </Button>
        }
      />
      {summary.isError ? (
        <Card><ErrorState message={errorMessage(summary.error)} onRetry={() => summary.refetch()} /></Card>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Kpi label="Granted scans" value={s?.granted} tone="ok" loading={!s} hint={s && total ? `${Math.round((s.granted! / total) * 100)}% of ${num(total)} scans` : undefined} />
            <Kpi label="Denied scans" value={s?.denied} tone="no" loading={!s} hint={s && total ? `${Math.round((s.denied! / total) * 100)}% of ${num(total)} scans` : undefined} />
            <Kpi label="Active students" value={s?.activeStudents} loading={!s} href="/students" />
            <Kpi label="Active services" value={s?.activeServices} loading={!s} href="/services" hint={s ? `${num(s.activeStaff)} active staff` : undefined} />
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader title="Scans by service" description="Granted and denied, today" />
              {!s ? <TableSkeleton rows={4} cols={3} /> : !s.byService?.length ? (
                <EmptyState title="No scans yet today" body="Counts appear here as staff scan student codes." />
              ) : (
                <ul className="divide-y divide-line">
                  {s.byService.map((c) => {
                    const t = (c.granted ?? 0) + (c.denied ?? 0);
                    return (
                      <li key={c.id} className="px-5 py-3.5">
                        <div className="flex items-baseline justify-between gap-4">
                          <p className="font-medium text-ink">{c.label}</p>
                          <p className="tabular text-sm text-ink-2">
                            <span className="font-semibold text-ok">{num(c.granted)}</span> granted · <span className="font-semibold text-no">{num(c.denied)}</span> denied
                          </p>
                        </div>
                        <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-sunken" aria-hidden>
                          <div className="bg-ok" style={{ width: `${t ? ((c.granted ?? 0) / t) * 100 : 0}%` }} />
                          <div className="bg-no" style={{ width: `${t ? ((c.denied ?? 0) / t) * 100 : 0}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader title="Why scans were denied" description="Today" />
              {!s ? <TableSkeleton rows={4} cols={2} /> : !s.byReason?.length ? (
                <EmptyState icon={<CheckCircle2 className="size-5" aria-hidden />} title="No denials today" />
              ) : (
                <ul className="divide-y divide-line">
                  {s.byReason.map((r) => (
                    <li key={r.reasonCode} className="flex items-center justify-between gap-4 px-5 py-3">
                      <span className="flex items-center gap-2.5 text-ink">
                        <XCircle className="size-4 text-no" aria-hidden />
                        {reasonCopy(r.reasonCode).title}
                      </span>
                      <span className="tabular font-semibold text-ink">{num(r.count)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card>
            <CardHeader title="By session" description="Granted scans per session today" />
            {!s ? <TableSkeleton rows={3} cols={3} /> : !s.bySession?.length ? (
              <EmptyState title="No session activity yet" />
            ) : (
              <Table caption="Scans by session today">
                <THead><tr><TH>Session</TH><TH>Service</TH><TH className="text-right">Granted</TH><TH className="text-right">Denied</TH></tr></THead>
                <tbody>
                  {s.bySession.map((c) => (
                    <TR key={`${c.id}-${c.label}`}>
                      <TD className="font-medium">{c.label}</TD>
                      <TD className="text-ink-2">{c.service}</TD>
                      <TD className="tabular text-right">{num(c.granted)}</TD>
                      <TD className="tabular text-right">{num(c.denied)}</TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Recent activity"
              description="Latest scans across all services"
              actions={<Button asChild variant="ghost" size="sm"><Link href="/reports">All scans <ArrowRight aria-hidden /></Link></Button>}
            />
            {!s ? <TableSkeleton rows={5} cols={5} /> : !s.recent?.length ? (
              <EmptyState title="No scans yet today" />
            ) : (
              <Table caption="Recent scans">
                <THead><tr><TH>Time</TH><TH>Student</TH><TH>Service</TH><TH>Result</TH><TH>Scanned by</TH></tr></THead>
                <tbody>
                  {s.recent.map((r) => (
                    <TR key={r.id}>
                      <TD className="tabular whitespace-nowrap text-ink-2">{formatTime(r.scannedAt)}</TD>
                      <TD>
                        {r.studentId ? (
                          <><span className="font-medium">{r.studentName}</span> <span className="text-ink-3">· {r.studentId}</span></>
                        ) : <span className="text-ink-3">Unidentified code</span>}
                      </TD>
                      <TD>{r.serviceName}{r.sessionName && <span className="text-ink-3"> · {r.sessionName}</span>}</TD>
                      <TD>
                        <div className="flex flex-col items-start gap-0.5">
                          <DecisionBadge decision={r.decision} />
                          {r.decision !== "GRANTED" && <span className="text-xs text-ink-2">{reasonCopy(r.reasonCode).title}</span>}
                        </div>
                      </TD>
                      <TD className="text-ink-2">{r.staffName}</TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

function Kpi({ label, value, hint, tone, loading, href }: { label: string; value?: number; hint?: string; tone?: "ok" | "no"; loading: boolean; href?: string }) {
  const body = (
    <>
      <p className="flex items-center gap-2 text-sm font-medium text-ink-2">
        {tone && <span aria-hidden className={tone === "ok" ? "size-2 rounded-full bg-ok" : "size-2 rounded-full bg-no"} />}
        {label}
      </p>
      <div className="mt-2">
        {loading ? <Skeleton className="h-8 w-20" /> : <span className="tabular font-display text-[32px] font-bold leading-none text-ink">{num(value)}</span>}
        {hint && <p className="mt-2 text-[13px] text-ink-3">{hint}</p>}
      </div>
    </>
  );
  const cls = "block rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)]";
  return href ? (
    <Link href={href} className={`${cls} transition-colors hover:border-line-strong`}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
