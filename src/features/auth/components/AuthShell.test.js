import { describe, expect, it } from 'vitest';
import { mountWithApp } from '@/test-utils';
import AuthShell from './AuthShell.vue';

const render = (props) => mountWithApp(AuthShell, { props: { title: 'Masuk', lead: 'Keterangan', ...props } });

describe('AuthShell', () => {
  it('menampilkan judul, lead, isi, dan footer', async () => {
    const { wrapper } = await mountWithApp(AuthShell, { props: { title: 'Masuk', lead: 'Keterangan' } });
    expect(wrapper.find('h1').text()).toBe('Masuk');
    expect(wrapper.text()).toContain('Keterangan');
    expect(wrapper.text()).toContain('Menyeberang Danau Toba tanpa antre');
    expect(wrapper.text()).not.toContain('Khusus petugas');
  });

  it('teks pengantar cukup besar dan kontras, serta ada tautan bantuan', async () => {
    const { wrapper } = await render();
    const lead = wrapper.findAll('p').find((p) => p.text() === 'Keterangan');
    expect(lead.classes()).toContain('text-lg');
    expect(lead.classes()).toContain('text-slate-800');
    expect(wrapper.find('a[href="/bantuan"]').exists()).toBe(true);
  });

  it('satu tampilan untuk semua peran: tanpa lencana atau teks khusus petugas', async () => {
    const { wrapper } = await render();
    expect(wrapper.text()).not.toContain('Khusus petugas');
    expect(wrapper.text()).not.toContain('Pantau jadwal');
  });
});
