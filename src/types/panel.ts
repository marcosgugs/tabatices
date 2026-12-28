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
  usedProducts: UsedProduct[]
  createdAt: string
}

export type StockKind = 'notebook' | 'bag' | 'box' | 'tissue_paper' | 'shipping_label' | 'supplies' | 'other'

export type StockMovementType = 'purchase' | 'adjustment' | 'order'

export interface StockKindOption {
  value: StockKind
  label: string
  hint: string
  icon: PanelIconName
}

export interface StockProduct {
  id: string
  name: string
  kind: StockKind
  paper: string | null
  minimumQuantity: number
  quantity: number
  averageCost: number | null
  isArchived: boolean
}

export type StockProductDraft = Pick<StockProduct, 'name' | 'kind' | 'minimumQuantity'>

export interface StockMovement {
  id: string
  type: StockMovementType
  quantity: number
  totalCost: number | null
  orderId: string | null
  notes: string
  occurredOn: string
}

export interface StockPurchaseDraft {
  quantity: number
  totalCost: number
  purchasedOn: string
  notes: string
}

export interface StockWriteOffDraft {
  quantity: number
  writtenOffOn: string
  reason: string
}

export interface UsedProduct {
  productId: string
  name: string
  kind: StockKind
  quantity: number
  unitCost: number | null
}

export type ArtStatus = 'awaiting_payment' | 'in_production' | 'approved' | 'rejected'

export interface ArtStatusOption {
  value: ArtStatus
  label: string
  dotClass: string
}

export interface ArtCreation {
  id: string
  code: string
  customerId: string
  status: ArtStatus
  description: string
  price: number
  discount: Discount | null
  payment: Payment | null
  paidOn: string | null
  createdAt: string
}

export type ArtCreationDraft = Omit<ArtCreation, 'id' | 'createdAt'>

export type PanelOrderDraft = Omit<PanelOrder, 'id' | 'isStockTracked' | 'createdAt'>

export interface DeleteQuestion {
  title: string
  description: string
}
