import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { apiError, findByText, mountWithApp, SAMPLE_SCHEDULE } from '@/test-utils';
import { dateInputFromToday } from '@/helpers/formatHelper';

vi.mock('@/features/schedules/api/catalogApi', () => ({
  fetchPorts: vi.fn(),
  fetchRoutes: vi.fn(),
  fetchSchedules: vi.fn(),
  fetchSchedule: vi.fn(),
}));

import { fetchPorts, fetchSchedules } from '@/features/schedules/api/catalogApi';
import SchedulesPage from './SchedulesPage.vue';

const result = (items, pagination) => ({ items, pagination });

async function render(route = '/jadwal?origin=1&destination=2') {
  const app = await mountWithApp(SchedulesPage, { route });
  await flushPromises();
  return app;
}

describe('SchedulesPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fetchSchedules.mockResolvedValue(result([SAMPLE_SCHEDULE], { page: 1, limit: 10, total: 25 }));
  });

  it('memuat jadwal dengan query dari URL dan limit 10', async () => {
    const { wrapper } = await render();
    expect(fetchSchedules).toHaveBeenCalledWith({ origin: '1', destination: '2', limit: 10 });
    expect(wrapper.text()).toContain('Ajibata → Tomok');
    expect(wrapper.text()).toContain('Halaman 1');
  });

  it('tanpa hasil menampilkan teks kosong', async () => {
    fetchSchedules.mockResolvedValue(result([], { page: 1, limit: 10, total: 0 }));
    const { wrapper } = await render();
    expect(wrapper.text()).toContain('Belum ada jadwal untuk pilihan ini');
  });

  it('gagal memuat menampilkan error dan tombol coba lagi memuat ulang', async () => {
    fetchSchedules.mockRejectedValueOnce(apiError('Gagal memuat jadwal', undefined, 500));
    const { wrapper } = await render();
    expect(wrapper.text()).toContain('Gagal memuat jadwal');

    await findByText(wrapper, 'button', 'Coba lagi').trigger('click');
    await flushPromises();
    expect(fetchSchedules).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).toContain('Ajibata → Tomok');
  });

  it('halaman pertama: Sebelumnya nonaktif, Berikutnya aktif bila masih ada data', async () => {
    const { wrapper } = await render();
    expect(findByText(wrapper, 'button', 'Sebelumnya').attributes('disabled')).toBeDefined();
    expect(findByText(wrapper, 'button', 'Berikutnya').attributes('disabled')).toBeUndefined();
  });

  it('Berikutnya berpindah ke halaman 2 dan memuat ulang', async () => {
    const { wrapper, router } = await render();
    await findByText(wrapper, 'button', 'Berikutnya').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.page).toBe('2');
    expect(fetchSchedules).toHaveBeenCalledTimes(2);
    expect(fetchSchedules).toHaveBeenLastCalledWith({
      origin: '1', destination: '2', page: '2', limit: 10,
    });
  });

  it('halaman terakhir: Berikutnya nonaktif, Sebelumnya aktif dan kembali ke halaman 1', async () => {
    fetchSchedules.mockResolvedValue(result([SAMPLE_SCHEDULE], { page: 3, limit: 10, total: 25 }));
    const { wrapper, router } = await render('/jadwal?page=3');
    expect(findByText(wrapper, 'button', 'Berikutnya').attributes('disabled')).toBeDefined();

    await findByText(wrapper, 'button', 'Sebelumnya').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.page).toBe('2');
  });

  it('tanpa parameter date, chip tanggal cepat tidak ditampilkan', async () => {
    const { wrapper } = await render();
    expect(wrapper.find('fieldset').exists()).toBe(false);
  });

  it('dengan date: 7 chip tanggal, memilih chip mengganti date dan mengembalikan ke halaman 1', async () => {
    const { wrapper, router } = await render('/jadwal?origin=1&destination=2&date=2030-01-01&page=2');
    const chips = wrapper.findAll('fieldset button.chip');
    expect(chips).toHaveLength(7);
    expect(chips[0].text()).toBe('Hari ini');

    await chips[1].trigger('click');
    await flushPromises();
    const { query } = router.currentRoute.value;
    expect(query.date).toBe(dateInputFromToday(1));
    expect(query.page).toBeUndefined();
    expect(fetchSchedules).toHaveBeenLastCalledWith({
      origin: '1', destination: '2', date: dateInputFromToday(1), limit: 10,
    });
  });

  it('judul memakai nama pelabuhan bila daftar pelabuhan termuat', async () => {
    fetchPorts.mockResolvedValue([{ id: 1, name: 'Ajibata' }, { id: 2, name: 'Tomok' }]);
    const { wrapper } = await render();
    expect(wrapper.find('h1').text()).toBe('Ajibata → Tomok');
  });

  it('judul bawaan bila pelabuhan belum diketahui', async () => {
    const { wrapper } = await render();
    expect(wrapper.find('h1').text()).toBe('Jadwal keberangkatan kapal');
  });

  it('halaman jadwal: harga dan sisa kursi langsung tampil, tanpa tombol Pilih', async () => {
    const { wrapper } = await render();
    const text = wrapper.text().replace(/\s/g, '');
    expect(text).toContain('Rp20.000');
    expect(text).toContain('Sisa');
    expect(findByText(wrapper, 'a', 'Pilih')).toBeUndefined();
    expect(wrapper.find('a[href^="/jadwal/"]').exists()).toBe(false);
  });

  it('tanpa filter tetap memuat semua jadwal (filter bersifat opsional)', async () => {
    const { wrapper } = await render('/jadwal');
    expect(fetchSchedules).toHaveBeenCalledWith({ limit: 10 });
    expect(wrapper.text()).toContain('Ajibata');
  });

  it('menyediakan tautan ke Pesan tiket yang membawa filter rute dan tanggal', async () => {
    const { wrapper } = await render('/jadwal?origin=1&destination=2&date=2030-01-01&page=3');
    const link = wrapper.find('a[href^="/pesan"]');
    expect(link.exists()).toBe(true);
    expect(link.attributes('href')).toBe('/pesan?origin=1&destination=2&date=2030-01-01');
  });

  it('tombol filter berlabel Tampilkan jadwal dan boleh dikirim kosong', async () => {
    const { wrapper, router } = await render('/jadwal');
    const submitButton = wrapper.find('form button[type="submit"]');
    expect(submitButton.text()).toBe('Tampilkan jadwal');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('schedules');
    expect(wrapper.text()).not.toContain('Pilih pelabuhan asal');
  });
});
