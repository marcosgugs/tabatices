import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useSupabase } from '@/composables/useSupabase'
import type { PaperStock } from '@/types/panel'

const paperStockColumns = 'paper, quantity'
const noMatchingRowCode = 'PGRST116'

export const usePaperStockStore = defineStore('paperStock', () => {
  const paperStocks = ref<PaperStock[]>([])

  const quantityByPaper = computed(() => new Map(paperStocks.value.map((paperStock) => [paperStock.paper, paperStock.quantity])))

  async function load(): Promise<void> {
    const { data, error } = await useSupabase().from('paper_stock').select(paperStockColumns)
    if (error) throw new Error('Não foi possível carregar o estoque.')
    paperStocks.value = data
  }

  async function updateQuantity(paper: string, quantity: number): Promise<void> {
    const currentQuantity = quantityByPaper.value.get(paper)
    if (currentQuantity === undefined) throw new Error('Esse miolo não está cadastrado no estoque.')

    const { data, error } = await useSupabase()
      .from('paper_stock')
      .update({ quantity })
      .eq('paper', paper)
      .eq('quantity', currentQuantity)
      .select(paperStockColumns)
      .single()
    if (error) {
      throw new Error(
        error.code === noMatchingRowCode ? 'O estoque mudou em outro lugar. Recarregue a página.' : 'Não foi possível salvar o estoque. Tente de novo.',
      )
    }
    paperStocks.value = paperStocks.value.map((paperStock) => (paperStock.paper === paper ? data : paperStock))
  }

  return { paperStocks, quantityByPaper, load, updateQuantity }
})
