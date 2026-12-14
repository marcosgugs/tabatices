<script setup lang="ts">
import { computed } from 'vue'
import type { RankedRow } from '@/composables/usePanelMetrics'

const props = withDefaults(
  defineProps<{
    rows: RankedRow[]
    formatValue?: (value: number) => string
    emptyMessage?: string
  }>(),
  {
    formatValue: (value: number) => new Intl.NumberFormat('pt-BR').format(value),
    emptyMessage: 'Sem vendas nesse período.',
  },
)

const largestValue = computed(() => Math.max(0, ...props.rows.map((row) => row.value)))

const bars = computed(() =>
  props.rows.map((row) => ({
    ...row,
    formattedValue: props.formatValue(row.value),
    widthPercent: largestValue.value > 0 ? `${(row.value / largestValue.value) * 100}%` : '0%',
  })),
)
</script>

<template>
  <ul v-if="bars.length" class="space-y-3.5">
    <li v-for="bar in bars" :key="bar.label" class="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,9rem)_1fr_auto]">
      <span class="truncate text-[15px] text-heading" :title="bar.label">{{ bar.label }}</span>
      <span class="col-span-2 row-start-2 block h-2 rounded-full bg-canvas sm:col-span-1 sm:row-start-auto" aria-hidden="true">
        <span class="block h-full rounded-full bg-primary" :style="{ width: bar.widthPercent }"></span>
      </span>
      <span class="text-right text-[15px] font-semibold text-heading tabular-nums">{{ bar.formattedValue }}</span>
    </li>
  </ul>
  <p v-else class="text-sm text-subtle">{{ emptyMessage }}</p>
</template>
