import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { PostgrestError } from '@supabase/supabase-js'
import { useSupabase } from '@/composables/useSupabase'
import { resolvePaidOn } from '@/composables/useDispatchDeadline'
import { areAllItemsFinished } from '@/composables/useOrderSummary'
import type { Payment } from '@/types/cart'
import type { Database } from '@/types/database'
import type { Discount, OrderStatus, PanelOrder, PanelOrderDraft } from '@/types/panel'

type OrderTable = Database['public']['Tables']['orders']

const orderColumns = 'id, code, customer_id, status, items, delivery_method, shipping_fee, discount_type, discount_value, payment_method, installment_count, tracking_url, notes, paid_on, pickup_on, finished_item_ids, is_stock_tracked, used_products, created_at'
const uniqueViolationCode = '23505'
const noMatchingRowCode = 'PGRST116'

function toPayment(row: OrderTable['Row']): Payment | null {
  if (row.payment_method === 'card' && row.installment_count) return { method: 'card', installmentCount: row.installment_count }
  if (row.payment_method === 'pix' || row.payment_method === 'pix_without_discount') return { method: row.payment_method }
  return null
}

function toDiscount(row: OrderTable['Row']): Discount | null {
  return row.discount_type && row.discount_value ? { type: row.discount_type, value: row.discount_value } : null
}

function toPanelOrder(row: OrderTable['Row']): PanelOrder {
  return {
    id: row.id,
    code: row.code,
    customerId: row.customer_id,
    status: row.status,
    items: row.items,
    deliveryMethod: row.delivery_method,
    shippingFee: row.shipping_fee,
    discount: toDiscount(row),
    payment: toPayment(row),
    trackingUrl: row.tracking_url,
    notes: row.notes,
    paidOn: row.paid_on,
    pickupOn: row.pickup_on,
    finishedItemIds: row.finished_item_ids,
    isStockTracked: row.is_stock_tracked,
    usedProducts: row.used_products,
    createdAt: row.created_at,
  }
}

function toOrderInsert(draft: PanelOrderDraft): OrderTable['Insert'] {
  return {
    code: draft.code,
    customer_id: draft.customerId,
    status: draft.status,
    items: draft.items,
    delivery_method: draft.deliveryMethod,
    shipping_fee: draft.shippingFee,
    discount_type: draft.discount?.type ?? null,
    discount_value: draft.discount?.value ?? null,
    payment_method: draft.payment?.method ?? null,
    installment_count: draft.payment?.method === 'card' ? draft.payment.installmentCount : null,
    tracking_url: draft.trackingUrl,
    notes: draft.notes,
    paid_on: draft.paidOn,
    pickup_on: draft.pickupOn,
    finished_item_ids: draft.finishedItemIds,
    used_products: draft.usedProducts,
  }
}

function toSaveError(error: PostgrestError): Error {
  return new Error(
    error.code === uniqueViolationCode ? 'Já existe um pedido com esse número.' : 'Não foi possível salvar o pedido. Tente de novo.',
  )
}

export const usePanelOrdersStore = defineStore('panelOrders', () => {
  const orders = ref<PanelOrder[]>([])

  function replaceOrder(updatedOrder: PanelOrder): void {
    orders.value = orders.value.map((order) => (order.id === updatedOrder.id ? updatedOrder : order))
  }

  async function load(): Promise<void> {
    const { data, error } = await useSupabase().from('orders').select(orderColumns).order('created_at', { ascending: false })
    if (error) throw new Error('Não foi possível carregar os pedidos.')
    orders.value = data.map(toPanelOrder)
  }

  async function createOrder(draft: PanelOrderDraft): Promise<void> {
    const { data, error } = await useSupabase().from('orders').insert(toOrderInsert(draft)).select(orderColumns).single()
    if (error) throw toSaveError(error)
    orders.value = [toPanelOrder(data), ...orders.value]
  }

  async function updateOrder(id: string, draft: PanelOrderDraft): Promise<void> {
    const { data, error } = await useSupabase().from('orders').update(toOrderInsert(draft)).eq('id', id).select(orderColumns).single()
    if (error) throw toSaveError(error)
    replaceOrder(toPanelOrder(data))
  }

  async function updateStatus(id: string, status: OrderStatus): Promise<void> {
    const currentPaidOn = orders.value.find((order) => order.id === id)?.paidOn ?? null
    const paidOn = resolvePaidOn(status, currentPaidOn, new Date())
    const { data, error } = await useSupabase().from('orders').update({ status, paid_on: paidOn }).eq('id', id).select(orderColumns).single()
    if (error) throw new Error('Não foi possível mudar o status. Tente de novo.')
    replaceOrder(toPanelOrder(data))
  }

  async function updateFinishedItems(id: string, finishedItemIds: string[]): Promise<void> {
    const order = orders.value.find((currentOrder) => currentOrder.id === id)
    if (order?.status !== 'in_production') return

    const status: OrderStatus = areAllItemsFinished(order.items, finishedItemIds) ? 'ready_to_ship' : 'in_production'
    const { data, error } = await useSupabase()
      .from('orders')
      .update({ finished_item_ids: finishedItemIds, status })
      .eq('id', id)
      .eq('status', order.status)
      .contains('finished_item_ids', order.finishedItemIds)
      .containedBy('finished_item_ids', order.finishedItemIds)
      .select(orderColumns)
      .single()
    if (error) {
      throw new Error(
        error.code === noMatchingRowCode ? 'Esse pedido mudou em outro lugar. Recarregue a página.' : 'Não foi possível marcar o item. Tente de novo.',
      )
    }
    replaceOrder(toPanelOrder(data))
  }

  async function deleteOrder(id: string): Promise<void> {
    const { error } = await useSupabase().from('orders').delete().eq('id', id)
    if (error) throw new Error('Não foi possível excluir o pedido. Tente de novo.')
    orders.value = orders.value.filter((order) => order.id !== id)
  }

  function findOrderByCode(code: string): PanelOrder | undefined {
    const normalizedCode = code.trim().toUpperCase()
    return orders.value.find((order) => order.code === normalizedCode)
  }

  return { orders, load, createOrder, updateOrder, updateStatus, updateFinishedItems, deleteOrder, findOrderByCode }
})
