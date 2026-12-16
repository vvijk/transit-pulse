// Connects to the backend WebSocket for a given operator and exposes a reactive
// list of vehicles + the connection status. Reconnects when the operator changes,
// and automatically retries (with exponential backoff) if the link drops.

import { ref, watch, onUnmounted, type Ref } from 'vue'
import type { Vehicle, TripStop } from '../types'

export type ConnectionStatus = 'connecting' | 'open' | 'closed'

// Where to reach the backend:
//  1. An explicit VITE_WS_URL build-time override always wins.
//  2. Served over HTTPS (production behind Caddy) → talk wss:// to the same host
//     on /ws, so the build is domain-agnostic (no rebuild when the domain changes).
//  3. Otherwise local dev → the plain ws:// dev server.
function resolveWsUrl(): string {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL
  if (location.protocol === 'https:') return `wss://${location.host}/ws`
  return 'ws://localhost:8080'
}

const BASE_BACKOFF_MS = 500 // first retry delay
const MAX_BACKOFF_MS = 15000 // ceiling so we don't back off forever

export function useVehicles(operator: Ref<string>, url = resolveWsUrl()) {
  const hasSnapshot = ref(false)
  const limited = ref(false)
  const vehicles = ref<Vehicle[]>([])
  const status = ref<ConnectionStatus>('connecting')
  const lastUpdatedAt = ref<number | null>(null)
  // Stops for the currently selected vehicle's trip (filled on demand).
  const stops = ref<TripStop[]>([])

  let ws: WebSocket | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let attempt = 0 // retries since the last snapshot
  let stopsTripId: string | null = null // which trip `stops` is for, or awaiting

  // Drop the current socket without triggering a reconnect. Detaching the
  // handlers first means its 'close' won't flip our status or schedule a retry.
  function teardown() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    if (ws) {
      ws.onopen = ws.onclose = ws.onerror = ws.onmessage = null
      ws.close()
      ws = null
    }
  }

  // After an *unexpected* drop, wait a bit (longer each time) and reconnect.
  function scheduleReconnect() {
    const delay = Math.min(BASE_BACKOFF_MS * 2 ** attempt, MAX_BACKOFF_MS)
    attempt++
    reconnectTimer = setTimeout(connect, delay)
  }

  function connect() {
    teardown() // clear any previous socket/timer first
    status.value = 'connecting'

    const sock = new WebSocket(`${url}?operator=${operator.value}`)
    ws = sock

    sock.onopen = () => {
      status.value = 'open'
      // Re-request the open selection's stops so it survives a reconnect.
      if (stopsTripId)
        sock.send(JSON.stringify({ type: 'getStops', tripId: stopsTripId }))
    }
    sock.onmessage = (event) => {
      const msg = JSON.parse(event.data)
      if (msg.type === 'limited') {
        limited.value = true
      } else if (msg.type === 'vehicles') {
        attempt = 0
        hasSnapshot.value = true
        limited.value = false
        vehicles.value = msg.vehicles
        lastUpdatedAt.value = msg.updatedAt ?? null
      }
      // Ignore a stale reply if the selection moved on while it was in flight.
      else if (msg.type === 'stops' && msg.tripId === stopsTripId) {
        stops.value = msg.stops
      }
    }
    sock.onerror = () =>
      console.error('WebSocket error — is the backend reachable?')
    sock.onclose = () => {
      // Only reached for genuine drops: teardown() nulls this handler first.
      status.value = 'closed'
      scheduleReconnect()
    }
  }

  // Ask the backend for a trip's stop list (or clear, with a null tripId).
  // The matching reply lands in `stops` via onmessage above.
  function requestStops(tripId: string | null) {
    if (tripId !== stopsTripId) stops.value = []
    stopsTripId = tripId
    if (!tripId) {
      stops.value = []
      return
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'getStops', tripId }))
    }
  }

  // Switching region: clear the old buses + selection and reset backoff.
  function switchOperator() {
    vehicles.value = []
    hasSnapshot.value = false
    limited.value = false
    lastUpdatedAt.value = null
    requestStops(null)
    attempt = 0
    connect()
  }

  connect()
  watch(operator, switchOperator)
  onUnmounted(teardown)

  return { vehicles, status, stops, requestStops, lastUpdatedAt, limited, hasSnapshot }
}
