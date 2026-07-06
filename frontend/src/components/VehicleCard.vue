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
  <div class="card">
    <button class="close" @click="emit('clear')" aria-label="Close">×</button>
    <div class="card-title">{{ title }}</div>
    <div v-for="[label, value] in rows" :key="label" class="row">
      <span>{{ label }}</span>
      <strong :class="{ muted: value === null }" :title="value ?? ''">
        {{ value ?? '—' }}
      </strong>
    </div>

    <!-- Full ordered stop list for the trip (scrolls if long). -->
    <div v-if="stops.length" class="stops">
      <div class="stops-title">Stops</div>
      <ol ref="listEl" class="stops-list">
        <li
          v-for="(stop, i) in stops"
          :key="stop.seq"
          class="stop"
          :class="stopClass(i)"
        >
          <span class="stop-name">{{ stop.name }}</span>
          <span
            v-if="stopClass(i).next"
            class="next-badge"
            :title="nextIsLive
              ? 'Live: reported by the vehicle'
              : 'Estimated from the timetable — no realtime data for this trip'"
          >
            {{ nextIsLive ? 'Next' : 'Next?' }}
          </span>
          <span v-if="hhmm(stop.departure)" class="stop-time">
            {{ hhmm(stop.departure) }}
          </span>
        </li>
      </ol>
    </div>
  </div>
</template>

<style scoped>
.card {
  position: relative;
  background: rgba(20, 22, 28, 0.85);
  color: #f3f4f6;
  padding: 14px 18px;
  border-radius: 10px;
  font-family: system-ui, sans-serif;
  backdrop-filter: blur(6px);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
  width: 280px;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 8px;
}

.row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: 13px;
  color: #94a3b8;
  padding: 3px 0;
}
.row span {
  flex-shrink: 0; /* keep the label intact… */
}
.row strong {
  color: #f3f4f6;
  font-weight: 600;
  text-align: right;
  /* …and clip an over-long value to one line; full text shows on hover (title). */
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.row strong.muted {
  color: #6b7280;
}

.stops {
  margin-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  padding-top: 8px;
}
.stops-title {
  font-size: 12px;
  font-weight: 600;
  color: #94a3b8;
  margin-bottom: 6px;
}
.stops-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 220px;
  overflow-y: auto;
}
.stop {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #cbd5e1;
  padding: 3px 0 3px 10px;
  margin-left: 3px;
  /* A subtle connecting line down the left, like a route diagram. */
  border-left: 2px solid rgba(56, 189, 248, 0.5);
}
.stop-name {
  word-break: break-word;
}
.stop-time {
  margin-left: auto;
  flex-shrink: 0;
  color: #64748b;
  font-variant-numeric: tabular-nums;
}

/* Stops the vehicle has already departed: dimmed. */
.stop.passed {
  opacity: 0.4;
}
/* The upcoming stop: bright, bold, with a stronger accent rail + tint. */
.stop.next {
  color: #f8fafc;
  font-weight: 600;
  border-left-color: #38bdf8;
  border-left-width: 3px;
  padding-left: 9px; /* compensate the +1px border so text stays aligned */
  background: rgba(56, 189, 248, 0.12);
}
.stop.next .stop-time {
  color: #bae6fd;
}
.next-badge {
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #0f172a;
  background: #38bdf8;
  border-radius: 4px;
  padding: 1px 5px;
}

.close {
  position: absolute;
  top: 6px;
  right: 8px;
  background: none;
  border: none;
  color: #94a3b8;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}
.close:hover {
  color: #f3f4f6;
}
</style>
