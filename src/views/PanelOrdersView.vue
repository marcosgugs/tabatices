<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useCustomersStore } from '@/stores/customers'
import { usePanelOrdersStore } from '@/stores/panelOrders'
import { findNextStatus, findOrderStatus, listAvailableStatuses } from '@/data/orderStatuses'
import { formatCurrency } from '@/composables/useCurrency'
import { calculateProfit, calculateTotal, countNotebooks, describeNotebookCount, describeOrderCount, formatOrderDate } from '@/composables/useOrderSummary'
import { publicAsset } from '@/composables/usePublicAsset'
import { describePayment } from '@/composables/usePayment'
import { matchesSearch } from '@/composables/useTextSearch'
import { findDispatchDeadline, type DispatchDeadline } from '@/composables/useDispatchDeadline'
import OrderStatusBadge from '@/components/OrderStatusBadge.vue'
import DispatchDeadlineNotice from '@/components/DispatchDeadlineNotice.vue'
import type { OrderStatus, OrderStatusOption, PanelOrder } from '@/types/panel'

type StatusFilter = OrderStatus | 'all'

interface StatusFilterOption {
  value: StatusFilter
  label: string
  count: number
}

interface OrderListItem {
  order: PanelOrder
  customerName: string
  nextStatus: OrderStatusOption | null
  total: number
  profit: number
  notebookCount: number
  dispatchDeadline: DispatchDeadline | null
  canFinishItems: boolean
}

const customersStore = useCustomersStore()
const panelOrdersStore = usePanelOrdersStore()
const { orders } = storeToRefs(panelOrdersStore)
const today = new Date()

const searchTerm = ref('')
const selectedStatuses = ref<OrderStatus[]>([])
const pendingOrderIds = ref<string[]>([])
const statusErrorMessage = ref('')

const searchedOrders = computed<OrderListItem[]>(() =>
  orders.value
    .map((order) => ({
      order,
      customerName: customersStore.findCustomer(order.customerId)?.name ?? '—',
      nextStatus: findNextStatus(order.status),
      total: calculateTotal(order),
      profit: calculateProfit(order),
      notebookCount: countNotebooks(order.items),
      dispatchDeadline: findDispatchDeadline(order, today),
      canFinishItems: order.status === 'in_production',
    }))
    .filter((listItem) => matchesSearch(searchTerm.value, [listItem.order.code, listItem.customerName])),
)

const statusFilters = computed<StatusFilterOption[]>(() => [
  { value: 'all', label: 'Todos', count: searchedOrders.value.length },
  ...listAvailableStatuses(orders.value.map((order) => order.status)).map((statusOption) => ({
    value: statusOption.value,
    label: statusOption.label,
    count: searchedOrders.value.filter((listItem) => listItem.order.status === statusOption.value).length,
  })),
])

const visibleOrders = computed(() =>
  selectedStatuses.value.length
    ? searchedOrders.value.filter((listItem) => selectedStatuses.value.includes(listItem.order.status))
    : searchedOrders.value,
)

const isFiltering = computed(() => selectedStatuses.value.length > 0 || Boolean(searchTerm.value.trim()))
const visibleNotebookCount = computed(() => visibleOrders.value.reduce((total, listItem) => total + listItem.notebookCount, 0))

function isFilterSelected(filter: StatusFilter): boolean {
  return filter === 'all' ? selectedStatuses.value.length === 0 : selectedStatuses.value.includes(filter)
}

function toggleFilter(filter: StatusFilter): void {
  if (filter === 'all') {
    selectedStatuses.value = []
    return
  }
  selectedStatuses.value = isFilterSelected(filter)
    ? selectedStatuses.value.filter((selectedStatus) => selectedStatus !== filter)
    : [...selectedStatuses.value, filter]
}

async function moveToStatus(order: PanelOrder, status: OrderStatus): Promise<void> {
  pendingOrderIds.value = [...pendingOrderIds.value, order.id]
  statusErrorMessage.value = ''

  try {
    await panelOrdersStore.updateStatus(order.id, status)
  } catch (error) {
    statusErrorMessage.value = (error as Error).message
  } finally {
    pendingOrderIds.value = pendingOrderIds.value.filter((pendingOrderId) => pendingOrderId !== order.id)
  }
}

function isItemFinished(listItem: OrderListItem, itemId: string): boolean {
  return listItem.canFinishItems && listItem.order.finishedItemIds.includes(itemId)
}

async function toggleItemFinished(order: PanelOrder, itemId: string, event: Event): Promise<void> {
  const checkbox = event.target as HTMLInputElement
  const finishedItemIds = checkbox.checked
    ? [...order.finishedItemIds, itemId]
    : order.finishedItemIds.filter((finishedItemId) => finishedItemId !== itemId)
  pendingOrderIds.value = [...pendingOrderIds.value, order.id]
  statusErrorMessage.value = ''

  try {
    await panelOrdersStore.updateFinishedItems(order.id, finishedItemIds)
  } catch (error) {
    checkbox.checked = !checkbox.checked
    statusErrorMessage.value = (error as Error).message
  } finally {
    pendingOrderIds.value = pendingOrderIds.value.filter((pendingOrderId) => pendingOrderId !== order.id)
  }
}
</script>

