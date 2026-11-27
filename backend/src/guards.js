import { HttpError } from './http.js';
import { verifyToken } from './security.js';

/** Guard autentikasi dan otorisasi. Token JWT dicek lalu user dimuat ulang dari database. */
export function createGuards({ db, config, now }) {
  const auth = async (ctx) => {
    const header = String(ctx.req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new HttpError(401, 'Silakan masuk terlebih dahulu');
    const payload = verifyToken(token, config.jwtSecret, now().getTime());
    if (!payload) throw new HttpError(401, 'Sesi tidak valid atau sudah berakhir. Silakan masuk lagi');
    const user = await db.get('SELECT id, name, email, role, password_hash, created_at FROM users WHERE id = ?', [payload.sub]);
    if (!user) throw new HttpError(401, 'Akun tidak ditemukan. Silakan masuk lagi');
    ctx.user = user;
  };
  const admin = (ctx) => {
    if (ctx.user.role !== 'admin') throw new HttpError(403, 'Hanya admin yang dapat mengakses ini');
  };
  const customer = (ctx) => {
    if (ctx.user.role !== 'customer') throw new HttpError(403, 'Hanya pelanggan yang dapat melakukan ini');
  };
  return { auth, admin, customer };
}
