<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useCustomersStore } from '@/stores/customers'
import { useArtRequestsStore } from '@/stores/artRequests'
import { buildPhoneWhatsappUrl } from '@/composables/usePhone'
import { artRequestMessageOptions, buildArtRequestMessage, type ArtRequestMessageKind } from '@/composables/useCustomerMessages'
import IconWhatsapp from '@/components/IconWhatsapp.vue'
import type { ArtRequestDraft } from '@/types/panel'

const route = useRoute()
const router = useRouter()
const customersStore = useCustomersStore()
const { customers } = storeToRefs(customersStore)
const artRequestsStore = useArtRequestsStore()

const isEditing = route.name === 'panel-art-request'
const editedArtRequest = isEditing ? artRequestsStore.findArtRequest(String(route.params.id)) : undefined
const isArtRequestMissing = isEditing && !editedArtRequest
const preselectedCustomerId = typeof route.query.cliente === 'string' && customersStore.findCustomer(route.query.cliente) ? route.query.cliente : ''

const draft = reactive<ArtRequestDraft>({
  customerId: editedArtRequest?.customerId ?? preselectedCustomerId,
  message: editedArtRequest?.message ?? '',
})

const selectedMessageKind = ref<ArtRequestMessageKind>('without_reference')
const isSaving = ref(false)
const saveErrorMessage = ref('')

const selectedCustomer = computed(() => customersStore.findCustomer(draft.customerId))
const customerWhatsapp = computed(() => selectedCustomer.value?.whatsapp ?? '')
const customerMessage = computed(() => buildArtRequestMessage(selectedMessageKind.value, selectedCustomer.value?.name ?? ''))
const customerMessageUrl = computed(() => buildPhoneWhatsappUrl(customerWhatsapp.value, customerMessage.value))

const pageTitle = computed(() => {
  if (!editedArtRequest) return 'Nova arte'
  const customerName = customersStore.findCustomer(editedArtRequest.customerId)?.name
  return customerName ? `Arte de ${customerName}` : 'Arte'
})

const pendingRequirement = computed(() => {
  if (!draft.customerId) return 'Escolha o cliente.'
  if (!draft.message.trim()) return 'Cole a mensagem que o cliente enviou.'
  return ''
})

const isSaveDisabled = computed(() => Boolean(pendingRequirement.value) || isSaving.value)

