// Knows how to turn the GTFS-RT feed into a list of Vehicles.
// It does NOT know about the store, polling, or the browser.

import GtfsRealtimeBindings from 'gtfs-realtime-bindings'
import { vehiclePositionsUrl, tripUpdatesUrl } from './config.ts'
import type { RawVehicle, TripProgress } from './types.ts'

/** Fetch one operator's feed, decode it, and return the vehicles it contains. */
export async function fetchVehicles(operator: string): Promise<RawVehicle[]> {
  const res = await fetch(vehiclePositionsUrl(operator))
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)

  const buffer = new Uint8Array(await res.arrayBuffer())
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(buffer)

  const result: RawVehicle[] = []
  for (const entity of feed.entity) {
    const v = entity.vehicle
    const id = v?.vehicle?.id
    const pos = v?.position
    if (!id || !pos) continue // skip incomplete entries

    result.push({
      id,
      lat: pos.latitude,
      lng: pos.longitude,
      bearing: pos.bearing ?? 0,
      // Feed gives m/s; convert to km/h. null if not published.
      speed: pos.speed != null ? pos.speed * 3.6 : null,
      tripId: v?.trip?.tripId ?? null,
      routeId: v?.trip?.routeId ?? null,
    })
  }
  return result
}

type StopTimeUpdate =
  GtfsRealtimeBindings.transit_realtime.TripUpdate.IStopTimeUpdate

// protobufjs puts field *defaults* on the prototype, so an absent field still
// reads as 0 — check it's actually on the wire (own property) before trusting
// it. Keeps "no data" ≠ "on time" / "stop 0".
const onWire = (obj: object, field: string): boolean =>
  Object.prototype.hasOwnProperty.call(obj, field)

// The delay on a stop-time update, preferring departure over arrival.
function stopDelay(stu: StopTimeUpdate | undefined): number | null {
  for (const event of [stu?.departure, stu?.arrival]) {
    if (event && onWire(event, 'delay')) return event.delay ?? null
  }
  return null
}

// The predicted time (unix seconds) of a stop-time update, preferring
// departure — while dwelling at a stop the arrival is past but the departure
// is still ahead, and it's the departure that makes the stop "not done yet".
function stopTime(stu: StopTimeUpdate): number | null {
  for (const event of [stu.departure, stu.arrival]) {
    if (event && onWire(event, 'time') && event.time != null) {
      return Number(event.time)
    }
  }
  return null
}

// Index of the stop the vehicle will serve *next*. The feeds keep ~10 min of
// already-served stops at the front of the list (measured: 95% of trips have
// stopTimeUpdate[0] in the past), so "next" is the first one whose predicted
// time is still ahead of now. All in the past → the last one (trip finishing);
// no usable times at all → the first, the best remaining guess.
function nextStopIndex(stus: StopTimeUpdate[], nowSec: number): number {
  let lastTimed = -1
  for (let i = 0; i < stus.length; i++) {
    const t = stopTime(stus[i])
    if (t == null) continue
    if (t >= nowSec) return i
    lastTimed = i
  }
  return lastTimed >= 0 ? lastTimed : 0
}

/**
 * Fetch one operator's TripUpdates feed and return each trip's live progress:
 * how late it's running right now and the stop it will serve next.
 */
export async function fetchTripProgress(
  operator: string,
): Promise<Map<string, TripProgress>> {
  const res = await fetch(tripUpdatesUrl(operator))
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)

  const buffer = new Uint8Array(await res.arrayBuffer())
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(buffer)
  const nowSec = Date.now() / 1000

  const progress = new Map<string, TripProgress>()
  for (const entity of feed.entity) {
    const tripId = entity.tripUpdate?.trip?.tripId
    const stus = entity.tripUpdate?.stopTimeUpdate
    if (!tripId || !stus?.length) continue

    const idx = nextStopIndex(stus, nowSec)
    const stu = stus[idx]
    const nextStopSeq =
      onWire(stu, 'stopSequence') ? (stu.stopSequence ?? null) : null
    // Delay of the next stop; if that one doesn't carry a delay, fall back to
    // the most recent earlier stop that does (still fresher than stops[0]).
    let delay: number | null = null
    for (let i = idx; i >= 0 && delay == null; i--) delay = stopDelay(stus[i])

    if (delay != null || nextStopSeq != null) {
      progress.set(tripId, { delay, nextStopSeq })
    }
  }
  return progress
}
