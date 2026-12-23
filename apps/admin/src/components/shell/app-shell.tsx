"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  BarChart3, CalendarClock, ClipboardList, LayoutDashboard, LogOut, Menu, Settings, ShieldCheck, Users, UserCog, X,
} from "lucide-react";
import { Dialog as Drawer } from "radix-ui";
import { cn } from "@/lib/utils";
import { useLogout } from "@/lib/session";
import type { MeView } from "@quantum-access/api-client";
import { Brand } from "./brand";

const NAV = [
  { group: null, items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  {
    group: "Manage",
    items: [
      { href: "/students", label: "Students", icon: Users },
      { href: "/staff", label: "Staff", icon: UserCog },
      { href: "/services", label: "Services", icon: CalendarClock },
    ],
  },
  {
    group: "Records",
    items: [
      { href: "/reports", label: "Reports", icon: BarChart3 },
      { href: "/audit", label: "Audit log", icon: ClipboardList },
    ],
  },
  { group: "System", items: [{ href: "/settings", label: "Settings", icon: Settings }] },
] as const;

export function AppShell({ me, children }: { me: MeView; children: ReactNode }) {
  const pathname = usePathname();
  const logout = useLogout();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-1">
      {NAV.map(({ group, items }) => (
        <div key={group ?? "home"} className="flex flex-col gap-0.5">
          {group && <p className="px-3 pb-1.5 text-xs font-medium text-on-primary-2">{group}</p>}
          {items.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex h-11 items-center gap-3 rounded-lg px-3 lg:h-10 text-[14.5px] font-medium transition-colors duration-150",
                  active ? "bg-white/10 text-white" : "text-on-primary-2 hover:bg-white/5 hover:text-white",
                )}
              >
                {active && <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-r bg-live" />}
                <Icon className="size-[18px]" aria-hidden />
                {label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const account = (
    <div className="border-t border-white/10 p-3">
      <div className="flex items-center gap-3 rounded-lg px-3 py-2">
        <div className="grid size-8 place-items-center rounded-full bg-[#2C4470] text-white">
          <ShieldCheck className="size-4" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{me.profile?.fullName ?? me.loginId}</p>
          <p className="truncate text-xs text-on-primary-2">Administrator</p>
        </div>
        <button
          onClick={logout}
          className="grid size-9 cursor-pointer place-items-center rounded-lg text-on-primary-2 hover:bg-white/10 hover:text-white"
          aria-label="Log out"
          title="Log out"
        >
          <LogOut className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      <a href="#main" className="sr-only z-50 rounded bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-primary lg:flex">
        <div className="px-6 py-6"><Brand inverse /></div>
        {nav}
        {account}
      </aside>
      {/* Mobile top bar + drawer */}
      <Drawer.Root open={open} onOpenChange={setOpen}>
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden">
          <Brand />
          <Drawer.Trigger className="grid size-10 cursor-pointer place-items-center rounded-lg hover:bg-sunken" aria-label="Open menu">
            <Menu className="size-5" aria-hidden />
          </Drawer.Trigger>
        </div>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-ink/40 data-[state=open]:animate-[fade-in_150ms_ease-out] lg:hidden" />
          <Drawer.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-primary data-[state=open]:animate-[drawer-in_220ms_cubic-bezier(0.2,0.8,0.2,1)] lg:hidden">
            <Drawer.Title className="sr-only">Menu</Drawer.Title>
            <div className="flex items-center justify-between px-6 py-5">
              <Brand inverse />
              <Drawer.Close className="grid size-10 cursor-pointer place-items-center rounded-lg text-white hover:bg-white/10" aria-label="Close menu">
                <X className="size-5" aria-hidden />
              </Drawer.Close>
            </div>
            {nav}
            {account}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
      <main id="main" className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">{children}</main>
    </div>
  );
}
