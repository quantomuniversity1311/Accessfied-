"use client";

import { Fragment, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Download, Filter, Lock } from "lucide-react";
import { toast } from "sonner";
import { api, ensureOk, errorMessage, get, qa } from "@/lib/api";
import { addDays, campusDate, formatDateTime, num } from "@/lib/format";
import { downloadResponse } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, Notice, TableSkeleton } from "@/components/ui/states";

const humanize = (action?: string) => (action ?? "").toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export default function AuditPage() {
  const today = campusDate();
  const initial = { from: addDays(today, -29), to: today, actor: "", action: "" };
  const [draft, setDraft] = useState(initial);
  const [filters, setFilters] = useState(initial);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const actions = useQuery({ queryKey: ["audit-actions"], queryFn: () => get(() => api.GET("/api/v1/admin/audit-events/actions")) });
  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));

  const events = useInfiniteQuery({
    queryKey: ["audit", query],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => get(() => api.GET("/api/v1/admin/audit-events", { params: { query: { ...query, cursor: pageParam, limit: 50 } } })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const rows = events.data?.pages.flatMap((p) => p.items ?? []) ?? [];

  const exportCsv = useMutation({
    mutationFn: async () => {
      const res = await ensureOk(await qa.fetch(`/api/v1/admin/audit-events/export?${new URLSearchParams(query as Record<string, string>)}`));
      await downloadResponse(res, "audit.csv");
    },
    onSuccess: () => toast.success("Export downloaded. The export itself is recorded in the audit log."),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <PageHeader
        title="Audit log"
        description="A read-only record of every administrative change. Entries can't be edited or deleted."
        actions={<Button variant="secondary" loading={exportCsv.isPending} onClick={() => exportCsv.mutate()}><Download aria-hidden /> Export CSV</Button>}
      />
      <Card className="mb-6">
        <form
          className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
          aria-label="Audit filters"
          onSubmit={(e) => { e.preventDefault(); setFilters({ ...draft, actor: draft.actor.trim() }); }}
        >
          <Field label="From"><Input type="date" value={draft.from} max={draft.to} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={draft.to} min={draft.from} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></Field>
          <Field label="Administrator"><Input value={draft.actor} onChange={(e) => setDraft({ ...draft, actor: e.target.value })} placeholder="Username" spellCheck={false} /></Field>
          <Field label="Action">
            <Select value={draft.action} onChange={(e) => setDraft({ ...draft, action: e.target.value })}>
              <option value="">All actions</option>
              {(actions.data ?? []).map((a) => <option key={a} value={a}>{humanize(a)}</option>)}
            </Select>
          </Field>
          <div className="flex items-end"><Button type="submit" className="w-full"><Filter aria-hidden /> Apply</Button></div>
        </form>
      </Card>
      <Notice tone="info"><span className="flex items-center gap-2"><Lock className="size-4" aria-hidden /> Passwords, QR codes and tokens are never written to the audit log.</span></Notice>
      <Card className="mt-4">
        {events.isError ? <ErrorState message={errorMessage(events.error)} onRetry={() => events.refetch()} /> :
          events.isLoading ? <TableSkeleton rows={8} cols={4} /> :
          rows.length === 0 ? <EmptyState title="No audit events match" /> : (
            <>
              <Table caption="Audit events">
                <THead><tr><TH className="w-10"><span className="sr-only">Details</span></TH><TH>When</TH><TH>Administrator</TH><TH>Action</TH><TH>Record</TH></tr></THead>
                <tbody>
                  {rows.map((r) => {
                    const expanded = open.has(r.id!);
                    return (
                      <Fragment key={r.id}>
                        <TR>
                          <TD>
                            <button
                              className="grid size-8 cursor-pointer place-items-center rounded-md hover:bg-sunken"
                              aria-expanded={expanded}
                              aria-controls={`audit-${r.id}`}
                              aria-label={expanded ? "Hide details" : "Show details"}
                              onClick={() => { const n = new Set(open); if (expanded) n.delete(r.id!); else n.add(r.id!); setOpen(n); }}
                            >
                              {expanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                            </button>
                          </TD>
                          <TD className="tabular whitespace-nowrap text-ink-2">{formatDateTime(r.at)}</TD>
                          <TD className="font-mono text-[13.5px]">{r.actorLoginId ?? "system"}</TD>
                          <TD><Badge tone="info">{humanize(r.action)}</Badge></TD>
                          <TD className="text-ink-2">{humanize(r.entityType)}</TD>
                        </TR>
                        {expanded && (
                          <tr id={`audit-${r.id}`} className="border-b border-line bg-sunken/40">
                            <td colSpan={5} className="px-4 py-3">
                              <dl className="mb-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs text-ink-2">
                                <dt>Record ID</dt><dd className="font-mono">{r.entityId ?? "—"}</dd>
                                <dt>Correlation ID</dt><dd className="font-mono">{r.correlationId ?? "—"}</dd>
                              </dl>
                              <pre className="max-h-72 overflow-auto rounded-md border border-line bg-surface p-3 font-mono text-xs leading-relaxed">{pretty(r.safeDiff)}</pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </Table>
              <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-ink-2">
                <span aria-live="polite">Showing {num(rows.length)} events</span>
                {events.hasNextPage && <Button variant="secondary" size="sm" loading={events.isFetchingNextPage} onClick={() => events.fetchNextPage()}>Load more</Button>}
              </div>
            </>
          )}
      </Card>
    </>
  );
}

function pretty(json?: string) {
  if (!json) return "No details";
  try { return JSON.stringify(JSON.parse(json), null, 2); } catch { return json; }
}
