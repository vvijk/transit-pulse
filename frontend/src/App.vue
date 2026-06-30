<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import MapView from './components/MapView.vue'
import StatsPanel from './components/StatsPanel.vue'
import VehicleCard from './components/VehicleCard.vue'
import CitySelect from './components/CitySelect.vue'
import Legend from './components/Legend.vue'
import { useVehicles } from './composables/useVehicles'
import { OPERATORS } from './operators'

// The chosen region. Changing it reconnects the socket (see useVehicles).
const operator = ref('varm')
const { vehicles, status, stops, requestStops } = useVehicles(operator)

// Map center for the chosen region — MapView flies here when it changes.
const center = computed<[number, number]>(() => {
  const op = OPERATORS.find((o) => o.code === operator.value)
  return op ? [...op.center] : [15, 62]
})

// Which bus the user clicked (just its id).
const selectedId = ref<string | null>(null)

// The full, *live* vehicle for that id — recomputed every time data updates.
const selected = computed(
  () => vehicles.value.find((v) => v.id === selectedId.value) ?? null,
)

// Selecting a vehicle fetches its trip's stops; clearing it (or a vehicle with
// no trip id) clears them.
watch(selectedId, (id) => {
  const v = id ? vehicles.value.find((x) => x.id === id) : null
  requestStops(v?.tripId ?? null)
})

// Legend starts collapsed behind the "?" button to keep the map uncluttered.
const showLegend = ref(false)
</script>

<template>
  <MapView
    :vehicles="vehicles"
    :center="center"
    :stops="stops"
    :selected-id="selectedId"
    @select="selectedId = $event"
  />

  <!-- Top-left: compact status pill, with the vehicle detail card below it. -->
  <div class="overlay overlay-tl">
    <StatsPanel :count="vehicles.length" :status="status" />
    <VehicleCard
      v-if="selected"
      :vehicle="selected"
      :stops="stops"
      @clear="selectedId = null"
    />
  </div>

  <!-- Top-right: region picker on its own. -->
  <div class="overlay overlay-tr">
    <CitySelect v-model="operator" />
  </div>

  <!-- Bottom-right: legend opens above the "?" button, which sits above the
       theme toggle (that lives in MapView). -->
  <div v-if="showLegend" class="legend-pos">
    <Legend />
  </div>
  <button
    class="help"
    :title="showLegend ? 'Hide legend' : 'How to read the map'"
    @click="showLegend = !showLegend"
  >
    {{ showLegend ? '×' : '?' }}
  </button>
</template>

<style scoped>
.overlay {
  position: absolute;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}
.overlay-tl {
  top: 16px;
  left: 16px;
}
.overlay-tr {
  top: 16px;
  right: 16px;
  align-items: flex-end;
}

/* Collapsible legend, anchored above the "?" button. */
.legend-pos {
  position: absolute;
  bottom: 108px;
  right: 16px;
  z-index: 10;
}

.help {
  position: absolute;
  bottom: 62px; /* directly above the theme toggle (bottom: 16px, 38px tall) */
  right: 16px;
  z-index: 10;
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 8px;
  background: rgba(20, 22, 28, 0.85);
  backdrop-filter: blur(6px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  color: #f3f4f6;
  font-size: 18px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
}
.help:hover {
  background: rgba(40, 44, 54, 0.9);
}
</style>
