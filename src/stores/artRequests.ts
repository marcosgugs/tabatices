import { ref } from 'vue'
import { defineStore } from 'pinia'
import { useSupabase } from '@/composables/useSupabase'
import type { Database } from '@/types/database'
import type { ArtRequest, ArtRequestDraft } from '@/types/panel'

type ArtRequestTable = Database['public']['Tables']['art_requests']

const artRequestColumns = 'id, customer_id, message, created_at'
const saveErrorMessage = 'Não foi possível salvar a arte. Tente de novo.'

function toArtRequest(row: ArtRequestTable['Row']): ArtRequest {
  return {
    id: row.id,
    customerId: row.customer_id,
    message: row.message,
    createdAt: row.created_at,
  }
}

function toArtRequestInsert(draft: ArtRequestDraft): ArtRequestTable['Insert'] {
  return {
    customer_id: draft.customerId,
    message: draft.message,
  }
}

export const useArtRequestsStore = defineStore('artRequests', () => {
  const artRequests = ref<ArtRequest[]>([])

  async function load(): Promise<void> {
    const { data, error } = await useSupabase().from('art_requests').select(artRequestColumns).order('created_at', { ascending: false })
    if (error) throw new Error('Não foi possível carregar as artes.')
    artRequests.value = data.map(toArtRequest)
  }

  async function createArtRequest(draft: ArtRequestDraft): Promise<void> {
    const { data, error } = await useSupabase().from('art_requests').insert(toArtRequestInsert(draft)).select(artRequestColumns).single()
    if (error) throw new Error(saveErrorMessage)
    artRequests.value = [toArtRequest(data), ...artRequests.value]
  }

  async function updateArtRequest(id: string, draft: ArtRequestDraft): Promise<void> {
    const { data, error } = await useSupabase()
      .from('art_requests')
      .update(toArtRequestInsert(draft))
      .eq('id', id)
      .select(artRequestColumns)
      .single()
    if (error) throw new Error(saveErrorMessage)

    const updatedArtRequest = toArtRequest(data)
    artRequests.value = artRequests.value.map((artRequest) => (artRequest.id === id ? updatedArtRequest : artRequest))
  }

  async function deleteArtRequest(id: string): Promise<void> {
    const { error } = await useSupabase().from('art_requests').delete().eq('id', id)
    if (error) throw new Error('Não foi possível excluir a arte. Tente de novo.')
    artRequests.value = artRequests.value.filter((artRequest) => artRequest.id !== id)
  }

  function findArtRequest(id: string): ArtRequest | undefined {
    return artRequests.value.find((artRequest) => artRequest.id === id)
  }

  return { artRequests, load, createArtRequest, updateArtRequest, deleteArtRequest, findArtRequest }
})
