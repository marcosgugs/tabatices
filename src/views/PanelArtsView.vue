<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useArtsStore } from '@/stores/arts'
import { useCustomersStore } from '@/stores/customers'
import { artStatuses, findArtStatus, findNextArtStatuses } from '@/data/artStatuses'
import { calculateArtTotal } from '@/composables/useArtSummary'
import { formatCurrency } from '@/composables/useCurrency'
import { formatOrderDate } from '@/composables/useOrderSummary'
import { describePayment } from '@/composables/usePayment'
import { matchesSearch } from '@/composables/useTextSearch'
import OrderStatusBadge from '@/components/OrderStatusBadge.vue'
import type { ArtStatus } from '@/types/panel'

type StatusFilter = ArtStatus | 'all'

const customersStore = useCustomersStore()
const artsStore = useArtsStore()
const { arts } = storeToRefs(artsStore)

const searchTerm = ref('')
const selectedFilter = ref<StatusFilter>('all')
const pendingArtIds = ref<string[]>([])
const statusErrorMessage = ref('')

const searchedArts = computed(() =>
  arts.value
    .map((art) => ({
      art,
      customerName: customersStore.findCustomer(art.customerId)?.name ?? '—',
      statusOption: findArtStatus(art.status),
      nextStatuses: findNextArtStatuses(art.status),
      total: calculateArtTotal(art),
    }))
    .filter((listItem) => matchesSearch(searchTerm.value, [listItem.art.code, listItem.customerName, listItem.art.description])),
)

const statusFilters = computed(() => [
  { value: 'all' as const, label: 'Todas', count: searchedArts.value.length },
  ...artStatuses.map((statusOption) => ({
    value: statusOption.value,
    label: statusOption.label,
    count: searchedArts.value.filter((listItem) => listItem.art.status === statusOption.value).length,
  })),
])

const visibleArts = computed(() =>
  selectedFilter.value === 'all' ? searchedArts.value : searchedArts.value.filter((listItem) => listItem.art.status === selectedFilter.value),
)

async function moveToStatus(artId: string, status: ArtStatus): Promise<void> {
  pendingArtIds.value = [...pendingArtIds.value, artId]
  statusErrorMessage.value = ''

  try {
    await artsStore.updateStatus(artId, status)
  } catch (error) {
    statusErrorMessage.value = (error as Error).message
  } finally {
    pendingArtIds.value = pendingArtIds.value.filter((pendingArtId) => pendingArtId !== artId)
  }
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-[30px] leading-tight font-extrabold tracking-tight sm:text-[34px]">Artes</h1>
      <RouterLink :to="{ name: 'panel-art-new' }" class="panel-button">Nova arte</RouterLink>
    </div>

    <label for="art-search" class="sr-only">Buscar arte</label>
    <input
      id="art-search"
      v-model="searchTerm"
      type="search"
      autocomplete="off"
      placeholder="Buscar por número, cliente ou descrição"
      class="panel-field mt-8"
    />

    <div role="group" aria-label="Filtrar por status" class="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
      <button
        v-for="filter in statusFilters"
        :key="filter.value"
        type="button"
        :aria-pressed="selectedFilter === filter.value"
        class="shrink-0 rounded-full border px-4 py-2 text-[14px] font-medium transition duration-300 ease-apple"
        :class="selectedFilter === filter.value ? 'border-primary bg-primary text-white' : 'border-hairline bg-surface text-subtle hover:border-primary/40 hover:text-heading'"
        @click="selectedFilter = filter.value"
      >
        {{ filter.label }}
        <span class="ml-1 tabular-nums opacity-70">{{ filter.count }}</span>
      </button>
    </div>

    <p v-if="statusErrorMessage" class="mt-4 text-sm text-negative" role="alert">{{ statusErrorMessage }}</p>

    <ul v-if="visibleArts.length" class="mt-6 space-y-2">
      <li
        v-for="listItem in visibleArts"
        :key="listItem.art.id"
        class="flex flex-col gap-5 rounded-2xl bg-surface p-5 shadow-card sm:flex-row sm:justify-between sm:gap-8 sm:p-6"
      >
        <RouterLink :to="{ name: 'panel-art', params: { code: listItem.art.code } }" class="group block min-w-0 flex-1">
          <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="text-[15px] font-semibold text-heading transition-colors group-hover:text-primary">{{ listItem.art.code }}</span>
            <OrderStatusBadge :option="listItem.statusOption" />
          </span>
          <span class="mt-1 block text-[15px] text-heading">{{ listItem.customerName }}</span>
          <span class="mt-1 flex flex-wrap gap-x-4 text-sm text-subtle">
            <span>{{ formatOrderDate(listItem.art.createdAt) }}</span>
            <span v-if="listItem.art.payment">{{ describePayment(listItem.art.payment) }}</span>
          </span>
          <span v-if="listItem.art.description" class="mt-2 line-clamp-2 text-sm break-words text-subtle">{{ listItem.art.description }}</span>
        </RouterLink>

        <div class="flex shrink-0 flex-col gap-4 sm:items-end">
          <p class="text-lg font-bold text-heading tabular-nums">{{ formatCurrency(listItem.total) }}</p>
          <div v-if="listItem.nextStatuses.length" class="flex flex-wrap gap-2">
            <button
              v-for="nextStatus in listItem.nextStatuses"
              :key="nextStatus.value"
              type="button"
              class="panel-button-quiet px-5 py-2.5 text-sm"
              :disabled="pendingArtIds.includes(listItem.art.id)"
              @click="moveToStatus(listItem.art.id, nextStatus.value)"
            >
              Mover para {{ nextStatus.label.toLowerCase() }}
            </button>
          </div>
        </div>
      </li>
    </ul>

    <div v-else class="mt-10 flex flex-col items-center rounded-3xl bg-surface px-6 py-16 text-center shadow-card">
      <p class="text-lg font-semibold tracking-tight text-heading">{{ arts.length ? 'Nenhuma arte encontrada.' : 'Nenhuma arte lançada ainda.' }}</p>
      <p class="mt-2 text-subtle">{{ arts.length ? 'Tente outra busca ou status.' : 'Lance a primeira e acompanhe por aqui.' }}</p>
    </div>
  </div>
</template>
