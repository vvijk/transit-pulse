// Entry point: load the static dataset once, then start the WebSocket server.
// Per-operator polling is handled lazily by the FeedManager as clients connect.

import { loadStaticData } from './static/staticData.ts'
import { buildStopsDb } from './static/buildStopsDb.ts'
import { startServer } from './server.ts'

await loadStaticData()
await buildStopsDb() // one-time on first boot; instant when data/stops.db exists
startServer()
