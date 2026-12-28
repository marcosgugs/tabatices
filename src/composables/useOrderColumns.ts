import type { Payment } from '@/types/cart'
import type { DiscountColumns, PaymentColumns } from '@/types/database'
import type { Discount } from '@/types/panel'

export function toPayment(row: PaymentColumns): Payment | null {
  if (row.payment_method === 'card' && row.installment_count) return { method: 'card', installmentCount: row.installment_count }
  if (row.payment_method === 'pix' || row.payment_method === 'pix_without_discount') return { method: row.payment_method }
  return null
}

export function toDiscount(row: DiscountColumns): Discount | null {
  return row.discount_type && row.discount_value ? { type: row.discount_type, value: row.discount_value } : null
}

export function toPaymentColumns(payment: Payment | null): PaymentColumns {
  return { payment_method: payment?.method ?? null, installment_count: payment?.method === 'card' ? payment.installmentCount : null }
}

export function toDiscountColumns(discount: Discount | null): DiscountColumns {
  return { discount_type: discount?.type ?? null, discount_value: discount?.value ?? null }
}
