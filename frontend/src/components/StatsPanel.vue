<script setup lang="ts">
import { computed } from 'vue'
import type { ConnectionStatus } from '../composables/useVehicles'

const props = defineProps<{
  count: number
  status: ConnectionStatus
}>()

// computed() = a value derived from other reactive state; recalculates on change.
const statusLabel = computed(() => {
  if (props.status === 'open') return 'Live'
  if (props.status === 'connecting') return 'Connecting…'
  return 'Disconnected'
})
</script>

<template>
  <!-- A single compact pill: brand mark · vehicle count · connection status. -->
  <div class="pill" title="Transit Pulse — live vehicle tracker">
    <span class="mark">🚌</span>
    <span class="count"><strong>{{ count }}</strong> vehicles</span>
    <span class="sep">·</span>
    <span class="status">
      <span class="dot" :class="status"></span>
      {{ statusLabel }}
    </span>
  </div>
</template>

<style scoped>
.pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: rgba(20, 22, 28, 0.85);
  color: #f3f4f6;
  padding: 8px 14px;
  border-radius: 999px;
  font-family: system-ui, sans-serif;
  font-size: 13px;
  white-space: nowrap;
  backdrop-filter: blur(6px);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
}

.mark {
  font-size: 15px;
}

.count strong {
  font-size: 15px;
  font-weight: 700;
}

.sep {
  color: #6b7280;
}

.status {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #cbd5e1;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #9ca3af;
}
.dot.open {
  background: #22c55e; /* green */
}
.dot.connecting {
  background: #eab308; /* amber */
}
.dot.closed {
  background: #ef4444; /* red */
}
</style>
