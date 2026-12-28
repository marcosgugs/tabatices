<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useStockStore } from '@/stores/stock'
import { useDeleteConfirmationStore } from '@/stores/deleteConfirmation'
import { usePanelOrdersStore } from '@/stores/panelOrders'
import { formatCurrency } from '@/composables/useCurrency'
import { parseDateInputValue, toDateInputValue } from '@/composables/useDateInput'
import { describeStock } from '@/composables/useStock'
import SegmentedControl from '@/components/SegmentedControl.vue'
import type { StockMovement } from '@/types/panel'

const purchaseTab = 'Dar entrada'
const writeOffTab = 'Dar baixa'
const movementTabs = [purchaseTab, writeOffTab]
const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' })

const route = useRoute()
const stockStore = useStockStore()
const deleteConfirmationStore = useDeleteConfirmationStore()
const panelOrdersStore = usePanelOrdersStore()

const productId = String(route.params.id)
const todayInputValue = toDateInputValue(new Date())

const isReady = ref(false)
const loadErrorMessage = ref('')
const isSaving = ref(false)
const purchaseErrorMessage = ref('')
const writeOffErrorMessage = ref('')
const historyErrorMessage = ref('')
const movements = ref<StockMovement[]>([])

const selectedTab = ref(purchaseTab)
const writeOff = reactive({ quantity: '' as number | '', writtenOffOn: todayInputValue, reason: '' })
const purchase = reactive({
  quantity: '' as number | '',
  cost: '' as number | '',
  isUnitCost: false,
  purchasedOn: todayInputValue,
  notes: '',
})

const product = computed(() => stockStore.findProduct(productId))

const hasPurchaseQuantity = computed(() => Number.isInteger(purchase.quantity) && Number(purchase.quantity) > 0)

const purchaseTotalCost = computed<number | ''>({
  get: () => (purchase.isUnitCost ? convertPurchaseCost((unitCost, quantity) => unitCost * quantity) : purchase.cost),
  set: (cost) => Object.assign(purchase, { cost, isUnitCost: false }),
})

const purchaseUnitCost = computed<number | ''>({
  get: () => (purchase.isUnitCost ? purchase.cost : convertPurchaseCost((totalCost, quantity) => totalCost / quantity)),
  set: (cost) => Object.assign(purchase, { cost, isUnitCost: true }),
})

const purchaseRequirement = computed(() => {
  if (!hasPurchaseQuantity.value) return 'Informe quantas unidades chegaram.'
  if (purchase.cost === '' || purchase.cost < 0) return 'Informe quanto pagou, no total ou por unidade.'
  if (!purchase.purchasedOn) return 'Informe a data da compra.'
  return ''
})

const writeOffRequirement = computed(() => {
  const availableQuantity = Math.max(0, product.value?.quantity ?? 0)
  if (!Number.isInteger(writeOff.quantity) || Number(writeOff.quantity) <= 0) return 'Informe quantas unidades saíram.'
  if (Number(writeOff.quantity) > availableQuantity) return `Não dá para tirar mais do que tem no estoque (${availableQuantity}).`
  if (!writeOff.writtenOffOn) return 'Informe a data da baixa.'
  if (!writeOff.reason.trim()) return 'Informe o motivo.'
  return ''
})

const isPurchaseTab = computed(() => selectedTab.value === purchaseTab)
const isPurchaseSaveDisabled = computed(() => Boolean(purchaseRequirement.value) || isSaving.value)
const isWriteOffSaveDisabled = computed(() => Boolean(writeOffRequirement.value) || isSaving.value)

const history = computed(() =>
  movements.value.map((movement) => {
    const occurredOn = parseDateInputValue(movement.occurredOn)
    const order = panelOrdersStore.orders.find((currentOrder) => currentOrder.id === movement.orderId)
    return {
      id: movement.id,
      label: describeMovement(movement),
      orderCode: order?.code ?? '',
      dateLabel: occurredOn ? dateFormatter.format(occurredOn) : '',
      quantityLabel: `${movement.quantity > 0 ? '+' : '−'}${Math.abs(movement.quantity)}`,
      quantityClass: movement.quantity > 0 ? 'text-positive' : 'text-heading',
      costLabel:
        movement.totalCost === null ? '' : `${formatCurrency(movement.totalCost)} (${formatCurrency(movement.totalCost / movement.quantity)} cada)`,
      notes: movement.notes,
      isDeletable: movement.type !== 'order',
    }
  }),
)

