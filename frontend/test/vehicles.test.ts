import test from 'node:test'
import assert from 'node:assert/strict'
import { createRenderer, nextTick, ref } from 'vue'
import { scheduledStopIndex } from '../src/schedule.ts'
import { useVehicles } from '../src/composables/useVehicles.ts'

test('Stockholm service days continue past midnight, even for viewers abroad', () => {
  const stops = ['23:50:00', '24:10:00', '24:30:00'].map(departure => ({ departure }))
  const now = Date.parse('2026-07-14T22:15:00Z') // July 15, 00:15 in Sweden
  assert.equal(scheduledStopIndex(stops, '20260714', now), 2)
  assert.equal(scheduledStopIndex(stops, null, now), 2)
  assert.equal(scheduledStopIndex(stops, '20260715', now), 0)
  assert.equal(scheduledStopIndex(stops, '20260714', now + 3600000), -1)
})

test('reconnect restores the selection, region change and unmount discard it', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const sockets: FakeSocket[] = []
  class FakeSocket {
    static OPEN = 1
    readyState = 1
    sent: string[] = []
    url: string
    onopen?: () => void
    onclose?: () => void
    onmessage?: (event: { data: string }) => void
    constructor(url: string) {
      this.url = url
      sockets.push(this)
    }
    send(text: string) { this.sent.push(text) }
    close() { this.onclose?.() }
    receive(msg: object) { this.onmessage?.({ data: JSON.stringify(msg) }) }
  }
  const original = globalThis.WebSocket
  t.after(() => { globalThis.WebSocket = original })
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket
  const operator = ref('varm')
  let state!: ReturnType<typeof useVehicles>
  // Mount the composable with Vue's lifecycle and no browser DOM.
  const renderer = createRenderer({
    createComment: () => ({}), insert() {}, remove() {}, parentNode: () => null,
    nextSibling: () => null, createText: () => ({}), createElement: () => ({}),
    setElementText() {}, setText() {}, patchProp() {},
  })
  const app = renderer.createApp({
    setup() {
      state = useVehicles(operator, 'ws://localhost')
      return () => null
    },
  })
  app.mount({})
  sockets[0].onopen!()
  state.requestStops('trip1')
  state.requestStops('trip2')
  sockets[0].receive({ type: 'stops', tripId: 'trip1', stops: [{ name: 'Old' }] })
  assert.deepEqual(state.stops.value, [])
  sockets[0].close()
  t.mock.timers.tick(500)
  sockets[1].onopen!()
  assert.deepEqual(JSON.parse(sockets[1].sent[0]), { type: 'getStops', tripId: 'trip2' })
  sockets[1].receive({ type: 'limited', limit: 'minute' })
  assert.equal(state.limited.value, true)
  sockets[1].receive({ type: 'vehicles', vehicles: [], updatedAt: null })
  assert.equal(state.limited.value, false)
  assert.equal(state.hasSnapshot.value, true)
  assert.equal(state.lastUpdatedAt.value, null)
  operator.value = 'sl'
  await nextTick()
  assert.equal(sockets[2].url, 'ws://localhost?operator=sl')
  sockets[2].onopen!()
  assert.deepEqual(sockets[2].sent, [])
  sockets[2].close()
  app.unmount()
  t.mock.timers.tick(30000)
  assert.equal(sockets.length, 3)
})
