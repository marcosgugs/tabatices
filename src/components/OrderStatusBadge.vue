<script setup lang="ts">
import type { ArtStatusOption, OrderStatusOption } from '@/types/panel'

defineProps<{
  option: ArtStatusOption | OrderStatusOption
}>()
</script>

<template>
  <span class="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 text-xs font-medium whitespace-nowrap text-heading">
    <span class="size-2 rounded-full" :class="option.dotClass" aria-hidden="true"></span>
    {{ option.label }}
  </span>
</template>
