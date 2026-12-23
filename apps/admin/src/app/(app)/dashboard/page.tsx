"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, CheckCircle2, ChevronRight, RefreshCw, UserCog, Users, type LucideIcon } from "lucide-react";
import { reasonCopy } from "@quantum-access/api-client";
import { api, errorMessage, get } from "@/lib/api";
import { formatDate, formatTime, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { IconTile } from "@/components/ui/stat-card";
import { DecisionBadge } from "@/components/ui/badge";
import { EmptyState, ErrorState, Skeleton, TableSkeleton } from "@/components/ui/states";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { ServiceTile } from "@/components/data/service-icon";

export default function DashboardPage() {
  const summary = useQuery({
    queryKey: ["summary", "today"],
    queryFn: () => get(() => api.GET("/api/v1/admin/reports/summary")),
    refetchInterval: 30_000,
  });
  const s = summary.data;
  // Bars share one scale per card, so a longer bar always means more scans.
  const busiest = Math.max(1, ...(s?.byService ?? []).map((c) => (c.granted ?? 0) + (c.denied ?? 0)));
  const topReason = Math.max(1, ...(s?.byReason ?? []).map((r) => r.count ?? 0));

  return (
    <>
      <PageHeader
        title="Today"
        description={s ? `${formatDate(s.serverTime)} · campus time (IST) · updated ${formatTime(s.serverTime)}` : "Campus time (IST)"}
        actions={
          <Button variant="secondary" onClick={() => summary.refetch()} aria-busy={summary.isFetching} aria-label="Refresh dashboard">
            <RefreshCw className={cn(summary.isFetching && "animate-spin")} aria-hidden /> Refresh
          </Button>
        }
      />
      {summary.isError ? (
        <Card><ErrorState message={errorMessage(summary.error)} onRetry={() => summary.refetch()} /></Card>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <ScansToday granted={s?.granted ?? 0} denied={s?.denied ?? 0} loading={!s} />
            <Card className="flex flex-col divide-y divide-line overflow-hidden">
              <CountLink href="/students" icon={Users} label="Active students" value={s?.activeStudents} />
              <CountLink href="/staff" icon={UserCog} label="Active staff" value={s?.activeStaff} />
              <CountLink href="/services" icon={CalendarClock} label="Active services" value={s?.activeServices} />
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader title="Scans by service" description="Granted and denied, today" />
              {!s ? <TableSkeleton rows={4} cols={3} /> : !s.byService?.length ? (
                <EmptyState title="No scans yet today" body="Counts appear here as staff scan student codes." />
              ) : (
                <ul className="flex flex-col gap-5 px-5 pb-6 pt-2">
                  {s.byService.map((c) => (
                    <li key={c.id} className="flex items-center gap-4">
                      <ServiceTile name={c.label} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <p className="font-medium text-ink">{c.label}</p>
                          <p className="tabular text-sm text-ink-2">
                            <span className="font-semibold text-ok">{num(c.granted)}</span> granted · <span className="font-semibold text-no">{num(c.denied)}</span> denied
                          </p>
                        </div>
                        <div className="mt-2 flex h-2.5 gap-0.5" aria-hidden>
                          <Segment value={c.granted} max={busiest} className="bg-ok" />
                          <Segment value={c.denied} max={busiest} className="bg-no" />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader title="Why scans were denied" description="Most common first, today" />
              {!s ? <TableSkeleton rows={4} cols={2} /> : !s.byReason?.length ? (
                <EmptyState icon={<CheckCircle2 className="size-5" aria-hidden />} title="No denials today" />
              ) : (
                <ul className="flex flex-col gap-4 px-5 pb-6 pt-2">
                  {[...s.byReason].sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).map((r) => (
                    <li key={r.reasonCode}>
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-ink">{reasonCopy(r.reasonCode).title}</span>
                        <span className="tabular font-semibold text-ink">{num(r.count)}</span>
                      </div>
                      <div className="mt-1.5 flex h-1.5 rounded-full bg-sunken" aria-hidden>
                        <Segment value={r.count} max={topReason} className="bg-no" />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card>
            <CardHeader title="By session" description="Granted and denied scans per session today" />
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
                <THead><tr><TH>Student</TH><TH>Service</TH><TH>Result</TH><TH>Scanned by</TH><TH className="text-right">Time</TH></tr></THead>
                <tbody>
                  {s.recent.map((r) => (
                    <TR key={r.id}>
                      <TD>
                        <div className="flex items-center gap-3">
                          <Avatar name={r.studentId ? r.studentName : undefined} />
                          {r.studentId ? (
                            <div className="min-w-0"><p className="whitespace-nowrap font-medium">{r.studentName}</p><p className="font-mono text-xs text-ink-3">{r.studentId}</p></div>
                          ) : <span className="text-ink-3">Unidentified code</span>}
                        </div>
                      </TD>
                      <TD><p>{r.serviceName}</p>{r.sessionName && <p className="text-xs text-ink-3">{r.sessionName}</p>}</TD>
                      <TD>
                        <DecisionBadge decision={r.decision} />
                        {r.decision !== "GRANTED" && <p className="mt-1 text-xs text-ink-2">{reasonCopy(r.reasonCode).title}</p>}
                      </TD>
                      <TD className="text-ink-2">{r.staffName}</TD>
                      <TD className="tabular whitespace-nowrap text-right text-ink-2">{formatTime(r.scannedAt)}</TD>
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

/** Any non-zero count stays visible, however small its share. */
function Segment({ value = 0, max, className }: { value?: number; max: number; className: string }) {
  if (!value) return null;
  return <div className={cn("min-w-1.5 rounded-full", className)} style={{ width: `${(value / max) * 100}%` }} />;
}

/** Rounded share that never claims 0% or 100% while the other side has scans. */
function share(part: number, total: number) {
  if (!part || part === total) return part ? 100 : 0;
  return Math.min(99, Math.max(1, Math.round((part / total) * 100)));
}

function ScansToday({ granted, denied, loading }: { granted: number; denied: number; loading: boolean }) {
  const total = granted + denied;
  return (
    <section aria-labelledby="scans-today" className="flex flex-col justify-between gap-6 rounded-[var(--radius-card)] bg-primary p-6 text-white shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="scans-today" className="text-sm font-medium tracking-normal text-on-primary-2">Scans today</h2>
          {loading ? <Skeleton className="mt-2 h-14 w-32 bg-white/15" /> : <p className="tabular mt-1 font-display text-[56px] font-bold leading-none">{num(total)}</p>}
        </div>
        {!loading && <p className="text-[15px] text-on-primary-2">{total ? <><span className="tabular font-semibold text-white">{share(granted, total)}%</span> granted</> : "None yet"}</p>}
      </div>
      <div>
        <div className="flex h-3 gap-1 overflow-hidden rounded-full bg-white/10" aria-hidden>
          <Segment value={granted} max={total || 1} className="bg-ok-bright" />
          <Segment value={denied} max={total || 1} className="bg-no-bright" />
        </div>
        <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
          {([["Granted scans", granted, "bg-ok-bright"], ["Denied scans", denied, "bg-no-bright"]] as const).map(([label, value, dot]) => (
            <div key={label}>
              <dt className="flex items-center gap-2 text-sm text-on-primary-2"><span aria-hidden className={cn("size-2 rounded-full", dot)} /><span>{label}</span></dt>
              <dd className="tabular mt-0.5 font-display text-2xl font-bold">{loading ? <Skeleton className="h-8 w-14 bg-white/15" /> : num(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function CountLink({ href, icon, label, value }: { href: string; icon: LucideIcon; label: string; value?: number }) {
  return (
    <Link href={href} className="group flex flex-1 items-center gap-4 px-5 py-4 transition-colors hover:bg-sunken/50 focus-visible:-outline-offset-2">
      <IconTile icon={icon} />
      <span className="flex-1 text-[15px] text-ink-2">{label}</span>
      {value === undefined ? <Skeleton className="h-7 w-12" /> : <span className="tabular font-display text-2xl font-bold text-ink">{num(value)}</span>}
      <ChevronRight aria-hidden className="size-4 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5" />
    </Link>
  );
}
