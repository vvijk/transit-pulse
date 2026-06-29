<script setup lang="ts">
import { ref, computed } from 'vue'
import MapView from './components/MapView.vue'
import StatsPanel from './components/StatsPanel.vue'
import VehicleCard from './components/VehicleCard.vue'
import CitySelect from './components/CitySelect.vue'
import { useVehicles } from './composables/useVehicles'
import { OPERATORS } from './operators'

// The chosen region. Changing it reconnects the socket (see useVehicles).
const operator = ref('varm')
const { vehicles, status } = useVehicles(operator)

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
</script>

<template>
  <MapView :vehicles="vehicles" :center="center" @select="selectedId = $event" />

  <!-- A vertical stack of cards floating over the top-left of the map. -->
  <div class="overlay">
    <CitySelect v-model="operator" />
    <StatsPanel :count="vehicles.length" :status="status" />
    <VehicleCard v-if="selected" :vehicle="selected" @clear="selectedId = null" />
  </div>
</template>

<style scoped>
.overlay {
  position: absolute;
  top: 16px;
  left: 16px;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 220px;
}
</style>
