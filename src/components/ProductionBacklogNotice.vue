<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { storeConfig } from '@/config/store'
import { parseDateInputValue, toDateInputValue } from '@/composables/useDateInput'

const { bookedUntil, startsAfter } = storeConfig.productionBacklog
const dayMonthFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })

const isOpen = ref(false)
const confirmButton = ref<HTMLButtonElement | null>(null)

function formatDayMonth(value: string): string {
  const date = parseDateInputValue(value)
  return date ? dayMonthFormatter.format(date) : value
}

const bookedUntilLabel = formatDayMonth(bookedUntil)
const startsAfterLabel = formatDayMonth(startsAfter)

function lockPage(isLocked: boolean): void {
  document.documentElement.style.overflow = isLocked ? 'hidden' : ''
}

function close(): void {
  isOpen.value = false
  lockPage(false)
  window.removeEventListener('keydown', handleKeydown)
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') close()
}

onMounted(async () => {
  if (toDateInputValue(new Date()) > startsAfter) return

  isOpen.value = true
  lockPage(true)
  window.addEventListener('keydown', handleKeydown)
  await nextTick()
  confirmButton.value?.focus()
})

onBeforeUnmount(close)
</script>

<template>
  <Teleport to="#teleports">
    <Transition name="notice-backdrop">
      <div v-if="isOpen" class="fixed inset-0 z-50 bg-ink/30 backdrop-blur-[2px]" aria-hidden="true" @click="close"></div>
    </Transition>

    <Transition name="notice-card">
      <div v-if="isOpen" class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-5">
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="production-backlog-title"
          aria-describedby="production-backlog-description"
          class="pointer-events-auto w-full max-w-md rounded-3xl bg-cream px-7 py-9 text-center shadow-[0_30px_60px_-30px_rgba(31,38,32,0.45)] sm:px-10"
        >
          <p class="eyebrow">Aviso de fim de ano</p>
          <h2 id="production-backlog-title" class="mt-3 font-handwritten text-4xl font-bold text-balance text-forest sm:text-5xl">Agenda cheia até o Natal</h2>
          <div id="production-backlog-description" class="mt-5 space-y-4 text-[15px] leading-relaxed text-ink">
            <p>
              Recebi muitas encomendas (🙌) e minha produção já está reservada até
              <strong class="font-semibold">{{ bookedUntilLabel }}</strong> 🎅🎄.
            </p>
            <div class="rounded-2xl bg-cream-deep px-5 py-4">
              <p class="font-semibold text-forest">Você pode fazer seu pedido normalmente!</p>
              <p class="mt-1">
                Ele será feito com todo carinho, mas entra na fila e só será produzido após o dia
                <strong class="font-semibold text-terracotta">{{ startsAfterLabel }}</strong>.
              </p>
            </div>
          </div>
          <button ref="confirmButton" type="button" class="button-primary mt-8 w-full" @click="close">Entendi</button>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.notice-backdrop-enter-active,
.notice-backdrop-leave-active {
  transition: opacity 0.35s var(--ease-apple);
}

.notice-backdrop-enter-from,
.notice-backdrop-leave-to {
  opacity: 0;
}

.notice-card-enter-active,
.notice-card-leave-active {
  transition:
    opacity 0.35s var(--ease-apple),
    transform 0.35s var(--ease-apple);
}

.notice-card-enter-from,
.notice-card-leave-to {
  opacity: 0;
  transform: translateY(12px) scale(0.98);
}
</style>
