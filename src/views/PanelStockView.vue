<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { usePaperStockStore } from '@/stores/paperStock'
import { products } from '@/data/products'
import { publicAsset } from '@/composables/usePublicAsset'
import { describeNotebookCount } from '@/composables/useOrderSummary'
import { describeStock } from '@/composables/usePaperStock'
import QuantityStepper from '@/components/QuantityStepper.vue'

const maxStockQuantity = 9999

const paperStockStore = usePaperStockStore()
const { quantityByPaper } = storeToRefs(paperStockStore)

const isLoaded = ref(false)
const loadErrorMessage = ref('')
const saveErrorMessage = ref('')
const desiredQuantities = ref<Record<string, number>>({})

const stockItems = computed(() =>
  products[0].paperOptions.map((option) => {
    const quantity = desiredQuantities.value[option.label] ?? quantityByPaper.value.get(option.label) ?? 0
    return {
      paper: option.label,
      imageUrl: publicAsset(option.image),
      quantity,
      description: describeStock(quantity),
      isUnavailable: quantity <= 0,
    }
  }),
)

const totalAvailable = computed(() => stockItems.value.reduce((total, stockItem) => total + Math.max(0, stockItem.quantity), 0))

async function load(): Promise<void> {
  loadErrorMessage.value = ''

  try {
    await paperStockStore.load()
    isLoaded.value = true
  } catch (error) {
    loadErrorMessage.value = (error as Error).message
  }
}

async function changeQuantity(paper: string, quantity: number): Promise<void> {
  const isAlreadySaving = paper in desiredQuantities.value
  desiredQuantities.value[paper] = quantity
  if (isAlreadySaving) return

  saveErrorMessage.value = ''

  try {
    while (desiredQuantities.value[paper] !== quantityByPaper.value.get(paper)) {
      await paperStockStore.updateQuantity(paper, desiredQuantities.value[paper])
    }
  } catch (error) {
    saveErrorMessage.value = (error as Error).message
  } finally {
    delete desiredQuantities.value[paper]
  }
}

onMounted(load)
</script>

<template>
  <div>
    <h1 class="text-[30px] leading-tight font-extrabold tracking-tight sm:text-[34px]">Estoque</h1>
    <p class="mt-2 text-subtle">Cada pedido lançado dá baixa sozinho. Cancelar ou excluir o pedido devolve os cadernos.</p>

    <div v-if="loadErrorMessage" class="mt-8 flex flex-col items-center rounded-3xl bg-surface px-6 py-16 text-center shadow-card" role="alert">
      <p class="text-lg font-bold tracking-tight">{{ loadErrorMessage }}</p>
      <button type="button" class="panel-button-quiet mt-6" @click="load">Tentar de novo</button>
    </div>

    <p v-else-if="!isLoaded" class="mt-8 text-subtle" role="status">Carregando estoque…</p>

    <template v-else>
      <p class="mt-8 text-[15px] text-subtle" role="status">
        <span class="font-semibold text-heading">{{ describeNotebookCount(totalAvailable) }}</span> em estoque
      </p>
      <p v-if="saveErrorMessage" class="mt-4 text-sm text-negative" role="alert">{{ saveErrorMessage }}</p>

      <ul class="mt-4 grid gap-4 lg:grid-cols-3">
        <li v-for="stockItem in stockItems" :key="stockItem.paper" class="rounded-3xl bg-surface p-6 shadow-card">
          <div class="flex items-center gap-4">
            <img :src="stockItem.imageUrl" alt="" width="48" height="60" class="h-15 w-12 shrink-0 rounded-xl object-cover" />
            <div class="min-w-0">
              <h2 class="text-[15px] font-semibold text-heading">{{ stockItem.paper }}</h2>
              <p class="text-xl font-bold tracking-tight tabular-nums" :class="stockItem.isUnavailable ? 'text-negative' : 'text-heading'">
                {{ stockItem.description }}
              </p>
            </div>
          </div>

          <div role="group" :aria-label="`Estoque do miolo ${stockItem.paper.toLowerCase()}`" class="mt-6">
            <QuantityStepper
              :model-value="stockItem.quantity"
              :min="0"
              :max="maxStockQuantity"
              @update:model-value="changeQuantity(stockItem.paper, $event)"
            />
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>
