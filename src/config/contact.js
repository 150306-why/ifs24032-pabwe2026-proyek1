/**
 * Kontak resmi Toba Tix. GANTI nilai di bawah ini dengan data asli sebelum dipakai publik.
 * Semua halaman (Bantuan, footer, pembayaran, tiket) membaca dari sini, jadi cukup ubah satu tempat.
 */
export const CONTACT = {
  whatsapp: '6281234567890', // format internasional tanpa + atau spasi
  whatsappLabel: '0812-3456-7890',
  email: 'bantuan@tobatix.id',
  instagram: 'tobatix.official',
  hours: 'Setiap hari, 06.00 - 21.00 WIB',
};

export const whatsappUrl = (text = 'Halo Toba Tix, saya butuh bantuan.') =>
  `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(text)}`;
export const instagramUrl = () => `https://instagram.com/${CONTACT.instagram}`;
export const emailUrl = (subject = 'Bantuan Toba Tix') => `mailto:${CONTACT.email}?subject=${encodeURIComponent(subject)}`;

/** Pernyataan tarif: total pesanan = jumlah tarif penumpang (lihat backend/src/routes/bookings.js). */
export const NO_ADMIN_FEE = 'Tanpa biaya admin. Anda hanya membayar tarif tiket.';
