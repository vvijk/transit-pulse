import { WebSocketServer, type WebSocket } from 'ws'
import { WS_PORT, DEFAULT_OPERATOR, OPERATOR_CODES, PER_MINUTE, PER_MONTH } from './config.ts'
import { createFeedManager } from './feedManager.ts'
import { createBudget } from './budget.ts'
import { getTripStops } from './static/stopsDb.ts'

export function startServer(): void {
  const feeds = createFeedManager(createBudget('data/usage.db', PER_MINUTE, PER_MONTH))
  const wss = new WebSocketServer({ port: WS_PORT, maxPayload: 1024 })
  console.log(`WebSocket server listening on port ${WS_PORT}`)

  const waiting = new Set<WebSocket>()
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (waiting.has(ws)) ws.terminate()
      else if (ws.readyState === ws.OPEN) {
        waiting.add(ws)
        ws.ping()
      }
    }
  }, 30_000)
  wss.on('close', () => clearInterval(heartbeat))

  wss.on('connection', (ws, req) => {
    ws.on('error', () => ws.terminate())
    if (wss.clients.size > 100) return ws.close(1013, 'Server busy')

    const query = new URLSearchParams(req.url?.split('?')[1])
    const requested = query.get('operator') ?? DEFAULT_OPERATOR
    const operator = OPERATOR_CODES.find((code) => code === requested)
    if (!operator) return ws.close(1008, 'Unknown operator')

    const unsubscribe = feeds.subscribe(ws, operator)
    ws.on('pong', () => waiting.delete(ws))
    ws.once('close', () => {
      waiting.delete(ws)
      unsubscribe()
    })

    let windowStart = Date.now()
    let count = 0
    ws.on('message', (data, binary) => {
      if (ws.readyState !== ws.OPEN) return
      const now = Date.now()
      if (now - windowStart >= 1000) {
        windowStart = now
        count = 0
      }
      if (++count > 10 || ws.bufferedAmount > 2_000_000) {
        return ws.close(1008, 'Too many requests')
      }
      if (binary) return ws.close(1003, 'Expected JSON text')

      let msg: unknown
      try {
        msg = JSON.parse(data.toString())
      } catch {
        return
      }
      if (!msg || typeof msg !== 'object' || !('type' in msg) ||
          msg.type !== 'getStops' || !('tripId' in msg)) return
      const { tripId } = msg
      if (typeof tripId !== 'string' || !tripId || tripId.length > 128) return

      try {
        const stops = getTripStops(tripId)
        ws.send(JSON.stringify({ type: 'stops', tripId, stops }))
      } catch (error) {
        console.error('Stop lookup failed:', (error as Error).message)
        ws.close(1011, 'Stops unavailable')
      }
    })
  })
}
