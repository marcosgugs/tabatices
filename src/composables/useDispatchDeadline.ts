import { calculateProductionDays } from '@/composables/useOrderSummary'
import { parseDateInputValue, toDateInputValue } from '@/composables/useDateInput'
import { dispatchPendingStatuses, soldStatuses } from '@/data/orderStatuses'
import type { PanelIconName } from '@/components/PanelIcon.vue'
import type { OrderStatus, PanelOrder } from '@/types/panel'

export type DeadlineUrgency = 'overdue' | 'today' | 'soon' | 'planned'

export interface DispatchDeadline {
  actionLabel: string
  dateLabel: string
  remainingLabel: string
  urgency: DeadlineUrgency
  icon: PanelIconName
}

type DeadlineOrder = Pick<PanelOrder, 'status' | 'items' | 'deliveryMethod' | 'paidOn'>

const weekendDays = [0, 6]
const soonDayLimit = 2
const millisecondsPerDay = 86_400_000
const deadlineFormatter = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function addBusinessDays(start: Date, businessDayCount: number): Date {
  const deadline = startOfDay(start)
  let remainingDayCount = businessDayCount
  while (remainingDayCount > 0) {
    deadline.setDate(deadline.getDate() + 1)
    if (!weekendDays.includes(deadline.getDay())) remainingDayCount -= 1
  }
  return deadline
}

export function resolvePaidOn(status: OrderStatus, paidOn: string | null, today: Date): string | null {
  if (status === 'canceled') return paidOn
  if (!soldStatuses.includes(status)) return null
  return paidOn || toDateInputValue(today)
}

function describeRemainingDays(remainingDayCount: number): string {
  if (remainingDayCount < 0) {
    const lateDayCount = -remainingDayCount
    return `Atrasado há ${lateDayCount} ${lateDayCount === 1 ? 'dia' : 'dias'}`
  }
  if (remainingDayCount === 0) return 'Vence hoje'
  if (remainingDayCount === 1) return 'Vence amanhã'
  return `Faltam ${remainingDayCount} dias`
}

function findUrgency(remainingDayCount: number): DeadlineUrgency {
  if (remainingDayCount < 0) return 'overdue'
  if (remainingDayCount === 0) return 'today'
  return remainingDayCount <= soonDayLimit ? 'soon' : 'planned'
}

export function findDispatchDeadline(order: DeadlineOrder, today: Date): DispatchDeadline | null {
  if (!dispatchPendingStatuses.includes(order.status)) return null
  const paidDate = order.paidOn ? parseDateInputValue(order.paidOn) : null
  if (!paidDate) return null

  const deadline = addBusinessDays(paidDate, calculateProductionDays(order.items))
  const remainingDayCount = Math.round((deadline.getTime() - startOfDay(today).getTime()) / millisecondsPerDay)
  const isPickup = order.deliveryMethod === 'pickup'

  return {
    actionLabel: isPickup ? 'Entregar até' : 'Despachar até',
    dateLabel: deadlineFormatter.format(deadline),
    remainingLabel: describeRemainingDays(remainingDayCount),
    urgency: findUrgency(remainingDayCount),
    icon: isPickup ? 'bag' : 'truck',
  }
}
