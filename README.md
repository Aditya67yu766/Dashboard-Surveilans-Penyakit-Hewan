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
- Penyimpanan draft dan data investigasi di database PostgreSQL (Neon) via API `/api/investigations`.
- Kalkulasi morbiditas, mortalitas, CFR, estimasi R₀, dan simulasi SIR 30 hari.
- Rekomendasi jangka pendek dan panjang yang dibuat otomatis dari status kasus, jumlah kasus/kematian, hasil laboratorium, faktor risiko/pergerakan, vaksinasi, dan paparan manusia. Rekomendasi ditampilkan langsung di formulir dan laporan, bukan ditulis atau diterapkan manual.
- Validasi checklist sebelum laporan dapat disahkan, termasuk konsistensi jumlah hewan dan tanggal.
- Peringatan zoonosis, saran tindak lanjut awal, halaman laporan read-only bertoken, serta cetak/simpan PDF melalui dialog browser.

## Batasan prototipe

Ini belum merupakan sistem produksi. Data investigasi disimpan di database PostgreSQL (Neon) dan disinkronkan antar perangkat, tetapi belum dicadangkan. Login internal dengan role admin/petugas dan proteksi API sudah aktif; manajemen pengguna, audit log, unggah file ke object storage, peta, dan alur tanda tangan digital belum tersedia. Link laporan read-only berbasis token dapat dibuka di perangkat mana pun selama masa berlaku dan belum dicabut. Jangan gunakan data pribadi/sensitif atau membagikan tautan sebagai laporan resmi.

Drizzle ORM, driver Neon, konfigurasi, skema PostgreSQL, API `/api/investigations`, dan penyimpanan formulir ke Neon sudah aktif.

## Neon PostgreSQL + Drizzle

`DATABASE_URL` disimpan di `.env.local` (file ini diabaikan Git). Perintah Drizzle:

```powershell
npm run db:generate # buat file migrasi lokal dari skema
npm run db:migrate  # terapkan migrasi ke Neon
npm run db:studio   # buka Drizzle Studio
```

`db:generate` hanya menghasilkan SQL lokal. `db:migrate` mengubah database Neon; jalankan setelah meninjau migrasi di folder `drizzle/`. Migrasi belum dijalankan otomatis. Jangan commit atau bagikan connection string. Laporan cetak menggunakan fitur print browser, bukan PDF server-side. Estimasi R₀/SIR bersifat ilustratif dan bukan diagnosis atau prediksi resmi.

Rekomendasi otomatis merupakan alat bantu keputusan berbasis data yang diisi; hasilnya harus ditinjau dokter hewan atau otoritas terkait dan bukan diagnosis atau instruksi untuk menjalankan tindakan tanpa pengawasan.

## Login admin pertama

Setelah migrasi berhasil, atur `ADMIN_EMAIL`, `ADMIN_PASSWORD`, dan opsional `ADMIN_NAME` di `.env.local`, lalu jalankan `npm run db:seed-admin` satu kali. Hapus `ADMIN_PASSWORD` dari `.env.local` setelah akun berhasil dibuat. Login melalui `/login`; kata sandi awal wajib diganti dengan kata sandi baru minimal 12 karakter.

## Struktur utama

- `src/app/page.tsx` — dashboard.
- `src/app/investigasi/` — daftar, formulir, dan detail investigasi.
- `src/app/laporan/[token]/page.tsx` — laporan eksternal read-only.
- `src/lib/investigations.ts` — skema formulir, validasi, dan kalkulasi epidemiologi.
- `src/db/schema.ts` — skema Drizzle untuk pengguna, investigasi, baris formulir, kalkulasi, dan token laporan.
- `drizzle/` — migrasi SQL yang dihasilkan Drizzle Kit.

