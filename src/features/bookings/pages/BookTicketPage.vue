<script setup>
import { useScheduleListing } from '@/features/schedules/hooks/useScheduleListing';
import AppIcon from '@/features/common/components/AppIcon.vue';
import AsyncState from '@/features/common/components/AsyncState.vue';
import PaginationBar from '@/features/common/components/PaginationBar.vue';
import DayChips from '@/features/schedules/components/DayChips.vue';
import RouteSearchForm from '@/features/schedules/components/RouteSearchForm.vue';
import ScheduleCard from '@/features/schedules/components/ScheduleCard.vue';

/** Langkah 1 pemesanan: pilih rute dan tanggal, lalu pilih keberangkatan (tarif dan sisa kursi tampil). */
const {
  route, ports, schedules, items, pagination, heading, ready, load, search, pickDate, goToPage,
} = useScheduleListing({ defaultHeading: 'Pesan tiket', requireRoute: true });
</script>

<template>
  <section>
    <h1 class="page-title">{{ heading }}</h1>
    <p class="page-lead !mb-5">Pilih rute dan tanggal, pilih keberangkatan, lalu isi data penumpang di langkah berikutnya.</p>

    <div class="card mb-5 !p-4 sm:!p-5">
      <RouteSearchForm :ports="ports.data.value || []" :initial="route.query" submit-label="Cari tiket" @search="search" />
    </div>

    <p v-if="!ready" class="card-flat flex items-center justify-center gap-2 px-4 py-10 text-center text-slate-600">
      <AppIcon name="search" :size="18" class="text-lake-600" />
      Pilih asal, tujuan, dan tanggal, lalu tekan Cari tiket untuk melihat keberangkatan yang bisa dipesan.
    </p>

    <template v-else>
      <DayChips v-if="route.query.date" :selected="String(route.query.date)" @pick="pickDate" />

      <AsyncState
        :loading="schedules.loading.value"
        :error="schedules.error.value"
        :empty="items.length === 0"
        empty-text="Belum ada keberangkatan untuk pencarian ini. Coba tanggal atau rute lain."
        @retry="load"
      >
        <ul class="space-y-3">
          <li v-for="s in items" :key="s.id"><ScheduleCard :schedule="s" bookable /></li>
        </ul>
        <PaginationBar v-if="pagination" :page="pagination.page" :limit="pagination.limit" :total="pagination.total" @change="goToPage" />
      </AsyncState>
    </template>
  </section>
</template>
