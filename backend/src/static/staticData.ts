// Loads the 3 small GTFS static files into in-memory lookup maps, and joins a
// vehicle's tripId/routeId to human-readable line, destination, and operator.

import { parse } from 'csv-parse'
import StreamZip from 'node-stream-zip'

const ZIP_PATH = 'data/sweden.zip'

type Route = { shortName: string; longName: string; agencyId: string }
type Trip = { routeId: string; headsign: string }

const agencies = new Map<string, string>() // agency_id  -> agency_name
const routes = new Map<string, Route>() //    route_id   -> route info
const trips = new Map<string, Trip>() //      trip_id    -> trip info

/** What we can tell about a vehicle after the static join. */
export type VehicleInfo = {
  line: string | null // route_short_name, e.g. "403"
  routeName: string | null // route_long_name, e.g. "Karlstad - Filipstad"
  destination: string | null // trip_headsign (often blank in SE feeds)
  operator: string | null // agency_name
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
export async function loadStaticData(): Promise<void> {
  const zip = new StreamZip.async({ file: ZIP_PATH })

  await forEachRow(zip, 'agency.txt', (r) => {
    agencies.set(r.agency_id, r.agency_name)
  })
  await forEachRow(zip, 'routes.txt', (r) => {
    routes.set(r.route_id, {
      shortName: r.route_short_name,
      longName: r.route_long_name,
      agencyId: r.agency_id,
    })
  })
  await forEachRow(zip, 'trips.txt', (r) => {
    trips.set(r.trip_id, { routeId: r.route_id, headsign: r.trip_headsign })
  })

  await zip.close()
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
  const resolvedRouteId = trip?.routeId ?? routeId ?? null
  const route = resolvedRouteId ? routes.get(resolvedRouteId) : undefined
  const operator = route ? agencies.get(route.agencyId) : undefined

  return {
    line: orNull(route?.shortName),
    routeName: orNull(route?.longName),
    destination: orNull(trip?.headsign),
    operator: orNull(operator),
  }
}

/** Diagnostic: shows whether each id actually matched, to verify the join. */
export function debugLookup(tripId: string | null, routeId: string | null) {
  const trip = tripId ? trips.get(tripId) : undefined
  const resolvedRouteId = trip?.routeId ?? routeId ?? null
  const route = resolvedRouteId ? routes.get(resolvedRouteId) : undefined
  return {
    tripId,
    tripMatched: !!trip,
    headsignRaw: trip ? JSON.stringify(trip.headsign) : '(trip not found)',
    feedRouteId: routeId,
    tripRouteId: trip?.routeId ?? null,
    routeMatched: !!route,
    shortName: route?.shortName ?? null,
    longNameRaw: route ? JSON.stringify(route.longName) : '(route not found)',
  }
}
