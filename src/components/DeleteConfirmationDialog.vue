<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useDeleteConfirmationStore } from '@/stores/deleteConfirmation'

const route = useRoute()
const deleteConfirmationStore = useDeleteConfirmationStore()
const { question } = storeToRefs(deleteConfirmationStore)

const dialog = ref<HTMLDialogElement | null>(null)

function cancel(): void {
  deleteConfirmationStore.answer(false)
}

watch(
  question,
  (currentQuestion) => {
    if (currentQuestion) dialog.value?.showModal()
    else dialog.value?.close()
  },
  { flush: 'post' },
)

watch(() => route.fullPath, cancel)

onBeforeUnmount(cancel)
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="delete-confirmation-title"
    aria-describedby="delete-confirmation-description"
    class="m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-3xl bg-surface text-heading shadow-card backdrop:bg-heading/40"
    @close="cancel"
    @click.self="cancel"
  >
    <div v-if="question" class="p-6 sm:p-7">
      <h2 id="delete-confirmation-title" class="text-xl font-bold tracking-tight break-words">{{ question.title }}</h2>
      <p id="delete-confirmation-description" class="mt-2 text-subtle">{{ question.description }}</p>
      <div class="mt-7 grid grid-cols-2 gap-3">
        <button type="button" class="panel-button-quiet" @click="cancel">Cancelar</button>
        <button type="button" class="panel-button bg-negative hover:bg-negative/90" @click="deleteConfirmationStore.answer(true)">Excluir</button>
      </div>
    </div>
  </dialog>
</template>
