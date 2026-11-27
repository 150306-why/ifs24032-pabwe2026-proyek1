# Toba Tix

Aplikasi pemesanan tiket kapal penyeberangan dan wisata di Danau Toba. Proyek 1 matakuliah Pengembangan Aplikasi Berbasis Web (individu).

> Data pelabuhan, kapal, jadwal, dan harga di aplikasi ini adalah **data contoh**, bukan data resmi.

## Fitur

- Halaman **Jadwal** (`/jadwal`) hanya berisi informasi keberangkatan kapal (filter opsional, paginasi). Pemesanan dipisah di halaman **Pesan tiket** (`/pesan`): pilih rute dan tanggal, lihat tarif dan sisa kursi, lalu pilih keberangkatan menuju form penumpang (`/pesan/:id`).
- Pemesanan dengan banyak penumpang (dewasa/anak), total harga live; harga final selalu dihitung server.
- Pembayaran simulasi dengan hitung mundur 15 menit; booking kadaluarsa otomatis batal dan kuota kembali.
- Tiket dengan kode QR, pembatalan booking (kuota dikembalikan), verifikasi tiket publik.
- Satu halaman masuk untuk semua peran: `/masuk` (alias `/auth/login`). Admin otomatis diarahkan ke panel `/admin`, pelanggan ke beranda atau tujuan semula. Halaman admin tetap menolak akun pelanggan (guard role). `/admin/login` dan `/jadwal/:id` lama dialihkan.
- Pelanggan: profil (ubah nama, ganti password), tiket bergaya boarding pass dengan QR, cetak tiket, filter status pesanan, cek keaslian tiket publik (`/verifikasi`).
- Admin (layout sidebar): dasbor (pendapatan 7 hari, status booking, rute terlaris, keberangkatan hari ini), kelola pelabuhan, kapal, rute (+tarif), jadwal (berpaginasi), semua booking (filter, cari, batalkan), daftar pengguna, dan check-in tiket.
- Keamanan: scrypt, JWT, validasi, CORS terbatas, rate limit pada `/auth`, query terparameter, otorisasi per resource.

## Tech stack

| Lapisan | Teknologi |
|---|---|
| Backend | Node.js 20+, REST API tanpa framework (modul bawaan Node), Turso/libSQL (SQLite), JWT HS256, scrypt |
| Frontend | Vue 3 (Vite), Vue Router, Pinia, Axios, Tailwind CSS, qrcode |
| Test | node:test (backend), Vitest + Vue Test Utils (frontend), ESLint |
| CI/CD | Jenkins (`Jenkinsfile`): lint, test + coverage, Trivy, SonarQube, paket ZIP, deploy via API |

## ERD

```mermaid
erDiagram
  USERS ||--o{ BOOKINGS : membuat
  PORTS ||--o{ ROUTES : "asal / tujuan"
  ROUTES ||--o{ FARES : punya
  ROUTES ||--o{ SCHEDULES : dijadwalkan
  BOATS ||--o{ SCHEDULES : melayani
  SCHEDULES ||--o{ BOOKINGS : dipesan
  BOOKINGS ||--|{ TICKETS : berisi

  USERS { int id PK string name string email UK string password_hash string role }
  PORTS { int id PK string name UK }
  BOATS { int id PK string name string type int capacity }
  ROUTES { int id PK int origin_port_id FK int destination_port_id FK int duration_min }
  FARES { int id PK int route_id FK string category int price }
  SCHEDULES { int id PK int route_id FK int boat_id FK string departure_at int capacity int booked string status }
  BOOKINGS { int id PK string code UK int user_id FK int schedule_id FK int total string status string created_at }
  TICKETS { int id PK int booking_id FK string passenger_name string category int price string code UK string checked_in_at }
```

## Endpoint API (prefix `/api`)

