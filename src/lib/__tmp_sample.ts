import { writeFileSync } from "node:fs";
import { createInvestigation } from "./investigations";
import { buildReportPdf } from "./report-pdf";

async function main() {
  const investigation = createInvestigation();
  investigation.status = "validated";
  investigation.validatedAt = "2026-02-06T09:15:00.000Z";
  Object.assign(investigation.fields, {
    provinsi: "Lampung",
    kabupaten: "Lampung Tengah",
    kecamatan: "Seputih Raman",
    desa: "Rukti Harjo",
    alamat_lengkap: "Jl. Raya Rukti Harjo No. 12, RT 03 RW 05, dekat pasar hewan",
    koordinat_lat: "-4.912345",
    koordinat_lng: "105.123456",
    pemilik_nama: "Bapak Sukarman",
    pemilik_kontak: "0812-3456-7890",
    nama_pelapor: "Drh. Anisa Putri",
    kontak_pelapor: "0813-2222-3333",
    sumber_informasi: "Laporan petugas puskesmas hewan",
    tgl_laporan_diterima: "2026-02-02",
    tgl_investigasi_mulai: "2026-02-03",
    tgl_hewan_pertama_sakit: "2026-01-28",
    tgl_hewan_pertama_mati: "2026-01-30",
    tgl_kasus_terakhir: "2026-02-04",
    jenis_investigasi: "Investigasi kasus",
    penyakit_dicurigai_awal: "Penyakit Mulut dan Kuku",
    diagnosis_kerja: "Penyakit Mulut dan Kuku (PMK)",
    diagnosis_banding: "Vesicular stomatitis, penyakit mulut dan kuku",
    status_kasus: "konfirmasi_laboratorium",
    definisi_kasus:
      "Kasus suspek adalah hewan ruminansia yang menunjukkan lesi vesikel pada mulut, lidah, gusi, maupun kuku disertai hipersalivasi dan demam. Kasus probable adalah suspek dengan riwayat kontak dengan hewan terkonfirmasi dalam 14 hari terakhir.",
    dasar_penetapan: "Hasil pemeriksaan klinis, epidemiologi, dan konfirmasi laboratorium PCR",
    tanda_klinis: "Hipersalivasi, lesi pada lidah dan gusi, demam tinggi, lemas, tidak mau makan",
    tanda_paling_menonjol: "Lesi vesikel pada lidah",
    ringkasan_pemeriksaan_fisik: "Tiga ekor sapi menunjukkan suhu tubuh di atas 40 derajat celsius dengan lesi pada mukosa mulut.",
    nekropsi_kondisi: "Nekropsi dilakukan pada satu ekor sapi yang mati pada hari ketiga.",
    nekropsi_jantung: "Perikarditis ringan",
    nekropsi_hati: "Pembengkakan hati",
    nekropsi_lambung_usus: "Ulserasi pada rumen",
    faktor_risiko: "Lalu lintas hewan dari pasar hewan tanpa surat keterangan kesehatan hewan",
    faktor_lain: "Kandang berdekatan dengan peternakan lain (kurang dari 50 meter)",
    dugaan_sumber_penularan: "Pemasukan sapi baru dari daerah wabah dua minggu sebelum kejadian",
    tindakan: "Penyemprotan disinfektan, isolasi hewan sakit, pembatasan lalu lintas hewan",
    pemberitahuan_kepada: "Dinas Peternakan Kabupaten Lampung Tengah",
    pembahasan:
      "Kejadian ini konsisten dengan pola penularan PMK melalui kontak langsung dan lalu lintas hewan. Diperlukan penguatan biosekuriti dan percepatan vaksinasi di wilayah sekitar.",
    hasil_lab: "RT-PCR positif PMK",
    uji_cepat_lapangan: "Positif",
    lab_tujuan: "Laboratorium Balai Veteriner Lampung",
    tgl_kirim_sampel: "2026-02-04",
    lampiran_catatan: "Foto lesi mulut dan kandang",
    zona_merah: "3 desa",
  });

  investigation.tables.anggota_tim = [
    { nama: "Drh. Anisa Putri", instansi: "BVet Lampung", jabatan: "Ketua tim" },
    { nama: "drh. Budi Santoso", instansi: "Dinas Peternakan Lampung Tengah", jabatan: "Anggota" },
  ];
  investigation.tables.populasi = [
    { spesies: "sapi", spesies_lain: "", populasi_berisiko: "120", jml_sakit: "34", jml_mati: "4", jml_dipotong_paksa: "6", jml_sehat_saat_ini: "76" },
    { spesies: "kambing", spesies_lain: "Kambing PE", populasi_berisiko: "45", jml_sakit: "7", jml_mati: "1", jml_dipotong_paksa: "0", jml_sehat_saat_ini: "37" },
  ];
  investigation.tables.timeline = [
    { tgl: "2026-01-28", kejadian: "Hewan pertama sakit dengan hipersalivasi" },
    { tgl: "2026-01-30", kejadian: "Hewan pertama mati" },
    { tgl: "2026-02-02", kejadian: "Laporan diterima dari puskesmas hewan" },
  ];
  investigation.tables.pemeriksaan_fisik = [
    { id_hewan: "SP-001", spesies_ras: "Sapi Limousin", umur: "2", satuan_umur: "tahun", jenis_kelamin: "J", bcs: "2.75", suhu_c: "40.2", denyut_nadi: "88", frek_napas: "32" },
    { id_hewan: "SP-002", spesies_ras: "Sapi PO", umur: "2 tahun", satuan_umur: "tahun", jenis_kelamin: "B", bcs: "3", suhu_c: "39.8", denyut_nadi: "76", frek_napas: "28" },
    { id_hewan: "SP-003", spesies_ras: "Sapi Bali", umur: "18", satuan_umur: "bulan", jenis_kelamin: "B", bcs: "2.5", suhu_c: "41.0", denyut_nadi: "92", frek_napas: "36" },
  ];
  investigation.tables.spesimen = [
    { kode_sampel: "S-01", jenis_hewan: "SP-001", jenis_spesimen: "Swab mukosa", jumlah: "2", media_pengawet: "VTM", uji_diminta: "RT-PCR", suhu_kirim: "dingin_2_8C" },
  ];
  investigation.tables.lalu_lintas = [
    { tgl: "2026-01-20", arah: "masuk", jenis_jumlah: "Sapi 12 ekor", asal_tujuan: "Pasar hewan Metro", keterangan: "Tanpa SKKH" },
  ];
  investigation.tables.peternakan_sekitar = [
    { pemilik_lokasi: "Peternakan Pak Joko", jarak_m: "45", spesies: "sapi", populasi: "18", ada_hewan_sakit: "true" },
  ];
  investigation.tables.tindakan_detail = [
    { nama: "Penyemprotan disinfektan", dilakukan: "true", tgl: "2026-02-04", keterangan: "Seluruh kandang dan jalan masuk" },
    { nama: "Vaksinasi ring", dilakukan: "false", tgl: "", keterangan: "Menunggu stok vaksin" },
  ];
  investigation.tables.pengesahan = [
    { peran: "Ketua tim", nama: "Drh. Anisa Putri", jabatan: "Epidemiolog", instansi: "BVet Lampung", tgl: "2026-02-06" },
  ];

  const bytes = await buildReportPdf(investigation);
  writeFileSync("C:/Users/ASUS/AppData/Local/Temp/opencode/sample.pdf", bytes);
  console.log("pages:", (await import("pdf-lib")).PDFDocument.load(bytes).then((d) => d.getPageCount()));
  const doc = await (await import("pdf-lib")).PDFDocument.load(bytes);
  doc.getPages().forEach((p, i) => console.log(i + 1, p.getSize()));
}

main();
