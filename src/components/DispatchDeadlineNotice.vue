<script setup lang="ts">
import PanelIcon from '@/components/PanelIcon.vue'
import type { DeadlineUrgency, DispatchDeadline } from '@/composables/useDispatchDeadline'

defineProps<{
  deadline: DispatchDeadline
}>()

const urgencyClasses: Record<DeadlineUrgency, string> = {
  overdue: 'bg-negative text-white',
  today: 'bg-negative text-white',
  soon: 'bg-caution/10 text-caution',
  planned: 'bg-primary-soft text-primary',
}
</script>

<template>
  <span class="flex w-full items-center gap-3 rounded-xl px-4 py-3 sm:w-fit sm:min-w-[20rem]" :class="urgencyClasses[deadline.urgency]">
    <PanelIcon :name="deadline.icon" class="size-6 shrink-0" />
    <span class="min-w-0 flex-1">
      <span class="flex items-center justify-between gap-3 text-xs">
        <span class="font-semibold">{{ deadline.actionLabel }}</span>
        <span class="rounded-full bg-white/25 px-2 py-0.5 font-bold whitespace-nowrap">{{ deadline.remainingLabel }}</span>
      </span>
      <span class="mt-0.5 block text-lg leading-tight font-extrabold whitespace-nowrap first-letter:uppercase">{{ deadline.dateLabel }}</span>
    </span>
  </span>
</template>
