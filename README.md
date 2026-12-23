# Sistem Monitoring Penyakit Hewan — BVET Lampung

MVP web berbahasa Indonesia untuk mencatat investigasi penyakit hewan dengan struktur formulir A–N, ringkasan epidemiologi, dan laporan baca-saja.

## Menjalankan aplikasi

Persyaratan: Node.js 20.9 atau lebih baru dan npm.

```powershell
npm install
npm run dev
```

Buka `http://localhost:3000`.

Pemeriksaan sebelum rilis:

```powershell
npm run lint
npx tsc --noEmit
npm test
npm run build
```

## Fitur MVP

- Dashboard dan daftar investigasi dengan filter status dan pencarian.
- Wizard formulir Bagian A–N, termasuk populasi per spesies dan tabel berulang untuk line listing, riwayat, pemeriksaan, spesimen, lalu lintas, tindakan, dan pengesahan.
- Penyimpanan draft dan data investigasi di database PostgreSQL (Supabase) via API `/api/investigations`.
- Kalkulasi morbiditas, mortalitas, CFR, estimasi R₀, dan simulasi SIR 30 hari.
- Rekomendasi jangka pendek dan panjang yang dibuat otomatis dari status kasus, jumlah kasus/kematian, hasil laboratorium, faktor risiko/pergerakan, vaksinasi, dan paparan manusia. Rekomendasi ditampilkan langsung di formulir dan laporan, bukan ditulis atau diterapkan manual.
- Validasi checklist sebelum laporan dapat disahkan, termasuk konsistensi jumlah hewan dan tanggal.
- Peringatan zoonosis, saran tindak lanjut awal, halaman laporan read-only bertoken, serta cetak/simpan PDF melalui dialog browser.
- Menu **Kirim laporan** di navigasi untuk mengirim tautan laporan tervalidasi ke satu atau beberapa alamat email, lengkap dengan pratinjau email, ringkasan epidemiologi opsional, dan status pengiriman.

## Batasan prototipe

Ini belum merupakan sistem produksi. Data investigasi disimpan di database PostgreSQL (Supabase) dan disinkronkan antar perangkat, tetapi belum dicadangkan. Login internal dengan role admin/petugas dan proteksi API sudah aktif; manajemen pengguna, audit log, unggah file ke object storage, peta, dan alur tanda tangan digital belum tersedia. Link laporan read-only berbasis token dapat dibuka di perangkat mana pun selama masa berlaku dan belum dicabut. Jangan gunakan data pribadi/sensitif atau membagikan tautan sebagai laporan resmi.

Drizzle ORM, driver `postgres.js`, konfigurasi, skema PostgreSQL, API `/api/investigations`, dan penyimpanan formulir ke Supabase sudah aktif.

## Supabase PostgreSQL + Drizzle

`DATABASE_URL` disimpan di `.env.local` (file ini diabaikan Git). Ambil dari dashboard Supabase: **Connect** → connection string.

- **Untuk aplikasi (termasuk Vercel):** gunakan **Transaction pooler** (host `...pooler.supabase.com`, port `6543`) sebagai `DATABASE_URL`. Driver sudah disetel `prepare: false` agar kompatibel dengan pooler.
- **Untuk migrasi/seed/studio:** gunakan **Session pooler** atau koneksi langsung (port `5432`) sebagai `DIRECT_URL`; jika `DIRECT_URL` kosong, migrasi memakai `DATABASE_URL`.

```powershell
npm run db:generate # buat file migrasi lokal dari skema
npm run db:migrate  # terapkan migrasi ke Supabase
npm run db:studio   # buka Drizzle Studio
```

`db:generate` hanya menghasilkan SQL lokal. `db:migrate` mengubah database Supabase; jalankan setelah meninjau migrasi di folder `drizzle/`. Migrasi belum dijalankan otomatis. Jangan commit atau bagikan connection string. Laporan cetak menggunakan fitur print browser, bukan PDF server-side. Estimasi R₀/SIR bersifat ilustratif dan bukan diagnosis atau prediksi resmi.

Untuk memindahkan data dari database lama, isi `SOURCE_DATABASE_URL` (database lama) di `.env.local` lalu jalankan `npm run db:copy` (skrip melewati baris yang sudah ada, urutan mengikuti foreign key).

Rekomendasi otomatis merupakan alat bantu keputusan berbasis data yang diisi; hasilnya harus ditinjau dokter hewan atau otoritas terkait dan bukan diagnosis atau instruksi untuk menjalankan tindakan tanpa pengawasan.

## Email laporan

Ada dua jalur pengiriman. Sistem memprioritaskan **SMTP** jika `SMTP_USER` dan `SMTP_PASS` tersedia, lalu memakai **Resend** jika `RESEND_API_KEY` tersedia. Tanpa keduanya, halaman Kirim laporan tetap berfungsi dengan tautan read-only dan tombol buka aplikasi email (mailto).

