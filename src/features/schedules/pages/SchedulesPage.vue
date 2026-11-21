<script setup>
import { useScheduleListing } from '@/features/schedules/hooks/useScheduleListing';
import AppIcon from '@/features/common/components/AppIcon.vue';
import AsyncState from '@/features/common/components/AsyncState.vue';
import PaginationBar from '@/features/common/components/PaginationBar.vue';
import DayChips from '@/features/schedules/components/DayChips.vue';
import RouteSearchForm from '@/features/schedules/components/RouteSearchForm.vue';
import ScheduleCard from '@/features/schedules/components/ScheduleCard.vue';

/** Halaman informasi: jam keberangkatan kapal. Pemesanan ada di halaman Pesan tiket. */
const {
  route, ports, schedules, items, pagination, heading, load, search, pickDate, goToPage,
} = useScheduleListing({ defaultHeading: 'Jadwal keberangkatan kapal' });
</script>

<template>
  <section>
    <h1 class="page-title">{{ heading }}</h1>
    <p class="page-lead !mb-5">
      Informasi jam keberangkatan kapal di Danau Toba. Ingin berangkat?
      <RouterLink :to="{ name: 'book', query: { ...route.query, page: undefined } }" class="link inline-flex items-center gap-1">
        <AppIcon name="ship" :size="14" /> Pesan tiket
      </RouterLink>
    </p>

    <div class="card mb-5 !p-4 sm:!p-5">
      <RouteSearchForm :ports="ports.data.value || []" :initial="route.query" submit-label="Tampilkan jadwal" optional @search="search" />
    </div>

    <DayChips v-if="route.query.date" :selected="String(route.query.date)" @pick="pickDate" />

    <AsyncState
      :loading="schedules.loading.value"
      :error="schedules.error.value"
      :empty="items.length === 0"
      empty-text="Belum ada jadwal untuk pilihan ini. Coba tanggal atau rute lain."
      @retry="load"
    >
      <ul class="space-y-3">
        <li v-for="s in items" :key="s.id"><ScheduleCard :schedule="s" /></li>
      </ul>
      <PaginationBar v-if="pagination" :page="pagination.page" :limit="pagination.limit" :total="pagination.total" @change="goToPage" />
    </AsyncState>
  </section>
</template>
