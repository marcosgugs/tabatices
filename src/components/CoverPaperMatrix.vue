<script setup lang="ts">
import { computed } from 'vue'
import { publicAsset } from '@/composables/usePublicAsset'
import type { CoverPaperRow } from '@/composables/usePanelMetrics'

const props = defineProps<{
  rows: CoverPaperRow[]
  papers: string[]
}>()

const levelClasses = ['bg-canvas text-subtle', 'bg-matrix-1 text-heading', 'bg-matrix-2 text-heading', 'bg-matrix-3 text-white', 'bg-matrix-4 text-white', 'bg-matrix-5 text-white']

const largestCount = computed(() => Math.max(0, ...props.rows.flatMap((row) => row.counts)))
const largestTotal = computed(() => Math.max(0, ...props.rows.map((row) => row.total)))

function findLevelClass(notebookCount: number): string {
  if (notebookCount === 0 || largestCount.value === 0) return levelClasses[0]
  return levelClasses[Math.ceil((notebookCount / largestCount.value) * (levelClasses.length - 1))]
}

const tableRows = computed(() =>
  props.rows.map((row) => ({
    label: row.label,
    imageUrl: publicAsset(row.image),
    total: row.total,
    totalWidth: largestTotal.value > 0 ? `${(row.total / largestTotal.value) * 100}%` : '0%',
    cells: row.counts.map((notebookCount, paperIndex) => ({
      paper: props.papers[paperIndex],
      notebookCount,
      levelClass: findLevelClass(notebookCount),
      description: `${row.label}, miolo ${props.papers[paperIndex].toLowerCase()}: ${notebookCount === 1 ? '1 caderno' : `${notebookCount} cadernos`}`,
    })),
  })),
)
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full border-separate border-spacing-x-1.5 border-spacing-y-1.5 text-sm">
      <thead>
        <tr class="text-xs font-semibold text-subtle">
          <th scope="col" class="pb-1 text-left font-semibold">Capa</th>
          <th v-for="paper in papers" :key="paper" scope="col" class="w-12 pb-1 text-center font-semibold sm:w-[4.5rem]">{{ paper }}</th>
          <th scope="col" class="pb-1 pl-3 text-right font-semibold sm:w-32">Total</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in tableRows" :key="row.label">
          <th scope="row" class="max-w-0 text-left font-normal">
            <span class="flex min-w-0 items-center gap-3">
              <img :src="row.imageUrl" alt="" width="28" height="36" class="hidden h-9 w-7 shrink-0 rounded-[4px] object-cover sm:block" loading="lazy" />
              <span class="line-clamp-2 leading-tight font-medium hyphens-auto text-heading" :title="row.label">{{ row.label }}</span>
            </span>
          </th>
          <td v-for="cell in row.cells" :key="cell.paper" :title="cell.description">
            <span class="flex h-9 items-center justify-center rounded-lg font-semibold tabular-nums" :class="cell.levelClass">
              {{ cell.notebookCount || '–' }}
            </span>
          </td>
          <td class="pl-3">
            <span class="flex items-center justify-end gap-3">
              <span class="hidden h-1.5 flex-1 rounded-full bg-canvas sm:block" aria-hidden="true">
                <span class="block h-full rounded-full bg-primary" :style="{ width: row.totalWidth }"></span>
              </span>
              <span class="w-6 text-right font-bold text-heading tabular-nums">{{ row.total }}</span>
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
