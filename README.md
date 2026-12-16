# Transit Pulse

A live map of public transport in Sweden. Start in Karlstad or pick another region, then select a vehicle to see its route, delay and upcoming stops.

| Central Stockholm | Line 2 in Karlstad |
| --- | --- |
| [![Live vehicles around Gamla Stan, coloured by delay](docs/screenshots/stockholm.jpg)](docs/screenshots/stockholm.jpg) | [![Line 2 heading to Ilanda with Talludden highlighted as the next stop](docs/screenshots/karlstad-line-2.jpg)](docs/screenshots/karlstad-line-2.jpg) |

I started Transit Pulse to learn Vue and figure out how to make buses move smoothly between GPS updates.

Figuring out the next stop turned out to be trickier than I expected. The first stop in a trip update can be one the bus passed several minutes ago. Even checking arrival times can put you one stop ahead while the bus is still waiting for people to board.

That's why [the decoder](backend/src/feed.ts) looks for the first departure that's still ahead. It uses the arrival time when the departure is missing. If the feed has no stop sequence, the map falls back to the timetable and labels the estimate.

## How it works

- **One feed per active region.** The [Node.js backend](backend/src/feedManager.ts) polls Trafiklab for positions every 3 seconds and trip updates every 30 seconds. It sends the same snapshot to everyone watching that region over WebSockets. Both polls stop when the last viewer leaves.
- **Stop lists on demand.** Routes and trips stay in memory. The national timetable has a much larger file with one row per stop per trip, so I [stream it into SQLite](backend/src/static/buildStopsDb.ts) and look up a trip when someone selects a vehicle.
- **Movement between reports.** Vue passes each snapshot to [MapLibre](frontend/src/components/MapView.vue). If a new position arrives mid-animation, the [marker starts from its current screen position](frontend/src/map/animator.ts). The line between stops connects them directly and can cut across streets.

A grey marker means there's no delay estimate. Coverage depends on the operator. The feed timestamp and an individual vehicle's last reported position can differ.

## Run locally

Use Node.js 22.x (22.13 or later) or 26.x with npm. Get **GTFS Sweden 3** static and realtime keys from [Trafiklab](https://www.trafiklab.se/api/gtfs-datasets/gtfs-sweden/). Allow at least 2 GB of free space for the national timetable and stop database.

For local development, copy only [backend/.env.example](backend/.env.example). The [root example](.env.example) is for Docker Compose. Use the [frontend example](frontend/.env.example) only if you need a different WebSocket URL. Keep both API keys out of the frontend.

Start in the repository root.

```sh
cd backend
npm ci
if [ ! -f .env ]; then
  cp .env.example .env
fi
```

In `backend/.env`, set `TRAFIKLAB_KEY` to the realtime key and `TRAFIKLAB_STATIC_KEY` to the static key. Then run these commands from `backend/`.

```sh
npm run static:download
npm run dev
```

The first start builds the stop database before listening on port 8080. Later starts reuse it. If you change Node versions or see a missing SQLite binding, run `npm rebuild better-sqlite3` in `backend/` with the same Node version you use to start the server. You can keep the downloaded timetable.

In another terminal, start from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open the URL Vite prints, usually [localhost:5173](http://localhost:5173). Try selecting a marker in Värmland, then switch regions.

Each active region uses about 22 API requests per minute, so close the tab when you're done. The backend defaults to 50 requests per minute and 30,000 per month across all regions. Adjust `REALTIME_PER_MINUTE` and `REALTIME_PER_MONTH` if your quota differs.

If vehicles start losing their line numbers or stop lists, run `npm run static:refresh` in `backend/` and restart the backend to load the latest timetable.

## Checks

Run `npm test` in each directory. The tests use fixtures and simulated connections, so you don't need API keys or a downloaded timetable. CI also runs `npm run typecheck` in `backend/` and `npm run build` in `frontend/`.

## Data and map

Transit data comes from [Trafiklab GTFS Sweden 3](https://www.trafiklab.se/api/gtfs-datasets/gtfs-sweden/) (CC0). The basemap uses [OpenFreeMap](https://openfreemap.org/), [OpenMapTiles](https://openmaptiles.org/) and [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Transport icons are from [Lucide](frontend/public/lucide-license.txt).
