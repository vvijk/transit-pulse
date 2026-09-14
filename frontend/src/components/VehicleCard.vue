<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import type { Vehicle, TripStop } from '../types'
import { MODE_LABELS } from '../map/modeIcons'

const props = defineProps<{ vehicle: Vehicle; stops: TripStop[] }>()
const emit = defineEmits<{ clear: [] }>()

// A ticking clock so the "next stop" highlight advances while the card is open.
const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  clock = setInterval(() => (now.value = Date.now()), 15000)
})
onUnmounted(() => clearInterval(clock))

// GTFS times are in the feed's local zone (Europe/Stockholm) and can exceed
// 24:00:00 for trips past midnight. Compare everything as seconds-of-day.
const toSeconds = (t: string | null): number | null => {
  if (!t) return null
  const [h, m, s] = t.split(':').map(Number)
  return h * 3600 + m * 60 + (s || 0)
}
function stockholmSecondsOfDay(ms: number): number {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Stockholm',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(ms)
  const get = (type: string) => Number(p.find((x) => x.type === type)?.value)
  return (get('hour') % 24) * 3600 + get('minute') * 60 + get('second')
}

// Whether the next-stop highlight comes from the realtime feed (true) or is
// guessed from the timetable (false) — the badge says which, so the card
// never presents a schedule-based guess as live fact.
const nextIsLive = computed(() => props.vehicle.nextStopSeq != null)

// Index of the stop the vehicle will serve next. Preferred source: the
// TripUpdates feed's stop_sequence — where the bus *actually* is, immune to
// delays. Matched with ≥ because operators occasionally skip sequence numbers.
// Fallback (no TripUpdate): the first stop whose *scheduled* departure is still
// in the future — which runs ahead of a late bus, hence the badge caveat.
// -1 once the trip is finished (or the schedule is unknown).
const nextIndex = computed(() => {
  const seq = props.vehicle.nextStopSeq
  if (seq != null) return props.stops.findIndex((s) => s.seq >= seq)

  const nowSec = stockholmSecondsOfDay(now.value)
  return props.stops.findIndex((s) => {
    const sec = toSeconds(s.departure)
    return sec != null && sec >= nowSec
  })
})

const stopClass = (i: number) => ({
  passed: nextIndex.value !== -1 && i < nextIndex.value,
  next: i === nextIndex.value,
})

// Keep the highlighted stop visible as it advances down the (scrolling) list.
const listEl = ref<HTMLOListElement | null>(null)
function scrollToNext() {
  const el = listEl.value?.children[nextIndex.value] as HTMLElement | undefined
  el?.scrollIntoView({ block: 'nearest' })
}
watch(nextIndex, async () => {
  if (nextIndex.value < 0) return
  await nextTick()
  scrollToNext()
})
onMounted(() => nextTick(scrollToNext))

const title = computed(() =>
  props.vehicle.line ? `Line ${props.vehicle.line}` : 'Vehicle',
)

// Treat null/empty/whitespace all as "missing" → null.
const clean = (s: string | null | undefined): string | null => {
  const t = s?.trim()
  return t ? t : null
}

// Drop generic trailing words ("Karlstad busstation" → "Karlstad") so the
// summary names stay short. The full names still show in the stop list below.
const GENERIC_SUFFIX =
  /[\s,]+(busstation(?:en)?|bussterminal(?:en)?|centralstation(?:en)?|station(?:en)?|resecentrum|hållplats(?:en)?|terminal(?:en)?)$/i
const short = (s: string | null): string | null =>
  s ? s.replace(GENERIC_SUFFIX, '').trim() || s : null

const origin = computed(() => short(clean(props.stops[0]?.name)))
const destination = computed(() => short(clean(props.stops.at(-1)?.name)))

// Trim seconds off a GTFS "HH:MM:SS" time → "HH:MM".
const hhmm = (t: string | null): string | null => (t ? t.slice(0, 5) : null)

// Delay in seconds → "4 min late" / "2 min early" / "On time" (within a
// minute either way). null = the trip has no TripUpdate → shown as "—".
const delayText = computed(() => {
  const d = props.vehicle.delay
  if (d == null) return null
  if (Math.abs(d) < 60) return 'On time'
  const min = Math.round(Math.abs(d) / 60)
  return `${min} min ${d > 0 ? 'late' : 'early'}`
})

