import GtfsRealtimeBindings from 'gtfs-realtime-bindings'

// Loads backend/.env into process.env (built into Node, no library needed).
process.loadEnvFile()

const KEY = process.env.TRAFIKLAB_KEY
const OPERATOR = 'varm' // Värmland

const url =
  `https://opendata.samtrafiken.se/gtfs-rt-sweden/${OPERATOR}` +
  `/VehiclePositionsSweden.pb?key=${KEY}`

// 1. Fetch the binary protobuf blob.
const res = await fetch(url)
if (!res.ok) {
  throw new Error(`Feed request failed: ${res.status} ${res.statusText}`)
}
const buffer = new Uint8Array(await res.arrayBuffer())

// 2. Decode the bytes using the GTFS-RT schema baked into the library.
const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(buffer)

// 3. Each "entity" is one vehicle. Look at what we got.
console.log(`Got ${feed.entity.length} vehicles`)

for (const entity of feed.entity.slice(0, 5)) {
  const v = entity.vehicle
  console.log({
    id: v?.vehicle?.id,
    lat: v?.position?.latitude,
    lng: v?.position?.longitude,
    bearing: v?.position?.bearing,
    speed: v?.position?.speed, // meters/second — optional, may be null
    tripId: v?.trip?.tripId, // join key — must be present for the static join
    routeId: v?.trip?.routeId, // join key
  })
}
