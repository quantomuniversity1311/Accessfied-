"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CalendarCheck2, Eye, Plus, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { RevisionView } from "@quantum-access/api-client";
import { api, ApiError, call, errorMessage, get } from "@/lib/api";
import { addDays, campusDate, formatDate, formatDay, formatTime, MODE_LABEL, WEEKDAYS, WEEKDAYS_SHORT, wallTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { EmptyState, ErrorState, Notice, Skeleton, TableSkeleton } from "@/components/ui/states";
import { ConfirmDialog } from "@/components/ui/confirm";
import { WeekTimeline } from "@/components/data/week-timeline";
import { draftFromRevision, newKey, rulesFromDraft, validateDraft, type Draft, type Mode } from "@/components/data/schedule-model";

const MODES: { mode: Mode; title: string; body: string }[] = [
  { mode: "SESSION", title: "Per session", body: "A set number of scans in each session, e.g. one meal per sitting." },
  { mode: "DAILY", title: "Per day", body: "One allowance for the whole day, shared across sessions." },
  { mode: "UNLIMITED", title: "Unlimited", body: "Any number of scans while a session is open. Every scan is recorded." },
];

export default function SchedulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const service = useQuery({ queryKey: ["service", id], queryFn: () => get(() => api.GET("/api/v1/admin/services/{id}", { params: { path: { id } } })) });
  const revisions = useQuery({ queryKey: ["policies", id], queryFn: () => get(() => api.GET("/api/v1/admin/services/{id}/policies", { params: { path: { id } } })) });
  const today = campusDate();

  const list = (revisions.data ?? []) as RevisionView[];
  const draft = list.find((r) => r.status === "DRAFT");
  const published = list.filter((r) => r.status === "PUBLISHED").sort((a, b) => (b.effectiveDate ?? "").localeCompare(a.effectiveDate ?? ""));
  const current = published.find((r) => (r.effectiveDate ?? "") <= today);
  const upcoming = published.filter((r) => (r.effectiveDate ?? "") > today).reverse();

  const s = service.data;
  return (
    <>
      <PageHeader
        back={<Link href="/services" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Services</Link>}
        title={s ? `${s.name} schedule` : <Skeleton className="h-8 w-56" />}
        description="Weekly sessions in campus time (IST). Changes take effect from a future date; today's schedule never changes."
        actions={s && (s.archivedAt ? <Badge>Archived</Badge> : s.active ? <Badge tone="ok" dot>Active</Badge> : <Badge tone="warn" dot>Paused</Badge>)}
      />
      {revisions.isError ? <Card><ErrorState message={errorMessage(revisions.error)} onRetry={() => revisions.refetch()} /></Card> :
        revisions.isLoading ? <Card><TableSkeleton rows={6} cols={4} /></Card> : (
          <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Editor serviceId={id} draft={draft} base={current ?? upcoming[0]} today={today} />
            <div className="flex flex-col gap-6">
              <Card>
                <CardHeader title="In effect now" description={current ? `Since ${formatDate(`${current.effectiveDate}T12:00:00+05:30`)} · revision ${current.revisionNo}` : undefined} />
                {current ? <RevisionSummary r={current} /> : (
                  <EmptyState icon={<AlertTriangle className="size-5" aria-hidden />} title="No schedule in effect" body="Scans for this service are denied with “Schedule not configured” until a schedule takes effect." />
                )}
              </Card>
              {upcoming.map((r) => (
                <Card key={r.id}>
                  <CardHeader title={<span className="flex items-center gap-2">Scheduled <Badge tone="info">from {formatDate(`${r.effectiveDate}T12:00:00+05:30`)}</Badge></span>} description={`Revision ${r.revisionNo}`} />
                  <RevisionSummary r={r} />
                </Card>
              ))}
            </div>
          </div>
        )}
    </>
  );
}

function RevisionSummary({ r }: { r: RevisionView }) {
  const d = draftFromRevision(r, "");
  return (
    <CardBody className="flex flex-col gap-4">
      <p className="text-sm text-ink-2">
        <span className="font-medium text-ink">{MODE_LABEL[r.mode ?? ""]}</span>
        {r.mode === "DAILY" && ` · ${r.dailyLimit} scans a day`}
      </p>
      <WeekTimeline templates={d.templates} />
      <ul className="divide-y divide-line text-sm">
        {d.templates.map((t) => (
          <li key={t.key} className="flex flex-wrap justify-between gap-2 py-2">
            <span className="font-medium">{t.name}</span>
            <span className="tabular text-ink-2">
              {wallTime(t.start)}–{wallTime(t.end)}
              {r.mode === "SESSION" && ` · ${t.limit} per session`} · {dayLabel(t.days)}
            </span>
          </li>
        ))}
      </ul>
    </CardBody>
  );
}

