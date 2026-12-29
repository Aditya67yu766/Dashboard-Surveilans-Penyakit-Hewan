import { todayInWib } from "./datetime";

export type Attachment = {
  name: string;
  type: string;
  size: number;
  dataUrl: string;
};

export const ATTACHMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
export const ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const ATTACHMENT_ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
export const ATTACHMENT_ALLOWED_EXT = new Set([".pdf", ".jpg", ".jpeg", ".png"]);

export function parseAttachments(value: FieldValue | undefined): Attachment[] {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const record = item as Record<string, unknown>;
      const name = typeof record.name === "string" ? record.name : "";
      const type = typeof record.type === "string" ? record.type : "";
      const size = typeof record.size === "number" ? record.size : 0;
      const dataUrl = typeof record.dataUrl === "string" ? record.dataUrl : "";
      if (!name || !dataUrl || !dataUrl.startsWith("data:")) return [];
      return [{ name, type, size, dataUrl }];
    });
  } catch {
    return [];
  }
}

export function formatAttachmentSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isImageAttachment(attachment: Attachment): boolean {
  return attachment.type.startsWith("image/") || /\.(jpg|jpeg|png)$/i.test(attachment.name);
}

export function attachmentExtension(name: string): string {
  const match = /\.([^.]+)$/.exec(name.trim().toLowerCase());
  return match ? `.${match[1]}` : "";
}

export type FieldValue = string | number | boolean | string[];
export type FormRow = Record<string, string>;
export type FieldType =
  | "text"
  | "textarea"
  | "date"
  | "datetime-local"
  | "number"
  | "decimal"
  | "select"
  | "multiselect"
  | "choice"
  | "list"
  | "boolean"
  | "file";

export type FieldCondition = {
  key: string;
  includes?: string;
  minCount?: number;
  equals?: string;
};

export type FieldDefinition = {
  key: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  showWhen?: FieldCondition;
  hideWhen?: FieldCondition;
  fullWidth?: boolean;
  options?: string[];
  placeholder?: string;
  hint?: string;
  addLabel?: string;
  min?: number;
  max?: number;
  step?: number;
  accept?: string;
  maxSizeMB?: number;
};

export type TableOptionGroup = {
  label: string;
  options: string[];
};

export type GroupedTableOption = {
  group: string;
  label: string;
  value: string;
};

/**
 * Membentuk opsi tabel yang dikelompokkan per unit laboratorium.
 * Nilai disimpan bersama nama laboratorium agar uji yang sama pada dua lab
 * (mis. ALT Enumerasi di Bakteriologi dan Kesmavet) tidak saling menimpa.
 */
export function groupedTableOptions(groups: TableOptionGroup[]): GroupedTableOption[] {
  return groups.flatMap((group) =>
    group.options.map((option) => ({
      group: group.label,
      label: option,
      value: `${group.label} · ${option}`,
    })),
  );
}

