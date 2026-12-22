/** True when a browser says that another website sent this request. */
export function isCrossSite(headers: Headers): boolean {
  const site = headers.get('sec-fetch-site')
  if (site) return site !== 'same-origin' && site !== 'none'

  // Older browsers only send Origin. Without either one it isn't a browser,
  // so there is no logged-in person to trick.
  const origin = headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).host !== headers.get('host')
  } catch {
    return true
  }
}
