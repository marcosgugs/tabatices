import type { CartItem, PaymentMethod, ShippingAddress } from '@/types/cart'
import type { DeliveryMethod, DiscountType, OrderStatus } from '@/types/panel'

type CustomerRow = {
  id: string
  name: string
  whatsapp: string
  cpf: string
  address: ShippingAddress | null
  notes: string
  created_at: string
}

type OrderRow = {
  id: string
  code: string
  customer_id: string
  status: OrderStatus
  items: CartItem[]
  delivery_method: DeliveryMethod
  shipping_fee: number
  discount_type: DiscountType | null
  discount_value: number | null
  payment_method: PaymentMethod | null
  installment_count: number | null
  tracking_url: string
  notes: string
  paid_on: string | null
  pickup_on: string | null
  finished_item_ids: string[]
  is_stock_tracked: boolean
  created_at: string
}

type PaperStockRow = {
  paper: string
  quantity: number
}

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
      paper_stock: {
        Row: PaperStockRow
        Insert: PaperStockRow
        Update: Partial<PaperStockRow>
        Relationships: []
      }
    }
    Views: Record<never, never>
    Functions: Record<never, never>
  }
}
