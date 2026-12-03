export type FieldValue = string | number | boolean | string[];
export type FormRow = Record<string, string>;
export type FieldType =
  | "text"
  | "textarea"
  | "date"
  | "datetime-local"
  | "number"
  | "select"
  | "multiselect"
  | "boolean";

export type FieldDefinition = {
  key: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  options?: string[];
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
};

export type TableDefinition = {
  key: string;
  title: string;
  columns: { key: string; label: string; type?: "number" | "date" | "select"; options?: string[] }[];
};

export type FormSection = {
  id: string;
  title: string;
  subtitle: string;
  fields: FieldDefinition[];
  tables?: TableDefinition[];
};

const field = (
  key: string,
  label: string,
  type: FieldType = "text",
  extra: Partial<FieldDefinition> = {},
): FieldDefinition => ({ key, label, type, ...extra });

const options = (...values: string[]) => values;

export const animalSpecies = options(
  "sapi",
  "kerbau",
  "kambing",
  "domba",
  "babi",
  "ayam",
  "itik",
  "anjing",
  "kucing",
  "lain",
);

export const zoonoticDiseases = ["ANTRAX", "ANTHRAX", "BRUC", "BRUCELLOSIS", "RABIES", "AI_H5N1", "H5N1"];

export const clinicalSigns = [
  "Demam",
  "Lesu / depresi",
  "Tidak mau makan",
  "Kurus / turun berat badan",
  "Dehidrasi",
  "Produksi susu / telur turun",
  "Mati mendadak",
  "Kelenjar limfe membesar",
  "Diare",
  "Diare berdarah",
  "Kembung",
  "Konstipasi",
  "Muntah",
  "Air liur berlebih",
  "Lesi mulut / lidah",
  "Ikterus",
  "Batuk",
  "Bersin",
  "Sesak napas",
  "Leleran hidung",
  "Leleran mata",
  "Ngorok",
  "Gemetar",
  "Lumpuh",
  "Leher terpuntir",
  "Berputar",
  "Agresif / perilaku berubah",
  "Kejang",
  "Tidak seimbang",
  "Buta",
  "Lepuh / erosi",
  "Benjolan / nodul",
  "Keropeng",
  "Rontok bulu",
  "Gatal",
  "Pincang",
  "Lesi tapak / kuku",
  "Bengkak bawah rahang",
  "Kulit kebiruan",
  "Keguguran",
  "Plasenta tertahan",
  "Radang rahim",
  "Radang ambing",
  "Mandul",
  "Lahir mati",
  "Anak lemah",
  "Jengger / pial pucat atau biru",
  "Perdarahan kaki",
  "Kepala bengkak",
  "Telur abnormal",
];

