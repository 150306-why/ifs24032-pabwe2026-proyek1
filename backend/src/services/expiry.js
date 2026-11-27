/**
 * Membatalkan booking pending yang melewati batas waktu bayar dan mengembalikan kursinya.
 * Dipanggil sebelum membaca/menulis data yang bergantung pada kuota, jadi tidak butuh cron job
 * (penting karena platform serverless tidak punya proses latar belakang).
 */
export async function expireStale(db, nowIso) {
  const stale = await db.get(
    `SELECT COUNT(*) AS n FROM bookings WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at <= ?`,
    [nowIso],
  );
  if (!stale.n) return 0;
  await db.tx(async (t) => {
    await t.run(
      `UPDATE schedules
         SET booked = MAX(0, booked - (
           SELECT COUNT(*) FROM tickets tk JOIN bookings b ON b.id = tk.booking_id
           WHERE b.schedule_id = schedules.id AND b.status = 'pending' AND b.expires_at <= ?))
       WHERE id IN (SELECT schedule_id FROM bookings WHERE status = 'pending' AND expires_at <= ?)`,
      [nowIso, nowIso],
    );
    await t.run(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = ?, expires_at = NULL WHERE status = 'pending' AND expires_at <= ?`,
      [nowIso, nowIso],
    );
  });
  return stale.n;
}
