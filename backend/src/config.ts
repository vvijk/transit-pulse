// All the knobs in one place.
// In local dev we read backend/.env; in a container the vars come from the real
// environment (Docker Compose), so a missing file is expected — ignore it.
try {
  process.loadEnvFile()
} catch {
  // no .env on disk — rely on process.env
}

export const POLL_MS = 3000 // how often to refetch a feed
// TripUpdates are heavier (~1 MB for SL) and delays drift slowly, so poll gently.
export const DELAY_POLL_MS = 30_000
export const WS_PORT = 8080 // WebSocket port the browser connects to

const KEY = process.env.TRAFIKLAB_KEY
if (!KEY) throw new Error('TRAFIKLAB_KEY missing — set it in backend/.env')

// Operators that expose a VehiclePositions feed, with friendly region names.
export const OPERATORS = [
  { code: 'blekinge', name: 'Blekinge (Karlskrona)' },
  { code: 'dt', name: 'Dalarna (Falun)' },
  { code: 'gotland', name: 'Gotland (Visby)' },
  { code: 'xt', name: 'Gävleborg (Gävle)' },
  { code: 'jlt', name: 'Jönköping' },
  { code: 'klt', name: 'Kalmar' },
  { code: 'krono', name: 'Kronoberg (Växjö)' },
  { code: 'skane', name: 'Skåne (Malmö)' },
  { code: 'sl', name: 'Stockholm (SL)' },
  { code: 'ul', name: 'Uppsala' },
  { code: 'varm', name: 'Värmland (Karlstad)' },
  { code: 'dintur', name: 'Västernorrland (Sundsvall)' },
  { code: 'vastmanland', name: 'Västmanland (Västerås)' },
  { code: 'orebro', name: 'Örebro' },
  { code: 'otraf', name: 'Östergötland (Linköping)' },
] as const

export const OPERATOR_CODES = OPERATORS.map((o) => o.code)
export const DEFAULT_OPERATOR = 'varm'

/** Build the VehiclePositions feed URL for a given operator. */
export function vehiclePositionsUrl(operator: string): string {
  return (
    `https://opendata.samtrafiken.se/gtfs-rt-sweden/${operator}` +
    `/VehiclePositionsSweden.pb?key=${KEY}`
  )
}

/** Build the TripUpdates (delays) feed URL for a given operator. */
export function tripUpdatesUrl(operator: string): string {
  return (
    `https://opendata.samtrafiken.se/gtfs-rt-sweden/${operator}` +
    `/TripUpdatesSweden.pb?key=${KEY}`
  )
}
