<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useArtsStore } from '@/stores/arts'
import { useCustomersStore } from '@/stores/customers'
import { usePanelOrdersStore } from '@/stores/panelOrders'
import { useDeleteConfirmationStore } from '@/stores/deleteConfirmation'
import { findArtStatus } from '@/data/artStatuses'
import { findOrderStatus } from '@/data/orderStatuses'
import { calculateArtTotal, describeArtCount } from '@/composables/useArtSummary'
import { formatCep, onlyDigits, useDeliveryLookup } from '@/composables/useDeliveryLookup'
import { formatPhone, isValidPhone } from '@/composables/usePhone'
import { formatCpf, isValidCpf } from '@/composables/useCpf'
import { formatCurrency } from '@/composables/useCurrency'
import { calculateTotal, describeOrderCount, formatOrderDate } from '@/composables/useOrderSummary'
import OrderStatusBadge from '@/components/OrderStatusBadge.vue'
import type { ShippingAddress } from '@/types/cart'
import type { CustomerDraft } from '@/types/panel'

interface ReturnTarget {
  routeName: string
  label: string
  receivesCustomer: boolean
}

const cepLength = 8

const route = useRoute()
const router = useRouter()
const customersStore = useCustomersStore()
const panelOrdersStore = usePanelOrdersStore()
const deleteConfirmationStore = useDeleteConfirmationStore()
const { orders } = storeToRefs(panelOrdersStore)
const { arts } = storeToRefs(useArtsStore())
const { address: foundAddress, isLoading: isLookingUpCep, errorMessage: cepErrorMessage, lookup } = useDeliveryLookup()

const isEditing = route.name === 'panel-customer'
const editedCustomer = isEditing ? customersStore.findCustomer(String(route.params.id)) : undefined
const isCustomerMissing = isEditing && !editedCustomer

function findReturnTarget(): ReturnTarget {
  if (route.query.pedido === 'novo') return { routeName: 'panel-order-new', label: '← Novo pedido', receivesCustomer: true }
  if (route.query.arte === 'nova') return { routeName: 'panel-art-new', label: '← Nova arte', receivesCustomer: true }
  return { routeName: 'panel-customers', label: '← Clientes', receivesCustomer: false }
}

const returnTarget = findReturnTarget()

const name = ref(editedCustomer?.name ?? '')
const whatsapp = ref(formatPhone(editedCustomer?.whatsapp ?? ''))
const cpf = ref(formatCpf(editedCustomer?.cpf ?? ''))
const notes = ref(editedCustomer?.notes ?? '')
const isSaving = ref(false)
const saveErrorMessage = ref('')

const address = reactive<ShippingAddress>({
  cep: '',
  street: '',
  number: '',
  complement: '',
  district: '',
  city: '',
  state: '',
  ...editedCustomer?.address,
})

const customerOrders = computed(() =>
  editedCustomer ? orders.value.filter((order) => order.customerId === editedCustomer.id) : [],
)

const customerArts = computed(() => (editedCustomer ? arts.value.filter((art) => art.customerId === editedCustomer.id) : []))

const deletionBlocker = computed(() => {
  const orderCount = customerOrders.value.length
  const artCount = customerArts.value.length
  const linkedRecords = [orderCount ? describeOrderCount(orderCount) : '', artCount ? describeArtCount(artCount) : ''].filter(Boolean)
  return linkedRecords.length ? `O cadastro tem ${linkedRecords.join(' e ')}. Exclua antes de excluir o cliente.` : ''
})

const pendingRequirement = computed(() => {
  if (name.value.trim().length < 2) return 'Preencha o nome do cliente.'
  if (whatsapp.value && !isValidPhone(whatsapp.value)) return 'Confira o WhatsApp com DDD.'
  if (cpf.value && !isValidCpf(cpf.value)) return 'Confira o CPF.'
  return ''
})

const isSaveDisabled = computed(() => Boolean(pendingRequirement.value) || isSaving.value)
const isDeleteDisabled = computed(() => isSaving.value || Boolean(deletionBlocker.value))

watch(foundAddress, (found) => {
  if (!found) return
  Object.assign(address, { cep: found.cep, street: found.street, district: found.district, city: found.city, state: found.state })
})

function handleWhatsappInput(event: Event): void {
  whatsapp.value = formatPhone((event.target as HTMLInputElement).value)
}

function handleCpfInput(event: Event): void {
  cpf.value = formatCpf((event.target as HTMLInputElement).value)
}

function handleCepInput(event: Event): void {
  address.cep = formatCep((event.target as HTMLInputElement).value)
  if (onlyDigits(address.cep).length === cepLength) lookup(address.cep)
}

