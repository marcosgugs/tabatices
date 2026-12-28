import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { PostgrestError } from '@supabase/supabase-js'
import { useSupabase } from '@/composables/useSupabase'
import { stockKinds } from '@/data/stockKinds'
import type { Database } from '@/types/database'
import type { StockMovement, StockProduct, StockProductDraft, StockPurchaseDraft, StockWriteOffDraft } from '@/types/panel'

type StockProductRow = Database['public']['Tables']['stock_products']['Row']
type StockMovementTable = Database['public']['Tables']['stock_movements']

const productColumns = 'id, name, kind, paper, minimum_quantity, quantity, average_cost, is_archived, created_at'
const movementColumns = 'id, product_id, type, quantity, total_cost, order_id, notes, occurred_on, created_at'
const uniqueViolationCode = '23505'
const foreignKeyViolationCode = '23503'

function toStockProduct(row: StockProductRow): StockProduct {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    paper: row.paper,
    minimumQuantity: row.minimum_quantity,
    quantity: row.quantity,
    averageCost: row.average_cost,
    isArchived: row.is_archived,
  }
}

function toStockMovement(row: StockMovementTable['Row']): StockMovement {
  return {
    id: row.id,
    type: row.type,
    quantity: row.quantity,
    totalCost: row.total_cost,
    orderId: row.order_id,
    notes: row.notes,
    occurredOn: row.occurred_on,
  }
}

function findKindPosition(product: StockProduct): number {
  return stockKinds.findIndex((option) => option.value === product.kind)
}

function sortProducts(products: StockProduct[]): StockProduct[] {
  return [...products].sort(
    (first, second) => findKindPosition(first) - findKindPosition(second) || first.name.localeCompare(second.name, 'pt-BR'),
  )
}

function toSaveError(error: PostgrestError): Error {
  return new Error(
    error.code === uniqueViolationCode ? 'Já existe um produto com esse nome.' : 'Não foi possível salvar o produto. Tente de novo.',
  )
}

export const useStockStore = defineStore('stock', () => {
  const products = ref<StockProduct[]>([])
  const isLoaded = ref(false)

  function replaceProduct(updatedProduct: StockProduct): void {
    products.value = sortProducts(products.value.map((product) => (product.id === updatedProduct.id ? updatedProduct : product)))
  }

  async function load(): Promise<void> {
    const { data, error } = await useSupabase().from('stock_products').select(productColumns)
    if (error) throw new Error('Não foi possível carregar o estoque.')
    products.value = sortProducts(data.map(toStockProduct))
    isLoaded.value = true
  }

  async function refreshProduct(id: string): Promise<void> {
    const { data, error } = await useSupabase().from('stock_products').select(productColumns).eq('id', id).single()
    if (error) throw new Error('A alteração foi salva, mas o saldo não atualizou. Recarregue a página.')
    replaceProduct(toStockProduct(data))
  }

  async function createProduct(draft: StockProductDraft): Promise<StockProduct> {
    const { data, error } = await useSupabase()
      .from('stock_products')
      .insert({ name: draft.name, kind: draft.kind, minimum_quantity: draft.minimumQuantity })
      .select(productColumns)
      .single()
    if (error) throw toSaveError(error)

    const product = toStockProduct(data)
    products.value = sortProducts([...products.value, product])
    return product
  }

  async function updateProduct(id: string, draft: StockProductDraft): Promise<void> {
    const { data, error } = await useSupabase()
      .from('stock_products')
      .update({ name: draft.name, kind: draft.kind, minimum_quantity: draft.minimumQuantity })
      .eq('id', id)
      .select(productColumns)
      .single()
    if (error) throw toSaveError(error)
    replaceProduct(toStockProduct(data))
  }

  async function setArchived(id: string, isArchived: boolean): Promise<void> {
    const { data, error } = await useSupabase()
      .from('stock_products')
      .update({ is_archived: isArchived })
      .eq('id', id)
      .select(productColumns)
      .single()
    if (error) throw toSaveError(error)
    replaceProduct(toStockProduct(data))
  }

  async function deleteProduct(id: string): Promise<void> {
    const { error } = await useSupabase().from('stock_products').delete().eq('id', id)
    if (error) {
      throw new Error(
        error.code === foreignKeyViolationCode
          ? 'Esse produto tem movimentações no histórico e não pode ser excluído.'
          : 'Não foi possível excluir o produto. Tente de novo.',
      )
    }
    products.value = products.value.filter((product) => product.id !== id)
  }

  async function loadMovements(productId: string): Promise<StockMovement[]> {
    const { data, error } = await useSupabase()
      .from('stock_movements')
      .select(movementColumns)
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
    if (error) throw new Error('Não foi possível carregar o histórico.')
    return data.map(toStockMovement)
  }

  async function addPurchase(productId: string, draft: StockPurchaseDraft): Promise<void> {
    const { error } = await useSupabase().from('stock_movements').insert({
      product_id: productId,
      type: 'purchase',
      quantity: draft.quantity,
      total_cost: draft.totalCost,
      occurred_on: draft.purchasedOn,
      notes: draft.notes,
    })
    if (error) throw new Error('Não foi possível salvar a entrada. Tente de novo.')
    await refreshProduct(productId)
  }

  async function addWriteOff(productId: string, draft: StockWriteOffDraft): Promise<void> {
    const { error } = await useSupabase().from('stock_movements').insert({
      product_id: productId,
      type: 'adjustment',
      quantity: -draft.quantity,
      total_cost: null,
      occurred_on: draft.writtenOffOn,
      notes: draft.reason,
    })
    if (error) throw new Error('Não foi possível salvar a baixa. Tente de novo.')
    await refreshProduct(productId)
  }

  async function deleteMovement(productId: string, movementId: string): Promise<void> {
    const { error } = await useSupabase().from('stock_movements').delete().eq('id', movementId)
    if (error) throw new Error('Não foi possível excluir a movimentação. Tente de novo.')
    await refreshProduct(productId)
  }

  function findProduct(id: string): StockProduct | undefined {
    return products.value.find((product) => product.id === id)
  }

  return {
    products,
    isLoaded,
    load,
    createProduct,
    updateProduct,
    setArchived,
    deleteProduct,
    loadMovements,
    addPurchase,
    addWriteOff,
    deleteMovement,
    findProduct,
  }
})
