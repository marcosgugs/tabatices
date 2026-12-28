<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useCustomersStore } from '@/stores/customers'
import { usePanelOrdersStore } from '@/stores/panelOrders'
import { useArtsStore } from '@/stores/arts'
import { useStockStore } from '@/stores/stock'
import { findOrderStatus } from '@/data/orderStatuses'
import { findStockKind } from '@/data/stockKinds'
import { formatCurrency } from '@/composables/useCurrency'
import { describeNotebookCount, describeOrderCount, notebookUnitCost, orderCost } from '@/composables/useOrderSummary'
import { parseDateInputValue, toDateInputValue } from '@/composables/useDateInput'
import { calculateStockLevelPercent, describeMinimumStatus, findLowStockProducts, minimumMarkPercent, needsRestock } from '@/composables/useStock'
import { describeArtCount, isArtPaid } from '@/composables/useArtSummary'
import { publicAsset } from '@/composables/usePublicAsset'
import {
  buildCustomPeriod,
  calculateChangePercent,
  countReturningCustomers,
  crossCoversAndPapers,
  customPeriodLabel,
  filterSalesInRange,
  findPeriodRange,
  findTopCombination,
  foldTail,
  groupSalesByBucket,
  isSold,
  metricsPeriods,
  paperLabels,
  rankCustomersByRevenue,
  rankStates,
  splitDeliveries,
  splitPapers,
  splitPayments,
  summarizeOpenOrders,
  summarizeSales,
  type SalesSummary,
  type ShareSlice,
} from '@/composables/usePanelMetrics'
import SegmentedControl from '@/components/SegmentedControl.vue'
import RankedBars from '@/components/RankedBars.vue'
import ShareBar, { type ShareBarSlice } from '@/components/ShareBar.vue'
import NotebookStackChart from '@/components/NotebookStackChart.vue'
import CoverPaperMatrix from '@/components/CoverPaperMatrix.vue'
import Sparkline from '@/components/Sparkline.vue'
import PanelIcon, { type PanelIconName } from '@/components/PanelIcon.vue'

interface Change {
  badge: string
  context: string
  toneClass: string
}

interface MetricTile {
  label: string
  value: string
  icon: PanelIconName
  change: Change | null
  trend: number[]
  isWide?: boolean
}

const rankingLimit = 8
const matrixRowLimit = 8
const customerRankingLimit = 5
const lowStockLimit = 10
const restockTone = { tintClass: 'bg-negative/10 text-negative', textClass: 'text-negative', fillClass: 'bg-negative' }
const nearMinimumTone = { tintClass: 'bg-status-payment/10 text-status-payment', textClass: 'text-status-payment', fillClass: 'bg-status-payment' }
const minimumMarkStyle = { left: `${minimumMarkPercent}%` }
const unchangedThreshold = 0.5
const defaultCustomDays = 29
const integerFormatter = new Intl.NumberFormat('pt-BR')
const percentFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const todayFormatter = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
const chartFillClasses = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3']
const paperFillClasses = ['bg-page page-edge-lined ring-1 ring-inset ring-hairline', 'page-edge-dotted ring-1 ring-inset ring-hairline', 'bg-page ring-1 ring-inset ring-hairline']
const neutralToneClass = 'bg-canvas text-subtle'

const customersStore = useCustomersStore()
const { orders } = storeToRefs(usePanelOrdersStore())
const { arts } = storeToRefs(useArtsStore())
const stockStore = useStockStore()
const { products: stockProducts, isLoaded: isStockLoaded } = storeToRefs(stockStore)
const stockErrorMessage = ref('')

const now = new Date()
const todayLabel = todayFormatter.format(now)

const todayInputValue = toDateInputValue(now)
const periodLabels = [...metricsPeriods.map((period) => period.label), customPeriodLabel]
const selectedPeriodLabel = ref(periodLabels[0])
const customFirstDay = ref(toDateInputValue(new Date(now.getFullYear(), now.getMonth(), now.getDate() - defaultCustomDays)))
const customLastDay = ref(todayInputValue)