Respons sukses `{ data, message }`, respons gagal `{ message, errors? }`.

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| POST | `/auth/register` | publik | Daftar (role selalu customer) |
| POST | `/auth/login` | publik | Login, mengembalikan JWT |
| GET | `/auth/me` | login | Profil sendiri |
| GET | `/ports` | publik | Daftar pelabuhan |
| GET | `/routes` | publik | Daftar rute + tarif |
| GET | `/schedules?origin=&destination=&date=&page=&limit=` | publik | Jadwal open, masa depan; `origin`/`destination` = id pelabuhan, `date` = YYYY-MM-DD (WIB) |
| GET | `/schedules/:id` | publik | Detail jadwal |
| PUT | `/auth/profile` | login | Ubah nama |
| PUT | `/auth/password` | login | Ganti password (butuh password saat ini) |
| GET | `/admin/stats` | admin | Ringkasan dasbor |
| GET | `/admin/bookings?status=&q=&page=&limit=` | admin | Semua booking, filter dan pencarian |
| GET | `/admin/users?role=&q=&page=&limit=` | admin | Daftar pengguna + jumlah booking dan total belanja |
| POST/PUT/DELETE | `/ports`, `/ports/:id` | admin | CRUD pelabuhan |
| GET/POST/PUT/DELETE | `/boats`, `/boats/:id` | admin | CRUD kapal |
| POST/PUT/DELETE | `/routes`, `/routes/:id` | admin | CRUD rute + tarif (`fares: {dewasa, anak}`) |
| GET | `/schedules/admin/list?order=asc\|desc` | admin | Semua jadwal termasuk lampau |
| POST/PUT/DELETE | `/schedules`, `/schedules/:id` | admin | CRUD jadwal |
| POST | `/bookings` | customer | `{ schedule_id, passengers: [{ name, category }] }`, maks. 10 |
| GET | `/bookings` | customer | Booking milik sendiri |
| GET | `/bookings/:code` | pemilik/admin | Detail booking + tiket |
| POST | `/bookings/:code/pay` | pemilik | Simulasi bayar |
| POST | `/bookings/:code/cancel` | pemilik/admin | Batal + kembalikan kuota |
| GET | `/tickets/:code` | publik | Verifikasi tiket (nama disamarkan) |
| POST | `/tickets/:code/checkin` | admin | Check-in (paid, hari keberangkatan, sekali) |

Kode status: 400 JSON rusak, 401 tanpa/invalid token, 403 role/kepemilikan salah, 404, 409 konflik (kursi tidak cukup, sudah check-in, dst.), 422 validasi, 500 tanpa detail internal.

## Menjalankan di komputer lokal (dari `git clone`)

Prasyarat: Node.js 20 atau lebih baru, Git.

```bash
git clone <URL-REPO-ANDA> toba-tix
cd toba-tix
```

**Backend**

```bash
cd backend
npm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
# Edit .env: isi JWT_SECRET (min. 16 karakter acak), SEED_ADMIN_PASSWORD, SEED_CUSTOMER_PASSWORD
# (tanpa mengubah .env, development memakai file SQLite lokal backend/data/tobatix.db)
npm run dev                 # API di http://localhost:3000/api (cek /api/health); database + data contoh dibuat otomatis
```

**Frontend** (terminal baru, di root repo)

```bash
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:3000/api
npm run dev                 # buka http://localhost:5173
```

**Akun demo:** `admin@tobatix.test` dan `customer@tobatix.test`; password adalah nilai `SEED_ADMIN_PASSWORD` dan `SEED_CUSTOMER_PASSWORD` yang Anda isi di `backend/.env`.

> **Bun (opsional):** `bun install` bisa menggantikan `npm install` di backend dan frontend. Script tetap berjalan di Node.

## Menjalankan test dan lint

```bash
cd backend && npm test                    # backend (node:test)
npm test && npm run lint                  # frontend (root repo)
# dengan coverage (dipakai Jenkins): npm run test:ci
```

Detail backend (endpoint, Turso, environment variable) ada di `backend/README.md`.

**Cakupan test** (setiap file `.js` dan `.vue` di `src` punya test):

| Bagian | Lokasi | Isi |
|---|---|---|
| Backend, alur API | `backend/test/*.test.js` | auth, katalog, booking, admin |
| Frontend | `src/**/*.test.js` di samping file yang diuji | api, state (store), hook, helper, komponen, page, router, `App.vue`, `main.js` |
| Helper uji frontend | `src/test-utils.js` (setup global di `src/setupTests.js`) | router uji, mount dengan Pinia, data contoh |

Bagian `if (require.main === module)` pada `db/init.js` dan `db/seed.js` hanya berjalan lewat CLI (`npm run db:init`/`db:seed`) sehingga tidak terhitung di coverage.

## Jenkins (CI/CD)

Pipeline ada di `Jenkinsfile` (satu aplikasi, dibaca dari root repo). Alurnya: install, test dengan coverage, scan keamanan, analisis kode, lalu **paket ZIP** dipublikasikan ke Jenkins dan dideploy lewat API platform.

| Stage | Isi |
|---|---|
| Checkout | `checkout scm` di container `oven/bun:alpine` |
| Install Dependencies | `bun install` |
| Test | `npx vitest run --coverage` (Node 24); menghasilkan `coverage/lcov.info` |
| Trivy Security Scan | Pindai kerentanan HIGH/CRITICAL, hasil `trivy-results.sarif`; folder yang dilewati diatur di `trivy.yaml` |
| SonarQube Analysis, Quality Gate | `sonar-scanner` memakai `sonar-project.properties`; build berhenti bila quality gate gagal |
| Package Application | Membuat `latest-app.zip` (tanpa `node_modules`, `.env*`, `coverage`, `dist`) |
| Publish Application | Arsipkan ZIP dan salin ke `userContent` Jenkins sehingga punya URL unduhan |
| Deploy Application | Request redeploy ke platform dengan URL ZIP, lalu polling sampai `SUCCESS`/`FAIL` |

