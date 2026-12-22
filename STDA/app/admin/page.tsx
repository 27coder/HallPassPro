import { requirePageRole } from '@/lib/session'
import AdminScreen from './AdminScreen'

export default async function AdminPage() {
  await requirePageRole('admin')
  return <AdminScreen />
}
