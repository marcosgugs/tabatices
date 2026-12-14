<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  values: number[]
}>()

const viewBoxWidth = 100
const viewBoxHeight = 28
const verticalPadding = 3

const points = computed(() => {
  const lowest = Math.min(0, ...props.values)
  const highest = Math.max(...props.values)
  const span = highest - lowest || 1
  const lastIndex = Math.max(props.values.length - 1, 1)

  return props.values.map((value, valueIndex) => ({
    horizontal: (valueIndex / lastIndex) * viewBoxWidth,
    vertical: verticalPadding + (1 - (value - lowest) / span) * (viewBoxHeight - verticalPadding * 2),
  }))
})

const linePath = computed(() => points.value.map((point, pointIndex) => `${pointIndex === 0 ? 'M' : 'L'}${point.horizontal},${point.vertical}`).join(' '))

const lastPointStyle = computed(() => {
  const lastPoint = points.value[points.value.length - 1]
  return { left: `${(lastPoint.horizontal / viewBoxWidth) * 100}%`, top: `${(lastPoint.vertical / viewBoxHeight) * 100}%` }
})
</script>

<template>
  <div v-if="points.length > 1" class="relative h-7 w-full" aria-hidden="true">
    <svg :viewBox="`0 0 ${viewBoxWidth} ${viewBoxHeight}`" preserveAspectRatio="none" class="size-full overflow-visible">
      <path :d="linePath" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" class="text-subtle/40" />
    </svg>
    <span class="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-surface" :style="lastPointStyle"></span>
  </div>
</template>
