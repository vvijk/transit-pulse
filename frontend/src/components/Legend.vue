<script setup lang="ts">
// A static "how to read the map" card. No props — it just explains the
// visual encoding used by vehicleLayer.ts: the badge's tail points the heading,
// the icon shows the mode, and the colour shows delay.
// The gradient stops below mirror the `icon-color` interpolation there, so if
// you retune the delay colours, update both.
import type { VehicleMode } from '../types'
import { modeSvg, MODE_LABELS } from '../map/modeIcons'

// The modes to show as a key (cable car is omitted to stay compact). "Other" is
// the catch-all — see the note under the key.
const KEY_MODES: VehicleMode[] = ['bus', 'rail', 'tram', 'metro', 'ferry', 'other']
</script>

<template>
  <div class="card">
    <div class="card-title">How to read the map</div>

    <!-- Heading -->
    <div class="item">
      <svg class="badge" viewBox="0 0 44 44" aria-hidden="true">
        <path d="M22 3 L29 16 L15 16 Z" fill="currentColor" />
        <circle cx="22" cy="22" r="13" fill="currentColor" />
      </svg>
      <div class="text">
        <strong>Each badge is a vehicle</strong>
        <span>Its tail points the way it's heading.</span>
      </div>
    </div>

    <!-- Mode key -->
    <div class="item">
      <div class="text full">
        <strong>Icon shows the mode</strong>
        <div class="modes">
          <span v-for="mode in KEY_MODES" :key="mode" class="mode">
            <span class="mode-icon" v-html="modeSvg(mode)"></span>
            {{ MODE_LABELS[mode] }}
          </span>
        </div>
        <div class="mode-note">
          “Other” is on-demand transport. Shared taxis and bookable rural
          services (Swedish <em>anropsstyrd trafik</em>).
        </div>
      </div>
    </div>

    <!-- Delay colour scale -->
    <div class="item">
      <div class="text full">
        <strong>Colour shows delay</strong>
        <div class="bar"></div>
        <div class="scale">
          <span>Early</span>
          <span class="on-time">On time</span>
          <span>10+ min late</span>
        </div>
        <div class="mode-note">
          <span class="no-data-dot"></span> Grey = no delay data for that trip.
        </div>
      </div>
    </div>

    <!-- Tip -->
    <div class="tip">Tip: click any vehicle for live details.</div>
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
  width: 220px;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 12px;
}

.item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 12px;
}

.badge {
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  color: #22c55e;
}

.modes {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-top: 7px;
}
.mode {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: #cbd5e1;
}
.mode-icon {
  display: inline-flex;
  color: #f3f4f6;
}
.mode-icon :deep(svg) {
  width: 16px;
  height: 16px;
}
.mode-note {
  margin-top: 7px;
  font-size: 11px;
  line-height: 1.35;
  color: #94a3b8;
}
.mode-note em {
  font-style: italic;
}

.text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
  color: #94a3b8;
}
.text.full {
  width: 100%;
}
.text strong {
  color: #f3f4f6;
  font-weight: 600;
  font-size: 13px;
}

.bar {
  height: 8px;
  border-radius: 4px;
  margin: 7px 0 4px;
  /* Mirrors the delay→colour stops (-300, 0, 240, 600 s) on a -5…+10 min scale. */
  background: linear-gradient(
    to right,
    #3b82f6 0%,
    #22c55e 33%,
    #eab308 60%,
    #ef4444 100%
  );
}

.scale {
  position: relative;
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #94a3b8;
}
/* Pin "On time" under the gradient's green stop (33%), not the midpoint. */
.scale .on-time {
  position: absolute;
  left: 33%;
  transform: translateX(-50%);
}

.no-data-dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #64748b;
  vertical-align: -1px;
}

.tip {
  font-size: 12px;
  color: #94a3b8;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  padding-top: 10px;
}
</style>
