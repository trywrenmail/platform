/**
 * Content-Security-Policy for the web app shell. Served by the Node server, and by
 * Cloudflare from public/_headers (a test keeps the two identical).
 *
 * Email bodies render in a srcdoc iframe, which inherits this policy, so img-src must allow
 * remote images here; the email document adds its own stricter policy that blocks them
 * until the user clicks "Load images".
 */
export const APP_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https: http:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export const APP_SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': APP_CSP,
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
