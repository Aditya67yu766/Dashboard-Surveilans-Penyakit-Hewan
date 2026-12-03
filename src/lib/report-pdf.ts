import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  generateRecommendations,
  getEpidemiology,
  type FieldValue,
  type FormRow,
  type Investigation,
} from "@/lib/investigations";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 44;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM = 68;

const C = {
  ink: rgb(0.059, 0.09, 0.165),
  body: rgb(0.322, 0.376, 0.478),
  muted: rgb(0.392, 0.455, 0.545),
  faint: rgb(0.529, 0.573, 0.639),
  line: rgb(0.886, 0.91, 0.941),
  soft: rgb(0.973, 0.98, 0.996),
  white: rgb(1, 1, 1),
  indigo: rgb(0.31, 0.275, 0.898),
  indigoDeep: rgb(0.263, 0.22, 0.792),
  red: rgb(0.753, 0.267, 0.235),
  amber: rgb(0.624, 0.439, 0.086),
  teal: rgb(0.059, 0.463, 0.431),
  seriesSusceptible: rgb(0.443, 0.576, 0.714),
  seriesInfected: rgb(0.82, 0.471, 0.294),
  seriesRemoved: rgb(0.243, 0.561, 0.373),
};

function pdfSafe(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2192/g, "->")
    .replace(/[\u00b7\u2022]/g, "-")
    .replace(/[\u2080-\u2089]/g, (char) => String(char.charCodeAt(0) - 0x2080))
    .replace(/[^\x20-\x7E\u00A0-\u00FF\n]/g, "?");
}

function fieldText(value: FieldValue | undefined): string {
  if (Array.isArray(value)) return value.join(", ") || "—";
  if (value === true) return "Ya";
  if (value === false || value === undefined || value === "") return "—";
  return String(value);
}

function tableHasRows(rows: FormRow[] | undefined): boolean {
  return Boolean(rows?.some((row) => Object.values(row).some((value) => String(value ?? "").trim())));
}

function visibleRows(rows: FormRow[] | undefined): FormRow[] {
  return (rows ?? []).filter((row) => Object.values(row).some((value) => String(value ?? "").trim()));
}

function tableSummary(rows: FormRow[] | undefined, columns: string[]): string {
  const populated = visibleRows(rows);
  return populated.length
    ? populated.map((row) => columns.map((key) => row[key]).filter(Boolean).join(" · ")).join("; ")
    : "—";
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}

function decimal(value: number): string {
  return value.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function prettyDate(value: string): string {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return value;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return value;
  const withTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed);
  return new Intl.DateTimeFormat("id-ID", withTime ? { dateStyle: "long", timeStyle: "short" } : { dateStyle: "long" }).format(date);
}

function formatDate(value: string | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short" }).format(date);
}

