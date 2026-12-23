import type { NextConfig } from "next";

/**
 * The dashboard and API share one origin (Nginx routes /api to the backend), so HttpOnly SameSite=Strict
 * cookies work and no CORS is needed. In development, Next proxies /api to QA_API_ORIGIN.
 */
const apiOrigin = process.env.QA_API_ORIGIN ?? "http://127.0.0.1:8080";
const isDev = process.env.NODE_ENV !== "production";
/** Proxy /api in dev, or in a local production build made with QA_API_ORIGIN set (E2E). Behind Nginx it is off. */
const proxyApi = isDev || !!process.env.QA_API_ORIGIN;

const csp = [
  "default-src 'self'",
  // Next.js injects inline bootstrap scripts; dev additionally needs eval for fast refresh.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ["@quantum-access/api-client"],
  async rewrites() {
    return proxyApi ? [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }] : [];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;
