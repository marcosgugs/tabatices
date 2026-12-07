<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useCustomersStore } from '@/stores/customers'
import { useArtRequestsStore } from '@/stores/artRequests'
import { formatOrderDate } from '@/composables/useOrderSummary'
import { matchesSearch } from '@/composables/useTextSearch'

const customersStore = useCustomersStore()
const { artRequests } = storeToRefs(useArtRequestsStore())

const searchTerm = ref('')

const visibleArtRequests = computed(() =>
  artRequests.value
    .map((artRequest) => ({
      artRequest,
      customerName: customersStore.findCustomer(artRequest.customerId)?.name ?? '—',
    }))
    .filter((listItem) => matchesSearch(searchTerm.value, [listItem.customerName])),
)
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-4xl font-semibold tracking-[-0.025em] text-forest">Artes</h1>
      <RouterLink :to="{ name: 'panel-art-request-new' }" class="button-primary">Nova arte</RouterLink>
    </div>

    <label for="art-request-search" class="sr-only">Buscar arte</label>
    <input
      id="art-request-search"
      v-model="searchTerm"
      type="search"
      autocomplete="off"
      placeholder="Buscar por nome do cliente"
      class="field mt-8"
    />

    <ul v-if="visibleArtRequests.length" class="mt-6 divide-y divide-line border-y border-line">
      <li v-for="listItem in visibleArtRequests" :key="listItem.artRequest.id">
        <RouterLink :to="{ name: 'panel-art-request', params: { id: listItem.artRequest.id } }" class="group block py-5">
          <span class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span class="text-[15px] font-semibold text-ink transition-colors group-hover:text-terracotta">{{ listItem.customerName }}</span>
            <span class="text-sm text-ink-muted">{{ formatOrderDate(listItem.artRequest.createdAt) }}</span>
          </span>
          <span class="mt-1 line-clamp-2 text-sm text-ink-muted">{{ listItem.artRequest.message }}</span>
        </RouterLink>
      </li>
    </ul>

    <div v-else class="mt-10 flex flex-col items-center rounded-[32px] bg-white/60 px-6 py-16 text-center">
      <p class="text-lg font-semibold tracking-tight text-ink">
        {{ artRequests.length ? 'Nenhuma arte encontrada.' : 'Nenhuma arte registrada ainda.' }}
      </p>
      <p class="mt-2 text-ink-muted">
        {{ artRequests.length ? 'Tente outro nome.' : 'Registre aqui os pedidos de arte personalizada que chegarem pelo WhatsApp.' }}
      </p>
    </div>
  </div>
</template>
