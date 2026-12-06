import { describe, expect, it } from 'vitest';
import { mountWithApp } from '@/test-utils';
import { CONTACT } from '@/config/contact';
import HelpPage from './HelpPage.vue';

describe('HelpPage', () => {
  it('menampilkan kontak resmi: WhatsApp, email, dan Instagram', async () => {
    const { wrapper } = await mountWithApp(HelpPage);
    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href'));
    expect(hrefs.some((h) => h.startsWith(`https://wa.me/${CONTACT.whatsapp}`))).toBe(true);
    expect(hrefs.some((h) => h.startsWith(`mailto:${CONTACT.email}`))).toBe(true);
    expect(hrefs).toContain(`https://instagram.com/${CONTACT.instagram}`);
  });

  it('menjawab biaya admin dan letak tiket QR', async () => {
    const { wrapper } = await mountWithApp(HelpPage);
    const text = wrapper.text();
    expect(text).toContain('Apakah ada biaya admin?');
    expect(text).toContain('Tanpa biaya admin');
    expect(text).toContain('Setelah bayar, tiket QR-nya di mana?');
    expect(text).toContain('Tiket QR Anda');
  });
});
