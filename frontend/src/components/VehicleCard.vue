<script setup lang="ts">
import { computed } from 'vue'
import type { Vehicle } from '../types'

const props = defineProps<{ vehicle: Vehicle }>()
const emit = defineEmits<{ clear: [] }>()

const title = computed(() =>
  props.vehicle.line ? `Line ${props.vehicle.line}` : 'Vehicle',
)

// Every field we know about, as [label, value] pairs. null = unknown → shown as "—".
const rows = computed<[string, string | null][]>(() => {
  const v = props.vehicle
  return [
    ['Vehicle ID', v.id],
    ['Line', v.line],
    ['Route name', v.routeName],
    ['Destination', v.destination],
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
      <strong :class="{ muted: value === null }">{{ value ?? '—' }}</strong>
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
  min-width: 240px;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 8px;
}

.row {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  font-size: 13px;
  color: #94a3b8;
  padding: 3px 0;
}
.row strong {
  color: #f3f4f6;
  font-weight: 600;
  text-align: right;
  word-break: break-all;
}
.row strong.muted {
  color: #6b7280;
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
