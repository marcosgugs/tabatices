import { storeConfig } from '@/config/store'
import { findProductBySlug } from '@/data/products'
import { calculateChargedTotal } from '@/composables/usePayment'
import { applyDiscount } from '@/composables/useDiscount'
import type { CartItem } from '@/types/cart'
import type { PanelOrder } from '@/types/panel'
import type { ProductCategory } from '@/types/product'

type OrderAmounts = Pick<PanelOrder, 'items' | 'shippingFee' | 'discount' | 'payment'>

const orderDateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' })
const countFormatter = new Intl.NumberFormat('pt-BR')

export function calculateSubtotal(items: CartItem[]): number {
  return items.reduce((total, item) => total + item.unitPrice * item.quantity, 0)
}

export function calculateProductionDays(items: CartItem[]): number {
  const itemCount = items.reduce((total, item) => total + item.quantity, 0)
  const hasCustomItem = items.some((item) => findProductBySlug(item.slug)?.isCustom)
  const customExtraDays = hasCustomItem ? storeConfig.customProductExtraProductionDays : 0
  return itemCount + storeConfig.extraProductionDays + customExtraDays
}

function buildPaymentBase(order: OrderAmounts): { subtotal: number; shippingFee: number } {
  return { subtotal: applyDiscount(calculateSubtotal(order.items), order.discount), shippingFee: order.shippingFee }
}

export function calculateTotal(order: OrderAmounts): number {
  return calculateChargedTotal(buildPaymentBase(order), order.payment)
}

function findItemCategory(item: CartItem): ProductCategory {
  return findProductBySlug(item.slug)?.category ?? 'notebook'
}

export function countNotebooks(items: CartItem[]): number {
  return items.filter((item) => findItemCategory(item) === 'notebook').reduce((total, item) => total + item.quantity, 0)
}

export function areAllItemsFinished(items: CartItem[], finishedItemIds: string[]): boolean {
  return items.length > 0 && items.every((item) => finishedItemIds.includes(item.id))
}

export function describeNotebookCount(notebookCount: number): string {
  return notebookCount === 1 ? '1 caderno' : `${countFormatter.format(notebookCount)} cadernos`
}

export function describeOrderCount(orderCount: number): string {
  return orderCount === 1 ? '1 pedido' : `${countFormatter.format(orderCount)} pedidos`
}

function sumCosts(costs: Record<string, number>): number {
  return Object.values(costs).reduce((total, cost) => total + cost, 0)
}

export const notebookUnitCost = sumCosts(storeConfig.itemCostsByCategory.notebook)
export const orderCost = sumCosts(storeConfig.orderCosts)

function calculateItemsCost(items: CartItem[]): number {
  return items.reduce((total, item) => total + sumCosts(storeConfig.itemCostsByCategory[findItemCategory(item)]) * item.quantity, 0)
}

export function calculateProfit(order: OrderAmounts): number {
  const paymentBase = buildPaymentBase(order)
  const receivedAmount = order.payment?.method === 'card' ? paymentBase.subtotal + paymentBase.shippingFee : calculateChargedTotal(paymentBase, order.payment)
  return receivedAmount - order.shippingFee - calculateItemsCost(order.items) - orderCost
}

export function formatOrderDate(isoDate: string): string {
  return orderDateFormatter.format(new Date(isoDate))
}
