<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useCustomersStore } from '@/stores/customers'
import { usePanelOrdersStore } from '@/stores/panelOrders'
import { useStockStore } from '@/stores/stock'
import { findProductBySlug, products } from '@/data/products'
import { notebookPendingStatuses, orderStatuses, soldStatuses } from '@/data/orderStatuses'
import { formatCurrency } from '@/composables/useCurrency'
import { publicAsset } from '@/composables/usePublicAsset'
import { generateOrderCode } from '@/composables/useWhatsappCheckout'
import { calculateSubtotal } from '@/composables/useOrderSummary'
import { parseOrderMessage, type ParsedOrderMessage } from '@/composables/useOrderMessageParser'
import { calculateChargedTotal, describePaymentAdjustment } from '@/composables/usePayment'
import { calculateDiscountAmount, describeDiscount, findDiscountProblem } from '@/composables/useDiscount'
import { buildUsedProducts, describeStock, describeStockShortages } from '@/composables/useStock'
import { formatCpf } from '@/composables/useCpf'
import { toDateInputValue } from '@/composables/useDateInput'
import { findDispatchDeadline, resolvePaidOn } from '@/composables/useDispatchDeadline'
import { onlyDigits } from '@/composables/useDeliveryLookup'
import { buildPhoneWhatsappUrl, formatPhone, isValidPhone } from '@/composables/usePhone'
import { buildCustomerMessage, findCustomerMessageOptions, findMessageKindForStatus } from '@/composables/useCustomerMessages'
import SegmentedControl from '@/components/SegmentedControl.vue'
import QuantityStepper from '@/components/QuantityStepper.vue'
import PaymentMethodPicker from '@/components/PaymentMethodPicker.vue'
import IconWhatsapp from '@/components/IconWhatsapp.vue'
import DispatchDeadlineNotice from '@/components/DispatchDeadlineNotice.vue'
import type { CustomerDraft, DeliveryMethod, DiscountType, PanelOrderDraft } from '@/types/panel'

const orderCodePattern = /^[A-Z0-9-]{3,20}$/
const trackingUrlPattern = /^https?:\/\/\S+$/i
const halfCent = 0.005
const maxExtraQuantity = 99
const deliveryMethodLabels: Record<DeliveryMethod, string> = { shipping: 'Envio', pickup: 'Retirada' }
const deliveryMethodOptions = Object.values(deliveryMethodLabels)
const discountTypeLabels: Record<DiscountType, string> = { amount: 'R$', percent: '%' }
const discountTypeOptions = Object.values(discountTypeLabels)

const route = useRoute()
const router = useRouter()
const customersStore = useCustomersStore()
const { customers } = storeToRefs(customersStore)
const panelOrdersStore = usePanelOrdersStore()
const stockStore = useStockStore()
const { products: stockProducts } = storeToRefs(stockStore)
const today = new Date()
const todayInputValue = toDateInputValue(today)

const isEditing = route.name === 'panel-order'
const editedOrder = isEditing ? panelOrdersStore.findOrderByCode(String(route.params.code)) : undefined
const isOrderMissing = isEditing && !editedOrder
const preselectedCustomerId = typeof route.query.cliente === 'string' && customersStore.findCustomer(route.query.cliente) ? route.query.cliente : ''

const isStockTracked = editedOrder?.isStockTracked ?? true
const previousUsedProducts = editedOrder?.usedProducts ?? []

const draft = reactive<Omit<PanelOrderDraft, 'usedProducts'>>({
  code: editedOrder?.code ?? generateOrderCode(),
  customerId: editedOrder?.customerId ?? preselectedCustomerId,
  status: editedOrder?.status ?? 'awaiting_payment',
  items: editedOrder?.items.map((item) => ({ ...item })) ?? [],
  deliveryMethod: editedOrder?.deliveryMethod ?? 'shipping',
  shippingFee: editedOrder?.shippingFee ?? 0,
  discount: editedOrder?.discount ? { ...editedOrder.discount } : null,
  payment: editedOrder?.payment ? { ...editedOrder.payment } : null,
  trackingUrl: editedOrder?.trackingUrl ?? '',
  notes: editedOrder?.notes ?? '',
  paidOn: editedOrder?.paidOn ?? null,
  pickupOn: editedOrder?.pickupOn ?? null,
  finishedItemIds: [...(editedOrder?.finishedItemIds ?? [])],
})

