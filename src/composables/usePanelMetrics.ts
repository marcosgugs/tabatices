import { findProductBySlug } from '@/data/products'
import { openStatuses, soldStatuses } from '@/data/orderStatuses'
import { calculateProfit, calculateSubtotal, calculateTotal, countNotebooks } from '@/composables/useOrderSummary'
import { calculateDiscountAmount } from '@/composables/useDiscount'
import { describePayment } from '@/composables/usePayment'
import type { CartItem } from '@/types/cart'
import type { Customer, OrderStatus, PanelOrder } from '@/types/panel'

export type MetricsPeriodId = 'last_30_days' | 'last_90_days' | 'last_12_months' | 'all_time'

type BucketSize = 'week' | 'month'

export interface MetricsPeriod {
  id: MetricsPeriodId
  label: string
  days: number | null
  bucketSize: BucketSize
  comparisonLabel: string
}

export interface PeriodRange {
  start: Date
  previousStart: Date | null
}

export interface SalesSummary {
  revenue: number
  profit: number
  notebookCount: number
  orderCount: number
  averageTicket: number
  discountTotal: number
}

export interface RankedRow {
  label: string
  value: number
}

export interface SalesBucket {
  label: string
  description: string
  notebookCount: number
  revenue: number
}

export interface OpenStatusSummary {
  status: OrderStatus
  orderCount: number
  notebookCount: number
}

type CustomerFinder = (id: string) => Customer | undefined

const dayInMilliseconds = 24 * 60 * 60 * 1000
const daysPerWeek = 7
const customProductLabel = 'Capa personalizada'
const otherRowsLabel = 'Outros'
const dayMonthFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })
const shortMonthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
const longMonthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })

export const metricsPeriods: MetricsPeriod[] = [
  { id: 'last_30_days', label: '30 dias', days: 30, bucketSize: 'week', comparisonLabel: 'vs 30 dias anteriores' },
  { id: 'last_90_days', label: '90 dias', days: 90, bucketSize: 'week', comparisonLabel: 'vs 90 dias anteriores' },
  { id: 'last_12_months', label: '1 ano', days: 365, bucketSize: 'month', comparisonLabel: 'vs ano anterior' },
  { id: 'all_time', label: 'Tudo', days: null, bucketSize: 'month', comparisonLabel: '' },
]

export function isSold(order: PanelOrder): boolean {
  return soldStatuses.includes(order.status)
}

function findOrderDate(order: PanelOrder): Date {
  return new Date(order.createdAt)
}

function subtractDays(date: Date, days: number): Date {
  return new Date(date.getTime() - days * dayInMilliseconds)
}

export function findPeriodRange(period: MetricsPeriod, soldOrders: PanelOrder[], now: Date): PeriodRange {
  if (period.days === null) {
    const firstSaleTime = Math.min(now.getTime(), ...soldOrders.map((order) => findOrderDate(order).getTime()))
    return { start: new Date(firstSaleTime), previousStart: null }
  }

  const start = subtractDays(now, period.days)
  return { start, previousStart: subtractDays(start, period.days) }
}

export function filterOrdersInRange(orders: PanelOrder[], start: Date, end?: Date): PanelOrder[] {
  return orders.filter((order) => {
    const orderDate = findOrderDate(order)
    return orderDate >= start && (!end || orderDate < end)
  })
}

export function summarizeSales(orders: PanelOrder[]): SalesSummary {
  const revenue = orders.reduce((total, order) => total + calculateTotal(order), 0)

  return {
    revenue,
    profit: orders.reduce((total, order) => total + calculateProfit(order), 0),
    notebookCount: orders.reduce((total, order) => total + countNotebooks(order.items), 0),
    orderCount: orders.length,
    averageTicket: orders.length ? revenue / orders.length : 0,
    discountTotal: orders.reduce((total, order) => total + calculateDiscountAmount(calculateSubtotal(order.items), order.discount), 0),
  }
}

export function calculateChangePercent(current: number, previous: number): number | null {
  if (previous === 0) return null
  return ((current - previous) / Math.abs(previous)) * 100
}

function rankTotals(entries: RankedRow[]): RankedRow[] {
  const totals = new Map<string, number>()
  entries.forEach(({ label, value }) => totals.set(label, (totals.get(label) ?? 0) + value))
  return [...totals].map(([label, value]) => ({ label, value })).sort((first, second) => second.value - first.value)
}

export function foldTail(rows: RankedRow[], limit: number): RankedRow[] {
  if (rows.length <= limit) return rows
  const keptRows = rows.slice(0, limit - 1)
  const otherTotal = rows.slice(limit - 1).reduce((total, row) => total + row.value, 0)
  return [...keptRows, { label: otherRowsLabel, value: otherTotal }]
}