async function save(): Promise<void> {
  if (pendingRequirement.value || isSaving.value) return

  isSaving.value = true
  saveErrorMessage.value = ''

  const artRequestDraft: ArtRequestDraft = {
    customerId: draft.customerId,
    message: draft.message.trim(),
  }

  try {
    if (editedArtRequest) await artRequestsStore.updateArtRequest(editedArtRequest.id, artRequestDraft)
    else await artRequestsStore.createArtRequest(artRequestDraft)
    router.push({ name: 'panel-art-requests' })
  } catch (error) {
    saveErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}

async function deleteArtRequest(): Promise<void> {
  if (!editedArtRequest || isSaving.value) return
  if (!window.confirm('Excluir esta arte? Essa ação não pode ser desfeita.')) return

  isSaving.value = true
  saveErrorMessage.value = ''

  try {
    await artRequestsStore.deleteArtRequest(editedArtRequest.id)
    router.push({ name: 'panel-art-requests' })
  } catch (error) {
    saveErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div v-if="isArtRequestMissing" class="flex flex-col items-center rounded-[32px] bg-white/60 px-6 py-16 text-center">
    <p class="text-xl font-semibold tracking-tight text-ink">Arte não encontrada.</p>
    <RouterLink :to="{ name: 'panel-art-requests' }" class="button-primary mt-8">Voltar para artes</RouterLink>
  </div>

  <div v-else>
    <RouterLink :to="{ name: 'panel-art-requests' }" class="link-accent text-sm">← Artes</RouterLink>
    <h1 class="mt-3 text-4xl font-semibold tracking-[-0.025em] text-forest">{{ pageTitle }}</h1>

    <div class="mt-10 grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-14">
      <form class="min-w-0 space-y-8" novalidate @submit.prevent="save">
        <div>
          <div class="flex items-baseline justify-between gap-3">
            <label for="art-request-customer" class="text-[15px] font-semibold text-ink">Cliente</label>
            <RouterLink v-if="!editedArtRequest" :to="{ name: 'panel-customer-new', query: { arte: 'nova' } }" class="link-accent text-sm">
              Cadastrar cliente
            </RouterLink>
          </div>
          <select id="art-request-customer" v-model="draft.customerId" class="field mt-3">
            <option value="" disabled>Escolha o cliente</option>
            <option v-for="customer in customers" :key="customer.id" :value="customer.id">{{ customer.name }}</option>
          </select>
        </div>

        <div>
          <label for="art-request-message" class="text-[15px] font-semibold text-ink">Mensagem do WhatsApp</label>
          <p class="mt-1 text-sm text-ink-muted">Cole o que a pessoa mandou: a ideia, os links e os detalhes da capa.</p>
          <textarea
            id="art-request-message"
            v-model="draft.message"
            rows="10"
            maxlength="5000"
            placeholder="Olá! Gostaria de um caderno com uma capa personalizada. A minha ideia é…"
            class="field mt-3 resize-y"
          ></textarea>
        </div>

        <div>
          <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
            <button type="submit" class="button-primary h-13 w-full text-base sm:w-auto sm:px-10" :disabled="isSaveDisabled">
              {{ isSaving ? 'Salvando…' : 'Salvar arte' }}
            </button>
            <button
              v-if="editedArtRequest"
              type="button"
              class="text-sm text-ink-muted transition-colors hover:text-terracotta disabled:opacity-40"
              :disabled="isSaving"
              @click="deleteArtRequest"
            >
              Excluir arte
            </button>
          </div>
          <p v-if="saveErrorMessage" class="mt-3 text-sm text-terracotta" role="alert">{{ saveErrorMessage }}</p>
          <p v-else-if="pendingRequirement" class="mt-3 text-sm text-ink-muted">{{ pendingRequirement }}</p>
        </div>
      </form>

      <aside class="min-w-0 lg:sticky lg:top-8 lg:self-start">
        <div class="rounded-[32px] bg-white/70 p-6 sm:p-8">
          <h2 id="art-request-reply-label" class="text-xl font-semibold tracking-tight text-forest">Mensagem para o cliente</h2>
          <div role="radiogroup" aria-labelledby="art-request-reply-label" class="mt-4 flex flex-wrap gap-2">
            <button
              v-for="messageOption in artRequestMessageOptions"
              :key="messageOption.kind"
              type="button"
              role="radio"
              :aria-checked="selectedMessageKind === messageOption.kind"
              class="rounded-full border px-4 py-2 text-[14px] font-medium transition duration-300 ease-apple"
              :class="selectedMessageKind === messageOption.kind ? 'border-forest bg-forest/[0.04] text-ink' : 'border-line text-ink-muted hover:border-forest/30 hover:text-ink'"
              @click="selectedMessageKind = messageOption.kind"
            >
              {{ messageOption.label }}
            </button>
          </div>
          <p class="mt-4 rounded-[28px] border border-line bg-white/60 p-5 text-[15px] leading-relaxed whitespace-pre-line text-ink">{{ customerMessage }}</p>
          <a :href="customerMessageUrl" target="_blank" rel="noopener noreferrer" class="button-primary mt-5 w-full">
            <IconWhatsapp class="size-5" />
            Enviar no WhatsApp
          </a>
          <p v-if="!customerWhatsapp" class="mt-3 text-sm text-ink-muted">Cliente sem WhatsApp no cadastro: você escolhe o contato ao abrir.</p>
        </div>
      </aside>
    </div>
  </div>
</template>
