import type { OrderStatus, OrderStatusOption } from '@/types/panel'

export const orderStatuses: OrderStatusOption[] = [
  { value: 'awaiting_art', label: 'Aguardando criação de arte', dotClass: 'bg-status-art', tintClass: 'bg-status-art/10 text-status-art', icon: 'brush' },
  { value: 'awaiting_payment', label: 'Aguardando pagamento', dotClass: 'bg-status-payment', tintClass: 'bg-status-payment/10 text-status-payment', icon: 'clock' },
  { value: 'in_production', label: 'Em produção', dotClass: 'bg-status-production', tintClass: 'bg-status-production/10 text-status-production', icon: 'scissors' },
  { value: 'ready_to_ship', label: 'Pronto pra envio', dotClass: 'bg-status-ready', tintClass: 'bg-status-ready/10 text-status-ready', icon: 'box' },
  { value: 'shipped', label: 'Enviado', dotClass: 'bg-status-shipped', tintClass: 'bg-status-shipped/10 text-status-shipped', icon: 'truck' },
  { value: 'delivered', label: 'Entregue', dotClass: 'bg-status-delivered', tintClass: 'bg-status-delivered/10 text-status-delivered', icon: 'check' },
  { value: 'canceled', label: 'Cancelado', dotClass: 'bg-status-canceled', tintClass: 'bg-status-canceled/10 text-status-canceled', icon: 'close' },
]

export const soldStatuses: OrderStatus[] = ['in_production', 'ready_to_ship', 'shipped', 'delivered']

export const dispatchPendingStatuses: OrderStatus[] = ['in_production', 'ready_to_ship']

export const notebookPendingStatuses: OrderStatus[] = ['awaiting_art', 'awaiting_payment', 'in_production']

export const openStatuses: OrderStatus[] = ['awaiting_art', 'awaiting_payment', 'in_production', 'ready_to_ship', 'shipped']

const statusFlow: OrderStatus[] = ['awaiting_art', 'awaiting_payment', 'in_production', 'ready_to_ship', 'shipped', 'delivered']

export function listAvailableStatuses(usedStatuses: OrderStatus[]): OrderStatusOption[] {
  return orderStatuses.filter((option) => option.value !== 'awaiting_art' || usedStatuses.includes(option.value))
}

export function findOrderStatus(status: OrderStatus): OrderStatusOption {
  return orderStatuses.find((option) => option.value === status) ?? orderStatuses[0]
}

export function findNextStatus(status: OrderStatus): OrderStatusOption | null {
  const flowIndex = statusFlow.indexOf(status)
  if (flowIndex === -1 || flowIndex === statusFlow.length - 1) return null
  return findOrderStatus(statusFlow[flowIndex + 1])
}
