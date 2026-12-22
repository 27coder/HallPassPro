import { requirePageRole } from '@/lib/session'
import StudentScreen from './StudentScreen'

export default async function StudentPage() {
  const user = await requirePageRole('student')
  return <StudentScreen userName={user.name} />
}