**Menyiapkan Jenkins**

1. Plugin: Pipeline, Docker Pipeline, Warnings Next Generation (SARIF), SonarQube Scanner, Pipeline Utility Steps (`readJSON`).
2. Konfigurasi server SonarQube bernama `SonarQube` (Manage Jenkins > System) dan webhook ke Jenkins untuk Quality Gate. Jenkins dan SonarQube berada di jaringan Docker `cicd-network`.
3. Environment variable global: `URL_REDEPLOY`, `URL_PROGRESS`, `DEPLOY_TOKEN`, `WEBSITE_ID`.
4. Buat job **Pipeline** dengan "Pipeline script from SCM" yang menunjuk repo ini.
5. Ambil tangkapan layar Stage View dan hasil Quality Gate untuk laporan.

`VITE_API_URL` produksi dibaca dari `.env.production` yang ada di repo (file `.env*` dikecualikan dari ZIP).

## Deploy online

Platform menerima ZIP dari Jenkins dan membangun aplikasinya. Pengaturan per aplikasi:

1. **Backend** (`backend-app.zip`, Node.js): build `npm install`, start `npm start`. Environment variable di platform (tidak ikut ZIP): `NODE_ENV=production`, `JWT_SECRET`, `CORS_ORIGIN` (URL frontend), `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `SEED_ADMIN_PASSWORD`, `SEED_CUSTOMER_PASSWORD`. `PORT` biasanya disediakan platform.
2. **Database permanen (Turso).** Data akun dan booking disimpan di Turso sehingga tidak hilang saat restart/redeploy. Panduan membuat database ada di `backend/README.md`.
3. **Frontend** (`frontend-app.zip`, statis): build `npm run build`, output `dist`. `VITE_API_URL` sudah ditanam lewat `.env.production` saat paket dibuat. Fallback SPA diatur di `vercel.json`.
4. Uji: buka `<url-backend>/api/health`, lalu buka frontend dan coba login, cari jadwal, booking.

### Alternatif: Vercel (dua project)

- **Backend:** buat project Vercel dengan Root Directory `backend`, Application Preset **Other**. Entry serverless ada di `backend/api/index.js` dan `backend/vercel.json`. Environment variable: `NODE_ENV=production`, `JWT_SECRET`, `CORS_ORIGIN` (URL frontend), `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `SEED_ADMIN_PASSWORD`, `SEED_CUSTOMER_PASSWORD`.
- **Frontend:** project Vercel dengan Root Directory `.` (root repo), preset Vite, `VITE_API_URL=https://<backend>.vercel.app/api`. Fallback SPA ada di `vercel.json`.

## Keputusan desain

- Token JWT disimpan di `sessionStorage` (hilang saat tab ditutup, tidak ada `v-html` untuk data pengguna). Cookie httpOnly lebih tahan XSS tetapi butuh perlindungan CSRF dan konfigurasi lintas domain, jadi tidak dipakai di proyek ini.
- Waktu keberangkatan disimpan sebagai ISO UTC; tampilan dan filter tanggal memakai WIB (UTC+7).
- Pembatalan booking berstatus `paid` tidak memodelkan pengembalian dana (di luar lingkup).
- Hash password memakai `scrypt` bawaan Node sehingga backend hanya butuh satu dependency (`@libsql/client`).

## Struktur

Monorepo: frontend berada di root repo (Jenkins, SonarQube, dan Vercel membaca
`package.json` langsung dari root), backend berada di folder `backend/` dengan
`package.json` sendiri.

```
.                       Frontend Vue 3 + Vite (berbasis fitur)
  src/
    features/
      admin/            api/, components/, pages/, adminConfigs.js
      auth/             api/, components/, pages/, states/
      bookings/         api/, components/, pages/, states/
      common/           components/ (AppHeader, Base*, AsyncState), pages/ (Home, NotFound), states/
      schedules/        api/, components/, pages/
      tickets/          api/, pages/
    helpers/            apiHelper (axios), errorHelper, formatHelper
    hooks/              useAsync, useCountdown, usePassengerForm
    App.vue, main.js, router.js, index.css, setupTests.js, test-utils.js
  public/               favicon.svg
  docs/                 Draft dokumen proyek dan skrip video demo
  index.html, vite.config.js, eslint.config.js, tailwind.config.js, postcss.config.js
  vercel.json, bunfig.toml, trivy.yaml, .npmrc, .prettierignore, .env.example, .env.production
  Jenkinsfile, sonar-project.properties
backend/                REST API (Node.js + Turso/libSQL)
  src/                  app.js, server.js, config.js, db.js, schema.js, seed.js,
                        security.js, validate.js, routes/, services/
  api/index.js          entry serverless Vercel
  test/                 tes alur API (auth, catalog, booking, admin)
```

Tes frontend (`*.test.js`) diletakkan di samping file yang diuji.