export const formSections: FormSection[] = [
  {
    id: "A",
    title: "Identitas investigasi",
    subtitle: "Informasi awal, pelapor, dan tim investigasi.",
    fields: [
      field("sumber_informasi", "Sumber informasi", "multiselect", {
        required: true,
        options: options("Laporan peternak", "Laporan petugas", "Surveilans", "Hasil lab", "Media", "Lainnya"),
      }),
      field("tgl_laporan_diterima", "Tanggal laporan diterima", "datetime-local", { required: true }),
      field("nama_pelapor", "Nama pelapor", "text", { required: true }),
      field("kontak_pelapor", "Kontak pelapor", "text", { required: true }),
      field("tgl_investigasi_mulai", "Tanggal investigasi mulai", "datetime-local", { required: true }),
      field("jenis_investigasi", "Jenis investigasi", "select", {
        required: true,
        options: options("tunggal", "klaster", "penelusuran", "tindak_lanjut_lab"),
      }),
      field("penyakit_dicurigai_awal", "Penyakit yang dicurigai", "text", { required: true, placeholder: "cth. Avian influenza, Newcastle, keracunan rodentisida" }),
      field("ketua_tim_nama", "Ketua tim", "text", { required: true }),
      field("ketua_tim_instansi", "Instansi ketua tim", "text", { required: true }),
      field("ketua_tim_jabatan", "Jabatan ketua tim"),
      field("ketua_tim_kontak", "Kontak ketua tim"),
    ],
    tables: [
      {
        key: "anggota_tim",
        title: "Anggota tim",
        columns: [
          { key: "nama", label: "Nama" },
          { key: "instansi", label: "Instansi" },
          { key: "jabatan", label: "Jabatan" },
        ],
      },
    ],
  },
  {
    id: "B",
    title: "Lokasi kejadian",
    subtitle: "Lokasi, koordinat, dan kondisi lingkungan.",
    fields: [
      field("provinsi", "Provinsi", "text", { required: true }),
      field("kabupaten", "Kabupaten", "text", { required: true }),
      field("kecamatan", "Kecamatan", "text", { required: true }),
      field("desa", "Desa", "text", { required: true }),
      field("alamat_lengkap", "Alamat lengkap", "textarea"),
      field("koordinat_lat", "Latitude", "number", { min: -90, max: 90, step: 0.000001 }),
      field("koordinat_lng", "Longitude", "number", { min: 90, max: 141, step: 0.000001 }),
      field("tipe_lokasi", "Tipe lokasi", "multiselect", {
        required: true,
        options: options("Kandang rakyat", "Peternakan komersial", "Penggembalaan", "Pasar hewan", "RPH/RPU", "Pengepul", "Konservasi", "Lain"),
      }),
      field("kondisi_lingkungan", "Kondisi lingkungan", "multiselect", {
        options: options("Sawah", "Rawa", "Sungai", "Hutan", "Permukiman padat", "Dataran tinggi"),
      }),
      field("cuaca_2minggu", "Cuaca dua minggu terakhir", "textarea"),
      field("jarak_permukiman_m", "Jarak permukiman (m)", "number", { min: 0 }),
      field("jarak_sumber_air_m", "Jarak sumber air (m)", "number", { min: 0 }),
      field("jarak_kasus_terdekat_m", "Jarak kasus terdekat (m)", "number", { min: 0 }),
    ],
  },
  {
    id: "C",
    title: "Pemilik & peternakan",
    subtitle: "Data pemilik, usaha, dan praktik pemeliharaan.",
    fields: [
      field("pemilik_nama", "Nama pemilik", "text", { required: true }),
      field("pemilik_kontak", "Kontak pemilik", "text", { required: true }),
      field("pengelola_nama", "Nama pengelola"),
      field("tipe_usaha", "Tipe usaha", "select", { required: true, options: options("rakyat", "kelompok", "komersial", "pedagang") }),
      field("sistem_pemeliharaan", "Sistem pemeliharaan", "select", {
        required: true,
        options: options("intensif", "semi_intensif", "ekstensif", "campuran"),
      }),
      field("lama_beternak_tahun", "Lama beternak (tahun)", "number", { min: 0, step: 0.1 }),
      field("biosekuriti", "Praktik biosekuriti", "multiselect", {
        options: options("Pagar", "Desinfeksi", "Kandang isolasi", "Ganti pakaian", "Pembuangan bangkai aman", "Tidak ada"),
      }),
      field("sumber_pakan", "Sumber pakan", "textarea"),
      field("sumber_air", "Sumber air"),
      field("pengelolaan_limbah", "Pengelolaan limbah", "textarea"),
      field("petugas_keswan", "Petugas kesehatan hewan"),
    ],
  },
  {
    id: "D",
    title: "Populasi & kasus",
    subtitle: "Jumlah ternak, kronologi, dan kalkulasi epidemiologi otomatis.",
    fields: [
      field("tgl_hewan_pertama_sakit", "Tanggal hewan pertama sakit", "date", { required: true }),
      field("id_hewan_pertama_sakit", "ID hewan pertama sakit"),
      field("tgl_hewan_pertama_mati", "Tanggal hewan pertama mati", "date"),
      field("tgl_kasus_terakhir", "Tanggal kasus terakhir", "date"),
      field("pola_penyebaran", "Pola penyebaran", "select", {
        required: true,
        options: options("satu_kandang", "antar_kandang", "antar_peternakan", "antar_desa"),
      }),
    ],
    tables: [
      {
        key: "populasi",
        title: "Populasi per spesies",
        columns: [
          { key: "spesies", label: "Spesies", type: "select", options: animalSpecies },
          { key: "spesies_lain", label: "Spesies lain" },
          { key: "populasi_berisiko", label: "Populasi berisiko", type: "number" },
          { key: "jml_sakit", label: "Sakit", type: "number" },
          { key: "jml_mati", label: "Mati", type: "number" },
          { key: "jml_dipotong_paksa", label: "Dipotong paksa", type: "number" },
          { key: "jml_sehat_saat_ini", label: "Sehat saat ini", type: "number" },
        ],
      },
      {
        key: "line_listing",
        title: "Lampiran 1 · Line listing",
        columns: [
          { key: "id_hewan", label: "ID hewan" },
          { key: "spesies", label: "Spesies" },
          { key: "umur", label: "Umur" },
          { key: "jenis_kelamin", label: "Kelamin", type: "select", options: options("J", "B") },
          { key: "desa_lokasi", label: "Desa" },
          { key: "tgl_sakit", label: "Tanggal sakit", type: "date" },
          { key: "tgl_mati_sembuh", label: "Tanggal mati/sembuh", type: "date" },
          { key: "status", label: "Status", type: "select", options: options("sakit", "mati", "sembuh", "sehat") },
          { key: "divaksin", label: "Divaksin?", type: "select", options: options("Ya", "Tidak") },
          { key: "hasil_lab", label: "Hasil lab" },
        ],
      },
    ],
  },
  {
    id: "E",
    title: "Riwayat penyakit & tindakan",
    subtitle: "Perkembangan kasus, pengobatan, dan vaksinasi sebelumnya.",
    fields: [
      field("penyakit_serupa_12bln", "Penyakit serupa 12 bulan terakhir?", "boolean"),
      field("penyakit_serupa_12bln_detail", "Rincian penyakit serupa 12 bulan terakhir", "textarea"),
      field("penyakit_serupa_sekitar", "Penyakit serupa di sekitar?", "boolean"),
      field("penyakit_serupa_sekitar_detail", "Rincian kasus sekitar", "textarea"),
    ],
    tables: [
      { key: "timeline", title: "Perkembangan kasus", columns: [{ key: "tgl", label: "Tanggal", type: "date" }, { key: "kejadian", label: "Kejadian" }] },
      {
        key: "pengobatan",
        title: "Pengobatan sebelum investigasi",
        columns: [
          { key: "jenis_obat", label: "Jenis obat" },
          { key: "dosis_cara", label: "Dosis / cara" },
          { key: "tgl_pemberian", label: "Tanggal", type: "date" },
          { key: "diberikan_oleh", label: "Diberikan oleh" },
          { key: "hasil", label: "Hasil" },
        ],
      },
      {
        key: "vaksinasi",
        title: "Riwayat vaksinasi & obat cacing",
        columns: [
          { key: "jenis_vaksin", label: "Jenis vaksin" },
          { key: "tgl_vaksinasi", label: "Tanggal", type: "date" },
          { key: "batch_produsen", label: "Batch / produsen" },
          { key: "jml_hewan", label: "Jumlah hewan", type: "number" },
          { key: "cakupan_pct", label: "Cakupan (%)", type: "number" },
        ],
      },
    ],
  },
  {
    id: "F",
    title: "Tanda klinis",
    subtitle: "Pilih tanda klinis yang ditemukan dan lengkapi temuan dominan.",
    fields: [
      field("tanda_klinis", "Tanda klinis yang ditemukan", "multiselect", { required: true, options: clinicalSigns }),
      field("jml_hewan_tanda_dominan", "Jumlah hewan dengan tanda dominan", "number", { min: 0 }),
      field("tanda_paling_menonjol", "Tanda paling menonjol", "text", { required: true }),
      field("tanda_klinis_lainnya", "Tanda klinis lainnya", "textarea"),
    ],
  },
  {
    id: "G",
    title: "Pemeriksaan fisik",
    subtitle: "Temuan pemeriksaan fisik hewan sampel.",
    fields: [
      field("ringkasan_pemeriksaan_fisik", "Catatan pemeriksaan fisik", "textarea"),
    ],
    tables: [
      {
        key: "pemeriksaan_fisik",
        title: "Hewan sampel",
        columns: [
          { key: "id_hewan", label: "ID hewan" },
          { key: "spesies_ras", label: "Spesies / ras" },
          { key: "umur", label: "Umur" },
          { key: "jenis_kelamin", label: "Kelamin", type: "select", options: options("J", "B") },
          { key: "bcs", label: "BCS", type: "number" },
          { key: "suhu_c", label: "Suhu °C", type: "number" },
          { key: "denyut_nadi", label: "Nadi / menit", type: "number" },
          { key: "frek_napas", label: "Napas / menit", type: "number" },
          { key: "temuan_utama", label: "Temuan utama" },
        ],
      },
    ],
  },
  {
    id: "H",
    title: "Nekropsi",
    subtitle: "Catat kondisi bangkai dan temuan pemeriksaan organ.",
    fields: [
      field("nekropsi_jumlah", "Jumlah bangkai diperiksa", "number", { min: 0 }),
      field("nekropsi_kondisi", "Kondisi bangkai", "select", { options: options("segar", "mulai_membusuk", "busuk") }),
      ...[
        ["nekropsi_kulit", "Kulit"],
        ["nekropsi_mulut", "Mulut"],
        ["nekropsi_napas", "Saluran pernapasan"],
        ["nekropsi_jantung", "Jantung"],
        ["nekropsi_hati", "Hati"],
        ["nekropsi_limpa", "Limpa"],
        ["nekropsi_ginjal", "Ginjal"],
        ["nekropsi_lambung_usus", "Lambung / usus"],
        ["nekropsi_kelenjar_limfe", "Kelenjar limfe"],
        ["nekropsi_otak", "Otak"],
        ["nekropsi_reproduksi", "Organ reproduksi"],
        ["nekropsi_lainnya", "Temuan lainnya"],
      ].map(([key, label]) => field(key, label, "textarea")),
    ],
  },
  {
    id: "I",
    title: "Spesimen & uji laboratorium",
    subtitle: "Data pengambilan, pengiriman, dan hasil pemeriksaan sampel.",
    fields: [
      field("uji_cepat_lapangan", "Uji cepat lapangan", "textarea"),
      field("lab_tujuan", "Laboratorium tujuan"),
      field("tgl_kirim_sampel", "Tanggal kirim sampel", "datetime-local"),
      field("cara_kirim", "Cara pengiriman"),
      field("kondisi_sampel_diterima", "Kondisi sampel saat diterima", "textarea"),
    ],
    tables: [
      {
        key: "spesimen",
        title: "Daftar spesimen",
        columns: [
          { key: "kode_sampel", label: "Kode sampel" },
          { key: "asal_hewan", label: "Asal hewan" },
          { key: "jenis_spesimen", label: "Jenis spesimen" },
          { key: "jumlah", label: "Jumlah", type: "number" },
          { key: "media_pengawet", label: "Media / pengawet" },
          { key: "uji_diminta", label: "Uji diminta" },
          { key: "suhu_kirim", label: "Suhu kirim", type: "select", options: options("ambient", "dingin_2_8C", "beku_min20C") },
        ],
      },
    ],
  },
  {
    id: "J",
    title: "Investigasi epidemiologi",
    subtitle: "Lalu lintas, faktor risiko, dan peternakan di sekitar lokasi.",
    fields: [
      field("faktor_risiko", "Faktor risiko", "multiselect", {
        options: options(
          "Hewan baru dibeli",
          "Hewan dari pasar",
          "Umbaran / padang bersama",
          "Pejantan / IB bersama",
          "Pakan baru / hijauan tergenang",
          "Sumber air bersama",
          "Kunjungan pedagang / petugas",
          "Kendaraan lintas peternakan",
          "Peralatan bersama",
          "Hewan liar / unggas liar",
          "Vektor nyamuk / lalat / caplak",
          "Bangkai tidak dikubur",
          "Banjir / cuaca ekstrem",
          "Stres angkut / kandang padat",
          "Vaksinasi tidak lengkap",
        ),
      }),
      field("faktor_lain", "Faktor risiko lainnya", "textarea"),
      field("dugaan_sumber_penularan", "Dugaan sumber penularan", "textarea"),
    ],
    tables: [
      {
        key: "lalu_lintas",
        title: "Lalu lintas hewan, produk, dan orang (21 hari)",
        columns: [
          { key: "tgl", label: "Tanggal", type: "date" },
          { key: "arah", label: "Arah", type: "select", options: options("masuk", "keluar") },
          { key: "jenis_jumlah", label: "Jenis / jumlah" },
          { key: "asal_tujuan", label: "Asal / tujuan" },
          { key: "keterangan", label: "Keterangan" },
        ],
      },
      {
        key: "peternakan_sekitar",
        title: "Peternakan sekitar (radius 1 km)",
        columns: [
          { key: "pemilik_lokasi", label: "Pemilik / lokasi" },
          { key: "jarak_m", label: "Jarak (m)", type: "number" },
          { key: "spesies", label: "Spesies" },
          { key: "populasi", label: "Populasi", type: "number" },
          { key: "ada_hewan_sakit", label: "Ada hewan sakit?", type: "select", options: options("Ya", "Tidak") },
        ],
      },
    ],
  },
  {
    id: "K",
    title: "Zoonosis & kesehatan masyarakat",
    subtitle: "Paparan manusia dan tindak lanjut kesehatan masyarakat.",
    fields: [
      field("zoonosis_kontak_orang", "Jumlah orang kontak", "number", { min: 0 }),
      field("zoonosis_orang_bergejala", "Orang bergejala", "textarea"),
      field("zoonosis_produk_dijual", "Produk hewan dijual?", "boolean"),
      field("zoonosis_produk_detail", "Rincian produk yang dijual", "textarea"),
      field("zoonosis_apd", "APD digunakan", "multiselect", { options: options("Sarung tangan", "Masker", "Sepatu boot", "Tidak ada") }),
      field("zoonosis_lapor_dinkes", "Dilaporkan ke Dinkes?", "boolean"),
      field("zoonosis_lapor_tgl", "Tanggal laporan Dinkes", "date"),
      field("zoonosis_tindak_lanjut", "Tindak lanjut kesehatan masyarakat", "textarea"),
    ],
  },
  {
    id: "L",
    title: "Diagnosis & status kasus",
    subtitle: "Tetapkan diagnosis kerja, definisi kasus, dan status.",
    fields: [
      field("diagnosis_kerja", "Diagnosis kerja", "text", { required: true }),
      field("diagnosis_banding", "Diagnosis banding (pisahkan dengan koma)", "text"),
      field("dasar_penetapan", "Dasar penetapan", "multiselect", {
        required: true,
        options: options("Klinis", "Epidemiologi", "Patologi / nekropsi", "Laboratorium"),
      }),
      field("definisi_kasus", "Definisi kasus", "textarea", { required: true }),
      field("hasil_lab", "Ringkasan hasil laboratorium", "textarea"),
      field("status_kasus", "Status kasus", "select", { required: true, options: options("suspek", "probable", "terkonfirmasi", "bukan_kasus") }),
    ],
  },
  {
    id: "M",
    title: "Pengendalian & rekomendasi",
    subtitle: "Tindakan pengendalian dan rekomendasi tindak lanjut.",
    fields: [
      field("tindakan", "Tindakan yang dilakukan", "multiselect", {
        required: true,
        options: options(
          "Isolasi hewan sakit",
          "Pembatasan lalu lintas",
          "Pengawasan / penutupan pasar",
          "Pengobatan / terapi suportif",
          "Vaksinasi darurat",
          "Desinfeksi kandang",
          "Penguburan / pembakaran bangkai",
          "Depopulasi / pemotongan bersyarat",
          "Penelusuran sampel lanjutan",
          "Penyuluhan peternak",
          "Lainnya",
        ),
      }),
      field("pemberitahuan_kepada", "Pemberitahuan kepada", "multiselect", {
        options: options("Dinas kabupaten/kota", "Dinas provinsi", "Balai Veteriner", "Dinas Kesehatan", "Lainnya"),
      }),
      field("tgl_pemberitahuan", "Tanggal pemberitahuan", "date"),
      field("dilaporkan_sisinfo", "Dilaporkan ke SISINFO?", "boolean"),
      field("no_laporan_sisinfo", "Nomor laporan SISINFO"),
    ],
    tables: [
      {
        key: "tindakan_detail",
        title: "Rincian tindakan pengendalian",
        columns: [
          { key: "nama", label: "Nama tindakan" },
          { key: "dilakukan", label: "Dilakukan?", type: "select", options: options("Ya", "Tidak") },
          { key: "tgl", label: "Tanggal", type: "date" },
          { key: "keterangan", label: "Keterangan" },
        ],
      },
    ],
  },
  {
    id: "N",
    title: "Pengesahan",
    subtitle: "Penanda tangan dan pengesahan laporan oleh petugas berwenang.",
    fields: [],
    tables: [
      {
        key: "pengesahan",
        title: "Penanda tangan",
        columns: [
          { key: "peran", label: "Peran", type: "select", options: options("ketua_tim", "anggota", "pemilik", "saksi", "mengetahui") },
          { key: "nama", label: "Nama" },
          { key: "jabatan", label: "Jabatan" },
          { key: "instansi", label: "Instansi" },
          { key: "tgl", label: "Tanggal", type: "date" },
        ],
      },
    ],
  },
  {
    id: "lampiran",
    title: "Lampiran & parameter",
    subtitle: "Lampiran dokumentasi dan parameter untuk estimasi epidemiologi.",
    fields: [
      field("pembahasan", "Pembahasan petugas", "textarea"),
      field("inkubasi_min_hari", "Inkubasi minimum (hari)", "number", { min: 0, step: 0.1 }),
      field("inkubasi_max_hari", "Inkubasi maksimum (hari)", "number", { min: 0, step: 0.1 }),
      field("infectious_period_hari", "Periode infeksius (hari)", "number", { min: 0.1, step: 0.1 }),
      field("contact_rate", "Laju kontak per hewan / hari", "number", { min: 0, step: 0.1 }),
      field("prob_transmisi", "Probabilitas transmisi", "number", { min: 0, max: 1, step: 0.01 }),
      field("lampiran_catatan", "Keterangan lampiran foto / sketsa", "textarea"),
    ],
  },
];

