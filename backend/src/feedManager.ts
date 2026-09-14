// Manages one poller per *active* operator. A poller starts when the first
// client subscribes to that operator and stops when the last one leaves.
// Each poll fetches → enriches with static data → broadcasts to that operator's
// subscribers only.

import type { WebSocket } from 'ws'
import { POLL_MS, DELAY_POLL_MS } from './config.ts'
import { fetchVehicles, fetchTripProgress } from './feed.ts'
import { lookup } from './static/staticData.ts'
import type { TripProgress, Vehicle } from './types.ts'

type Feed = {
  updatedAt: number | null
  vehicles: Map<string, Vehicle>
  progress: Map<string, TripProgress> // tripId → delay + next stop, from TripUpdates
  subscribers: Set<WebSocket>
  timer: ReturnType<typeof setInterval>
  delayTimer: ReturnType<typeof setInterval>
}

const feeds = new Map<string, Feed>()

function snapshot(operator: string, feed: Feed): string {
  return JSON.stringify({
    type: 'vehicles',
    operator,
    updatedAt: feed.updatedAt,
    vehicles: [...feed.vehicles.values()],
  })
}

async function poll(operator: string, feed: Feed): Promise<void> {
  try {
    const raw = await fetchVehicles(operator)
    // Rebuild from scratch each poll so vehicles that went offline disappear.
    feed.vehicles.clear()
    for (const v of raw) {
      const progress = v.tripId != null ? feed.progress.get(v.tripId) : undefined
      feed.vehicles.set(v.id, {
        ...v,
        ...lookup(v.tripId, v.routeId),
        delay: progress?.delay ?? null,
        nextStopSeq: progress?.nextStopSeq ?? null,
      })
    }
    feed.updatedAt = Date.now()
    const message = snapshot(operator, feed)
    for (const ws of feed.subscribers) {
      if (ws.readyState === ws.OPEN) ws.send(message)
    }
  } catch (err) {
    console.error(`poll ${operator} failed:`, (err as Error).message)
  }
}

// Refresh the trips' delay + next-stop info. No broadcast of its own — the next
// vehicle poll (≤ POLL_MS away) folds the fresh data into its snapshot.
async function pollDelays(operator: string, feed: Feed): Promise<void> {
  try {
    feed.progress = await fetchTripProgress(operator)
  } catch (err) {
    console.error(`delay poll ${operator} failed:`, (err as Error).message)
  }
}

/** Attach a client to an operator, starting that operator's poller if needed. */
export function subscribe(ws: WebSocket, operator: string): void {
  let feed = feeds.get(operator)
  if (!feed) {
    feed = {
      updatedAt: null,
      vehicles: new Map(),
      progress: new Map(),
      subscribers: new Set(),
      timer: setInterval(() => poll(operator, feed!), POLL_MS),
      delayTimer: setInterval(() => pollDelays(operator, feed!), DELAY_POLL_MS),
    }
    feeds.set(operator, feed)
    poll(operator, feed) // fetch immediately, don't wait POLL_MS
    pollDelays(operator, feed) // ditto; lands in the next snapshot
    console.log(`▶ started polling ${operator}`)
  }
  feed.subscribers.add(ws)
  // If we already have data, send it right away so the map isn't empty.
  if (feed.updatedAt !== null) ws.send(snapshot(operator, feed))
}

/** Detach a client; stop polling an operator once nobody's watching it. */
export function unsubscribe(ws: WebSocket): void {
  for (const [operator, feed] of feeds) {
    if (feed.subscribers.delete(ws) && feed.subscribers.size === 0) {
      clearInterval(feed.timer)
      clearInterval(feed.delayTimer)
      feeds.delete(operator)
      console.log(`⏹ stopped polling ${operator} (no subscribers)`)
    }
  }
}
