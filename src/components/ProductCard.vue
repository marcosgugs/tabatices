<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { Product } from '@/types/product'
import { formatCurrency } from '@/composables/useCurrency'
import { publicAsset } from '@/composables/usePublicAsset'
import { buildWhatsappUrl } from '@/composables/useWhatsappCheckout'
import IconWhatsapp from '@/components/IconWhatsapp.vue'

const props = defineProps<{
  product: Product
}>()

const customCoverInquiryUrl = buildWhatsappUrl('Olá! Gostaria de um caderno com uma capa personalizada. A minha ideia é...')

const cardLink = computed(() => {
  if (props.product.isCustom) {
    return { component: 'a', attributes: { href: customCoverInquiryUrl, target: '_blank', rel: 'noopener noreferrer' } }
  }

  return { component: RouterLink, attributes: { to: { name: 'product', params: { slug: props.product.slug } } } }
})

const actionLabel = computed(() => {
  if (props.product.isCustom) return 'Contar minha ideia'
  return props.product.price === null ? 'Consultar' : 'Comprar'
})
</script>

<template>
  <component :is="cardLink.component" v-bind="cardLink.attributes" class="group block">
    <div class="overflow-hidden rounded-[28px] bg-cream-deep shadow-[0_1px_2px_rgba(46,58,47,0.06)]">
      <img
        :src="publicAsset(product.image)"
        :alt="product.imageAlt"
        loading="lazy"
        width="1200"
        height="1600"
        class="aspect-[4/5] w-full object-cover transition duration-700 ease-apple group-hover:scale-[1.03]"
      />
    </div>
    <div class="mt-5 flex items-baseline justify-between gap-4 px-1">
      <div>
        <h3 class="text-xl font-semibold tracking-tight text-ink">{{ product.name }}</h3>
        <p v-if="product.tagline" class="mt-1 text-[15px] text-ink-muted">{{ product.tagline }}</p>
      </div>
      <p v-if="!product.isCustom" class="shrink-0 text-[15px] font-medium text-ink">
        {{ product.price === null ? 'Sob consulta' : formatCurrency(product.price) }}
      </p>
    </div>
    <span class="button-primary mt-5 ml-1 px-7 py-2.5 text-sm group-hover:bg-forest-soft">
      <IconWhatsapp v-if="product.isCustom" class="size-4" />
      {{ actionLabel }}
    </span>
  </component>
</template>
