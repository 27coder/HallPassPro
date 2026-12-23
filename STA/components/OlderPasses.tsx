'use client'

import { useState } from 'react'
import { api } from '@/lib/client'
import type { PassView } from '@/lib/view'
import { ErrorNote } from './ui'

type Page = { passes: PassView[]; next: string | null }

/** Passes from before today, one page at a time. Give it a new `key` when the filter changes. */
export default function OlderPasses(props: { filter?: string; children: (passes: PassView[]) => React.ReactNode }) {
  const [passes, setPasses] = useState<PassView[]>([])
  const [next, setNext] = useState<string | null>('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadMore = async () => {
    setBusy(true)
    const params = new URLSearchParams(props.filter)
    if (next) params.set('after', next)
    const answer = await api<Page>(`/api/passes/older?${params}`)
    setBusy(false)
    setError(answer.error ?? '')
    if (answer.data) {
      setPasses([...passes, ...answer.data.passes])
      setNext(answer.data.next)
    }
  }

  return (
    <>
      {passes.length > 0 && props.children(passes)}
      <div className="mt-4 text-center space-y-3">
        <ErrorNote>{error}</ErrorNote>
        {next === null ? (
          <p className="text-sm text-gray-500">{passes.length === 0 ? 'No older passes.' : 'That is everything.'}</p>
        ) : (
          <button type="button" onClick={loadMore} disabled={busy} className="btn-secondary text-sm">
            {busy ? 'Loading…' : 'Show older passes'}
          </button>
        )}
      </div>
    </>
  )
}
