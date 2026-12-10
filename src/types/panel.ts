import type { CartItem, Payment, ShippingAddress } from '@/types/cart'

export type OrderStatus = 'awaiting_payment' | 'in_production' | 'ready_to_ship' | 'shipped' | 'delivered' | 'canceled'

export type DeliveryMethod = 'shipping' | 'pickup'

export interface OrderStatusOption {
  value: OrderStatus
  label: string
  dotClass: string
}

export interface Customer {
  id: string
  name: string
  whatsapp: string
  cpf: string
  address: ShippingAddress | null
  notes: string
  createdAt: string
}

export type CustomerDraft = Omit<Customer, 'id' | 'createdAt'>

export interface PanelOrder {
  id: string
  code: string
  customerId: string
  status: OrderStatus
  items: CartItem[]
  deliveryMethod: DeliveryMethod
  shippingFee: number
  payment: Payment | null
  trackingUrl: string
  notes: string
  createdAt: string
}

export type PanelOrderDraft = Omit<PanelOrder, 'id' | 'createdAt'>

export interface ArtRequest {
  id: string
  customerId: string
  message: string
  createdAt: string
}

export type ArtRequestDraft = Omit<ArtRequest, 'id' | 'createdAt'>
