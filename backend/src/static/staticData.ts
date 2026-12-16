// Loads the 3 small GTFS static files into in-memory lookup maps, and joins a
// vehicle's tripId/routeId to human-readable line, destination, and operator.

import { parse } from 'csv-parse'
import StreamZip from 'node-stream-zip'
import type { VehicleMode } from '../types.ts'

import { scheduleDir } from './paths.ts'

type Route = {
  shortName: string
  longName: string
  agencyId: string
  mode: VehicleMode
}
type Trip = { routeId: string; headsign: string }

/**
 * Bucket a GTFS route_type into one of our transit modes. Handles both the
 * standard small codes (0–12) and the extended Hierarchical Vehicle Type
 * ranges (100s–1700s) that Swedish feeds use heavily.
 * Spec: https://gtfs.org/documentation/schedule/reference/#routestxt
 */
function routeTypeToMode(raw: string | undefined): VehicleMode {
  if (!raw?.trim()) return 'other'
  const t = Number(raw)
  if (!Number.isFinite(t)) return 'other'

  // Standard route_type codes.
  switch (t) {
    case 0: // tram, streetcar, light rail
      return 'tram'
    case 1: // subway, metro
      return 'metro'
    case 2: // rail (intercity / long-distance)
      return 'rail'
    case 3: // bus
      return 'bus'
    case 4: // ferry
      return 'ferry'
    case 5: // cable tram
      return 'tram'
    case 6: // aerial lift, gondola
      return 'cablecar'
    case 7: // funicular
      return 'cablecar'
    case 11: // trolleybus
      return 'bus'
    case 12: // monorail
      return 'metro'
  }

  // Extended (Hierarchical Vehicle Type) ranges.
  if (t >= 100 && t < 200) return 'rail' // railway service
  if (t >= 200 && t < 300) return 'bus' // coach service
  if (t >= 400 && t < 500) return 'metro' // urban railway / metro
  if (t >= 700 && t < 800) return 'bus' // bus service
  if (t === 800) return 'bus' // trolleybus
  if (t >= 900 && t < 1000) return 'tram' // tram service
  if (t >= 1000 && t < 1100) return 'ferry' // water transport
  if (t >= 1200 && t < 1300) return 'ferry' // ferry service
  if (t >= 1300 && t < 1400) return 'cablecar' // aerial lift
  if (t >= 1400 && t < 1500) return 'cablecar' // funicular

  return 'other'
}

const agencies = new Map<string, string>() // agency_id  -> agency_name
const routes = new Map<string, Route>() //    route_id   -> route info
const trips = new Map<string, Trip>() //      trip_id    -> trip info

/** What we can tell about a vehicle after the static join. */
export type VehicleInfo = {
  routeId: string | null
  line: string | null // route_short_name, e.g. "403"
  routeName: string | null // route_long_name, e.g. "Karlstad - Filipstad"
  destination: string | null // trip_headsign (often blank in SE feeds)
  operator: string | null // agency_name
  mode: VehicleMode // bus/rail/tram/… from route_type
}

/** GTFS uses "" for missing — turn those into real nulls. */
const orNull = (s: string | undefined): string | null => (s ? s : null)

/** Stream one CSV entry out of the zip, calling `onRow` for each row. */
async function forEachRow(
  zip: InstanceType<typeof StreamZip.async>,
  entry: string,
  onRow: (row: Record<string, string>) => void,
): Promise<void> {
  const stream = await zip.stream(entry)
  const parser = stream.pipe(parse({ columns: true, skip_empty_lines: true }))
  for await (const row of parser) onRow(row as Record<string, string>)
}

/** Read agency/routes/trips from the downloaded zip into the maps above. */
export async function loadStaticData(dir = scheduleDir): Promise<void> {
  const zip = new StreamZip.async({ file: `${dir}/sweden.zip` })

  await forEachRow(zip, 'agency.txt', (r) => {
    agencies.set(r.agency_id, r.agency_name)
  })
  await forEachRow(zip, 'routes.txt', (r) => {
    routes.set(r.route_id, {
      shortName: r.route_short_name,
      longName: r.route_long_name,
      agencyId: r.agency_id,
      mode: routeTypeToMode(r.route_type),
    })
  })
  await forEachRow(zip, 'trips.txt', (r) => {
    trips.set(r.trip_id, { routeId: r.route_id, headsign: r.trip_headsign })
  })

  await zip.close()
  if (!agencies.size || !routes.size || !trips.size) throw new Error('Empty timetable')
  console.log(
    `static loaded: ${agencies.size} agencies, ${routes.size} routes, ${trips.size} trips`,
  )
}

/** Join a vehicle's ids to readable info. Tolerates missing/unknown ids. */
export function lookup(
  tripId: string | null,
  routeId: string | null,
): VehicleInfo {
  const trip = tripId ? trips.get(tripId) : undefined
  // Prefer the route the trip belongs to; fall back to the feed's route_id.
  const resolvedRouteId = trip?.routeId || routeId || null
  const route = resolvedRouteId ? routes.get(resolvedRouteId) : undefined
  const operator = route ? agencies.get(route.agencyId) : undefined

  return {
    routeId: resolvedRouteId,
    line: orNull(route?.shortName),
    routeName: orNull(route?.longName),
    destination: orNull(trip?.headsign),
    operator: orNull(operator),
    mode: route?.mode ?? 'other',
  }
}
