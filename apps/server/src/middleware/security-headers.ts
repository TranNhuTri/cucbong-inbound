import type { MiddlewareHandler } from "hono";

// Product photos come from 1688's image servers; everything else is our own.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "img-src 'self' data: https://*.alicdn.com",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export function securityHeaders(appOrigin: string): MiddlewareHandler {
  const isHttps = appOrigin.startsWith("https://");
  return async (c, next) => {
    await next();
    c.header("Content-Security-Policy", CONTENT_SECURITY_POLICY);
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "no-referrer");
    c.header("X-Frame-Options", "DENY");
    if (isHttps) c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  };
}