export async function buildReportPdf(investigation: Investigation): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const fields = investigation.fields;
  const stats = getEpidemiology(investigation);
  const recommendations = generateRecommendations(investigation);
  const location = [fields.desa, fields.kecamatan, fields.kabupaten, fields.provinsi]
    .map((value) => (value ? String(value) : ""))
    .filter(Boolean)
    .join(", ");
  const value = (key: string) => {
    const raw = fieldText(fields[key]);
    return key.startsWith("tgl_") ? prettyDate(raw) : raw;
  };
  const diagnosis = value("diagnosis_kerja") === "—" ? value("penyakit_dicurigai_awal") : value("diagnosis_kerja");

  doc.setTitle(`Laporan Investigasi ${investigation.nomorFormulir}`);
  doc.setAuthor("Balai Veteriner Lampung");
  doc.setSubject("Laporan investigasi penyakit hewan");
  doc.setCreator("Sistem Surveilans BVET Lampung");
  doc.setProducer("Sistem Surveilans BVET Lampung");

  const pages: PDFPage[] = [];
  let page = doc.addPage([PAGE_W, PAGE_H]);
  pages.push(page);
  let y = PAGE_H - MARGIN;

  function newPage() {
    page = doc.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = PAGE_H - MARGIN - 14;
    const label = "BALAI VETERINER LAMPUNG";
    page.drawText(label, { x: MARGIN, y: PAGE_H - 32, size: 7, font: bold, color: C.faint });
    const report = pdfSafe(investigation.nomorFormulir);
    page.drawText(report, {
      x: PAGE_W - MARGIN - regular.widthOfTextAtSize(report, 7),
      y: PAGE_H - 32,
      size: 7,
      font: regular,
      color: C.faint,
    });
    page.drawLine({
      start: { x: MARGIN, y: PAGE_H - 42 },
      end: { x: PAGE_W - MARGIN, y: PAGE_H - 42 },
      thickness: 0.7,
      color: C.line,
    });
  }

  function ensure(space: number) {
    if (y - space < BOTTOM) newPage();
  }

  function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const lines: string[] = [];
    for (const paragraph of pdfSafe(text).split(/\r?\n/)) {
      const words = paragraph.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        lines.push("");
        continue;
      }
      let current = "";
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= width) {
          current = candidate;
          continue;
        }
        if (current) lines.push(current);
        if (font.widthOfTextAtSize(word, size) > width) {
          let chunk = "";
          for (const char of word) {
            if (chunk && font.widthOfTextAtSize(chunk + char, size) > width) {
              lines.push(chunk);
              chunk = char;
            } else {
              chunk += char;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
      if (current) lines.push(current);
    }
    return lines.length ? lines : [""];
  }

  function centered(text: string, size: number, font: PDFFont, color: typeof C.ink, top: number) {
    page.drawText(text, {
      x: (PAGE_W - font.widthOfTextAtSize(text, size)) / 2,
      y: top,
      size,
      font,
      color,
    });
  }

  function paragraph(text: string, size = 9.5, color = C.body, lineHeight = 13.6) {
    for (const line of wrap(text, regular, size, CONTENT_W)) {
      ensure(lineHeight);
      page.drawText(line, { x: MARGIN, y, size, font: regular, color });
      y -= lineHeight;
    }
  }

  function sectionTitle(text: string) {
    ensure(88);
    y -= 18;
    page.drawText(pdfSafe(text), { x: MARGIN, y, size: 11, font: bold, color: C.ink });
    y -= 8;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 1, color: C.line });
    y -= 13;
  }

  function subsection(text: string) {
    ensure(26);
    y -= 10;
    page.drawText(pdfSafe(text), { x: MARGIN, y, size: 9, font: bold, color: C.indigoDeep });
    y -= 13;
  }

  function detailGrid(entries: [string, string][]) {
    const gap = 18;
    const cellW = (CONTENT_W - gap) / 2;
    for (let index = 0; index < entries.length; index += 2) {
      const row = entries.slice(index, index + 2);
      const cells = row.map(([label, content]) => {
        const lines = wrap(content, bold, 9, cellW);
        return { label: pdfSafe(label), lines, height: 11 + lines.length * 12 + 8 };
      });
      const rowHeight = Math.max(...cells.map((cell) => cell.height));
      ensure(rowHeight);
      cells.forEach((cell, column) => {
        const x = MARGIN + column * (cellW + gap);
        page.drawText(cell.label, { x, y, size: 7.5, font: regular, color: C.muted });
        cell.lines.forEach((line, lineIndex) => {
          page.drawText(line, { x, y: y - 12 - lineIndex * 12, size: 9, font: bold, color: C.ink });
        });
        page.drawLine({
          start: { x, y: y - rowHeight + 6 },
          end: { x: x + cellW, y: y - rowHeight + 6 },
          thickness: 0.6,
          color: C.line,
        });
      });
      y -= rowHeight + 6;
    }
  }

  function table(columns: [string, string][], rows: FormRow[] | undefined) {
    if (!tableHasRows(rows)) return;
    const data = visibleRows(rows);
    const used = columns.filter(([key]) => data.some((row) => String(row[key] ?? "").trim()));
    const active = used.length ? used : columns.slice(0, 1);
    const sizes = active.map(([key, label]) => {
      const cells = data.map((row) => (row[key] ?? "").toString());
      const longest = Math.max(label.length, ...cells.map((cell) => cell.length), 4);
      return Math.min(Math.max(longest, 8), 28);
    });
    const total = sizes.reduce((sum, size) => sum + size, 0);
    const widths = sizes.map((size) => (size / total) * CONTENT_W);
    const pad = 5;
    const lineHeight = 10.5;

    function drawHeader() {
      ensure(22);
      page.drawRectangle({ x: MARGIN, y: y - 16, width: CONTENT_W, height: 16, color: C.soft });
      let x = MARGIN;
      active.forEach(([, label], index) => {
        const text = wrap(label, bold, 7, widths[index] - pad * 2)[0] ?? label;
        page.drawText(pdfSafe(text), { x: x + pad, y: y - 11, size: 7, font: bold, color: C.muted });
        x += widths[index];
      });
      y -= 16;
    }

    y -= 2;
    drawHeader();
    for (const row of data) {
      const cellLines = active.map(([key], index) => {
        const raw = (row[key] ?? "").toString() || "—";
        const text = /^tgl/.test(key) ? prettyDate(raw) : raw;
        return wrap(text, regular, 8.5, widths[index] - pad * 2);
      });
      const rowHeight = Math.max(...cellLines.map((lines) => lines.length)) * lineHeight + 7;
      if (y - rowHeight < BOTTOM) {
        newPage();
        drawHeader();
      }
      let x = MARGIN;
      cellLines.forEach((lines, index) => {
        lines.forEach((line, lineIndex) => {
          page.drawText(line, {
            x: x + pad,
            y: y - 11 - lineIndex * lineHeight,
            size: 8.5,
            font: regular,
            color: C.body,
          });
        });
        x += widths[index];
      });
      y -= rowHeight;
      page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.5, color: C.line });
    }
    y -= 8;
  }

  function metrics(cards: [string, string][]) {
    const gap = 9;
    const cardW = (CONTENT_W - gap * 3) / 4;
    const cardH = 46;
    ensure(cardH + 8);
    const accents = [C.indigo, C.amber, C.red, C.teal];
    cards.forEach(([label, content], index) => {
      const x = MARGIN + index * (cardW + gap);
      page.drawRectangle({
        x,
        y: y - cardH,
        width: cardW,
        height: cardH,
        color: C.white,
        borderColor: C.line,
        borderWidth: 0.8,
      });
      page.drawRectangle({ x, y: y - cardH, width: 2.5, height: cardH, color: accents[index] });
      page.drawText(pdfSafe(label).toUpperCase(), { x: x + 11, y: y - 16, size: 6.5, font: bold, color: C.muted });
      page.drawText(pdfSafe(content), { x: x + 11, y: y - 34, size: 15, font: bold, color: C.ink });
    });
    y -= cardH + 12;
  }

  function chart() {
    const height = 132;
    ensure(height + 40);
    y -= 4;
    page.drawText("Proyeksi simulasi epidemiologi (SIR · 30 hari)", {
      x: MARGIN,
      y,
      size: 8.5,
      font: bold,
      color: C.ink,
    });
    y -= 12;
    page.drawText("Proyeksi ilustratif berbasis parameter investigasi", {
      x: MARGIN,
      y,
      size: 7,
      font: regular,
      color: C.faint,
    });
    y -= 10;

    const plotX = MARGIN + 30;
    const plotW = CONTENT_W - 36;
    const plotTop = y - 8;
    const plotBottom = plotTop - height;
    const series: [string, number[], typeof C.white][] = [
      ["Rentan", stats.sir.map((point) => point.susceptible), C.seriesSusceptible],
      ["Terinfeksi", stats.sir.map((point) => point.infected), C.seriesInfected],
      ["Pulih / dikeluarkan", stats.sir.map((point) => point.removed), C.seriesRemoved],
    ];
    const maxValue = Math.max(1, ...series.flatMap(([, values]) => values));

    for (let step = 0; step <= 4; step += 1) {
      const lineY = plotBottom + ((plotTop - plotBottom) * step) / 4;
      page.drawLine({
        start: { x: plotX, y: lineY },
        end: { x: plotX + plotW, y: lineY },
        thickness: 0.4,
        color: C.line,
      });
      const label = formatNumber(Math.round((maxValue * step) / 4));
      page.drawText(label, {
        x: plotX - 5 - regular.widthOfTextAtSize(label, 6),
        y: lineY - 2,
        size: 6,
        font: regular,
        color: C.faint,
      });
    }

    const pointX = (index: number, length: number) => plotX + (plotW * index) / Math.max(length - 1, 1);
    const pointY = (value: number) => plotBottom + ((plotTop - plotBottom) * value) / maxValue;

    series.forEach(([, values, color]) => {
      for (let index = 1; index < values.length; index += 1) {
        page.drawLine({
          start: { x: pointX(index - 1, values.length), y: pointY(values[index - 1]) },
          end: { x: pointX(index, values.length), y: pointY(values[index]) },
          thickness: 1.4,
          color,
        });
      }
    });

    const ticks = [0, 7, 14, 21, 29];
    ticks.forEach((index) => {
      const label = String(stats.sir[index]?.day ?? index + 1);
      page.drawText(label, {
        x: pointX(index, stats.sir.length) - regular.widthOfTextAtSize(label, 6) / 2,
        y: plotBottom - 9,
        size: 6,
        font: regular,
        color: C.faint,
      });
    });
    page.drawLine({
      start: { x: plotX, y: plotBottom },
      end: { x: plotX + plotW, y: plotBottom },
      thickness: 0.6,
      color: C.line,
    });

    let legendX = MARGIN;
    const legendY = plotBottom - 22;
    series.forEach(([label, , color]) => {
      page.drawRectangle({ x: legendX, y: legendY - 3, width: 7, height: 7, color });
      page.drawText(pdfSafe(label), { x: legendX + 10, y: legendY - 2, size: 6.5, font: regular, color: C.muted });
      legendX += 10 + regular.widthOfTextAtSize(pdfSafe(label), 6.5) + 16;
    });

    y = plotBottom - 32;
  }

  function bullets(title: string, items: string[]) {
    if (!items.length) return;
    subsection(title);
    for (const item of items) {
      const lines = wrap(item, regular, 9.5, CONTENT_W - 14);
      const height = lines.length * 13 + 4;
      ensure(height);
      page.drawText('-', { x: MARGIN, y, size: 10, font: bold, color: C.indigo });
      lines.forEach((line, index) => {
        page.drawText(line, { x: MARGIN + 12, y: y - index * 13, size: 9.5, font: regular, color: C.body });
      });
      y -= height;
    }
    y -= 4;
  }

  // ---------------- COVER ----------------
  y -= 6;
  page.drawRectangle({ x: (PAGE_W - 34) / 2, y: y - 34, width: 34, height: 34, color: C.indigo });
  const mark = "BV";
  centered(mark, 12, bold, C.white, y - 22);
  y -= 50;

  centered("BALAI VETERINER LAMPUNG  -  LAPORAN TERVALIDASI", 7.5, bold, C.faint, y);
  y -= 22;
  centered("Laporan Investigasi Penyakit Hewan", 19, bold, C.ink, y);
  y -= 18;
  centered(pdfSafe(`${investigation.nomorFormulir}  -  ${diagnosis}`), 9.5, regular, C.muted, y);
  y -= 24;

  const meta: [string, string][] = [
    ["Lokasi", location || "—"],
    ["Pemilik peternakan", value("pemilik_nama")],
    ["Tanggal investigasi", value("tgl_investigasi_mulai")],
    ["Status kasus", value("status_kasus").toUpperCase()],
    ["Ketua tim", value("ketua_tim_nama")],
    ["Status laporan", "TERVALIDASI"],
  ];
  const metaGap = 7;
  const metaW = (CONTENT_W - metaGap * 2) / 3;
  for (let index = 0; index < meta.length; index += 3) {
    const row = meta.slice(index, index + 3);
    const cells = row.map(([label, content]) => {
      const lines = wrap(content, bold, 8, metaW - 18);
      return { label, lines, height: 12 + lines.length * 11 + 8 };
    });
    const rowHeight = Math.max(...cells.map((cell) => cell.height));
    ensure(rowHeight + metaGap);
    cells.forEach((cell, column) => {
      const x = MARGIN + column * (metaW + metaGap);
      page.drawRectangle({ x, y: y - rowHeight, width: metaW, height: rowHeight, color: C.soft });
      page.drawText(pdfSafe(cell.label), { x: x + 9, y: y - 12, size: 6.5, font: regular, color: C.faint });
      cell.lines.forEach((line, lineIndex) => {
        page.drawText(line, { x: x + 9, y: y - 23 - lineIndex * 11, size: 8, font: bold, color: C.ink });
      });
    });
    y -= rowHeight + metaGap;
  }
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 1, color: C.line });
  y -= 6;

  // ---------------- 1 ----------------
  sectionTitle("1. Ringkasan eksekutif");
  paragraph(
    `Investigasi ${value("jenis_investigasi")} dilakukan di ${location || "lokasi yang belum dicantumkan"} dengan diagnosis kerja ${value("diagnosis_kerja")} dan status kasus ${value("status_kasus")}. Populasi berisiko ${formatNumber(stats.population)}, sakit ${formatNumber(stats.sick)}, dan mati ${formatNumber(stats.dead)} ekor.`,
  );
  y -= 10;
  metrics([
    ["Morbiditas", `${decimal(stats.morbidity)}%`],
    ["Mortalitas", `${decimal(stats.mortality)}%`],
    ["CFR", `${decimal(stats.cfr)}%`],
    ["Estimasi R0", stats.r0 === null ? "—" : stats.r0.toFixed(2)],
  ]);
  if (stats.population > 0) chart();

  // ---------------- 2 ----------------
  sectionTitle("2. Latar belakang & identitas");
  detailGrid([
    ["Sumber informasi", value("sumber_informasi")],
    ["Pelapor", `${value("nama_pelapor")} · ${value("kontak_pelapor")}`],
    ["Tanggal laporan diterima", value("tgl_laporan_diterima")],
    ["Penyakit yang dicurigai", value("penyakit_dicurigai_awal")],
    ["Ketua tim", `${value("ketua_tim_nama")} · ${value("ketua_tim_instansi")}`],
    ["Anggota tim", tableSummary(investigation.tables.anggota_tim, ["nama", "instansi", "jabatan"])],
  ]);

  // ---------------- 3 ----------------
  sectionTitle("3. Tujuan & metode");
  paragraph(
    `Investigasi dilakukan untuk mendeskripsikan kejadian penyakit, menilai faktor risiko, mengidentifikasi dugaan sumber penularan, dan menyusun rekomendasi pengendalian. Metode dan dasar penetapan: ${value("dasar_penetapan")}. Definisi kasus: ${value("definisi_kasus")}.`,
  );

  // ---------------- 4 ----------------
  sectionTitle("4. Lokasi & peternakan");
  detailGrid([
    ["Alamat lengkap", value("alamat_lengkap")],
    ["Koordinat", fields.koordinat_lat && fields.koordinat_lng ? `${value("koordinat_lat")}, ${value("koordinat_lng")}` : "—"],
    ["Tipe lokasi", value("tipe_lokasi")],
    ["Kondisi lingkungan", value("kondisi_lingkungan")],
    ["Tipe usaha", value("tipe_usaha")],
    ["Sistem pemeliharaan", value("sistem_pemeliharaan")],
    ["Biosekuriti", value("biosekuriti")],
    ["Sumber pakan / air", `${value("sumber_pakan")} / ${value("sumber_air")}`],
  ]);

  // ---------------- 5 ----------------
  sectionTitle("5. Populasi & distribusi kasus");
  table(
    [
      ["spesies_lain", "Spesies lain"],
      ["spesies", "Spesies"],
      ["populasi_berisiko", "Berisiko"],
      ["jml_sakit", "Sakit"],
      ["jml_mati", "Mati"],
      ["jml_dipotong_paksa", "Dipotong"],
      ["jml_sehat_saat_ini", "Sehat"],
    ],
    investigation.tables.populasi,
  );

  // ---------------- 6 ----------------
  sectionTitle("6. Kronologi & riwayat");
  detailGrid([
    ["Hewan pertama sakit", value("tgl_hewan_pertama_sakit")],
    ["Hewan pertama mati", value("tgl_hewan_pertama_mati")],
    ["Kasus terakhir", value("tgl_kasus_terakhir")],
    ["Pola penyebaran", value("pola_penyebaran")],
    ["Penyakit serupa 12 bulan terakhir", value("penyakit_serupa_12bln")],
    ["Penyakit serupa sekitar lokasi", value("penyakit_serupa_sekitar")],
  ]);
  table(
    [
      ["tgl", "Tanggal"],
      ["kejadian", "Perkembangan kasus"],
    ],
    investigation.tables.timeline,
  );

  // ---------------- 7 ----------------
  sectionTitle("7. Klinis & patologi");
  detailGrid([
    ["Tanda klinis", value("tanda_klinis")],
    ["Tanda paling menonjol", value("tanda_paling_menonjol")],
    ["Catatan pemeriksaan fisik", value("ringkasan_pemeriksaan_fisik")],
    ["Kondisi nekropsi", value("nekropsi_kondisi")],
    [
      "Temuan nekropsi",
      ["nekropsi_kulit", "nekropsi_mulut", "nekropsi_napas", "nekropsi_jantung", "nekropsi_hati", "nekropsi_limpa", "nekropsi_ginjal", "nekropsi_lambung_usus", "nekropsi_kelenjar_limfe", "nekropsi_otak", "nekropsi_reproduksi", "nekropsi_lainnya"]
        .map((key) => `${key.replace("nekropsi_", "")}: ${value(key)}`)
        .filter((line) => !line.endsWith("—"))
        .join("; ") || "—",
    ],
  ]);
  table(
    [
      ["id_hewan", "ID hewan"],
      ["spesies_ras", "Spesies/ras"],
      ["umur", "Umur"],
      ["jenis_kelamin", "Kelamin"],
      ["bcs", "BCS"],
      ["suhu_c", "Suhu °C"],
      ["denyut_nadi", "Nadi"],
      ["frek_napas", "Napas"],
      ["temuan_utama", "Temuan utama"],
    ],
    investigation.tables.pemeriksaan_fisik,
  );

  // ---------------- 8 ----------------
  sectionTitle("8. Laboratorium & diagnosis");
  detailGrid([
    ["Diagnosis kerja", value("diagnosis_kerja")],
    ["Diagnosis banding", value("diagnosis_banding")],
    ["Status kasus", value("status_kasus")],
    ["Hasil laboratorium", value("hasil_lab")],
    ["Uji cepat lapangan", value("uji_cepat_lapangan")],
    ["Laboratorium tujuan", value("lab_tujuan")],
    ["Tanggal pengiriman", value("tgl_kirim_sampel")],
  ]);
  table(
    [
      ["kode_sampel", "Kode sampel"],
      ["asal_hewan", "Asal hewan"],
      ["jenis_spesimen", "Jenis spesimen"],
      ["jumlah", "Jumlah"],
      ["media_pengawet", "Media/pengawet"],
      ["uji_diminta", "Uji diminta"],
      ["suhu_kirim", "Suhu kirim"],
    ],
    investigation.tables.spesimen,
  );

  // ---------------- 9 ----------------
  sectionTitle("9. Faktor risiko & penelusuran");
  detailGrid([
    ["Faktor risiko", value("faktor_risiko")],
    ["Faktor risiko lainnya", value("faktor_lain")],
    ["Dugaan sumber penularan", value("dugaan_sumber_penularan")],
  ]);
  table(
    [
      ["tgl", "Tanggal"],
      ["arah", "Arah"],
      ["jenis_jumlah", "Jenis/jumlah"],
      ["asal_tujuan", "Asal/tujuan"],
      ["keterangan", "Keterangan"],
    ],
    investigation.tables.lalu_lintas,
  );
  table(
    [
      ["pemilik_lokasi", "Peternakan/lokasi"],
      ["jarak_m", "Jarak (m)"],
      ["spesies", "Spesies"],
      ["populasi", "Populasi"],
      ["ada_hewan_sakit", "Ada sakit?"],
    ],
    investigation.tables.peternakan_sekitar,
  );

  // ---------------- 10 ----------------
  sectionTitle("10. Zoonosis & kesehatan masyarakat");
  detailGrid([
    ["Jumlah orang kontak", value("zoonosis_kontak_orang")],
    ["Orang bergejala", value("zoonosis_orang_bergejala")],
    ["APD", value("zoonosis_apd")],
    ["Dilaporkan ke Dinkes", value("zoonosis_lapor_dinkes")],
    ["Tindak lanjut", value("zoonosis_tindak_lanjut")],
  ]);

  // ---------------- 11 ----------------
  sectionTitle("11. Tindakan & rekomendasi otomatis");
  detailGrid([
    ["Tindakan", value("tindakan")],
    ["Pemberitahuan kepada", value("pemberitahuan_kepada")],
    ["Pembahasan", value("pembahasan")],
  ]);
  table(
    [
      ["nama", "Tindakan"],
      ["dilakukan", "Dilakukan"],
      ["tgl", "Tanggal"],
      ["keterangan", "Keterangan"],
    ],
    investigation.tables.tindakan_detail,
  );
  bullets("Rekomendasi jangka pendek", recommendations.shortTerm);
  bullets("Rekomendasi jangka panjang", recommendations.longTerm);
  if (recommendations.basis) {
    ensure(30);
    y -= 2;
    const lines = wrap(`Dasar rekomendasi: ${recommendations.basis}`, regular, 8.5, CONTENT_W);
    lines.forEach((line) => {
      ensure(12);
      page.drawText(line, { x: MARGIN, y, size: 8.5, font: regular, color: C.faint });
      y -= 12;
    });
  }

  // ---------------- 12 ----------------
  sectionTitle("12. Pengesahan");
  table(
    [
      ["peran", "Peran"],
      ["nama", "Nama"],
      ["jabatan", "Jabatan"],
      ["instansi", "Instansi"],
      ["tgl", "Tanggal"],
    ],
    investigation.tables.pengesahan,
  );
  y -= 4;
  paragraph(
    `Divalidasi pada ${formatDate(investigation.validatedAt)}. Estimasi R0 dan simulasi epidemiologi bersifat ilustratif, bukan pengganti konfirmasi diagnostik atau penilaian epidemiolog.`,
    8.5,
    C.faint,
    12,
  );

  // ---------------- FOOTER ----------------
  pages.forEach((item, index) => {
    item.drawLine({
      start: { x: MARGIN, y: 54 },
      end: { x: PAGE_W - MARGIN, y: 54 },
      thickness: 0.7,
      color: C.line,
    });
    const left = `Balai Veteriner Lampung · ${investigation.nomorFormulir}`;
    item.drawText(left, { x: MARGIN, y: 40, size: 7, font: regular, color: C.faint });
    const right = `Halaman ${index + 1} dari ${pages.length}`;
    item.drawText(right, {
      x: PAGE_W - MARGIN - regular.widthOfTextAtSize(right, 7),
      y: 40,
      size: 7,
      font: regular,
      color: C.faint,
    });
  });

  return doc.save();
}
