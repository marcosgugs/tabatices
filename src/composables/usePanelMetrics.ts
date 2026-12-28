import { findProductBySlug } from '@/data/products'
import { openStatuses, soldStatuses } from '@/data/orderStatuses'
import { calculateProfit, calculateSubtotal, calculateTotal, countNotebooks } from '@/composables/useOrderSummary'
import { calculateArtProfit, calculateArtTotal } from '@/composables/useArtSummary'
import { calculateDiscountAmount } from '@/composables/useDiscount'
import { isPixPayment } from '@/composables/usePayment'
import type { CartItem } from '@/types/cart'
import type { ArtCreation, Customer, OrderStatus, PanelOrder } from '@/types/panel'

export type MetricsPeriodId = 'last_30_days' | 'last_90_days' | 'last_12_months' | 'all_time' | 'custom'

type BucketSize = 'day' | 'week' | 'month'

export interface MetricsPeriod {
  id: MetricsPeriodId
  label: string
  days: number | null
  bucketSize: BucketSize
  comparisonLabel: string
  headlineSuffix: string
}

export interface PeriodRange {
  start: Date
  end: Date | null
  previousStart: Date | null
}

export interface CustomPeriod {
  period: MetricsPeriod
  range: PeriodRange
}

export interface SalesSummary {
  revenue: number
  profit: number
  notebookCount: number
  orderCount: number
  averageTicket: number
  discountTotal: number
  customerCount: number
  artCount: number
  artRevenue: number
}

export interface RankedRow {
  label: string
  value: number
}

export interface CoverPaperRow {
  label: string
  image: string
  counts: number[]
  total: number
}

export interface CoverPaperCombination {
  label: string
  image: string
  paper: string
  notebookCount: number
}

export interface NotebookUnit {
  id: string
  name: string
  paper: string
  orderCode: string
}

export interface SalesBucket {
  label: string
  description: string
  summary: SalesSummary
  notebooks: NotebookUnit[]
}

export interface ShareSlice {
  label: string
  value: number
}

export interface OpenStatusSummary {
  status: OrderStatus
  orderCount: number
  notebookCount: number
}

type DatedSale = Pick<PanelOrder, 'createdAt'>

type CustomerFinder = (id: string) => Customer | undefined

const dayInMilliseconds = 24 * 60 * 60 * 1000
const daysPerWeek = 7
const customProductLabel = 'Capa personalizada'
const otherRowsLabel = 'Outros'
const dailyBucketDayLimit = 14
const weeklyBucketDayLimit = 180
const dayMonthFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })
const dayMonthYearFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
const longDayFormatter = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
const shortMonthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
const longMonthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })

export const metricsPeriods: MetricsPeriod[] = [
  { id: 'last_30_days', label: '30 dias', days: 30, bucketSize: 'week', comparisonLabel: 'vs 30 dias anteriores', headlineSuffix: 'nos últimos 30 dias' },
  { id: 'last_90_days', label: '90 dias', days: 90, bucketSize: 'week', comparisonLabel: 'vs 90 dias anteriores', headlineSuffix: 'nos últimos 90 dias' },
  { id: 'last_12_months', label: '1 ano', days: 365, bucketSize: 'month', comparisonLabel: 'vs ano anterior', headlineSuffix: 'nos últimos 12 meses' },
  { id: 'all_time', label: 'Tudo', days: null, bucketSize: 'month', comparisonLabel: '', headlineSuffix: 'desde o primeiro pedido' },
]

export const customPeriodLabel = 'Datas'

export const paperLabels = ['Pautado', 'Pontado', 'Liso']

export function isSold(order: PanelOrder): boolean {
  return soldStatuses.includes(order.status)
}

function findSaleDate(sale: DatedSale): Date {
  return new Date(sale.createdAt)
}

function subtractDays(date: Date, days: number): Date {
  return new Date(date.getTime() - days * dayInMilliseconds)
}

