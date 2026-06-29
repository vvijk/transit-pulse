# Transit Pulse 🚌

A real-time visualization of live bus positions across Sweden, rendered with WebGL in the browser.

---

## 🎯 Project Goals (Learning)

- [ ] Learn **Vue.js** (Composition API, reactivity, components)
- [ ] Learn **WebGL rendering** via MapLibre GL JS or Deck.gl
- [ ] Learn **WebSocket** real-time communication
- [ ] Learn **GTFS-Realtime** protocol (protobuf decoding)
- [ ] Learn **GPU-based map rendering** and smart culling
- [ ] Learn **animation interpolation** (lerp, dead-reckoning)

---

## 🏗️ Project Structure

```
transit-pulse/
├── backend/
│   ├── src/
│   │   ├── index.ts              # Entry point, starts server + WS
│   │   ├── feeds/
│   │   │   ├── fetcher.ts        # Polls GTFS-RT feeds on interval
│   │   │   ├── decoder.ts        # Protobuf → JS objects
│   │   │   └── registry.ts      # Manages all regional feed configs
│   │   ├── vehicles/
│   │   │   ├── store.ts          # In-memory vehicle state (Map<id, position>)
│   │   │   └── delta.ts          # Computes delta between updates
│   │   ├── ws/
│   │   │   ├── server.ts         # WebSocket server setup
│   │   │   └── protocol.ts       # Message format definitions
│   │   └── utils/
│   │       └── bbox.ts           # Bounding box / viewport filtering
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/
│   ├── src/
│   │   ├── App.vue
│   │   ├── main.ts
│   │   ├── composables/
│   │   │   ├── useWebSocket.ts   # WS connection + reconnection logic
│   │   │   ├── useVehicles.ts    # Vehicle state management
│   │   │   └── useViewport.ts    # Track map bbox, send to backend
│   │   ├── components/
│   │   │   ├── MapView.vue       # MapLibre GL JS wrapper
│   │   │   ├── VehicleLayer.vue  # WebGL vehicle rendering layer
│   │   │   ├── StatsPanel.vue    # Active bus count, FPS counter
│   │   │   └── ZoomControls.vue
│   │   ├── layers/
│   │   │   ├── vehicleLayer.ts   # Deck.gl or MapLibre custom layer
│   │   │   └── interpolation.ts  # Lerp/animation logic
│   │   └── workers/
│   │       └── decode.worker.ts  # Web Worker for binary decoding
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   └── tsconfig.json
│
└── README.md
```

---

## 🔧 Tech Stack

### Backend: Node.js + TypeScript

**Why Node over C#?**

Both are viable! Here's the comparison:

| Factor | Node.js | C# (ASP.NET Core + SignalR) |
|--------|---------|----------------------------|
| WebSocket support | Native `ws` lib, lightweight | SignalR is powerful but heavier |
| Protobuf decoding | `protobufjs` — great ecosystem | `Google.Protobuf` — also great |
| Real-time streaming | Natural fit (event loop) | Works fine, more boilerplate |
| Memory (10k vehicles) | ~50-100MB | ~30-80MB (slightly better) |
| Your familiarity | ✅ Strong | ❓ Learning curve |
| Deployment | Simple (single process) | Simple (Kestrel) |

**Verdict**: For a learning project where you also want to learn Vue, stick with **Node.js**. 
Adding C# on top of Vue + WebGL + GTFS is too many unknowns at once. 
C# would be a great choice if you already knew the frontend stack.

**Key packages:**
- `ws` — WebSocket server
- `protobufjs` — decode GTFS-RT protobuf feeds
- `node-cron` or `setInterval` — periodic feed polling
- `tsx` — run TypeScript directly during dev

### Frontend: Vue 3 + Vite + MapLibre GL JS

**Key packages:**
- `vue` (3.x, Composition API)
- `maplibre-gl` — open-source WebGL map renderer
- `@deck.gl/core` + `@deck.gl/layers` — (alternative) GPU-accelerated data layers
- `vite` — build tool