const selectedMessageKind = ref(findMessageKindForStatus(draft.status, draft.deliveryMethod))

const isPastingMessage = ref(!isEditing && !preselectedCustomerId)
const orderMessage = ref('')
const messageErrorMessage = ref('')
const messageField = ref<HTMLTextAreaElement | null>(null)
const importedMessage = ref<ParsedOrderMessage | null>(null)
const newCustomer = ref<CustomerDraft | null>(null)
const customerPhone = ref('')
const discountType = ref<DiscountType>(editedOrder?.discount?.type ?? 'amount')
const discountInput = ref<number | ''>(editedOrder?.discount?.value ?? '')

const selectedSlug = ref(products[0].slug)
const selectedPaper = ref('')
const itemQuantity = ref(1)
const itemUnitPrice = ref<number | ''>('')
const isSaving = ref(false)
const saveErrorMessage = ref('')
const stockErrorMessage = ref('')
const extraQuantities = ref<Record<string, number>>(
  Object.fromEntries(previousUsedProducts.filter((product) => product.kind !== 'notebook').map((product) => [product.productId, product.quantity])),
)

const selectedProduct = computed(() => findProductBySlug(selectedSlug.value) ?? products[0])
const paperLabels = computed(() => selectedProduct.value.paperOptions.map((option) => option.label))
const selectedPaperStock = computed(() => stockProducts.value.find((product) => product.paper === selectedPaper.value)?.quantity)

const usedProducts = computed(() =>
  isStockTracked ? buildUsedProducts(draft.items, extraQuantities.value, previousUsedProducts, stockProducts.value) : previousUsedProducts,
)
const usedNotebooks = computed(() => usedProducts.value.filter((product) => product.kind === 'notebook'))
const usedExtras = computed(() => stockProducts.value.filter((product) => product.id in extraQuantities.value))
const availableExtras = computed(() =>
  stockProducts.value.filter((product) => product.kind !== 'notebook' && !product.isArchived && !(product.id in extraQuantities.value)),
)

const suggestedUnitPrice = computed(() => {
  const paperOption = selectedProduct.value.paperOptions.find((option) => option.label === selectedPaper.value)
  return (selectedProduct.value.price ?? 0) + (paperOption?.priceDelta ?? 0)
})

const canAddItem = computed(() => Number(itemUnitPrice.value) > 0)
const normalizedCode = computed(() => draft.code.trim().toUpperCase())
const normalizedTrackingUrl = computed(() => draft.trackingUrl.trim())
const shippingFeeValue = computed(() => Number(draft.shippingFee) || 0)
const subtotal = computed(() => calculateSubtotal(draft.items))
const total = computed(() => subtotal.value + shippingFeeValue.value)
const discountAmount = computed(() => calculateDiscountAmount(subtotal.value, draft.discount))
const discountedSubtotal = computed(() => subtotal.value - discountAmount.value)
const discountAdjustment = computed(() =>
  draft.discount && discountAmount.value > 0 ? { label: describeDiscount(draft.discount), amount: -discountAmount.value } : null,
)
const paymentBase = computed(() => ({ subtotal: discountedSubtotal.value, shippingFee: shippingFeeValue.value }))
const chargedTotal = computed(() => calculateChargedTotal(paymentBase.value, draft.payment))
const paymentAdjustment = computed(() => describePaymentAdjustment(paymentBase.value, draft.payment))
const isPaidStatus = computed(() => soldStatuses.includes(draft.status))
const isPickupDelivery = computed(() => draft.deliveryMethod === 'pickup')
const dispatchDeadline = computed(() => findDispatchDeadline(draft, today))
const pendingNewCustomer = computed(() => (draft.customerId ? null : newCustomer.value))
const hasPendingCustomerDetails = computed(() => Boolean(pendingNewCustomer.value?.address || pendingNewCustomer.value?.cpf))
const selectedCustomer = computed(() => customersStore.findCustomer(draft.customerId))
const needsCustomerPhone = computed(() => Boolean(selectedCustomer.value || pendingNewCustomer.value) && !selectedCustomer.value?.whatsapp)
const typedCustomerPhone = computed(() => (isValidPhone(customerPhone.value) ? onlyDigits(customerPhone.value) : ''))
const customerWhatsapp = computed(() => selectedCustomer.value?.whatsapp || typedCustomerPhone.value)
const customerMessageOptions = computed(() => findCustomerMessageOptions(draft.status, draft.deliveryMethod))

