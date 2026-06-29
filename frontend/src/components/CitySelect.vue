<script setup lang="ts">
import { OPERATORS } from '../operators'

// modelValue + update:modelValue is what makes `v-model` work on a component.
defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [string] }>()

function onChange(e: Event) {
  emit('update:modelValue', (e.target as HTMLSelectElement).value)
}
</script>

<template>
  <select class="city" :value="modelValue" @change="onChange">
    <option v-for="op in OPERATORS" :key="op.code" :value="op.code">
      {{ op.name }}
    </option>
  </select>
</template>

<style scoped>
.city {
  width: 100%;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  background: rgba(20, 22, 28, 0.85);
  color: #f3f4f6;
  font-family: system-ui, sans-serif;
  font-size: 14px;
  backdrop-filter: blur(6px);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
  cursor: pointer;
}
</style>