function isNotebook(item: CartItem): boolean {
  return (findProductBySlug(item.slug)?.category ?? 'notebook') === 'notebook'
}

function describeNotebook(item: CartItem): string {
  return findProductBySlug(item.slug)?.isCustom ? customProductLabel : item.name
}

function listNotebookItems(orders: PanelOrder[]): CartItem[] {
  return orders.flatMap((order) => order.items.filter(isNotebook))
}

export function rankNotebooks(orders: PanelOrder[]): RankedRow[] {
  return rankTotals(listNotebookItems(orders).map((item) => ({ label: describeNotebook(item), value: item.quantity })))
}

export function rankPapers(orders: PanelOrder[]): RankedRow[] {
  return rankTotals(
    listNotebookItems(orders)
      .filter((item) => item.paper)
      .map((item) => ({ label: item.paper, value: item.quantity })),
  )
}

export function rankPaymentMethods(orders: PanelOrder[]): RankedRow[] {
  return rankTotals(orders.map((order) => ({ label: order.payment ? describePayment(order.payment) : 'Não informado', value: 1 })))
}

export function rankDeliveryMethods(orders: PanelOrder[]): RankedRow[] {
  return rankTotals(orders.map((order) => ({ label: order.deliveryMethod === 'pickup' ? 'Retirada' : 'Envio', value: 1 })))
}

export function rankStates(orders: PanelOrder[], findCustomer: CustomerFinder): RankedRow[] {
  return rankTotals(orders.map((order) => ({ label: findCustomer(order.customerId)?.address?.state || 'Sem endereço', value: 1 })))
}

export function rankCustomersByRevenue(orders: PanelOrder[], findCustomer: CustomerFinder): RankedRow[] {
  return rankTotals(orders.map((order) => ({ label: findCustomer(order.customerId)?.name ?? '—', value: calculateTotal(order) })))
}

export function countBuyingCustomers(orders: PanelOrder[]): number {
  return new Set(orders.map((order) => order.customerId)).size
}

export function countReturningCustomers(periodOrders: PanelOrder[], soldOrders: PanelOrder[]): number {
  const periodCustomerIds = new Set(periodOrders.map((order) => order.customerId))
  return [...periodCustomerIds].filter((customerId) => soldOrders.filter((order) => order.customerId === customerId).length > 1).length
}

export function summarizeOpenOrders(orders: PanelOrder[]): OpenStatusSummary[] {
  return openStatuses.map((status) => {
    const statusOrders = orders.filter((order) => order.status === status)
    return {
      status,
      orderCount: statusOrders.length,
      notebookCount: statusOrders.reduce((total, order) => total + countNotebooks(order.items), 0),
    }
  })
}

function startOfBucket(date: Date, bucketSize: BucketSize): Date {
  if (bucketSize === 'month') return new Date(date.getFullYear(), date.getMonth(), 1)
  const daysSinceMonday = (date.getDay() + daysPerWeek - 1) % daysPerWeek
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceMonday)
}

function startOfNextBucket(bucketStart: Date, bucketSize: BucketSize): Date {
  return bucketSize === 'month'
    ? new Date(bucketStart.getFullYear(), bucketStart.getMonth() + 1, 1)
    : new Date(bucketStart.getFullYear(), bucketStart.getMonth(), bucketStart.getDate() + daysPerWeek)
}

function labelBucket(bucketStart: Date, bucketSize: BucketSize): Pick<SalesBucket, 'label' | 'description'> {
  if (bucketSize === 'month') {
    return { label: shortMonthFormatter.format(bucketStart).replace('.', ''), description: longMonthFormatter.format(bucketStart) }
  }
  const dayMonth = dayMonthFormatter.format(bucketStart)
  return { label: dayMonth, description: `Semana de ${dayMonth}` }
}

export function groupSalesByBucket(orders: PanelOrder[], start: Date, now: Date, bucketSize: BucketSize): SalesBucket[] {
  const buckets: SalesBucket[] = []

  for (let bucketStart = startOfBucket(start, bucketSize); bucketStart <= now; bucketStart = startOfNextBucket(bucketStart, bucketSize)) {
    const bucketEnd = startOfNextBucket(bucketStart, bucketSize)
    const bucketOrders = orders.filter((order) => {
      const orderDate = findOrderDate(order)
      return orderDate >= bucketStart && orderDate < bucketEnd
    })

    buckets.push({
      ...labelBucket(bucketStart, bucketSize),
      notebookCount: bucketOrders.reduce((total, order) => total + countNotebooks(order.items), 0),
      revenue: bucketOrders.reduce((total, order) => total + calculateTotal(order), 0),
    })
  }

  return buckets
}
