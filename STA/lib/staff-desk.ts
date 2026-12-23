import type { Db } from './db'

// In STDA some staff work at a desk, such as the nurse. This app has none, so there is
// nothing to load, check or show here. lib/staff.ts is the same file in all three apps.

export const DESK_FIELDS = {}

type Desk = { problem: string } | { problem?: undefined; data: object; name: string | null }

export const findDesk = async (_db: Db, _input: object): Promise<Desk> => ({ data: {}, name: null })

export const deskName = (_person: object): string | null => null
