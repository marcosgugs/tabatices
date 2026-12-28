<script setup lang="ts">
import '@fontsource-variable/plus-jakarta-sans'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useArtsStore } from '@/stores/arts'
import { useAuthStore } from '@/stores/auth'
import { useCustomersStore } from '@/stores/customers'
import { usePanelOrdersStore } from '@/stores/panelOrders'
import DeleteConfirmationDialog from '@/components/DeleteConfirmationDialog.vue'
import PanelIcon, { type PanelIconName } from '@/components/PanelIcon.vue'

interface PanelSection {
  id: 'dashboard' | 'orders' | 'arts' | 'stock' | 'customers'
  label: string
  routeName: string
  icon: PanelIconName
}

const sections: PanelSection[] = [
  { id: 'dashboard', label: 'Visão geral', routeName: 'panel-dashboard', icon: 'overview' },
  { id: 'orders', label: 'Pedidos', routeName: 'panel-orders', icon: 'orders' },
  { id: 'arts', label: 'Artes', routeName: 'panel-arts', icon: 'brush' },
  { id: 'stock', label: 'Estoque', routeName: 'panel-stock', icon: 'box' },
  { id: 'customers', label: 'Clientes', routeName: 'panel-customers', icon: 'customers' },
]

const route = useRoute()
const authStore = useAuthStore()
const { session, isReady, isPanelMember } = storeToRefs(authStore)
const artsStore = useArtsStore()
const customersStore = useCustomersStore()
const panelOrdersStore = usePanelOrdersStore()

const email = ref('')
const password = ref('')
const isSigningIn = ref(false)
const signInErrorMessage = ref('')
const connectionErrorMessage = ref('')
const isDataLoaded = ref(false)
const loadErrorMessage = ref('')
let storeThemeColor = ''

const activeSectionId = computed<PanelSection['id']>(() => {
  const routeName = String(route.name)
  if (routeName.startsWith('panel-customer')) return 'customers'
  if (routeName.startsWith('panel-order')) return 'orders'
  if (routeName.startsWith('panel-art')) return 'arts'
  if (routeName.startsWith('panel-stock')) return 'stock'
  return 'dashboard'
})

async function loadPanelData(): Promise<void> {
  isDataLoaded.value = false
  loadErrorMessage.value = ''

  try {
    await Promise.all([customersStore.load(), panelOrdersStore.load(), artsStore.load()])
    isDataLoaded.value = true
  } catch (error) {
    loadErrorMessage.value = (error as Error).message
  }
}

async function submitSignIn(): Promise<void> {
  signInErrorMessage.value = ''
  isSigningIn.value = true

  try {
    await authStore.signIn(email.value, password.value)
    password.value = ''
  } catch (error) {
    signInErrorMessage.value = (error as Error).message
  } finally {
    isSigningIn.value = false
  }
}

watch(
  isPanelMember,
  (isMember) => {
    if (isMember) loadPanelData()
  },
  { immediate: true },
)

function findThemeColorMeta(): HTMLMetaElement | null {
  return document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
}

onMounted(() => {
  const themeColorMeta = findThemeColorMeta()
  if (themeColorMeta) {
    storeThemeColor = themeColorMeta.content
    themeColorMeta.content = getComputedStyle(document.documentElement).getPropertyValue('--color-canvas').trim()
  }

  authStore.initialize().catch(() => {
    connectionErrorMessage.value = 'Não foi possível conectar ao painel. Confira a configuração do Supabase.'
  })
})

onBeforeUnmount(() => {
  const themeColorMeta = findThemeColorMeta()
  if (themeColorMeta && storeThemeColor) themeColorMeta.content = storeThemeColor
})
</script>

