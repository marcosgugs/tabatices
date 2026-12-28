<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useArtsStore } from '@/stores/arts'
import { useCustomersStore } from '@/stores/customers'
import { useDeleteConfirmationStore } from '@/stores/deleteConfirmation'
import { storeConfig } from '@/config/store'
import { artStatuses, paidArtStatuses } from '@/data/artStatuses'
import { calculateArtTotal, resolveArtPaidOn } from '@/composables/useArtSummary'
import { artMessageOptions, buildArtMessage, findArtMessageKind } from '@/composables/useCustomerMessages'
import { formatCurrency } from '@/composables/useCurrency'
import { toDateInputValue } from '@/composables/useDateInput'
import { applyDiscount, calculateDiscountAmount, describeDiscount, findDiscountProblem } from '@/composables/useDiscount'
import { describePaymentAdjustment } from '@/composables/usePayment'
import { buildPhoneWhatsappUrl } from '@/composables/usePhone'
import { generateOrderCode } from '@/composables/useWhatsappCheckout'
import DiscountField from '@/components/DiscountField.vue'
import IconWhatsapp from '@/components/IconWhatsapp.vue'
import PaymentMethodPicker from '@/components/PaymentMethodPicker.vue'
import type { ArtCreationDraft } from '@/types/panel'

const artCodePrefix = 'ART'

const route = useRoute()
const router = useRouter()
const artsStore = useArtsStore()
const customersStore = useCustomersStore()
const deleteConfirmationStore = useDeleteConfirmationStore()
const { customers } = storeToRefs(customersStore)
const today = new Date()
const todayInputValue = toDateInputValue(today)

const isEditing = route.name === 'panel-art'
const editedArt = isEditing ? artsStore.findArtByCode(String(route.params.code)) : undefined
const isArtMissing = isEditing && !editedArt
const preselectedCustomerId = typeof route.query.cliente === 'string' && customersStore.findCustomer(route.query.cliente) ? route.query.cliente : ''

const draft = reactive<ArtCreationDraft>({
  code: editedArt?.code ?? generateOrderCode(artCodePrefix),
  customerId: editedArt?.customerId ?? preselectedCustomerId,
  status: editedArt?.status ?? 'awaiting_payment',
  description: editedArt?.description ?? '',
  price: editedArt?.price ?? storeConfig.customArtFee,
  discount: editedArt?.discount ? { ...editedArt.discount } : null,
  payment: editedArt?.payment ? { ...editedArt.payment } : null,
  paidOn: editedArt?.paidOn ?? null,
})

const selectedMessageKind = ref(findArtMessageKind(draft.status))
const isSaving = ref(false)
const saveErrorMessage = ref('')

const priceValue = computed(() => Number(draft.price) || 0)
const isPaidStatus = computed(() => paidArtStatuses.includes(draft.status))
const hasCustomerMessage = computed(() => draft.status !== 'rejected')
const canLaunchOrder = computed(() => editedArt?.status === 'approved')
const discountedPrice = computed(() => applyDiscount(priceValue.value, draft.discount))
const discountAmount = computed(() => calculateDiscountAmount(priceValue.value, draft.discount))
const discountAdjustment = computed(() =>
  draft.discount && discountAmount.value > 0 ? { label: describeDiscount(draft.discount), amount: -discountAmount.value } : null,
)
const paymentAdjustment = computed(() => describePaymentAdjustment({ subtotal: discountedPrice.value, shippingFee: 0 }, draft.payment))
const chargedTotal = computed(() => calculateArtTotal({ price: priceValue.value, discount: draft.discount, payment: draft.payment }))
const selectedCustomer = computed(() => customersStore.findCustomer(draft.customerId))
const customerMessage = computed(() => 
  buildArtMessage(selectedMessageKind.value, { customerName: selectedCustomer.value?.name ?? '', artFee: discountedPrice.value }),
)
const customerMessageUrl = computed(() => buildPhoneWhatsappUrl(selectedCustomer.value?.whatsapp ?? '', customerMessage.value))

const pendingRequirement = computed(() => {
  if (!draft.customerId) return 'Escolha o cliente.'
  if (priceValue.value <= 0) return 'Confira o valor da arte.'
  if (isPaidStatus.value && !draft.paidOn) return 'Informe a data em que o pagamento foi confirmado.'
  return findDiscountProblem(priceValue.value, draft.discount)
})

