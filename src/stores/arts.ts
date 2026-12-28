import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { PostgrestError } from '@supabase/supabase-js'
import { useSupabase } from '@/composables/useSupabase'
import { resolveArtPaidOn } from '@/composables/useArtSummary'
import { toDiscount, toDiscountColumns, toPayment, toPaymentColumns } from '@/composables/useOrderColumns'
import type { Database } from '@/types/database'
import type { ArtCreation, ArtCreationDraft, ArtStatus } from '@/types/panel'

type ArtTable = Database['public']['Tables']['art_creations']

const artColumns = 'id, code, customer_id, status, description, price, discount_type, discount_value, payment_method, installment_count, paid_on, created_at'
const uniqueViolationCode = '23505'

function toArtCreation(row: ArtTable['Row']): ArtCreation {
  return {
    id: row.id,
    code: row.code,
    customerId: row.customer_id,
    status: row.status,
    description: row.description,
    price: row.price,
    discount: toDiscount(row),
    payment: toPayment(row),
    paidOn: row.paid_on,
    createdAt: row.created_at,
  }
}

function toArtInsert(draft: ArtCreationDraft): ArtTable['Insert'] {
  return {
    code: draft.code,
    customer_id: draft.customerId,
    status: draft.status,
    description: draft.description,
    price: draft.price,
    ...toDiscountColumns(draft.discount),
    ...toPaymentColumns(draft.payment),
    paid_on: draft.paidOn,
  }
}

function toSaveError(error: PostgrestError): Error {
  return new Error(error.code === uniqueViolationCode ? 'Já existe uma arte com esse número.' : 'Não foi possível salvar a arte. Tente de novo.')
}

export const useArtsStore = defineStore('arts', () => {
  const arts = ref<ArtCreation[]>([])

  function replaceArt(updatedArt: ArtCreation): void {
    arts.value = arts.value.map((art) => (art.id === updatedArt.id ? updatedArt : art))
  }

  async function load(): Promise<void> {
    const { data, error } = await useSupabase().from('art_creations').select(artColumns).order('created_at', { ascending: false })
    if (error) throw new Error('Não foi possível carregar as artes.')
    arts.value = data.map(toArtCreation)
  }

  async function createArt(draft: ArtCreationDraft): Promise<void> {
    const { data, error } = await useSupabase().from('art_creations').insert(toArtInsert(draft)).select(artColumns).single()
    if (error) throw toSaveError(error)
    arts.value = [toArtCreation(data), ...arts.value]
  }

  async function updateArt(id: string, draft: ArtCreationDraft): Promise<void> {
    const { data, error } = await useSupabase().from('art_creations').update(toArtInsert(draft)).eq('id', id).select(artColumns).single()
    if (error) throw toSaveError(error)
    replaceArt(toArtCreation(data))
  }

  async function updateStatus(id: string, status: ArtStatus): Promise<void> {
    const currentPaidOn = arts.value.find((art) => art.id === id)?.paidOn ?? null
    const paidOn = resolveArtPaidOn(status, currentPaidOn, new Date())
    const { data, error } = await useSupabase().from('art_creations').update({ status, paid_on: paidOn }).eq('id', id).select(artColumns).single()
    if (error) throw new Error('Não foi possível mudar o status. Tente de novo.')
    replaceArt(toArtCreation(data))
  }

  async function deleteArt(id: string): Promise<void> {
    const { error } = await useSupabase().from('art_creations').delete().eq('id', id)
    if (error) throw new Error('Não foi possível excluir a arte. Tente de novo.')
    arts.value = arts.value.filter((art) => art.id !== id)
  }

  function findArtByCode(code: string): ArtCreation | undefined {
    const normalizedCode = code.trim().toUpperCase()
    return arts.value.find((art) => art.code === normalizedCode)
  }

  return { arts, load, createArt, updateArt, updateStatus, deleteArt, findArtByCode }
})
