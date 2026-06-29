// Connects to the backend WebSocket for a given operator and exposes a reactive
// list of vehicles + the connection status. Reconnects when the operator changes,
// and automatically retries (with exponential backoff) if the link drops.

import { ref, watch, onUnmounted, type Ref } from 'vue'
import type { Vehicle } from '../types'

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
const WS_URL = resolveWsUrl()

const BASE_BACKOFF_MS = 500 // first retry delay
const MAX_BACKOFF_MS = 15000 // ceiling so we don't back off forever

export function useVehicles(operator: Ref<string>) {
  const vehicles = ref<Vehicle[]>([])
  const status = ref<ConnectionStatus>('connecting')

  let ws: WebSocket | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let attempt = 0 // consecutive failures since the last successful open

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

    const sock = new WebSocket(`${WS_URL}?operator=${operator.value}`)
    ws = sock

    sock.onopen = () => {
      attempt = 0 // a clean connection resets the backoff
      status.value = 'open'
    }
    sock.onmessage = (event) => {
      const msg = JSON.parse(event.data)
      if (msg.type === 'vehicles') vehicles.value = msg.vehicles
    }
    sock.onerror = () => console.error('WebSocket error — is the backend reachable?')
    sock.onclose = () => {
      // Only reached for genuine drops: teardown() nulls this handler first.
      status.value = 'closed'
      scheduleReconnect()
    }
  }

  // Switching region: clear the old buses and reset backoff, then reconnect.
  function switchOperator() {
    vehicles.value = []
    attempt = 0
    connect()
  }

  connect()
  watch(operator, switchOperator)
  onUnmounted(teardown)

  return { vehicles, status }
}