const deliveryMethodLabel = computed({
  get: () => deliveryMethodLabels[draft.deliveryMethod],
  set: (label: string) => {
    draft.deliveryMethod = label === deliveryMethodLabels.pickup ? 'pickup' : 'shipping'
  },
})

const discountTypeLabel = computed({
  get: () => discountTypeLabels[discountType.value],
  set: (label: string) => {
    discountType.value = label === discountTypeLabels.percent ? 'percent' : 'amount'
  },
})

const customerMessage = computed(() =>
  buildCustomerMessage(selectedMessageKind.value, {
    customerName: selectedCustomer.value?.name ?? pendingNewCustomer.value?.name ?? '',
    order: draft,
  }),
)

const customerMessageUrl = computed(() => buildPhoneWhatsappUrl(customerWhatsapp.value, customerMessage.value))

const duplicateOrder = computed(() => {
  const existingOrder = panelOrdersStore.findOrderByCode(normalizedCode.value)
  return existingOrder && existingOrder.id !== editedOrder?.id ? existingOrder : undefined
})

const importWarnings = computed(() => {
  if (!importedMessage.value) return []

  const { code, items, shippingFee, payment, customerCpf, total: messageTotal } = importedMessage.value
  const unknownItemNames = draft.items.filter((item) => !item.slug).map((item) => item.name)
  const registeredCpf = selectedCustomer.value?.cpf
  const warnings: string[] = []

  if (!code) warnings.push('Não achei o número do pedido na mensagem, então gerei um novo.')
  if (items.length === 0) warnings.push('Não achei os itens na mensagem.')
  if (shippingFee === null) warnings.push('Não achei o frete na mensagem.')
  if (!payment) warnings.push('Não achei a forma de pagamento na mensagem.')
  if (customerCpf && registeredCpf && customerCpf !== registeredCpf) {
    warnings.push(`O CPF da mensagem (${formatCpf(customerCpf)}) é diferente do que está no cadastro do cliente.`)
  }
  if (unknownItemNames.length) {
    warnings.push(`Fora do catálogo: ${unknownItemNames.join(', ')}. Entrou com o nome e o preço da mensagem.`)
  }
  if (messageTotal !== null && Math.abs(messageTotal - total.value) > halfCent) {
    warnings.push(`O total da mensagem é ${formatCurrency(messageTotal)}, mas itens + frete somam ${formatCurrency(total.value)}.`)
  }

  return warnings
})

const pendingRequirement = computed(() => {
  if (!orderCodePattern.test(normalizedCode.value)) return 'Informe o número do pedido (letras, números e hífen).'
  if (duplicateOrder.value) return 'Esse número de pedido já está cadastrado.'
  if (!draft.customerId && !newCustomer.value) return 'Escolha o cliente.'
  if (needsCustomerPhone.value && !typedCustomerPhone.value) {
    return customerPhone.value ? 'Confira o WhatsApp do cliente com DDD.' : 'Informe o WhatsApp do cliente.'
  }
  if (draft.items.length === 0) return 'Adicione pelo menos um item.'
  if (isPaidStatus.value && !draft.paidOn) return 'Informe a data em que o pagamento foi confirmado.'
  if (Number(draft.shippingFee) < 0) return 'Confira o valor do frete.'
  if (Number(discountInput.value) < 0) return 'Confira o valor do desconto.'
  const discountProblem = findDiscountProblem(subtotal.value, draft.discount)
  if (discountProblem) return discountProblem
  if (normalizedTrackingUrl.value && !trackingUrlPattern.test(normalizedTrackingUrl.value)) return 'Confira o link de rastreio (deve começar com https://).'
  return ''
})

const stockWarnings = computed(() => {
  if (!isStockTracked || !notebookPendingStatuses.includes(draft.status)) return []

  const deductedProducts = editedOrder?.status === 'canceled' ? [] : previousUsedProducts
  return describeStockShortages(usedProducts.value, deductedProducts, stockProducts.value)
})

const isSaveDisabled = computed(() => Boolean(pendingRequirement.value) || isSaving.value)

watch(
  selectedProduct,
  (product) => {
    selectedPaper.value = product.paperOptions[0]?.label ?? ''
    itemQuantity.value = 1
  },
  { immediate: true },
)