export type IncubationPeriod = {
  minDays: number;
  maxDays: number;
  source: "form" | "woah";
  disease: string;
};

export type ExposureWindow = {
  from: string;
  to: string;
};

export function getIncubationPeriod(
  diseases: string[],
  minValue?: FieldValue,
  maxValue?: FieldValue,
): IncubationPeriod | null {
  const minDays = numericField(minValue);
  const maxDays = numericField(maxValue);
  if (minDays !== null || maxDays !== null) {
    if (minDays === null || maxDays === null) return null;
    return {
      minDays: Math.min(minDays, maxDays),
      maxDays: Math.max(minDays, maxDays),
      source: "form",
      disease: "Parameter formulir",
    };
  }

  const normalized = diseases.map((disease) => disease.toLowerCase().replace(/[^a-z0-9]/g, ""));
  if (normalized.some((disease) =>
    disease.includes("pmk") ||
    disease.includes("fmd") ||
    disease.includes("penyakitmulutdankuku") ||
    disease.includes("footandmouth"),
  )) {
    return { minDays: 2, maxDays: 14, source: "woah", disease: "PMK" };
  }
  return null;
}

export function estimateExposureWindow(
  onsetDate: string | undefined,
  period: IncubationPeriod | null,
): ExposureWindow | null {
  if (!onsetDate || !period) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(onsetDate);
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const onset = Date.UTC(year, month - 1, day);
  const parsed = new Date(onset);
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) return null;

  const dayInMs = 86_400_000;
  const from = new Date(onset - Math.ceil(period.maxDays) * dayInMs);
  const to = new Date(onset - Math.floor(period.minDays) * dayInMs);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null;
  return { from: toIsoDate(from), to: toIsoDate(to) };
}