export type TableDefinition = {
  key: string;
  title: string;
  columns: {
    key: string;
    label: string;
    type?: "number" | "date" | "select";
    options?: string[];
    optionGroups?: TableOptionGroup[];
    optionsFrom?: "populationSpecies" | "animalIds";
    suggestionsFrom?: "species";
    allowCustom?: boolean;
    showWhenRow?: { key: string; equals: string };
    computed?: boolean;
    min?: number;
    max?: number;
    step?: number;
  }[];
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
      field("tgl_laporan_diterima", "Tanggal laporan diterima", "date", { required: true }),
      field("nama_pelapor", "Nama pelapor", "text", { required: true }),
      field("kontak_pelapor", "Kontak pelapor", "text"),
      field("tgl_investigasi_mulai", "Tanggal investigasi mulai", "date", { required: true }),
      field("jenis_investigasi", "Jenis investigasi", "select", {
        required: true,
        options: options("tunggal", "klaster", "penelusuran", "tindak_lanjut_lab"),
      }),
      field("penyakit_dicurigai_awal", "Penyakit yang dicurigai", "text", { required: true, placeholder: "cth. Avian influenza, Newcastle, keracunan rodentisida" }),
      field("kategori_penyebab", "Kategori penyebab", "select", {
        options: options("Infeksius", "Non-infeksius", "Belum diketahui"),
        hint: "R₀ dan Model SIR hanya dihitung bila penyebab berkategori Infeksius.",
      }),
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
      field("provinsi", "Provinsi", "select", { required: true }),
      field("kabupaten", "Kabupaten", "select", { required: true }),
      field("kecamatan", "Kecamatan", "select", { required: true }),
      field("desa", "Desa", "select", { required: true }),
      field("alamat_lengkap", "Alamat lengkap", "textarea"),
      field("koordinat_lat", "Latitude", "decimal", { min: -90, max: 90, hint: "Rentang -90 sampai 90 derajat." }),
      field("koordinat_lng", "Longitude", "decimal", { min: -180, max: 180, hint: "Rentang -180 sampai 180 derajat." }),
      field("tipe_lokasi", "Tipe lokasi", "multiselect", {
        required: true,
        options: options("Kandang rakyat", "Peternakan komersial", "Penggembalaan", "Pasar hewan", "RPH/RPU", "Pengepul", "Konservasi", "Lain"),
      }),
      field("tipe_lokasi_lain", "Tipe lokasi lainnya", "text", {
        required: true,
        showWhen: { key: "tipe_lokasi", includes: "Lain" },
        placeholder: "Tuliskan tipe lokasi lainnya",
        fullWidth: true,
      }),
      field("kondisi_lingkungan", "Kondisi lingkungan", "multiselect", {
        options: options("Sawah", "Rawa", "Sungai", "Hutan", "Permukiman padat", "Dataran tinggi", "Lain"),
      }),
      field("kondisi_lingkungan_lain", "Kondisi lingkungan lainnya", "text", {
        required: true,
        showWhen: { key: "kondisi_lingkungan", includes: "Lain" },
        placeholder: "Tuliskan kondisi lingkungan lainnya",
        fullWidth: true,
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
      field("pemilik_nama", "Nama pemilik", "list", {
        required: true,
        placeholder: "Nama pemilik",
        addLabel: "Tambah pemilik",
      }),
      field("pemilik_kontak", "Kontak pemilik", "text"),
      field("pengelola_nama", "Nama pengelola", "text", {
        showWhen: { key: "pemilik_nama", minCount: 2 },
      }),
      field("tipe_usaha", "Tipe usaha", "select", { required: true, options: options("rakyat", "kelompok", "komersial", "pedagang") }),
      field("sistem_pemeliharaan", "Sistem pemeliharaan", "select", {
        required: true,
        options: options("intensif", "semi_intensif", "ekstensif", "campuran"),
      }),
      field("lama_beternak_tahun", "Lama beternak (tahun)", "number", { min: 0, step: 0.1 }),
      field("biosekuriti", "Praktik biosekuriti", "multiselect", {
        options: options("Pagar", "Desinfeksi", "Kandang isolasi", "Ganti pakaian", "Lainnya"),
      }),
      field("biosekuriti_lain", "Praktik biosekuriti lainnya", "text", {
        showWhen: { key: "biosekuriti", includes: "Lainnya" },
        placeholder: "Tuliskan praktik biosekuriti lainnya",
        fullWidth: true,
      }),
      field("sumber_pakan", "Sumber pakan", "textarea"),
      field("sumber_air", "Sumber air"),
      field("pengelolaan_limbah", "Pengelolaan limbah", "textarea"),
    ],
  },
  {
    id: "D",
    title: "Populasi & kasus",
    subtitle: "Jumlah ternak, kronologi, kalkulasi epidemiologi otomatis, dan data kurva epidemik.",
    fields: [
      field("tgl_hewan_pertama_sakit", "Tanggal hewan pertama sakit", "date", {
        required: true,
        hint: "Mengisi otomatis Tanggal sakit baris baru di Line listing dan menjadi acuan awal kurva epidemik.",
      }),
      field("id_hewan_pertama_sakit", "ID hewan pertama sakit"),
      field("tgl_hewan_pertama_mati", "Tanggal hewan pertama mati", "date"),
      field("tgl_kasus_terakhir", "Tanggal kasus terakhir", "date", {
        hint: "Menjadi penanda akhir rentang kronologi kasus untuk kurva epidemik di menu Analitik.",
      }),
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
          { key: "jml_sehat_saat_ini", label: "Sehat saat ini", type: "number", computed: true },
        ],
      },
      {
        key: "kurva_epidemik",
        title: "Kurva epidemik harian · jumlah kasus per tanggal mulai sakit",
        columns: [
          { key: "tanggal", label: "Tanggal mulai sakit (onset)", type: "date" },
          { key: "jumlah_kasus", label: "Jumlah hewan sakit (kasus baru)", type: "number" },
        ],
      },
      {
        key: "line_listing",
        title: "Lampiran 1 · Line listing",
        columns: [
          { key: "id_hewan", label: "ID hewan" },
          { key: "spesies", label: "Spesies", type: "select", optionsFrom: "populationSpecies" },
          { key: "umur", label: "Umur" },
          { key: "satuan_umur", label: "Satuan umur", type: "select", options: options("tahun", "bulan") },
          { key: "jenis_kelamin", label: "Kelamin", type: "select", options: options("J", "B") },
          { key: "tgl_sakit", label: "Tanggal sakit", type: "date" },
          { key: "tgl_mati_sembuh", label: "Tanggal mati/sembuh", type: "date" },
          { key: "status", label: "Status", type: "select", options: options("sakit", "mati", "sembuh", "sehat") },
          { key: "divaksin", label: "Divaksin?", type: "select", options: options("Ya", "Tidak") },
        ],
      },
    ],
  },
  {
    id: "E",
    title: "Riwayat penyakit & tindakan",
    subtitle: "Perkembangan kasus, pengobatan, dan vaksinasi sebelumnya.",
    fields: [
      field("penyakit_serupa_12bln", "Penyakit serupa 12 bulan terakhir?", "choice", {
        options: options("Ya", "Tidak ada"),
      }),
      field("penyakit_serupa_12bln_detail", "Rincian penyakit serupa 12 bulan terakhir", "textarea", {
        hideWhen: { key: "penyakit_serupa_12bln", equals: "Tidak ada" },
      }),
      field("penyakit_serupa_sekitar", "Penyakit serupa di sekitar?", "choice", {
        options: options("Ya", "Tidak ada"),
      }),
      field("penyakit_serupa_sekitar_detail", "Rincian kasus sekitar", "textarea", {
        hideWhen: { key: "penyakit_serupa_sekitar", equals: "Tidak ada" },
      }),
    ],
    tables: [
      {
        key: "timeline",
        title: "Perkembangan kasus",
        columns: [
          { key: "tgl", label: "Tanggal", type: "date" },
          { key: "id_hewan", label: "ID hewan", type: "select", optionsFrom: "animalIds" },
          { key: "status", label: "Status", type: "select", options: options("sembuh", "sakit", "mati", "dijual") },
          { key: "dijual_kemana", label: "Dijual ke mana", showWhenRow: { key: "status", equals: "dijual" } },
          { key: "kejadian", label: "Kejadian" },
        ],
      },
      {
        key: "pengobatan",
        title: "Pengobatan sebelum investigasi",
        columns: [
          { key: "jenis_obat", label: "Jenis obat" },
          { key: "dosis_cara", label: "Dosis / cara" },
          { key: "satuan_dosis", label: "Satuan dosis", type: "select", options: options("ml", "mg", "gram", "tablet", "bolus", "sachet", "dosis/ekor", "IU", "lainnya") },
          { key: "tgl_pemberian", label: "Tanggal", type: "date" },
          { key: "diberikan_oleh", label: "Diberikan oleh" },
        ],
      },
      {
        key: "vaksinasi",
        title: "Riwayat vaksinasi",
        columns: [
          { key: "spesies", label: "Spesies", type: "select", optionsFrom: "populationSpecies" },
          { key: "jenis_vaksin", label: "Jenis vaksin" },
          { key: "tgl_vaksinasi", label: "Tanggal", type: "date" },
          { key: "batch_produsen", label: "Batch / produsen" },
          { key: "jml_hewan", label: "Jumlah hewan", type: "number" },
          { key: "cakupan_pct", label: "Cakupan (%)", type: "number", computed: true },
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
          { key: "id_hewan", label: "ID hewan", type: "select", optionsFrom: "animalIds", allowCustom: true },
          { key: "spesies_ras", label: "Spesies / ras", suggestionsFrom: "species", allowCustom: true },
          { key: "umur", label: "Umur", type: "number", min: 0 },
          { key: "satuan_umur", label: "Satuan umur", type: "select", options: options("tahun", "bulan") },
          { key: "jenis_kelamin", label: "Kelamin", type: "select", options: options("J", "B") },
          { key: "bcs", label: "BCS", type: "number", min: 0, step: 0.25 },
          { key: "suhu_c", label: "Suhu (°C)", type: "number", min: 0, step: 0.1 },
          { key: "denyut_nadi", label: "Nadi (/menit)", type: "number", min: 0 },
          { key: "frek_napas", label: "Napas (/menit)", type: "number", min: 0 },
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
      field("tgl_kirim_sampel", "Tanggal kirim sampel", "date"),
      field("cara_kirim", "Cara pengiriman", "select", {
        options: options("Diantar langsung", "Kurir / ekspedisi", "Penjemputan oleh petugas BVet"),
      }),
    ],
    tables: [
      {
        key: "lab_tujuan",
        title: "Laboratorium tujuan",
        columns: [
          { key: "lab_tujuan", label: "Laboratorium tujuan", type: "select", options: options(
            "Bakteriologi",
            "Bioteknologi",
            "Parasitologi",
            "Patologi",
            "Virologi",
            "Kesmavet",
            "Epidemiologi",
          ) },
        ],
      },
      {
        key: "spesimen",
        title: "Daftar spesimen",
        columns: [
          { key: "kode_sampel", label: "Kode sampel" },
          { key: "jenis_hewan", label: "Jenis hewan", type: "select", optionsFrom: "populationSpecies" },
          { key: "jenis_spesimen", label: "Jenis spesimen", type: "select", options: options(
            "Darah",
            "Serum",
            "Plasma",
            "Swab nasofaring",
            "Swab orofaring",
            "Swab mukosa",
            "Swab luka",
            "Swab rektal",
            "Swab genital",
            "Feses",
            "Urin",
            "Kulit / kerokan kulit",
            "Jaringan / organ",
            "Susu",
            "Semen",
            "Cairan tubuh",
            "Telur / embrio",
            "Bangkai",
            "Lainnya",
          ) },
          { key: "jumlah", label: "Jumlah", type: "number" },
          { key: "media_pengawet", label: "Media / pengawet", type: "select", options: options(
            "Alkohol",
            "Aseton",
            "Beku",
            "Buffered Peptone Water (BPW)",
            "EDTA",
            "Formalin",
            "Garam",
            "Gliserin",
            "Heparin",
            "Methyparaben",
            "NaCl",
            "NaOH",
            "NBF 10%",
            "Nutrient Broth",
            "PBS",
            "segar",
            "tidak diketahui",
            "Transport medium",
            "VTM",
          ) },
          {
            key: "uji_diminta",
            label: "Uji diminta (per lab)",
            type: "select",
            optionGroups: [
              {
                label: "Virologi",
                options: options(
                  "AI H5 (2.1.3) HA-HI",
                  "AI H5 (2.1.3) Isolasi",
                  "AI H5 (2.3.2) HA-HI",
                  "AI H5 (2.3.2) Isolasi",
                  "AI H9 HA-HI",
                  "AI Isolasi",
                  "African Horse Sickness (AHS) ELISA Ab",
                  "African Swine Fever (ASF) ELISA Ab",
                  "Bovine Viral Diarrhea (BVD) ELISA Ab",
                  "Bovine Viral Diarrhea (BVD) ELISA Ag",
                  "Classical Swine Fever (CSF) ELISA Ab",
                  "Classical Swine Fever (CSF) ELISA Ag",
                  "Enzootic Bovine Leukosis (EBL) ELISA Ab",
                  "Enzootic Bovine Leukosis (EBL) AGID Ab",
                  "Infectious Bovine Rhinotracheitis (IBR) ELISA Ab",
                  "Infectious Bronchitis (IB) ELISA Ab",
                  "Infectious Bursal Disease (IBD) ELISA Ab",
                  "JE ELISA Ab",
                  "Jembrana Disease ELISA Ab",
                  "Lumpy Skin Disease (LSD) ELISA Ab",
                  "Newcastle Disease (ND) HA-HI",
                  "Newcastle Disease (ND) Isolasi",
                  "Nipah ELISA Ab",
                  "Penyakit Mulut dan Kuku (PMK) NSP ELISA Ab",
                  "Penyakit Mulut dan Kuku (PMK) SP Serotipe O ELISA Ab",
                  "Peste des Petits Ruminants (PPR) ELISA Ab",
                  "Porcine Respiratory and Reproductive Syndrome (PRRS) ELISA Ab",
                  "Rabies ELISA Ab",
                  "Rabies FAT",
                  "Rabies Pewarnaan Seller's",
                ),
              },
              {
                label: "Bakteriologi",
                options: options(
                  "ALT Enumerasi",
                  "AST Antimikroba (Bacillus cereus, Bacillus subtilis, E. coli, Jamur, Salmonella spp., Staphylococcus aureus, Vibrio sp.) Disk Diffusion",
                  "AST Disk Diffusion",
                  "Bacillus anthracis: Isolasi dan Identifikasi, Pewarnaan Giemsa, Pewarnaan Gram, Pewarnaan Methylene Blue",
                  "Bakteri Isolasi dan Identifikasi",
                  "Bakteri Pewarnaan Gram",
                  "Bakteri Tahan Asam Pewarnaan Ziehl-Neelsen",
                  "Brucella abortus CFT",
                  "Brucella abortus RBT",
                  "Brucella melitensis CFT",
                  "Brucella melitensis RBT",
                  "Brucella spp. ELISA Antibodi",
                  "Campylobacter foetus Isolasi dan Identifikasi",
                  "Campylobacter spp. Isolasi dan Identifikasi",
                  "Clostridium sp. Isolasi dan Identifikasi",
                  "Coliform MPN",
                  "Coxiella burnetii (Q Fever) ELISA Ab",
                  "E. coli Isolasi dan Identifikasi",
                  "E. coli MPN",
                  "Jamur Isolasi dan Identifikasi (Mamalia)",
                  "Jamur Isolasi dan Identifikasi (Unggas)",
                  "Kapang Isolasi dan Identifikasi",
                  "Leptospira sp. Isolasi dan Identifikasi",
                  "Mycoplasma gallisepticum Rapid Test Aglutinasi",
                  "Paratuberculosis ELISA Antibodi",
                  "Pasteurella multocida Serotype B:2 ELISA Antibodi",
                  "Pasteurella multocida Serotype B:2 Isolasi dan Identifikasi",
                  "Salmonella Enteritidis Isolasi dan Identifikasi",
                  "Salmonella Pullorum Isolasi dan Identifikasi",
                  "Salmonella Pullorum Rapid Test Aglutinasi",
                  "Salmonella spp. Isolasi dan Identifikasi",
                  "Staphylococcus aureus Isolasi dan Identifikasi",
                  "Streptococcus equi Isolasi dan Identifikasi",
                ),
              },
              {
                label: "Bioteknologi (PCR)",
                options: options(
                  "African Horse Sickness (AHS) qRT-PCR",
                  "African Swine Fever (ASF) qPCR",
                  "Avian Influenza (AI) Subtipe H5 (2.1.3), H5 (2.3.2), H5 qRT-PCR, H5 cRT-PCR, H9, N1, N2 qRT-PCR",
                  "Bovine Ephemeral Fever (BEF) cRT-PCR",
                  "Bovine Viral Diarrhea (BVD) cRT-PCR dan qRT-PCR",
                  "Brucella abortus cPCR",
                  "Caprine Arthritis and Encephalitis (CAE) qPCR",
                  "Classical Swine Fever (CSF) qRT-PCR",
                  "Coronavirus cRT-PCR",
                  "FIP qRT-PCR",
                  "Herpesvirus cPCR",
                  "Identifikasi Spesies cPCR/qPCR (Ayam, Babi, Kerbau, Lebah, Sapi, Tikus, Unggas)",
                  "Infectious Bovine Rhinotracheitis (IBR) cPCR",
                  "Infectious Bronchitis (IB) cRT-PCR",
                  "Influenza A cRT-PCR dan qRT-PCR",
                  "Jembrana Disease Virus (JDV) cRT-PCR dan qRT-PCR",
                  "Lumpy Skin Disease (LSD) qPCR",
                  "MCF cPCR",
                  "Mycobacterium tuberculosis cPCR",
                  "Newcastle Disease Virus (ND) cRT-PCR dan qRT-PCR",
                  "Paramyxovirus cRT-PCR",
                  "Paratuberculosis cPCR dan qPCR",
                  "Pasteurella multocida Serotype B:2 cPCR",
                  "Penyakit Mulut dan Kuku (PMK) qRT-PCR",
                  "Peste des Petits Ruminants (PPR) cRT-PCR dan qRT-PCR",
                  "Rabies cRT-PCR",
                  "SARS-CoV-2 qRT-PCR",
                  "Swine Influenza H1N1 qRT-PCR",
                  "Toxoplasma sp. cPCR",
                  "Trypanosoma sp. cPCR",
                ),
              },
              {
                label: "Patologi",
                options: options(
                  "African Swine Fever (ASF) Imunohistokimia",
                  "Amonia Toksikologi Kuantitatif",
                  "Avian Influenza H5N1 Imunohistokimia",
                  "Darah Rutin Hematology Analyzer",
                  "Differential Leukocyte Count",
                  "Herbisida Toksikologi Kualitatif",
                  "Kadar Albumin, Fosfor, Kalsium, Kreatinin, Magnesium, SGOT, SGPT, Trigliserida Darah (Spektrofotometri)",
                  "Nitrat dan Nitrit Toksikologi Kuantitatif",
                  "PCV Hematokrit Sentrifuge",
                  "Pembacaan Slide Histopatologi",
                  "Pembuatan Slide Histopatologi (Pewarnaan HE)",
                  "Pemeriksaan Sitologi Sel Darah Putih",
                  "Perubahan Patologi Anatomi Nekropsi (Hewan Besar, Hewan Kecil, Kepala, Unggas)",
                  "Rodensida Toksikologi Kualitatif",
                  "Sianida Toksikologi Kualitatif",
                  "Total Protein Refraktometer",
                  "Uji Histopatologi",
                  "Ureum Darah Spektrofotometer",
                ),
              },
              {
                label: "Parasitologi",
                options: options(
                  "Cacing Identifikasi (umum, Mc Master, Metode Apung, Natif, Sedimentasi, Whitlock)",
                  "Eimeria sp. Identifikasi (Apung, Mc Master, Natif, Whitlock)",
                  "Ektoparasit Identifikasi",
                  "Microfilaria Microhematocrit",
                  "Parasit Darah Identifikasi",
                  "Toxoplasma sp. Aglutinasi IgG dan IgM",
                  "Toxoplasma sp. Kultur",
                  "Trichomonas sp. Sedimentasi/Mikroskopis",
                  "Trypanosoma sp. Giemsa",
                  "Trypanosoma sp. Biologis (In vivo)",
                  "Trypanosoma sp. Microhematocrit (MHCT)",
                ),
              },
              {
                label: "Kesmavet",
                options: options(
                  "ALT Enumerasi",
                  "Borax Kualitatif",
                  "Campylobacter spp. Isolasi dan Identifikasi",
                  "Coliform Enumerasi",
                  "Coliform MPN",
                  "E. coli Enumerasi",
                  "E. coli Isolasi dan Identifikasi",
                  "E. coli MPN",
                  "Enterobacteriaceae Enumerasi",
                  "Formalin Kualitatif",
                  "Kesegaran Susu Segar Uji Alkohol",
                  "Organoleptik Daging, Susu, dan Telur",
                  "Residu Antibiotik 4 Golongan Bioassay (Manual)",
                  "Salmonella spp. Isolasi dan Identifikasi",
                  "Staphylococcus aureus Enumerasi",
                  "Uji Awal Kebusukan (Postma)",
                ),
              },
            ],
          },
          { key: "suhu_kirim", label: "Suhu kirim", type: "select", options: options("normal", "dingin_2_8C", "beku_min20C") },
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
      field("jml_peternakan_sekitar", "Jumlah peternakan sekitar", "number", { min: 0 }),
      field("radius_peternakan_km", "Radius peternakan sekitar (km)", "number", { min: 0, step: 0.1 }),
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
          { key: "spesies", label: "Spesies", suggestionsFrom: "species" },
          { key: "populasi", label: "Populasi", type: "number" },
          { key: "ada_hewan_sakit", label: "Ada hewan sakit?", type: "select", options: options("Ya", "Tidak") },
        ],
      },
    ],
  },
  {
    id: "K",
    title: "Zoonosis & kesehatan masyarakat",
    subtitle: "Paparan manusia dan tindak lanjut kesehatan masyarakat. Lewati bagian ini bila kasus bukan zoonosis.",
    fields: [
      field("zoonosis_terkait", "Kasus ini termasuk zoonosis?", "boolean"),
      field("zoonosis_kontak_orang", "Jumlah orang kontak", "number", { min: 0 }),
      field("zoonosis_orang_bergejala", "Jumlah orang bergejala", "number", { min: 0 }),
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
    subtitle: "Tetapkan diagnosis, definisi kasus, dan status.",
    fields: [
      field("diagnosis_kerja", "Diagnosis", "text", { required: true }),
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
      field("dilaporkan_sisinfo", "Dilaporkan ke iSIKHNAS?", "boolean"),
      field("no_laporan_sisinfo", "Nomor laporan iSIKHNAS"),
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
      field("lampiran_foto", "Lampiran foto / sketsa", "file", {
        accept: ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png",
        maxSizeMB: 5,
      }),
      field("lampiran_catatan", "Keterangan lampiran (opsional)", "textarea"),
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
    tgl_laporan_diterima: todayInWib(),
    tgl_investigasi_mulai: todayInWib(),
    inkubasi_min_hari: PARAMETER_DEFAULTS.inkubasi_min_hari,
    inkubasi_max_hari: PARAMETER_DEFAULTS.inkubasi_max_hari,
    contact_rate: PARAMETER_DEFAULTS.contact_rate,
    prob_transmisi: PARAMETER_DEFAULTS.prob_transmisi,
    infectious_period_hari: PARAMETER_DEFAULTS.infectious_period_hari,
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
      if (definition.key === "zoonosis_terkait") continue;
      if (!(definition.key in values)) {
        values[definition.key] = definition.type === "multiselect" || definition.type === "list"
          ? []
          : definition.type === "boolean"
            ? false
            : "";
      }
    }
  }
  return values;
};

const dateFieldKeys = new Set(
  formSections.flatMap((section) => section.fields).filter((definition) => definition.type === "date").map((definition) => definition.key),
);

/**
 * Menyelaraskan nilai tanggal lama (yang mungkin masih menyimpan jam) menjadi
 * format YYYY-MM-DD agar input date tidak tampil kosong dan laporan tidak
 * menampilkan jam yang sudah dihapus.
 */
export function normalizeLegacyDates(investigation: Investigation): Investigation {
  let changed = false;
  const fields = { ...investigation.fields };
  let tables = investigation.tables;
  for (const key of dateFieldKeys) {
    const value = fields[key];
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}[T\s]/.test(value)) {
      fields[key] = value.slice(0, 10);
      changed = true;
    }
  }
  // Data lama menyimpan nama pemilik sebagai satu teks; ubah ke daftar agar bisa ditambah.
  if (typeof fields.pemilik_nama === "string") {
    const owner = fields.pemilik_nama.trim();
    fields.pemilik_nama = owner ? [owner] : [];
    changed = true;
  }
  // Data lama menyimpan pertanyaan penyakit serupa sebagai boolean; ubah ke pilihan Ya/Tidak ada.
  for (const key of ["penyakit_serupa_12bln", "penyakit_serupa_sekitar"]) {
    const value = fields[key];
    if (typeof value === "boolean") {
      fields[key] = value ? "Ya" : "Tidak ada";
      changed = true;
    }
  }
  // Data lama menyimpan satu laboratorium tujuan sebagai teks; pindahkan ke tabel agar bisa ditambah.
  if (typeof fields.lab_tujuan === "string") {
    const lab = fields.lab_tujuan.trim();
    delete fields.lab_tujuan;
    changed = true;
    if (lab) {
      const current = tables.lab_tujuan ?? [];
      if (!current.some((row) => String(row.lab_tujuan ?? "").trim() === lab)) {
        tables = { ...tables, lab_tujuan: [...current, { lab_tujuan: lab }] };
      }
    }
  }
  // Data lama memakai istilah "ambient" untuk suhu kirim normal.
  const specimenRows = tables.spesimen;
  if (specimenRows?.some((row) => row.suhu_kirim === "ambient")) {
    tables = {
      ...tables,
      spesimen: specimenRows.map((row) => row.suhu_kirim === "ambient" ? { ...row, suhu_kirim: "normal" } : row),
    };
    changed = true;
  }
  return changed ? { ...investigation, fields, tables } : investigation;
}

