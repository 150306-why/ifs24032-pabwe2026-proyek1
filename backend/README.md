# Toba Tix: Backend

REST API untuk aplikasi pemesanan tiket kapal Danau Toba. Cocok persis dengan frontend di repo `ifs24032-pabwe2026-proyek1` (semua endpoint di README frontend sudah ada).

- **Database permanen**: Turso (SQLite di cloud, gratis). Akun dan booking **tidak hilang** saat server restart/redeploy.
- **Hanya 1 dependency** (`@libsql/client`). Router, JWT (HS256), hash password (scrypt), validasi, CORS, dan rate limit memakai modul bawaan Node.
- Harga final dihitung server, kursi dipesan secara atomik (tanpa overbooking), booking pending otomatis batal setelah 15 menit dan kursinya kembali.

## Kenapa login sebelumnya gagal setelah logout?

Backend lama memakai file SQLite di disk sementara hosting. Saat server restart/redeploy, file itu terhapus dan diisi ulang hanya dengan akun demo, jadi akun hasil daftar hilang dan login menjawab "Email atau password salah". Backend ini menyimpan data di Turso sehingga hal itu tidak terulang. Seed data hanya berjalan **jika database masih kosong**.

## Menjalankan di komputer sendiri

Prasyarat: Node.js 20 atau lebih baru.

```bash
cd backend
npm install
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
npm run dev               # http://localhost:3000/api/health
```

Tanpa mengubah `.env`, database berupa file lokal `data/tobatix.db` (cukup untuk development). Saat pertama jalan, otomatis dibuat:

| Akun | Email | Password (development) |
|---|---|---|
| Admin | `admin@tobatix.test` | `admin12345` |
| Pelanggan | `customer@tobatix.test` | `customer12345` |

Plus 5 pelabuhan, 4 kapal, 8 rute dengan tarif, dan jadwal 14 hari ke depan (data contoh).

Frontend: di root repo frontend, buat `.env` berisi `VITE_API_URL=http://localhost:3000/api`, lalu `npm run dev`.

## Membuat database Turso (wajib untuk online)

1. Daftar di https://turso.tech (gratis, tanpa kartu kredit).
2. Buat database lewat dashboard (mis. nama `tobatix`). Atau via CLI:
   ```bash
   turso db create tobatix
   turso db show tobatix --url          # -> TURSO_DATABASE_URL
   turso db tokens create tobatix       # -> TURSO_AUTH_TOKEN
   ```
3. Di dashboard: buka database, salin **URL** (`libsql://...`) dan buat **token**.
4. Untuk hosting serverless (Vercel) ganti awalan `libsql://` menjadi `https://` pada URL agar memakai HTTP (lebih andal daripada WebSocket di serverless).

Tabel dibuat otomatis saat server pertama menyala, tidak perlu menjalankan SQL manual.

## Environment variable (di platform hosting, bukan di Git)

| Nama | Wajib | Keterangan |
|---|---|---|
| `NODE_ENV` | ya | `production` |
| `JWT_SECRET` | ya | String acak minimal 16 karakter |
| `TURSO_DATABASE_URL` | ya | URL dari Turso |
| `TURSO_AUTH_TOKEN` | ya | Token dari Turso |
| `CORS_ORIGIN` | ya | URL frontend, mis. `https://ifs24032-pabwe2026-proyek1.vercel.app` (boleh banyak, pisahkan koma) |
| `SEED_ADMIN_PASSWORD` | ya | Password akun admin awal (min. 8 karakter) |
| `SEED_CUSTOMER_PASSWORD` | tidak | Jika diisi, dibuat akun pelanggan demo |
| `SEED_ADMIN_EMAIL`, `SEED_CUSTOMER_EMAIL` | tidak | Default `admin@tobatix.test`, `customer@tobatix.test` |
| `PORT` | tidak | Biasanya disediakan platform |

Buat `JWT_SECRET`: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

## Deploy

**Platform kampus (s1if.cloud, ZIP dari Jenkins):** build `npm install`, start `npm start`, isi environment variable di atas.

**Vercel:** buat project baru dari repo backend (atau Root Directory `backend`), Framework Preset **Other**, isi environment variable. `vercel.json` dan `api/index.js` sudah disiapkan. Uji dengan membuka `https://<backend>.vercel.app/api/health`.

Setelah backend online, ubah frontend: di `.env.production` frontend, ganti ke URL backend baru lalu deploy ulang frontend:

```
VITE_API_URL=https://<url-backend-baru>/api
```

## Menambah jadwal lagi

Jadwal otomatis dibuat 14 hari ke depan saat database kosong, dan dibuat lagi saat server menyala bila tidak ada jadwal mendatang sama sekali. Untuk memaksa menambah jadwal 14 hari ke depan (tidak menggandakan yang sudah ada): `npm run db:seed`. Atau kelola lewat panel admin.

## Test

```bash
npm test      # 38 test integrasi (butuh Node 22.5+ karena memakai node:sqlite)
```

Test menjalankan server HTTP sungguhan: auth, CRUD admin, alur booking, kedaluwarsa, check-in, statistik, CORS, rate limit, dan memastikan akun tetap ada setelah restart.

## Ringkasan endpoint (prefix `/api`)

`GET /health` · `POST /auth/register|login` · `GET /auth/me` · `PUT /auth/profile|password` · `GET /ports|routes|schedules|schedules/:id` · `GET /schedules/admin/list` (admin) · CRUD `/ports|boats|routes|schedules` (admin) · `POST/GET /bookings` · `GET /bookings/:code` · `POST /bookings/:code/pay|cancel` · `GET /tickets/:code` · `POST /tickets/:code/checkin` (admin) · `GET /admin/stats|bookings|users` (admin).

Respons sukses `{ data, message }`, gagal `{ message, errors? }`. Kode status: 400 JSON rusak, 401 tanpa/invalid token, 403 role/kepemilikan salah, 404, 409 konflik, 422 validasi, 429 terlalu banyak percobaan, 500.