function numericField(value: FieldValue | undefined): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null;
}

function toIsoDate(value: Date): string {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
}

export type Investigation = {
  id: string;
  nomorFormulir: string;
  status: "draft" | "validated" | "archived";
  createdAt: string;
  updatedAt: string;
  validatedAt?: string;
  fields: Record<string, FieldValue>;
  tables: Record<string, FormRow[]>;
  shareToken?: string;
  shareExpiresAt?: string;
  shareRevoked?: boolean;
  viewCount?: number;
  shareLastViewedAt?: string;
};

const fieldDefaults = (): Record<string, FieldValue> => {
  const values: Record<string, FieldValue> = {
    provinsi: "Lampung",
    tgl_laporan_diterima: new Date().toISOString().slice(0, 16),
    tgl_investigasi_mulai: new Date().toISOString().slice(0, 16),
    contact_rate: 5,
    prob_transmisi: 0.3,
    infectious_period_hari: 7,
    status_kasus: "suspek",
    sumber_informasi: [],
    tipe_lokasi: [],
    tanda_klinis: [],
    dasar_penetapan: [],
    tindakan: [],
    faktor_risiko: [],
    zoonosis_apd: [],
    pemberitahuan_kepada: [],
    biosekuriti: [],
    kondisi_lingkungan: [],
  };
  for (const section of formSections) {
    for (const definition of section.fields) {
      if (!(definition.key in values)) {
        values[definition.key] = definition.type === "multiselect" ? [] : definition.type === "boolean" ? false : "";
      }
    }
  }
  return values;
};