export function createInvestigation(): Investigation {
  const now = new Date();
  const day = todayInWib().replaceAll("-", "");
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

export const CATEGORY_INFEKSIUS = "Infeksius";

export const PARAMETER_DEFAULTS = {
  inkubasi_min_hari: 1,
  inkubasi_max_hari: 10,
  infectious_period_hari: 7,
  contact_rate: 5,
  prob_transmisi: 0.3,
} as const;

export type ParameterKey = keyof typeof PARAMETER_DEFAULTS;

export const PARAMETER_LABELS: Record<ParameterKey, string> = {
  inkubasi_min_hari: "Inkubasi minimum",
  inkubasi_max_hari: "Inkubasi maksimum",
  infectious_period_hari: "Periode infeksius",
  contact_rate: "Laju kontak per hewan / hari",
  prob_transmisi: "Probabilitas transmisi",
};

export const DEFAULT_PARAMETER_NOTE = "nilai bawaan, belum diverifikasi";

export type ParameterState = {
  key: ParameterKey;
  label: string;
  value: number | null;
  isDefault: boolean;
  raw: string;
  invalid: boolean;
};

export type EpidemiologyParameters = {
  incubationMin: ParameterState;
  incubationMax: ParameterState;
  infectiousPeriod: ParameterState;
  contactRate: ParameterState;
  transmission: ParameterState;
  /** Parameter inti R0/SIR (kontak, transmisi, periode infeksius) lengkap dan valid. */
  valid: boolean;
  usesDefault: boolean;
  invalidKeys: ParameterKey[];
};

/**
 * Mengambil parameter epidemiologi dari Lampiran & parameter. Isian kosong
 * memakai nilai bawaan yang ditandai "nilai bawaan, belum diverifikasi";
 * isian yang tidak valid tidak diganti diam-diam.
 */
export function resolveEpidemiologyParameters(fields: Record<string, FieldValue>): EpidemiologyParameters {
  const build = (
    key: ParameterKey,
    rule: { min?: number; exclusiveMin?: number; max?: number },
  ): ParameterState => {
    const rawValue = fields[key];
    const raw = rawValue === undefined || rawValue === null ? "" : String(rawValue).trim();
    const fallback = PARAMETER_DEFAULTS[key];
    if (!raw) {
      return { key, label: PARAMETER_LABELS[key], value: fallback, isDefault: true, raw, invalid: false };
    }
    const numeric = Number(raw);
    const invalid =
      !Number.isFinite(numeric)
      || (rule.min !== undefined && numeric < rule.min)
      || (rule.exclusiveMin !== undefined && numeric <= rule.exclusiveMin)
      || (rule.max !== undefined && numeric > rule.max);
    return {
      key,
      label: PARAMETER_LABELS[key],
      value: invalid ? null : numeric,
      // Nilai yang sama dengan bawaan tetap ditandai belum diverifikasi.
      isDefault: !invalid && numeric === fallback,
      raw,
      invalid,
    };
  };

  const incubationMin = build("inkubasi_min_hari", { min: 0 });
  const incubationMax = build("inkubasi_max_hari", { min: 0 });
  const infectiousPeriod = build("infectious_period_hari", { exclusiveMin: 0 });
  const contactRate = build("contact_rate", { min: 0 });
  const transmission = build("prob_transmisi", { min: 0, max: 1 });
  const states = [incubationMin, incubationMax, infectiousPeriod, contactRate, transmission];
  const valid = !infectiousPeriod.invalid && !contactRate.invalid && !transmission.invalid
    && infectiousPeriod.value !== null && contactRate.value !== null && transmission.value !== null;
  return {
    incubationMin,
    incubationMax,
    infectiousPeriod,
    contactRate,
    transmission,
    valid,
    usesDefault: states.some((state) => state.isDefault),
    invalidKeys: states.filter((state) => state.invalid).map((state) => state.key),
  };
}

export function getKategoriPenyebab(investigation: Investigation): string {
  const value = investigation.fields.kategori_penyebab;
  return typeof value === "string" ? value.trim() : "";
}

export function isInfectiousCause(investigation: Investigation): boolean {
  return getKategoriPenyebab(investigation) === CATEGORY_INFEKSIUS;
}

const POPULATION_RATE_REASON = "Populasi berisiko kosong atau 0.";
const SICK_RATE_REASON = "Belum ada hewan sakit.";

function percentage(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

export type InvestigationTotals = {
  population: number;
  sick: number;
  dead: number;
  culled: number;
  healthy: number;
  morbidity: number | null;
  morbidityReason: string | null;
  mortality: number | null;
  mortalityReason: string | null;
  cfr: number | null;
  cfrReason: string | null;
};

export function getTotals(investigation: Investigation): InvestigationTotals {
  const rows = investigation.tables.populasi ?? [];
  const totals = rows.reduce(
    (result, row) => ({
      population: result.population + safeCount(row.populasi_berisiko),
      sick: result.sick + safeCount(row.jml_sakit),
      dead: result.dead + safeCount(row.jml_mati),
      culled: result.culled + safeCount(row.jml_dipotong_paksa),
      healthy: result.healthy + calculateHealthyPopulation(row),
    }),
    { population: 0, sick: 0, dead: 0, culled: 0, healthy: 0 },
  );
  const morbidity = percentage(totals.sick, totals.population);
  const mortality = percentage(totals.dead, totals.population);
  const cfr = percentage(totals.dead, totals.sick);
  return {
    ...totals,
    morbidity,
    morbidityReason: morbidity === null ? POPULATION_RATE_REASON : null,
    mortality,
    mortalityReason: mortality === null ? POPULATION_RATE_REASON : null,
    cfr,
    cfrReason: cfr === null ? SICK_RATE_REASON : null,
  };
}

/**
 * Mengubah nilai isian menjadi angka yang aman untuk perhitungan. Nilai kosong,
 * bukan angka, negatif, atau tak hingga dianggap 0 agar tabel dan grafik tidak
 * pernah menampilkan NaN/Infinity.
 */
function safeCount(value: unknown): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
}

/** Pembulatan satu desimal tanpa overflow untuk angka yang sangat besar. */
function round1(value: number): number {
  return Number.isFinite(value) ? Number(value.toFixed(1)) : 0;
}

export function calculateHealthyPopulation(row: FormRow): number {
  return Math.max(
    0,
    safeCount(row.populasi_berisiko)
      - safeCount(row.jml_sakit)
      - safeCount(row.jml_mati)
      - safeCount(row.jml_dipotong_paksa),
  );
}

export function getHealthyPopulation(investigation: Investigation): number {
  return (investigation.tables.populasi ?? []).reduce(
    (sum, row) => sum + calculateHealthyPopulation(row),
    0,
  );
}

/**
 * Cakupan vaksinasi = jumlah hewan divaksin ÷ populasi berisiko spesies yang
 * sama × 100. Penyebut 0 menghasilkan null (ditampilkan "—").
 */
export function calculateVaccinationCoverage(vaccinated: unknown, speciesPopulation: number): number | null {
  if (vaccinated === "" || vaccinated === undefined || vaccinated === null) return null;
  const count = Number(vaccinated);
  if (!Number.isFinite(count) || count < 0 || !Number.isFinite(speciesPopulation) || speciesPopulation <= 0) return null;
  return (count / speciesPopulation) * 100;
}

export function formatCoverage(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "";
  return String(Math.round(value * 10) / 10);
}

export type SpeciesIdentity = { raw: string; key: string; display: string };

function speciesIdentity(row: FormRow): SpeciesIdentity {
  const raw = String(row.spesies ?? "").trim();
  const other = String(row.spesies_lain ?? "").trim();
  const display = other || (raw === "lain" ? "Lain" : raw) || "Belum dipilih";
  return { raw: raw.toLowerCase(), key: display.toLowerCase(), display };
}

function populationRowsForCoverage(investigation: Investigation) {
  return (investigation.tables.populasi ?? []).map((row, index) => ({
    index,
    identity: speciesIdentity(row),
    population: safeCount(row.populasi_berisiko),
  }));
}

function resolveVaccinationPopulation(investigation: Investigation, speciesValue: unknown): number | null {
  const rows = populationRowsForCoverage(investigation);
  const value = String(speciesValue ?? "").trim().toLowerCase();
  if (!value) {
    return rows.length === 1 ? rows[0].population : null;
  }
  if (rows.length === 1 && rows[0].identity.raw === "lain") {
    return rows[0].population;
  }
  const matched = rows.find((row) => row.identity.raw === value || row.identity.key === value);
  return matched ? matched.population : null;
}

export function getVaccinationRowCoverage(investigation: Investigation, row: FormRow): number | null {
  const speciesValue = row.spesies;
  const hasSpecies = String(speciesValue ?? "").trim() !== "";
  if (!hasSpecies) {
    const rows = populationRowsForCoverage(investigation);
    if (rows.length !== 1) return null;
  }
  const population = resolveVaccinationPopulation(investigation, speciesValue);
  if (population === null) return null;
  return calculateVaccinationCoverage(row.jml_hewan, population);
}

export function syncVaccinationCoverage(investigation: Investigation): Investigation {
  const rows = investigation.tables.vaksinasi;
  if (!rows) return investigation;
  return {
    ...investigation,
    tables: {
      ...investigation.tables,
      vaksinasi: rows.map((row) => ({
        ...row,
        cakupan_pct: formatCoverage(getVaccinationRowCoverage(investigation, row)),
      })),
    },
  };
}

export function syncPopulationHealthy(investigation: Investigation): Investigation {
  const rows = investigation.tables.populasi;
  if (!rows || rows.length === 0) return investigation;
  return {
    ...investigation,
    tables: {
      ...investigation.tables,
      populasi: rows.map((row) => ({
        ...row,
        jml_sehat_saat_ini: String(calculateHealthyPopulation(row)),
      })),
    },
  };
}

export function syncLineListingDate(
  rows: FormRow[],
  column: string,
  previousDate: string,
  nextDate: string,
): FormRow[] {
  if (!nextDate || previousDate === nextDate) return rows;
  let changed = false;
  const updated = rows.map((row) => {
    const current = row[column] ?? "";
    if (current !== "" && current !== previousDate) return row;
    if (current === nextDate) return row;
    changed = true;
    return { ...row, [column]: nextDate };
  });
  return changed ? updated : rows;
}

export function syncLineListingVillage(rows: FormRow[], previousVillage: string, nextVillage: string): FormRow[] {
  if (previousVillage === nextVillage) return rows;
  let changed = false;
  const updated = rows.map((row) => {
    const current = row.desa_kasus ?? "";
    if (current !== "" && current !== previousVillage) return row;
    if (current === nextVillage) return row;
    changed = true;
    return { ...row, desa_kasus: nextVillage };
  });
  return changed ? updated : rows;
}

export function syncLineListingFirstSickDate(
  rows: FormRow[],
  previousDate: string,
  nextDate: string,
): FormRow[] {
  return syncLineListingDate(rows, "tgl_sakit", previousDate, nextDate);
}

export function nextUnusedAnimalId(animalIds: string[], usedIds: string[]): string | undefined {
  const used = new Set(usedIds.map((id) => id.trim()).filter(Boolean));
  return animalIds.find((id) => !used.has(id));
}

/**
 * Semua ID hewan bersumber dari Bagian D (Populasi & kasus): kolom ID hewan
 * pada line listing dan field "ID hewan pertama sakit". Tabel turunan seperti
 * Pemeriksaan fisik hanya memakai daftar ini, bukan menjadi sumber ID baru.
 */
export function getAnimalIds(investigation: Investigation): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const push = (value: unknown) => {
    const id = String(value ?? "").trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    result.push(id);
  };
  for (const row of investigation.tables.line_listing ?? []) push(row.id_hewan);
  push(investigation.fields.id_hewan_pertama_sakit);
  return result;
}

