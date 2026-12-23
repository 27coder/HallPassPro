// In STDA some staff work at a desk, such as the nurse. This app has none, so there is nothing
// to show. Staff.tsx is the same file in all three apps.

type Desk = { id: string | null; name: string | null }

export const deskOf = (_person: object): Desk => ({ id: null, name: null })

export default function DeskField(_props: { role: string; value: string; onChange: (id: string) => void }) {
  return null
}
