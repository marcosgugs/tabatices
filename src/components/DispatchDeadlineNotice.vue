<script setup lang="ts">
import PanelIcon from '@/components/PanelIcon.vue'
import type { DeadlineUrgency, DispatchDeadline } from '@/composables/useDispatchDeadline'

defineProps<{
  deadline: DispatchDeadline
}>()

const urgencyClasses: Record<DeadlineUrgency, string> = {
  overdue: 'bg-negative/10 text-negative',
  today: 'bg-negative/10 text-negative',
  soon: 'bg-caution/10 text-caution',
  planned: 'bg-primary-soft text-primary',
}
</script>

<template>
  <span class="flex w-fit flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-3 py-1.5 text-sm" :class="urgencyClasses[deadline.urgency]">
    <PanelIcon :name="deadline.icon" class="size-4 shrink-0" />
    <span>{{ deadline.actionLabel }}</span>
    <span class="font-bold">{{ deadline.dateLabel }}</span>
    <span class="rounded-full bg-surface/70 px-2 py-0.5 text-xs font-semibold whitespace-nowrap">{{ deadline.remainingLabel }}</span>
  </span>
</template>
