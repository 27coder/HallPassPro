// What makes this app different from the other two, for the files they share.
// The screens use it too, so nothing in here may be secret.

export const APP = 'TA'

/** What a student is found by, besides their name. */
export const STUDENT_CODE = { label: 'Student ID', example: 'S-3001', csvHeader: 'Student ID', csvAlso: ['id', 'student number', 'number'] }

export const STUDENTS_LOG_IN = false

export const STAFF_ROLES = { teacher: 'Teacher', admin: 'Admin' } as const
export type StaffRole = keyof typeof STAFF_ROLES

/** The words at the top of the admin screen. */
export const ADMIN_TITLE = {
  title: 'Admin Oversight & Insights',
  subtitle: 'Monitor teacher-issued passes, place holds, and override decisions',
}

/** The live numbers on the admin screen: the statuses each one counts. */
export const LIVE_COUNTS = [
  { label: 'Active Now', statuses: ['active'], color: 'text-emerald-600' },
  { label: 'Recalled', statuses: ['recalled'], color: 'text-orange-600' },
]

/** What the timers are compared with, in words. */
export const OVERDUE_TITLE = 'Overdue'
