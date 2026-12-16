import { existsSync, readFileSync } from 'node:fs'

// Resolve once so a running server uses the same timetable for route and
// stop lookups, even when the first SQLite lookup happens after a refresh.
export const pointer = 'data/current.txt'
const active = existsSync(pointer) ? readFileSync(pointer, 'utf8').trim() : ''
if (active && !/^schedule-[a-zA-Z0-9]+$/.test(active)) {
  throw new Error('Invalid timetable directory in ' + pointer)
}
export const scheduleDir = active ? 'data/' + active : 'data'
