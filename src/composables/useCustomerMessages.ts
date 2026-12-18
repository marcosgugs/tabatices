import { storeConfig } from '@/config/store'
import { describePaymentDetails } from '@/composables/usePayment'
import { calculateProductionDays, calculateSubtotal } from '@/composables/useOrderSummary'
import { applyDiscount } from '@/composables/useDiscount'
import { formatCurrency } from '@/composables/useCurrency'
import { products } from '@/data/products'
import type { DeliveryMethod, OrderStatus, PanelOrderDraft } from '@/types/panel'

export type CustomerMessageKind =
  | 'art_without_reference'
  | 'art_with_reference'
  | 'order_received'
  | 'payment_received'
  | 'order_shipped'
  | 'ready_for_pickup'

export interface CustomerMessageOption {
  kind: CustomerMessageKind
  label: string
}

interface CustomerMessageContext {
  customerName: string
  order: Pick<PanelOrderDraft, 'items' | 'deliveryMethod' | 'shippingFee' | 'discount' | 'payment' | 'trackingUrl'>
}

const sharedMessageOptions: CustomerMessageOption[] = [
  { kind: 'order_received', label: 'Pedido recebido' },
  { kind: 'payment_received', label: 'Pagamento recebido' },
]

const customerMessageOptionsByDeliveryMethod: Record<DeliveryMethod, CustomerMessageOption[]> = {
  shipping: [...sharedMessageOptions, { kind: 'order_shipped', label: 'Pedido enviado' }],
  pickup: [...sharedMessageOptions, { kind: 'ready_for_pickup', label: 'Pronto para retirada' }],
}

const artMessageOptions: CustomerMessageOption[] = [
  { kind: 'art_without_reference', label: 'Arte sem referência' },
  { kind: 'art_with_reference', label: 'Arte com referência' },
]

export function findCustomerMessageOptions(status: OrderStatus, deliveryMethod: DeliveryMethod): CustomerMessageOption[] {
  const deliveryMessageOptions = customerMessageOptionsByDeliveryMethod[deliveryMethod]
  return status === 'awaiting_art' ? [...artMessageOptions, ...deliveryMessageOptions] : deliveryMessageOptions
}

const shippingMessageKindByStatus: Partial<Record<OrderStatus, CustomerMessageKind>> = {
  awaiting_art: 'art_without_reference',
  awaiting_payment: 'order_received',
  in_production: 'payment_received',
  ready_to_ship: 'payment_received',
  shipped: 'order_shipped',
  delivered: 'order_shipped',
}

const messageKindByStatusByDeliveryMethod: Record<DeliveryMethod, Partial<Record<OrderStatus, CustomerMessageKind>>> = {
  shipping: shippingMessageKindByStatus,
  pickup: {
    ...shippingMessageKindByStatus,
    ready_to_ship: 'ready_for_pickup',
    shipped: 'ready_for_pickup',
    delivered: 'ready_for_pickup',
  },
}

export function findMessageKindForStatus(status: OrderStatus, deliveryMethod: DeliveryMethod): CustomerMessageKind {
  return messageKindByStatusByDeliveryMethod[deliveryMethod][status] ?? 'order_received'
}

function buildGreeting(customerName: string): string {
  const firstName = customerName.trim().split(/\s+/)[0]
  return firstName ? `Oi, ${firstName}!` : 'Oi!'
}

const customNotebookPrice = products.find((product) => product.isCustom)?.price ?? 0

const artPriceLine = `Para eu criar a arte, cobro ${formatCurrency(storeConfig.customArtFee)}. Assim que você fizer o pagamento, eu inicio a criação. Você pode pedir alterações até ficar do jeitinho que imaginou e, quando aprovar, eu aplico a arte no caderno e te mando o link de compra, que sai por mais ${formatCurrency(customNotebookPrice)}. Combinado?`

const artPaymentQuestionLine = 'Você prefere pagar a arte por Pix ou cartão? Assim eu já gero o link para você.'

function buildArtIntro(customerName: string): string {
  return `${buildGreeting(customerName)} Que alegria saber que você quer uma capa personalizada 💚`
}

