<script setup>
import { computed } from 'vue';
import { dateInputFromToday, formatDateInput } from '@/helpers/formatHelper';

defineProps({
  /** Tanggal terpilih (YYYY-MM-DD). */
  selected: { type: String, default: '' },
});
defineEmits(['pick']);

/** Tujuh hari ke depan, dimulai dari hari ini. */
const days = computed(() => Array.from({ length: 7 }, (_, i) => {
  const value = dateInputFromToday(i);
  return { value, label: i === 0 ? 'Hari ini' : formatDateInput(value) };
}));
</script>

<template>
  <fieldset class="m-0 mb-5 flex min-w-0 gap-2 overflow-x-auto border-0 p-0 pb-1" aria-label="Pilih tanggal cepat">
    <button v-for="d in days" :key="d.value" type="button" class="chip shrink-0" :aria-pressed="selected === d.value" @click="$emit('pick', d.value)">
      {{ d.label }}
    </button>
  </fieldset>
</template>
