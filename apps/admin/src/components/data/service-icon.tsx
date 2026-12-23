import { BedDouble, Bus, CalendarClock, SquareParking, Utensils, type LucideIcon } from "lucide-react";
import { IconTile } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";

/** A picture for well-known services. Services are data, so anything else gets the generic icon. */
export function serviceIcon(name?: string): LucideIcon {
  const n = (name ?? "").toLowerCase();
  if (/\b(mess|dining|canteen)\b/.test(n)) return Utensils;
  if (/\b(transport|bus|shuttle)\b/.test(n)) return Bus;
  if (/\bparking\b/.test(n)) return SquareParking;
  if (/\bhostel\b/.test(n)) return BedDouble;
  return CalendarClock;
}

export function ServiceTile({ name }: { name?: string }) {
  return <IconTile icon={serviceIcon(name)} />;
}

export function ServiceTags({ names }: { names?: string[] }) {
  if (!names?.length) return <span className="text-sm text-ink-3">None</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {names.map((n) => {
        const Icon = serviceIcon(n);
        return <Badge key={n} tone="info"><Icon className="size-3.5" aria-hidden />{n}</Badge>;
      })}
    </div>
  );
}
