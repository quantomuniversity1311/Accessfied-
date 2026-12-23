"use client";

import { useRouter, usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useMe } from "@/lib/session";
import { AppShell } from "@/components/shell/app-shell";
import { ErrorState } from "@/components/ui/states";
import { errorMessage } from "@/lib/api";

/**
 * Every admin route requires an authenticated ADMIN with no pending password change. The server
 * enforces this on every API call; this guard only decides what to render.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const ok = me.data && me.data.role === "ADMIN" && !me.data.mustChangePassword;

  useEffect(() => {
    if (me.isSuccess && !ok) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [me.isSuccess, ok, router, pathname]);

  if (me.isError) {
    return <div className="grid min-h-dvh place-items-center"><ErrorState message={errorMessage(me.error)} onRetry={() => me.refetch()} /></div>;
  }
  if (!ok) {
    return (
      <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading">
        <Loader2 className="size-6 animate-spin text-ink-3" aria-hidden />
      </div>
    );
  }
  return <AppShell me={me.data!}>{children}</AppShell>;
}
