import { paidArtStatuses } from '@/data/artStatuses'
import { toDateInputValue } from '@/composables/useDateInput'
import { applyDiscount } from '@/composables/useDiscount'
import { calculateChargedTotal } from '@/composables/usePayment'
import type { ArtCreation, ArtStatus } from '@/types/panel'

type ArtAmounts = Pick<ArtCreation, 'price' | 'discount' | 'payment'>

export function isArtPaid(art: Pick<ArtCreation, 'status'>): boolean {
  return paidArtStatuses.includes(art.status)
}

export function calculateArtTotal(art: ArtAmounts): number {
  return calculateChargedTotal({ subtotal: applyDiscount(art.price, art.discount), shippingFee: 0 }, art.payment)
}

export function calculateArtProfit(art: ArtAmounts): number {
  return art.payment?.method === 'card' ? applyDiscount(art.price, art.discount) : calculateArtTotal(art)
}

export function resolveArtPaidOn(status: ArtStatus, paidOn: string | null, today: Date): string | null {
  return paidArtStatuses.includes(status) ? paidOn || toDateInputValue(today) : null
}

export function describeArtCount(artCount: number): string {
  return artCount === 1 ? '1 arte' : `${artCount} artes`
}
