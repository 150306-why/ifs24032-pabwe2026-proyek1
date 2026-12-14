<script setup>
import logoUrl from '@/assets/logo-tobatix.png';

/**
 * Logo Toba Tix. Varian `light` dipakai di atas latar gelap (header, footer, admin),
 * sehingga logo diberi alas putih agar teks biru tuanya tetap terbaca.
 */
defineProps({ light: Boolean });
</script>

<template>
  <span class="inline-flex items-center" :class="light ? 'rounded-lg bg-white px-2 py-1 text-white' : 'text-lake-900'">
    <img :src="logoUrl" alt="" aria-hidden="true" width="640" height="354" class="h-10 w-auto select-none" draggable="false" />
    <span class="sr-only">Toba Tix</span>
  </span>
</template>
