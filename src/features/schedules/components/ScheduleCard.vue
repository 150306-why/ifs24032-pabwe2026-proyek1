<script setup>
import {
  addMinutes, formatDayShort, formatDuration, formatRupiah, formatTime,
} from '@/helpers/formatHelper';
import AppIcon from '@/features/common/components/AppIcon.vue';

defineProps({
  schedule: { type: Object, required: true },
  /** Tarif dan sisa kursi selalu tampil. true: tambahkan tombol Pilih untuk memesan. */
  bookable: Boolean,
});

const TYPE_LABEL = { ferry: 'Ferry', speedboat: 'Speedboat', wisata: 'Kapal wisata' };
</script>

<template>
  <article class="card-flat flex flex-col gap-4 p-5 transition hover:border-lake-300 hover:shadow-lift sm:flex-row sm:items-center">
    <div class="flex flex-1 items-center gap-4 sm:gap-6">
      <div class="text-center">
        <p class="font-display text-3xl font-extrabold text-lake-900">{{ formatTime(schedule.departure_at) }}</p>
        <p class="text-base font-medium text-slate-700">{{ schedule.route.origin.name }}</p>
      </div>
      <div class="flex flex-1 flex-col items-center gap-1.5 text-base font-semibold text-slate-700" aria-hidden="true">
        <span>{{ formatDuration(schedule.duration_min) }}</span>
        <span class="relative block h-0.5 w-full bg-lake-300">
          <span class="absolute -left-0.5 -top-[3px] h-2 w-2 rounded-full bg-lake-700"></span>
          <AppIcon name="ship" :size="36" class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-1 text-lake-700" />
          <span class="absolute -right-0.5 -top-[3px] h-2 w-2 rounded-full bg-ulos-600"></span>
        </span>
        <span class="mt-2 rounded-full bg-lake-100 px-3 py-0.5 text-base font-bold text-lake-900">{{ TYPE_LABEL[schedule.boat.type] || schedule.boat.type }}</span>
      </div>
      <div class="text-center">
        <p class="font-display text-3xl font-extrabold text-lake-900">{{ formatTime(addMinutes(schedule.departure_at, schedule.duration_min)) }}</p>
        <p class="text-base font-medium text-slate-700">{{ schedule.route.destination.name }}</p>
      </div>
    </div>

    <div class="flex items-center justify-between gap-4 border-t border-dashed border-lake-200 pt-4 sm:w-60 sm:flex-col sm:items-end sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
      <div class="sm:text-right">
        <p class="sr-only">{{ schedule.route.origin.name }} → {{ schedule.route.destination.name }}, {{ schedule.boat.name }}, berangkat {{ formatTime(schedule.departure_at) }} WIB</p>
        <p class="inline-flex items-center gap-1.5 text-base font-semibold text-lake-800">
          <AppIcon name="calendar" :size="16" /> {{ formatDayShort(schedule.departure_at) }}
        </p>
        <p class="text-base font-bold text-lake-900">{{ schedule.boat.name }}</p>
        <p class="mt-1 font-display text-2xl font-extrabold text-pine-700">{{ formatRupiah(schedule.fares.dewasa) }}<span class="ml-1 text-sm font-semibold text-slate-700">/ dewasa</span></p>
        <p v-if="schedule.fares.anak" class="text-base font-semibold text-slate-700">Anak {{ formatRupiah(schedule.fares.anak) }}</p>
        <p class="text-base font-bold" :class="schedule.seats_left <= 5 ? 'text-ulos-700' : 'text-slate-700'">
          Sisa {{ schedule.seats_left }} kursi
        </p>
        <p class="text-sm font-semibold text-pine-800">Tanpa biaya admin</p>
      </div>
      <RouterLink
        v-if="bookable"
        :to="{ name: 'booking-new', params: { id: schedule.id } }"
        class="rounded-xl bg-lake-800 px-6 py-3 text-lg font-semibold text-white shadow-sm transition hover:bg-lake-900"
        :aria-label="`Pilih jadwal ${schedule.route.origin.name} ke ${schedule.route.destination.name} pukul ${formatTime(schedule.departure_at)}`"
      >
        Pilih
      </RouterLink>
    </div>
  </article>
</template>