---

## 📡 Data Source: Trafiklab

**Website**: https://www.trafiklab.se/

You need to register and get API keys for:

1. **GTFS Regional Realtime** — covers most of Sweden's regional transit
2. **GTFS Sweden Static** — route/stop data for context

### What is GTFS-Realtime?

- A Google-defined standard for real-time transit data
- Uses **Protocol Buffers** (binary format, not JSON)
- Contains `VehiclePosition` entities with: `vehicle_id`, `latitude`, `longitude`, `bearing`, `speed`, `timestamp`, `route_id`, `trip_id`
- Feeds are polled (HTTP GET), typically updated every 5-30 seconds

### Feed structure (simplified):
```
FeedMessage
  └── FeedEntity[]
        ├── id: "unique-vehicle-id"
        └── vehicle: VehiclePosition
              ├── position: { latitude, longitude, bearing, speed }
              ├── vehicle: { id, label }
              ├── trip: { trip_id, route_id }
              └── timestamp: unix seconds
```

### What to learn:
- [ ] Read the GTFS-RT spec: https://gtfs.org/realtime/
- [ ] Understand Protocol Buffers: https://protobuf.dev/
- [ ] Browse Trafiklab's API docs and apply for keys
- [ ] Understand the `.proto` file that defines the schema

---

## 🌐 WebSocket Communication

### Why WebSocket over polling?

With 10,000+ vehicles updating every 5s, HTTP polling from the browser would be:
- High overhead (headers, connection setup per request)
- Hard to stream partial/delta updates

WebSocket gives you a persistent connection where the server pushes updates.

### Protocol Design

```
Client → Server:
  { type: "subscribe", bbox: [west, south, east, north] }
  { type: "viewport", bbox: [west, south, east, north] }

Server → Client (binary):
  Float32Array: [id, lng, lat, bearing, id, lng, lat, bearing, ...]
  (packed binary = much smaller than JSON)
```

### What to learn:
- [ ] WebSocket basics (upgrade handshake, frames, ping/pong)
- [ ] Binary WebSocket messages (ArrayBuffer, Float32Array)
- [ ] Reconnection strategies (exponential backoff)
- [ ] How to send bounding box updates on map pan/zoom

---

## 🎨 WebGL Rendering (The Core Challenge)

### Why WebGL?

Regular DOM/SVG markers create one HTML element per bus. At 10,000 buses:
- DOM thrashes, reflows cascade, FPS drops to single digits
- Each marker triggers layout/paint — the browser can't batch them

WebGL renders on the **GPU**. You send a buffer of positions and the GPU draws them all in one draw call. 10,000 or 50,000 points — same performance.

### Option A: MapLibre GL JS (Recommended to start)

MapLibre already renders the map tiles via WebGL. You can add vehicles as a **GeoJSON source** with a **symbol layer**:

```js
// Add source (updated every frame)
map.addSource('vehicles', {
  type: 'geojson',
  data: { type: 'FeatureCollection', features: [] }
});

// Add layer (renders as icons on GPU)
map.addLayer({
  id: 'vehicles',
  type: 'symbol',  // or 'circle' for dots
  source: 'vehicles',
  layout: {
    'icon-image': 'bus-icon',
    'icon-rotate': ['get', 'bearing'],
    'icon-size': 0.5
  }
});

// Update positions each frame
map.getSource('vehicles').setData(newGeoJSON);
```

**Capacity**: ~5,000-15,000 vehicles before GeoJSON serialization becomes the bottleneck.

### Option B: Deck.gl (Higher ceiling)

Deck.gl sits on top of MapLibre and provides layers optimized for massive datasets:

```js
import { IconLayer } from '@deck.gl/layers';

new IconLayer({
  id: 'buses',
  data: vehicles,          // array of {position: [lng, lat], bearing}
  getPosition: d => d.position,
  getAngle: d => d.bearing,
  getIcon: () => 'bus',
  updateTriggers: { getPosition: frameCount }
});
```

