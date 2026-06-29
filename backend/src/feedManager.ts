// Manages one poller per *active* operator. A poller starts when the first
// client subscribes to that operator and stops when the last one leaves.
// Each poll fetches → enriches with static data → broadcasts to that operator's
// subscribers only.

import type { WebSocket } from 'ws'
import { POLL_MS } from './config.ts'
import { fetchVehicles } from './feed.ts'
import { lookup } from './static/staticData.ts'
import type { Vehicle } from './types.ts'

type Feed = {
  vehicles: Map<string, Vehicle>
  subscribers: Set<WebSocket>
  timer: ReturnType<typeof setInterval>
}

const feeds = new Map<string, Feed>()

function snapshot(operator: string, feed: Feed): string {
  return JSON.stringify({
    type: 'vehicles',
    operator,
    vehicles: [...feed.vehicles.values()],
  })
}

async function poll(operator: string, feed: Feed): Promise<void> {
  try {
    const raw = await fetchVehicles(operator)
    // Rebuild from scratch each poll so vehicles that went offline disappear.
    feed.vehicles.clear()
    for (const v of raw) {
      feed.vehicles.set(v.id, { ...v, ...lookup(v.tripId, v.routeId) })
    }
    const message = snapshot(operator, feed)
    for (const ws of feed.subscribers) {
      if (ws.readyState === ws.OPEN) ws.send(message)
    }
  } catch (err) {
    console.error(`poll ${operator} failed:`, (err as Error).message)
  }
}

/** Attach a client to an operator, starting that operator's poller if needed. */
export function subscribe(ws: WebSocket, operator: string): void {
  let feed = feeds.get(operator)
  if (!feed) {
    feed = {
      vehicles: new Map(),
      subscribers: new Set(),
      timer: setInterval(() => poll(operator, feed!), POLL_MS),
    }
    feeds.set(operator, feed)
    poll(operator, feed) // fetch immediately, don't wait POLL_MS
    console.log(`▶ started polling ${operator}`)
  }
  feed.subscribers.add(ws)
  // If we already have data, send it right away so the map isn't empty.
  if (feed.vehicles.size) ws.send(snapshot(operator, feed))
}

/** Detach a client; stop polling an operator once nobody's watching it. */
export function unsubscribe(ws: WebSocket): void {
  for (const [operator, feed] of feeds) {
    if (feed.subscribers.delete(ws) && feed.subscribers.size === 0) {
      clearInterval(feed.timer)
      feeds.delete(operator)
      console.log(`⏹ stopped polling ${operator} (no subscribers)`)
    }
  }
}
