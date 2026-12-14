<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { storeConfig } from '@/config/store'
import { useCustomersStore } from '@/stores/customers'
import { usePanelOrdersStore } from '@/stores/panelOrders'
import { findOrderStatus } from '@/data/orderStatuses'
import { formatCurrency } from '@/composables/useCurrency'
import {
  calculateChangePercent,
  countBuyingCustomers,
  countReturningCustomers,
  filterOrdersInRange,
  findPeriodRange,
  foldTail,
  groupSalesByBucket,
  isSold,
  metricsPeriods,
  rankCustomersByRevenue,
  rankDeliveryMethods,
  rankNotebooks,
  rankPapers,
  rankPaymentMethods,
  rankStates,
  summarizeOpenOrders,
  summarizeSales,
  type SalesSummary,
} from '@/composables/usePanelMetrics'
import SegmentedControl from '@/components/SegmentedControl.vue'
import RankedBars from '@/components/RankedBars.vue'

interface StatTile {
  label: string
  value: string
  changeText: string
  changeClass: string
}

interface ChartTick {
  value: number
  top: string
}

const rankingLimit = 8
const customerRankingLimit = 5
const denseBucketCount = 8
const mobileLabelStep = 2
const unchangedThreshold = 0.5
const niceSteps = [1, 2, 4, 6, 8, 10]
const integerFormatter = new Intl.NumberFormat('pt-BR')
const percentFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })

const customersStore = useCustomersStore()
const { orders } = storeToRefs(usePanelOrdersStore())

const now = new Date()
const periodLabels = metricsPeriods.map((period) => period.label)
const selectedPeriodLabel = ref(periodLabels[0])

const selectedPeriod = computed(() => metricsPeriods.find((period) => period.label === selectedPeriodLabel.value) ?? metricsPeriods[0])
const soldOrders = computed(() => orders.value.filter(isSold))
const periodRange = computed(() => findPeriodRange(selectedPeriod.value, soldOrders.value, now))
const periodOrders = computed(() => filterOrdersInRange(soldOrders.value, periodRange.value.start))
const previousOrders = computed(() => {
  const { previousStart, start } = periodRange.value
  return previousStart ? filterOrdersInRange(soldOrders.value, previousStart, start) : null
})

const currentSummary = computed(() => summarizeSales(periodOrders.value))
const previousSummary = computed(() => (previousOrders.value ? summarizeSales(previousOrders.value) : null))

function describeNotebookCount(notebookCount: number): string {
  return notebookCount === 1 ? '1 caderno' : `${integerFormatter.format(notebookCount)} cadernos`
}

function buildStatTile(label: string, value: string, metric: keyof SalesSummary, isIncreaseGood: boolean): StatTile {
  const previous = previousSummary.value
  if (!previous) return { label, value, changeText: '', changeClass: '' }

  const change = calculateChangePercent(currentSummary.value[metric], previous[metric])
  const { comparisonLabel } = selectedPeriod.value
  if (change === null) return { label, value, changeText: 'Nada no período anterior para comparar', changeClass: 'text-ink-muted' }
  if (Math.abs(change) < unchangedThreshold) return { label, value, changeText: `Igual ${comparisonLabel}`, changeClass: 'text-ink-muted' }

  const isIncrease = change > 0
  const arrow = isIncrease ? '↑' : '↓'
  const isGood = isIncrease === isIncreaseGood
  return {
    label,
    value,
    changeText: `${arrow} ${percentFormatter.format(Math.abs(change))}% ${comparisonLabel}`,
    changeClass: isGood ? 'text-forest' : 'text-terracotta',
  }
}

