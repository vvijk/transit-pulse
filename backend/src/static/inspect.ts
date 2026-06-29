// Verifies the static join end-to-end: load the maps, fetch live vehicles,
// and resolve the first few that have a tripId. Run: npm run static:inspect

import { fetchVehicles } from '../feed.ts'
import { loadStaticData, debugLookup } from './staticData.ts'

await loadStaticData()

const vehicles = await fetchVehicles('varm')
const inService = vehicles.filter((v) => v.tripId).slice(0, 5)

console.log(`\nDiagnosing ${inService.length} in-service vehicles:\n`)
for (const v of inService) {
  console.log(`Bus ${v.id} →`, debugLookup(v.tripId, v.routeId))
}
