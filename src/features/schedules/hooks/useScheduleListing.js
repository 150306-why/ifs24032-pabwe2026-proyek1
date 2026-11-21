import { computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { fetchPorts, fetchSchedules } from '@/features/schedules/api/catalogApi';
import { useAsync } from '@/hooks/useAsync';

const PAGE_SIZE = 10;

/**
 * Logika bersama halaman yang menampilkan daftar jadwal berfilter (Jadwal dan Pesan tiket).
 * Filter dan halaman disimpan di query URL sehingga hasilnya bisa dibagikan dan dimuat ulang.
 *
 * @param {{ defaultHeading: string, requireRoute?: boolean }} options
 *   requireRoute: bila true, jadwal baru dimuat setelah asal dan tujuan dipilih (alur pemesanan).
 */
export function useScheduleListing({ defaultHeading, requireRoute = false }) {
  const route = useRoute();
  const router = useRouter();
  const schedules = useAsync(fetchSchedules);
  const ports = useAsync(fetchPorts);

  const items = computed(() => schedules.data.value?.items || []);
  const pagination = computed(() => schedules.data.value?.pagination);
  const hasRoute = computed(() => Boolean(route.query.origin && route.query.destination));
  /** Apakah daftar jadwal boleh/perlu dimuat untuk query saat ini. */
  const ready = computed(() => !requireRoute || hasRoute.value);

  const portName = (id) => (ports.data.value || []).find((p) => String(p.id) === String(id))?.name;
  const heading = computed(() => {
    const from = portName(route.query.origin);
    const to = portName(route.query.destination);
    return from && to ? `${from} → ${to}` : defaultHeading;
  });

  const load = () => (ready.value ? schedules.run({ ...route.query, limit: PAGE_SIZE }) : null);
  watch(() => route.query, load, { immediate: true });
  onMounted(ports.run);

  const search = (query) => router.push({ query });
  const pickDate = (date) => router.push({ query: { ...route.query, date, page: undefined } });
  const goToPage = (page) => router.push({ query: { ...route.query, page } });

  return { route, ports, schedules, items, pagination, heading, ready, load, search, pickDate, goToPage };
}
