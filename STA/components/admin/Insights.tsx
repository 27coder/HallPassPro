'use client'

import { useState } from 'react'
import { AuditLog, LiveStatus } from '@/components/ui'
import type { Live } from '@/lib/client'
import { REFUSED_STATUS } from '@/lib/pass-rules'
import { statusText, type InsightsView } from '@/lib/view'

const RANGES = { 'days=1': 'Today', 'days=7': 'Last 7 days', 'days=30': 'Last 30 days', 'days=365': 'Last 365 days' }
const refusedTitle = statusText(REFUSED_STATUS).replace(/^./, (letter) => letter.toUpperCase())

type Props = { live: Live<InsightsView>; range: string; setRange: (range: string) => void }

export default function Insights({ live, range, setRange }: Props) {
  const [custom, setCustom] = useState({ from: '', to: '' })
  const setDate = (dates: typeof custom) => {
    setCustom(dates)
    if (dates.from && dates.to) setRange(`from=${dates.from}&to=${dates.to}`)
  }
  const data = live.data

  return (
    <div className="space-y-6">
      <div className="card p-4 flex flex-wrap items-center gap-2 text-sm">
        {Object.entries(RANGES).map(([value, label]) => (
          <button
            key={value}
            onClick={() => {
              setRange(value)
              setCustom({ from: '', to: '' })
            }}
            aria-pressed={range === value}
            className={`px-3 py-1.5 rounded-lg font-semibold border ${
              range === value ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200'
            }`}
          >
            {label}
          </button>
        ))}
        <span className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <input
            type="date"
            aria-label="From"
            value={custom.from}
            onChange={(e) => setDate({ ...custom, from: e.target.value })}
            className="px-2 py-1 border border-gray-300 rounded-lg"
          />
          to
          <input
            type="date"
            aria-label="To"
            value={custom.to}
            onChange={(e) => setDate({ ...custom, to: e.target.value })}
            className="px-2 py-1 border border-gray-300 rounded-lg"
          />
        </span>
      </div>

      {!data || live.problem ? <LiveStatus live={live} /> : null}
      {data && <Numbers data={data} />}
    </div>
  )
}

function Numbers({ data }: { data: InsightsView }) {
  const mostPlace = Math.max(1, ...data.places.map((place) => place.count))
  const mostHour = Math.max(1, ...data.hours.map((hour) => hour.count))
  const cards = [
    { label: 'Total Passes', value: data.total, color: 'text-brand-700' },
    { label: refusedTitle, value: data.refused, color: 'text-red-600' },
    { label: 'Not Confirmed', value: data.unconfirmed, color: 'text-gray-600' },
    { label: 'Overrides', value: data.overrides, color: 'text-orange-600' },
    ...data.averages.map(({ label, minutes }) => ({ label, value: `${minutes}m`, color: 'text-teal-600' })),
  ]

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none gap-3">
        {cards.map((card) => (
          <div key={card.label} className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">{card.label}</p>
            <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="text-lg font-bold text-gray-800 mb-4">Top Destinations</h3>
          <div className="space-y-3">
            {data.places.map((place) => (
              <div key={place.name}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="font-medium text-gray-700">{place.name}</span>
                  <span className="font-bold text-brand-700">{place.count}</span>
                </div>
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-brand-600 rounded-full" style={{ width: `${(place.count / mostPlace) * 100}%` }} />
                </div>
              </div>
            ))}
            {data.places.length === 0 && <Nothing />}
          </div>
        </div>

        <div className="card">
          <h3 className="text-lg font-bold text-gray-800 mb-4">Activity by Hour (school time)</h3>
          <div className="flex items-end gap-1 sm:gap-2 h-40 pt-4">
            {data.hours.map(({ hour, count }) => (
              <div key={hour} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-xs font-semibold text-gray-600">{count || ''}</span>
                <div className="w-full bg-gray-100 rounded-t h-24 flex items-end overflow-hidden">
                  <div
                    className="w-full bg-brand-500 rounded-t"
                    style={{ height: `${count > 0 ? Math.max(12, (count / mostHour) * 100) : 0}%` }}
                  />
                </div>
                <span className="text-xs text-gray-500">{`${hour % 12 || 12}${hour < 12 ? 'a' : 'p'}`}</span>
              </div>
            ))}
          </div>
        </div>

        <People title="Most Active Students" who="Student" rows={data.students} />
        <People title="Passes by Teacher" who="Teacher" rows={data.teachers} />
      </div>

      <div className="card">
        <h3 className="text-lg font-bold text-gray-800 mb-4">Audit Log (latest 25)</h3>
        <AuditLog entries={data.auditLog} />
      </div>
    </>
  )
}

const Nothing = () => <p className="text-gray-500 text-center py-6 text-sm">No passes in these days.</p>

function People({ title, who, rows }: { title: string; who: string; rows: InsightsView['students'] }) {
  return (
    <div className="card">
      <h3 className="text-lg font-bold text-gray-800 mb-4">{title}</h3>
      {rows.length === 0 ? (
        <Nothing />
      ) : (
        <div className="overflow-auto max-h-80">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr className="text-gray-600">
                <th className="px-3 py-2 text-left">{who}</th>
                <th className="px-3 py-2">Total</th>
                <th className="px-3 py-2">Overdue</th>
                <th className="px-3 py-2">{refusedTitle}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row, i) => (
                <tr key={i} className="text-center">
                  <td className="px-3 py-2 font-medium text-left">{row.name}</td>
                  <td className="px-3 py-2 font-bold text-brand-700">{row.total}</td>
                  <td className="px-3 py-2 text-orange-600">{row.late}</td>
                  <td className="px-3 py-2 text-red-600">{row.refused}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