const isCustomPeriod = computed(() => selectedPeriodLabel.value === customPeriodLabel)
const presetPeriod = computed(() => metricsPeriods.find((period) => period.label === selectedPeriodLabel.value) ?? metricsPeriods[0])
const customPeriod = computed(() => {
  const firstDay = parseDateInputValue(customFirstDay.value) ?? now
  const lastDay = parseDateInputValue(customLastDay.value) ?? now
  return firstDay <= lastDay ? buildCustomPeriod(firstDay, lastDay) : buildCustomPeriod(lastDay, firstDay)
})

const soldOrders = computed(() => orders.value.filter(isSold))
const paidArts = computed(() => arts.value.filter(isArtPaid))
const activePeriod = computed(() => (isCustomPeriod.value ? customPeriod.value.period : presetPeriod.value))
const periodRange = computed(() => (isCustomPeriod.value ? customPeriod.value.range : findPeriodRange(presetPeriod.value, [...soldOrders.value, ...paidArts.value], now)))
const periodOrders = computed(() => filterSalesInRange(soldOrders.value, periodRange.value.start, periodRange.value.end ?? undefined))
const periodArts = computed(() => filterSalesInRange(paidArts.value, periodRange.value.start, periodRange.value.end ?? undefined))

const currentSummary = computed(() => summarizeSales(periodOrders.value, periodArts.value))
const previousSummary = computed(() => {
  const { previousStart, start } = periodRange.value
  if (!previousStart) return null
  return summarizeSales(filterSalesInRange(soldOrders.value, previousStart, start), filterSalesInRange(paidArts.value, previousStart, start))
})
const lastMoment = computed(() => (periodRange.value.end ? new Date(periodRange.value.end.getTime() - 1) : now))
const salesBuckets = computed(() =>
  groupSalesByBucket(periodOrders.value, periodArts.value, periodRange.value.start, lastMoment.value, activePeriod.value.bucketSize),
)

function describeChange(metric: keyof SalesSummary, isIncreaseGood: boolean): Change | null {
  const previous = previousSummary.value
  if (!previous) return null

  const change = calculateChangePercent(currentSummary.value[metric], previous[metric])
  const { comparisonLabel } = activePeriod.value
  if (change === null) return { badge: '', context: 'Sem vendas no período anterior', toneClass: neutralToneClass }
  if (Math.abs(change) < unchangedThreshold) return { badge: '0%', context: comparisonLabel, toneClass: neutralToneClass }

  const isIncrease = change > 0
  return {
    badge: `${isIncrease ? '↑' : '↓'} ${percentFormatter.format(Math.abs(change))}%`,
    context: comparisonLabel,
    toneClass: isIncrease === isIncreaseGood ? 'bg-positive/10 text-positive' : 'bg-negative/10 text-negative',
  }
}

function buildMetricTile(label: string, value: string, icon: PanelIconName, metric: keyof SalesSummary, isIncreaseGood: boolean): MetricTile {
  return {
    label,
    value,
    icon,
    change: describeChange(metric, isIncreaseGood),
    trend: salesBuckets.value.map((bucket) => bucket.summary[metric]),
  }
}

const notebookChange = computed(() => describeChange('notebookCount', true))

const metricTiles = computed<MetricTile[]>(() => {
  const summary = currentSummary.value
  return [
    buildMetricTile('Faturamento', formatCurrency(summary.revenue), 'coin', 'revenue', true),
    buildMetricTile('Lucro', formatCurrency(summary.profit), 'trend', 'profit', true),
    buildMetricTile('Pedidos', integerFormatter.format(summary.orderCount), 'bag', 'orderCount', true),
    buildMetricTile('Ticket médio', formatCurrency(summary.averageTicket), 'tag', 'averageTicket', true),
    buildMetricTile('Descontos dados', formatCurrency(summary.discountTotal), 'percent', 'discountTotal', false),
    buildMetricTile('Clientes', integerFormatter.format(summary.customerCount), 'customers', 'customerCount', true),
    {
      ...buildMetricTile('Artes', `${integerFormatter.format(summary.artCount)} · ${formatCurrency(summary.artRevenue)}`, 'brush', 'artRevenue', true),
      isWide: true,
    },
  ]
})