const isSaveDisabled = computed(() => Boolean(pendingRequirement.value) || isSaving.value)

watch(
  () => draft.status,
  (status) => {
    draft.paidOn = resolveArtPaidOn(status, draft.paidOn, today)
    selectedMessageKind.value = findArtMessageKind(status)
  },
)

async function save(): Promise<void> {
  if (isSaveDisabled.value) return

  isSaving.value = true
  saveErrorMessage.value = ''
  const artDraft: ArtCreationDraft = { ...draft, price: priceValue.value, description: draft.description.trim() }

  try {
    if (editedArt) await artsStore.updateArt(editedArt.id, artDraft)
    else await artsStore.createArt(artDraft)
    router.push({ name: 'panel-arts' })
  } catch (error) {
    saveErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}

async function deleteArt(): Promise<void> {
  if (!editedArt || isSaving.value) return
  if (!(await deleteConfirmationStore.ask(`Excluir a arte ${editedArt.code}?`))) return

  isSaving.value = true
  saveErrorMessage.value = ''

  try {
    await artsStore.deleteArt(editedArt.id)
    router.push({ name: 'panel-arts' })
  } catch (error) {
    saveErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div v-if="isArtMissing" class="flex flex-col items-center rounded-3xl bg-surface px-6 py-16 text-center shadow-card">
    <p class="text-xl font-semibold tracking-tight text-heading">Arte não encontrada.</p>
    <RouterLink :to="{ name: 'panel-arts' }" class="panel-button mt-8">Voltar para artes</RouterLink>
  </div>

  <div v-else>
    <RouterLink :to="{ name: 'panel-arts' }" class="panel-link text-sm">← Artes</RouterLink>
    <div class="mt-3 flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-[30px] leading-tight font-extrabold tracking-tight sm:text-[34px]">{{ editedArt ? `Arte ${editedArt.code}` : 'Nova arte' }}</h1>
      <RouterLink v-if="canLaunchOrder" :to="{ name: 'panel-order-new', query: { cliente: draft.customerId } }" class="panel-button-quiet">
        Lançar pedido do caderno
      </RouterLink>
    </div>

    <form class="mt-10 grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-14" novalidate @submit.prevent="save">
      <div class="min-w-0 space-y-8">
        <div>
          <div class="flex items-baseline justify-between gap-3">
            <label for="art-customer" class="text-[15px] font-semibold text-heading">Cliente</label>
            <RouterLink v-if="!editedArt" :to="{ name: 'panel-customer-new', query: { arte: 'nova' } }" class="panel-link text-sm">Cadastrar cliente</RouterLink>
          </div>
          <select id="art-customer" v-model="draft.customerId" class="panel-field mt-3">
            <option value="" disabled>Escolha o cliente</option>
            <option v-for="customer in customers" :key="customer.id" :value="customer.id">{{ customer.name }}</option>
          </select>
        </div>

        <div>
          <p id="art-status-label" class="text-[15px] font-semibold text-heading">Status</p>
          <div role="radiogroup" aria-labelledby="art-status-label" class="mt-3 flex flex-wrap gap-2">
            <button
              v-for="statusOption in artStatuses"
              :key="statusOption.value"
              type="button"
              role="radio"
              :aria-checked="draft.status === statusOption.value"
              class="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[14px] font-medium transition duration-300 ease-apple"
              :class="draft.status === statusOption.value ? 'border-primary bg-primary-soft text-primary' : 'border-hairline bg-surface text-subtle hover:border-primary/40 hover:text-heading'"
              @click="draft.status = statusOption.value"
            >
              <span class="size-2 rounded-full" :class="statusOption.dotClass" aria-hidden="true"></span>
              {{ statusOption.label }}
            </button>
          </div>
          <div v-if="isPaidStatus" class="mt-5">
            <label for="art-paid-on" class="text-sm font-semibold text-heading">Pagamento confirmado em</label>
            <input id="art-paid-on" v-model="draft.paidOn" type="date" :max="todayInputValue" class="panel-field mt-2 block sm:w-56" />
          </div>
        </div>

        <div>
          <label for="art-description" class="text-[15px] font-semibold text-heading">O que o cliente quer</label>
          <textarea
            id="art-description"
            v-model="draft.description"
            rows="5"
            maxlength="5000"
            placeholder="Tema, elementos, referências, alterações combinadas…"
            class="panel-field mt-3 resize-y"
          ></textarea>
        </div>

        <div v-if="hasCustomerMessage">
          <p id="art-message-label" class="text-[15px] font-semibold text-heading">Mensagem para o cliente</p>
          <div role="radiogroup" aria-labelledby="art-message-label" class="mt-3 flex flex-wrap gap-2">
            <button
              v-for="messageOption in artMessageOptions"
              :key="messageOption.kind"
              type="button"
              role="radio"
              :aria-checked="selectedMessageKind === messageOption.kind"
              class="rounded-full border px-4 py-2 text-[14px] font-medium transition duration-300 ease-apple"
              :class="selectedMessageKind === messageOption.kind ? 'border-primary bg-primary-soft text-primary' : 'border-hairline bg-surface text-subtle hover:border-primary/40 hover:text-heading'"
              @click="selectedMessageKind = messageOption.kind"
            >
              {{ messageOption.label }}
            </button>
          </div>
          <p class="mt-3 rounded-3xl border border-hairline bg-surface p-5 text-[15px] leading-relaxed whitespace-pre-line text-heading">{{ customerMessage }}</p>
          <div class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <a :href="customerMessageUrl" target="_blank" rel="noopener noreferrer" class="panel-button">
              <IconWhatsapp class="size-5" />
              Enviar no WhatsApp
            </a>
            <p v-if="!selectedCustomer?.whatsapp" class="text-sm text-subtle">Cliente sem WhatsApp no cadastro: você escolhe o contato ao abrir.</p>
          </div>
        </div>
      </div>

      <aside class="min-w-0 lg:sticky lg:top-8 lg:self-start">
        <div class="rounded-3xl bg-surface p-6 shadow-card sm:p-8">
          <label for="art-price" class="block text-[15px] font-semibold text-heading">Valor da arte (R$)</label>
          <input id="art-price" v-model.number="draft.price" type="number" min="0" step="0.01" inputmode="decimal" class="panel-field mt-3" />

          <DiscountField id="art-discount" v-model="draft.discount" class="mt-6" />

          <fieldset class="mt-6">
            <legend class="text-[15px] font-semibold text-heading">Pagamento</legend>
            <PaymentMethodPicker v-model="draft.payment" :subtotal="discountedPrice" :shipping-fee="0" allows-pix-without-discount class="mt-3" />
          </fieldset>

          <dl class="mt-8 space-y-3 border-t border-hairline pt-6 text-[15px]">
            <div class="flex justify-between">
              <dt class="text-subtle">Arte</dt>
              <dd class="text-heading">{{ formatCurrency(priceValue) }}</dd>
            </div>
            <div v-if="discountAdjustment" class="flex justify-between">
              <dt class="text-subtle">{{ discountAdjustment.label }}</dt>
              <dd class="text-positive">{{ formatCurrency(discountAdjustment.amount) }}</dd>
            </div>
            <div v-if="paymentAdjustment" class="flex justify-between">
              <dt class="text-subtle">{{ paymentAdjustment.label }}</dt>
              <dd :class="paymentAdjustment.amount < 0 ? 'text-positive' : 'text-heading'">{{ formatCurrency(paymentAdjustment.amount) }}</dd>
            </div>
            <div class="flex justify-between pt-3 text-lg font-semibold">
              <dt class="text-heading">Total</dt>
              <dd class="text-heading">{{ formatCurrency(chargedTotal) }}</dd>
            </div>
          </dl>

          <button type="submit" class="panel-button mt-8 h-13 w-full text-base" :disabled="isSaveDisabled">{{ isSaving ? 'Salvando…' : 'Salvar arte' }}</button>
          <p v-if="saveErrorMessage" class="mt-3 text-center text-sm text-negative" role="alert">{{ saveErrorMessage }}</p>
          <p v-else-if="pendingRequirement" class="mt-3 text-center text-sm text-subtle">{{ pendingRequirement }}</p>
        </div>

        <button
          v-if="editedArt"
          type="button"
          class="mt-5 w-full text-sm text-subtle transition-colors hover:text-negative disabled:opacity-40"
          :disabled="isSaving"
          @click="deleteArt"
        >
          Excluir arte
        </button>
      </aside>
    </form>
  </div>
</template>
