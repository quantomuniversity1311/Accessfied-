import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Table({ className, caption, ...props }: ComponentProps<"table"> & { caption?: string }) {
  return (
    <div className="relative w-full overflow-x-auto first:rounded-t-[var(--radius-card)]">
      <table className={cn("w-full border-collapse text-left text-sm", className)} {...props}>
        {caption && <caption className="sr-only">{caption}</caption>}
        {props.children}
      </table>
    </div>
  );
}

export function THead({ className, ...props }: ComponentProps<"thead">) {
  return <thead className={cn("border-b border-line bg-bg", className)} {...props} />;
}

export function TH({ className, ...props }: ComponentProps<"th">) {
  return <th scope="col" className={cn("h-10 whitespace-nowrap px-5 text-[13px] font-medium text-ink-2", className)} {...props} />;
}

export function TR({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("border-b border-line transition-colors last:border-b-0 hover:bg-bg", className)} {...props} />;
}

export function TD({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("h-15 px-5 py-2 align-middle text-ink", className)} {...props} />;
}
