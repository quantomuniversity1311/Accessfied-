import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="relative hidden overflow-hidden bg-primary lg:block">
        <div aria-hidden className="absolute -left-24 -top-24 size-[420px] rounded-full border-[56px] border-[#183262]" />
        <div aria-hidden className="absolute -bottom-40 right-[-80px] size-[520px] rounded-full border-[64px] border-[#183262]" />
        <div aria-hidden className="absolute bottom-24 left-16 size-4 rounded-[4px] bg-live" />
        <div className="relative flex h-full flex-col justify-between p-14">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={44} height={44} className="rounded-xl" />
            <p className="font-display text-lg font-bold text-white">Quantum University</p>
          </div>
          <div className="max-w-md">
            <h1 className="font-display text-[40px] font-bold leading-[1.1] text-white">One QR code for every campus service.</h1>
            <p className="mt-4 text-[17px] text-[#B9C6DE]">
              Manage students, staff, services and schedules. Every scan is decided by the server and recorded.
            </p>
          </div>
          <p className="text-sm text-[#B9C6DE]">Service access administration</p>
        </div>
      </div>
      <div className="flex items-center justify-center px-5 py-12">
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