const profitNote = `O lucro desconta o que você pagou nos produtos lançados no pedido. Para o que não foi lançado, usa valores fixos: ${formatCurrency(notebookUnitCost)} por caderno (caderno, saquinho e caixa) e ${formatCurrency(orderCost)} por pedido (etiqueta, seda, caneta e fita). Também saem os juros que ficam com a maquininha e o frete. As artes entram no faturamento e no lucro, mas não no ticket médio.`

const statusCards = computed(() =>
  summarizeOpenOrders(orders.value)
    .filter((summary) => summary.status !== 'awaiting_art' || summary.orderCount > 0)
    .map((summary) => ({ ...summary, statusOption: findOrderStatus(summary.status) })),
)
const openOrderCount = computed(() => statusCards.value.reduce((total, card) => total + card.orderCount, 0))
const artsAwaitingPaymentCount = computed(() => arts.value.filter((art) => art.status === 'awaiting_payment').length)
const artsInProductionCount = computed(() => arts.value.filter((art) => art.status === 'in_production').length)
const openArtCount = computed(() => artsAwaitingPaymentCount.value + artsInProductionCount.value)

const lowStockProducts = computed(() => findLowStockProducts(stockProducts.value))
const lowStockCards = computed(() =>
  lowStockProducts.value.slice(0, lowStockLimit).map((product) => ({
    ...product,
    icon: findStockKind(product.kind).icon,
    statusLabel: describeMinimumStatus(product),
    levelStyle: { width: `${calculateStockLevelPercent(product)}%` },
    tone: needsRestock(product) ? restockTone : nearMinimumTone,
  })),
)
const stockLinkLabel = computed(() =>
  lowStockProducts.value.length > lowStockLimit ? `Ver todos os ${lowStockProducts.value.length}` : 'Ver estoque',
)

function paintSlices(slices: ShareSlice[], fillClasses: string[]): ShareBarSlice[] {
  return slices.map((slice, sliceIndex) => ({ ...slice, fillClass: fillClasses[sliceIndex] }))
}

const paperSlices = computed(() => paintSlices(splitPapers(periodOrders.value), paperFillClasses))
const paymentSlices = computed(() => paintSlices(splitPayments(periodOrders.value), chartFillClasses))
const deliverySlices = computed(() => paintSlices(splitDeliveries(periodOrders.value), chartFillClasses))

const coverPaperRows = computed(() => crossCoversAndPapers(periodOrders.value))
const visibleCoverPaperRows = computed(() => coverPaperRows.value.slice(0, matrixRowLimit))
const topCombination = computed(() => findTopCombination(coverPaperRows.value))

const stateRanking = computed(() => foldTail(rankStates(periodOrders.value, customersStore.findCustomer), rankingLimit))
const customerRanking = computed(() => rankCustomersByRevenue(periodOrders.value, customersStore.findCustomer).slice(0, customerRankingLimit))
const returningCustomerCount = computed(() => countReturningCustomers(periodOrders.value, soldOrders.value))

onMounted(() => {
  stockStore.load().catch((error: Error) => {
    stockErrorMessage.value = error.message
  })
})
</script>