const ANIMAL_ID_SYNC_TABLES = ["timeline", "pemeriksaan_fisik"] as const;

function tableDefinition(key: string): TableDefinition | undefined {
  for (const section of formSections) {
    const table = section.tables?.find((item) => item.key === key);
    if (table) return table;
  }
  return undefined;
}

/**
 * Menyelaraskan tabel turunan yang memakai ID hewan (Perkembangan kasus dan
 * Pemeriksaan fisik) dengan ID hewan pada bagian Populasi & kasus: setiap ID
 * hewan otomatis mendapat baris, dan baris kosong yang ID-nya sudah tidak ada
 * dibersihkan tanpa menghapus baris yang sudah berisi data.
 */
export function syncAnimalIdTables(investigation: Investigation): Investigation {
  const sourceIds: string[] = [];
  const seen = new Set<string>();
  const addSource = (value: unknown) => {
    const id = String(value ?? "").trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    sourceIds.push(id);
  };
  for (const row of investigation.tables.line_listing ?? []) addSource(row.id_hewan);
  addSource(investigation.fields.id_hewan_pertama_sakit);

  let tables = investigation.tables;
  let changed = false;
  for (const tableKey of ANIMAL_ID_SYNC_TABLES) {
    const definition = tableDefinition(tableKey);
    if (!definition) continue;
    const rows = tables[tableKey] ?? [];
    const keptRows = rows.filter((row) => {
      const id = String(row.id_hewan ?? "").trim();
      if (!id || seen.has(id)) return true;
      return Object.entries(row).some(
        ([key, value]) => key !== "id_hewan" && String(value ?? "").trim() !== "",
      );
    });
    const present = new Set(keptRows.map((row) => String(row.id_hewan ?? "").trim()).filter(Boolean));
    const additions: FormRow[] = [];
    for (const id of sourceIds) {
      if (present.has(id)) continue;
      present.add(id);
      const row: FormRow = Object.fromEntries(definition.columns.map((column) => [column.key, ""]));
      row.id_hewan = id;
      additions.push(row);
    }
    const nextRows = [...keptRows, ...additions];
    if (nextRows.length !== rows.length) {
      tables = { ...tables, [tableKey]: nextRows };
      changed = true;
    }
  }
  return changed ? { ...investigation, tables } : investigation;
}

