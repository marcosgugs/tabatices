import { storeConfig } from '@/config/store'
import { formatCurrency } from '@/composables/useCurrency'
import type { StockKind, StockKindOption } from '@/types/panel'

const { notebook } = storeConfig.itemCostsByCategory
const { shippingLabel, tissuePaper, supplies } = storeConfig.orderCosts

function describeFixedCost(cost: number, unit: string): string {
  return `Sem lançar no pedido, o lucro desconta o valor fixo de ${formatCurrency(cost)} por ${unit}.`
}

export const stockKinds: StockKindOption[] = [
  { value: 'notebook', label: 'Caderno', icon: 'notebook', hint: 'Entra sozinho no pedido, pelo miolo de cada item.' },
  { value: 'bag', label: 'Saco plástico', icon: 'bag', hint: describeFixedCost(notebook.bag, 'caderno') },
  { value: 'box', label: 'Caixa', icon: 'box', hint: describeFixedCost(notebook.box, 'caderno') },
  { value: 'tissue_paper', label: 'Papel seda', icon: 'sheets', hint: describeFixedCost(tissuePaper, 'pedido') },
  { value: 'shipping_label', label: 'Etiqueta', icon: 'tag', hint: describeFixedCost(shippingLabel, 'pedido') },
  { value: 'supplies', label: 'Insumos', icon: 'brush', hint: describeFixedCost(supplies, 'pedido') },
  { value: 'other', label: 'Outro', icon: 'box', hint: 'Quando lançado no pedido, soma ao custo.' },
]

export function findStockKind(kind: StockKind): StockKindOption {
  return stockKinds.find((option) => option.value === kind) ?? stockKinds[stockKinds.length - 1]
}