export function createInvestigation(): Investigation {
  const now = new Date();
  const day = now.toISOString().slice(0, 10).replaceAll("-", "");
  const token = `${day}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const tables: Record<string, FormRow[]> = {};
  for (const section of formSections) {
    for (const table of section.tables ?? []) {
      tables[table.key] = table.key === "populasi" || table.key === "pengesahan"
        ? [Object.fromEntries(table.columns.map((column) => [column.key, ""]))]
        : [];
    }
  }
  return {
    id: crypto.randomUUID(),
    nomorFormulir: `INV-${day}-${token.slice(-4)}`,
    status: "draft",
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    fields: fieldDefaults(),
    tables,
  };
}

// Penyimpanan investigasi kini di database PostgreSQL via API (/api/investigations).
// Lihat src/lib/api.ts dan src/db/repository.ts. Modul ini hanya berisi
// skema formulir, validasi, dan kalkulasi epidemiologi murni (tanpa efek samping).

export function getTotals(investigation: Investigation) {
  const rows = investigation.tables.populasi ?? [];
  const totals = rows.reduce(
    (result, row) => ({
      population: result.population + (Number(row.populasi_berisiko) || 0),
      sick: result.sick + (Number(row.jml_sakit) || 0),
      dead: result.dead + (Number(row.jml_mati) || 0),
      culled: result.culled + (Number(row.jml_dipotong_paksa) || 0),
      healthy: result.healthy + (Number(row.jml_sehat_saat_ini) || 0),
    }),
    { population: 0, sick: 0, dead: 0, culled: 0, healthy: 0 },
  );
  const rate = (numerator: number, denominator: number) => denominator > 0 ? (numerator / denominator) * 100 : 0;
  return {
    ...totals,
    morbidity: rate(totals.sick, totals.population),
    mortality: rate(totals.dead, totals.population),
    cfr: rate(totals.dead, totals.sick),
  };
}

export function getSpeciesCalculations(investigation: Investigation) {
  const rate = (numerator: number, denominator: number) => denominator > 0 ? (numerator / denominator) * 100 : 0;
  return (investigation.tables.populasi ?? []).map((row) => {
    const population = Number(row.populasi_berisiko) || 0;
    const sick = Number(row.jml_sakit) || 0;
    const dead = Number(row.jml_mati) || 0;
    return {
      species: row.spesies_lain || row.spesies || "Belum dipilih",
      population,
      sick,
      dead,
      morbidity: rate(sick, population),
      mortality: rate(dead, population),
      cfr: rate(dead, sick),
    };
  });
}

export function getEpidemiology(investigation: Investigation, horizon = 30) {
  const total = getTotals(investigation);
  const days = Math.max(1, Math.round(horizon));
  const period = Number(investigation.fields.infectious_period_hari) || 0;
  const contactRate = Number(investigation.fields.contact_rate) || 0;
  const transmission = Number(investigation.fields.prob_transmisi) || 0;
  const r0 = period > 0 ? contactRate * transmission * period : null;
  const susceptible = Math.max(total.population - total.sick - total.dead - total.culled, 0);
  const initialInfected = Math.min(total.sick, total.population);
  const removed = Math.max(total.dead + total.culled, 0);
  const beta = r0 !== null && period > 0 ? r0 / period : 0;
  const gamma = period > 0 ? 1 / period : 0;
  let susceptibleNow = Math.max(susceptible, 0);
  let infectedNow = initialInfected;
  let removedNow = removed;
  const sir: { day: number; susceptible: number; infected: number; removed: number }[] = [];
  let peak = infectedNow;
  let peakDay = 0;
  for (let day = 0; day < days; day += 1) {
    sir.push({
      day: day + 1,
      susceptible: Math.round(susceptibleNow * 10) / 10,
      infected: Math.round(infectedNow * 10) / 10,
      removed: Math.round(removedNow * 10) / 10,
    });
    if (infectedNow > peak) {
      peak = infectedNow;
      peakDay = day;
    }
    const steps = 4;
    const dt = 1 / steps;
    for (let step = 0; step < steps; step += 1) {
      const population = susceptibleNow + infectedNow + removedNow;
      if (population <= 0) break;
      const newInfections = beta * susceptibleNow * infectedNow / population * dt;
      const recoveries = gamma * infectedNow * dt;
      susceptibleNow = Math.max(0, susceptibleNow - newInfections);
      infectedNow = Math.max(0, infectedNow + newInfections - recoveries);
      removedNow += recoveries;
    }
  }
  return { ...total, r0, sir, peak: Math.round(peak), peakDay };
}

export function validationIssues(investigation: Investigation): string[] {
  const issues: string[] = [];
  const fields = investigation.fields;
  for (const section of formSections) {
    for (const definition of section.fields) {
      if (definition.required) {
        const value = fields[definition.key];
        if (Array.isArray(value) ? value.length === 0 : value === "" || value === false || value === undefined) {
          issues.push(`${definition.label} wajib diisi.`);
        }
      }
      if (definition.type === "number" && fields[definition.key] !== "" && fields[definition.key] !== undefined) {
        const numericValue = Number(fields[definition.key]);
        if (!Number.isFinite(numericValue)) {
          issues.push(`${definition.label} harus berupa angka.`);
        } else if (definition.min !== undefined && numericValue < definition.min) {
          issues.push(`${definition.label} minimal ${definition.min}.`);
        } else if (definition.max !== undefined && numericValue > definition.max) {
          issues.push(`${definition.label} maksimal ${definition.max}.`);
        }
      }
    }
  }
  for (const key of ["kabupaten", "kecamatan", "desa", "pemilik_nama", "tgl_hewan_pertama_sakit", "pola_penyebaran"]) {
    if (!fields[key]) {
      const label = formSections.flatMap((section) => section.fields).find((definition) => definition.key === key)?.label ?? key;
      issues.push(`${label} wajib diisi.`);
    }
  }
  const populations = investigation.tables.populasi ?? [];
  if (!populations.some((row) => Number(row.populasi_berisiko) > 0)) {
    issues.push("Minimal satu spesies dengan populasi berisiko lebih dari 0 harus diisi.");
  }
  if (!(fields.tanda_klinis as string[] | undefined)?.length) issues.push("Pilih minimal satu tanda klinis.");
  if (!(fields.dasar_penetapan as string[] | undefined)?.length) issues.push("Pilih minimal satu dasar penetapan.");
  if (!(fields.tindakan as string[] | undefined)?.length) issues.push("Pilih minimal satu tindakan pengendalian.");
  if (!(investigation.tables.pengesahan ?? []).some((row) => row.peran === "ketua_tim" && row.nama.trim())) {
    issues.push("Tambahkan pengesahan ketua tim.");
  }
  for (const row of populations) {
    const population = Number(row.populasi_berisiko) || 0;
    const sick = Number(row.jml_sakit) || 0;
    const dead = Number(row.jml_mati) || 0;
    for (const [label, raw] of [
      ["Populasi berisiko", row.populasi_berisiko],
      ["Jumlah sakit", row.jml_sakit],
      ["Jumlah mati", row.jml_mati],
      ["Jumlah dipotong paksa", row.jml_dipotong_paksa],
      ["Jumlah sehat saat ini", row.jml_sehat_saat_ini],
    ]) {
      if (raw !== "" && Number(raw) < 0) issues.push(`${label} tidak boleh negatif.`);
    }
    if (population <= 0) issues.push("Populasi berisiko harus minimal 1.");
    if (!row.spesies) issues.push("Pilih spesies untuk setiap baris populasi.");
    if (row.spesies === "lain" && !row.spesies_lain?.trim()) issues.push("Nama spesies lain wajib diisi.");
    if (sick > population) issues.push("Jumlah sakit tidak boleh melebihi populasi berisiko.");
    if (dead > sick) issues.push("Jumlah mati tidak boleh melebihi jumlah sakit.");
    const total = sick + dead + (Number(row.jml_dipotong_paksa) || 0) + (Number(row.jml_sehat_saat_ini) || 0);
    if (total > population) issues.push("Total sakit, mati, dipotong, dan sehat tidak boleh melebihi populasi berisiko.");
  }
  const received = fields.tgl_laporan_diterima ? new Date(String(fields.tgl_laporan_diterima)).getTime() : NaN;
  const investigationDate = fields.tgl_investigasi_mulai ? new Date(String(fields.tgl_investigasi_mulai)).getTime() : NaN;
  if (Number.isFinite(received) && Number.isFinite(investigationDate) && investigationDate < received) {
    issues.push("Tanggal investigasi mulai tidak boleh sebelum tanggal laporan diterima.");
  }
  const firstSick = fields.tgl_hewan_pertama_sakit ? new Date(String(fields.tgl_hewan_pertama_sakit)).getTime() : NaN;
  const firstDead = fields.tgl_hewan_pertama_mati ? new Date(String(fields.tgl_hewan_pertama_mati)).getTime() : NaN;
  if (Number.isFinite(firstSick) && Number.isFinite(firstDead) && firstDead < firstSick) {
    issues.push("Tanggal hewan pertama mati tidak boleh sebelum tanggal pertama sakit.");
  }
  const lastCase = fields.tgl_kasus_terakhir ? new Date(String(fields.tgl_kasus_terakhir)).getTime() : NaN;
  if (Number.isFinite(firstSick) && Number.isFinite(lastCase) && lastCase < firstSick) {
    issues.push("Tanggal kasus terakhir tidak boleh sebelum tanggal pertama sakit.");
  }
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  for (const section of formSections) {
    for (const definition of section.fields) {
      if (definition.type !== "date" && definition.type !== "datetime-local") continue;
      const value = fields[definition.key];
      if (value && new Date(String(value)).getTime() > today.getTime()) {
        issues.push(`${definition.label} tidak boleh berada di masa depan.`);
      }
    }
  }
  for (const section of formSections) {
    for (const table of section.tables ?? []) {
      for (const column of table.columns) {
        if (column.type !== "date") continue;
        if ((investigation.tables[table.key] ?? []).some((row) => row[column.key] && new Date(row[column.key]).getTime() > today.getTime())) {
          issues.push(`Tanggal pada tabel ${table.title} tidak boleh berada di masa depan.`);
        }
      }
    }
  }
  const sampleCodes = (investigation.tables.spesimen ?? []).map((row) => row.kode_sampel.trim()).filter(Boolean);
  if (new Set(sampleCodes).size !== sampleCodes.length) issues.push("Kode sampel harus unik dalam satu investigasi.");
  return [...new Set(issues)];
}

export function formatPercent(value: number) {
  return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value)}%`;
}

