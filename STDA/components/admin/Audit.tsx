'use client'

import { useState } from 'react'
import { ErrorNote, LiveStatus } from '@/components/ui'
import { api, useLive } from '@/lib/client'
import { dateAndTime, type AuditView } from '@/lib/view'

/** Who did what in the chosen days. The newest entries keep coming in until older ones are loaded. */
export default function Audit({ range }: { range: string }) {
  const [search, setSearch] = useState('')
  const q = search.trim()
  const filter = `${range}${q && `&q=${encodeURIComponent(q)}`}`

  return (
    <div className="card">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <h3 className="text-lg font-bold text-gray-800">Audit Log</h3>
        <input
          type="search"
          placeholder="Search a person or a word..."
          aria-label="Search the audit log"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
        />
      </div>
      <Entries key={filter} filter={filter} />
    </div>
  )
}

function Entries({ filter }: { filter: string }) {
  const live = useLive<AuditView>(`/api/admin/audit?${filter}`, 30_000)
  const [loaded, setLoaded] = useState<AuditView | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const shown = loaded ?? live.data

  const loadMore = async () => {
    if (!shown?.next) return
    setBusy(true)
    const answer = await api<AuditView>(`/api/admin/audit?${filter}&after=${shown.next}`)
    setBusy(false)
    setError(answer.error ?? '')
    if (answer.data) setLoaded({ entries: [...shown.entries, ...answer.data.entries], next: answer.data.next })
  }

  if (!shown) return <LiveStatus live={live} />
  return (
    <>
      <div className="space-y-2 max-h-96 overflow-y-auto">
        {shown.entries.map((entry) => (
          <div key={entry.id} className="flex flex-wrap justify-between items-center gap-2 text-sm border-b border-gray-100 pb-2">
            <div>
              <span className="inline-block px-2 py-0.5 rounded bg-brand-50 text-brand-700 text-xs font-mono mr-2">
                {entry.action}
              </span>
              <span>{entry.details}</span>
            </div>
            <span className="text-xs text-gray-500">
              {entry.actor.name} ({entry.actor.email}) · {dateAndTime(entry.createdAt)}
            </span>
          </div>
        ))}
        {shown.entries.length === 0 && <p className="text-gray-500 text-center py-6 text-sm">Nothing in these days.</p>}
      </div>
      <div className="mt-4 text-center space-y-3">
        <ErrorNote>{error}</ErrorNote>
        {shown.next && (
          <button type="button" onClick={loadMore} disabled={busy} className="btn-secondary text-sm">
            {busy ? 'Loading…' : 'Show older entries'}
          </button>
        )}
      </div>
    </>
  )
}
