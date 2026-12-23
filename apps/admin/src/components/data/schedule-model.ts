import type { RevisionView, RuleInput } from "@quantum-access/api-client";

export type Mode = "SESSION" | "DAILY" | "UNLIMITED";

/** A session shown once in the editor and applied to several weekdays (1 = Monday … 7 = Sunday). */
export interface Template {
  key: string;
  name: string;
  start: string;
  end: string;
  limit: string;
  days: number[];
}

export interface Draft {
  effectiveDate: string;
  mode: Mode;
  dailyLimit: string;
  templates: Template[];
}

let seq = 0;
export const newKey = () => `t${++seq}`;

export function templatesFromRules(rules: RevisionView["rules"] = []): Template[] {
  const map = new Map<string, Template>();
  for (const r of rules) {
    const k = `${r.name}|${r.start}|${r.end}|${r.sessionLimit ?? ""}`;
    const t = map.get(k) ?? { key: newKey(), name: r.name ?? "", start: r.start ?? "", end: r.end ?? "", limit: r.sessionLimit ? String(r.sessionLimit) : "", days: [] };
    t.days.push(r.weekday!);
    map.set(k, t);
  }
  return [...map.values()]
    .map((t) => ({ ...t, days: [...t.days].sort() }))
    .sort((a, b) => a.start.localeCompare(b.start));
}

export function rulesFromDraft(d: Draft): RuleInput[] {
  return d.templates.flatMap((t) =>
    t.days.map((weekday) => ({
      name: t.name.trim(),
      weekday,
      start: t.start,
      end: t.end,
      sessionLimit: d.mode === "SESSION" ? Number(t.limit) : undefined,
    })),
  );
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
};

/** Minutes after the start of its weekday; overnight sessions extend past 1440. */
export function span(t: { start: string; end: string }) {
  const s = minutes(t.start);
  let e = minutes(t.end);
  if (e <= s) e += 1440;
  return { s, e };
}

/** Client-side checks for fast feedback. The server repeats every check and is authoritative. */
export function validateDraft(d: Draft, today: string): Record<string, string> {
  const errs: Record<string, string> = {};
  if (!d.effectiveDate) errs.effectiveDate = "Choose the first day this schedule applies.";
  else if (d.effectiveDate <= today) errs.effectiveDate = "Choose a future date. Today's schedule can't be changed; pause the service instead.";
  if (d.mode === "DAILY" && !(Number(d.dailyLimit) >= 1)) errs.dailyLimit = "Enter how many scans a student gets per day (1 or more).";
  if (!d.templates.length) errs.templates = "Add at least one session.";
  const names = new Set<string>();
  d.templates.forEach((t) => {
    const p = `t.${t.key}`;
    if (!t.name.trim()) errs[`${p}.name`] = "Enter a name.";
    else if (names.has(t.name.trim().toLowerCase())) errs[`${p}.name`] = "Use a different name for each session.";
    names.add(t.name.trim().toLowerCase());
    if (!t.start) errs[`${p}.start`] = "Enter a start time.";
    if (!t.end) errs[`${p}.end`] = "Enter an end time.";
    if (d.mode === "SESSION" && !(Number(t.limit) >= 1)) errs[`${p}.limit`] = "1 or more.";
    if (!t.days.length) errs[`${p}.days`] = "Pick at least one day.";
  });
  // Overlaps on the weekly cycle, including overnight carry-over into the next day.
  const blocks: { name: string; day: number; s: number; e: number }[] = [];
  for (const t of d.templates) {
    if (!t.start || !t.end) continue;
    const { s, e } = span(t);
    for (const day of t.days) blocks.push({ name: t.name || "Untitled", day, s: (day - 1) * 1440 + s, e: (day - 1) * 1440 + e });
  }
  const week = 7 * 1440;
  outer: for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i]!, b = blocks[j]!;
      for (const shift of [0, week, -week]) {
        if (a.s < b.e + shift && b.s + shift < a.e) {
          errs.templates = `"${a.name}" and "${b.name}" overlap. Sessions can't overlap on the same day, including overnight sessions.`;
          break outer;
        }
      }
    }
  }
  return errs;
}

export function draftFromRevision(r: RevisionView | undefined, fallbackDate: string): Draft {
  return {
    effectiveDate: r?.effectiveDate ?? fallbackDate,
    mode: (r?.mode as Mode) ?? "SESSION",
    dailyLimit: r?.dailyLimit ? String(r.dailyLimit) : "",
    templates: templatesFromRules(r?.rules),
  };
}
