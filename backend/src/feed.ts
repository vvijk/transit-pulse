// Knows how to turn the GTFS-RT feed into a list of Vehicles.
// It does NOT know about the store, polling, or the browser.

import GtfsRealtimeBindings from 'gtfs-realtime-bindings'
import { vehiclePositionsUrl } from './config.ts'
import type { RawVehicle } from './types.ts'

/** Fetch one operator's feed, decode it, and return the vehicles it contains. */
export async function fetchVehicles(operator: string): Promise<RawVehicle[]> {
  const res = await fetch(vehiclePositionsUrl(operator))
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)

  const buffer = new Uint8Array(await res.arrayBuffer())
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(buffer)

  const result: RawVehicle[] = []
  for (const entity of feed.entity) {
    const v = entity.vehicle
    const id = v?.vehicle?.id
    const pos = v?.position
    if (!id || !pos) continue // skip incomplete entries

    result.push({
      id,
      lat: pos.latitude,
      lng: pos.longitude,
      bearing: pos.bearing ?? 0,
      // Feed gives m/s; convert to km/h. null if not published.
      speed: pos.speed != null ? pos.speed * 3.6 : null,
      tripId: v?.trip?.tripId ?? null,
      routeId: v?.trip?.routeId ?? null,
    })
  }
  return result
}
