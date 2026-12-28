import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { DeleteQuestion } from '@/types/panel'

export const useDeleteConfirmationStore = defineStore('deleteConfirmation', () => {
  const question = ref<DeleteQuestion | null>(null)
  let resolveAnswer: ((isConfirmed: boolean) => void) | null = null

  function answer(isConfirmed: boolean): void {
    resolveAnswer?.(isConfirmed)
    resolveAnswer = null
    question.value = null
  }

  function ask(title: string, description = 'Essa ação não pode ser desfeita.'): Promise<boolean> {
    answer(false)
    question.value = { title, description }
    return new Promise((resolve) => {
      resolveAnswer = resolve
    })
  }

  return { question, ask, answer }
})
