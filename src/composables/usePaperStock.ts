import { describeNotebookCount } from '@/composables/useOrderSummary'
import type { CartItem } from '@/types/cart'
import type { PaperStock } from '@/types/panel'

export function describeStock(quantity: number): string {
  if (quantity < 0) return `${quantity === -1 ? 'Falta' : 'Faltam'} ${describeNotebookCount(Math.abs(quantity))}`
  return quantity === 0 ? 'Sem estoque' : describeNotebookCount(quantity)
}

function countPaper(items: CartItem[], paper: string): number {
  return items.filter((item) => item.paper === paper).reduce((total, item) => total + item.quantity, 0)
}

export function describeStockShortages(items: CartItem[], deductedItems: CartItem[], paperStocks: PaperStock[]): string[] {
  return paperStocks.flatMap(({ paper, quantity }) => {
    const availableQuantity = Math.max(0, quantity + countPaper(deductedItems, paper))
    const remainingQuantity = availableQuantity - countPaper(items, paper)
    return remainingQuantity < 0 ? [`${describeStock(remainingQuantity)} de miolo ${paper.toLowerCase()} para este pedido.`] : []
  })
}
