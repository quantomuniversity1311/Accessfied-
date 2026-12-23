import type { ReactNode } from "react";

export function PageHeader({ title, description, actions, back, media }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: ReactNode; media?: ReactNode }) {
  return (
    <header className="mb-6">
      {back && <div className="mb-3">{back}</div>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          {media}
          <div className="min-w-0">
            <h1 className="text-[28px] font-bold leading-tight text-ink">{title}</h1>
            {description && <p className="mt-1 text-[15px] text-ink-2">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
