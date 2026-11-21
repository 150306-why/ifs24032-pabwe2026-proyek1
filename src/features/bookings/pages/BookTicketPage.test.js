import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { apiError, findByText, mountWithApp, SAMPLE_SCHEDULE, squash } from '@/test-utils';
import { dateInputFromToday } from '@/helpers/formatHelper';

vi.mock('@/features/schedules/api/catalogApi', () => ({
  fetchPorts: vi.fn(),
  fetchRoutes: vi.fn(),
  fetchSchedules: vi.fn(),
  fetchSchedule: vi.fn(),
}));

import { fetchPorts, fetchSchedules } from '@/features/schedules/api/catalogApi';
import BookTicketPage from './BookTicketPage.vue';

const PORTS = [{ id: 1, name: 'Ajibata' }, { id: 2, name: 'Tomok' }];
const result = (items, pagination) => ({ items, pagination });

async function render(route = '/pesan?origin=1&destination=2&date=2030-01-01') {
  const app = await mountWithApp(BookTicketPage, { route });
  await flushPromises();
  return app;
}

describe('BookTicketPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fetchPorts.mockResolvedValue(PORTS);
    fetchSchedules.mockResolvedValue(result([SAMPLE_SCHEDULE], { page: 1, limit: 10, total: 25 }));
  });

  it('tanpa rute dipilih: tidak memuat jadwal dan menampilkan petunjuk mencari', async () => {
    const { wrapper } = await render('/pesan');
    expect(fetchSchedules).not.toHaveBeenCalled();
    expect(wrapper.find('h1').text()).toBe('Pesan tiket');
    expect(wrapper.text()).toContain('tekan Cari tiket');
    expect(wrapper.find('article').exists()).toBe(false);
  });

  it('dengan rute: memuat keberangkatan, menampilkan tarif, sisa kursi, dan tombol Pilih', async () => {
    const { wrapper } = await render();
    expect(fetchSchedules).toHaveBeenCalledWith({ origin: '1', destination: '2', date: '2030-01-01', limit: 10 });
    expect(wrapper.find('h1').text()).toBe('Ajibata → Tomok');
    expect(squash(wrapper.text())).toContain('Rp20.000');
    expect(wrapper.text()).toContain('Sisa 5 kursi');
    const pick = findByText(wrapper, 'a', 'Pilih');
    expect(pick.attributes('href')).toBe('/pesan/5');
  });

  it('formulir mewajibkan asal, tujuan, dan tanggal', async () => {
    const { wrapper } = await render('/pesan');
    await wrapper.find('form').trigger('submit');
    expect(wrapper.text()).toContain('Pilih pelabuhan asal');
    expect(wrapper.text()).toContain('Pilih pelabuhan tujuan');
    expect(fetchSchedules).not.toHaveBeenCalled();
  });

  it('mencari memperbarui URL dan memuat keberangkatan', async () => {
    const { wrapper, router } = await render('/pesan');
    await wrapper.find('#origin').setValue('1');
    await wrapper.find('#destination').setValue('2');
    await wrapper.find('#date').setValue('2030-01-15');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ origin: '1', destination: '2', date: '2030-01-15' });
    expect(fetchSchedules).toHaveBeenCalledWith({ origin: '1', destination: '2', date: '2030-01-15', limit: 10 });
    expect(wrapper.text()).toContain('Sisa 5 kursi');
  });

  it('tombol Cari tiket memakai warna aksi utama (biru), bukan merah', async () => {
    const { wrapper } = await render('/pesan');
    const button = wrapper.find('form button[type="submit"]');
    expect(button.text()).toBe('Cari tiket');
    expect(button.classes()).toContain('bg-lake-800');
    expect(button.classes().some((c) => c.startsWith('bg-ulos'))).toBe(false);
  });

  it('tanpa hasil menampilkan teks kosong', async () => {
    fetchSchedules.mockResolvedValue(result([], { page: 1, limit: 10, total: 0 }));
    const { wrapper } = await render();
    expect(wrapper.text()).toContain('Belum ada keberangkatan untuk pencarian ini');
  });

  it('gagal memuat menampilkan error dan Coba lagi memuat ulang', async () => {
    fetchSchedules.mockRejectedValueOnce(apiError('Gagal memuat jadwal', undefined, 500));
    const { wrapper } = await render();
    expect(wrapper.text()).toContain('Gagal memuat jadwal');
    await findByText(wrapper, 'button', 'Coba lagi').trigger('click');
    await flushPromises();
    expect(fetchSchedules).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).toContain('Sisa 5 kursi');
  });

  it('chip tanggal mengganti date dan mengembalikan ke halaman 1', async () => {
    const { wrapper, router } = await render('/pesan?origin=1&destination=2&date=2030-01-01&page=2');
    const chips = wrapper.findAll('fieldset button.chip');
    expect(chips).toHaveLength(7);
    await chips[1].trigger('click');
    await flushPromises();
    const { query } = router.currentRoute.value;
    expect(query.date).toBe(dateInputFromToday(1));
    expect(query.page).toBeUndefined();
  });

  it('paginasi: Berikutnya memuat halaman 2', async () => {
    const { wrapper, router } = await render();
    await findByText(wrapper, 'button', 'Berikutnya').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.page).toBe('2');
    expect(fetchSchedules).toHaveBeenLastCalledWith({
      origin: '1', destination: '2', date: '2030-01-01', page: '2', limit: 10,
    });
  });
});