watch(
  suggestedUnitPrice,
  (price) => {
    itemUnitPrice.value = price > 0 ? price : ''
  },
  { immediate: true },
)

watch(
  [() => draft.status, () => draft.deliveryMethod],
  ([status, deliveryMethod]) => {
    selectedMessageKind.value = findMessageKindForStatus(status, deliveryMethod)
  },
)

watch(
  () => draft.status,
  (status) => {
    draft.paidOn = resolvePaidOn(status, draft.paidOn, today)
  },
)

watch([discountType, discountInput], ([type, value]) => {
  draft.discount = Number(value) > 0 ? { type, value: Number(value) } : null
})

watch(isPastingMessage, async (isPasting) => {
  if (!isPasting) return
  await nextTick()
  messageField.value?.focus()
})

onMounted(() => {
  messageField.value?.focus()
  stockStore.load().catch((error: Error) => {
    stockErrorMessage.value = error.message
  })
})

function fillFromMessage(): void {
  const parsedMessage = parseOrderMessage(orderMessage.value)

  if (!parsedMessage) {
    messageErrorMessage.value = 'Não reconheci essa mensagem. Cole a mensagem completa do pedido feito pelo site.'
    return
  }

  const matchedCustomer = parsedMessage.customerName ? customersStore.findCustomerByName(parsedMessage.customerName) : undefined

  Object.assign(draft, {
    code: parsedMessage.code ?? draft.code,
    customerId: matchedCustomer?.id ?? '',
    items: parsedMessage.items,
    deliveryMethod: parsedMessage.deliveryMethod,
    shippingFee: parsedMessage.shippingFee ?? 0,
    payment: parsedMessage.payment,
    notes: parsedMessage.shippingLabel ?? '',
  })

  newCustomer.value =
    !matchedCustomer && parsedMessage.customerName
      ? { name: parsedMessage.customerName, whatsapp: '', cpf: parsedMessage.customerCpf ?? '', address: parsedMessage.address, notes: '' }
      : null

  customerPhone.value = ''
  importedMessage.value = parsedMessage
  messageErrorMessage.value = ''
  isPastingMessage.value = false
}

function handleMessagePaste(event: ClipboardEvent): void {
  const pastedText = event.clipboardData?.getData('text/plain') ?? ''
  if (orderMessage.value.trim() || !parseOrderMessage(pastedText)) return

  event.preventDefault()
  orderMessage.value = pastedText
  fillFromMessage()
}

function reopenMessage(): void {
  orderMessage.value = ''
  messageErrorMessage.value = ''
  isPastingMessage.value = true
}

function handleCustomerPhoneInput(event: Event): void {
  customerPhone.value = formatPhone((event.target as HTMLInputElement).value)
}

function addItem(): void {
  if (!canAddItem.value) return
  const product = selectedProduct.value

  draft.items.push({
    id: crypto.randomUUID(),
    slug: product.slug,
    name: product.name,
    image: product.image,
    paper: selectedPaper.value,
    unitPrice: Number(itemUnitPrice.value),
    quantity: itemQuantity.value,
  })

  itemQuantity.value = 1
}

function removeItem(id: string): void {
  draft.items = draft.items.filter((item) => item.id !== id)
}

function addExtra(event: Event): void {
  const productSelect = event.target as HTMLSelectElement
  extraQuantities.value[productSelect.value] = 1
  productSelect.value = ''
}

function removeExtra(productId: string): void {
  delete extraQuantities.value[productId]
}

async function completeCustomerDetails(): Promise<void> {
  const customer = selectedCustomer.value
  if (!customer) return

  const completedWhatsapp = customer.whatsapp || typedCustomerPhone.value
  const completedCpf = customer.cpf || importedMessage.value?.customerCpf || ''
  if (completedWhatsapp === customer.whatsapp && completedCpf === customer.cpf) return

  const { id, createdAt, ...customerDraft } = customer
  await customersStore.updateCustomer(id, { ...customerDraft, whatsapp: completedWhatsapp, cpf: completedCpf })
}

function isStillFinished(itemId: string): boolean {
  const draftItem = draft.items.find((item) => item.id === itemId)
  const savedItem = editedOrder?.items.find((item) => item.id === itemId)
  return Boolean(draftItem && savedItem && draftItem.quantity <= savedItem.quantity)
}