export function severityForR0(r0: number | null) {
  if (r0 === null) return { label: "Belum dihitung", tone: "neutral" };
  if (r0 < 1) return { label: "Rendah", tone: "green" };
  if (r0 <= 2) return { label: "Sedang", tone: "yellow" };
  if (r0 <= 4) return { label: "Tinggi", tone: "orange" };
  return { label: "Sangat tinggi", tone: "red" };
}

export function isZoonosisAlert(investigation: Investigation) {
  const disease = diseaseDescription(investigation).toUpperCase();
  const contactCount = Number(investigation.fields.zoonosis_kontak_orang) || 0;
  return contactCount > 0 && zoonoticDiseases.some((name) => disease.includes(name));
}

const poisoningKeywords = ["racun", "keracun", "toksin", "poison", "beracun", "mushroom"];

export function isPoisoningCase(investigation: Investigation) {
  const disease = diseaseDescription(investigation).toLowerCase();
  return poisoningKeywords.some((keyword) => disease.includes(keyword));
}

export type AutomaticRecommendations = {
  shortTerm: string[];
  longTerm: string[];
  basis: string;
};

function diseaseDescription(investigation: Investigation) {
  return `${fieldText(investigation.fields.diagnosis_kerja)} ${fieldText(investigation.fields.penyakit_dicurigai_awal)}`;
}

