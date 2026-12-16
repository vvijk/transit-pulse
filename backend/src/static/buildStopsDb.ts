// Builds data/stops.db — a SQLite database of the GTFS stops + stop_times, so a
// vehicle's trip can be expanded to its ordered stop list on demand.
//
// stop_times.txt is ~810 MB (far too big to hold in memory like the other static
// files), so we stream it straight from the zip into an indexed SQLite table and
// query just the rows we need per click. Built once; later boots reuse the file.

import { parse } from 'csv-parse'
import StreamZip from 'node-stream-zip'
import Database from 'better-sqlite3'
import { existsSync, renameSync, rmSync } from 'node:fs'

import { scheduleDir } from './paths.ts'

export const DB_PATH = `${scheduleDir}/stops.db`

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

/**
 * Build the stops database if it doesn't already exist. Idempotent: returns
 * immediately when data/stops.db is present, so it's safe to call on every boot.
 */
export async function buildStopsDb(dir = scheduleDir): Promise<void> {
  const zipPath = `${dir}/sweden.zip`
  const dbPath = `${dir}/stops.db`
  const tempPath = dbPath + '.tmp'
  if (existsSync(dbPath)) return
  if (!existsSync(zipPath)) {
    throw new Error(`${zipPath} missing — cannot build ${dbPath}`)
  }

  console.log(`building ${dbPath} (one-time, this takes a minute)…`)
  const started = Date.now()
  rmSync(tempPath, { force: true }) // clear any leftover from a failed build
  const zip = new StreamZip.async({ file: zipPath })
  const db = new Database(tempPath)

  try {
    // Bulk-load pragmas: durability doesn't matter for a derived, rebuildable file.
    db.pragma('journal_mode = OFF')
    db.pragma('synchronous = OFF')
    db.exec(`
      CREATE TABLE stops (
        stop_id TEXT PRIMARY KEY,
        name TEXT,
        lat REAL,
        lon REAL
      );
      CREATE TABLE stop_times (
        trip_id TEXT,
        seq INTEGER,
        stop_id TEXT,
        departure TEXT,
        headsign TEXT
      );
    `)

    const insertStop = db.prepare(
      'INSERT OR IGNORE INTO stops (stop_id, name, lat, lon) VALUES (?, ?, ?, ?)',
    )
    db.exec('BEGIN')
    let stopCount = 0
    await forEachRow(zip, 'stops.txt', (r) => {
      insertStop.run(
        r.stop_id,
        r.stop_name,
        Number(r.stop_lat) || null,
        Number(r.stop_lon) || null,
      )
      stopCount++
    })
    db.exec('COMMIT')
    console.log(`  stops: ${stopCount.toLocaleString()}`)

    const insertTime = db.prepare(
      'INSERT INTO stop_times (trip_id, seq, stop_id, departure, headsign) VALUES (?, ?, ?, ?, ?)',
    )
    db.exec('BEGIN')
    let timeCount = 0
    await forEachRow(zip, 'stop_times.txt', (r) => {
      insertTime.run(
        r.trip_id,
        Number(r.stop_sequence),
        r.stop_id,
        r.departure_time || null,
        r.stop_headsign || null,
      )
      if (++timeCount % 1_000_000 === 0) {
        console.log(`  stop_times: ${timeCount.toLocaleString()}…`)
      }
    })
    db.exec('COMMIT')

    // Index after bulk insert — much faster than maintaining it per row.
    console.log(`  indexing ${timeCount.toLocaleString()} stop_times…`)
    db.exec('CREATE INDEX idx_stop_times_trip ON stop_times (trip_id)')

    if (!stopCount || !timeCount) throw new Error('Empty stop data')
  } finally {
    db.close()
    await zip.close()
  }
  // Atomic publish: the real db only appears once it's fully built.
  renameSync(tempPath, dbPath)
  console.log(`built ${dbPath} in ${((Date.now() - started) / 1000).toFixed(0)}s`)
}

// Allow running directly: `tsx src/static/buildStopsDb.ts`
if (import.meta.url === `file://${process.argv[1]}`) {
  await buildStopsDb()
}
