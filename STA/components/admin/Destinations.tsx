'use client'

import { useState } from 'react'
import { ErrorNote, LiveStatus } from '@/components/ui'
import { useChange, useLive } from '@/lib/client'

type Destination = { id: string; name: string }

export default function Destinations() {
  const live = useLive<Destination[]>('/api/destinations', 60_000)
  const { busy, error, change } = useChange()
  const [name, setName] = useState('')

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    if (await change('/api/destinations', 'POST', { name })) {
      setName('')
      live.refresh()
    }
  }
  const remove = async (destination: Destination) => {
    if (await change(`/api/destinations/${destination.id}`, 'DELETE')) live.refresh()
  }

  return (
    <div className="card max-w-2xl space-y-4">
      <div>
        <h2 className="text-xl font-bold text-gray-800">Destinations</h2>
        <p className="text-sm text-gray-600 mt-1">The places people can choose with one tap. Old passes keep theirs.</p>
      </div>
      {!live.data && <LiveStatus live={live} />}
      <ErrorNote>{error}</ErrorNote>
      <ul className="divide-y border rounded-lg empty:hidden">
        {live.data?.map((destination) => (
          <li key={destination.id} className="flex justify-between items-center gap-3 px-4 py-2.5">
            <span className="font-medium">{destination.name}</span>
            <button
              onClick={() => remove(destination)}
              disabled={busy}
              aria-label={`Remove ${destination.name}`}
              className="text-sm font-semibold text-red-700 hover:underline"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Gym"
          aria-label="New destination"
          maxLength={40}
          className="input-field"
          required
        />
        <button type="submit" disabled={busy} className="btn-primary">
          Add
        </button>
      </form>
    </div>
  )
}
