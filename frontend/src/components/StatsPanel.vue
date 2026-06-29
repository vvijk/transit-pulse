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
  <div class="card">
    <h1>Transit Pulse 🚌</h1>
    <div class="status">
      <span class="dot" :class="status"></span>
      <span>{{ statusLabel }}</span>
    </div>
    <div class="count"><strong>{{ count }}</strong> vehicles</div>
  </div>
</template>

<style scoped>
.card {
  background: rgba(20, 22, 28, 0.85);
  color: #f3f4f6;
  padding: 14px 18px;
  border-radius: 10px;
  font-family: system-ui, sans-serif;
  backdrop-filter: blur(6px);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
}

h1 {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 8px;
}

.status {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  color: #cbd5e1;
}

.dot {
  width: 9px;
  height: 9px;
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

.count {
  font-size: 22px;
  margin-top: 6px;
}
.count strong {
  font-size: 26px;
}

.region {
  font-size: 12px;
  color: #94a3b8;
  margin-top: 2px;
}
</style>
