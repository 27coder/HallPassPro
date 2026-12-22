// What makes this app different from the other two, for the files they share.
// The screens use it too, so nothing in here may be secret.

export const APP = 'STDA'

/** What a student is found by, besides their name. */
export const STUDENT_CODE = {
  label: 'Email',
  example: 'student@school.org',
  csvHeader: 'Student Email',
  csvAlso: ['email', 'email address', 'school email'],
}

export const STUDENTS_LOG_IN = true

export const STAFF_ROLES = { teacher: 'Teacher', destination: 'Desk Staff', admin: 'Admin' } as const
export type StaffRole = keyof typeof STAFF_ROLES

/** The words at the top of the admin screen. */
export const ADMIN_TITLE = {
  title: 'Chain-of-Custody Command Center',
  subtitle: '3-leg transit analytics, live occupancy, overrides & student holds',
}

/** The live numbers on the admin screen: the statuses each one counts. */
export const LIVE_COUNTS = [
  { label: 'Pending', statuses: ['pending'], color: 'text-yellow-600' },
  { label: 'In Transit', statuses: ['in_transit_out'], color: 'text-amber-600' },
  { label: 'At Destination', statuses: ['at_destination'], color: 'text-violet-700' },
  { label: 'Returning', statuses: ['returning'], color: 'text-sky-600' },
  { label: 'Recalled', statuses: ['recalled'], color: 'text-orange-600' },
]

/** What the timers are compared with, in words. */
export const OVERDUE_TITLE = 'Overdue'
