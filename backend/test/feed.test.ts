import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import Gtfs from 'gtfs-realtime-bindings'
import type { WebSocket } from 'ws'
import { createBudget } from '../src/budget.ts'

process.env.TRAFIKLAB_KEY = 'test'
const { createFeedManager } = await import('../src/feedManager.ts')
const { fetchTripProgress, fetchVehicles } = await import('../src/feed.ts')
const { FeedMessage } = Gtfs.transit_realtime

function response(entity: Gtfs.transit_realtime.IFeedEntity[]) {
  const header = { gtfsRealtimeVersion: '2.0', timestamp: 1700000000 }
  return new Response(Uint8Array.from(FeedMessage.encode({ header, entity }).finish()))
}

test('absent speed differs from zero and source timestamps survive decoding', async t => {
  t.mock.method(globalThis, 'fetch', async () => response([
    { id: 'a', vehicle: { vehicle: { id: 'a' }, timestamp: 1699999990,
      trip: { startDate: '20231114' }, position: { latitude: 59, longitude: 13 } } },
    { id: 'b', vehicle: { vehicle: { id: 'b' },
      position: { latitude: 59, longitude: 13, speed: 0 } } },
  ]))
  const { vehicles, updatedAt } = await fetchVehicles('varm', new AbortController().signal)
  assert.equal(updatedAt, 1700000000000)
  assert.equal(vehicles[0].reportedAt, 1699999990000)
  assert.equal(vehicles[0].serviceDate, '20231114')
  assert.equal(vehicles[0].tripId, null)
  assert.equal(vehicles[0].routeId, null)
  assert.equal(vehicles[0].speed, null)
  assert.equal(vehicles[1].speed, 0)
})

test('skip past stops, keep a dwelling stop, and distinguish missing delay from zero', async t => {
  const now = Math.floor(Date.now() / 1000)
  t.mock.method(globalThis, 'fetch', async () => response([
    { id: 'a', tripUpdate: { trip: { tripId: 'a' }, stopTimeUpdate: [
      { stopSequence: 4, departure: { time: now - 60, delay: 120 } },
      { stopSequence: 6, arrival: { time: now - 10 }, departure: { time: now + 30, delay: 0 } },
      { stopSequence: 7, arrival: { time: now + 300 } },
    ] } },
    { id: 'b', tripUpdate: { trip: { tripId: 'b' }, stopTimeUpdate: [
      { stopSequence: 9, arrival: { time: now + 300 } },
    ] } },
  ]))
  const { progress } = await fetchTripProgress('varm', new AbortController().signal)
  assert.deepEqual(progress.get('a'), { nextStopSeq: 6, delay: 0 })
  assert.deepEqual(progress.get('b'), { nextStopSeq: 9, delay: null })
})

test('the rolling minute and monthly budgets apply independently', () => {
  const reserve = createBudget(':memory:', 2, 3)
  const start = Date.UTC(2026, 0, 31, 23, 58)
  assert.equal(reserve(start), null)
  assert.equal(reserve(start + 1500), null)
  assert.equal(reserve(start + 59999), 'minute')
  assert.equal(reserve(start + 60000), null)
  assert.equal(reserve(start + 90000), 'month')
  assert.equal(reserve(start + 120000), null)
})

function viewer() {
  const sent: string[] = []
  const ws = { readyState: 1, OPEN: 1, send: (msg: string) => sent.push(msg) }
  return { ws: ws as unknown as WebSocket, sent }
}

test('viewers share requests and the last unsubscribe aborts outstanding work', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const requests: AbortSignal[] = []
  t.mock.method(globalThis, 'fetch', (_url: string, { signal }: RequestInit) => {
    requests.push(signal!)
    return new Promise((_resolve, reject) => {
      signal!.addEventListener('abort', () => reject(signal!.reason))
    })
  })
  const feeds = createFeedManager(() => null)
  const leaveA = feeds.subscribe(viewer().ws, 'varm')
  const leaveB = feeds.subscribe(viewer().ws, 'varm')
  t.mock.timers.tick(5000)
  assert.equal(requests.length, 2)
  leaveA()
  assert.ok(requests.every(s => !s.aborted))
  leaveB()
  assert.ok(requests.every(s => s.aborted))
  await setImmediate()
  t.mock.timers.tick(60000)
  assert.equal(requests.length, 2)
})

test('a failed position request backs off and a new viewer receives the recovered snapshot', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('VehiclePositions') && ++calls === 1) return new Response(null, { status: 503 })
    return response([])
  })
  const feeds = createFeedManager(() => null)
  const a = viewer()
  const b = viewer()
  const leaveA = feeds.subscribe(a.ws, 'varm')
  await setImmediate()
  t.mock.timers.tick(5999)
  assert.equal(calls, 1)
  t.mock.timers.tick(1)
  await setImmediate()
  assert.equal(calls, 2)
  const leaveB = feeds.subscribe(b.ws, 'varm')
  assert.equal(JSON.parse(b.sent[0]).updatedAt, 1700000000000)
  assert.deepEqual(a.sent, b.sent)
  leaveA()
  leaveB()
})

test('a depleted budget pauses the feed without making upstream calls', t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => response([]))
  const feeds = createFeedManager(() => 'month')
  const a = viewer()
  const b = viewer()
  const leaveA = feeds.subscribe(a.ws, 'varm')
  const leaveB = feeds.subscribe(b.ws, 'varm')
  leaveA()
  leaveB()
  assert.equal(fetch.mock.callCount(), 0)
  assert.deepEqual(JSON.parse(a.sent[0]), { type: 'limited', limit: 'month' })
  assert.deepEqual(a.sent, b.sent)
})
