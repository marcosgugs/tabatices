<script setup lang="ts">
import { computed } from 'vue'

export interface ShareBarSlice {
  label: string
  value: number
  fillClass: string
}

const props = withDefaults(
  defineProps<{
    slices: ShareBarSlice[]
    unitLabel: (value: number) => string
    emptyMessage?: string
  }>(),
  {
    emptyMessage: 'Sem vendas nesse período.',
  },
)

const percentFormatter = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })

const total = computed(() => props.slices.reduce((sum, slice) => sum + slice.value, 0))

const segments = computed(() =>
  props.slices.map((slice) => ({
    ...slice,
    valueLabel: props.unitLabel(slice.value),
    percentLabel: total.value > 0 ? percentFormatter.format(slice.value / total.value) : '',
  })),
)

const visibleSegments = computed(() => segments.value.filter((segment) => segment.value > 0))
</script>

<template>
  <div v-if="total">
    <div class="flex h-2.5 gap-[3px]" aria-hidden="true">
      <span
        v-for="segment in visibleSegments"
        :key="segment.label"
        class="block h-full min-w-1 rounded-full"
        :class="segment.fillClass"
        :style="{ flexGrow: segment.value }"
        :title="`${segment.label}: ${segment.valueLabel}`"
      ></span>
    </div>
    <ul class="mt-4 space-y-2.5">
      <li v-for="segment in segments" :key="segment.label" class="flex items-baseline gap-2.5 text-sm">
        <span class="size-2.5 shrink-0 self-center rounded-full" :class="segment.fillClass" aria-hidden="true"></span>
        <span class="min-w-0 flex-1 text-heading">{{ segment.label }}</span>
        <span class="font-semibold text-heading tabular-nums">{{ segment.valueLabel }}</span>
        <span class="w-9 text-right text-subtle tabular-nums">{{ segment.percentLabel }}</span>
      </li>
    </ul>
  </div>
  <p v-else class="text-sm text-subtle">{{ emptyMessage }}</p>
</template>
