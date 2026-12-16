<script setup lang="ts">
import { computed, ref, onUnmounted } from 'vue'
import type { ConnectionStatus } from '../composables/useVehicles'
const props = defineProps<{
  status: ConnectionStatus
  limited: boolean
  hasSnapshot: boolean
  lastUpdatedAt: number | null
}>()
const now = ref(Date.now())
const clock = setInterval(() => {
  now.value = Date.now()
}, 1000)
onUnmounted(() => clearInterval(clock))
const age = computed(() =>
  props.lastUpdatedAt == null
    ? null
    : Math.max(0, Math.floor((now.value - props.lastUpdatedAt) / 1000)),
)
const live = computed(
  () => props.status === 'open' && !props.limited && age.value != null && age.value < 15,
)
const label = computed(() => {
  if (props.status !== 'open')
    return props.status === 'connecting' ? 'Connecting' : 'Reconnecting'
  if (props.limited) return 'Updates paused'
  if (age.value == null) return props.hasSnapshot ? 'Feed time unknown' : 'Awaiting feed'
  return live.value ? 'Live feed' : 'Feed delayed'
})
const detail = computed(() => {
  if (props.limited) return 'Request limit reached'
  if (age.value == null) return props.hasSnapshot ? 'No source timestamp' : 'Waiting for an update'
  if (age.value < 2) return 'Feed updated just now'
  if (age.value < 60) return `Feed updated ${age.value}s ago`
  return `Feed updated ${Math.floor(age.value / 60)}m ago`
})
</script>
<template>
  <div class="feed-status" :class="{ live }">
    <span class="signal" aria-hidden="true"></span>
    <div>
      <span class="feed-label" role="status">{{ label }}</span
      ><span class="feed-detail">{{ detail }}</span>
    </div>
  </div>
</template>
<style scoped>
.feed-status {
  display: flex;
  align-items: center;
  gap: 11px;
  flex-shrink: 0;
}
.signal {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #b79445;
  box-shadow: 0 0 0 5px #b7944513;
}
.live .signal {
  background: #4f8558;
  box-shadow: 0 0 0 5px #4f855817;
  animation: breathe 3s ease-in-out infinite;
}
.feed-label {
  display: block;
  font-size: 11px;
  letter-spacing: 0.2px;
}
.feed-detail {
  display: block;
  margin-top: 4px;
  font-size: 9px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
@keyframes breathe {
  50% {
    box-shadow: 0 0 0 7px #4f855805;
  }
}
@media (max-width: 700px) {
  .feed-status {
    gap: 9px;
  }
  .feed-label {
    font-size: 10px;
  }
  .feed-detail {
    font-size: 8px;
  }
}
</style>
