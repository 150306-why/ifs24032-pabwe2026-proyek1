<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/features/auth/states/authStore';
import AppIcon from '@/features/common/components/AppIcon.vue';
import BrandMark from '@/features/common/components/BrandMark.vue';

const auth = useAuthStore();
const router = useRouter();
const open = ref(false);

/** Menu halaman: PUBLIC_LINKS untuk semua orang, CUSTOMER_LINKS hanya untuk pelanggan yang sudah masuk. */
const PUBLIC_LINKS = [
  { to: '/jadwal', label: 'Jadwal', icon: 'calendar' },
  { to: '/pesan', label: 'Pesan tiket', icon: 'ship' },
  { to: '/verifikasi', label: 'Cek tiket', icon: 'shield' },
  { to: '/bantuan', label: 'Bantuan', icon: 'alert' },
];
const CUSTOMER_LINKS = [
  { to: '/tiket-saya', label: 'Tiket saya', icon: 'ticket' },
  { to: '/profil', label: 'Profil', icon: 'user' },
];

const links = computed(() => (auth.isAuthenticated && !auth.isAdmin
  ? [...PUBLIC_LINKS, ...CUSTOMER_LINKS]
  : PUBLIC_LINKS));

function logout() {
  auth.logout();
  open.value = false;
  router.push({ name: 'home' });
}

// Tautan halaman: teks biasa dengan penanda halaman aktif.
const linkClass = 'inline-flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-lake-100 transition hover:bg-white/10 hover:text-white lg:w-auto';
// Tombol aksi (Keluar): berbingkai agar tidak tertukar dengan tautan halaman.
const logoutClass = 'inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/30 px-3.5 py-2 text-sm font-semibold text-white transition hover:border-ulos-500 hover:bg-ulos-600 lg:w-auto';
</script>

<template>
  <header class="no-print sticky top-0 z-40 bg-lake-900 text-white">
    <nav class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3" aria-label="Navigasi utama">
      <RouterLink to="/" class="rounded-lg focus-visible:ring-offset-lake-900" aria-label="Toba Tix, beranda">
        <BrandMark light />
      </RouterLink>

      <button
        class="rounded-lg p-2 text-white hover:bg-white/10 lg:hidden"
        :aria-expanded="open"
        aria-controls="menu-utama"
        aria-label="Buka menu"
        @click="open = !open"
      >
        <AppIcon :name="open ? 'x' : 'menu'" :size="22" />
      </button>

      <ul
        id="menu-utama"
        class="absolute inset-x-0 top-full flex-col gap-1 border-t border-white/10 bg-lake-900 p-3 lg:static lg:flex lg:flex-row lg:items-center lg:border-0 lg:bg-transparent lg:p-0"
        :class="open ? 'flex' : 'hidden'"
        @click="open = false"
      >
        <li v-for="item in links" :key="item.to">
          <RouterLink :to="item.to" :class="linkClass" active-class="!bg-white/10 !text-white">
            <AppIcon :name="item.icon" :size="17" /> {{ item.label }}
          </RouterLink>
        </li>

        <template v-if="auth.isAuthenticated">
          <li v-if="auth.isAdmin">
            <RouterLink to="/admin" class="inline-flex w-full items-center gap-1.5 rounded-lg bg-gold-400 px-3 py-2 text-sm font-semibold text-lake-950 hover:bg-gold-300 lg:w-auto">
              <AppIcon name="dashboard" :size="16" /> Admin
            </RouterLink>
          </li>
          <!-- Blok akun dipisah garis agar jelas berbeda dari menu halaman. -->
          <li v-if="auth.user" class="mt-1 flex items-center gap-2 border-t border-white/10 px-3 pt-3 text-sm text-lake-200 lg:ml-2 lg:mt-0 lg:border-l lg:border-t-0 lg:py-0 lg:pl-4 lg:pr-1 lg:pt-0">
            <AppIcon name="user" :size="16" class="text-lake-300" />
            <span class="max-w-[10rem] truncate">{{ auth.user.name }}</span>
          </li>
          <li><button type="button" :class="logoutClass" @click="logout"><AppIcon name="logout" :size="16" /> Keluar</button></li>
        </template>
        <template v-else>
          <li class="mt-1 border-t border-white/10 pt-2 lg:ml-2 lg:mt-0 lg:border-l lg:border-t-0 lg:pl-3 lg:pt-0">
            <RouterLink to="/masuk" :class="linkClass" active-class="!bg-white/10 !text-white"><AppIcon name="login" :size="17" /> Masuk</RouterLink>
          </li>
          <li>
            <RouterLink to="/daftar" class="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-lake-900 hover:bg-lake-100 lg:w-auto">
              <AppIcon name="userplus" :size="16" /> Daftar
            </RouterLink>
          </li>
        </template>
      </ul>
    </nav>
    <div class="ulos-band ulos-band-thin" aria-hidden="true"></div>
  </header>
</template>
