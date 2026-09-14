<script setup lang="ts">
import { OPERATORS } from '../operators'
defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [string] }>()
</script>
<template>
  <select
    class="city"
    :value="modelValue"
    @change="
      emit('update:modelValue', ($event.target as HTMLSelectElement).value)
    "
  >
    <option v-for="op in OPERATORS" :key="op.code" :value="op.code">
      {{ op.name }}
    </option>
  </select>
</template>
<style scoped>
.city {
  width: 100%;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: 15px;
  cursor: pointer;
  padding: 5px 0;
  min-height: 34px;
}
.city option {
  background: var(--paper);
}
@media (max-width: 700px) {
  .city {
    font-size: 14px;
    min-height: 44px;
  }
}
</style>