export function getPopulationSpecies(investigation: Investigation): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const row of investigation.tables.populasi ?? []) {
    const raw = (row.spesies_lain || (row.spesies === "lain" ? "" : row.spesies) || "").trim();
    if (!raw || seen.has(raw)) continue;
    seen.add(raw);
    result.push(raw);
  }
  return result;
}

export type SpeciesCalculation = {
  species: string;
  population: number;
  sick: number;
  dead: number;
  culled: number;
  healthy: number;
  morbidity: number | null;
  morbidityReason: string | null;
  mortality: number | null;
  mortalityReason: string | null;
  cfr: number | null;
  cfrReason: string | null;
  vaccinated: number | null;
  vaccinationCoverage: number | null;
  vaccinationReason: string | null;
  vaccinationExcess: boolean;
};

export type SpeciesTotal = Omit<SpeciesCalculation, "species"> & { species: "Total" };

export type SpeciesTable = {
  rows: SpeciesCalculation[];
  total: SpeciesTotal;
};

function vaccinationRecordForSpecies(
  identity: SpeciesIdentity,
  allRows: FormRow[],
  singlePopulation: boolean,
): { vaccinated: number | null; reason: string | null } {
  const matched = allRows.filter((row) => {
    const value = String(row.spesies ?? "").trim().toLowerCase();
    if (!value) return singlePopulation;
    return value === identity.raw || value === identity.key;
  });
  if (matched.length === 0) {
    return { vaccinated: null, reason: "Belum ada data vaksinasi untuk spesies ini." };
  }
  const vaccinated = matched.reduce((sum, row) => sum + safeCount(row.jml_hewan), 0);
  return { vaccinated, reason: null };
}

export function getSpeciesTable(investigation: Investigation): SpeciesTable {
  const populationRows = investigation.tables.populasi ?? [];
  const vaccinationRows = investigation.tables.vaksinasi ?? [];
  const singlePopulation = populationRows.length === 1;
  let totalVaccinated: number | null = null;
  const rows: SpeciesCalculation[] = populationRows.map((row) => {
    const identity = speciesIdentity(row);
    const population = safeCount(row.populasi_berisiko);
    const sick = safeCount(row.jml_sakit);
    const dead = safeCount(row.jml_mati);
    const culled = safeCount(row.jml_dipotong_paksa);
    const healthy = calculateHealthyPopulation(row);
    const morbidity = percentage(sick, population);
    const mortality = percentage(dead, population);
    const cfr = percentage(dead, sick);
    const record = vaccinationRecordForSpecies(identity, vaccinationRows, singlePopulation);
    const vaccinationCoverage = record.vaccinated === null
      ? null
      : calculateVaccinationCoverage(record.vaccinated, population);
    let vaccinationReason: string | null = null;
    if (record.reason) vaccinationReason = record.reason;
    else if (vaccinationCoverage === null) vaccinationReason = population <= 0 ? "Populasi berisiko spesies ini kosong atau 0." : "Jumlah hewan divaksin belum diisi.";
    if (record.vaccinated !== null) {
      totalVaccinated = (totalVaccinated ?? 0) + record.vaccinated;
    }
    return {
      species: identity.display,
      population,
      sick,
      dead,
      culled,
      healthy,
      morbidity,
      morbidityReason: morbidity === null ? POPULATION_RATE_REASON : null,
      mortality,
      mortalityReason: mortality === null ? POPULATION_RATE_REASON : null,
      cfr,
      cfrReason: cfr === null ? SICK_RATE_REASON : null,
      vaccinated: record.vaccinated,
      vaccinationCoverage,
      vaccinationReason,
      vaccinationExcess: vaccinationCoverage !== null && vaccinationCoverage > 100,
    };
  });

  const total = rows.reduce(
    (sum, row) => ({
      species: "Total" as const,
      population: sum.population + row.population,
      sick: sum.sick + row.sick,
      dead: sum.dead + row.dead,
      culled: sum.culled + row.culled,
      healthy: sum.healthy + row.healthy,
      vaccinated: sum.vaccinated === null && row.vaccinated === null ? null : (sum.vaccinated ?? 0) + (row.vaccinated ?? 0),
    }),
    {
      species: "Total" as const,
      population: 0,
      sick: 0,
      dead: 0,
      culled: 0,
      healthy: 0,
      vaccinated: null as number | null,
    },
  );
  const totalMorbidity = percentage(total.sick, total.population);
  const totalMortality = percentage(total.dead, total.population);
  const totalCfr = percentage(total.dead, total.sick);
  const totalCoverage = totalVaccinated === null ? null : calculateVaccinationCoverage(totalVaccinated, total.population);
  const totalVaccinationReason = totalVaccinated === null
    ? "Belum ada data vaksinasi."
    : totalCoverage === null
      ? POPULATION_RATE_REASON
      : null;
  return {
    rows,
    total: {
      ...total,
      vaccinated: totalVaccinated,
      morbidity: totalMorbidity,
      morbidityReason: totalMorbidity === null ? POPULATION_RATE_REASON : null,
      mortality: totalMortality,
      mortalityReason: totalMortality === null ? POPULATION_RATE_REASON : null,
      cfr: totalCfr,
      cfrReason: totalCfr === null ? SICK_RATE_REASON : null,
      vaccinationCoverage: totalCoverage,
      vaccinationReason: totalVaccinationReason,
      vaccinationExcess: totalCoverage !== null && totalCoverage > 100,
    },
  };
}

export function getSpeciesCalculations(investigation: Investigation): SpeciesCalculation[] {
  return getSpeciesTable(investigation).rows;
}

export type SirPoint = { day: number; susceptible: number; infected: number; removed: number };

export type SirInitialState = {
  N: number;
  beta: number;
  gamma: number;
  I0: number;
  R0awal: number;
  S0: number;
};

export type Epidemiology = InvestigationTotals & {
  r0: number | null;
  r0Reason: string | null;
  r0Applicable: boolean;
  r0UsesDefault: boolean;
  sir: SirPoint[];
  sirApplicable: boolean;
  sirReason: string | null;
  peak: number;
  peakDay: number;
  params: EpidemiologyParameters;
  initial: SirInitialState | null;
};