**Capacity**: 50,000-100,000+ vehicles. Uses instanced rendering internally.

### Option C: Raw WebGL Custom Layer (Advanced)

Write your own vertex/fragment shaders. Maximum control, maximum learning, maximum pain.
Save this for later or if you want to go deep on graphics programming.

### Recommended path:
1. **Start with MapLibre + circle layer** (simplest, get it working)
2. **Graduate to MapLibre + symbol layer** (bus icons with rotation)
3. **Move to Deck.gl** if you hit performance walls
4. **Optionally** write a custom WebGL layer for ultimate understanding

### What to learn:
- [ ] MapLibre GL JS basics: https://maplibre.org/maplibre-gl-js/docs/
- [ ] How WebGL works conceptually (vertices, shaders, draw calls, instancing)
- [ ] GeoJSON format
- [ ] Deck.gl layer lifecycle: https://deck.gl/docs
- [ ] What "instanced rendering" means and why it's fast

---

## 🎬 Animation & Interpolation

### The Problem

GTFS-RT feeds update every 5-30 seconds. Without interpolation, buses would "teleport" between positions. You want smooth movement.

### Solution: Linear Interpolation (Lerp)

```ts
// On each new update from server:
vehicle.previousPos = vehicle.currentPos;
vehicle.currentPos = newPosition;
vehicle.updateTime = Date.now();

// On each animation frame (60fps):
function animate() {
  const elapsed = Date.now() - vehicle.updateTime;
  const t = Math.min(elapsed / UPDATE_INTERVAL, 1.0); // 0 → 1

  const displayLng = lerp(vehicle.previousPos.lng, vehicle.currentPos.lng, t);
  const displayLat = lerp(vehicle.previousPos.lat, vehicle.currentPos.lat, t);

  requestAnimationFrame(animate);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
```

### Advanced: Dead Reckoning (Extrapolation)

When `t > 1.0` (no new update yet), predict position based on bearing + speed:

```ts
if (t > 1.0) {
  // Extrapolate using last known speed and bearing
  const overTime = (elapsed - UPDATE_INTERVAL) / 1000; // seconds past
  const distance = vehicle.speed * overTime; // meters
  displayPos = moveAlongBearing(vehicle.currentPos, vehicle.bearing, distance);
}
```

### What to learn:
- [ ] `requestAnimationFrame` loop pattern
- [ ] Linear interpolation (lerp) and easing functions
- [ ] Coordinate math (haversine, bearing-based movement)
- [ ] How to manage animation state separately from data state

---

## 🧠 Smart Culling & Performance

### Viewport Filtering (Server-side)

Only send vehicles the client can actually see:

```ts
// Client sends bbox on every pan/zoom (debounced)
socket.send(JSON.stringify({
  type: 'viewport',
  bbox: map.getBounds().toArray() // [[west, south], [east, north]]
}));

// Server filters before sending
const visible = vehicles.filter(v =>
  v.lng >= bbox.west && v.lng <= bbox.east &&
  v.lat >= bbox.south && v.lat <= bbox.north
);
```

### Zoom-Based Detail Levels

| Zoom Level | What to show |
|------------|-------------|
| 1-6 (country) | Heatmap or cluster counts |
| 7-10 (region) | Small dots, no labels |
| 11-14 (city) | Bus icons with bearing rotation |
| 15+ (street) | Icons + route labels + speed |

### Delta Compression

Don't resend vehicles that haven't moved:

```ts
// Server-side
const delta = [];
for (const [id, vehicle] of currentState) {
  const prev = lastSentState.get(id);
  if (!prev || hasMoved(prev, vehicle)) {
    delta.push(vehicle);
  }
}
// Only send delta array
```

### Client-side Performance Tips

