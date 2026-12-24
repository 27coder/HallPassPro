/** Sent with every response. next.config.ts adds them. */
export const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Not "no-referrer": browsers then send "Origin: null", which cross-site.ts refuses.
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'X-Frame-Options', value: 'DENY' },
  // One year of HTTPS only. Browsers ignore it on http://localhost.
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
]

/** API answers hold student data, so nothing may keep a copy. */
export const API_HEADERS = [
  { key: 'Cache-Control', value: 'private, no-store' },
  // They are data, never a page.
  { key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'" },
]

export const CSP_HEADER = 'Content-Security-Policy'

/** Only scripts and styles from this app, or carrying this page view's nonce, may run. */
export function contentSecurityPolicy(nonce: string, isDevelopment: boolean): string {
  // In development only, React needs eval and the Next.js developer tools need inline styles.
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' ${isDevelopment ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}
