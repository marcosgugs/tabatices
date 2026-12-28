<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SegmentedControl from '@/components/SegmentedControl.vue'
import type { Discount, DiscountType } from '@/types/panel'

defineProps<{
  id: string
}>()

const discount = defineModel<Discount | null>({ required: true })

const typeLabels: Record<DiscountType, string> = { amount: 'R$', percent: '%' }
const typeOptions = Object.values(typeLabels)

const type = ref<DiscountType>(discount.value?.type ?? 'amount')
const amount = ref<number | ''>(discount.value?.value ?? '')

const typeLabel = computed({
  get: () => typeLabels[type.value],
  set: (label: string) => {
    type.value = label === typeLabels.percent ? 'percent' : 'amount'
  },
})

watch([type, amount], ([currentType, currentAmount]) => {
  discount.value = Number(currentAmount) ? { type: currentType, value: Number(currentAmount) } : null
})
</script>

<template>
  <div>
    <label :for="id" class="block text-[15px] font-semibold text-heading">Desconto</label>
    <div class="mt-3 flex items-center gap-2">
      <div class="w-28 shrink-0">
        <SegmentedControl v-model="typeLabel" :options="typeOptions" label="Tipo de desconto" />
      </div>
      <input
        :id="id"
        v-model.number="amount"
        type="number"
        min="0"
        step="0.01"
        inputmode="decimal"
        placeholder="Sem desconto"
        class="panel-field"
      />
    </div>
  </div>
</template>
