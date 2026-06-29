// Entry point: load the static dataset once, then start the WebSocket server.
// Per-operator polling is handled lazily by the FeedManager as clients connect.

import { loadStaticData } from './static/staticData.ts'
import { startServer } from './server.ts'

await loadStaticData()
startServer()
