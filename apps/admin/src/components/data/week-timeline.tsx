import { WEEKDAYS_SHORT, wallTime } from "@/lib/format";
import { span } from "./schedule-model";

/** Week at a glance: each weekday is a 24-hour track; overnight sessions continue on the next day. */
export function WeekTimeline({ templates }: { templates: { name: string; start: string; end: string; days: number[] }[] }) {
  const blocks: { day: number; from: number; to: number; label: string; carried: boolean }[] = [];
  for (const t of templates) {
    if (!t.start || !t.end) continue;
    const { s, e } = span(t);
    for (const day of t.days) {
      blocks.push({ day, from: s, to: Math.min(e, 1440), label: t.name, carried: false });
      if (e > 1440) blocks.push({ day: (day % 7) + 1, from: 0, to: e - 1440, label: t.name, carried: true });
    }
  }
  const hours = [0, 6, 12, 18, 24];
  return (
    <figure aria-label="Week at a glance">
      <div className="grid grid-cols-[3rem_1fr] gap-y-1.5 text-xs">
        <div />
        <div className="relative h-4 text-ink-3">
          {hours.map((h) => (
            <span key={h} className={`absolute tabular ${h === 0 ? "" : "-translate-x-1/2"}`} style={{ left: `${(h / 24) * 100}%` }}>
              {h === 24 ? "" : wallTime(`${String(h).padStart(2, "0")}:00`).replace(":00", "")}
            </span>
          ))}
        </div>
        {WEEKDAYS_SHORT.map((d, i) => (
          <div key={d} className="contents">
            <div className="self-center font-medium text-ink-2">{d}</div>
            <div className="relative h-7 rounded-md bg-sunken">
              {hours.slice(1, -1).map((h) => <span key={h} aria-hidden className="absolute inset-y-0 w-px bg-line-strong/60" style={{ left: `${(h / 24) * 100}%` }} />)}
              {blocks.filter((b) => b.day === i + 1).map((b, k) => (
                <div
                  key={k}
                  title={`${b.label}${b.carried ? " (continued)" : ""}`}
                  className={`absolute inset-y-1 overflow-hidden text-ellipsis rounded px-1 text-[11px] font-semibold leading-5 whitespace-nowrap text-white ${b.carried ? "bg-[#2C4470]" : "bg-primary"}`}
                  style={{ left: `${(b.from / 1440) * 100}%`, width: `${Math.max(((b.to - b.from) / 1440) * 100, 0.8)}%` }}
                >
                  {b.label}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">
        {templates.map((t) => `${t.name}: ${wallTime(t.start)} to ${wallTime(t.end)}`).join("; ")}
      </figcaption>
    </figure>
  );
}
