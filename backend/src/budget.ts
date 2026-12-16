import Database from 'better-sqlite3'

// Reserve before making a request. Failed requests and reconnects count too.
// Keep this separate from stops.db so a schedule refresh preserves usage.
export function createBudget(path: string, perMinute: number, perMonth: number) {
  const db = new Database(path)
  db.pragma('journal_mode = WAL')
  db.exec(`CREATE TABLE IF NOT EXISTS usage (
    id INTEGER PRIMARY KEY, month TEXT, calls INTEGER, recent TEXT
  )`)
  const read = db.prepare<[], { month: string; calls: number; recent: string }>(
    'SELECT month, calls, recent FROM usage WHERE id = 1',
  )
  const save = db.prepare('INSERT OR REPLACE INTO usage VALUES (1, ?, ?, ?)')
  const reserve = db.transaction((now: number) => {
    const month = new Date(now).toISOString().slice(0, 7)
    const row = read.get()
    const calls = row?.month === month ? row.calls : 0
    if (calls >= perMonth) return 'month'
    const times: number[] = JSON.parse(row?.recent ?? '[]')
    const recent = times.filter((t) => t > now - 60_000)
    if (recent.length >= perMinute) return 'minute'
    recent.push(now)
    save.run(month, calls + 1, JSON.stringify(recent))
    return null
  })
  return (now = Date.now()) => reserve.immediate(now)
}