function buildArtWithoutReferenceMessage({ customerName }: CustomerMessageContext): string {
  return [
    buildArtIntro(customerName),
    '',
    artPriceLine,
    '',
    'Para eu entender direitinho o que você imagina, me conta um pouco mais:',
    '• O tema e os elementos que você quer na capa',
    '• Se é para você ou para presentear alguém',
    '• Imagens de referência, se tiver: fotos, desenhos ou estilos que você gosta ajudam muito',
    '',
    'Com isso eu começo a pensar no desenho.',
    '',
    artPaymentQuestionLine,
  ].join('\n')
}

function buildArtWithReferenceMessage({ customerName }: CustomerMessageContext): string {
  return [
    buildArtIntro(customerName),
    '',
    artPriceLine,
    '',
    'Recebi sua referência! Vou estudar com carinho como ela fica na capa kraft, com o meu traço feito à mão.',
    '',
    artPaymentQuestionLine,
  ].join('\n')
}

function buildOrderReceivedMessage({ customerName, order }: CustomerMessageContext): string {
  const paymentLines = order.payment
    ? ['', `Forma de pagamento: ${describePaymentDetails({ subtotal: applyDiscount(calculateSubtotal(order.items), order.discount), shippingFee: order.shippingFee }, order.payment)}`]
    : []

  return [
    `${buildGreeting(customerName)} Muito obrigada pelo seu pedido! 💚`,
    '',
    `Cada peça é feita à mão, com todo o cuidado, e a produção leva ${calculateProductionDays(order.items)} dias úteis.`,
    ...paymentLines,
    '',
    'Em seguida te envio o link para pagamento. Assim que ele for confirmado, começo a produção do seu pedido.',
    '',
    'Qualquer dúvida, é só me chamar por aqui!',
  ].join('\n')
}

function buildPaymentReceivedMessage({ customerName, order }: CustomerMessageContext): string {
  const nextStepLine =
    order.deliveryMethod === 'pickup'
      ? 'Assim que terminar, te aviso por aqui para combinarmos a retirada.'
      : 'Assim que ele for enviado, te aviso por aqui.'

  return [
    `${buildGreeting(customerName)} Seu pagamento foi confirmado ✨`,
    '',
    `Já comecei a produção e seu pedido fica pronto em ${calculateProductionDays(order.items)} dias úteis. ${nextStepLine}`,
  ].join('\n')
}

function buildOrderShippedMessage({ customerName, order }: CustomerMessageContext): string {
  const trackingUrl = order.trackingUrl.trim()
  const trackingLines = trackingUrl ? ['', `Acompanhe a entrega por aqui: ${trackingUrl}`] : []

  return [
    `${buildGreeting(customerName)} Seu pedido já está a caminho 📦`,
    ...trackingLines,
    '',
    `Espero que você goste muito! Quando ele chegar, me diz se chegou tudo certinho e, se quiser, me marca no Instagram @${storeConfig.instagramHandle} 💚`,
  ].join('\n')
}

function buildReadyForPickupMessage({ customerName }: CustomerMessageContext): string {
  return [
    `${buildGreeting(customerName)} Seu pedido está pronto para retirada ✨`,
    '',
    `Quando fica bom para você retirar? Me conta o dia e o horário que preferir e eu te passo o ponto de entrega certinho, aqui no ${storeConfig.pickup.location}.`,
    '',
    'Qualquer dúvida, é só me chamar por aqui! 💚',
  ].join('\n')
}

const messageBuilders: Record<CustomerMessageKind, (context: CustomerMessageContext) => string> = {
  art_without_reference: buildArtWithoutReferenceMessage,
  art_with_reference: buildArtWithReferenceMessage,
  order_received: buildOrderReceivedMessage,
  payment_received: buildPaymentReceivedMessage,
  order_shipped: buildOrderShippedMessage,
  ready_for_pickup: buildReadyForPickupMessage,
}

export function buildCustomerMessage(kind: CustomerMessageKind, context: CustomerMessageContext): string {
  return messageBuilders[kind](context)
}
