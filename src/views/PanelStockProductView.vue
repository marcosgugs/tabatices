<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStockStore } from '@/stores/stock'
import { useDeleteConfirmationStore } from '@/stores/deleteConfirmation'
import { findStockKind, stockKinds } from '@/data/stockKinds'
import type { StockKind } from '@/types/panel'

const minimumNameLength = 2
const kindOptions = stockKinds.filter((option) => option.value !== 'notebook')

const route = useRoute()
const router = useRouter()
const stockStore = useStockStore()
const deleteConfirmationStore = useDeleteConfirmationStore()

const isEditing = route.name === 'panel-stock-product'
const productId = isEditing ? String(route.params.id) : ''

const isReady = ref(false)
const loadErrorMessage = ref('')
const isSaving = ref(false)
const productErrorMessage = ref('')
const hasMovements = ref(false)

const name = ref('')
const kind = ref<StockKind>('box')
const minimumQuantity = ref<number | ''>(0)

const product = computed(() => stockStore.findProduct(productId))
const isProductMissing = computed(() => isEditing && !product.value)
const isNotebook = computed(() => product.value?.kind === 'notebook')
const selectedKind = computed(() => findStockKind(kind.value))

const productRequirement = computed(() => {
  if (name.value.trim().length < minimumNameLength) return 'Preencha o nome do produto.'
  if (!Number.isInteger(minimumQuantity.value) || Number(minimumQuantity.value) < 0) return 'Confira o estoque mínimo.'
  return ''
})

const isProductSaveDisabled = computed(() => Boolean(productRequirement.value) || isSaving.value)
const canRemove = computed(() => isEditing && !isNotebook.value)
const archiveLabel = computed(() => (product.value?.isArchived ? 'Reativar produto' : 'Arquivar produto'))
const isDeleteDisabled = computed(() => isSaving.value || hasMovements.value)

async function load(): Promise<void> {
  loadErrorMessage.value = ''

  try {
    await stockStore.load()
    if (product.value) {
      name.value = product.value.name
      kind.value = product.value.kind
      minimumQuantity.value = product.value.minimumQuantity
      hasMovements.value = (await stockStore.loadMovements(productId)).length > 0
    }
    isReady.value = true
  } catch (error) {
    loadErrorMessage.value = (error as Error).message
  }
}

async function saveProduct(): Promise<void> {
  if (isProductSaveDisabled.value) return

  isSaving.value = true
  productErrorMessage.value = ''
  const productDraft = { name: name.value.trim(), kind: kind.value, minimumQuantity: Number(minimumQuantity.value) }

  try {
    if (isEditing) {
      await stockStore.updateProduct(productId, productDraft)
      router.push({ name: 'panel-stock' })
      return
    }

    const createdProduct = await stockStore.createProduct(productDraft)
    router.replace({ name: 'panel-stock-movements', params: { id: createdProduct.id } })
  } catch (error) {
    productErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}

async function toggleArchived(): Promise<void> {
  if (!product.value || isSaving.value) return

  isSaving.value = true
  productErrorMessage.value = ''

  try {
    await stockStore.setArchived(productId, !product.value.isArchived)
    router.push({ name: 'panel-stock' })
  } catch (error) {
    productErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}

async function deleteProduct(): Promise<void> {
  if (!product.value || isDeleteDisabled.value) return
  if (!(await deleteConfirmationStore.ask(`Excluir ${product.value.name}?`))) return

  isSaving.value = true
  productErrorMessage.value = ''

  try {
    await stockStore.deleteProduct(productId)
    router.push({ name: 'panel-stock' })
  } catch (error) {
    productErrorMessage.value = (error as Error).message
  } finally {
    isSaving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-if="loadErrorMessage" class="flex flex-col items-center rounded-3xl bg-surface px-6 py-16 text-center shadow-card" role="alert">
    <p class="text-lg font-bold tracking-tight">{{ loadErrorMessage }}</p>
    <button type="button" class="panel-button-quiet mt-6" @click="load">Tentar de novo</button>
  </div>

  <p v-else-if="!isReady" class="text-subtle" role="status">Carregando estoque…</p>

  <div v-else-if="isProductMissing" class="flex flex-col items-center rounded-3xl bg-surface px-6 py-16 text-center shadow-card">
    <p class="text-xl font-semibold tracking-tight text-heading">Produto não encontrado.</p>
    <RouterLink :to="{ name: 'panel-stock' }" class="panel-button mt-8">Voltar para o estoque</RouterLink>
  </div>

  <div v-else>
    <RouterLink :to="{ name: 'panel-stock' }" class="panel-link text-sm">← Estoque</RouterLink>
    <h1 class="mt-3 text-[30px] leading-tight font-extrabold tracking-tight sm:text-[34px]">{{ product ? product.name : 'Novo produto' }}</h1>

    <form class="mt-10 max-w-xl" novalidate @submit.prevent="saveProduct">
      <div class="space-y-6 rounded-3xl bg-surface p-6 shadow-card sm:p-8">
        <div>
          <label for="stock-name" class="panel-label">Nome</label>
          <input id="stock-name" v-model="name" type="text" autocomplete="off" maxlength="80" placeholder="Caixa pequena" class="panel-field mt-2" />
        </div>
        <div v-if="isNotebook">
          <p class="panel-label">Tipo</p>
          <p class="mt-2 text-[15px] text-heading">{{ selectedKind.label }}</p>
          <p class="mt-1 text-sm text-subtle">Fixo, porque a baixa automática do pedido usa o miolo deste caderno.</p>
        </div>
        <div v-else>
          <label for="stock-kind" class="panel-label">Tipo</label>
          <select id="stock-kind" v-model="kind" class="panel-field mt-2">
            <option v-for="option in kindOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
          <p class="mt-2 text-sm text-subtle">{{ selectedKind.hint }}</p>
        </div>
        <div>
          <label for="stock-minimum" class="panel-label">Estoque mínimo</label>
          <input id="stock-minimum" v-model.number="minimumQuantity" type="number" min="0" step="1" inputmode="numeric" class="panel-field mt-2" />
          <p class="mt-2 text-sm text-subtle">Ao chegar nesse número, o painel avisa para repor. Zero desliga o aviso.</p>
        </div>

        <button type="submit" class="panel-button w-full" :disabled="isProductSaveDisabled">{{ isEditing ? 'Salvar produto' : 'Cadastrar e dar entrada' }}</button>
        <p v-if="productErrorMessage" class="text-sm text-negative" role="alert">{{ productErrorMessage }}</p>
        <p v-else-if="productRequirement" class="text-sm text-subtle">{{ productRequirement }}</p>
      </div>

      <template v-if="canRemove">
        <div class="mt-5 flex justify-center gap-6">
          <button type="button" class="panel-link text-sm disabled:opacity-40" :disabled="isSaving" @click="toggleArchived">{{ archiveLabel }}</button>
          <button
            type="button"
            class="text-sm text-subtle transition-colors hover:text-negative disabled:opacity-40 disabled:hover:text-subtle"
            :disabled="isDeleteDisabled"
            @click="deleteProduct"
          >
            Excluir produto
          </button>
        </div>
        <p v-if="hasMovements" class="mt-2 text-center text-sm text-subtle">Com histórico, o produto não pode ser excluído. Arquive para tirar da lista.</p>
      </template>
    </form>
  </div>
</template>
