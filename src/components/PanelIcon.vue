<script setup lang="ts">
export type PanelIconName =
  | 'overview'
  | 'orders'
  | 'customers'
  | 'plus'
  | 'logout'
  | 'brush'
  | 'clock'
  | 'scissors'
  | 'box'
  | 'truck'
  | 'coin'
  | 'trend'
  | 'bag'
  | 'tag'
  | 'percent'
  | 'notebook'
  | 'sheets'
  | 'check'
  | 'close'

defineProps<{
  name: PanelIconName
}>()
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <template v-if="name === 'overview'">
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </template>
    <template v-else-if="name === 'orders'">
      <path d="M6 3.5h9.5L19 7v13.5H6Z" />
      <path d="M9.5 10h6M9.5 13.5h6M9.5 17h3.5" />
    </template>
    <template v-else-if="name === 'customers'">
      <circle cx="9" cy="8.5" r="3.5" />
      <path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" />
      <path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M18.5 14.8c1.5.8 2.6 2.6 3 5.2" />
    </template>
    <template v-else-if="name === 'plus'">
      <path d="M12 5v14M5 12h14" />
    </template>
    <template v-else-if="name === 'logout'">
      <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14" />
      <path d="M10 8l-4 4 4 4M6 12h10" />
    </template>
    <template v-else-if="name === 'brush'">
      <path d="M14.5 4.5l5 5L11 18l-5-5Z" />
      <path d="M6 13c-2 0-3 1.5-3 3.5S2.5 20 2.5 20s2.5.5 4.5-.5 2-2.5 2-3.5" />
    </template>
    <template v-else-if="name === 'clock'">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </template>
    <template v-else-if="name === 'scissors'">
      <circle cx="6.5" cy="6.5" r="2.5" />
      <circle cx="6.5" cy="17.5" r="2.5" />
      <path d="M8.5 8 20 18M8.5 16 20 6" />
    </template>
    <template v-else-if="name === 'box'">
      <path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4Z" />
      <path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9" />
    </template>
    <template v-else-if="name === 'truck'">
      <path d="M2.5 6.5h11v10h-11ZM13.5 10h4l3 3.5v3h-7" />
      <circle cx="6.5" cy="17.5" r="1.8" />
      <circle cx="17" cy="17.5" r="1.8" />
    </template>
    <template v-else-if="name === 'coin'">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.1 0-2-.4-2.5-1.2M12 6.5V8M12 16v1.5" />
    </template>
    <template v-else-if="name === 'trend'">
      <path d="M3 17l6-6 4 4 8-8" />
      <path d="M15 7h6v6" />
    </template>
    <template v-else-if="name === 'bag'">
      <path d="M5 8h14l-1 12.5H6Z" />
      <path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" />
    </template>
    <template v-else-if="name === 'tag'">
      <path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9Z" />
      <circle cx="8.5" cy="8.5" r="1.3" />
    </template>
    <template v-else-if="name === 'notebook'">
      <path d="M7 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H7Z" />
      <path d="M4.5 7H9M4.5 12H9M4.5 17H9M12.5 8.5h3.5" />
    </template>
    <template v-else-if="name === 'sheets'">
      <path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8Z" />
      <path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5" />
    </template>
    <template v-else-if="name === 'check'">
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.5 12.2 2.4 2.3 4.6-5" />
    </template>
    <template v-else-if="name === 'close'">
      <circle cx="12" cy="12" r="8.5" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </template>
    <template v-else>
      <path d="M19 5 5 19" />
      <circle cx="7" cy="7" r="2.5" />
      <circle cx="17" cy="17" r="2.5" />
    </template>
  </svg>
</template>
