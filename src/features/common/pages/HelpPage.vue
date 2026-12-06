<script setup>
import AppIcon from '@/features/common/components/AppIcon.vue';
import {
  CONTACT, NO_ADMIN_FEE, emailUrl, instagramUrl, whatsappUrl,
} from '@/config/contact';

const CHANNELS = [
  { icon: 'users', title: 'WhatsApp petugas', value: CONTACT.whatsappLabel, href: whatsappUrl(), action: 'Chat sekarang' },
  { icon: 'list', title: 'Email bantuan', value: CONTACT.email, href: emailUrl(), action: 'Kirim email' },
  { icon: 'shield', title: 'Akun resmi Instagram', value: `@${CONTACT.instagram}`, href: instagramUrl(), action: 'Buka Instagram' },
];

const FAQ = [
  { q: 'Apakah ada biaya admin?', a: `${NO_ADMIN_FEE} Total yang tampil di halaman pembayaran sudah final.` },
  { q: 'Setelah bayar, tiket QR-nya di mana?', a: 'Buka menu Tiket saya, pilih pesanan berstatus Lunas, lalu tekan "Lihat tiket & QR". Kode QR tampil di bagian "Tiket QR Anda". Tiket juga bisa dicetak.' },
  { q: 'Apakah ada bukti pemesanan lewat email?', a: 'Setelah pembayaran berhasil, halaman tiket menyediakan tombol "Kirim bukti ke email saya" dan "Cetak tiket" yang berisi kode booking.' },
  { q: 'Bagaimana kalau pembayaran gagal atau waktu habis?', a: 'Booking ditahan 15 menit. Jika waktu habis, pesanan dibatalkan otomatis dan kursi dikembalikan. Anda bisa memesan ulang.' },
  { q: 'Siapa yang saya hubungi kalau ada masalah?', a: 'Hubungi petugas lewat WhatsApp atau email di atas. Sertakan kode booking (TT-xxxxxx) agar cepat dibantu.' },
];
</script>

<template>
  <section class="mx-auto max-w-4xl">
    <h1 class="page-title">Pusat bantuan</h1>
    <p class="page-lead !text-lg !text-slate-700">
      Ada kendala dengan pesanan atau pembayaran? Hubungi kami lewat salah satu saluran resmi di bawah. Layanan: {{ CONTACT.hours }}.
    </p>

    <ul class="grid gap-4 sm:grid-cols-3">
      <li v-for="c in CHANNELS" :key="c.title" class="card-flat flex flex-col gap-3 p-5">
        <span class="flex h-11 w-11 items-center justify-center rounded-xl bg-lake-900 text-gold-300"><AppIcon :name="c.icon" :size="22" /></span>
        <div>
          <h2 class="text-base font-bold text-lake-900">{{ c.title }}</h2>
          <p class="mt-1 break-words text-base text-slate-700">{{ c.value }}</p>
        </div>
        <a :href="c.href" target="_blank" rel="noopener noreferrer" class="link mt-auto inline-flex items-center gap-1.5 text-base">
          {{ c.action }} <AppIcon name="arrow" :size="16" />
        </a>
      </li>
    </ul>

    <h2 class="mb-4 mt-10 text-2xl font-bold text-lake-900">Pertanyaan yang sering diajukan</h2>
    <dl class="space-y-3">
      <div v-for="f in FAQ" :key="f.q" class="card-flat p-5">
        <dt class="text-lg font-bold text-lake-900">{{ f.q }}</dt>
        <dd class="mt-1 text-base leading-relaxed text-slate-700">{{ f.a }}</dd>
      </div>
    </dl>
  </section>
</template>
