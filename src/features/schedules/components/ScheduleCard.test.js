import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import ScheduleCard from './ScheduleCard.vue';

const schedule = {
  id: 7,
  departure_at: '2026-10-25T01:00:00.000Z',
  duration_min: 60,
  seats_left: 3,
  boat: { name: 'KMP Toba Sejahtera', type: 'ferry' },
  route: { origin: { name: 'Ajibata' }, destination: { name: 'Tomok' } },
  fares: { dewasa: 20000, anak: 12000 },
};

const RouterLink = { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' };
const render = (override = {}, props = {}) => mount(ScheduleCard, {
  props: { schedule: { ...schedule, ...override }, ...props },
  global: { stubs: { RouterLink } },
});

describe('ScheduleCard (informasi jadwal)', () => {
  it('menampilkan rute, kapal, jam, durasi, dan tanggal keberangkatan', () => {
    const text = render().text();
    expect(text).toContain('Ajibata');
    expect(text).toContain('Tomok');
    expect(text).toContain('KMP Toba Sejahtera');
    expect(text).toContain('08.00');
    expect(text).toContain('09.00');
    expect(text).toContain('1 jam');
    expect(text).toContain('25 Okt');
  });

  it('tanpa bookable: tarif, sisa kursi, dan info biaya admin tetap tampil, tanpa tombol Pilih', () => {
    const wrapper = render();
    const text = wrapper.text();
    expect(text.replace(/\s/g, '')).toContain('Rp20.000');
    expect(text.replace(/\s/g, '')).toContain('Rp12.000');
    expect(text).toContain('Sisa 3 kursi');
    expect(text).toContain('Tanpa biaya admin');
    expect(wrapper.find('a').exists()).toBe(false);
  });
});

describe('ScheduleCard (pemesanan)', () => {
  it('bookable: menampilkan sisa kursi, harga dewasa, dan tautan Pilih ke form pemesanan', () => {
    const wrapper = render({}, { bookable: true });
    const text = wrapper.text();
    expect(text).toContain('Sisa 3 kursi');
    expect(text.replace(/\s/g, '')).toContain('Rp20.000');
    const link = wrapper.find('a');
    expect(link.text()).toBe('Pilih');
    expect(link.attributes('data-to')).toContain('booking-new');
    expect(link.attributes('data-to')).toContain('"id":7');
  });

  it('tombol Pilih memakai warna aksi utama, bukan merah', () => {
    const classes = render({}, { bookable: true }).find('a').classes();
    expect(classes).toContain('bg-lake-800');
    expect(classes.some((c) => c.startsWith('bg-ulos'))).toBe(false);
  });

  it('sisa kursi sedikit ditandai merah, banyak berwarna netral', () => {
    const seats = (n) => render({ seats_left: n }, { bookable: true }).findAll('p').find((p) => p.text().startsWith('Sisa'));
    expect(seats(5).classes()).toContain('text-ulos-700');
    expect(seats(50).classes()).toContain('text-slate-700');
  });
});