function countRecoveredFromLineListing(investigation: Investigation): number {
  let recovered = 0;
  for (const row of investigation.tables.line_listing ?? []) {
    if (Object.values(row).every((value) => fieldText(value) === "")) continue;
    if (fieldText(row.status).toLowerCase() === "sembuh") recovered += 1;
  }
  return recovered;
}

export type PopulationCompartments = {
  population: number;
  sick: number;
  dead: number;
  culled: number;
  healthy: number;
  recovered: number;
  activeSick: number;
  removed: number;
  susceptible: number;
};

/**
 * Ringkasan kompartemen dari tabel Populasi per spesies (Bagian D) sebagai
 * pembanding kurva epidemik dan dasar tampilan SIR. Tabel populasi tidak
 * menyimpan tanggal kejadian sehingga kurva harian tetap memerlukan tanggal
 * sakit pada line listing; sembuh diambil dari baris line listing berstatus
 * sembuh karena tabel populasi tidak memiliki kolom sembuh.
 */
export function getPopulationCompartments(investigation: Investigation): PopulationCompartments {
  const total = getTotals(investigation);
  const recovered = countRecoveredFromLineListing(investigation);
  const removed = Math.max(0, total.dead + total.culled + recovered);
  const activeSick = Math.max(0, total.sick - total.dead - total.culled - recovered);
  const susceptible = Math.max(0, total.population - removed - activeSick);
  return {
    population: total.population,
    sick: total.sick,
    dead: total.dead,
    culled: total.culled,
    healthy: total.healthy,
    recovered,
    activeSick,
    removed,
    susceptible,
  };
}

/**
 * Estimasi R0 dan simulasi SIR 30 hari.
 *
 * R0 = laju kontak × probabilitas transmisi (desimal) × periode infeksius.
 * Hanya dihitung untuk penyebab Infeksius dengan populasi tersedia dan
 * parameter yang valid; parameter kosong memakai nilai bawaan yang ditandai.
 * Model SIR memakai langkah harian Euler sederhana sesuai spesifikasi.
 */
export function getEpidemiology(investigation: Investigation, horizon = 30): Epidemiology {
  const total = getTotals(investigation);
  const days = Math.min(365, Math.max(1, Math.round(Number.isFinite(horizon) ? horizon : 30)));
  const fields = investigation.fields;
  const params = resolveEpidemiologyParameters(fields);
  const category = getKategoriPenyebab(investigation);
  const hasPopulation = total.population > 0;

  let r0: number | null = null;
  let r0Reason: string | null = null;
  if (category !== CATEGORY_INFEKSIUS) {
    r0Reason = category === "" || category === "Belum diketahui"
      ? "Kategori penyebab belum diketahui; R₀ hanya dihitung untuk penyakit infeksius."
      : "R₀ tidak berlaku untuk penyakit non-infeksius.";
  } else if (!hasPopulation) {
    r0Reason = "Populasi berisiko belum diisi.";
  } else if (!params.valid) {
    r0Reason = "Parameter penularan belum lengkap atau tidak valid.";
  } else {
    const estimate = (params.contactRate.value ?? 0) * (params.transmission.value ?? 0) * (params.infectiousPeriod.value ?? 0);
    if (Number.isFinite(estimate)) r0 = estimate;
    else r0Reason = "Estimasi R₀ tidak dapat dihitung dari parameter yang dimasukkan.";
  }
  const r0Applicable = category === CATEGORY_INFEKSIUS && hasPopulation && params.valid && r0 !== null;

  let sirReason: string | null = null;
  if (category !== CATEGORY_INFEKSIUS) {
    sirReason = category === "" || category === "Belum diketahui"
      ? "Model SIR tidak berlaku: kategori penyebab belum diketahui."
      : "Model SIR tidak berlaku untuk penyebab non-infeksius.";
  } else if (!hasPopulation) {
    sirReason = "Model SIR memerlukan populasi berisiko.";
  } else if (!params.valid) {
    sirReason = "Model SIR memerlukan parameter penularan yang valid.";
  }
  const sirApplicable = sirReason === null && r0Applicable;

  let initial: SirInitialState | null = null;
  const sir: SirPoint[] = [];
  let peak = 0;
  let peakDay = 0;

  if (sirApplicable) {
    const N = total.population;
    const beta = (params.contactRate.value ?? 0) * (params.transmission.value ?? 0);
    const gamma = 1 / (params.infectiousPeriod.value ?? 1);
    const recovered = countRecoveredFromLineListing(investigation);
    const removedInitial = Math.max(0, total.dead + total.culled + recovered);
    const activeSick = Math.max(0, total.sick - total.dead - total.culled - recovered);
    let I = Math.max(1, activeSick);
    if (I > N) I = N;
    const S0 = Math.max(0, N - I - removedInitial);
    initial = { N, beta, gamma, I0: I, R0awal: removedInitial, S0 };
    if (Number.isFinite(beta) && Number.isFinite(gamma) && Number.isFinite(S0)) {
      let S = S0;
      let R = removedInitial;
      let peakRaw = -1;
      for (let day = 1; day <= days; day += 1) {
        const infeksiBaru = Math.min(S, (beta * S * I) / N);
        const pulih = Math.min(I, gamma * I);
        const nextS = Math.max(0, S - infeksiBaru);
        const nextI = Math.max(0, I + infeksiBaru - pulih);
        const nextR = R + pulih;
        if (!Number.isFinite(nextS) || !Number.isFinite(nextI) || !Number.isFinite(nextR)) break;
        S = nextS;
        I = nextI;
        R = nextR;
        sir.push({
          day,
          susceptible: round1(S),
          infected: round1(I),
          removed: round1(R),
        });
        if (I > peakRaw) {
          peakRaw = I;
          peak = Math.round(I);
          peakDay = day;
        }
      }
    }
  } else {
    sirReason ??= "Model SIR tidak dapat dihitung.";
  }

  return {
    ...total,
    r0,
    r0Reason,
    r0Applicable,
    r0UsesDefault: params.usesDefault,
    sir,
    sirApplicable,
    sirReason,
    peak,
    peakDay,
    params,
    initial,
  };
}

export type InvestigationTime = {
  firstSick: string | null;
  lastCase: string | null;
  lastCaseSource: "field" | "kurva_epidemik" | "line_listing" | null;
  firstDead: string | null;
  reported: string | null;
  durationDays: number | null;
  reportDelay: number | null;
};

/**
 * Ringkasan waktu investigasi:
 * - durasi = kasus terakhir − pertama sakit + 1 hari;
 * - kasus terakhir memakai tanggal sakit terbaru di line listing bila kosong;
 * - jeda lapor = tanggal laporan − pertama sakit (boleh negatif).
 */
export function getInvestigationTime(investigation: Investigation): InvestigationTime {
  const fields = investigation.fields;
  const firstSickDate = parseIsoDay(fieldText(fields.tgl_hewan_pertama_sakit));
  const lastCaseField = parseIsoDay(fieldText(fields.tgl_kasus_terakhir));
  let lastCaseDate = lastCaseField;
  let lastCaseSource: InvestigationTime["lastCaseSource"] = lastCaseField ? "field" : null;
  if (!lastCaseDate) {
    let latest: Date | null = null;
    let latestSource: InvestigationTime["lastCaseSource"] = null;
    for (const row of investigation.tables.kurva_epidemik ?? []) {
      if ((Number(row.jumlah_kasus) || 0) <= 0) continue;
      const onset = parseIsoDay(fieldText(row.tanggal));
      if (onset && (!latest || onset > latest)) {
        latest = onset;
        latestSource = "kurva_epidemik";
      }
    }
    for (const row of investigation.tables.line_listing ?? []) {
      if (fieldText(row.status).toLowerCase() === "sehat") continue;
      const onset = parseIsoDay(fieldText(row.tgl_sakit));
      if (onset && (!latest || onset > latest)) {
        latest = onset;
        latestSource = "line_listing";
      }
    }
    if (latest) {
      lastCaseDate = latest;
      lastCaseSource = latestSource;
    }
  }
  const firstDeadDate = parseIsoDay(fieldText(fields.tgl_hewan_pertama_mati));
  const reportedDate = parseIsoDay(fieldText(fields.tgl_laporan_diterima));
  const durationDays = firstSickDate && lastCaseDate
    ? Math.round((lastCaseDate.getTime() - firstSickDate.getTime()) / 86_400_000) + 1
    : null;
  const reportDelay = firstSickDate && reportedDate
    ? Math.round((reportedDate.getTime() - firstSickDate.getTime()) / 86_400_000)
    : null;
  return {
    firstSick: firstSickDate ? isoDay(firstSickDate) : null,
    lastCase: lastCaseDate ? isoDay(lastCaseDate) : null,
    lastCaseSource,
    firstDead: firstDeadDate ? isoDay(firstDeadDate) : null,
    reported: reportedDate ? isoDay(reportedDate) : null,
    durationDays,
    reportDelay,
  };
}

export type VillageCase = { name: string; cases: number };

/** Kasus per desa dari line listing; desa kasus baris kosong memakai desa Bagian B. */
export function getCasesPerVillage(investigation: Investigation): VillageCase[] {
  const fallback = fieldText(investigation.fields.desa).trim();
  const counts = new Map<string, number>();
  for (const row of investigation.tables.line_listing ?? []) {
    if (Object.values(row).every((value) => fieldText(value) === "")) continue;
    if (fieldText(row.status).toLowerCase() === "sehat") continue;
    // Data lama dapat memakai desa_lokasi; kolom baru adalah desa_kasus.
    const village = fieldText(row.desa_kasus).trim() || fieldText(row.desa_lokasi).trim() || fallback;
    if (!village) continue;
    counts.set(village, (counts.get(village) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, cases]) => ({ name, cases }))
    .sort((a, b) => b.cases - a.cases || a.name.localeCompare(b.name));
}