Email laporan dapat disertai **lampiran PDF** yang dibuat di server (`pdf-lib`) sehingga penerima langsung memiliki dokumen tanpa perlu membuka tautan. Lampiran dapat dimatikan lewat sakelar "Lampirkan laporan PDF" di halaman Kirim laporan. Batas ukuran lampiran mengikuti penyedia email (Mailjet ±15 MB per email).

### Opsi gratis tanpa domain: Gmail SMTP

Gunakan akun Gmail dinas (mis. `bvetlampung@gmail.com`) dan **App Password**, bukan kata sandi biasa. Aktifkan verifikasi 2 langkah di Akun Google, lalu buat App Password di halaman keamanan Google.

```powershell
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=bvetlampung@gmail.com
SMTP_PASS=app-password-16-karakter
SMTP_FROM="BVET Lampung <bvetlampung@gmail.com>"
# Opsional
REPORT_EMAIL_REPLY_TO=surveilans@domain-anda.go.id
```

Dengan SMTP, email dapat dikirim ke penerima mana pun tanpa memiliki atau memverifikasi domain. Kuota mengikuti batas harian Gmail.

### Opsi gratis tanpa domain: Mailjet

Mailjet memberi kuota gratis sekitar 6.000 email/bulan (200/hari) dan tidak memerlukan domain sendiri. Cukup verifikasi satu alamat pengirim.

```powershell
SMTP_HOST=in-v3.mailjet.com
SMTP_PORT=587
SMTP_USER=api-key-mailjet
SMTP_PASS=secret-key-mailjet
SMTP_FROM="BVET Lampung <email-yang-diverifikasi@gmail.com>"
```

Di Mailjet, buka **Senders** lalu tambahkan dan verifikasi alamat pengirim (tanpa perlu domain). **API Key** dan **Secret Key** ada di menu **API Keys**. Pastikan `SMTP_FROM` memakai alamat yang sudah diverifikasi, jika tidak pengiriman akan ditolak.

### Opsi Resend

