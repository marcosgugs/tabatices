import type { CartItem, Payment, ShippingAddress } from '@/types/cart'
import type { PanelIconName } from '@/components/PanelIcon.vue'

export type OrderStatus = 'awaiting_art' | 'awaiting_payment' | 'in_production' | 'ready_to_ship' | 'shipped' | 'delivered' | 'canceled'

export type DeliveryMethod = 'shipping' | 'pickup'

export type DiscountType = 'amount' | 'percent'

export interface Discount {
  type: DiscountType
  value: number
}

export interface OrderStatusOption {
  value: OrderStatus
  label: string
  dotClass: string
  tintClass: string
  icon: PanelIconName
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
  discount: Discount | null
  payment: Payment | null
  trackingUrl: string
  notes: string
  paidOn: string | null
  pickupOn: string | null
  finishedItemIds: string[]
  isStockTracked: boolean
  createdAt: string
}

export interface PaperStock {
  paper: string
  quantity: number
}

export type PanelOrderDraft = Omit<PanelOrder, 'id' | 'isStockTracked' | 'createdAt'>
