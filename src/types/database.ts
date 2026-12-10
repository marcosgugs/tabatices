import type { CartItem, PaymentMethod, ShippingAddress } from '@/types/cart'
import type { DeliveryMethod, OrderStatus } from '@/types/panel'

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
  payment_method: PaymentMethod | null
  installment_count: number | null
  tracking_url: string
  notes: string
  created_at: string
}

type ArtRequestRow = {
  id: string
  customer_id: string
  message: string
  created_at: string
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
        Insert: Omit<OrderRow, GeneratedColumns>
        Update: Partial<Omit<OrderRow, GeneratedColumns>>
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
      art_requests: {
        Row: ArtRequestRow
        Insert: Omit<ArtRequestRow, GeneratedColumns>
        Update: Partial<Omit<ArtRequestRow, GeneratedColumns>>
        Relationships: [
          {
            foreignKeyName: 'art_requests_customer_id_fkey'
            columns: ['customer_id']
            isOneToOne: false
            referencedRelation: 'customers'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: Record<never, never>
    Functions: Record<never, never>
  }
}
