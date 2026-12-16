import { realtimeKey } from './config.ts'
import { loadStaticData } from './static/staticData.ts'
import { buildStopsDb } from './static/buildStopsDb.ts'
import { startServer } from './server.ts'

realtimeKey()
await loadStaticData()
await buildStopsDb()
startServer()