function buildAddress(): ShippingAddress | null {
  const trimmedAddress: ShippingAddress = {
    cep: address.cep.trim(),
    street: address.street.trim(),
    number: address.number.trim(),
    complement: address.complement.trim(),
    district: address.district.trim(),
    city: address.city.trim(),
    state: address.state.trim().toUpperCase(),
  }

  return Object.values(trimmedAddress).some((value) => value.length > 0) ? trimmedAddress : null
}

async function save(): Promise<void> {
  if (pendingRequirement.value || isSaving.value) return

  isSaving.value = true
  saveErrorMessage.value = ''

  const customerDraft: CustomerDraft = {
    name: name.value.trim(),
    whatsapp: onlyDigits(whatsapp.value),
    cpf: onlyDigits(cpf.value),
    address: buildAddress(),
    notes: notes.value.trim(),
  }

  try {
    if (editedCustomer) {
      await customersStore.updateCustomer(editedCustomer.id, customerDraft)
      router.push({ name: 'panel-customers' })
      return
    }

    const customer = await customersStore.createCustomer(customerDraft)
    router.push({ name: returnTarget.routeName, query: returnTarget.receivesCustomer ? { cliente: customer.id } : undefined })
  } catch (error) {
    saveErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}

async function deleteCustomer(): Promise<void> {
  if (!editedCustomer || isDeleteDisabled.value) return
  if (!(await deleteConfirmationStore.ask(`Excluir o cadastro de ${editedCustomer.name}?`))) return

  isSaving.value = true
  saveErrorMessage.value = ''

  try {
    await customersStore.deleteCustomer(editedCustomer.id)
    router.push({ name: 'panel-customers' })
  } catch (error) {
    saveErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div v-if="isCustomerMissing" class="flex flex-col items-center rounded-3xl bg-surface shadow-card px-6 py-16 text-center">
    <p class="text-xl font-semibold tracking-tight text-heading">Cliente não encontrado.</p>
    <RouterLink :to="{ name: 'panel-customers' }" class="panel-button mt-8">Voltar para clientes</RouterLink>
  </div>

  <div v-else>
    <RouterLink :to="{ name: returnTarget.routeName }" class="panel-link text-sm">{{ returnTarget.label }}</RouterLink>
    <h1 class="mt-3 text-[30px] leading-tight font-extrabold tracking-tight sm:text-[34px]">{{ editedCustomer ? editedCustomer.name : 'Novo cliente' }}</h1>

    <div class="mt-10 grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-14">
      <form class="min-w-0 space-y-8" novalidate @submit.prevent="save">
        <div class="grid gap-6 sm:grid-cols-2">
          <div>
            <label for="customer-name" class="text-[15px] font-semibold text-heading">Nome</label>
            <input id="customer-name" v-model="name" type="text" autocomplete="off" maxlength="120" class="panel-field mt-3" />
          </div>

          <div>
            <label for="customer-whatsapp" class="text-[15px] font-semibold text-heading">WhatsApp</label>
            <input
              id="customer-whatsapp"
              :value="whatsapp"
              type="tel"
              inputmode="numeric"
              autocomplete="off"
              placeholder="(11) 91234-5678"
              class="panel-field mt-3"
              @input="handleWhatsappInput"
            />
          </div>

          <div>
            <label for="customer-cpf" class="text-[15px] font-semibold text-heading">CPF</label>
            <input
              id="customer-cpf"
              :value="cpf"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              maxlength="14"
              placeholder="000.000.000-00"
              class="panel-field mt-3"
              @input="handleCpfInput"
            />
          </div>
        </div>

        <fieldset>
          <legend class="text-[15px] font-semibold text-heading">Endereço de entrega</legend>
          <div class="mt-3 grid grid-cols-6 gap-2">
            <label class="col-span-6 sm:col-span-2">
              <span class="sr-only">CEP</span>
              <input
                :value="address.cep"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                maxlength="9"
                placeholder="CEP"
                class="panel-field"
                @input="handleCepInput"
              />
            </label>
            <label class="col-span-6 sm:col-span-4">
              <span class="sr-only">Rua</span>
              <input v-model="address.street" type="text" autocomplete="off" placeholder="Rua" class="panel-field" />
            </label>
            <label class="col-span-2">
              <span class="sr-only">Número</span>
              <input v-model="address.number" type="text" autocomplete="off" placeholder="Número" class="panel-field" />
            </label>
            <label class="col-span-4">
              <span class="sr-only">Complemento</span>
              <input v-model="address.complement" type="text" autocomplete="off" placeholder="Complemento" class="panel-field" />
            </label>
            <label class="col-span-6">
              <span class="sr-only">Bairro</span>
              <input v-model="address.district" type="text" autocomplete="off" placeholder="Bairro" class="panel-field" />
            </label>
            <label class="col-span-4">
              <span class="sr-only">Cidade</span>
              <input v-model="address.city" type="text" autocomplete="off" placeholder="Cidade" class="panel-field" />
            </label>
            <label class="col-span-2">
              <span class="sr-only">Estado</span>
              <input v-model="address.state" type="text" autocomplete="off" maxlength="2" placeholder="UF" class="panel-field uppercase" />
            </label>
          </div>
          <p v-if="cepErrorMessage" class="mt-2 text-sm text-negative" role="alert">{{ cepErrorMessage }}</p>
          <p v-else-if="isLookingUpCep" class="mt-2 text-sm text-subtle" role="status">Buscando endereço…</p>
        </fieldset>

        <div>
          <label for="customer-notes" class="text-[15px] font-semibold text-heading">Observações</label>
          <textarea
            id="customer-notes"
            v-model="notes"
            rows="3"
            placeholder="Preferências, como conheceu a loja, combinados…"
            class="panel-field mt-3 resize-y"
          ></textarea>
        </div>

        <div>
          <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
            <button type="submit" class="panel-button h-13 w-full text-base sm:w-auto sm:px-10" :disabled="isSaveDisabled">
              {{ isSaving ? 'Salvando…' : 'Salvar cliente' }}
            </button>
            <button
              v-if="editedCustomer"
              type="button"
              class="text-sm text-subtle transition-colors hover:text-negative disabled:opacity-40 disabled:hover:text-subtle"
              :disabled="isDeleteDisabled"
              @click="deleteCustomer"
            >
              Excluir cliente
            </button>
          </div>
          <p v-if="saveErrorMessage" class="mt-3 text-sm text-negative" role="alert">{{ saveErrorMessage }}</p>
          <p v-else-if="pendingRequirement" class="mt-3 text-sm text-subtle">{{ pendingRequirement }}</p>
          <p v-else-if="deletionBlocker" class="mt-3 text-sm text-subtle">{{ deletionBlocker }}</p>
        </div>
      </form>

      <aside v-if="editedCustomer" class="min-w-0 lg:sticky lg:top-8 lg:self-start">
        <div class="rounded-3xl bg-surface shadow-card p-6 sm:p-8">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="text-xl font-semibold tracking-tight text-heading">Pedidos</h2>
            <RouterLink :to="{ name: 'panel-order-new', query: { cliente: editedCustomer.id } }" class="panel-link text-sm">Novo pedido</RouterLink>
          </div>

          <ul v-if="customerOrders.length" class="mt-4 divide-y divide-hairline">
            <li v-for="order in customerOrders" :key="order.id">
              <RouterLink :to="{ name: 'panel-order', params: { code: order.code } }" class="group flex items-center justify-between gap-3 py-3">
                <span class="min-w-0">
                  <span class="block text-[15px] font-semibold text-heading transition-colors group-hover:text-primary">{{ order.code }}</span>
                  <span class="flex flex-wrap gap-x-4 text-sm text-subtle">
                    <span>{{ formatOrderDate(order.createdAt) }}</span>
                    <span>{{ formatCurrency(calculateTotal(order)) }}</span>
                  </span>
                </span>
                <OrderStatusBadge :option="findOrderStatus(order.status)" />
              </RouterLink>
            </li>
          </ul>
          <p v-else class="mt-4 text-sm text-subtle">Nenhum pedido ainda.</p>
        </div>

        <div class="mt-4 rounded-3xl bg-surface p-6 shadow-card sm:p-8">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="text-xl font-semibold tracking-tight text-heading">Artes</h2>
            <RouterLink :to="{ name: 'panel-art-new', query: { cliente: editedCustomer.id } }" class="panel-link text-sm">Nova arte</RouterLink>
          </div>

          <ul v-if="customerArts.length" class="mt-4 divide-y divide-hairline">
            <li v-for="art in customerArts" :key="art.id">
              <RouterLink :to="{ name: 'panel-art', params: { code: art.code } }" class="group flex items-center justify-between gap-3 py-3">
                <span class="min-w-0">
                  <span class="block text-[15px] font-semibold text-heading transition-colors group-hover:text-primary">{{ art.code }}</span>
                  <span class="flex flex-wrap gap-x-4 text-sm text-subtle">
                    <span>{{ formatOrderDate(art.createdAt) }}</span>
                    <span>{{ formatCurrency(calculateArtTotal(art)) }}</span>
                  </span>
                </span>
                <OrderStatusBadge :option="findArtStatus(art.status)" />
              </RouterLink>
            </li>
          </ul>
          <p v-else class="mt-4 text-sm text-subtle">Nenhuma arte ainda.</p>
        </div>
      </aside>
    </div>
  </div>
</template>
