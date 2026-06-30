// Read-only access to the prebuilt stops database (see buildStopsDb.ts).
// Opens lazily on first use and answers "what are the ordered stops for trip X?".

import Database from 'better-sqlite3'
import { existsSync } from 'node:fs'
import { DB_PATH } from './buildStopsDb.ts'
import type { TripStop } from '../types.ts'

let db: Database.Database | null = null
let getStmt: Database.Statement<[string], TripStop> | null = null

/** Open the db once. Returns false (and warns once) if it hasn't been built. */
function ensureOpen(): boolean {
  if (getStmt) return true
  if (!existsSync(DB_PATH)) {
    console.warn(`${DB_PATH} not found — trip stops unavailable`)
    return false
  }
  db = new Database(DB_PATH, { readonly: true, fileMustExist: true })
  getStmt = db.prepare(`
    SELECT st.seq AS seq, s.name AS name, s.lat AS lat, s.lon AS lon,
           st.departure AS departure, st.headsign AS headsign
    FROM stop_times st
    JOIN stops s ON s.stop_id = st.stop_id
    WHERE st.trip_id = ?
    ORDER BY st.seq
  `)
  return true
}

/** Ordered stops for a trip, or [] when unknown / the db isn't available. */
export function getTripStops(tripId: string): TripStop[] {
  if (!ensureOpen()) return []
  return getStmt!.all(tripId)
}
