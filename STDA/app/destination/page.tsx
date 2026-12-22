import { requirePageRole } from '@/lib/session'
import DestinationScreen from './DestinationScreen'

export default async function DestinationPage() {
  const user = await requirePageRole('destination')
  return <DestinationScreen userName={user.name} deskId={user.destinationId} />
}