// Every field we know about, as [label, value] pairs. null = unknown → shown as "—".
// SE feeds often leave route_long_name and the headsign blank, so we fall back to
// the trip's first/last stops (which is what those names mean anyway).
const rows = computed<[string, string | null][]>(() => {
  const v = props.vehicle
  const endpoints =
    origin.value && destination.value
      ? `${origin.value} → ${destination.value}`
      : null
  return [
    ['Vehicle ID', v.id],
    ['Mode', MODE_LABELS[v.mode]],
    ['Line', v.line],
    ['Delay', delayText.value],
    ['Route name', clean(v.routeName) ?? endpoints],
    ['Origin', origin.value],
    ['Destination', destination.value ?? clean(v.destination)],
    ['Stops', props.stops.length ? String(props.stops.length) : null],
    ['Operator', v.operator],
    ['Speed', v.speed != null ? `${Math.round(v.speed)} km/h` : null],
    ['Bearing', `${Math.round(v.bearing)}°`],
    ['Latitude', v.lat.toFixed(5)],
    ['Longitude', v.lng.toFixed(5)],
    ['Trip ID', v.tripId],
    ['Route ID', v.routeId],
  ]
})
</script>
<template>
  <section class="vehicle-card" aria-label="Selected journey">
    <div class="selection-label">
      <span class="eyebrow">FOLLOW THE JOURNEY</span
      ><button
        class="close"
        @click="emit('clear')"
        aria-label="Close selected journey"
      >
        ×
      </button>
    </div>
    <div class="journey-title">
      <span class="line-badge">{{ vehicle.line || '—' }}</span>
      <div>
        <h2>{{ title }}</h2>
        <span>{{ vehicle.operator || MODE_LABELS[vehicle.mode] }}</span>
      </div>
    </div>
    <p class="journey-endpoints">
      {{ origin || 'Origin unavailable' }} <span>→</span>
      {{
        destination || clean(vehicle.destination) || 'Destination unavailable'
      }}
    </p>
    <div class="journey-status">
      <span :class="{ late: vehicle.delay != null && vehicle.delay >= 60 }">{{
        delayText || 'Delay unavailable'
      }}</span
      ><span>{{
        vehicle.speed == null
          ? 'Speed unavailable'
          : `${Math.round(vehicle.speed)} km/h`
      }}</span>
    </div>
    <div v-if="stops.length" class="stops">
      <div class="stops-title">
        <span>Along the way</span><span>{{ stops.length }} stops</span>
      </div>
      <ol ref="listEl" class="stops-list">
        <li
          v-for="(stop, i) in stops"
          :key="stop.seq"
          class="stop"
          :class="stopClass(i)"
        >
          <span class="stop-marker" aria-hidden="true"></span>
          <div class="stop-name">
            {{ stop.name
            }}<span v-if="stopClass(i).next" class="next-badge">{{
              nextIsLive
                ? 'Next stop · live estimate'
                : 'Next stop · timetable estimate'
            }}</span>
          </div>
          <time class="stop-time">{{ hhmm(stop.departure) }}</time>
        </li>
      </ol>
      <p class="schedule-note">Times shown are scheduled departures.</p>
    </div>
    <p v-else class="no-stops">No stop list available yet for this journey.</p>
    <details class="details">
      <summary>Vehicle details</summary>
      <dl>
        <div v-for="[label, value] in rows" :key="label">
          <dt>{{ label }}</dt>
          <dd>{{ value ?? '—' }}</dd>
        </div>
      </dl>
    </details>
  </section>
</template>
<style scoped>
.vehicle-card {
  border-top: 1px solid var(--line);
  padding-top: 17px;
  min-width: 0;
}
.selection-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.close {
  background: none;
  border: 1px solid var(--line);
  border-radius: 50%;
  width: 28px;
  height: 28px;
  font-size: 20px;
  line-height: 1;
  color: var(--muted);
}
.close:hover {
  background: #e8ecdf;
}
.journey-title {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 17px 0;
}
.line-badge {
  padding: 10px 12px;
  border-radius: 3px;
  background: var(--green);
  color: var(--paper);
  font-size: 18px;
  font-weight: 500;
}
.journey-title h2 {
  font: 24px var(--serif);
  margin-bottom: 3px;
}
.journey-title div > span {
  font-size: 11px;
  color: var(--muted);
}
.journey-endpoints {
  font: 18px/1.5 var(--serif);
  margin-bottom: 16px;
  overflow-wrap: anywhere;
}
.journey-endpoints > span {
  color: var(--muted);
  margin: 0 3px;
}
.journey-status {
  display: flex;
  gap: 12px;
  justify-content: space-between;
  padding: 11px 0;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  font-size: 11px;
  color: var(--muted);
}
.journey-status > span:first-child {
  color: var(--green);
}
.journey-status .late {
  color: #a76829 !important;
}
.stops-title {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  margin: 20px 0 18px;
}
.stops-title > span:last-child {
  font-size: 10px;
  color: var(--muted);
}
.stops-list {
  list-style: none;
  max-height: 240px;
  overflow-y: auto;
  scrollbar-width: thin;
  padding-right: 6px;
  scrollbar-color: #c3caba transparent;
}
.stop {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 11px;
  min-height: 46px;
  font-size: 11px;
  padding-bottom: 17px;
}
.stop:not(:last-child):before {
  content: '';
  position: absolute;
  left: 4px;
  top: 6px;
  bottom: 0;
  width: 1px;
  background: var(--line);
}
.stop-marker {
  position: relative;
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border: 1.5px solid #879084;
  background: var(--paper);
  border-radius: 50%;
  margin-top: 3px;
}
.stop-name {
  flex: 1;
  line-height: 1.5;
}
.stop-time {
  margin-top: 2px;
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}
.passed {
  color: var(--muted);
}
.next .stop-marker {
  background: var(--green);
  border-color: var(--green);
  box-shadow: 0 0 0 3px #46684d19;
}
.next .stop-name {
  font-weight: 600;
}
.next-badge {
  display: block;
  color: var(--green);
  font-size: 9px;
  font-weight: 400;
  margin-top: 4px;
}
.schedule-note {
  font-size: 9px;
  color: var(--muted);
  margin: 7px 0 14px;
}
.no-stops {
  font-size: 12px;
  line-height: 1.6;
  color: var(--muted);
  margin: 20px 0;
}
.details {
  border-top: 1px solid var(--line);
  padding: 13px 0;
  font-size: 11px;
  color: var(--muted);
}
.details summary {
  cursor: pointer;
}
.details dl {
  margin-top: 12px;
}
.details dl > div {
  display: grid;
  grid-template-columns: 90px 1fr;
  gap: 9px;
  padding: 5px 0;
  font-size: 10px;
}
.details dd {
  color: var(--ink);
  text-align: right;
  overflow-wrap: anywhere;
}
@media (max-width: 700px) {
  .close {
    width: 38px;
    height: 38px;
  }
  .details summary {
    min-height: 36px;
    padding-block: 10px;
  }
  .stops-list {
    max-height: 190px;
  }
}
</style>
