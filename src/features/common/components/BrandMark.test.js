import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import BrandMark from './BrandMark.vue';

describe('BrandMark', () => {
  it('menampilkan gambar logo dan nama merek untuk pembaca layar', () => {
    const wrapper = mount(BrandMark);
    expect(wrapper.find('img').exists()).toBe(true);
    expect(wrapper.text()).toBe('Toba Tix');
  });

  it('varian terang diberi alas putih agar terbaca di latar gelap', () => {
    expect(mount(BrandMark).classes()).not.toContain('bg-white');
    expect(mount(BrandMark, { props: { light: true } }).classes()).toContain('bg-white');
  });
});
