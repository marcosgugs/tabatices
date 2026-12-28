<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useStockStore } from '@/stores/stock'
import { findStockKind } from '@/data/stockKinds'
import { matchesSearch } from '@/composables/useTextSearch'
import { formatCurrency } from '@/composables/useCurrency'
import { calculateStockValue, describeStock, needsRestock } from '@/composables/useStock'
import type { StockProduct } from '@/types/panel'

type StockFilter = 'active' | 'restock' | 'archived'

const stockStore = useStockStore()
const { products } = storeToRefs(stockStore)

const isLoaded = ref(false)
const loadErrorMessage = ref('')
const searchTerm = ref('')
const selectedFilter = ref<StockFilter>('active')

const searchedProducts = computed(() =>
  products.value.filter((product) => matchesSearch(searchTerm.value, [product.name, findStockKind(product.kind).label])),
)

const productsByFilter = computed<Record<StockFilter, StockProduct[]>>(() => ({
  active: searchedProducts.value.filter((product) => !product.isArchived),
  restock: searchedProducts.value.filter(needsRestock),
  archived: searchedProducts.value.filter((product) => product.isArchived),
}))

const filters = computed(() => [
  { value: 'active' as const, label: 'Todos', count: productsByFilter.value.active.length },
  { value: 'restock' as const, label: 'Hora de repor', count: productsByFilter.value.restock.length },
  { value: 'archived' as const, label: 'Arquivados', count: productsByFilter.value.archived.length },
])

const stockItems = computed(() =>
  productsByFilter.value[selectedFilter.value].map((product) => ({
    product,
    kindLabel: findStockKind(product.kind).label,
    statusLabel: describeStatus(product),
    minimumLabel: product.minimumQuantity || '–',
    costLabel: product.averageCost === null ? '–' : formatCurrency(product.averageCost),
  })),
)

const stockValue = computed(() => calculateStockValue(products.value))

function describeStatus(product: StockProduct): string {
  if (product.quantity <= 0) return describeStock(product.quantity)
  return needsRestock(product) ? 'Repor' : ''
}

async function load(): Promise<void> {
  loadErrorMessage.value = ''

  try {
    await stockStore.load()
    isLoaded.value = true
  } catch (error) {
    loadErrorMessage.value = (error as Error).message
  }
}

onMounted(load)
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-[30px] leading-tight font-extrabold tracking-tight sm:text-[34px]">Estoque</h1>
      <RouterLink :to="{ name: 'panel-stock-product-new' }" class="panel-button">Novo produto</RouterLink>
    </div>
    <p class="mt-2 text-subtle">Cada pedido lançado dá baixa sozinho. Cancelar ou excluir o pedido devolve os produtos.</p>

    <div v-if="loadErrorMessage" class="mt-8 flex flex-col items-center rounded-3xl bg-surface px-6 py-16 text-center shadow-card" role="alert">
      <p class="text-lg font-bold tracking-tight">{{ loadErrorMessage }}</p>
      <button type="button" class="panel-button-quiet mt-6" @click="load">Tentar de novo</button>
    </div>

    <p v-else-if="!isLoaded" class="mt-8 text-subtle" role="status">Carregando estoque…</p>

    <template v-else>
      <label for="stock-search" class="sr-only">Buscar produto</label>
      <input id="stock-search" v-model="searchTerm" type="search" autocomplete="off" placeholder="Buscar por nome ou tipo" class="panel-field mt-8" />

      <div class="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div role="group" aria-label="Filtrar produtos" class="flex flex-wrap gap-2">
          <button
            v-for="filter in filters"
            :key="filter.value"
            type="button"
            :aria-pressed="selectedFilter === filter.value"
            class="rounded-full border px-4 py-2 text-[14px] font-medium transition duration-300 ease-apple"
            :class="selectedFilter === filter.value ? 'border-primary bg-primary text-white' : 'border-hairline bg-surface text-subtle hover:border-primary/40 hover:text-heading'"
            @click="selectedFilter = filter.value"
          >
            {{ filter.label }}
            <span class="ml-1 tabular-nums opacity-70">{{ filter.count }}</span>
          </button>
        </div>
        <p class="text-[15px] text-subtle"><span class="font-semibold text-heading">{{ formatCurrency(stockValue) }}</span> em estoque</p>
      </div>

      <div v-if="stockItems.length" class="mt-6 rounded-3xl bg-surface px-5 py-2 shadow-card sm:px-6">
        <table class="w-full text-[15px]">
          <thead>
            <tr class="text-left text-xs text-subtle">
              <th scope="col" class="py-3 font-semibold">Produto</th>
              <th scope="col" class="hidden px-4 py-3 text-right font-semibold md:table-cell">Mínimo</th>
              <th scope="col" class="hidden px-4 py-3 text-right font-semibold md:table-cell">Custo médio</th>
              <th scope="col" class="py-3 pl-4 text-right font-semibold">Estoque</th>
              <th scope="col" class="hidden py-3 pl-6 md:table-cell"><span class="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-hairline border-t border-hairline">
            <tr v-for="stockItem in stockItems" :key="stockItem.product.id">
              <th scope="row" class="py-3 text-left font-normal">
                <RouterLink
                  :to="{ name: 'panel-stock-product', params: { id: stockItem.product.id } }"
                  class="font-semibold text-heading transition-colors hover:text-primary"
                >
                  {{ stockItem.product.name }}
                </RouterLink>
                <span class="flex flex-wrap items-center gap-x-3 text-sm text-subtle">
                  {{ stockItem.kindLabel }}
                  <span v-if="stockItem.statusLabel" class="font-semibold text-negative">{{ stockItem.statusLabel }}</span>
                </span>
              </th>
              <td class="hidden px-4 py-3 text-right text-subtle tabular-nums md:table-cell">{{ stockItem.minimumLabel }}</td>
              <td class="hidden px-4 py-3 text-right text-subtle tabular-nums md:table-cell">{{ stockItem.costLabel }}</td>
              <td class="py-3 pl-4 text-right text-lg font-bold tabular-nums" :class="stockItem.statusLabel ? 'text-negative' : 'text-heading'">
                {{ stockItem.product.quantity }}
              </td>
              <td class="hidden py-3 pl-6 text-right md:table-cell">
                <RouterLink :to="{ name: 'panel-stock-product', params: { id: stockItem.product.id } }" class="panel-link text-sm whitespace-nowrap">
                  Entrada e edição<span class="sr-only"> de {{ stockItem.product.name }}</span>
                </RouterLink>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-else class="mt-6 rounded-3xl bg-surface px-6 py-16 text-center text-subtle shadow-card">Nenhum produto por aqui.</p>
    </template>
  </div>
</template>
