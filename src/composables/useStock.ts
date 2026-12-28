import type { CartItem } from '@/types/cart'
import type { StockProduct, UsedProduct } from '@/types/panel'

const nearMinimumFactor = 1.5
const unitFormatter = new Intl.NumberFormat('pt-BR')

export function describeUnits(quantity: number): string {
  return quantity === 1 ? '1 unidade' : `${unitFormatter.format(quantity)} unidades`
}

export function describeStock(quantity: number): string {
  if (quantity < 0) return `${quantity === -1 ? 'Falta' : 'Faltam'} ${describeUnits(Math.abs(quantity))}`
  return quantity === 0 ? 'Sem estoque' : describeUnits(quantity)
}

export function needsRestock(product: StockProduct): boolean {
  if (product.isArchived) return false
  return product.quantity < 0 || (product.minimumQuantity > 0 && product.quantity <= product.minimumQuantity)
}

function isNearMinimum(product: StockProduct): boolean {
  return !product.isArchived && product.minimumQuantity > 0 && product.quantity <= Math.ceil(product.minimumQuantity * nearMinimumFactor)
}

function calculateMinimumCoverage(product: StockProduct): number {
  return product.quantity / Math.max(1, product.minimumQuantity)
}

export function findLowStockProducts(products: StockProduct[]): StockProduct[] {
  return products
    .filter((product) => needsRestock(product) || isNearMinimum(product))
    .sort((first, second) => calculateMinimumCoverage(first) - calculateMinimumCoverage(second))
}

export const minimumMarkPercent = 100 / nearMinimumFactor

export function calculateStockLevelPercent(product: StockProduct): number {
  return Math.min(100, Math.max(0, calculateMinimumCoverage(product) * minimumMarkPercent))
}

export function describeMinimumStatus(product: StockProduct): string {
  if (product.quantity <= 0) return describeStock(product.quantity)
  if (product.quantity === product.minimumQuantity) return 'No mínimo'
  return product.quantity < product.minimumQuantity ? 'Abaixo do mínimo' : 'Perto do mínimo'
}

export function calculateStockValue(products: StockProduct[]): number {
  return products.reduce((total, product) => total + Math.max(0, product.quantity) * (product.averageCost ?? 0), 0)
}

function countPaper(items: CartItem[], paper: string | null): number {
  return items.filter((item) => item.paper === paper).reduce((total, item) => total + item.quantity, 0)
}

export function buildUsedProducts(
  items: CartItem[],
  extraQuantities: Record<string, number>,
  previousUsedProducts: UsedProduct[],
  products: StockProduct[],
): UsedProduct[] {
  return products
    .map((product) => ({
      productId: product.id,
      name: product.name,
      kind: product.kind,
      quantity: product.kind === 'notebook' ? countPaper(items, product.paper) : (extraQuantities[product.id] ?? 0),
      unitCost: previousUsedProducts.find((usedProduct) => usedProduct.productId === product.id)?.unitCost ?? product.averageCost,
    }))
    .filter((usedProduct) => usedProduct.quantity > 0)
}

export function describeStockShortages(usedProducts: UsedProduct[], deductedProducts: UsedProduct[], products: StockProduct[]): string[] {
  return usedProducts.flatMap(({ productId, name, quantity }) => {
    const stockQuantity = products.find((product) => product.id === productId)?.quantity ?? 0
    const deductedQuantity = deductedProducts.find((usedProduct) => usedProduct.productId === productId)?.quantity ?? 0
    const remainingQuantity = Math.max(0, stockQuantity + deductedQuantity) - quantity
    return remainingQuantity < 0 ? [`${name}: ${describeStock(remainingQuantity).toLowerCase()} para este pedido.`] : []
  })
}
