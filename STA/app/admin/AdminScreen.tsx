'use client'

import { useState } from 'react'
import Destinations from '@/components/admin/Destinations'
import Insights from '@/components/admin/Insights'
import Passes from '@/components/admin/Passes'
import Staff from '@/components/admin/Staff'
import Students from '@/components/admin/Students'
import { LiveStatus, PageHeader } from '@/components/ui'
import { ADMIN_TITLE, APP, LIVE_COUNTS, OVERDUE_TITLE } from '@/lib/app-config'
import { useLive, useNow } from '@/lib/client'
import { overdue } from '@/lib/pass-rules'
import type { InsightsView, PassView } from '@/lib/view'

const TABS = {
  passes: 'Passes & Overrides',
  insights: 'Insights & Audit Log',
  students: 'Students & Holds',
  staff: 'Staff',
  destinations: 'Destinations',
}

export default function AdminScreen({ userId }: { userId: string }) {
  const [tab, setTab] = useState<keyof typeof TABS>('passes')
  const [range, setRange] = useState('days=7')
  const live = useLive<PassView[]>('/api/passes')
  const insights = useLive<InsightsView>(`/api/admin/insights?${range}`, 30_000)
  const now = useNow()

  const passes = live.data ?? []
  const late = passes.flatMap((pass) => {
    const time = overdue(pass, now)
    return time ? [`${pass.student.name} (${time.note || pass.to}, ${time.minutes}m / ${time.limit}m limit)`] : []
  })
  const cards = [
    ...LIVE_COUNTS.map(({ label, statuses, color }) => ({
      label,
      color,
      value: passes.filter((pass) => (statuses as string[]).includes(pass.status)).length,
    })),
    { label: OVERDUE_TITLE, color: 'text-red-600', value: late.length },
    { label: 'On Hold', color: 'text-red-700', value: insights.data?.onHold ?? '–' },
    { label: 'Passes Today', color: 'text-brand-700', value: passes.length },
  ]

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="max-w-7xl mx-auto">
        <PageHeader label={`${APP} Admin Console`} title={ADMIN_TITLE.title}>
          {ADMIN_TITLE.subtitle}
        </PageHeader>
        <LiveStatus live={live} />

        {late.length > 0 && (
          <div className="mb-6 bg-red-50 border-2 border-red-300 rounded-xl p-4">
            <p className="font-bold text-red-800">
              {OVERDUE_TITLE}: {late.length}
            </p>
            <p className="text-sm text-red-700">{late.join(' · ')}</p>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none gap-3 mb-6">
          {cards.map((card) => (
            <div key={card.label} className="card p-4 text-center">
              <p className="text-xs text-gray-500 font-semibold">{card.label}</p>
              <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 mb-6" role="tablist">
          {Object.entries(TABS).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id as keyof typeof TABS)}
              className={`px-5 py-2.5 rounded-lg font-semibold text-sm transition ${
                tab === id
                  ? 'bg-brand-600 text-white shadow'
                  : 'bg-white text-gray-700 hover:bg-brand-50 border border-gray-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'passes' && <Passes passes={passes} refresh={live.refresh} />}
        {tab === 'insights' && <Insights live={insights} range={range} setRange={setRange} />}
        {tab === 'students' && <Students />}
        {tab === 'staff' && <Staff userId={userId} />}
        {tab === 'destinations' && <Destinations />}
      </div>
    </div>
  )
}