export function findPeriodRange(period: MetricsPeriod, sales: DatedSale[], now: Date): PeriodRange {
  if (period.days === null) {
    const firstSaleTime = Math.min(now.getTime(), ...sales.map((sale) => findSaleDate(sale).getTime()))
    return { start: new Date(firstSaleTime), end: null, previousStart: null }
  }

  const start = subtractDays(now, period.days)
  return { start, end: null, previousStart: subtractDays(start, period.days) }
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

function chooseBucketSize(days: number): BucketSize {
  if (days <= dailyBucketDayLimit) return 'day'
  return days <= weeklyBucketDayLimit ? 'week' : 'month'
}

export function buildCustomPeriod(firstDay: Date, lastDay: Date): CustomPeriod {
  const start = startOfDay(firstDay)
  const end = addDays(startOfDay(lastDay), 1)
  const days = Math.round((end.getTime() - start.getTime()) / dayInMilliseconds)
  const dayLabel = days === 1 ? 'dia anterior' : `${days} dias anteriores`

  return {
    period: {
      id: 'custom',
      label: customPeriodLabel,
      days,
      bucketSize: chooseBucketSize(days),
      comparisonLabel: `vs ${dayLabel}`,
      headlineSuffix: `de ${dayMonthYearFormatter.format(start)} a ${dayMonthYearFormatter.format(lastDay)}`,
    },
    range: { start, end, previousStart: addDays(start, -days) },
  }
}

export function filterSalesInRange<Sale extends DatedSale>(sales: Sale[], start: Date, end?: Date): Sale[] {
  return sales.filter((sale) => {
    const saleDate = findSaleDate(sale)
    return saleDate >= start && (!end || saleDate < end)
  })
}

export function summarizeSales(orders: PanelOrder[], arts: ArtCreation[]): SalesSummary {
  const orderRevenue = orders.reduce((total, order) => total + calculateTotal(order), 0)
  const orderProfit = orders.reduce((total, order) => total + calculateProfit(order), 0)
  const orderDiscounts = orders.reduce((total, order) => total + calculateDiscountAmount(calculateSubtotal(order.items), order.discount), 0)
  const artRevenue = arts.reduce((total, art) => total + calculateArtTotal(art), 0)

  return {
    revenue: orderRevenue + artRevenue,
    profit: arts.reduce((total, art) => total + calculateArtProfit(art), orderProfit),
    notebookCount: orders.reduce((total, order) => total + countNotebooks(order.items), 0),
    orderCount: orders.length,
    averageTicket: orders.length ? orderRevenue / orders.length : 0,
    discountTotal: arts.reduce((total, art) => total + calculateDiscountAmount(art.price, art.discount), orderDiscounts),
    customerCount: new Set([...orders, ...arts].map((sale) => sale.customerId)).size,
    artCount: arts.length,
    artRevenue,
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

export function crossCoversAndPapers(orders: PanelOrder[]): CoverPaperRow[] {
  const rowsByLabel = new Map<string, CoverPaperRow>()

  listNotebookItems(orders).forEach((item) => {
    const paperIndex = paperLabels.indexOf(item.paper)
    if (paperIndex < 0) return

    const label = describeNotebook(item)
    const row = rowsByLabel.get(label) ?? { label, image: item.image, counts: paperLabels.map(() => 0), total: 0 }
    row.counts[paperIndex] += item.quantity
    row.total += item.quantity
    rowsByLabel.set(label, row)
  })

  return [...rowsByLabel.values()].sort((first, second) => second.total - first.total)
}

export function findTopCombination(rows: CoverPaperRow[]): CoverPaperCombination | null {
  const combinations = rows.flatMap((row) =>
    row.counts.map((notebookCount, paperIndex) => ({ label: row.label, image: row.image, paper: paperLabels[paperIndex], notebookCount })),
  )
  return combinations.reduce<CoverPaperCombination | null>(
    (topCombination, combination) => (combination.notebookCount > (topCombination?.notebookCount ?? 0) ? combination : topCombination),
    null,
  )
}

function sumBy<Entry>(entries: Entry[], predicate: (entry: Entry) => boolean, measure: (entry: Entry) => number): number {
  return entries.filter(predicate).reduce((total, entry) => total + measure(entry), 0)
}

export function splitPapers(orders: PanelOrder[]): ShareSlice[] {
  const items = listNotebookItems(orders)
  return paperLabels.map((paper) => ({ label: paper, value: sumBy(items, (item) => item.paper === paper, (item) => item.quantity) }))
}

export function splitPayments(orders: PanelOrder[]): ShareSlice[] {
  const countOrders = (predicate: (order: PanelOrder) => boolean) => sumBy(orders, predicate, () => 1)
  return [
    { label: 'Pix', value: countOrders((order) => isPixPayment(order.payment)) },
    { label: 'Cartão à vista', value: countOrders((order) => order.payment?.method === 'card' && order.payment.installmentCount === 1) },
    { label: 'Cartão parcelado', value: countOrders((order) => order.payment?.method === 'card' && order.payment.installmentCount > 1) },
  ]
}

export function splitDeliveries(orders: PanelOrder[]): ShareSlice[] {
  return [
    { label: 'Envio', value: sumBy(orders, (order) => order.deliveryMethod === 'shipping', () => 1) },
    { label: 'Retirada', value: sumBy(orders, (order) => order.deliveryMethod === 'pickup', () => 1) },
  ]
}

export function rankStates(orders: PanelOrder[], findCustomer: CustomerFinder): RankedRow[] {
  return rankTotals(orders.map((order) => ({ label: findCustomer(order.customerId)?.address?.state || 'Sem endereço', value: 1 })))
}

export function rankCustomersByRevenue(orders: PanelOrder[], findCustomer: CustomerFinder): RankedRow[] {
  return rankTotals(orders.map((order) => ({ label: findCustomer(order.customerId)?.name ?? '—', value: calculateTotal(order) })))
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

function startOfWeek(date: Date): Date {
  const daysSinceMonday = (date.getDay() + daysPerWeek - 1) % daysPerWeek
  return addDays(date, -daysSinceMonday)
}

function startOfBucket(date: Date, bucketSize: BucketSize): Date {
  if (bucketSize === 'day') return startOfDay(date)
  return bucketSize === 'month' ? new Date(date.getFullYear(), date.getMonth(), 1) : startOfWeek(date)
}

function listNotebookUnits(orders: PanelOrder[]): NotebookUnit[] {
  return orders.flatMap((order) =>
    order.items.filter(isNotebook).flatMap((item) =>
      Array.from({ length: item.quantity }, (_unused, unitIndex) => ({
        id: `${order.id}-${item.id}-${unitIndex}`,
        name: describeNotebook(item),
        paper: item.paper,
        orderCode: order.code,
      })),
    ),
  )
}

function startOfNextBucket(bucketStart: Date, bucketSize: BucketSize): Date {
  if (bucketSize === 'month') return new Date(bucketStart.getFullYear(), bucketStart.getMonth() + 1, 1)
  return addDays(bucketStart, bucketSize === 'day' ? 1 : daysPerWeek)
}

function labelBucket(bucketStart: Date, bucketSize: BucketSize): Pick<SalesBucket, 'label' | 'description'> {
  if (bucketSize === 'month') {
    return { label: shortMonthFormatter.format(bucketStart).replace('.', ''), description: longMonthFormatter.format(bucketStart) }
  }
  const dayMonth = dayMonthFormatter.format(bucketStart)
  if (bucketSize === 'day') return { label: dayMonth, description: longDayFormatter.format(bucketStart) }
  return { label: dayMonth, description: `Semana de ${dayMonth}` }
}

export function groupSalesByBucket(
  orders: PanelOrder[],
  arts: ArtCreation[],
  start: Date,
  lastMoment: Date,
  bucketSize: BucketSize,
): SalesBucket[] {
  const buckets: SalesBucket[] = []

  for (let bucketStart = startOfBucket(start, bucketSize); bucketStart <= lastMoment; bucketStart = startOfNextBucket(bucketStart, bucketSize)) {
    const bucketEnd = startOfNextBucket(bucketStart, bucketSize)
    const bucketOrders = filterSalesInRange(orders, bucketStart, bucketEnd)

    buckets.push({
      ...labelBucket(bucketStart, bucketSize),
      summary: summarizeSales(bucketOrders, filterSalesInRange(arts, bucketStart, bucketEnd)),
      notebooks: listNotebookUnits(bucketOrders),
    })
  }

  return buckets
}
