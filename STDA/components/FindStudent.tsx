'use client'

import type { Action } from '@/lib/pass-rules'
import StudentSearch from './StudentSearch'

type Props = { version: number; busy: boolean; act: (passId: string, action: Action) => void }

/** Any teacher can answer or close a pass of any student, so they can look up everyone. */
export default function FindStudent({ version, busy, act }: Props) {
  const button = (passId: string, action: Action, label: string, color: string) => (
    <button
      type="button"
      onClick={() => act(passId, action)}
      disabled={busy}
      className={`${color} text-white px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-40`}
    >
      {label}
    </button>
  )

  return (
    <div className="card p-4 sm:p-6 mb-6">
      <h2 className="font-bold text-gray-800">Find Any Student</h2>
      <p className="text-sm text-gray-600 mb-3">For a student who isn&apos;t on your list. You can answer their request or confirm their return.</p>
      <StudentSearch version={version}>
        {({ pass, onHold }) => (
          <div className="flex flex-wrap items-center gap-2">
            {onHold && <span className="badge badge-hold">HOLD</span>}
            {!pass && <span className="text-sm text-gray-500">In class</span>}
            {pass?.request && (
              <>
                <span className="text-xs text-gray-700">Asks: {pass.request}</span>
                {!onHold && button(pass.id, 'approve', 'Approve', 'bg-green-600 hover:bg-green-700')}
                {button(pass.id, 'deny', 'Deny', 'bg-red-600 hover:bg-red-700')}
              </>
            )}
            {pass && !pass.request && (
              <>
                <span className="badge badge-recalled">Out</span>
                {button(pass.id, 'return', 'Confirm Return', 'bg-brand-600 hover:bg-brand-700')}
              </>
            )}
          </div>
        )}
      </StudentSearch>
    </div>
  )
}
