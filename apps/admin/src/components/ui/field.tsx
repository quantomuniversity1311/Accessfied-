import { useId, type ReactElement, cloneElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Label + control + hint + error. The error sits next to the field and is announced. */
export function Field({
  label,
  hint,
  error,
  required,
  className,
  controlId,
  children,
}: {
  /** Set when the control is nested inside a wrapper: the label targets this id and the wrapper is left as is. */
  controlId?: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactElement<Record<string, unknown>>;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const control = controlId ? children : cloneElement(children, {
    id: (children.props.id as string | undefined) ?? id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    "aria-required": required || undefined,
  });
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={controlId ?? (children.props.id as string | undefined) ?? id} className="text-sm font-medium text-ink">
        {label}
        {required && <span className="text-ink-3"> (required)</span>}
      </label>
      {control}
      {hint && !error && <p id={hintId} className="text-[13px] text-ink-3">{hint}</p>}
      {error && <p id={errorId} role="alert" className="text-[13px] font-medium text-no">{error}</p>}
    </div>
  );
}