export type LineListingSummary = {
  totalRows: number;
  caseRows: number;
  healthyRows: number;
  datedCases: number;
  undatedCases: number;
  byStatus: { sakit: number; mati: number; sembuh: number; sehat: number };
  warnings: string[];
};

export function getLineListingSummary(investigation: Investigation): LineListingSummary {
  const rows = (investigation.tables.line_listing ?? []).filter(
    (row) => !Object.values(row).every((value) => fieldText(value) === ""),
  );
  const byStatus = { sakit: 0, mati: 0, sembuh: 0, sehat: 0 };
  let caseRows = 0;
  let datedCases = 0;
  let undatedCases = 0;
  for (const row of rows) {
    const status = fieldText(row.status).toLowerCase();
    if (status === "sakit") byStatus.sakit += 1;
    else if (status === "mati") byStatus.mati += 1;
    else if (status === "sembuh") byStatus.sembuh += 1;
    else if (status === "sehat") byStatus.sehat += 1;
    if (status === "sehat") continue;
    caseRows += 1;
    if (parseIsoDay(fieldText(row.tgl_sakit))) datedCases += 1;
    else undatedCases += 1;
  }
  const totals = getTotals(investigation);
  const warnings: string[] = [];
  if (caseRows > 0 && caseRows !== totals.sick) {
    warnings.push(
      `Jumlah line listing (${caseRows.toLocaleString("id-ID")} hewan kasus) berbeda dengan total hewan sakit pada tabel populasi (${totals.sick.toLocaleString("id-ID")}). Data tidak diubah otomatis.`,
    );
  }
  return {
    totalRows: rows.length,
    caseRows,
    healthyRows: byStatus.sehat,
    datedCases,
    undatedCases,
    byStatus,
    warnings,
  };
}

/**
 * Tanggal acuan proyeksi SIR: hari ke-1 dihitung dari tanggal kasus terakhir,
 * lalu tanggal hewan pertama sakit, lalu tanggal laporan diterima. Dipakai untuk
 * menampilkan tanggal kalender pada tooltip grafik.
 */
export function getSirAnchorDate(fields: Record<string, FieldValue>): string | null {
  for (const key of ["tgl_kasus_terakhir", "tgl_hewan_pertama_sakit", "tgl_laporan_diterima", "tgl_investigasi_mulai"]) {
    const value = fields[key];
    if (typeof value === "string" && parseIsoDay(value)) return value.slice(0, 10);
  }
  return null;
}

export type NewCaseTrendPoint = {
  date: string;
  label: string;
  full: string;
  kasus: number;
};

const shortDayFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });
const longDayFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" });

function parseIsoDay(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day, 12);
  if (
    Number.isNaN(parsed.getTime())
    || parsed.getFullYear() !== year
    || parsed.getMonth() !== month - 1
    || parsed.getDate() !== day
  ) return null;
  return parsed;
}

function isoDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * Tren kasus baru per hari untuk dashboard.
 *
 * Sumber utama adalah tanggal sakit pada line listing (status "sehat" tidak
 * dihitung). Bila sebuah investigasi belum punya baris line listing bertanggal,
 * jumlah hewan sakit pada tabel populasi ditempatkan pada tanggal hewan
 * pertama sakit agar data yang sudah diisi tetap terlihat.
 */
export function getNewCaseTrend(investigations: Investigation[], windowDays = 14): NewCaseTrendPoint[] {
  const days = Math.max(1, Math.round(windowDays));
  const counts = new Map<string, number>();
  let latest = 0;

  const record = (onset: Date, cases: number) => {
    const key = isoDay(onset);
    counts.set(key, (counts.get(key) ?? 0) + cases);
    if (onset.getTime() > latest) latest = onset.getTime();
  };

  for (const investigation of investigations) {
    if (investigation.status === "archived") continue;
    const aggregate: { onset: Date; cases: number }[] = [];
    for (const row of investigation.tables.kurva_epidemik ?? []) {
      const cases = Math.floor(Number(row.jumlah_kasus) || 0);
      const onset = parseIsoDay(fieldText(row.tanggal));
      if (onset && cases > 0) aggregate.push({ onset, cases });
    }
    if (aggregate.length > 0) {
      for (const entry of aggregate) record(entry.onset, entry.cases);
      continue;
    }
    const datedCases: Date[] = [];
    for (const row of investigation.tables.line_listing ?? []) {
      if (fieldText(row.status).toLowerCase() === "sehat") continue;
      const onset = parseIsoDay(fieldText(row.tgl_sakit));
      if (onset) datedCases.push(onset);
    }
    if (datedCases.length > 0) {
      for (const onset of datedCases) record(onset, 1);
      continue;
    }

    const firstSick = parseIsoDay(fieldText(investigation.fields.tgl_hewan_pertama_sakit));
    if (!firstSick) continue;
    const sick = (investigation.tables.populasi ?? []).reduce(
      (total, row) => total + Math.max(Number(row.jml_sakit) || 0, 0),
      0,
    );
    if (sick > 0) record(firstSick, sick);
  }

  if (!latest) return [];
  const end = new Date(latest);

  const points: NewCaseTrendPoint[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(end.getFullYear(), end.getMonth(), end.getDate() - offset, 12);
    const key = isoDay(day);
    points.push({
      date: key,
      label: shortDayFormat.format(day),
      full: longDayFormat.format(day),
      kasus: counts.get(key) ?? 0,
    });
  }
  return points;
}

export type ValidationIssue = {
  message: string;
  sectionId: string;
  sectionIndex: number;
  fieldKey?: string;
  tableKey?: string;
  severity?: "error" | "warning";
};

export function textListValues(value: FieldValue | undefined): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

function matchesFieldCondition(condition: FieldCondition, fields: Record<string, FieldValue>): boolean {
  const value = fields[condition.key];
  if (condition.includes !== undefined) {
    return Array.isArray(value)
      ? value.map((item) => String(item)).includes(condition.includes)
      : value === condition.includes;
  }
  if (condition.minCount !== undefined) return textListValues(value).length >= condition.minCount;
  if (condition.equals !== undefined) return typeof value === "string" && value === condition.equals;
  return true;
}

export function isFieldVisible(definition: FieldDefinition, fields: Record<string, FieldValue>): boolean {
  if (definition.hideWhen && matchesFieldCondition(definition.hideWhen, fields)) return false;
  if (!definition.showWhen) return true;
  return matchesFieldCondition(definition.showWhen, fields);
}

/**
 * Menggabungkan pilihan multiselect dengan isian "Lainnya" bila opsi Lain dipilih,
 * mis. "Lain (Pasar tradisional)" untuk ditampilkan pada laporan dan ringkasan.
 */
export const SAKIT_DEFINITION_NOTE =
  "Sakit = jumlah kumulatif hewan yang pernah sakit, termasuk yang kemudian mati, dipotong paksa, atau sembuh.";

export function fieldSelectionValues(
  fields: Record<string, FieldValue>,
  key: string,
  detailKey: string,
  otherOption = "Lain",
): string[] {
  const base = Array.isArray(fields[key]) ? fields[key].map((item) => String(item)).filter(Boolean) : [];
  const detailValue = fields[detailKey];
  const detail = typeof detailValue === "string" ? detailValue.trim() : "";
  if (!detail) return base;
  return base.map((item) => item === otherOption ? `${item} (${detail})` : item);
}

function sectionTarget(key: string, kind: "field" | "table"): { section: FormSection; index: number } {
  const index = formSections.findIndex((section) => kind === "field"
    ? section.fields.some((definition) => definition.key === key)
    : (section.tables ?? []).some((table) => table.key === key));
  const safeIndex = Math.max(index, 0);
  return { section: formSections[safeIndex] ?? formSections[0], index: safeIndex };
}

function fieldIssue(key: string, message: string): ValidationIssue {
  const { section, index } = sectionTarget(key, "field");
  return { message, sectionId: section.id, sectionIndex: index, fieldKey: key };
}

function tableIssue(key: string, message: string): ValidationIssue {
  const { section, index } = sectionTarget(key, "table");
  return { message, sectionId: section.id, sectionIndex: index, tableKey: key };
}

