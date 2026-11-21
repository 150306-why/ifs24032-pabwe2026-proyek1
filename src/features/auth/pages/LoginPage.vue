<script setup>
import AuthShell from '@/features/auth/components/AuthShell.vue';
import LoginForm from '@/features/auth/components/LoginForm.vue';
</script>

<template>
  <AuthShell title="Masuk" lead="Lihat tiket Anda dan pesan perjalanan berikutnya.">
    <LoginForm />
    <template #footer>
      <p>Belum punya akun? <RouterLink to="/daftar" class="link">Daftar gratis</RouterLink></p>
    </template>
  </AuthShell>
</template>