Pengiriman email memakai [Resend](https://resend.com) melalui `POST https://api.resend.com/emails`. Tambahkan konfigurasi berikut di `.env.local`:

```powershell
RESEND_API_KEY=re_xxxxxxxx
REPORT_EMAIL_FROM="BVET Lampung <laporan@domain-anda.go.id>"
# Opsional
REPORT_EMAIL_REPLY_TO=surveilans@domain-anda.go.id
NEXT_PUBLIC_APP_URL=https://domain-aplikasi-anda
```

Domain pengirim harus sudah diverifikasi di Resend. Tanpa `RESEND_API_KEY`, halaman Kirim laporan tetap berfungsi: tautan read-only dibuat otomatis dan pengguna dapat membuka aplikasi email (mailto) atau menyalin tautan secara manual. Jangan gunakan alamat pengirim bawaan `onboarding@resend.dev` untuk produksi.

Untuk tautan laporan yang dapat dibuka penerima di perangkat lain, atur `NEXT_PUBLIC_APP_URL` ke alamat publik aplikasi (bukan `localhost`).

## Login admin pertama

Setelah migrasi berhasil, atur `ADMIN_EMAIL`, `ADMIN_PASSWORD`, dan opsional `ADMIN_NAME` di `.env.local`, lalu jalankan `npm run db:seed-admin` satu kali. Hapus `ADMIN_PASSWORD` dari `.env.local` setelah akun berhasil dibuat. Login melalui `/login`; kata sandi awal wajib diganti dengan kata sandi baru minimal 12 karakter.

## Deploy ke Vercel

Aplikasi sudah siap untuk Vercel: Next.js, driver `postgres.js` yang kompatibel serverless, dan tidak ada penulisan ke filesystem. `vercel.json` mengatur region fungsi ke `dub1` (AWS `eu-west-1`) agar dekat dengan database Supabase; sesuaikan nilai `regions` jika database Anda berada di region lain.

### 1. Siapkan database Supabase

1. Buat project di [supabase.com](https://supabase.com), lalu buka **Connect** dan salin connection string PostgreSQL.
   - Untuk aplikasi/Vercel: **Transaction pooler** (port `6543`).
   - Untuk migrasi: **Session pooler** atau direct connection (port `5432`).
2. Di komputer lokal, isi `DATABASE_URL` (port `6543`) dan `DIRECT_URL` (port `5432`) di `.env.local`, lalu terapkan migrasi:
   ```powershell
   npm run db:migrate
   ```
3. Buat akun admin pertama (set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, opsional `ADMIN_NAME` di `.env.local`):
   ```powershell
   npm run db:seed-admin
   ```
   Setelah berhasil, hapus `ADMIN_PASSWORD` dari `.env.local`.
4. Jika punya data lama, pindahkan dengan `pg_dump` dari database lama lalu `psql` ke Supabase.

Jangan menjalankan migrasi/seed otomatis saat build Vercel: build bisa berjalan berkali-kali (preview + production) dan tidak boleh mengubah database.

### 2. Import repository ke Vercel

1. Push repository ini ke GitHub/GitLab/Bitbucket.
2. Buka [vercel.com/new](https://vercel.com/new), pilih repository tersebut.
3. Framework preset terdeteksi **Next.js**. Biarkan build command `npm run build` dan output default.
4. Root directory: biarkan default.

`package.json` sudah menetapkan `engines.node >= 20.9.0`, jadi Vercel memakai Node.js versi yang didukung.

### 3. Isi Environment Variables

Di **Project → Settings → Environment Variables**, tambahkan variabel berikut untuk environment **Production** dan **Preview**:

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Ya | Connection string Supabase (Transaction pooler, port `6543`) |
| `AUTH_SECRET` | Ya | Rahasia Auth.js, buat dengan `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `NEXT_PUBLIC_APP_URL` | Ya | URL publik aplikasi, mis. `https://nama-proyek.vercel.app` (bukan `localhost`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Tidak | Untuk kirim email laporan (lihat bagian Email laporan) |
| `RESEND_API_KEY`, `REPORT_EMAIL_FROM` | Tidak | Alternatif pengiriman email lewat Resend |
| `REPORT_EMAIL_REPLY_TO` | Tidak | Alamat balasan email laporan |

`AUTH_TRUST_HOST` tidak perlu diisi di Vercel (sudah otomatis). `ADMIN_EMAIL`/`ADMIN_PASSWORD` tidak perlu diisi di Vercel karena seed admin dijalankan dari lokal.

#### Import cepat dari `.env.vercel`

File `.env.vercel` berisi variabel dari `.env.local` Anda (tanpa `ADMIN_*`) dan bisa langsung diimpor ke Vercel:

1. Di Vercel buka **Project → Settings → Environment Variables**, pilih **Import .env**.
2. Pilih file `.env.vercel` dari folder proyek, centang **Production** dan **Preview**, lalu impor.
3. Setelah deploy pertama, isi `NEXT_PUBLIC_APP_URL` dengan domain Vercel Anda lalu **Redeploy** (opsional: jika kosong, tautan laporan memakai domain request yang tetap benar di Vercel).

File ini berisi rahasia dan sudah diabaikan Git (`.gitignore`). Jangan di-commit atau dibagikan, dan perbarui isinya jika `.env.local` berubah.

`NEXT_PUBLIC_APP_URL` ikut disematkan saat build. Jika baru diubah, lakukan **Redeploy** agar tautan laporan di email benar.

### 4. Deploy

Klik **Deploy**. Setelah selesai:

1. Salin domain hasil deploy ke `NEXT_PUBLIC_APP_URL` (jika belum), lalu **Redeploy**.
2. Buka `https://domain-anda/login` dan masuk dengan akun admin hasil seed.
3. Ganti kata sandi awal saat diminta.

### Jika terjadi error

- **`MissingSecret` / login gagal** → `AUTH_SECRET` belum diisi di Vercel, lalu redeploy.
- **`DATABASE_URL is missing`** → variabel belum diisi atau belum di-redeploy setelah diisi.
- **Tautan laporan mengarah ke localhost** → `NEXT_PUBLIC_APP_URL` salah/kosong; perbaiki lalu redeploy.
- **Email gagal terkirim** → `SMTP_FROM`/`REPORT_EMAIL_FROM` harus alamat yang sudah diverifikasi di penyedia email; untuk Gmail gunakan App Password.
- **Tabel tidak ditemukan** → migrasi belum dijalankan ke database Supabase yang dipakai Vercel (`npm run db:migrate`).

## Struktur utama

- `src/app/page.tsx` — halaman depan yang selalu mengarahkan ke `/login`.
- `src/app/dashboard/page.tsx` — dashboard setelah login.
- `src/app/investigasi/` — daftar, formulir, dan detail investigasi.
- `src/app/laporan/[token]/page.tsx` — laporan eksternal read-only.
- `src/app/kirim-laporan/page.tsx` — komposer email laporan dengan pratinjau.
- `src/app/api/reports/send/route.ts` — pembuatan tautan read-only, PDF, dan pengiriman email.
- `src/lib/report-pdf.ts` — penyusun dokumen PDF laporan (A4, multi-halaman dengan header tabel berulang).
- `src/lib/report-email.ts` — template email HTML dan teks.
- `src/lib/investigations.ts` — skema formulir, validasi, dan kalkulasi epidemiologi.
- `src/db/schema.ts` — skema Drizzle untuk pengguna, investigasi, baris formulir, kalkulasi, dan token laporan.
- `drizzle/` — migrasi SQL yang dihasilkan Drizzle Kit.

