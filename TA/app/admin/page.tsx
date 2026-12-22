import { requirePageRole } from '@/lib/session'
import AdminScreen from './AdminScreen'

export default async function AdminPage() {
  const user = await requirePageRole('admin')
  return <AdminScreen userId={user.id} />
}
