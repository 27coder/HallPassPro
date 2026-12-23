import { requirePageRole } from '@/lib/session'
import TeacherScreen from './TeacherScreen'

export default async function TeacherPage() {
  const user = await requirePageRole('teacher')
  return <TeacherScreen userName={user.name} ownRoom={user.room ?? ''} />
}
