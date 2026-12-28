import type { CartItem, PaymentMethod, ShippingAddress } from '@/types/cart'
import type { ArtStatus, DeliveryMethod, DiscountType, OrderStatus, StockKind, StockMovementType, UsedProduct } from '@/types/panel'

type CustomerRow = {
  id: string
  name: string
  whatsapp: string
  cpf: string
  address: ShippingAddress | null
  notes: string
  created_at: string
}

export type DiscountColumns = {
  discount_type: DiscountType | null
  discount_value: number | null
}

export type PaymentColumns = {
  payment_method: PaymentMethod | null
  installment_count: number | null
}

type OrderRow = DiscountColumns & PaymentColumns & {
  id: string
  code: string
  customer_id: string
  status: OrderStatus
  items: CartItem[]
  delivery_method: DeliveryMethod
  shipping_fee: number
  tracking_url: string
  notes: string
  paid_on: string | null
  pickup_on: string | null
  finished_item_ids: string[]
  is_stock_tracked: boolean
  used_products: UsedProduct[]
  created_at: string
}

type ArtCreationRow = DiscountColumns & PaymentColumns & {
  id: string
  code: string
  customer_id: string
  status: ArtStatus
  description: string
  price: number
  paid_on: string | null
  created_at: string
}

type StockProductRow = {
  id: string
  name: string
  kind: StockKind
  paper: string | null
  minimum_quantity: number
  quantity: number
  average_cost: number | null
  is_archived: boolean
  created_at: string
}

type StockMovementRow = {
  id: string
  product_id: string
  type: StockMovementType
  quantity: number
  total_cost: number | null
  order_id: string | null
  notes: string
  occurred_on: string
  created_at: string
}

type StockProductInsert = Pick<StockProductRow, 'name' | 'kind' | 'minimum_quantity'>

type StockMovementInsert = Pick<StockMovementRow, 'product_id' | 'type' | 'quantity' | 'total_cost' | 'notes' | 'occurred_on'>

type GeneratedColumns = 'id' | 'created_at'

export type Database = {
  public: {
    Tables: {
      customers: {
        Row: CustomerRow
        Insert: Omit<CustomerRow, GeneratedColumns>
        Update: Partial<Omit<CustomerRow, GeneratedColumns>>
        Relationships: []
      }
      orders: {
        Row: OrderRow
        Insert: Omit<OrderRow, GeneratedColumns | 'is_stock_tracked'>
        Update: Partial<Omit<OrderRow, GeneratedColumns | 'is_stock_tracked'>>
        Relationships: [
          {
            foreignKeyName: 'orders_customer_id_fkey'
            columns: ['customer_id']
            isOneToOne: false
            referencedRelation: 'customers'
            referencedColumns: ['id']
          },
        ]
      }
      art_creations: {
        Row: ArtCreationRow
        Insert: Omit<ArtCreationRow, GeneratedColumns>
        Update: Partial<Omit<ArtCreationRow, GeneratedColumns>>
        Relationships: [
          {
            foreignKeyName: 'art_creations_customer_id_fkey'
            columns: ['customer_id']
            isOneToOne: false
            referencedRelation: 'customers'
            referencedColumns: ['id']
          },
        ]
      }
      stock_products: {
        Row: StockProductRow
        Insert: StockProductInsert
        Update: Partial<StockProductInsert & Pick<StockProductRow, 'is_archived'>>
        Relationships: []
      }
      stock_movements: {
        Row: StockMovementRow
        Insert: StockMovementInsert
        Update: Partial<StockMovementInsert>
        Relationships: [
          {
            foreignKeyName: 'stock_movements_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'stock_products'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'stock_movements_order_id_fkey'
            columns: ['order_id']
            isOneToOne: false
            referencedRelation: 'orders'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: Record<never, never>
    Functions: Record<never, never>
  }
}
