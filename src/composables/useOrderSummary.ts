import { storeConfig } from '@/config/store'
import { findProductBySlug } from '@/data/products'
import { calculateChargedTotal } from '@/composables/usePayment'
import { applyDiscount } from '@/composables/useDiscount'
import type { CartItem } from '@/types/cart'
import type { PanelOrder, StockKind, UsedProduct } from '@/types/panel'
import type { ProductCategory } from '@/types/product'

type OrderAmounts = Pick<PanelOrder, 'items' | 'shippingFee' | 'discount' | 'payment'>
type OrderProducts = Pick<PanelOrder, 'items' | 'usedProducts'>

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

function countDecorItems(items: CartItem[]): number {
  return items.filter((item) => findItemCategory(item) === 'decor').reduce((total, item) => total + item.quantity, 0)
}

function calculateFixedCosts(items: CartItem[], costedProducts: UsedProduct[]): number {
  const { notebook, decor } = storeConfig.itemCostsByCategory
  const { shippingLabel, tissuePaper, supplies } = storeConfig.orderCosts
  const notebookCount = countNotebooks(items)
  const costedNotebookCount = costedProducts.filter((product) => product.kind === 'notebook').reduce((total, product) => total + product.quantity, 0)
  const costedKinds = new Set(costedProducts.map((product) => product.kind))
  const fixedCostsByKind: [StockKind, number][] = [
    ['bag', notebook.bag * notebookCount],
    ['box', notebook.box * notebookCount],
    ['tissue_paper', tissuePaper],
    ['shipping_label', shippingLabel],
    ['supplies', supplies],
  ]

  return fixedCostsByKind
    .filter(([kind]) => !costedKinds.has(kind))
    .reduce(
      (total, [, cost]) => total + cost,
      Math.max(0, notebookCount - costedNotebookCount) * notebook.product + countDecorItems(items) * sumCosts(decor),
    )
}

function calculateOrderCost(order: OrderProducts): number {
  const costedProducts = order.usedProducts.filter((product) => product.unitCost !== null)
  const usedProductsCost = costedProducts.reduce((total, product) => total + (product.unitCost ?? 0) * product.quantity, 0)
  return usedProductsCost + calculateFixedCosts(order.items, costedProducts)
}

export function calculateProfit(order: OrderAmounts & OrderProducts): number {
  const paymentBase = buildPaymentBase(order)
  const receivedAmount = order.payment?.method === 'card' ? paymentBase.subtotal + paymentBase.shippingFee : calculateChargedTotal(paymentBase, order.payment)
  return receivedAmount - order.shippingFee - calculateOrderCost(order)
}

export function formatOrderDate(isoDate: string): string {
  return orderDateFormatter.format(new Date(isoDate))
}
