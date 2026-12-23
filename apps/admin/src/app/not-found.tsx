import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="font-mono text-sm text-ink-3">404</p>
        <h1 className="mt-2 text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-ink-2">The page you&apos;re looking for doesn&apos;t exist.</p>
        <Link href="/dashboard" className="mt-6 inline-flex h-10 items-center rounded-[var(--radius-control)] bg-primary px-4 text-sm font-medium text-on-primary">Go to dashboard</Link>
      </div>
    </div>
  );
}