export function validationFindings(investigation: Investigation): ValidationIssue[] {
  const findings: ValidationIssue[] = [];
  const fields = investigation.fields;
  const zoonosisSkipped = !isZoonosisCase(investigation);
  const isSkippedZoonosisField = (section: FormSection, key: string) =>
    zoonosisSkipped && section.id === "K" && key !== "zoonosis_terkait";
  for (const section of formSections) {
    const sectionIndex = formSections.indexOf(section);
    for (const definition of section.fields) {
      if (isSkippedZoonosisField(section, definition.key)) continue;
      if (!isFieldVisible(definition, fields)) continue;
      const value = fields[definition.key];
      const blank = Array.isArray(value)
        ? value.every((item) => String(item).trim() === "")
        : typeof value === "string"
          ? value.trim() === ""
          : value === false || value === undefined;
      if (definition.required && blank) {
        findings.push({
          message: `${definition.label} wajib diisi.`,
          sectionId: section.id,
          sectionIndex,
          fieldKey: definition.key,
        });
      }
      const numericBlank = typeof value === "string" && value.trim() === "";
      if ((definition.type === "number" || definition.type === "decimal") && !numericBlank && value !== undefined) {
        const numericValue = Number(value);
        if (!Number.isFinite(numericValue)) {
          findings.push({
            message: `${definition.label} harus berupa angka.`,
            sectionId: section.id,
            sectionIndex,
            fieldKey: definition.key,
          });
        } else if (definition.min !== undefined && numericValue < definition.min) {
          findings.push({
            message: `${definition.label} minimal ${definition.min}.`,
            sectionId: section.id,
            sectionIndex,
            fieldKey: definition.key,
          });
        } else if (definition.max !== undefined && numericValue > definition.max) {
          findings.push({
            message: `${definition.label} maksimal ${definition.max}.`,
            sectionId: section.id,
            sectionIndex,
            fieldKey: definition.key,
          });
        }
      }
    }
  }
  for (const key of ["kabupaten", "kecamatan", "desa", "pemilik_nama", "tgl_hewan_pertama_sakit", "pola_penyebaran"]) {
    const value = fields[key];
    const missing = Array.isArray(value) ? textListValues(value).length === 0 : typeof value !== "string" || value.trim() === "";
    if (missing) {
      const label = formSections.flatMap((section) => section.fields).find((definition) => definition.key === key)?.label ?? key;
      findings.push(fieldIssue(key, `${label} wajib diisi.`));
    }
  }
  const populations = investigation.tables.populasi ?? [];
  if (!populations.some((row) => Number(row.populasi_berisiko) > 0)) {
    findings.push(tableIssue("populasi", "Minimal satu spesies dengan populasi berisiko lebih dari 0 harus diisi."));
  }
  if (!(fields.tanda_klinis as string[] | undefined)?.length) findings.push(fieldIssue("tanda_klinis", "Pilih minimal satu tanda klinis."));
  if (!(fields.dasar_penetapan as string[] | undefined)?.length) findings.push(fieldIssue("dasar_penetapan", "Pilih minimal satu dasar penetapan."));
  if (!(fields.tindakan as string[] | undefined)?.length) findings.push(fieldIssue("tindakan", "Pilih minimal satu tindakan pengendalian."));
  if (!(investigation.tables.pengesahan ?? []).some((row) => row.peran === "ketua_tim" && String(row.nama ?? "").trim())) {
    findings.push(tableIssue("pengesahan", "Tambahkan pengesahan ketua tim."));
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
      if (raw !== "" && Number(raw) < 0) findings.push(tableIssue("populasi", `${label} tidak boleh negatif.`));
    }
    if (population <= 0) findings.push(tableIssue("populasi", "Populasi berisiko harus minimal 1."));
    if (!row.spesies) findings.push(tableIssue("populasi", "Pilih spesies untuk setiap baris populasi."));
    if (row.spesies === "lain" && !row.spesies_lain?.trim()) findings.push(tableIssue("populasi", "Nama spesies lain wajib diisi."));
    if (sick > population) findings.push(tableIssue("populasi", "Jumlah sakit tidak boleh melebihi populasi berisiko."));
    if (dead > sick) findings.push(tableIssue("populasi", "Jumlah mati tidak boleh melebihi jumlah sakit."));
    const culled = Number(row.jml_dipotong_paksa) || 0;
    if (dead + culled > population) {
      findings.push(tableIssue("populasi", "Jumlah mati dan dipotong paksa tidak boleh melebihi populasi berisiko."));
    }
  }
  for (const section of formSections) {
    for (const table of section.tables ?? []) {
      for (const column of table.columns) {
        if (column.type !== "number") continue;
        const hasNegative = (investigation.tables[table.key] ?? []).some((row) => {
          const raw = row[column.key];
          return raw !== "" && raw !== undefined && Number.isFinite(Number(raw)) && Number(raw) < 0;
        });
        if (hasNegative) {
          findings.push(tableIssue(table.key, `${column.label} pada tabel ${table.title} tidak boleh negatif.`));
        }
      }
    }
  }
  for (const row of investigation.tables.line_listing ?? []) {
    const sickDate = parseIsoDay(fieldText(row.tgl_sakit));
    const endDate = parseIsoDay(fieldText(row.tgl_mati_sembuh));
    if (sickDate && endDate && endDate < sickDate) {
      findings.push(tableIssue("line_listing", "Tanggal mati/sembuh pada line listing tidak boleh sebelum tanggal sakit."));
    }
  }
  const curveDates = new Set<string>();
  for (const row of investigation.tables.kurva_epidemik ?? []) {
    const date = parseIsoDay(fieldText(row.tanggal));
    if (!date) continue;
    const key = fieldText(row.tanggal).slice(0, 10);
    if (curveDates.has(key)) {
      findings.push({
        ...tableIssue("kurva_epidemik", "Tanggal mulai sakit pada tabel Kurva epidemik harian ganda; jumlah hewan digabung otomatis saat dihitung."),
        severity: "warning",
      });
      break;
    }
    curveDates.add(key);
  }
  for (const warning of getLineListingSummary(investigation).warnings) {
    findings.push({ ...tableIssue("line_listing", warning), severity: "warning" });
  }
  const receivedRaw = fields.tgl_laporan_diterima ? String(fields.tgl_laporan_diterima) : "";
  const investigationRaw = fields.tgl_investigasi_mulai ? String(fields.tgl_investigasi_mulai) : "";
  const received = receivedRaw ? new Date(receivedRaw).getTime() : NaN;
  const investigationDate = investigationRaw ? new Date(investigationRaw).getTime() : NaN;
  if (Number.isFinite(received) && Number.isFinite(investigationDate) && investigationDate < received) {
    findings.push(fieldIssue("tgl_investigasi_mulai", "Tanggal investigasi mulai tidak boleh sebelum tanggal laporan diterima."));
  }
  const firstSick = fields.tgl_hewan_pertama_sakit ? new Date(String(fields.tgl_hewan_pertama_sakit)).getTime() : NaN;
  const firstDead = fields.tgl_hewan_pertama_mati ? new Date(String(fields.tgl_hewan_pertama_mati)).getTime() : NaN;
  if (Number.isFinite(firstSick) && Number.isFinite(firstDead) && firstDead < firstSick) {
    findings.push(fieldIssue("tgl_hewan_pertama_mati", "Tanggal hewan pertama mati tidak boleh sebelum tanggal pertama sakit."));
  }
  const lastCase = fields.tgl_kasus_terakhir ? new Date(String(fields.tgl_kasus_terakhir)).getTime() : NaN;
  if (Number.isFinite(firstSick) && Number.isFinite(lastCase) && lastCase < firstSick) {
    findings.push(fieldIssue("tgl_kasus_terakhir", "Tanggal kasus terakhir tidak boleh sebelum tanggal pertama sakit."));
  }
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  for (const section of formSections) {
    const sectionIndex = formSections.indexOf(section);
    for (const definition of section.fields) {
      if (isSkippedZoonosisField(section, definition.key)) continue;
      if (!isFieldVisible(definition, fields)) continue;
      if (definition.type !== "date" && definition.type !== "datetime-local") continue;
      const value = fields[definition.key];
      if (value && new Date(String(value)).getTime() > today.getTime()) {
        findings.push({
          message: `${definition.label} tidak boleh berada di masa depan.`,
          sectionId: section.id,
          sectionIndex,
          fieldKey: definition.key,
        });
      }
    }
  }
  for (const section of formSections) {
    const sectionIndex = formSections.indexOf(section);
    for (const table of section.tables ?? []) {
      for (const column of table.columns) {
        if (column.type !== "date") continue;
        if ((investigation.tables[table.key] ?? []).some((row) => row[column.key] && new Date(row[column.key]).getTime() > today.getTime())) {
          findings.push({
            message: `Tanggal pada tabel ${table.title} tidak boleh berada di masa depan.`,
            sectionId: section.id,
            sectionIndex,
            tableKey: table.key,
          });
        }
      }
    }
  }
  const sampleCodes = (investigation.tables.spesimen ?? []).map((row) => String(row.kode_sampel ?? "").trim()).filter(Boolean);
  if (new Set(sampleCodes).size !== sampleCodes.length) findings.push(tableIssue("spesimen", "Kode sampel harus unik dalam satu investigasi."));
  const seen = new Set<string>();
  return findings.filter((finding) => {
    if (seen.has(finding.message)) return false;
    seen.add(finding.message);
    return true;
  });
}

export function validationIssues(investigation: Investigation): string[] {
  return validationFindings(investigation).map((finding) => finding.message);
}

export function formatPercent(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value)}%`;
}

export function severityForR0(r0: number | null) {
  if (r0 === null) return { label: "Belum dihitung", tone: "neutral" };
  if (r0 < 1) return { label: "Rendah", tone: "green" };
  if (r0 <= 2) return { label: "Sedang", tone: "yellow" };
  if (r0 <= 4) return { label: "Tinggi", tone: "orange" };
  return { label: "Sangat tinggi", tone: "red" };
}

export const zoonosisDetailKeys = [
  "zoonosis_kontak_orang",
  "zoonosis_orang_bergejala",
  "zoonosis_produk_dijual",
  "zoonosis_produk_detail",
  "zoonosis_apd",
  "zoonosis_lapor_dinkes",
  "zoonosis_lapor_tgl",
  "zoonosis_tindak_lanjut",
] as const;

function fieldHasValue(value: FieldValue | undefined): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return true;
  return typeof value === "string" && value.trim() !== "";
}

export function hasZoonosisDetails(investigation: Investigation): boolean {
  return zoonosisDetailKeys.some((key) => fieldHasValue(investigation.fields[key]));
}

/**
 * Menentukan apakah Bagian K (zoonosis) perlu diisi.
 * Bila pilihan belum dibuat, data zoonosis lama tetap dianggap relevan
 * agar draft yang sudah terisi tidak tampak kosong.
 */
export function isZoonosisCase(investigation: Investigation): boolean {
  const flag = investigation.fields.zoonosis_terkait;
  if (typeof flag === "boolean") return flag;
  return hasZoonosisDetails(investigation);
}

export function isZoonosisAlert(investigation: Investigation) {
  if (!isZoonosisCase(investigation)) return false;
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
  const zoonosisCase = isZoonosisCase(investigation);
  const contactCount = zoonosisCase ? Math.max(Number(fields.zoonosis_kontak_orang) || 0, 0) : 0;
  const zoonoticDisease = zoonosisCase && zoonoticDiseases.some((name) => diseaseDescription(investigation).toUpperCase().includes(name));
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
    shortTerm.push(`Estimasi R₀ ${totals.r0.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} tinggi pada parameter yang dimasukkan; verifikasi data dan asumsi bersama petugas epidemiologi, jangan jadikan angka ini satu-satunya dasar tindakan.`);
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