const statTiles = computed<StatTile[]>(() => {
  const summary = currentSummary.value
  return [
    buildStatTile('Faturamento', formatCurrency(summary.revenue), 'revenue', true),
    buildStatTile('Lucro', formatCurrency(summary.profit), 'profit', true),
    buildStatTile('Cadernos vendidos', integerFormatter.format(summary.notebookCount), 'notebookCount', true),
    buildStatTile('Pedidos', integerFormatter.format(summary.orderCount), 'orderCount', true),
    buildStatTile('Ticket médio', formatCurrency(summary.averageTicket), 'averageTicket', true),
    buildStatTile('Descontos dados', formatCurrency(summary.discountTotal), 'discountTotal', false),
  ]
})

const profitNote = `O lucro considera ${formatCurrency(storeConfig.unitCostByCategory.notebook)} de custo por caderno, os juros que ficam com a maquininha e o frete.`

const openOrderSummaries = computed(() =>
  summarizeOpenOrders(orders.value).map((summary) => ({ ...summary, statusOption: findOrderStatus(summary.status) })),
)

function findNiceMax(value: number): number {
  if (value <= 0) return 0
  const magnitude = 10 ** Math.floor(Math.log10(value))
  return (niceSteps.find((step) => step * magnitude >= value) ?? niceSteps[niceSteps.length - 1]) * magnitude
}

const chartTitle = computed(() => (selectedPeriod.value.bucketSize === 'week' ? 'Cadernos vendidos por semana' : 'Cadernos vendidos por mês'))
const salesBuckets = computed(() => groupSalesByBucket(periodOrders.value, periodRange.value.start, now, selectedPeriod.value.bucketSize))
const chartMax = computed(() => findNiceMax(Math.max(0, ...salesBuckets.value.map((bucket) => bucket.notebookCount))))

const chartTicks = computed<ChartTick[]>(() => {
  const middleValue = chartMax.value / 2
  const tickValues = Number.isInteger(middleValue) && middleValue > 0 ? [chartMax.value, middleValue, 0] : [chartMax.value, 0]
  return tickValues.map((value) => ({ value, top: `${(1 - value / chartMax.value) * 100}%` }))
})

const chartColumns = computed(() => {
  const lastIndex = salesBuckets.value.length - 1
  return salesBuckets.value.map((bucket, bucketIndex) => ({
    ...bucket,
    notebookLabel: describeNotebookCount(bucket.notebookCount),
    revenueLabel: formatCurrency(bucket.revenue),
    heightPercent: chartMax.value > 0 ? `${(bucket.notebookCount / chartMax.value) * 100}%` : '0%',
    labelClass: salesBuckets.value.length > denseBucketCount && bucketIndex % mobileLabelStep === 1 ? 'invisible sm:visible' : '',
    tooltipClass: bucketIndex === 0 ? 'left-0' : bucketIndex === lastIndex ? 'right-0' : 'left-1/2 -translate-x-1/2',
  }))
})

const notebookRanking = computed(() => foldTail(rankNotebooks(periodOrders.value), rankingLimit))
const paperRanking = computed(() => rankPapers(periodOrders.value))
const paymentRanking = computed(() => rankPaymentMethods(periodOrders.value))
const deliveryRanking = computed(() => rankDeliveryMethods(periodOrders.value))
const stateRanking = computed(() => foldTail(rankStates(periodOrders.value, customersStore.findCustomer), rankingLimit))
const customerRanking = computed(() => rankCustomersByRevenue(periodOrders.value, customersStore.findCustomer).slice(0, customerRankingLimit))
const buyingCustomerCount = computed(() => countBuyingCustomers(periodOrders.value))
const returningCustomerCount = computed(() => countReturningCustomers(periodOrders.value, soldOrders.value))
</script>