function fieldText(value: FieldValue | undefined) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
}

function fieldValues(value: FieldValue | undefined) {
  if (Array.isArray(value)) return value.map((item) => item.trim()).filter(Boolean);
  const text = fieldText(value);
  return text ? [text] : [];
}

export function generateRecommendations(investigation: Investigation): AutomaticRecommendations {
  const { fields, tables } = investigation;
  const totals = getEpidemiology(investigation);
  const status = fieldText(fields.status_kasus).toLowerCase();
  const activeCase = status !== "bukan_kasus";
  const hasCases = totals.sick > 0 || totals.dead > 0;
  const labResult = fieldText(fields.hasil_lab);
  const labPending = status !== "terkonfirmasi" || !labResult || /\b(belum|menunggu|pending|rencana|tidak ada)\b/i.test(labResult);
  const riskFactors = fieldValues(fields.faktor_risiko).map((value) => value.toLowerCase());
  const hasMovementRisk = riskFactors.some((value) =>
    ["hewan baru dibeli", "hewan dari pasar", "kunjungan pedagang / petugas", "kendaraan lintas peternakan", "peralatan bersama"].includes(value),
  ) || (tables.lalu_lintas ?? []).some((row) =>
    fieldText(row.arah).toLowerCase() === "masuk" && Boolean(fieldText(row.jenis_jumlah) || fieldText(row.asal_tujuan)),
  );
  const nearbyAffected = (tables.peternakan_sekitar ?? []).some((row) => fieldText(row.ada_hewan_sakit).toLowerCase() === "ya");
  const vaccinationRecorded = (tables.vaksinasi ?? []).some((row) => Object.values(row).some((value) => fieldText(value)));
  const vaccinationIncomplete = riskFactors.includes("vaksinasi tidak lengkap");
  const contactCount = Math.max(Number(fields.zoonosis_kontak_orang) || 0, 0);
  const zoonoticDisease = zoonoticDiseases.some((name) => diseaseDescription(investigation).toUpperCase().includes(name));
  const shortTerm: string[] = [];
  const longTerm: string[] = [];

  if (!activeCase) {
    shortTerm.push("Tinjau hasil pemeriksaan dan dasar penetapan status bukan kasus; lanjutkan pemantauan bila masih ada hewan dengan gejala.");
  } else if (totals.sick > 0) {
    shortTerm.push(`Pisahkan ${totals.sick.toLocaleString("id-ID")} hewan sakit dari kelompok sehat, batasi perpindahan, dan catat perubahan kasus setiap hari.`);
  } else {
    shortTerm.push("Lanjutkan pemeriksaan klinis dan pencatatan harian; pastikan jumlah populasi serta status hewan diperbarui.");
  }

  if (totals.dead > 0) {
    shortTerm.push(`Tangani ${totals.dead.toLocaleString("id-ID")} bangkai secara aman sesuai arahan petugas veteriner dan aturan setempat; bersihkan serta desinfeksi area dan peralatan.`);
  }
  if (activeCase && labPending) {
    shortTerm.push("Koordinasikan pengambilan dan pengiriman spesimen ke laboratorium veteriner berwenang; pertahankan status kasus sementara sampai hasil resmi ditinjau.");
  }
  if (hasMovementRisk) {
    shortTerm.push("Telusuri asal, tujuan, waktu, dan kontak dari pergerakan hewan, orang, kendaraan, atau peralatan; sampaikan temuan kepada petugas veteriner.");
  }
  if (nearbyAffected) {
    shortTerm.push("Perluas pemantauan ke peternakan sekitar yang melaporkan hewan sakit dan koordinasikan pemeriksaan dengan dinas veteriner.");
  }
  if (activeCase && hasCases && totals.r0 !== null && totals.r0 > 4) {
    shortTerm.push(`Estimasi R₀ ${totals.r0.toFixed(2)} tinggi pada parameter yang dimasukkan; verifikasi data dan asumsi bersama petugas epidemiologi, jangan jadikan angka ini satu-satunya dasar tindakan.`);
  }
  if (zoonoticDisease && contactCount > 0) {
    shortTerm.push("Gunakan APD sesuai risiko, catat kontak manusia, dan koordinasikan pemantauan gejala dengan Dinas Kesehatan.");
  } else if (contactCount > 0) {
    shortTerm.push(`Catat ${contactCount.toLocaleString("id-ID")} orang yang kontak; arahkan untuk melapor bila muncul gejala dan ikuti protokol kesehatan setempat.`);
  }

  if (isPoisoningCase(investigation)) {
    shortTerm.push("Klasifikasi jenis keracunan atau toksin, serta dosis yang didapat hewan; catat jejak sumber (racun, obat, bahan beracun, pakan, air) dan waktu timbul gejala.");
    shortTerm.push("Konsultasikan penanganan antidote atau dosis pengobatan dengan dokter hewan dan laboratorium sebelum pemberian tindakan.");
  }

  if (activeCase && hasCases) {
    longTerm.push("Pertahankan line listing kasus, kematian, pemulihan, dan tindakan sampai petugas veteriner menyatakan pemantauan dapat dihentikan.");
  } else {
    longTerm.push("Lanjutkan surveilans berkala dan tinjau kembali status kasus jika muncul temuan klinis atau epidemiologis baru.");
  }
  longTerm.push("Perkuat biosekuriti: pengaturan akses kandang, pencatatan pengunjung dan kendaraan, pemisahan peralatan, serta pembersihan dan desinfeksi terjadwal.");
  if (hasMovementRisk) {
    longTerm.push("Tinjau pemasok dan catatan lalu lintas hewan selama periode risiko; tindak lanjuti lokasi asal dan tujuan bersama dinas veteriner.");
  }
  if (vaccinationIncomplete || !vaccinationRecorded) {
    longTerm.push("Verifikasi catatan dan cakupan vaksinasi; susun rencana vaksinasi spesifik lokasi bersama dokter hewan setelah mempertimbangkan status penyakit dan hasil laboratorium.");
  }
  if (activeCase && labPending) {
    longTerm.push("Setelah hasil laboratorium resmi tersedia, perbarui klasifikasi kasus dan sesuaikan langkah pengendalian dengan dokter hewan penanggung jawab.");
  }
  if (zoonoticDisease) {
    longTerm.push(contactCount > 0
      ? "Koordinasikan tindak lanjut paparan dan pemantauan orang kontak dengan Dinas Kesehatan melalui pendekatan One Health."
      : "Terapkan pencegahan paparan manusia; bila ada kontak atau gejala, koordinasikan tindak lanjut dengan Dinas Kesehatan.");
  }
  if (isPoisoningCase(investigation)) {
    longTerm.push("Tetap pantau hewan kontak di sekitar lokasi dan pertahankan keputusan pengendalian keracunan berdasarkan hasil uji toksikologi; hindari penanganan yang menimbulkan risiko lebih lanjut.");
  }
  longTerm.push("Evaluasi efektivitas tindakan dan perbarui rekomendasi berdasarkan data lapangan terverifikasi, bukan estimasi model saja.");

  return {
    shortTerm,
    longTerm,
    basis: "Dibuat otomatis dari status kasus, jumlah sakit dan mati, status laboratorium, faktor risiko/pergerakan, vaksinasi, paparan manusia, dan parameter epidemiologi yang diisi. Tinjau bersama dokter hewan atau otoritas terkait; rekomendasi ini bukan diagnosis dan tidak menjalankan tindakan secara otomatis.",
  };
}
