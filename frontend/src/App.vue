<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import MapView from './components/MapView.vue'
import StatsPanel from './components/StatsPanel.vue'
import VehicleCard from './components/VehicleCard.vue'
import CitySelect from './components/CitySelect.vue'
import Legend from './components/Legend.vue'
import { useVehicles } from './composables/useVehicles'
import { OPERATORS } from './operators'
import { modeSvg, MODE_LABELS } from './map/modeIcons'

const operator = ref('varm')
const { vehicles, status, stops, requestStops, lastUpdatedAt, limited, hasSnapshot } =
  useVehicles(operator)
const region = computed(() => OPERATORS.find((o) => o.code === operator.value)!)
const regionName = computed(() => region.value.name.split(' (')[0])
const center = computed<[number, number]>(() => [...region.value.center])
const selectedId = ref<string | null>(null)
const selected = computed(
  () => vehicles.value.find((v) => v.id === selectedId.value) ?? null,
)
const showLegend = ref(false)
const mapView = ref<InstanceType<typeof MapView> | null>(null)
const visibleLines = computed(() =>
  [...vehicles.value]
    .sort(
      (a, b) =>
        Number(!a.line) - Number(!b.line) ||
        (a.line ?? '').localeCompare(b.line ?? '', 'en', { numeric: true }),
    )
    .slice(0, 5),
)
const lineCount = computed(
  () => new Set(vehicles.value.map((v) => v.routeId).filter(Boolean)).size,
)

watch(operator, () => {
  selectedId.value = null
})
watch(
  () => selected.value?.tripId,
  (tripId) => requestStops(tripId ?? null),
)
watch(selected, (value) => {
  if (!value) selectedId.value = null
})
</script>

<template>
  <div class="atlas-shell">
    <header class="masthead">
      <a class="brand" href="/" aria-label="Transit Pulse home">
        <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <path
            d="M2 15h6l4-10 5 19 4-9h5"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        Transit Pulse<span class="brand-period">.</span>
      </a>
      <span class="edition">SWEDISH PUBLIC TRANSPORT</span>
      <StatsPanel
        :status="status"
        :last-updated-at="lastUpdatedAt"
        :limited="limited"
        :has-snapshot="hasSnapshot"
      />
    </header>

    <main class="atlas-main">
      <aside
        class="sidebar"
        :class="{ 'has-selection': selected }"
        aria-label="Explore transit"
      >
        <div class="introduction">
          <h1>Routes and<br /><em>delays</em></h1>
          <p class="intro-copy">
            Select a vehicle to see its stops and scheduled departure times.
          </p>
        </div>
        <div class="region-control">
          <label for="region">EXPLORE A REGION</label
          ><CitySelect id="region" v-model="operator" />
        </div>
        <div class="region-stats">
          <div>
            <strong>{{ hasSnapshot ? vehicles.length : '—' }}</strong
            ><span>vehicles in the feed</span>
          </div>
          <div>
            <strong>{{ lineCount || '—' }}</strong
            ><span>identified routes</span>
          </div>
        </div>

        <VehicleCard
          v-if="selected"
          :vehicle="selected"
          :stops="stops"
          @clear="selectedId = null"
        />
        <section v-else class="activity" aria-label="Vehicles to explore">
          <div class="section-heading">
            <h2>Around {{ regionName }}</h2>
            <span class="tiny-arrow">↗</span>
          </div>
          <p v-if="limited" class="empty-state">
            Updates are paused until the data provider’s request limit resets.
          </p>
          <p v-else-if="!hasSnapshot" class="empty-state">
            {{
              status === 'open'
                ? 'Waiting for the first vehicle update…'
                : 'Connecting to the regional feed…'
            }}
          </p>
          <p v-else-if="!vehicles.length" class="empty-state">
            No vehicles are being reported in this region right now.
          </p>
          <template v-else>
            <button
              v-for="v in visibleLines"
              :key="v.id"
              class="vehicle-row"
              @click="selectedId = v.id"
            >
              <span class="row-mode" v-html="modeSvg(v.mode)"></span>
              <span class="row-info"
                ><strong>{{
                  v.line ? `Line ${v.line}` : MODE_LABELS[v.mode]
                }}</strong
                ><span>{{
                  v.destination ||
                  v.routeName ||
                  v.operator ||
                  `Vehicle ${v.id}`
                }}</span></span
              >
              <span
                class="row-delay"
                :class="{ late: v.delay != null && v.delay >= 60 }"
                >{{
                  v.delay == null
                    ? '—'
                    : Math.abs(v.delay) < 60
                      ? 'On time'
                      : `${v.delay > 0 ? '+' : '−'}${Math.round(Math.abs(v.delay) / 60)} min`
                }}</span
              >
            </button>
            <p class="section-note list-caption">
              Showing {{ visibleLines.length }} of {{ vehicles.length }} vehicles
            </p>
          </template>
        </section>
        <div class="sidebar-foot">
          Coverage varies by operator. A grey marker means the delay is unknown.
        </div>
      </aside>

      <section class="map-stage" aria-label="Live public transport map">
        <MapView
          ref="mapView"
          :vehicles="vehicles"
          :center="center"
          :stops="stops"
          :selected-id="selectedId"
          @select="selectedId = $event"
        />
        <div class="map-location">
          <span class="eyebrow">THE REGIONAL VIEW</span>
          <h2>{{ regionName }}</h2>
          <span class="coordinates"
            >{{ center[1].toFixed(2) }}° N &nbsp; {{ center[0].toFixed(2) }}°
            E</span
          >
        </div>
        <div class="map-actions">
          <button class="paper-button" @click="mapView?.resetView()">
            ↗ <span>View region</span></button
          ><button
            class="paper-button"
            :aria-expanded="showLegend"
            aria-controls="map-legend"
            @click="showLegend = !showLegend"
          >
            {{ showLegend ? '×' : '?' }} <span>Map key</span>
          </button>
        </div>
        <div v-if="showLegend" id="map-legend" class="legend-popover">
          <Legend />
        </div>
        <div v-if="!selected" class="map-hint">
          Select a marker <span>to see the stop list.</span>
        </div>
      </section>
    </main>

    <footer class="atlas-footer">
      <span class="footer-source"
        >PUBLIC TRANSPORT DATA
        <a href="https://www.trafiklab.se/" target="_blank" rel="noreferrer"
          >Trafiklab ↗</a
        ></span
      >
      <div class="delay-key">
        <span>Early</span><span class="delay-ramp"></span><span>Late</span
        ><span class="unknown-key">○ No delay data</span>
      </div>
      <span class="footer-note">Times in Europe/Stockholm</span>
    </footer>
  </div>
</template>
