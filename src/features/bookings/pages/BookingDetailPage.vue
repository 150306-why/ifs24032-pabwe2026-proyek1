<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { CONTACT, emailUrl } from '@/config/contact';
import { useAuthStore } from '@/features/auth/states/authStore';
import { useBookingStore } from '@/features/bookings/states/bookingsStore';
import { useToastStore } from '@/features/common/states/toastStore';
import { useAsync } from '@/hooks/useAsync';
import { getErrorMessage } from '@/helpers/errorHelper';
import { formatDateTime, formatRupiah } from '@/helpers/formatHelper';
import AppIcon from '@/features/common/components/AppIcon.vue';
import AsyncState from '@/features/common/components/AsyncState.vue';
import BaseButton from '@/features/common/components/BaseButton.vue';
import BoardingPass from '@/features/bookings/components/BoardingPass.vue';
import StatusBadge from '@/features/bookings/components/StatusBadge.vue';

const route = useRoute();
const store = useBookingStore();
const auth = useAuthStore();
const toast = useToastStore();
const code = route.params.code;
const loader = useAsync(() => store.load(code));
const booking = computed(() => store.current);

const cancelling = ref(false);
const cancelError = ref('');

async function cancel() {
  if (!globalThis.confirm('Batalkan booking ini?')) return;
  cancelling.value = true;
  cancelError.value = '';
  try {
    await store.cancel(code);
    toast.success('Booking dibatalkan');
  } catch (err) {
    cancelError.value = getErrorMessage(err);
  } finally {
    cancelling.value = false;
  }
}

const print = () => globalThis.print();

/** Tautan mailto berisi bukti pemesanan, dikirim ke email akun sendiri (belum ada server email). */
const receiptMailto = computed(() => {
  const b = booking.value;
  if (!b) return '';
  const lines = [
    'Bukti pemesanan Toba Tix',
    `Kode booking: ${b.code}`,
    `Rute: ${b.schedule.origin} -> ${b.schedule.destination}`,
    `Berangkat: ${formatDateTime(b.schedule.departure_at)}`,
    `Kapal: ${b.schedule.boat_name}`,
    `Penumpang: ${b.passenger_count}`,
    `Total: ${formatRupiah(b.total)} (tanpa biaya admin)`,
    `Kode tiket: ${(b.tickets || []).map((t) => t.code).join(', ')}`,
    '',
    'Tunjukkan kode QR tiket di Toba Tix > Tiket saya saat naik kapal.',
  ];
  const to = auth.user?.email || '';
  return `mailto:${to}?subject=${encodeURIComponent(`Bukti pemesanan ${b.code}`)}&body=${encodeURIComponent(lines.join('\n'))}`;
});

const justPaid = computed(() => route.query.bayar === 'sukses' && booking.value?.status === 'paid');

function scrollToQr() {
  globalThis.document?.getElementById('tiket-qr')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}

onMounted(async () => {
  await loader.run();
  if (justPaid.value) scrollToQr();
});
</script>

<template>
  <AsyncState :loading="loader.loading.value && !booking" :error="loader.error.value" @retry="loader.run">
    <section v-if="booking" class="space-y-6">
      <div v-if="booking.status === 'paid'" class="no-print rounded-2xl border border-pine-500 bg-pine-50 p-5" role="status">
        <p class="flex items-center gap-2 text-xl font-extrabold text-pine-800">
          <AppIcon name="check" :size="24" /> {{ justPaid ? 'Pembayaran berhasil' : 'Pesanan lunas' }}
        </p>
        <p class="mt-1 text-lg text-slate-800">
          Tiket QR Anda ada di bagian <strong>"Tiket QR Anda"</strong> di bawah. Tunjukkan saat naik kapal.
          Bukti pemesanan bisa dikirim ke email atau dicetak.
        </p>
        <div class="mt-3 flex flex-wrap gap-2">
          <BaseButton variant="success" @click="scrollToQr"><AppIcon name="qr" :size="18" /> Lihat kode QR</BaseButton>
          <a :href="receiptMailto" class="inline-flex items-center gap-2 rounded-xl border border-lake-300 bg-white px-4 py-2.5 font-semibold text-lake-800 hover:bg-lake-50">
            <AppIcon name="list" :size="18" /> Kirim bukti ke email saya
          </a>
        </div>
      </div>

      <div class="card">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="font-mono text-sm text-slate-700">Kode booking {{ booking.code }}</p>
            <h1 class="text-2xl font-extrabold text-lake-900">{{ booking.schedule.origin }} → {{ booking.schedule.destination }}</h1>
            <p class="mt-1 text-slate-600">{{ formatDateTime(booking.schedule.departure_at) }} · {{ booking.schedule.boat_name }}</p>
          </div>
          <div class="text-right">
            <StatusBadge :status="booking.status" />
            <p class="mt-2 font-display text-2xl font-extrabold text-pine-700">{{ formatRupiah(booking.total) }}</p>
            <p class="text-sm text-slate-700">{{ booking.passenger_count }} penumpang</p>
            <p class="text-sm font-semibold text-pine-800">Tanpa biaya admin</p>
          </div>
        </div>

        <div class="no-print mt-5 flex flex-wrap gap-2 border-t border-lake-100 pt-4">
          <RouterLink v-if="booking.status === 'pending'" :to="{ name: 'payment', params: { code } }" class="inline-flex items-center rounded-xl bg-ulos-600 px-4 py-2.5 font-semibold text-white hover:bg-ulos-700">
            Lanjut bayar
          </RouterLink>
          <BaseButton v-if="booking.status === 'paid'" variant="primary" @click="print"><AppIcon name="printer" :size="18" /> Cetak tiket</BaseButton>
          <BaseButton v-if="booking.status !== 'cancelled'" variant="danger" :loading="cancelling" @click="cancel">Batalkan</BaseButton>
          <RouterLink to="/tiket-saya" class="inline-flex items-center rounded-xl px-4 py-2.5 font-semibold text-lake-800 hover:bg-lake-100">Semua tiket</RouterLink>
        </div>
        <p v-if="cancelError" class="mt-3 text-sm font-medium text-ulos-700" role="alert">{{ cancelError }}</p>
      </div>

      <p v-if="booking.status !== 'paid'" class="card flex items-start gap-3 text-slate-700">
        <AppIcon name="qr" :size="22" class="mt-0.5 text-lake-700" />
        Kode QR tiket tersedia setelah pembayaran berhasil.
      </p>

      <p class="no-print text-base text-slate-800">
        Ada masalah dengan pesanan ini? Hubungi petugas lewat
        <RouterLink to="/bantuan" class="link">Pusat bantuan</RouterLink>
        atau <a :href="emailUrl(`Bantuan pesanan ${booking.code}`)" class="link">{{ CONTACT.email }}</a>
        dengan menyebutkan kode {{ booking.code }}.
      </p>

      <h2 v-if="booking.status === 'paid'" id="tiket-qr" class="scroll-mt-24 text-2xl font-bold text-lake-900">Tiket QR Anda</h2>
      <ul v-if="booking.status === 'paid'" class="space-y-5">
        <li v-for="t in booking.tickets" :key="t.code">
          <BoardingPass :ticket="t" :schedule="booking.schedule" />
        </li>
      </ul>
    </section>
  </AsyncState>
</template>
