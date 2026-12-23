"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import { api, ApiError, call, qa } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/states";
import { useMe } from "@/lib/session";
import { PasswordChecklist, passwordProblems } from "@/components/password";

type Stage = "login" | "change";

function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : "/dashboard";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const me = useMe();
  const [stage, setStage] = useState<Stage>("login");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(params.get("expired") ? "Your session ended. Log in again." : null);
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const errorRef = useRef<HTMLDivElement>(null);

  // Already signed in (e.g. reopened tab): continue, or finish a pending password change.
  useEffect(() => {
    if (me.data?.role === "ADMIN") {
      if (me.data.mustChangePassword) setStage("change");
      else router.replace(safeNext(params.get("next")));
    }
  }, [me.data, router, params]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  async function onLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!loginId.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session = await qa.login(loginId.trim(), password);
      if (session.account?.role !== "ADMIN") {
        await qa.logout();
        setError("This dashboard is for administrators. Students and staff use the Quantum Access app.");
        return;
      }
      qc.setQueryData(["me"], session.account);
      if (session.account.mustChangePassword) {
        setCurrent(password);
        setStage("change");
      } else {
        router.replace(safeNext(params.get("next")));
      }
    } catch (err) {
      setError(err instanceof ApiError && err.status !== 0 ? err.message : "Can't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
      setPassword("");
    }
  }

  async function onChange(e: React.FormEvent) {
    e.preventDefault();
    const problems = passwordProblems(next, me.data?.loginId ?? loginId);
    const errs: Record<string, string> = {};
    if (problems.length) errs.newPassword = problems[0]!;
    if (next !== confirm) errs.confirm = "The passwords don't match.";
    if (!current) errs.currentPassword = "Enter your current password.";
    setFieldErr(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError(null);
    try {
      const { data } = await call(() => api.POST("/api/v1/auth/change-password", { body: { currentPassword: current, newPassword: next } }));
      qc.setQueryData(["me"], data.account);
      router.replace(safeNext(params.get("next")));
    } catch (err) {
      if (err instanceof ApiError && err.fields) setFieldErr(err.fields);
      setError(err instanceof ApiError ? err.message : "Couldn't change the password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-[400px]">
      <div className="mb-8 lg:hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" width={44} height={44} className="rounded-xl" />
      </div>
      {stage === "login" ? (
        <form onSubmit={onLogin} noValidate className="flex flex-col gap-5">
          <div>
            <h2 className="font-display text-[28px] font-bold text-ink">Log in</h2>
            <p className="mt-1 text-ink-2">Quantum Access administration</p>
          </div>
          {error && (
            <div ref={errorRef} tabIndex={-1} className="outline-none">
              <Notice tone="no">{error}</Notice>
            </div>
          )}
          <Field label="Username">
            <Input autoComplete="username" autoCapitalize="none" spellCheck={false} value={loginId} onChange={(e) => setLoginId(e.target.value)} autoFocus />
          </Field>
          <Field label="Password" controlId="login-password">
            <div className="relative">
              <Input id="login-password" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-11" />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-ink-2 hover:bg-sunken"
                aria-label={show ? "Hide password" : "Show password"}
                aria-pressed={show}
              >
                {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </button>
            </div>
          </Field>
          <Button type="submit" size="lg" loading={busy} className="mt-1">Log in</Button>
          <p className="text-sm text-ink-2">Forgot your password? Ask another administrator to reset it.</p>
        </form>
      ) : (
        <form onSubmit={onChange} noValidate className="flex flex-col gap-5">
          <div>
            <h2 className="font-display text-[28px] font-bold text-ink">Set a new password</h2>
            <p className="mt-1 text-ink-2">Your account uses a temporary password. Choose your own to continue.</p>
          </div>
          {error && (
            <div ref={errorRef} tabIndex={-1} className="outline-none"><Notice tone="no">{error}</Notice></div>
          )}
          {!current && (
            <Field label="Current password" error={fieldErr.currentPassword}>
              <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
            </Field>
          )}
          <Field label="New password" error={fieldErr.newPassword}>
            <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} autoFocus />
          </Field>
          <PasswordChecklist password={next} confirm={confirm} />
          <Field label="Type it again" error={fieldErr.confirm}>
            <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" size="lg" loading={busy}>Save password</Button>
          <Button type="button" variant="ghost" onClick={async () => { await qa.logout(); qc.clear(); setStage("login"); }}>
            Log out
          </Button>
        </form>
      )}
    </div>
  );
}