<template>
  <div>
    <h1 class="text-[30px] leading-tight font-extrabold tracking-tight sm:text-[34px]">Pedidos</h1>

    <label for="order-search" class="sr-only">Buscar pedido</label>
    <input
      id="order-search"
      v-model="searchTerm"
      type="search"
      autocomplete="off"
      placeholder="Buscar por número ou nome do cliente"
      class="panel-field mt-8"
    />

    <div role="group" aria-label="Filtrar por status" class="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
      <button
        v-for="filter in statusFilters"
        :key="filter.value"
        type="button"
        :aria-pressed="isFilterSelected(filter.value)"
        class="shrink-0 rounded-full border px-4 py-2 text-[14px] font-medium transition duration-300 ease-apple"
        :class="isFilterSelected(filter.value) ? 'border-primary bg-primary text-white' : 'border-hairline bg-surface text-subtle hover:border-primary/40 hover:text-heading'"
        @click="toggleFilter(filter.value)"
      >
        {{ filter.label }}
        <span class="ml-1 tabular-nums opacity-70">{{ filter.count }}</span>
      </button>
    </div>

    <p v-if="isFiltering && visibleOrders.length" class="mt-4 text-[15px] text-subtle" role="status">
      <span class="font-semibold text-heading">{{ describeOrderCount(visibleOrders.length) }}</span>
      <span aria-hidden="true"> · </span>
      <span class="font-semibold text-heading">{{ describeNotebookCount(visibleNotebookCount) }}</span>
    </p>

    <p v-if="statusErrorMessage" class="mt-4 text-sm text-negative" role="alert">{{ statusErrorMessage }}</p>

    <ul v-if="visibleOrders.length" class="mt-6 space-y-2">
      <li
        v-for="listItem in visibleOrders"
        :key="listItem.order.id"
        class="flex flex-col gap-5 rounded-2xl bg-surface shadow-card p-5 sm:flex-row sm:justify-between sm:gap-8 sm:p-6"
      >
        <div class="min-w-0 flex-1">
          <RouterLink :to="{ name: 'panel-order', params: { code: listItem.order.code } }" class="group block">
            <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span class="text-[15px] font-semibold text-heading transition-colors group-hover:text-primary">{{ listItem.order.code }}</span>
              <OrderStatusBadge :option="findOrderStatus(listItem.order.status)" />
            </span>
            <span class="mt-1 block text-[15px] text-heading">{{ listItem.customerName }}</span>
            <span class="mt-1 flex flex-wrap gap-x-4 text-sm text-subtle">
              <span>{{ formatOrderDate(listItem.order.createdAt) }}</span>
              <span v-if="listItem.order.payment">{{ describePayment(listItem.order.payment) }}</span>
            </span>
            <DispatchDeadlineNotice v-if="listItem.dispatchDeadline" :deadline="listItem.dispatchDeadline" class="mt-2" />
          </RouterLink>

          <ul v-if="listItem.order.items.length" class="mt-4 flex flex-col gap-2">
            <li v-for="item in listItem.order.items" :key="item.id">
              <component
                :is="listItem.canFinishItems ? 'label' : 'div'"
                class="flex items-center gap-3"
                :class="{ 'cursor-pointer': listItem.canFinishItems }"
              >
                <input
                  v-if="listItem.canFinishItems"
                  type="checkbox"
                  :checked="isItemFinished(listItem, item.id)"
                  :disabled="pendingOrderIds.includes(listItem.order.id)"
                  class="size-5 shrink-0 cursor-pointer accent-primary disabled:opacity-50"
                  @change="toggleItemFinished(listItem.order, item.id, $event)"
                />
                <img v-if="item.image" :src="publicAsset(item.image)" alt="" width="32" height="40" class="h-10 w-8 shrink-0 rounded-[4px] object-cover" />
                <span v-else class="h-10 w-8 shrink-0 rounded-[4px] bg-canvas" aria-hidden="true"></span>
                <span class="min-w-0 text-[15px]" :class="isItemFinished(listItem, item.id) ? 'text-subtle line-through' : 'text-heading'">
                  <span class="font-semibold tabular-nums">{{ item.quantity }}x</span> {{ item.name }}
                  <span v-if="item.paper" class="block text-xs text-subtle">Miolo {{ item.paper.toLowerCase() }}</span>
                </span>
              </component>
            </li>
          </ul>
        </div>

        <div class="flex shrink-0 flex-col gap-4 sm:items-end">
          <dl v-if="listItem.order.items.length" class="grid grid-cols-[1fr_auto] gap-x-5 gap-y-1 text-[15px] sm:grid-cols-[auto_auto] sm:text-right">
            <dt class="text-subtle">Pago</dt>
            <dd class="text-right font-semibold text-heading tabular-nums">{{ formatCurrency(listItem.total) }}</dd>
            <dt class="text-subtle">Lucro</dt>
            <dd class="text-right font-semibold tabular-nums" :class="listItem.profit < 0 ? 'text-negative' : 'text-positive'">{{ formatCurrency(listItem.profit) }}</dd>
            <dt class="text-subtle">Cadernos</dt>
            <dd class="text-right font-semibold text-heading tabular-nums">{{ listItem.notebookCount }}</dd>
          </dl>

          <button
            v-if="listItem.nextStatus"
            type="button"
            class="panel-button-quiet px-5 py-2.5 text-sm disabled:opacity-40"
            :disabled="pendingOrderIds.includes(listItem.order.id)"
            @click="moveToStatus(listItem.order, listItem.nextStatus.value)"
          >
            Mover para {{ listItem.nextStatus.label.toLowerCase() }}
          </button>
        </div>
      </li>
    </ul>

    <div v-else class="mt-10 flex flex-col items-center rounded-3xl bg-surface shadow-card px-6 py-16 text-center">
      <p class="text-lg font-semibold tracking-tight text-heading">
        {{ orders.length ? 'Nenhum pedido encontrado.' : 'Nenhum pedido cadastrado ainda.' }}
      </p>
      <p class="mt-2 text-subtle">
        {{ orders.length ? 'Tente outro número, nome ou status.' : 'Cadastre o primeiro e acompanhe o status por aqui.' }}
      </p>
    </div>
  </div>
</template>
