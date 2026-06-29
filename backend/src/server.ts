// The WebSocket server. Each client connects with ?operator=<code> and is
// subscribed to that operator's feed; the FeedManager does the rest.

import { WebSocketServer } from 'ws'
import { WS_PORT, DEFAULT_OPERATOR, OPERATOR_CODES } from './config.ts'
import { subscribe, unsubscribe } from './feedManager.ts'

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
    ws.on('close', () => unsubscribe(ws))
  })
}
