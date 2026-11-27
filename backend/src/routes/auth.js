import { HttpError } from '../http.js';
import { hashPassword, signToken, verifyPassword } from '../security.js';
import { rules, validate } from '../validate.js';

export const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, created_at: u.created_at });

export function authRoutes(r, { db, config, now, guards, limiter }) {
  const { auth } = guards;
  const issueToken = (user) => signToken({ sub: user.id, role: user.role }, config.jwtSecret, config.jwtTtlSec, now().getTime());

  // Hash tiruan agar waktu respons login sama baik email ada maupun tidak.
  let dummyHash;
  const dummy = async () => (dummyHash ??= await hashPassword('tidak-dipakai'));

  r.post('/auth/register', limiter, async ({ body }) => {
    const input = validate(body, {
      name: rules.string({ min: 2, max: 100, label: 'Nama' }),
      email: rules.email(),
      password: rules.string({ min: 8, max: 128, label: 'Password', trim: false }),
    });
    const taken = await db.get('SELECT id FROM users WHERE email = ?', [input.email]);
    const conflict = () => new HttpError(409, 'Email sudah terdaftar', { email: 'Email sudah terdaftar' });
    if (taken) throw conflict();

    const hash = await hashPassword(input.password);
    let id;
    try {
      ({ lastInsertRowid: id } = await db.run(
        `INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, 'customer', ?)`,
        [input.name, input.email, hash, now().toISOString()],
      ));
    } catch (err) {
      if (/UNIQUE/i.test(String(err.message))) throw conflict();
      throw err;
    }
    const user = await db.get('SELECT id, name, email, role, created_at FROM users WHERE id = ?', [id]);
    return { status: 201, data: { token: issueToken(user), user: publicUser(user) }, message: 'Pendaftaran berhasil' };
  });

  r.post('/auth/login', limiter, async ({ body }) => {
    const input = validate(body, {
      email: rules.email(),
      password: rules.string({ min: 1, max: 128, label: 'Password', trim: false }),
    });
    const user = await db.get('SELECT id, name, email, role, password_hash, created_at FROM users WHERE email = ?', [input.email]);
    const valid = await verifyPassword(input.password, user ? user.password_hash : await dummy());
    if (!user || !valid) throw new HttpError(401, 'Email atau password salah');
    return { data: { token: issueToken(user), user: publicUser(user) }, message: 'Berhasil masuk' };
  });

  r.get('/auth/me', auth, ({ user }) => ({ data: publicUser(user) }));

  r.put('/auth/profile', auth, async ({ user, body }) => {
    const input = validate(body, { name: rules.string({ min: 2, max: 100, label: 'Nama' }) });
    await db.run('UPDATE users SET name = ? WHERE id = ?', [input.name, user.id]);
    return { data: publicUser({ ...user, name: input.name }), message: 'Profil diperbarui' };
  });

  r.put('/auth/password', auth, async ({ user, body }) => {
    const input = validate(body, {
      current_password: rules.string({ min: 1, max: 128, label: 'Password saat ini', trim: false }),
      new_password: rules.string({ min: 8, max: 128, label: 'Password baru', trim: false }),
    });
    // 422 (bukan 401) agar frontend tidak menganggap sesi habis lalu mengeluarkan pengguna.
    if (!(await verifyPassword(input.current_password, user.password_hash))) {
      throw new HttpError(422, 'Password saat ini salah', { current_password: 'Password saat ini salah' });
    }
    if (input.current_password === input.new_password) {
      throw new HttpError(422, 'Password baru harus berbeda', { new_password: 'Password baru harus berbeda dari password saat ini' });
    }
    await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(input.new_password), user.id]);
    return { message: 'Password berhasil diubah' };
  });
}
