import type { auditPage } from './audit'
import type { insights } from './insights'
import type { ShownStatus } from './pass-rules'
import type { passView } from './passes'
import type { listStaff } from './staff'
import type { searchStudents, Student } from './students'

// What the screens get from the server, and small helpers to show it.

type AsText<T> = T extends Date ? string : T extends object ? { [K in keyof T]: AsText<T[K]> } : T

export type PassView = AsText<ReturnType<typeof passView>>

export const statusText = (status: ShownStatus) => status.replace(/_/g, ' ')

/** Such as 4:07. */
export function elapsed(from: string | null | undefined, to: number): string {
  if (!from) return '0:00'
  const seconds = Math.max(0, Math.floor((to - Date.parse(from)) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export const timeOfDay = (when: string | number) =>
  new Date(when).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export const dateAndTime = (when: string) =>
  new Date(when).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

/** The longest list that a student search shows. */
export const MOST_FOUND = 12

export type FoundStudent = AsText<Awaited<ReturnType<typeof searchStudents>>[number]>

export type InsightsView = AsText<Awaited<ReturnType<typeof insights>>>
export type AuditView = AsText<Awaited<ReturnType<typeof auditPage>>>
export type StaffView = AsText<Awaited<ReturnType<typeof listStaff>>[number]>
export type StudentView = AsText<Student> & { locked: boolean }
