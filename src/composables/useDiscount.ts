import type { Discount } from '@/types/panel'

const maxDiscountPercent = 100
const percentFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

function roundToCents(amount: number): number {
  return Math.round(Number((amount * 100).toFixed(4))) / 100
}

export function calculateDiscountAmount(subtotal: number, discount: Discount | null): number {
  if (!discount) return 0
  const amount = discount.type === 'percent' ? (subtotal * discount.value) / maxDiscountPercent : discount.value
  return Math.max(0, Math.min(roundToCents(amount), subtotal))
}

export function applyDiscount(subtotal: number, discount: Discount | null): number {
  return subtotal - calculateDiscountAmount(subtotal, discount)
}

export function describeDiscount(discount: Discount): string {
  return discount.type === 'percent' ? `Desconto (${percentFormatter.format(discount.value)}%)` : 'Desconto'
}

export function findDiscountProblem(subtotal: number, discount: Discount | null): string {
  if (!discount) return ''
  if (discount.value < 0) return 'Confira o valor do desconto.'
  if (discount.type === 'percent' && discount.value > maxDiscountPercent) return 'O desconto não pode passar de 100%.'
  if (discount.type === 'amount' && discount.value > subtotal) return 'O desconto não pode passar do valor cobrado.'
  return ''
}
