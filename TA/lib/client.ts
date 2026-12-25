'use client'

import { signOut } from 'next-auth/react'
import { useCallback, useEffect, useRef, useState } from 'react'

// How the screens talk to the server.

const UNREACHABLE = 'Could not reach the server. Check your connection and try again.'
const LONGEST_READ = 20_000

/** A full page load, so nothing from this session stays in memory. */
export function leaveTo(path: '/login' | '/account/password' | '/dashboard') {
  window.location.href = path
}

/** signOut() doesn't always say when it failed, so ask whether the login is really gone. */
export async function logOut() {
  try {
    await signOut({ redirect: false })
    const session = await (await fetch('/api/auth/session', { cache: 'no-store' })).json()
    if (!session?.user) return leaveTo('/login')
  } catch {
    // No answer, so the login may still be there.
  }
  window.alert('You are still logged in, because the server did not answer. Please try Logout again.')
}

type Answer<T> = { data: T; error?: undefined } | { data?: undefined; error: string; status: number }

/** Asks the server for something. A session that has ended goes to the login page. */
export async function api<T = { ok: true }>(url: string, method = 'GET', body?: unknown): Promise<Answer<T>> {
  try {
    const res = await fetch(url, {
      method,
      cache: 'no-store',
      // Only for reads: a change may still be saved after we stop waiting.
      ...(method === 'GET' && { signal: AbortSignal.timeout(LONGEST_READ) }),
      ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
    const data = await res.json().catch(() => null)
    if (res.ok && data !== null) return { data }
    if (res.status === 401) leaveTo('/login')
    if (data?.mustChangePassword) leaveTo('/account/password')
    return { error: data?.error || 'Something went wrong. Please try again.', status: res.status }
  } catch {
    return { error: UNREACHABLE, status: 0 }
  }
}

export type Live<T> = {
  data: T | null
  /** When `data` was last right, or null before the first answer. */
  updatedAt: number | null
  /** Why the last try failed, or null when it worked. */
  problem: string | null
  refresh: () => Promise<void>
}

/** Keeps `data` up to date by asking again every few seconds, while the page is open in front. */
export function useLive<T>(url: string, everyMs = 5000): Live<T> {
  const [state, setState] = useState<Omit<Live<T>, 'refresh'> & { url: string }>({
    url,
    data: null,
    updatedAt: null,
    problem: null,
  })
  const newest = useRef(0)
  const running = useRef(0)

  const refresh = useCallback(async () => {
    const mine = ++newest.current
    running.current++
    const answer = await api<T>(url)
    running.current--
    // A newer request has started, so this answer may be out of date.
    if (mine !== newest.current) return
    if (answer.error === undefined) {
      setState({ url, data: answer.data, updatedAt: Date.now(), problem: null })
    } else {
      setState((old) => ({ ...(old.url === url ? old : { data: null, updatedAt: null }), url, problem: answer.error }))
    }
  }, [url])

  useEffect(() => {
    const requests = newest
    const load = () => {
      if (!document.hidden) void refresh()
    }
    const first = setTimeout(load, 0)
    // Let a slow answer arrive first. Asking again would only throw it away.
    const poll = setInterval(() => running.current === 0 && load(), everyMs)
    document.addEventListener('visibilitychange', load)
    return () => {
      clearTimeout(first)
      clearInterval(poll)
      document.removeEventListener('visibilitychange', load)
      requests.current++
    }
  }, [refresh, everyMs])

  // Right after the address changes, the old answer doesn't belong to it.
  const { data, updatedAt, problem } = state.url === url ? state : { data: null, updatedAt: null, problem: null }
  return { data, updatedAt, problem, refresh }
}

/** The time now, once a second, for the timers. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [])
  return now
}

/** For buttons and forms: runs one change at a time, and keeps its error to show. */
export function useChange() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const change = async <T = { ok: true }>(url: string, method: string, body?: unknown): Promise<T | null> => {
    setError('')
    setBusy(true)
    const answer = await api<T>(url, method, body)
    setBusy(false)
    if (answer.error === undefined) return answer.data
    setError(answer.error)
    return null
  }
  return { busy, error, setError, change }
}