async function save(): Promise<void> {
  if (pendingRequirement.value || isSaving.value) return

  isSaving.value = true
  saveErrorMessage.value = ''

  try {
    if (!stockStore.isLoaded) await stockStore.load()

    if (!draft.customerId && newCustomer.value) {
      const customer = await customersStore.createCustomer({ ...newCustomer.value, whatsapp: typedCustomerPhone.value })
      draft.customerId = customer.id
      newCustomer.value = null
    }

    await completeCustomerDetails()

    const orderDraft: PanelOrderDraft = {
      ...draft,
      code: normalizedCode.value,
      shippingFee: shippingFeeValue.value,
      trackingUrl: normalizedTrackingUrl.value,
      notes: draft.notes.trim(),
      paidOn: draft.paidOn || null,
      pickupOn: isPickupDelivery.value ? draft.pickupOn || null : null,
      finishedItemIds: draft.finishedItemIds.filter(isStillFinished),
      usedProducts: usedProducts.value,
    }

    if (editedOrder) await panelOrdersStore.updateOrder(editedOrder.id, orderDraft)
    else await panelOrdersStore.createOrder(orderDraft)
    router.push({ name: 'panel-orders' })
  } catch (error) {
    saveErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}

async function deleteOrder(): Promise<void> {
  if (!editedOrder || isSaving.value) return
  if (!window.confirm(`Excluir o pedido ${editedOrder.code}? Essa ação não pode ser desfeita.`)) return

  isSaving.value = true
  saveErrorMessage.value = ''

  try {
    await panelOrdersStore.deleteOrder(editedOrder.id)
    router.push({ name: 'panel-orders' })
  } catch (error) {
    saveErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div v-if="isOrderMissing" class="flex flex-col items-center rounded-3xl bg-surface shadow-card px-6 py-16 text-center">
    <p class="text-xl font-semibold tracking-tight text-heading">Pedido não encontrado.</p>
    <RouterLink :to="{ name: 'panel-orders' }" class="panel-button mt-8">Voltar para pedidos</RouterLink>
  </div>

  <div v-else>
    <RouterLink :to="{ name: 'panel-orders' }" class="panel-link text-sm">← Pedidos</RouterLink>
    <h1 class="mt-3 text-[30px] leading-tight font-extrabold tracking-tight sm:text-[34px]">
      {{ editedOrder ? `Pedido ${editedOrder.code}` : 'Novo pedido' }}
    </h1>

    <section v-if="isPastingMessage" class="mt-10 max-w-3xl rounded-3xl bg-surface shadow-card p-6 sm:p-8">
      <label for="order-message" class="text-[15px] font-semibold text-heading">Mensagem do WhatsApp</label>
      <p class="mt-1 text-sm text-subtle">Cole a mensagem do pedido que chegou pelo WhatsApp e o formulário é preenchido sozinho.</p>
      <textarea
        id="order-message"
        ref="messageField"
        v-model="orderMessage"
        rows="12"
        placeholder="Olá! Quero fazer um pedido na Tabatices…"
        class="panel-field mt-4 resize-y"
        @paste="handleMessagePaste"
      ></textarea>
      <p v-if="messageErrorMessage" class="mt-2 text-sm text-negative" role="alert">{{ messageErrorMessage }}</p>

      <div class="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" class="panel-button" :disabled="!orderMessage.trim()" @click="fillFromMessage">Preencher pedido</button>
        <button type="button" class="panel-link text-sm" @click="isPastingMessage = false">Preencher manualmente</button>
      </div>
    </section>

    <form v-else class="mt-10" novalidate @submit.prevent="save">
      <div v-if="importedMessage" class="mb-10 rounded-3xl border border-hairline bg-surface p-5 sm:p-6" role="status">
        <p class="text-[15px] font-semibold text-heading">Pedido preenchido pela mensagem. Confira antes de salvar.</p>
        <ul v-if="importWarnings.length" class="mt-2 space-y-1 text-sm text-negative">
          <li v-for="warning in importWarnings" :key="warning">{{ warning }}</li>
        </ul>
        <button type="button" class="panel-link mt-3 text-sm" @click="reopenMessage">Colar outra mensagem</button>
      </div>

      <button v-else-if="!editedOrder" type="button" class="panel-link -mt-4 mb-10 block text-sm" @click="reopenMessage">
        Colar mensagem do WhatsApp
      </button>

      <div class="grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-14">
        <div class="min-w-0 space-y-8">
          <div class="grid gap-6 sm:grid-cols-2">
            <div>
              <label for="order-code" class="text-[15px] font-semibold text-heading">Número do pedido</label>
              <input
                id="order-code"
                v-model="draft.code"
                type="text"
                autocomplete="off"
                autocapitalize="characters"
                spellcheck="false"
                maxlength="20"
                class="panel-field mt-3 uppercase"
              />
              <p v-if="duplicateOrder" class="mt-2 text-sm text-negative" role="alert">
                Esse pedido já está cadastrado.
                <RouterLink :to="{ name: 'panel-order', params: { code: duplicateOrder.code } }" class="font-medium underline">Ver pedido</RouterLink>
              </p>
              <p v-else class="mt-2 text-sm text-subtle">Veio pelo site? Use o número da mensagem do WhatsApp.</p>
            </div>

            <div>
              <div class="flex items-baseline justify-between gap-3">
                <label for="order-customer" class="text-[15px] font-semibold text-heading">Cliente</label>
                <RouterLink v-if="!editedOrder" :to="{ name: 'panel-customer-new', query: { pedido: 'novo' } }" class="panel-link text-sm">
                  Cadastrar cliente
                </RouterLink>
              </div>
              <p v-if="pendingNewCustomer" class="mt-3 rounded-2xl border border-dashed border-primary/30 bg-primary-soft px-4 py-3 text-sm text-heading">
                Ainda não há cadastro de <span class="font-semibold">{{ pendingNewCustomer.name }}</span>. Ele é criado ao salvar o
                pedido<template v-if="hasPendingCustomerDetails">, com os dados da mensagem</template>.
              </p>
              <select id="order-customer" v-model="draft.customerId" class="panel-field mt-3">
                <option value="" disabled>{{ newCustomer ? 'Ou escolha um cliente cadastrado' : 'Escolha o cliente' }}</option>
                <option v-for="customer in customers" :key="customer.id" :value="customer.id">{{ customer.name }}</option>
              </select>
            </div>

            <div v-if="needsCustomerPhone">
              <label for="order-customer-whatsapp" class="text-[15px] font-semibold text-heading">WhatsApp do cliente</label>
              <input
                id="order-customer-whatsapp"
                :value="customerPhone"
                type="tel"
                inputmode="numeric"
                autocomplete="off"
                placeholder="(11) 91234-5678"
                class="panel-field mt-3"
                @input="handleCustomerPhoneInput"
              />
              <p class="mt-2 text-sm text-subtle">Fica salvo no cadastro do cliente.</p>
            </div>
          </div>

          <div>
            <p id="order-status-label" class="text-[15px] font-semibold text-heading">Status</p>
            <div role="radiogroup" aria-labelledby="order-status-label" class="mt-3 flex flex-wrap gap-2">
              <button
                v-for="statusOption in orderStatuses"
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
              <label for="order-paid-on" class="text-sm font-semibold text-heading">Pagamento confirmado em</label>
              <div class="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
                <input id="order-paid-on" v-model="draft.paidOn" type="date" :max="todayInputValue" class="panel-field sm:w-56" />
                <DispatchDeadlineNotice v-if="dispatchDeadline" :deadline="dispatchDeadline" />
              </div>
            </div>
          </div>

          <div>
            <p class="text-[15px] font-semibold text-heading">Itens</p>

            <ul v-if="draft.items.length" class="mt-3 divide-y divide-hairline border-y border-hairline">
              <li v-for="item in draft.items" :key="item.id" class="flex gap-4 py-4">
                <img v-if="item.image" :src="publicAsset(item.image)" alt="" width="48" height="60" class="h-15 w-12 shrink-0 rounded-xl object-cover" />
                <span v-else class="h-15 w-12 shrink-0 rounded-xl bg-canvas" aria-hidden="true"></span>
                <div class="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div class="min-w-0">
                    <p class="font-medium text-heading">{{ item.name }}</p>
                    <p class="mt-0.5 text-sm text-subtle">
                      <span v-if="item.paper" class="mr-4">Miolo {{ item.paper.toLowerCase() }}</span>{{ formatCurrency(item.unitPrice) }} cada
                    </p>
                  </div>
                  <div class="flex items-center gap-4">
                    <QuantityStepper v-model="item.quantity" size="compact" />
                    <button type="button" class="text-sm text-subtle transition-colors hover:text-negative" @click="removeItem(item.id)">
                      Remover
                    </button>
                  </div>
                </div>
              </li>
            </ul>

            <div class="mt-4 rounded-3xl border border-hairline p-4 sm:p-5">
              <label for="item-product" class="sr-only">Produto</label>
              <select id="item-product" v-model="selectedSlug" class="panel-field">
                <option v-for="product in products" :key="product.slug" :value="product.slug">{{ product.name }}</option>
              </select>

              <SegmentedControl v-if="paperLabels.length" v-model="selectedPaper" :options="paperLabels" label="Miolo" class="mt-3" />
              <p
                v-if="selectedPaperStock !== undefined"
                class="mt-2 text-sm"
                :class="selectedPaperStock > 0 ? 'text-subtle' : 'text-negative'"
              >
                Estoque do miolo {{ selectedPaper.toLowerCase() }}: {{ describeStock(selectedPaperStock).toLowerCase() }}
              </p>

              <div class="mt-3 flex flex-wrap items-center gap-3">
                <QuantityStepper v-model="itemQuantity" size="compact" />
                <label class="min-w-32 flex-1">
                  <span class="sr-only">Preço unitário</span>
                  <input
                    v-model.number="itemUnitPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    inputmode="decimal"
                    placeholder="Preço unitário"
                    class="panel-field"
                    @keydown.enter.prevent="addItem"
                  />
                </label>
                <button type="button" class="panel-button-quiet px-5 disabled:opacity-40" :disabled="!canAddItem" @click="addItem">Adicionar</button>
              </div>
              <p v-if="!canAddItem" class="mt-2 text-sm text-subtle">Informe o preço combinado para adicionar.</p>
            </div>
          </div>

          <div v-if="isStockTracked">
            <h2 class="text-[15px] font-semibold text-heading">Produtos usados</h2>
            <p class="mt-1 text-sm text-subtle">O caderno entra sozinho, pelo miolo dos itens. Adicione caixa, papel seda, saco plástico…</p>
            <p v-if="stockErrorMessage" class="mt-2 text-sm text-negative" role="alert">{{ stockErrorMessage }}</p>

            <ul v-if="usedProducts.length" class="mt-3 divide-y divide-hairline border-y border-hairline">
              <li v-for="product in usedNotebooks" :key="product.productId" class="flex items-center justify-between gap-4 py-3">
                <span class="min-w-0 font-medium text-heading">{{ product.name }}</span>
                <span class="shrink-0 text-sm text-subtle"><span class="font-semibold text-heading tabular-nums">{{ product.quantity }}x</span> automático</span>
              </li>
              <li v-for="product in usedExtras" :key="product.id" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                <span class="min-w-0">
                  <span class="block font-medium text-heading">{{ product.name }}</span>
                  <span class="block text-sm text-subtle">Estoque: {{ describeStock(product.quantity).toLowerCase() }}</span>
                </span>
                <span class="flex items-center gap-4">
                  <QuantityStepper v-model="extraQuantities[product.id]" :max="maxExtraQuantity" size="compact" />
                  <button type="button" class="text-sm text-subtle transition-colors hover:text-negative" @click="removeExtra(product.id)">Remover</button>
                </span>
              </li>
            </ul>

            <template v-if="availableExtras.length">
              <label for="order-extra-product" class="sr-only">Adicionar produto usado</label>
              <select id="order-extra-product" class="panel-field mt-4" @change="addExtra">
                <option value="">Adicionar produto…</option>
                <option v-for="product in availableExtras" :key="product.id" :value="product.id">
                  {{ product.name }} ({{ describeStock(product.quantity).toLowerCase() }})
                </option>
              </select>
            </template>
          </div>

          <div>
            <label for="order-notes" class="text-[15px] font-semibold text-heading">Observações</label>
            <textarea
              id="order-notes"
              v-model="draft.notes"
              rows="3"
              placeholder="Forma de entrega, combinados…"
              class="panel-field mt-3 resize-y"
            ></textarea>
          </div>

          <div>
            <label for="order-tracking-url" class="text-[15px] font-semibold text-heading">Link de rastreio</label>
            <input
              id="order-tracking-url"
              v-model="draft.trackingUrl"
              type="url"
              autocomplete="off"
              spellcheck="false"
              maxlength="500"
              placeholder="Cole o link quando enviar o pedido"
              class="panel-field mt-3"
            />
          </div>

          <div>
            <p id="customer-message-label" class="text-[15px] font-semibold text-heading">Mensagem para o cliente</p>
            <div role="radiogroup" aria-labelledby="customer-message-label" class="mt-3 flex flex-wrap gap-2">
              <button
                v-for="messageOption in customerMessageOptions"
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
              <p v-if="!customerWhatsapp" class="text-sm text-subtle">Cliente sem WhatsApp no cadastro: você escolhe o contato ao abrir.</p>
            </div>
          </div>
        </div>

        <aside class="min-w-0 lg:sticky lg:top-8 lg:self-start">
          <div class="rounded-3xl bg-surface shadow-card p-6 sm:p-8">
            <p class="text-[15px] font-semibold text-heading">Entrega</p>
            <SegmentedControl v-model="deliveryMethodLabel" :options="deliveryMethodOptions" label="Entrega" class="mt-3" />

            <template v-if="isPickupDelivery">
              <label for="order-pickup-on" class="mt-6 block text-[15px] font-semibold text-heading">Data da retirada</label>
              <input id="order-pickup-on" v-model="draft.pickupOn" type="date" class="panel-field mt-3" />
              <p class="mt-2 text-sm text-subtle">Com a data preenchida, o prazo de entrega passa a ser ela.</p>
            </template>

            <label for="order-shipping" class="mt-6 block text-[15px] font-semibold text-heading">Frete</label>
            <input
              id="order-shipping"
              v-model.number="draft.shippingFee"
              type="number"
              min="0"
              step="0.01"
              inputmode="decimal"
              class="panel-field mt-3"
            />

            <label for="order-discount" class="mt-6 block text-[15px] font-semibold text-heading">Desconto</label>
            <div class="mt-3 flex items-center gap-2">
              <div class="w-28 shrink-0">
                <SegmentedControl v-model="discountTypeLabel" :options="discountTypeOptions" label="Tipo de desconto" />
              </div>
              <input
                id="order-discount"
                v-model.number="discountInput"
                type="number"
                min="0"
                step="0.01"
                inputmode="decimal"
                placeholder="Sem desconto"
                class="panel-field"
              />
            </div>

            <fieldset class="mt-6">
              <legend class="text-[15px] font-semibold text-heading">Pagamento</legend>
              <PaymentMethodPicker
                v-model="draft.payment"
                :subtotal="discountedSubtotal"
                :shipping-fee="shippingFeeValue"
                allows-pix-without-discount
                class="mt-3"
              />
            </fieldset>

            <dl class="mt-8 space-y-3 border-t border-hairline pt-6 text-[15px]">
              <div class="flex justify-between">
                <dt class="text-subtle">Itens</dt>
                <dd class="text-heading">{{ formatCurrency(subtotal) }}</dd>
              </div>
              <div v-if="discountAdjustment" class="flex justify-between">
                <dt class="text-subtle">{{ discountAdjustment.label }}</dt>
                <dd class="text-positive">{{ formatCurrency(discountAdjustment.amount) }}</dd>
              </div>
              <div class="flex justify-between">
                <dt class="text-subtle">Frete</dt>
                <dd class="text-heading">{{ formatCurrency(shippingFeeValue) }}</dd>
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

            <ul v-if="stockWarnings.length" class="mt-6 space-y-1 text-sm text-negative" role="status">
              <li v-for="warning in stockWarnings" :key="warning">{{ warning }}</li>
            </ul>

            <button type="submit" class="panel-button mt-8 h-13 w-full text-base" :disabled="isSaveDisabled">
              {{ isSaving ? 'Salvando…' : 'Salvar pedido' }}
            </button>
            <p v-if="saveErrorMessage" class="mt-3 text-center text-sm text-negative" role="alert">{{ saveErrorMessage }}</p>
            <p v-else-if="pendingRequirement" class="mt-3 text-center text-sm text-subtle">{{ pendingRequirement }}</p>
          </div>

          <button
            v-if="editedOrder"
            type="button"
            class="mt-5 w-full text-sm text-subtle transition-colors hover:text-negative disabled:opacity-40"
            :disabled="isSaving"
            @click="deleteOrder"
          >
            Excluir pedido
          </button>
        </aside>
      </div>
    </form>
  </div>
</template>
