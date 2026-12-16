import type { WebSocket } from 'ws'
import { POLL_MS, DELAY_POLL_MS } from './config.ts'
import { fetchVehicles, fetchTripProgress } from './feed.ts'
import { lookup } from './static/staticData.ts'
import type { TripProgress, Vehicle } from './types.ts'

type Feed = {
  subscribers: Set<WebSocket>
  controller: AbortController
  snapshot?: string
  delays?: { progress: Map<string, TripProgress>; updatedAt: number }
}

function send(ws: WebSocket, message: string) {
  if (ws.readyState !== ws.OPEN) return
  if (ws.bufferedAmount > 2_000_000) return ws.terminate()
  ws.send(message)
}

export function createFeedManager(reserve: () => string | null) {
  const feeds = new Map<string, Feed>()

  function start(operator: string, feed: Feed) {
    const { signal } = feed.controller
    function schedule(
      kind: 'positions' | 'delays',
      task: (signal: AbortSignal) => Promise<void>,
    ) {
      const interval = kind === 'positions' ? POLL_MS : DELAY_POLL_MS
      let timer: ReturnType<typeof setTimeout>
      let retry = interval
      signal.addEventListener('abort', () => clearTimeout(timer), { once: true })

      async function run() {
        const started = Date.now()
        let delay: number
        try {
          const limit = reserve()
          if (limit) {
            if (kind === 'positions') {
              feed.snapshot = JSON.stringify({ type: 'limited', limit })
              for (const ws of feed.subscribers) send(ws, feed.snapshot)
            }
            delay = limit === 'month' ? 60_000 : interval
          } else {
            await task(AbortSignal.any([signal, AbortSignal.timeout(10_000)]))
            retry = interval
            delay = Math.max(0, interval - (Date.now() - started))
          }
        } catch (error) {
          if (signal.aborted) return
          console.warn(`Feed ${operator} failed:`, (error as Error).message)
          delay = retry = Math.min(120_000, retry * 2)
        }
        if (!signal.aborted) timer = setTimeout(run, delay)
      }
      void run()
    }

    schedule('positions', async (request) => {
      const { vehicles, updatedAt } = await fetchVehicles(operator, request)
      const now = Date.now()
      const progress = feed.delays && now - feed.delays.updatedAt < 90_000
        ? feed.delays.progress
        : undefined
      const current = new Map<string, Vehicle>()
      for (const v of vehicles) {
        const trip = v.tripId ? progress?.get(v.tripId) : undefined
        current.set(v.id, {
          ...v,
          ...lookup(v.tripId, v.routeId),
          delay: trip?.delay ?? null,
          nextStopSeq: trip?.nextStopSeq ?? null,
        })
      }
      feed.snapshot = JSON.stringify({
        type: 'vehicles', operator, updatedAt, vehicles: [...current.values()],
      })
      for (const ws of feed.subscribers) send(ws, feed.snapshot)
    })

    schedule('delays', async (request) => {
      feed.delays = await fetchTripProgress(operator, request)
    })
  }

  function subscribe(ws: WebSocket, operator: string) {
    let feed = feeds.get(operator)
    if (!feed) {
      feed = { subscribers: new Set([ws]), controller: new AbortController() }
      feeds.set(operator, feed)
      start(operator, feed)
    } else {
      feed.subscribers.add(ws)
      if (feed.snapshot) send(ws, feed.snapshot)
    }
    return () => {
      if (feed.subscribers.delete(ws) && feed.subscribers.size === 0) {
        feed.controller.abort()
        feeds.delete(operator)
      }
    }
  }

  return { subscribe }
}
