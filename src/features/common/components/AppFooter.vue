<script setup>
import BrandMark from '@/features/common/components/BrandMark.vue';
import { CONTACT, NO_ADMIN_FEE, emailUrl, instagramUrl, whatsappUrl } from '@/config/contact';
</script>

<template>
  <footer class="no-print mt-12 bg-lake-950 text-lake-200">
    <div class="ulos-band" aria-hidden="true"></div>
    <div class="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-start sm:justify-between sm:gap-10">
      <div class="max-w-sm">
        <BrandMark light />
        <p class="mt-3 text-sm leading-relaxed text-lake-300">
          Pesan tiket kapal penyeberangan dan wisata di Danau Toba dari ponsel, tanpa antre di loket.
        </p>
        <p class="mt-2 text-sm font-semibold text-gold-300">{{ NO_ADMIN_FEE }}</p>
      </div>
      <nav class="grid grid-cols-2 gap-x-10 gap-y-2 text-sm" aria-label="Tautan footer">
        <RouterLink to="/jadwal" class="hover:text-white">Jadwal kapal</RouterLink>
        <RouterLink to="/pesan" class="hover:text-white">Pesan tiket</RouterLink>
        <RouterLink to="/verifikasi" class="hover:text-white">Cek keaslian tiket</RouterLink>
        <RouterLink to="/tiket-saya" class="hover:text-white">Tiket saya</RouterLink>
        <RouterLink to="/bantuan" class="hover:text-white">Pusat bantuan</RouterLink>
      </nav>
      <div class="text-sm" aria-label="Hubungi kami">
        <p class="font-semibold text-white">Hubungi kami</p>
        <ul class="mt-2 space-y-1.5 text-lake-200">
          <li><a :href="whatsappUrl()" target="_blank" rel="noopener noreferrer" class="hover:text-white">WhatsApp {{ CONTACT.whatsappLabel }}</a></li>
          <li><a :href="emailUrl()" class="hover:text-white">{{ CONTACT.email }}</a></li>
          <li><a :href="instagramUrl()" target="_blank" rel="noopener noreferrer" class="hover:text-white">Instagram @{{ CONTACT.instagram }}</a></li>
        </ul>
      </div>
    </div>
    <p class="border-t border-white/10 px-4 py-4 text-center text-xs text-lake-400">
      Toba Tix, proyek PABWE. Data jadwal dan harga hanyalah contoh.
    </p>
  </footer>
</template>
