'use client'

import { dateAndTime, timeOfDay, type PassView } from '@/lib/view'
import OlderPasses from './OlderPasses'
import { StatusBadge } from './ui'

/** A teacher's finished passes: today's, and older ones when they ask. */
export default function PassHistory({ passes }: { passes: PassView[] }) {
  return (
    <div className="card p-4 sm:p-6">
      <h2 className="text-xl font-bold text-gray-800 mb-4">Finished Today</h2>
      {passes.length > 0 ? (
        <Table passes={passes} time={timeOfDay} />
      ) : (
        <p className="text-gray-500 text-center py-4">Nothing yet.</p>
      )}
      <OlderPasses>
        {(older) => (
          <>
            <h3 className="font-bold text-gray-800 mt-6 mb-2">Before Today</h3>
            <Table passes={older} time={dateAndTime} />
          </>
        )}
      </OlderPasses>
    </div>
  )
}

function Table({ passes, time }: { passes: PassView[]; time: (when: string) => string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b">
          <tr className="text-left text-gray-600">
            {['Student', 'Route', 'Status', 'Time'].map((title) => (
              <th key={title} className="px-2 sm:px-4 py-2">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {passes.map((pass) => (
            <tr key={pass.id}>
              <td className="px-2 sm:px-4 py-2.5 font-medium">{pass.student.name}</td>
              <td className="px-2 sm:px-4 py-2.5 text-gray-600">
                Rm {pass.fromRoom} → {pass.to}
              </td>
              <td className="px-2 sm:px-4 py-2.5">
                <StatusBadge status={pass.status} />
              </td>
              <td className="px-2 sm:px-4 py-2.5 text-gray-500">{time(pass.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
