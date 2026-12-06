import { describe, expect, it } from 'vitest';
import { mountWithApp } from '@/test-utils';
import AppFooter from './AppFooter.vue';

describe('AppFooter', () => {
  it('menampilkan catatan data contoh dan tautan penting pelanggan', async () => {
    const { wrapper } = await mountWithApp(AppFooter);
    expect(wrapper.text()).toContain('Data jadwal dan harga hanyalah contoh');
    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href'));
    expect(hrefs).toEqual(expect.arrayContaining(['/jadwal', '/pesan', '/verifikasi', '/tiket-saya']));
  });

  it('menampilkan kontak resmi dan tautan pusat bantuan', async () => {
    const { wrapper } = await mountWithApp(AppFooter);
    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href'));
    expect(hrefs).toContain('/bantuan');
    expect(hrefs.some((h) => h.startsWith('mailto:'))).toBe(true);
    expect(wrapper.text()).toContain('Tanpa biaya admin');
  });

  it('tidak menampilkan pintu masuk petugas di sisi pelanggan', async () => {
    const { wrapper } = await mountWithApp(AppFooter);
    expect(wrapper.text()).not.toContain('petugas');
    expect(wrapper.findAll('a').some((a) => a.attributes('href').startsWith('/admin'))).toBe(false);
  });
});
