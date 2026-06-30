// The WebSocket server. Each client connects with ?operator=<code> and is
// subscribed to that operator's feed; the FeedManager does the rest.

import { WebSocketServer } from 'ws'
import { WS_PORT, DEFAULT_OPERATOR, OPERATOR_CODES } from './config.ts'
import { subscribe, unsubscribe } from './feedManager.ts'
import { getTripStops } from './static/stopsDb.ts'

export function startServer(): void {
  const wss = new WebSocketServer({ port: WS_PORT })
  console.log(`WebSocket server listening on ws://localhost:${WS_PORT}`)

  wss.on('connection', (ws, req) => {
    // e.g. ws://localhost:8080?operator=skane
    const url = new URL(req.url ?? '', 'http://localhost')
    const requested = url.searchParams.get('operator') ?? DEFAULT_OPERATOR
    // Only honor known operators; fall back to the default otherwise.
    const operator = OPERATOR_CODES.includes(requested as never)
      ? requested
      : DEFAULT_OPERATOR

    console.log(`client connected → ${operator}`)
    subscribe(ws, operator)

    // Clients can ask for a trip's full stop list (on vehicle click). This is
    // request/response over the same socket — separate from the position stream.
    ws.on('message', (data) => {
      let msg: unknown
      try {
        msg = JSON.parse(data.toString())
      } catch {
        return // ignore malformed frames
      }
      if (
        typeof msg === 'object' &&
        msg !== null &&
        (msg as { type?: unknown }).type === 'getStops'
      ) {
        const tripId = (msg as { tripId?: unknown }).tripId
        if (typeof tripId !== 'string') return
        const stops = getTripStops(tripId)
        ws.send(JSON.stringify({ type: 'stops', tripId, stops }))
      }
    })

    ws.on('close', () => unsubscribe(ws))
  })
}