<template>
  <div class="panel-theme min-h-dvh bg-canvas font-studio text-heading antialiased">
    <div v-if="connectionErrorMessage" class="flex min-h-dvh items-center justify-center px-6">
      <p class="max-w-sm text-center text-negative" role="alert">{{ connectionErrorMessage }}</p>
    </div>

    <div v-else-if="!isReady" class="flex min-h-dvh items-center justify-center">
      <p class="text-subtle" role="status">Abrindo o painel…</p>
    </div>

    <div v-else-if="!session" class="flex min-h-dvh items-center justify-center px-5 py-12">
      <form class="w-full max-w-sm rounded-3xl bg-surface p-7 shadow-card sm:p-9" @submit.prevent="submitSignIn">
        <p class="text-2xl leading-none font-extrabold tracking-tight">tabatices<span class="text-primary">.</span></p>
        <h1 class="mt-8 text-[26px] leading-tight font-bold tracking-tight">Entrar no painel</h1>
        <p class="mt-1.5 text-subtle">Pedidos, clientes e vendas do ateliê.</p>

        <label for="panel-email" class="panel-label mt-7 block">E-mail</label>
        <input id="panel-email" v-model="email" type="email" autocomplete="email" required class="panel-field mt-2" />

        <label for="panel-password" class="panel-label mt-5 block">Senha</label>
        <input id="panel-password" v-model="password" type="password" autocomplete="current-password" required class="panel-field mt-2" />

        <p v-if="signInErrorMessage" class="mt-4 text-sm text-negative" role="alert">{{ signInErrorMessage }}</p>

        <button type="submit" class="panel-button mt-7 h-12 w-full" :disabled="isSigningIn">
          {{ isSigningIn ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>
    </div>

    <div v-else-if="!isPanelMember" class="flex min-h-dvh flex-col items-center justify-center px-6 text-center" role="alert">
      <p class="text-2xl font-bold tracking-tight">Esta conta não tem acesso ao painel.</p>
      <p class="mt-2 max-w-md text-subtle">Libere o acesso dela no Supabase e entre de novo.</p>
      <button type="button" class="panel-button-quiet mt-8" @click="authStore.signOut">Sair</button>
    </div>

    <div v-else class="lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside class="sticky top-0 hidden h-dvh flex-col border-r border-hairline bg-surface px-5 py-7 lg:flex">
        <RouterLink :to="{ name: 'panel-dashboard' }" class="px-3 text-2xl leading-none font-extrabold tracking-tight">
          tabatices<span class="text-primary">.</span>
        </RouterLink>

        <nav aria-label="Seções do painel" class="mt-10 space-y-1">
          <RouterLink
            v-for="section in sections"
            :key="section.id"
            :to="{ name: section.routeName }"
            :aria-current="activeSectionId === section.id ? 'page' : undefined"
            class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition-colors duration-200"
            :class="activeSectionId === section.id ? 'bg-primary-soft text-primary' : 'text-subtle hover:bg-canvas hover:text-heading'"
          >
            <PanelIcon :name="section.icon" class="size-5" />
            {{ section.label }}
          </RouterLink>
        </nav>

        <RouterLink :to="{ name: 'panel-order-new' }" class="panel-button mt-auto w-full">
          <PanelIcon name="plus" class="size-4" />
          Novo pedido
        </RouterLink>

        <button
          type="button"
          class="mt-3 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold text-subtle transition-colors hover:bg-canvas hover:text-heading"
          @click="authStore.signOut"
        >
          <PanelIcon name="logout" class="size-5" />
          Sair
        </button>
      </aside>

      <div class="min-w-0">
        <header class="flex items-center justify-between border-b border-hairline bg-surface px-5 py-3.5 sm:px-8 lg:hidden">
          <RouterLink :to="{ name: 'panel-dashboard' }" class="text-[22px] leading-none font-extrabold tracking-tight">
            tabatices<span class="text-primary">.</span>
          </RouterLink>
          <div class="flex items-center gap-2">
            <button type="button" class="flex size-10 items-center justify-center rounded-xl text-subtle" aria-label="Sair" @click="authStore.signOut">
              <PanelIcon name="logout" class="size-5" />
            </button>
            <RouterLink :to="{ name: 'panel-order-new' }" class="flex size-10 items-center justify-center rounded-xl bg-primary text-white" aria-label="Novo pedido">
              <PanelIcon name="plus" class="size-5" />
            </RouterLink>
          </div>
        </header>

        <main class="mx-auto max-w-[1240px] px-5 pt-7 pb-32 sm:px-8 lg:px-10 lg:pt-10 lg:pb-16">
          <div v-if="loadErrorMessage" class="flex flex-col items-center rounded-3xl bg-surface px-6 py-16 text-center shadow-card" role="alert">
            <p class="text-lg font-bold tracking-tight">{{ loadErrorMessage }}</p>
            <button type="button" class="panel-button-quiet mt-6" @click="loadPanelData">Tentar de novo</button>
          </div>

          <p v-else-if="!isDataLoaded" class="text-subtle" role="status">Carregando pedidos…</p>

          <RouterView v-else :key="route.fullPath" />
        </main>
      </div>

      <nav
        aria-label="Seções do painel"
        class="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-hairline bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
      >
        <RouterLink
          v-for="section in sections"
          :key="section.id"
          :to="{ name: section.routeName }"
          :aria-current="activeSectionId === section.id ? 'page' : undefined"
          class="flex flex-col items-center gap-1 pt-2.5 pb-2 text-xs font-semibold transition-colors"
          :class="activeSectionId === section.id ? 'text-primary' : 'text-subtle'"
        >
          <PanelIcon :name="section.icon" class="size-6" />
          {{ section.label }}
        </RouterLink>
      </nav>

      <DeleteConfirmationDialog />
    </div>
  </div>
</template>
