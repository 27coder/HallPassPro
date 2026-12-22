import { requirePageRole } from '@/lib/session'
import TeacherScreen from './TeacherScreen'

export default async function TeacherPage() {
  await requirePageRole('teacher')
  return <TeacherScreen />
}