<template>
  <div>
    <h1 class="text-4xl font-semibold tracking-[-0.025em] text-forest">Resumo</h1>

    <section class="mt-8" aria-labelledby="open-orders-title">
      <h2 id="open-orders-title" class="text-xl font-semibold tracking-tight text-forest">Em andamento agora</h2>
      <ul class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <li v-for="summary in openOrderSummaries" :key="summary.status" class="rounded-[28px] bg-white/70 p-5">
          <p class="flex items-start gap-2 text-sm leading-snug text-ink-muted">
            <span class="mt-1.5 size-2 shrink-0 rounded-full" :class="summary.statusOption.dotClass" aria-hidden="true"></span>
            {{ summary.statusOption.label }}
          </p>
          <p class="mt-2 text-3xl font-semibold tracking-tight text-ink">{{ summary.orderCount }}</p>
          <p class="mt-1 text-sm text-ink-muted">{{ describeNotebookCount(summary.notebookCount) }}</p>
        </li>
      </ul>
    </section>

    <div class="mt-12 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-8">
      <div>
        <h2 class="text-xl font-semibold tracking-tight text-forest">Vendas</h2>
        <p class="mt-1 text-sm text-ink-muted">Pedidos a partir de "Em produção", pela data de cadastro. Cancelados ficam de fora.</p>
      </div>
      <div class="w-full sm:w-96">
        <SegmentedControl v-model="selectedPeriodLabel" :options="periodLabels" label="Período" />
      </div>
    </div>

    <ul class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
      <li v-for="tile in statTiles" :key="tile.label" class="rounded-[28px] bg-white/70 p-5">
        <p class="text-sm text-ink-muted">{{ tile.label }}</p>
        <p class="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{{ tile.value }}</p>
        <p v-if="tile.changeText" class="mt-1 text-sm" :class="tile.changeClass">{{ tile.changeText }}</p>
      </li>
    </ul>
    <p class="mt-3 text-sm text-ink-muted">{{ profitNote }}</p>

    <section class="mt-6 rounded-[32px] bg-white/70 p-6 sm:p-8" aria-labelledby="sales-chart-title">
      <h3 id="sales-chart-title" class="text-lg font-semibold tracking-tight text-forest">{{ chartTitle }}</h3>

      <template v-if="chartMax">
        <div class="mt-6 flex gap-3">
          <div class="relative h-48 w-6 shrink-0 text-right text-xs text-ink-muted tabular-nums" aria-hidden="true">
            <span v-for="tick in chartTicks" :key="tick.value" class="absolute right-0 -translate-y-1/2" :style="{ top: tick.top }">{{ tick.value }}</span>
          </div>

          <div class="min-w-0 flex-1">
            <div class="relative h-48">
              <span v-for="tick in chartTicks" :key="tick.value" class="absolute inset-x-0 h-px bg-line" :style="{ top: tick.top }" aria-hidden="true"></span>
              <ul class="relative flex h-full gap-0.5" :aria-label="chartTitle">
                <li v-for="column in chartColumns" :key="column.description" class="h-full min-w-0 flex-1">
                  <button
                    type="button"
                    class="group relative flex h-full w-full items-end justify-center rounded-md outline-none focus-visible:bg-forest/[0.04]"
                    :aria-label="`${column.description}: ${column.notebookLabel}, ${column.revenueLabel}`"
                  >
                    <span
                      class="block w-full max-w-6 rounded-t-[4px] bg-leaf transition-opacity duration-200 group-hover:opacity-80 group-focus-visible:opacity-80"
                      :style="{ height: column.heightPercent }"
                    ></span>
                    <span
                      class="pointer-events-none absolute top-0 z-10 hidden rounded-2xl bg-white px-3 py-2 text-left whitespace-nowrap shadow-md group-hover:block group-focus-visible:block"
                      :class="column.tooltipClass"
                    >
                      <span class="block text-[15px] font-semibold text-ink">{{ column.notebookLabel }}</span>
                      <span class="block text-xs text-ink-muted">{{ column.revenueLabel }} · {{ column.description }}</span>
                    </span>
                  </button>
                </li>
              </ul>
            </div>
            <ol class="mt-2 flex gap-0.5" aria-hidden="true">
              <li v-for="column in chartColumns" :key="column.description" class="min-w-0 flex-1 truncate text-center text-xs text-ink-muted" :class="column.labelClass">
                {{ column.label }}
              </li>
            </ol>
          </div>
        </div>

        <details class="mt-6 text-sm">
          <summary class="link-accent cursor-pointer">Ver em tabela</summary>
          <table class="mt-3 w-full text-left">
            <thead class="text-ink-muted">
              <tr>
                <th scope="col" class="py-1.5 font-medium">Período</th>
                <th scope="col" class="py-1.5 text-right font-medium">Cadernos</th>
                <th scope="col" class="py-1.5 text-right font-medium">Faturamento</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line text-ink tabular-nums">
              <tr v-for="column in chartColumns" :key="column.description">
                <td class="py-1.5">{{ column.description }}</td>
                <td class="py-1.5 text-right">{{ column.notebookCount }}</td>
                <td class="py-1.5 text-right">{{ column.revenueLabel }}</td>
              </tr>
            </tbody>
          </table>
        </details>
      </template>
      <p v-else class="mt-4 text-sm text-ink-muted">Nenhum caderno vendido nesse período.</p>
    </section>

    <div class="mt-6 grid gap-6 lg:grid-cols-2">
      <section class="rounded-[32px] bg-white/70 p-6 sm:p-8" aria-labelledby="notebook-ranking-title">
        <h3 id="notebook-ranking-title" class="text-lg font-semibold tracking-tight text-forest">Cadernos mais vendidos</h3>
        <RankedBars :rows="notebookRanking" class="mt-5" />
      </section>

      <section class="rounded-[32px] bg-white/70 p-6 sm:p-8" aria-labelledby="paper-ranking-title">
        <h3 id="paper-ranking-title" class="text-lg font-semibold tracking-tight text-forest">Miolos mais vendidos</h3>
        <RankedBars :rows="paperRanking" class="mt-5" />
      </section>

      <section class="rounded-[32px] bg-white/70 p-6 sm:p-8" aria-labelledby="payment-ranking-title">
        <h3 id="payment-ranking-title" class="text-lg font-semibold tracking-tight text-forest">Pagamento</h3>
        <p class="mt-1 text-sm text-ink-muted">Pedidos por forma de pagamento.</p>
        <RankedBars :rows="paymentRanking" class="mt-5" />

        <h3 class="mt-8 text-lg font-semibold tracking-tight text-forest">Entrega</h3>
        <p class="mt-1 text-sm text-ink-muted">Pedidos por forma de entrega.</p>
        <RankedBars :rows="deliveryRanking" class="mt-5" />
      </section>

      <section class="rounded-[32px] bg-white/70 p-6 sm:p-8" aria-labelledby="state-ranking-title">
        <h3 id="state-ranking-title" class="text-lg font-semibold tracking-tight text-forest">Estados</h3>
        <p class="mt-1 text-sm text-ink-muted">Pedidos pelo endereço do cliente.</p>
        <RankedBars :rows="stateRanking" class="mt-5" />
      </section>

      <section class="rounded-[32px] bg-white/70 p-6 sm:p-8 lg:col-span-2" aria-labelledby="customer-ranking-title">
        <h3 id="customer-ranking-title" class="text-lg font-semibold tracking-tight text-forest">Clientes</h3>
        <dl class="mt-5 grid grid-cols-2 gap-3 sm:max-w-md">
          <div>
            <dt class="text-sm text-ink-muted">Compraram no período</dt>
            <dd class="mt-1 text-2xl font-semibold tracking-tight text-ink">{{ buyingCustomerCount }}</dd>
          </div>
          <div>
            <dt class="text-sm text-ink-muted">Já compraram mais de uma vez</dt>
            <dd class="mt-1 text-2xl font-semibold tracking-tight text-ink">{{ returningCustomerCount }}</dd>
          </div>
        </dl>

        <h4 class="mt-8 text-[15px] font-semibold text-ink">Quem mais comprou</h4>
        <RankedBars :rows="customerRanking" :format-value="formatCurrency" class="mt-4" />
      </section>
    </div>
  </div>
</template>
