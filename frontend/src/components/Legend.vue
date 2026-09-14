<script setup lang="ts">
import { MODES, modeSvg, MODE_LABELS } from '../map/modeIcons'
</script>
<template>
  <section class="legend" aria-label="How to read the map">
    <p class="eyebrow">A FIELD GUIDE</p>
    <h2>Read the movement.</h2>
    <p>
      Each marker is a vehicle. Its pointer shows the heading; its colour shows
      the reported delay.
    </p>
    <div class="mode-key">
      <span v-for="mode in MODES" :key="mode"
        ><span v-html="modeSvg(mode)"></span>{{ MODE_LABELS[mode] }}</span
      >
    </div>
    <div class="delay-ramp"></div>
    <div class="scale">
      <span>5 min early</span><span>On time</span><span>10+ min late</span>
    </div>
    <p class="note">
      Grey means no delay data. “Other” means the transport mode is unknown or
      unclassified.
    </p>
    <p class="note">
      Positions glide between feed updates. The live indicator shows feed
      freshness, not road congestion.
    </p>
  </section>
</template>
<style scoped>
.legend {
  width: 290px;
  max-width: 100%;
  padding: 24px;
  background: var(--paper);
  border: 1px solid var(--line);
  box-shadow: 0 8px 28px #293b3117;
}
.legend h2 {
  font: 25px var(--serif);
  margin: 8px 0 15px;
}
.legend p:not(.eyebrow) {
  font-size: 12px;
  line-height: 1.7;
  color: var(--muted);
}
.mode-key {
  display: flex;
  flex-wrap: wrap;
  gap: 13px;
  margin: 21px 0;
}
.mode-key > span {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
}
.mode-key :deep(svg) {
  width: 17px;
  height: 17px;
  display: block;
}
.legend .delay-ramp {
  width: 100%;
  height: 5px;
}
.scale {
  display: flex;
  justify-content: space-between;
  font-size: 9px;
  margin: 7px 0 17px;
  color: var(--muted);
}
.legend .note {
  font-size: 10px !important;
  margin-top: 12px;
}
</style>
