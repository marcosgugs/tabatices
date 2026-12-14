<script setup lang="ts">
import { computed } from 'vue'
import { formatCurrency } from '@/composables/useCurrency'
import type { NotebookUnit, SalesBucket } from '@/composables/usePanelMetrics'

const props = defineProps<{
  buckets: SalesBucket[]
}>()

const booksPerColumn = 24
const stackHeight = 240
const bookGap = 2
const minBookHeight = 7
const maxBookHeight = 16
const denseBucketCount = 8
const mobileLabelStep = 2
const coverShadeClasses = ['bg-kraft-1', 'bg-kraft-2', 'bg-kraft-3']
const jitterOffsets = [-3, 2, 0, -1, 3, -2, 1]
const dropDelayPerBook = 22
const dropDelayPerColumn = 45
const maxDropDelay = 1100
const pageEdgeClassByPaper: Record<string, string> = {
  Pautado: 'page-edge-lined',
  Pontilhado: 'page-edge-dotted',
}

function hashText(text: string): number {
  return [...text].reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) % 9973, 7)
}

function describeNotebookCount(notebookCount: number): string {
  return notebookCount === 1 ? '1 caderno' : `${notebookCount} cadernos`
}

const largestCount = computed(() => Math.max(0, ...props.buckets.map((bucket) => bucket.summary.notebookCount)))
const notebooksPerBook = computed(() => Math.max(1, Math.ceil(largestCount.value / booksPerColumn)))
const peakBucketIndex = computed(() => props.buckets.findIndex((bucket) => bucket.summary.notebookCount === largestCount.value))
const bookHeight = computed(() => {
  const tallestStack = Math.ceil(largestCount.value / notebooksPerBook.value)
  return Math.min(maxBookHeight, Math.max(minBookHeight, Math.floor(stackHeight / Math.max(tallestStack, 1)) - bookGap))
})

function buildBooks(notebooks: NotebookUnit[], columnIndex: number) {
  const representedNotebooks = notebooks.filter((_notebook, notebookIndex) => notebookIndex % notebooksPerBook.value === 0)
  return representedNotebooks.map((notebook, bookIndex) => {
    const shapeSeed = hashText(notebook.id)
    return {
      id: notebook.id,
      title: notebooksPerBook.value > 1 ? `${notebook.name} e outros` : `${notebook.name}, miolo ${notebook.paper.toLowerCase()} (${notebook.orderCode})`,
      coverClass: coverShadeClasses[hashText(notebook.name) % coverShadeClasses.length],
      pageEdgeClass: pageEdgeClassByPaper[notebook.paper] ?? '',
      style: {
        width: `${68 + (shapeSeed % 5) * 4}%`,
        height: `${bookHeight.value}px`,
        translate: `${jitterOffsets[shapeSeed % jitterOffsets.length]}px 0`,
        animationDelay: `${Math.min(bookIndex * dropDelayPerBook + columnIndex * dropDelayPerColumn, maxDropDelay)}ms`,
      },
    }
  })
}

const columns = computed(() => {
  const lastIndex = props.buckets.length - 1
  return props.buckets.map((bucket, columnIndex) => ({
    description: bucket.description,
    label: bucket.label,
    notebookLabel: describeNotebookCount(bucket.summary.notebookCount),
    revenueLabel: formatCurrency(bucket.summary.revenue),
    notebookCount: bucket.summary.notebookCount,
    isCountVisible: bucket.summary.notebookCount > 0 && (columnIndex === peakBucketIndex.value || columnIndex === lastIndex),
    books: buildBooks(bucket.notebooks, columnIndex),
    labelClass: props.buckets.length > denseBucketCount && columnIndex % mobileLabelStep === 1 ? 'invisible sm:visible' : '',
    tooltipClass: columnIndex === 0 ? 'left-0' : columnIndex === lastIndex ? 'right-0' : 'left-1/2 -translate-x-1/2',
  }))
})
</script>

<template>
  <div>
    <ul class="flex h-[300px] items-end gap-1 sm:gap-2" aria-label="Cadernos vendidos em cada período">
      <li v-for="column in columns" :key="column.description" class="h-full min-w-0 flex-1">
        <button
          type="button"
          class="group relative flex h-full w-full flex-col-reverse items-center gap-[2px] rounded-lg outline-none focus-visible:bg-primary-soft"
          :aria-label="`${column.description}: ${column.notebookLabel}, ${column.revenueLabel}`"
        >
          <span
            v-for="book in column.books"
            :key="book.id"
            :title="book.title"
            class="book-drop relative block max-w-[5.5rem] shrink-0 rounded-[2px] shadow-[0_1px_0_var(--color-hairline)] transition-[filter] group-hover:brightness-110"
            :class="book.coverClass"
            :style="book.style"
          >
            <span class="absolute inset-y-0 left-[16%] w-[3px] bg-heading/20"></span>
            <span class="absolute inset-y-[1.5px] right-[2px] w-[22%] rounded-[1px] bg-page" :class="book.pageEdgeClass"></span>
          </span>
          <span v-if="column.isCountVisible" class="mb-1 text-sm font-bold text-heading">{{ column.notebookCount }}</span>
          <span
            class="pointer-events-none absolute top-0 z-10 hidden rounded-xl border border-hairline bg-surface px-3.5 py-2.5 text-left whitespace-nowrap shadow-card group-hover:block group-focus-visible:block"
            :class="column.tooltipClass"
          >
            <span class="block text-base font-bold text-heading">{{ column.notebookLabel }}</span>
            <span class="block text-xs text-subtle">{{ column.description }}</span>
            <span class="mt-1 block text-xs text-heading">{{ column.revenueLabel }}</span>
          </span>
        </button>
      </li>
    </ul>

    <div class="h-1.5 rounded-full bg-hairline" aria-hidden="true"></div>

    <ol class="mt-2 flex gap-1 sm:gap-2" aria-hidden="true">
      <li v-for="column in columns" :key="column.description" class="min-w-0 flex-1 truncate text-center text-xs text-subtle" :class="column.labelClass">
        {{ column.label }}
      </li>
    </ol>

    <div class="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-subtle">
      <span class="flex items-center gap-2">
        <span class="h-2.5 w-3.5 rounded-[2px] bg-page page-edge-lined ring-1 ring-hairline" aria-hidden="true"></span>
        Miolo pautado
      </span>
      <span class="flex items-center gap-2">
        <span class="h-2.5 w-3.5 rounded-[2px] page-edge-dotted ring-1 ring-hairline" aria-hidden="true"></span>
        Miolo pontilhado
      </span>
      <span class="flex items-center gap-2">
        <span class="h-2.5 w-3.5 rounded-[2px] bg-page ring-1 ring-hairline" aria-hidden="true"></span>
        Miolo liso
      </span>
      <span v-if="notebooksPerBook > 1">Cada caderninho representa {{ notebooksPerBook }} cadernos vendidos</span>
    </div>
  </div>
</template>