<template>
  <div>
    <header>
      <p class="text-sm text-subtle first-letter:uppercase">{{ todayLabel }}</p>
      <h1 class="mt-1 text-[30px] leading-tight font-extrabold tracking-tight sm:text-[34px]">Visão geral</h1>
    </header>

    <section class="mt-8" aria-labelledby="pipeline-title">
      <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="pipeline-title" class="text-lg font-bold tracking-tight">Na bancada agora</h2>
        <p class="text-sm text-subtle">{{ describeOrderCount(openOrderCount) }} e {{ describeArtCount(openArtCount) }} em andamento</p>
      </div>
      <ul class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        <li>
          <RouterLink :to="{ name: 'panel-arts' }" class="group flex h-full flex-col rounded-2xl bg-surface p-5 shadow-card">
            <span class="flex size-10 items-center justify-center rounded-xl bg-status-art/10 text-status-art" aria-hidden="true">
              <PanelIcon name="brush" class="size-5" />
            </span>
            <span class="mt-4 text-[28px] leading-none font-extrabold tracking-tight">{{ openArtCount }}</span>
            <span class="mt-2 text-sm leading-snug font-semibold transition-colors group-hover:text-primary">Artes em aberto</span>
            <span class="mt-0.5 text-sm text-subtle">{{ artsAwaitingPaymentCount }} a pagar, {{ artsInProductionCount }} em produção</span>
          </RouterLink>
        </li>
        <li v-for="card in statusCards" :key="card.status" class="flex flex-col rounded-2xl bg-surface p-5 shadow-card">
          <span class="flex size-10 items-center justify-center rounded-xl" :class="card.statusOption.tintClass" aria-hidden="true">
            <PanelIcon :name="card.statusOption.icon" class="size-5" />
          </span>
          <p class="mt-4 text-[28px] leading-none font-extrabold tracking-tight">{{ card.orderCount }}</p>
          <p class="mt-2 text-sm leading-snug font-semibold">{{ card.statusOption.label }}</p>
          <p class="mt-0.5 text-sm text-subtle">{{ describeNotebookCount(card.notebookCount) }}</p>
        </li>
      </ul>
    </section>

    <section class="mt-10" aria-labelledby="low-stock-title">
      <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="low-stock-title" class="text-lg font-bold tracking-tight">Estoque baixo</h2>
        <RouterLink :to="{ name: 'panel-stock' }" class="panel-link text-sm">{{ stockLinkLabel }}</RouterLink>
      </div>
      <p v-if="stockErrorMessage" class="mt-3 text-sm text-negative" role="alert">{{ stockErrorMessage }}</p>
      <ul v-else-if="lowStockCards.length" class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        <li v-for="card in lowStockCards" :key="card.id">
          <RouterLink
            :to="{ name: 'panel-stock-movements', params: { id: card.id } }"
            class="group flex h-full flex-col rounded-2xl bg-surface p-5 shadow-card"
          >
            <span class="flex size-10 items-center justify-center rounded-xl" :class="card.tone.tintClass" aria-hidden="true">
              <PanelIcon :name="card.icon" class="size-5" />
            </span>
            <span class="mt-4 text-[28px] leading-none font-extrabold tracking-tight">{{ card.quantity }}</span>
            <span class="mt-2 mb-4 text-sm leading-snug font-semibold transition-colors group-hover:text-primary">{{ card.name }}</span>
            <span class="relative mt-auto block h-1.5 rounded-full bg-canvas" aria-hidden="true">
              <span class="block h-full rounded-full" :class="card.tone.fillClass" :style="card.levelStyle"></span>
              <span class="absolute -top-1 h-3.5 w-0.5 rounded-full bg-heading" :style="minimumMarkStyle"></span>
            </span>
            <span class="mt-3 text-sm font-semibold" :class="card.tone.textClass">{{ card.statusLabel }}</span>
            <span class="text-sm text-subtle">Mínimo {{ card.minimumQuantity }}</span>
          </RouterLink>
        </li>
      </ul>
      <div v-else-if="isStockLoaded" class="mt-4 flex items-center gap-4 rounded-2xl bg-surface p-5 shadow-card">
        <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-status-delivered/10 text-status-delivered" aria-hidden="true">
          <PanelIcon name="check" class="size-5" />
        </span>
        <p class="text-sm">
          <span class="block font-semibold">Nenhum produto perto do mínimo</span>
          <span class="block text-subtle">O aviso vale para produtos com estoque mínimo definido.</span>
        </p>
      </div>
    </section>

    <div class="mt-12 flex flex-wrap items-center justify-between gap-4">
      <h2 class="text-lg font-bold tracking-tight">Vendas</h2>
      <div class="flex w-full flex-wrap items-center justify-end gap-3 sm:w-auto">
        <div class="w-full sm:w-[29rem]">
          <SegmentedControl v-model="selectedPeriodLabel" :options="periodLabels" label="Período das vendas" size="compact" />
        </div>
        <div v-if="isCustomPeriod" class="flex w-full items-center gap-2 sm:w-auto">
          <label for="custom-first-day" class="sr-only">Primeiro dia</label>
          <input id="custom-first-day" v-model="customFirstDay" type="date" :max="customLastDay || todayInputValue" class="panel-field py-2 sm:w-40" />
          <span class="text-sm text-subtle">até</span>
          <label for="custom-last-day" class="sr-only">Último dia</label>
          <input id="custom-last-day" v-model="customLastDay" type="date" :min="customFirstDay" :max="todayInputValue" class="panel-field py-2 sm:w-40" />
        </div>
      </div>
    </div>

    <div class="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <section class="rounded-3xl bg-surface p-6 shadow-card sm:p-8" aria-labelledby="shelf-title">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 id="shelf-title" class="text-[15px] font-semibold text-subtle">Cadernos vendidos</h3>
            <p class="mt-2 text-[44px] leading-none font-extrabold tracking-tight">{{ integerFormatter.format(currentSummary.notebookCount) }}</p>
            <p class="mt-2 text-sm text-subtle">{{ activePeriod.headlineSuffix }}</p>
          </div>
          <p v-if="notebookChange" class="flex flex-wrap items-center justify-end gap-2 text-sm">
            <span v-if="notebookChange.badge" class="rounded-full px-2.5 py-1 font-bold" :class="notebookChange.toneClass">{{ notebookChange.badge }}</span>
            <span class="text-subtle">{{ notebookChange.context }}</span>
          </p>
        </div>

        <NotebookStackChart v-if="currentSummary.notebookCount" :key="`${activePeriod.id}-${activePeriod.headlineSuffix}`" :buckets="salesBuckets" class="mt-8" />
        <p v-else class="mt-8 rounded-2xl bg-canvas px-5 py-10 text-center text-subtle">Nenhum caderno vendido nesse período.</p>

        <details v-if="currentSummary.notebookCount" class="mt-6 text-sm">
          <summary class="panel-link w-fit cursor-pointer">Ver em tabela</summary>
          <div class="mt-3 overflow-x-auto">
            <table class="w-full text-left">
              <thead class="text-subtle">
                <tr>
                  <th scope="col" class="py-2 pr-4 font-semibold">Período</th>
                  <th scope="col" class="py-2 pr-4 text-right font-semibold">Cadernos</th>
                  <th scope="col" class="py-2 pr-4 text-right font-semibold">Pedidos</th>
                  <th scope="col" class="py-2 pr-4 text-right font-semibold">Faturamento</th>
                  <th scope="col" class="py-2 text-right font-semibold">Lucro</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-hairline tabular-nums">
                <tr v-for="bucket in salesBuckets" :key="bucket.description">
                  <td class="py-2 pr-4 whitespace-nowrap first-letter:uppercase">{{ bucket.description }}</td>
                  <td class="py-2 pr-4 text-right">{{ bucket.summary.notebookCount }}</td>
                  <td class="py-2 pr-4 text-right">{{ bucket.summary.orderCount }}</td>
                  <td class="py-2 pr-4 text-right whitespace-nowrap">{{ formatCurrency(bucket.summary.revenue) }}</td>
                  <td class="py-2 text-right whitespace-nowrap">{{ formatCurrency(bucket.summary.profit) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section aria-label="Indicadores do período">
        <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-2">
          <li v-for="tile in metricTiles" :key="tile.label" class="flex flex-col rounded-2xl bg-surface p-4 shadow-card sm:p-5" :class="{ 'col-span-full': tile.isWide }">
            <div class="flex items-start justify-between gap-2">
              <p class="text-sm font-semibold text-subtle">{{ tile.label }}</p>
              <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary" aria-hidden="true">
                <PanelIcon :name="tile.icon" class="size-[18px]" />
              </span>
            </div>
            <p class="mt-2 text-xl font-extrabold tracking-tight whitespace-nowrap">{{ tile.value }}</p>
            <p v-if="tile.change" class="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
              <span v-if="tile.change.badge" class="rounded-full px-2 py-0.5 font-bold" :class="tile.change.toneClass">{{ tile.change.badge }}</span>
              <span class="text-subtle">{{ tile.change.context }}</span>
            </p>
            <Sparkline :values="tile.trend" class="mt-auto pt-4" />
          </li>
        </ul>
        <p class="mt-3 px-1 text-xs leading-relaxed text-subtle">{{ profitNote }}</p>
      </section>
    </div>

    <div class="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <section class="rounded-3xl bg-surface p-6 shadow-card sm:p-8" aria-labelledby="matrix-title">
        <h3 id="matrix-title" class="text-lg font-bold tracking-tight">Capa e miolo</h3>
        <p class="mt-1 text-sm text-subtle">Quantos cadernos de cada capa saíram com cada miolo.</p>

        <template v-if="topCombination">
          <div class="mt-6 flex items-center gap-4 rounded-2xl bg-primary-soft p-4">
            <img :src="publicAsset(topCombination.image)" alt="" width="40" height="52" class="h-13 w-10 shrink-0 rounded-md object-cover" />
            <div class="min-w-0">
              <p class="text-xs font-semibold text-primary">Combinação que mais vende</p>
              <p class="mt-0.5 font-bold">{{ topCombination.label }} com miolo {{ topCombination.paper.toLowerCase() }}</p>
              <p class="text-sm text-subtle">{{ describeNotebookCount(topCombination.notebookCount) }} no período</p>
            </div>
          </div>
          <CoverPaperMatrix :rows="visibleCoverPaperRows" :papers="paperLabels" class="mt-5" />
          <p v-if="coverPaperRows.length > matrixRowLimit" class="mt-3 text-xs text-subtle">Mostrando as {{ matrixRowLimit }} capas que mais venderam.</p>
        </template>
        <p v-else class="mt-6 rounded-2xl bg-canvas px-5 py-10 text-center text-subtle">Nenhum caderno vendido nesse período.</p>
      </section>

      <section class="space-y-8 rounded-3xl bg-surface p-6 shadow-card sm:p-8" aria-label="Como as pessoas compram">
        <div>
          <h3 class="text-lg font-bold tracking-tight">Miolo</h3>
          <ShareBar :slices="paperSlices" :unit-label="describeNotebookCount" class="mt-4" />
        </div>
        <div>
          <h3 class="text-lg font-bold tracking-tight">Pagamento</h3>
          <ShareBar :slices="paymentSlices" :unit-label="describeOrderCount" class="mt-4" />
        </div>
        <div>
          <h3 class="text-lg font-bold tracking-tight">Entrega</h3>
          <ShareBar :slices="deliverySlices" :unit-label="describeOrderCount" class="mt-4" />
        </div>
      </section>
    </div>

    <div class="mt-4 grid gap-4 md:grid-cols-2">
      <section class="rounded-3xl bg-surface p-6 shadow-card sm:p-8" aria-labelledby="state-ranking-title">
        <h3 id="state-ranking-title" class="text-lg font-bold tracking-tight">Estados</h3>
        <p class="mt-1 text-sm text-subtle">Pedidos pelo endereço do cliente.</p>
        <RankedBars :rows="stateRanking" class="mt-6" />
      </section>

      <section class="rounded-3xl bg-surface p-6 shadow-card sm:p-8" aria-labelledby="customer-ranking-title">
        <h3 id="customer-ranking-title" class="text-lg font-bold tracking-tight">Quem mais comprou</h3>
        <p class="mt-1 text-sm text-subtle">{{ returningCustomerCount }} {{ returningCustomerCount === 1 ? 'cliente voltou' : 'clientes voltaram' }} a comprar no período.</p>
        <RankedBars :rows="customerRanking" :format-value="formatCurrency" class="mt-6" />
      </section>
    </div>
  </div>
</template>
