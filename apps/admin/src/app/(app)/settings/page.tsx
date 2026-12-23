"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Clock, Globe2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError, call, errorMessage } from "@/lib/api";
import { useMe } from "@/lib/session";
import { CAMPUS_TZ, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/states";
import { PasswordChecklist, passwordProblems } from "@/components/password";

export default function SettingsPage() {
  const me = useMe();
  const qc = useQueryClient();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!current) errs.currentPassword = "Enter your current password.";
    const p = passwordProblems(next, me.data?.loginId);
    if (p.length) errs.newPassword = p[0]!;
    if (next !== confirm) errs.confirm = "The passwords don't match.";
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const { data } = await call(() => api.POST("/api/v1/auth/change-password", { body: { currentPassword: current, newPassword: next } }));
      qc.setQueryData(["me"], data.account);
      setCurrent(""); setNext(""); setConfirm("");
      toast.success("Password changed. Other sessions were logged out.");
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Settings" description="Your account security and campus settings." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Change password" description="You stay logged in here; every other session is signed out." />
          <CardBody>
            <form onSubmit={submit} noValidate className="flex max-w-md flex-col gap-4">
              <input type="text" autoComplete="username" value={me.data?.loginId ?? ""} readOnly hidden />
              {formError && <Notice tone="no">{formError}</Notice>}
              <Field label="Current password" error={errors.currentPassword}><Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
              <Field label="New password" error={errors.newPassword}><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
              <PasswordChecklist password={next} confirm={confirm} />
              <Field label="Type it again" error={errors.confirm}><Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
              <div><Button type="submit" loading={busy}>Save password</Button></div>
            </form>
          </CardBody>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Account" />
            <CardBody>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
                <dt className="text-ink-2">Username</dt><dd className="font-mono">{me.data?.loginId}</dd>
                <dt className="text-ink-2">Role</dt><dd className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-ok" aria-hidden /> Administrator</dd>
                <dt className="text-ink-2">Sign-in</dt><dd>Secure cookie session. You&apos;re signed out after 7 days without activity.</dd>
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Campus" description="Fixed for this deployment. Contact the system operator to change them." />
            <CardBody>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
                <dt className="text-ink-2">Institution</dt><dd>Quantum University</dd>
                <dt className="flex items-center gap-1.5 text-ink-2"><Globe2 className="size-4" aria-hidden /> Time zone</dt><dd>{CAMPUS_TZ} (IST, UTC+05:30)</dd>
                <dt className="flex items-center gap-1.5 text-ink-2"><Clock className="size-4" aria-hidden /> Server time</dt><dd className="tabular">{formatDateTime(me.data?.serverTime)}</dd>
              </dl>
              <p className="mt-4 text-[13px] text-ink-3">All schedules, dates and reports use campus time. Scan decisions always use the server clock, never a device clock.</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