- Use a **Web Worker** to decode binary messages off the main thread
- **Batch GeoJSON updates** — don't call setData() more than once per frame
- Use `requestAnimationFrame` to throttle rendering to display refresh rate
- **Object pooling** — reuse vehicle objects instead of creating/GC'ing them

### What to learn:
- [ ] Spatial indexing concepts (R-tree, quadtree) — useful if you self-index
- [ ] Web Workers and `postMessage` / `Transferable` objects
- [ ] Debouncing and throttling patterns
- [ ] How MapLibre handles tile culling internally (for inspiration)

---

## 📋 Build Order (Suggested Phases)

### Phase 1: Static Map + Vue Setup
- Set up Vue 3 + Vite project
- Integrate MapLibre GL JS
- Display a map of Sweden
- Add a basic component structure
- **Learn**: Vue Composition API, MapLibre basics

### Phase 2: Backend + Single Feed
- Set up Node.js + TypeScript backend
- Fetch ONE GTFS-RT feed (e.g., SL Stockholm)
- Decode protobuf, log vehicle positions
- **Learn**: Protobuf, GTFS-RT format, Trafiklab API

### Phase 3: WebSocket Bridge
- Add WebSocket server to backend
- Connect Vue frontend to WS
- Display vehicles as static dots on map (circle layer)
- Update every poll cycle (no animation yet)
- **Learn**: WebSocket protocol, real-time data flow

### Phase 4: Animation
- Implement lerp interpolation
- Animate vehicles smoothly between updates
- Add bearing rotation to icons
- **Learn**: requestAnimationFrame, interpolation math

### Phase 5: Scale Up
- Add all regional feeds
- Implement viewport filtering
- Implement delta compression
- Move decode to Web Worker
- **Learn**: Binary protocols, Workers, performance profiling

### Phase 6: Polish
- Zoom-based detail levels (clusters ↔ icons)
- Click vehicle → show route info
- Stats panel (vehicle count, FPS, data rate)
- Dark mode map style
- **Learn**: Deck.gl (if needed), UX for data-dense maps

---

## 📚 Key Resources

### Vue.js
- Official docs: https://vuejs.org/guide/introduction.html
- Composition API deep-dive: https://vuejs.org/guide/extras/composition-api-faq.html
- VueUse (utility composables): https://vueuse.org/

### MapLibre GL JS
- Getting started: https://maplibre.org/maplibre-gl-js/docs/
- Examples gallery: https://maplibre.org/maplibre-gl-js/docs/examples/
- Custom layers: https://maplibre.org/maplibre-gl-js/docs/API/classes/CustomLayerInterface/

### Deck.gl
- Getting started: https://deck.gl/docs/get-started
- IconLayer: https://deck.gl/docs/api-reference/layers/icon-layer
- Using with Vue: search "deck.gl vue 3" — community wrappers exist

### GTFS-Realtime
- Spec: https://gtfs.org/realtime/
- Proto file: https://github.com/google/transit/blob/master/gtfs-realtime/proto/gtfs-realtime.proto
- Trafiklab: https://www.trafiklab.se/

### WebGL Concepts
- WebGL Fundamentals: https://webglfundamentals.org/
- The Book of Shaders: https://thebookofshaders.com/
- (You don't need to master raw WebGL — MapLibre/Deck.gl abstract it — but understanding helps)

### Performance
- Chrome DevTools Performance tab
- `requestAnimationFrame` patterns
- Web Workers: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API

---

## 💡 Tips

- **Don't optimize early** — get it working with 100 buses first, then scale
- **Profile before guessing** — use Chrome DevTools to find actual bottlenecks
- **GTFS-RT feeds can be flaky** — build retry logic from day one
- **Free map tiles**: use MapTiler free tier or OpenFreeMap for development
- **Start with Stockholm** — SL's feed is well-documented and reliable
- **Have fun** — this is a project where you'll literally see progress moving on a map 🗺️
