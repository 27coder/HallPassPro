'use client'

import type { Desk } from '@/components/desk'
import { Field } from '@/components/ui'
import { useLive } from '@/lib/client'

// The part of the staff screen that only STDA has: which desk somebody works at.

type Person = { destinationId: string | null; destination: { name: string } | null }

export const deskOf = (person: Person) => ({ id: person.destinationId, name: person.destination?.name ?? null })

type Props = { role: string; value: string; onChange: (id: string) => void }

export default function DeskField(props: Props) {
  return props.role === 'destination' ? <DeskSelect {...props} /> : null
}

function DeskSelect({ value, onChange }: Props) {
  const desks = useLive<Desk[]>('/api/destinations', 60_000)
  return (
    <Field label="Desk">
      {(id) => (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="input-field" required>
          <option value="">Choose a desk</option>
          {desks.data?.map((desk) => (
            <option key={desk.id} value={desk.id}>
              {desk.name} (Rm {desk.room})
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}