function convertPurchaseCost(convert: (cost: number, quantity: number) => number): number | '' {
  if (purchase.cost === '' || !hasPurchaseQuantity.value) return ''
  return Number(convert(purchase.cost, Number(purchase.quantity)).toFixed(2))
}

function describeMovement(movement: StockMovement): string {
  if (movement.type === 'purchase') return 'Entrada'
  if (movement.type === 'order') return 'Pedido'
  return movement.quantity < 0 ? 'Baixa' : 'Ajuste'
}

async function load(): Promise<void> {
  loadErrorMessage.value = ''

  try {
    await stockStore.load()
    if (product.value) movements.value = await stockStore.loadMovements(productId)
    isReady.value = true
  } catch (error) {
    loadErrorMessage.value = (error as Error).message
  }
}

async function savePurchase(): Promise<void> {
  if (isPurchaseSaveDisabled.value) return

  isSaving.value = true
  purchaseErrorMessage.value = ''

  try {
    await stockStore.addPurchase(productId, {
      quantity: Number(purchase.quantity),
      totalCost: Number(purchaseTotalCost.value),
      purchasedOn: purchase.purchasedOn,
      notes: purchase.notes.trim(),
    })
    Object.assign(purchase, { quantity: '', cost: '', isUnitCost: false, purchasedOn: todayInputValue, notes: '' })
    movements.value = await stockStore.loadMovements(productId)
  } catch (error) {
    purchaseErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}

async function saveWriteOff(): Promise<void> {
  if (isWriteOffSaveDisabled.value) return

  isSaving.value = true
  writeOffErrorMessage.value = ''

  try {
    await stockStore.addWriteOff(productId, {
      quantity: Number(writeOff.quantity),
      writtenOffOn: writeOff.writtenOffOn,
      reason: writeOff.reason.trim(),
    })
    Object.assign(writeOff, { quantity: '', writtenOffOn: todayInputValue, reason: '' })
    movements.value = await stockStore.loadMovements(productId)
  } catch (error) {
    writeOffErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}

async function deleteMovement(movementId: string): Promise<void> {
  if (isSaving.value) return
  if (!(await deleteConfirmationStore.ask('Excluir essa movimentação?', 'O saldo e o custo médio são recalculados.'))) return

  isSaving.value = true
  historyErrorMessage.value = ''

  try {
    await stockStore.deleteMovement(productId, movementId)
    movements.value = await stockStore.loadMovements(productId)
  } catch (error) {
    historyErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-if="loadErrorMessage" class="flex flex-col items-center rounded-3xl bg-surface px-6 py-16 text-center shadow-card" role="alert">
    <p class="text-lg font-bold tracking-tight">{{ loadErrorMessage }}</p>
    <button type="button" class="panel-button-quiet mt-6" @click="load">Tentar de novo</button>
  </div>

  <p v-else-if="!isReady" class="text-subtle" role="status">Carregando estoque…</p>

  <div v-else-if="!product" class="flex flex-col items-center rounded-3xl bg-surface px-6 py-16 text-center shadow-card">
    <p class="text-xl font-semibold tracking-tight text-heading">Produto não encontrado.</p>
    <RouterLink :to="{ name: 'panel-stock' }" class="panel-button mt-8">Voltar para o estoque</RouterLink>
  </div>

  <div v-else>
    <RouterLink :to="{ name: 'panel-stock' }" class="panel-link text-sm">← Estoque</RouterLink>
    <h1 class="mt-3 text-[30px] leading-tight font-extrabold tracking-tight sm:text-[34px]">{{ product.name }}</h1>
    <p class="mt-2 text-subtle">
      <span class="font-semibold text-heading">{{ describeStock(product.quantity) }}</span>
      <template v-if="product.averageCost !== null"> · {{ formatCurrency(product.averageCost) }} cada, em média</template>
    </p>

    <div class="mt-10 max-w-3xl space-y-10">
      <section class="rounded-3xl bg-surface p-6 shadow-card sm:p-8" aria-label="Movimentar estoque">
        <SegmentedControl v-model="selectedTab" :options="movementTabs" label="Tipo de movimentação" />

        <form v-if="isPurchaseTab" novalidate @submit.prevent="savePurchase">
          <div class="mt-5 grid gap-5 sm:grid-cols-2">
            <div class="sm:col-span-2">
              <label for="purchase-quantity" class="panel-label">Quantas unidades chegaram</label>
              <input id="purchase-quantity" v-model.number="purchase.quantity" type="number" min="1" step="1" inputmode="numeric" class="panel-field mt-2" />
            </div>
            <div>
              <label for="purchase-total" class="panel-label">Total pago (R$)</label>
              <input id="purchase-total" v-model.number="purchaseTotalCost" type="number" min="0" step="0.01" inputmode="decimal" class="panel-field mt-2" />
            </div>
            <div>
              <label for="purchase-unit" class="panel-label">Valor por unidade (R$)</label>
              <input id="purchase-unit" v-model.number="purchaseUnitCost" type="number" min="0" step="0.01" inputmode="decimal" class="panel-field mt-2" />
            </div>
            <div>
              <label for="purchase-date" class="panel-label">Data da compra</label>
              <input id="purchase-date" v-model="purchase.purchasedOn" type="date" :max="todayInputValue" class="panel-field mt-2" />
            </div>
            <div>
              <label for="purchase-notes" class="panel-label">Observação</label>
              <input id="purchase-notes" v-model="purchase.notes" type="text" autocomplete="off" maxlength="200" placeholder="Loja, link, nota…" class="panel-field mt-2" />
            </div>
          </div>
          <div class="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button type="submit" class="panel-button" :disabled="isPurchaseSaveDisabled">Salvar entrada</button>
            <p v-if="purchaseRequirement" class="text-sm text-subtle">{{ purchaseRequirement }}</p>
          </div>
          <p v-if="purchaseErrorMessage" class="mt-3 text-sm text-negative" role="alert">{{ purchaseErrorMessage }}</p>
        </form>

        <form v-else novalidate @submit.prevent="saveWriteOff">
          <div class="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label for="write-off-quantity" class="panel-label">Quantas unidades saíram</label>
              <input id="write-off-quantity" v-model.number="writeOff.quantity" type="number" min="1" step="1" inputmode="numeric" class="panel-field mt-2" />
            </div>
            <div>
              <label for="write-off-date" class="panel-label">Data da baixa</label>
              <input id="write-off-date" v-model="writeOff.writtenOffOn" type="date" :max="todayInputValue" class="panel-field mt-2" />
            </div>
            <div class="sm:col-span-2">
              <label for="write-off-reason" class="panel-label">Motivo</label>
              <input id="write-off-reason" v-model="writeOff.reason" type="text" autocomplete="off" maxlength="200" placeholder="Estragou, brinde, uso próprio, contagem…" class="panel-field mt-2" />
            </div>
          </div>
          <div class="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button type="submit" class="panel-button" :disabled="isWriteOffSaveDisabled">Salvar baixa</button>
            <p v-if="writeOffRequirement" class="text-sm text-subtle">{{ writeOffRequirement }}</p>
          </div>
          <p v-if="writeOffErrorMessage" class="mt-3 text-sm text-negative" role="alert">{{ writeOffErrorMessage }}</p>
        </form>
      </section>

      <section aria-labelledby="stock-history-title">
        <h2 id="stock-history-title" class="text-xl font-semibold tracking-tight text-heading">Histórico</h2>
        <p v-if="historyErrorMessage" class="mt-3 text-sm text-negative" role="alert">{{ historyErrorMessage }}</p>
        <ul v-if="history.length" class="mt-3 divide-y divide-hairline border-y border-hairline">
          <li v-for="entry in history" :key="entry.id" class="flex items-start justify-between gap-4 py-4">
            <div class="min-w-0">
              <p class="text-[15px] font-semibold text-heading">
                {{ entry.label }}
                <RouterLink v-if="entry.orderCode" :to="{ name: 'panel-order', params: { code: entry.orderCode } }" class="panel-link">{{ entry.orderCode }}</RouterLink>
              </p>
              <p class="mt-0.5 flex flex-wrap gap-x-4 text-sm text-subtle">
                <span>{{ entry.dateLabel }}</span>
                <span v-if="entry.costLabel">{{ entry.costLabel }}</span>
                <span v-if="entry.notes" class="break-words">{{ entry.notes }}</span>
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-4">
              <span class="font-bold tabular-nums" :class="entry.quantityClass">{{ entry.quantityLabel }}</span>
              <button
                v-if="entry.isDeletable"
                type="button"
                class="text-sm text-subtle transition-colors hover:text-negative disabled:opacity-40"
                :disabled="isSaving"
                @click="deleteMovement(entry.id)"
              >
                Excluir
              </button>
            </div>
          </li>
        </ul>
        <p v-else class="mt-3 text-sm text-subtle">Nenhuma movimentação ainda.</p>
      </section>
    </div>
  </div>
</template>