function dayLabel(days: number[]) {
  if (days.length === 7) return "Every day";
  if (days.join() === "1,2,3,4,5") return "Weekdays";
  if (days.join() === "6,7") return "Weekends";
  return days.map((d) => WEEKDAYS_SHORT[d - 1]).join(", ");
}

function Editor({ serviceId, draft, base, today }: { serviceId: string; draft?: RevisionView; base?: RevisionView; today: string }) {
  const qc = useQueryClient();
  const tomorrow = addDays(today, 1);
  const [form, setForm] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "publish" | "delete">(null);
  const [showPreview, setShowPreview] = useState(false);

  // (Re)load the form whenever the stored draft changes.
  const draftKey = `${draft?.id}:${draft?.version}`;
  useEffect(() => {
    setForm(draft ? draftFromRevision(draft, tomorrow) : null);
    setErrors({});
    setServerError(null);
  }, [draftKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const saved = useMemo(() => (draft ? JSON.stringify(rulesFromDraft(draftFromRevision(draft, tomorrow))) + draft.effectiveDate + draft.mode + (draft.dailyLimit ?? "") : ""), [draft, tomorrow]);
  const dirty = !!form && (!draft || JSON.stringify(rulesFromDraft(form)) + form.effectiveDate + form.mode + (form.mode === "DAILY" ? form.dailyLimit : "") !== saved);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["policies", serviceId] });
    qc.invalidateQueries({ queryKey: ["services"] });
    qc.invalidateQueries({ queryKey: ["preview", serviceId] });
  };

  const save = useMutation({
    mutationFn: async (f: Draft) => {
      const body = { effectiveDate: f.effectiveDate, mode: f.mode, dailyLimit: f.mode === "DAILY" ? Number(f.dailyLimit) : undefined, rules: rulesFromDraft(f) };
      return draft
        ? call(() => api.PATCH("/api/v1/admin/policies/{id}", { params: { path: { id: draft.id! }, header: { "If-Match": String(draft.version) } }, body }))
        : call(() => api.POST("/api/v1/admin/services/{id}/policies", { params: { path: { id: serviceId } }, body }));
    },
    onSuccess: () => { invalidate(); setServerError(null); toast.success("Draft saved"); },
    onError: (e) => {
      setServerError(errorMessage(e));
      if (e instanceof ApiError && e.fields) setErrors((x) => ({ ...x, ...e.fields }));
    },
  });

  const publish = useMutation({
    mutationFn: () => call(() => api.POST("/api/v1/admin/policies/{id}/publish", { params: { path: { id: draft!.id! }, header: { "If-Match": String(draft!.version) } } })),
    onSuccess: () => { invalidate(); toast.success("Schedule published"); setShowPreview(false); },
    onError: (e) => { setServerError(errorMessage(e)); toast.error(errorMessage(e)); },
  });

  const remove = useMutation({
    mutationFn: () => call(() => api.DELETE("/api/v1/admin/policies/{id}", { params: { path: { id: draft!.id! } } })),
    onSuccess: () => { invalidate(); toast.success("Draft deleted"); setShowPreview(false); },
  });

  function submit() {
    if (!form) return;
    const errs = validateDraft(form, today);
    setErrors(errs);
    setServerError(null);
    if (!Object.keys(errs).length) save.mutate(form);
  }

  if (!form) {
    return (
      <Card>
        <CardHeader title="Draft" />
        <EmptyState
          icon={<CalendarCheck2 className="size-5" aria-hidden />}
          title="No draft"
          body={base ? "Start from the current schedule and change what you need." : "Set up the weekly sessions for this service."}
          action={
            <Button onClick={() => setForm({ ...draftFromRevision(base, tomorrow), effectiveDate: tomorrow, ...(base ? {} : { templates: [{ key: newKey(), name: "", start: "", end: "", limit: "1", days: [1, 2, 3, 4, 5, 6, 7] }] }) })}>
              <Plus aria-hidden /> {base ? "Start a draft from current schedule" : "Create schedule"}
            </Button>
          }
        />
      </Card>
    );
  }

  const set = (patch: Partial<Draft>) => setForm({ ...form, ...patch });
  const setT = (key: string, patch: Partial<Draft["templates"][number]>) =>
    set({ templates: form.templates.map((t) => (t.key === key ? { ...t, ...patch } : t)) });

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader
          title={<span className="flex items-center gap-2">Draft {draft ? <Badge tone="info">Saved</Badge> : <Badge tone="warn">Not saved</Badge>} {dirty && draft && <Badge tone="warn">Unsaved changes</Badge>}</span>}
          description="Drafts don't affect scanning until published."
          actions={draft && <Button variant="ghost" size="sm" onClick={() => setConfirm("delete")}><Trash2 aria-hidden /> Delete draft</Button>}
        />
        <CardBody className="flex flex-col gap-6">
          {serverError && <Notice tone="no">{serverError}</Notice>}
          {errors.templates && <Notice tone="no">{errors.templates}</Notice>}
          {errors.rules && <Notice tone="no">{errors.rules}</Notice>}

          <div className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_1fr]">
            <Field label="Takes effect on" required error={errors.effectiveDate} hint="Campus date. The earliest is tomorrow.">
              <Input type="date" min={tomorrow} value={form.effectiveDate} onChange={(e) => set({ effectiveDate: e.target.value })} />
            </Field>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">How many scans are allowed</legend>
            <div className="grid gap-2 md:grid-cols-3">
              {MODES.map((m) => (
                <label key={m.mode} className="flex cursor-pointer flex-col gap-1 rounded-[var(--radius-control)] border border-line p-3 transition-colors hover:border-line-strong has-[:checked]:border-primary has-[:checked]:bg-tint has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-live">
                  <span className="flex items-center gap-2 font-medium">
                    <input type="radio" name="mode" className="accent-primary" checked={form.mode === m.mode} onChange={() => set({ mode: m.mode, templates: form.templates.map((t) => ({ ...t, limit: t.limit || "1" })) })} />
                    {m.title}
                  </span>
                  <span className="text-[13px] text-ink-2">{m.body}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {form.mode === "DAILY" && (
            <Field label="Scans per day" required error={errors.dailyLimit} className="max-w-48">
              <Input type="number" min={1} max={1000} inputMode="numeric" value={form.dailyLimit} onChange={(e) => set({ dailyLimit: e.target.value })} />
            </Field>
          )}

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Sessions</h3>
              <Button variant="secondary" size="sm" onClick={() => set({ templates: [...form.templates, { key: newKey(), name: "", start: "", end: "", limit: "1", days: [1, 2, 3, 4, 5, 6, 7] }] })}>
                <Plus aria-hidden /> Add session
              </Button>
            </div>
            {form.templates.map((t, i) => {
              const p = `t.${t.key}`;
              const overnight = t.start && t.end && t.end <= t.start;
              return (
                <fieldset key={t.key} className="rounded-[var(--radius-control)] border border-line p-4">
                  <legend className="sr-only">Session {i + 1}</legend>
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_8rem_auto] md:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem_7rem_auto]">
                    <Field label="Name" error={errors[`${p}.name`]}><Input value={t.name} maxLength={80} onChange={(e) => setT(t.key, { name: e.target.value })} placeholder="Breakfast" /></Field>
                    <Field label="Opens" error={errors[`${p}.start`]}><Input type="time" value={t.start} onChange={(e) => setT(t.key, { start: e.target.value })} /></Field>
                    <Field label="Closes" error={errors[`${p}.end`]} hint={overnight ? (t.end === t.start ? "Full 24 hours" : "Next day") : undefined}>
                      <Input type="time" value={t.end} onChange={(e) => setT(t.key, { end: e.target.value })} />
                    </Field>
                    {form.mode === "SESSION" && (
                      <Field label="Max scans" error={errors[`${p}.limit`]}><Input type="number" min={1} max={1000} inputMode="numeric" value={t.limit} onChange={(e) => setT(t.key, { limit: e.target.value })} /></Field>
                    )}
                    <div className="flex items-end justify-end">
                      <Button variant="ghost" size="icon" aria-label={`Remove ${t.name || `session ${i + 1}`}`} onClick={() => set({ templates: form.templates.filter((x) => x.key !== t.key) })}>
                        <X aria-hidden />
                      </Button>
                    </div>
                  </div>
                  <div className="mt-3" role="group" aria-label={`Days for ${t.name || `session ${i + 1}`}`}>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAYS_SHORT.map((d, di) => {
                        const on = t.days.includes(di + 1);
                        return (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={on}
                            aria-label={WEEKDAYS[di]}
                            onClick={() => setT(t.key, { days: on ? t.days.filter((x) => x !== di + 1) : [...t.days, di + 1].sort() })}
                            className={cn("h-8 min-w-11 cursor-pointer rounded-full border px-3 text-[13px] font-semibold transition-colors", on ? "border-primary bg-primary text-on-primary" : "border-line-strong bg-surface text-ink-2 hover:bg-sunken")}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>
                    {errors[`${p}.days`] && <p role="alert" className="mt-1.5 text-[13px] font-medium text-no">{errors[`${p}.days`]}</p>}
                  </div>
                </fieldset>
              );
            })}
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold">Week at a glance</h3>
            <WeekTimeline templates={form.templates} />
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
            {!draft && <Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button>}
            {draft && dirty && <Button variant="secondary" onClick={() => setForm(draftFromRevision(draft, tomorrow))}>Discard changes</Button>}
            <Button variant={draft && !dirty ? "secondary" : "primary"} disabled={!!draft && !dirty} loading={save.isPending} onClick={submit}>Save draft</Button>
            <Button variant="secondary" disabled={!draft || dirty} onClick={() => setShowPreview(true)} title={dirty ? "Save the draft first" : undefined}>
              <Eye aria-hidden /> Preview dates
            </Button>
          </div>
        </CardBody>
      </Card>

      {draft && !dirty && showPreview && (
        <PreviewCard
          serviceId={serviceId}
          draft={draft}
          publishing={publish.isPending}
          onPublish={() => setConfirm("publish")}
        />
      )}

      <ConfirmDialog
        open={confirm === "publish"}
        onOpenChange={(o) => !o && setConfirm(null)}
        tone="primary"
        title="Publish this schedule?"
        description={`It takes effect on ${formatDay(`${draft?.effectiveDate}T12:00:00+05:30`)} and can't be edited after publishing. To change it later, publish another schedule for a later date.`}
        confirmLabel="Publish"
        onConfirm={() => publish.mutateAsync()}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Delete this draft?"
        description="The published schedule isn't affected."
        confirmLabel="Delete draft"
        onConfirm={() => remove.mutateAsync()}
      />
    </div>
  );
}

function PreviewCard({ serviceId, draft, onPublish, publishing }: { serviceId: string; draft: RevisionView; onPublish: () => void; publishing: boolean }) {
  const from = draft.effectiveDate!;
  const to = addDays(from, 13);
  const preview = useQuery({
    queryKey: ["preview", serviceId, draft.id, draft.version],
    queryFn: () => get(() => api.GET("/api/v1/admin/services/{id}/sessions", { params: { path: { id: serviceId }, query: { from, to, draftId: draft.id } } })),
  });
  const byDate = new Map<string, NonNullable<typeof preview.data>["sessions"]>();
  for (const s of preview.data?.sessions ?? []) {
    const list = byDate.get(s.date!) ?? [];
    list!.push(s);
    byDate.set(s.date!, list);
  }
  const conflicts = preview.data?.conflicts ?? [];
  return (
    <Card>
      <CardHeader
        title="Dated preview"
        description={`The first two weeks from ${formatDate(`${from}T12:00:00+05:30`)}, exactly as scans will see them.`}
        actions={<Button onClick={onPublish} loading={publishing} disabled={!preview.data || conflicts.length > 0}><Send aria-hidden /> Publish</Button>}
      />
      {preview.isError ? <ErrorState message={errorMessage(preview.error)} onRetry={() => preview.refetch()} /> :
        !preview.data ? <TableSkeleton rows={5} cols={3} /> : (
          <CardBody className="flex flex-col gap-4">
            {conflicts.length > 0 ? (
              <Notice tone="no" title="Fix these before publishing">
                <ul className="list-disc pl-5">{conflicts.map((c) => <li key={c}>{c}</li>)}</ul>
              </Notice>
            ) : (
              <Notice tone="ok">No conflicts. Ready to publish.</Notice>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {[...byDate.entries()].map(([date, sessions]) => (
                <div key={date} className="rounded-[var(--radius-control)] border border-line p-3">
                  <p className="mb-1.5 text-sm font-semibold">{formatDay(`${date}T12:00:00+05:30`)}</p>
                  <ul className="flex flex-col gap-1 text-[13px]">
                    {sessions!.map((s) => (
                      <li key={`${s.name}${s.startsAt}`} className="flex justify-between gap-2">
                        <span>{s.name}{s.revisionNo !== draft.revisionNo && <span className="text-ink-3"> (current)</span>}</span>
                        <span className="tabular text-ink-2">{formatTime(s.startsAt)}–{formatTime(s.endsAt)}{s.maxScans ? ` · ${s.maxScans}` : ""}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {byDate.size === 0 && <p className="text-sm text-ink-2">No sessions in this period.</p>}
            </div>
          </CardBody>
        )}
    </Card>
  );
}
