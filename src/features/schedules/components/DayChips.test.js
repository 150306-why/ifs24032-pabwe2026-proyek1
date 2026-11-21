import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { dateInputFromToday } from '@/helpers/formatHelper';
import DayChips from './DayChips.vue';

describe('DayChips', () => {
  it('menampilkan tujuh hari mulai hari ini dan menandai yang terpilih', () => {
    const selected = dateInputFromToday(2);
    const chips = mount(DayChips, { props: { selected } }).findAll('button.chip');
    expect(chips).toHaveLength(7);
    expect(chips[0].text()).toBe('Hari ini');
    expect(chips.map((c) => c.attributes('aria-pressed'))).toEqual(['false', 'false', 'true', 'false', 'false', 'false', 'false']);
  });

  it('memilih chip mengirim tanggalnya', async () => {
    const wrapper = mount(DayChips);
    await wrapper.findAll('button.chip')[3].trigger('click');
    expect(wrapper.emitted('pick')[0]).toEqual([dateInputFromToday(3)]);
  });
});
