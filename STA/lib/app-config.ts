// What makes this app different from the other two, for the files they share.
// The screens use it too, so nothing in here may be secret.

export const APP = 'STA'

/** What a student is found by, besides their name. */
export const STUDENT_CODE = {
  label: 'Email',
  example: 'student@school.org',
  csvHeader: 'Student Email',
  csvAlso: ['email', 'email address', 'school email'],
}

export const STUDENTS_LOG_IN = true

export const STAFF_ROLES = { teacher: 'Teacher', admin: 'Admin' } as const
export type StaffRole = keyof typeof STAFF_ROLES

/** The words at the top of the admin screen. */
export const ADMIN_TITLE = {
  title: 'Admin Oversight & Insights',
  subtitle: 'Full visibility, teacher overrides, student holds, and analytics',
}

/** The live numbers on the admin screen: the statuses each one counts. */
export const LIVE_COUNTS = [
  { label: 'Pending', statuses: ['pending'], color: 'text-yellow-600' },
  { label: 'Active', statuses: ['approved'], color: 'text-green-600' },
  { label: 'Recalled', statuses: ['recalled'], color: 'text-orange-600' },
]

/** What the timers are compared with, in words. */
export const OVERDUE_TITLE = 'Overdue'
