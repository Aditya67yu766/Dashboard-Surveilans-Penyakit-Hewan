import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  calculateHealthyPopulation,
  fieldSelectionValues,
  formatAttachmentSize,
  formSections,
  generateRecommendations,
  getEpidemiology,
  isImageAttachment,
  isZoonosisCase,
  parseAttachments,
  textListValues,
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
  rowAlt: rgb(0.976, 0.98, 0.988),
  white: rgb(1, 1, 1),
  indigo: rgb(0.31, 0.275, 0.898),
  indigoDeep: rgb(0.263, 0.22, 0.792),
  red: rgb(0.753, 0.267, 0.235),
  amber: rgb(0.624, 0.439, 0.086),
  teal: rgb(0.059, 0.463, 0.431),
  green: rgb(0.02, 0.588, 0.412),
  greenSoft: rgb(0.925, 0.992, 0.961),
  amberSoft: rgb(1, 0.973, 0.925),
  seriesSusceptible: rgb(0.443, 0.576, 0.714),
  seriesInfected: rgb(0.82, 0.471, 0.294),
  seriesRemoved: rgb(0.243, 0.561, 0.373),
};

const NUMERIC_KEYS = new Set([
  "populasi_berisiko",
  "jml_sakit",
  "jml_mati",
  "jml_dipotong_paksa",
  "jml_sehat_saat_ini",
  "jumlah",
  "jarak_m",
  "populasi",
  "umur",
  "bcs",
  "suhu_c",
  "denyut_nadi",
  "frek_napas",
  "jml_hewan",
  "cakupan_pct",
]);

const CHOICE_KEYS = new Set([
  "spesies",
  "status",
  "arah",
  "dilakukan",
  "ada_hewan_sakit",
  "divaksin",
  "peran",
  "jenis_kelamin",
  "suhu_kirim",
]);

const CHOICE_LABELS: Record<string, string> = {
  J: "Jantan",
  B: "Betina",
  ambient: "Normal",
  normal: "Normal",
  dingin_2_8C: "Dingin (2-8 C)",
  beku_min20C: "Beku (-20 C)",
};

const SELECT_FIELD_KEYS = new Set(
  formSections
    .flatMap((section) => section.fields)
    .filter((definition) => definition.type === "select" || definition.type === "multiselect")
    .map((definition) => definition.key),
);

function humanize(value: string): string {
  if (CHOICE_LABELS[value]) return CHOICE_LABELS[value];
  const words = value.replaceAll("_", " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}

function lowerFirst(value: string): string {
  if (!value || value === "—") return value;
  return value.charAt(0).toLowerCase() + value.slice(1);
}

function proseValue(value: string): string {
  if (!value || value === "—") return "belum dicatat";
  return value.trim().replace(/\.+$/, "");
}

function fitEllipsis(text: string, font: PDFFont, size: number, width: number): string {
  if (font.widthOfTextAtSize(text, size) <= width) return text;
  let result = text;
  while (result.length > 1 && font.widthOfTextAtSize(`${result}...`, size) > width) {
    result = result.slice(0, -1);
  }
  return `${result.trimEnd()}...`;
}

function pdfSafe(value: string): string {
  // Helvetica (WinAnsi) sudah mendukung em dash, en dash, dan middot sehingga
  // dibiarkan apa adanya agar placeholder "—" tidak berubah menjadi tanda minus.
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u2192/g, "->")
    .replace(/\u2022/g, "-")
    .replace(/[\u2080-\u2089]/g, (char) => String(char.charCodeAt(0) - 0x2080))
    .replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\n]/g, "?");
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

function rateLabel(value: number | null): string {
  return value === null ? "—" : `${decimal(value)}%`;
}

function prettyDate(value: string): string {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return value;
  const withTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const date = dateOnly ? new Date(`${trimmed}T12:00:00Z`) : new Date(trimmed);
  if (Number.isNaN(date.getTime())) return value;
  const options: Intl.DateTimeFormatOptions = withTime
    ? { dateStyle: "long", timeStyle: "short" }
    : { dateStyle: "long", timeZone: "UTC" };
  return new Intl.DateTimeFormat("id-ID", options).format(date);
}

function formatDate(value: string | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short" }).format(date);
}

function formatTableCell(key: string, row: FormRow): string {
  const raw = String(row[key] ?? "").trim();
  if (!raw) return "—";
  if (/^tgl(?:_|$)/.test(key)) return prettyDate(raw);
  if (/^(true|false)$/i.test(raw)) return /^true$/i.test(raw) ? "Ya" : "Tidak";
  if (NUMERIC_KEYS.has(key) && /^-?\d+(?:[.,]\d+)?$/.test(raw)) {
    const numeric = Number(raw.replace(",", "."));
    if (Number.isFinite(numeric)) {
      return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(numeric);
    }
  }
  if (CHOICE_KEYS.has(key)) return humanize(raw);
  return raw;
}

function combineParts(parts: string[], separator = " · "): string {
  const filled = parts.map((part) => part.trim()).filter((part) => part && part !== "—");
  return filled.length ? filled.join(separator) : "—";
}

function withCombinedAge(rows: FormRow[] | undefined): FormRow[] {
  return visibleRows(rows).map((row) => {
    const age = String(row.umur ?? "").trim();
    const unit = String(row.satuan_umur ?? "").trim();
    const alreadyHasUnit = Boolean(unit) && new RegExp(`(^|\\s)${unit}$`, "i").test(age);
    return {
      ...row,
      umur_lengkap: [age, alreadyHasUnit ? "" : unit].filter(Boolean).join(" "),
    };
  });
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",");
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Uint8Array.from(Buffer.from(base64, "base64"));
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
    const field = key === "pemilik_nama"
      ? textListValues(fields.pemilik_nama)
      : key === "biosekuriti"
        ? fieldSelectionValues(fields, "biosekuriti", "biosekuriti_lain", "Lainnya")
        : key === "tipe_lokasi"
          ? fieldSelectionValues(fields, "tipe_lokasi", "tipe_lokasi_lain")
          : key === "kondisi_lingkungan"
            ? fieldSelectionValues(fields, "kondisi_lingkungan", "kondisi_lingkungan_lain")
            : fields[key];
    if (Array.isArray(field)) {
      const parts = key === "pemilik_nama" ? field.map(String) : field.map((item) => humanize(String(item)));
      return parts.filter(Boolean).join(", ") || "—";
    }
    const raw = fieldText(field);
    if (raw === "—") return raw;
    if (key.startsWith("tgl_")) return prettyDate(raw);
    return SELECT_FIELD_KEYS.has(key) ? humanize(raw) : raw;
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
      x: PAGE_W - MARGIN - regular.widthOfTextAtSize(report, 7) - 0.8,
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

  function paragraph(text: string, size = 9.5, color = C.body, lineHeight = 13.6) {
    for (const line of wrap(text, regular, size, CONTENT_W)) {
      ensure(lineHeight);
      page.drawText(line, { x: MARGIN, y, size, font: regular, color });
      y -= lineHeight;
    }
  }

  function sectionTitle(text: string) {
    ensure(104);
    y -= 18;
    const headingTop = y;
    const match = /^(\d+)\.\s*(.+)$/.exec(text);
    const number = match?.[1];
    const title = match?.[2] ?? text;
    if (number) {
      const badge = 15;
      const badgeX = MARGIN;
      const badgeY = headingTop - badge;
      page.drawRectangle({ x: badgeX, y: badgeY, width: badge, height: badge, color: C.indigo });
      const numberWidth = bold.widthOfTextAtSize(number, 8);
      page.drawText(number, {
        x: badgeX + (badge - numberWidth) / 2,
        y: badgeY + 4.5,
        size: 8,
        font: bold,
        color: C.white,
      });
      page.drawText(pdfSafe(title), { x: MARGIN + 23, y: headingTop - 11.5, size: 11.5, font: bold, color: C.ink });
    } else {
      page.drawText(pdfSafe(title), { x: MARGIN, y: headingTop - 11.5, size: 11.5, font: bold, color: C.ink });
    }
    y -= 22;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.7, color: C.line });
    page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + 30, y }, thickness: 1.6, color: C.indigo });
    y -= 12;
  }

  function subsection(text: string) {
    ensure(32);
    y -= 12;
    page.drawRectangle({ x: MARGIN, y: y - 1.5, width: 4, height: 8, color: C.indigo });
    page.drawText(pdfSafe(text.toUpperCase()), { x: MARGIN + 10, y, size: 7.8, font: bold, color: C.ink });
    y -= 14;
  }

  function drawInfoCard(x: number, top: number, width: number, label: string, lines: string[], heightOverride?: number) {
    const height = heightOverride ?? 12 + lines.length * 12 + 10;
    page.drawRectangle({
      x,
      y: top - height,
      width,
      height,
      color: C.soft,
      borderColor: C.line,
      borderWidth: 0.6,
    });
    page.drawRectangle({ x, y: top - height, width: 2.4, height, color: C.indigo });
    page.drawText(pdfSafe(label).toUpperCase(), {
      x: x + 10,
      y: top - 12,
      size: 6.5,
      font: bold,
      color: C.muted,
    });
    lines.forEach((line, index) => {
      page.drawText(line, {
        x: x + 10,
        y: top - 25 - index * 12,
        size: 9,
        font: bold,
        color: C.ink,
      });
    });
    return height;
  }

  function detailGrid(entries: [string, string][]) {
    const gap = 12;
    const cellW = (CONTENT_W - gap) / 2;
    const isLong = (content: string) => wrap(content, bold, 9, cellW - 20).length > 4;
    let pending: [string, string] | null = null;

    const drawPair = (left: [string, string], right: [string, string]) => {
      const cells = [left, right].map(([label, content]) => ({
        label,
        lines: wrap(content, bold, 9, cellW - 20),
      }));
      // Tinggi kedua kartu diseragamkan agar tepi bawahnya sejajar dalam satu baris.
      const height = Math.max(...cells.map((cell) => 12 + cell.lines.length * 12 + 10));
      ensure(height + 8);
      cells.forEach((cell, column) => {
        drawInfoCard(MARGIN + column * (cellW + gap), y, cellW, cell.label, cell.lines, height);
      });
      y -= height + 8;
    };

    const drawWide = (label: string, content: string) => {
      const lines = wrap(content, bold, 9, CONTENT_W - 22);
      const height = 12 + lines.length * 12 + 10;
      if (height <= y - BOTTOM) {
        ensure(height + 8);
        drawInfoCard(MARGIN, y, CONTENT_W, label, lines);
        y -= height + 8;
        return;
      }
      ensure(32);
      page.drawText(pdfSafe(label).toUpperCase(), { x: MARGIN, y, size: 6.5, font: bold, color: C.muted });
      y -= 14;
      for (const line of lines) {
        ensure(12);
        page.drawText(line, { x: MARGIN, y, size: 9, font: bold, color: C.ink });
        y -= 12;
      }
      y -= 8;
    };

    for (const entry of entries) {
      if (isLong(entry[1])) {
        if (pending) {
          drawWide(pending[0], pending[1]);
          pending = null;
        }
        drawWide(entry[0], entry[1]);
        continue;
      }
      if (!pending) {
        pending = entry;
        continue;
      }
      drawPair(pending, entry);
      pending = null;
    }
    if (pending) drawWide(pending[0], pending[1]);
  }

  function table(columns: [string, string][], rows: FormRow[] | undefined) {
    if (!tableHasRows(rows)) return;
    const data = visibleRows(rows);
    const used = columns.filter(([key]) => data.some((row) => String(row[key] ?? "").trim()));
    const active = used.length ? used : columns.slice(0, 1);
    const padX = 5.5;
    const padY = 6;
    const headerSize = 7.2;
    const bodySize = 8;
    const headerLineHeight = 9;
    const bodyLineHeight = 10.3;

    const desired = active.map(([key, label]) => {
      const headerWidth = bold.widthOfTextAtSize(pdfSafe(label), headerSize) + padX * 2;
      let valueWidth = 0;
      for (const row of data) {
        const text = pdfSafe(formatTableCell(key, row));
        const longestWord = text.split(/\s+/).reduce(
          (max, word) => Math.max(max, regular.widthOfTextAtSize(word, bodySize)),
          0,
        );
        const fullWidth = regular.widthOfTextAtSize(text, bodySize);
        valueWidth = Math.max(valueWidth, Math.min(170, Math.max(longestWord + padX * 2, fullWidth + padX * 2)));
      }
      return Math.min(195, Math.max(52, headerWidth, valueWidth));
    });

    const minWidth = active.length >= 7 ? 38 : 46;
    const isDateColumn = active.map(([key]) => /^tgl(?:_|$)/.test(key));
    const dateWidths = active.map(([key], index) => {
      if (!isDateColumn[index]) return 0;
      const widest = data.reduce(
        (max, row) => Math.max(max, regular.widthOfTextAtSize(pdfSafe(formatTableCell(key, row)), bodySize)),
        0,
      );
      return Math.min(96, Math.max(54, widest + padX * 2 + 2));
    });
    const flexIndexes = active.map((_, index) => index).filter((index) => !isDateColumn[index]);
    const flexBudget = CONTENT_W - dateWidths.reduce((sum, width) => sum + width, 0);
    const flexMinTotal = minWidth * flexIndexes.length;

    let widths = active.map((_, index) => (isDateColumn[index] ? dateWidths[index] : 0));
    if (flexIndexes.length === 0) {
      const total = dateWidths.reduce((sum, width) => sum + width, 0) || 1;
      widths = dateWidths.map((width) => (width / total) * CONTENT_W);
    } else if (flexBudget <= flexMinTotal) {
      const base = active.map(([, label], index) =>
        isDateColumn[index] ? Math.max(44, dateWidths[index]) : Math.max(minWidth, desired[index], bold.widthOfTextAtSize(pdfSafe(label), headerSize) + padX * 2),
      );
      const total = base.reduce((sum, width) => sum + width, 0) || 1;
      widths = base.map((width) => (width / total) * CONTENT_W);
    } else {
      const extra = flexBudget - flexMinTotal;
      const weights = flexIndexes.map((index) => Math.max(0, desired[index] - minWidth));
      const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
      flexIndexes.forEach((index, position) => {
        const share = weightTotal > 0 ? (extra * weights[position]) / weightTotal : extra / flexIndexes.length;
        widths[index] = minWidth + share;
      });
    }

    const roundedWidths = widths.map((width) => Math.round(width * 100) / 100);
    roundedWidths[roundedWidths.length - 1] += Math.round((CONTENT_W - roundedWidths.reduce((sum, width) => sum + width, 0)) * 100) / 100;

    const rightAligned = active.map(([key]) => NUMERIC_KEYS.has(key));

    const headerLines = active.map(([, label], index) => wrap(label, bold, headerSize, roundedWidths[index] - padX * 2));
    const headerHeight = Math.max(...headerLines.map((lines) => lines.length)) * headerLineHeight + padY * 2 + 1;

    const drawHeader = () => {
      page.drawRectangle({
        x: MARGIN,
        y: y - headerHeight,
        width: CONTENT_W,
        height: headerHeight,
        color: C.ink,
      });
      let x = MARGIN;
      active.forEach((_, index) => {
        const lines = headerLines[index];
        lines.forEach((line, lineIndex) => {
          const text = pdfSafe(line);
          const textWidth = bold.widthOfTextAtSize(text, headerSize);
          page.drawText(text, {
            x: rightAligned[index] ? x + roundedWidths[index] - padX - textWidth : x + padX,
            y: y - padY - headerSize - lineIndex * headerLineHeight,
            size: headerSize,
            font: bold,
            color: C.white,
          });
        });
        x += roundedWidths[index];
      });
      y -= headerHeight;
    };

    ensure(headerHeight + 32);
    drawHeader();

    data.forEach((row, rowIndex) => {
      let cellLines = active.map(([key], index) => wrap(formatTableCell(key, row), regular, bodySize, roundedWidths[index] - padX * 2));
      const rowHeight = Math.max(...cellLines.map((lines) => lines.length)) * bodyLineHeight + padY * 2;
      const freshPageHeight = PAGE_H - MARGIN - 14 - BOTTOM - headerHeight - padY * 2;
      const maxLines = Math.max(1, Math.floor(freshPageHeight / bodyLineHeight));
      cellLines = cellLines.map((lines, index) => {
        if (lines.length <= maxLines) return lines;
        const clipped = lines.slice(0, maxLines);
        clipped[clipped.length - 1] = fitEllipsis(
          `${clipped[clipped.length - 1]} ...`,
          regular,
          bodySize,
          roundedWidths[index] - padX * 2,
        );
        return clipped;
      });
      const safeRowHeight = Math.min(rowHeight, maxLines * bodyLineHeight + padY * 2);

      if (y - safeRowHeight < BOTTOM) {
        newPage();
        drawHeader();
      }
      if (rowIndex % 2 === 1) {
        page.drawRectangle({
          x: MARGIN,
          y: y - safeRowHeight,
          width: CONTENT_W,
          height: safeRowHeight,
          color: C.rowAlt,
        });
      }
      let x = MARGIN;
      cellLines.forEach((lines, index) => {
        lines.forEach((line, lineIndex) => {
          const text = pdfSafe(line);
          const textWidth = regular.widthOfTextAtSize(text, bodySize);
          page.drawText(text, {
            x: rightAligned[index] ? x + roundedWidths[index] - padX - textWidth : x + padX,
            y: y - padY - bodySize + 1 - lineIndex * bodyLineHeight,
            size: bodySize,
            font: regular,
            color: C.body,
          });
        });
        x += roundedWidths[index];
      });
      y -= safeRowHeight;
      page.drawLine({
        start: { x: MARGIN, y },
        end: { x: PAGE_W - MARGIN, y },
        thickness: 0.5,
        color: C.line,
      });
    });
    y -= 10;
  }

  function metrics(cards: [string, string][]) {
    const gap = 9;
    const cardW = (CONTENT_W - gap * 3) / 4;
    const cardH = 52;
    ensure(cardH + 14);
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
      page.drawRectangle({ x, y: y - 2.8, width: cardW, height: 2.8, color: accents[index] });
      page.drawText(pdfSafe(label).toUpperCase(), { x: x + 11, y: y - 17, size: 6.5, font: bold, color: C.muted });
      page.drawText(pdfSafe(content), { x: x + 11, y: y - 38, size: 16, font: bold, color: C.ink });
    });
    y -= cardH + 14;
  }

  function chart() {
    if (!stats.sir.length) return;
    const cardH = 192;
    ensure(cardH + 14);
    const cardTop = y;
    page.drawRectangle({
      x: MARGIN,
      y: cardTop - cardH,
      width: CONTENT_W,
      height: cardH,
      color: C.white,
      borderColor: C.line,
      borderWidth: 0.8,
    });
    page.drawRectangle({ x: MARGIN, y: cardTop - 3, width: CONTENT_W, height: 3, color: C.indigo });
    page.drawText("Proyeksi simulasi epidemiologi (SIR - 30 hari)", {
      x: MARGIN + 12,
      y: cardTop - 19,
      size: 9,
      font: bold,
      color: C.ink,
    });
    page.drawText("Proyeksi ilustratif berbasis parameter investigasi", {
      x: MARGIN + 12,
      y: cardTop - 30,
      size: 7,
      font: regular,
      color: C.faint,
    });

    const plotX = MARGIN + 42;
    const plotW = CONTENT_W - 58;
    const plotTop = cardTop - 50;
    const plotBottom = cardTop - cardH + 42;
    const plotHeight = plotTop - plotBottom;
    const series: [string, number[], typeof C.white][] = [
      ["Rentan", stats.sir.map((point) => point.susceptible), C.seriesSusceptible],
      ["Terinfeksi", stats.sir.map((point) => point.infected), C.seriesInfected],
      ["Removed (pulih/keluar)", stats.sir.map((point) => point.removed), C.seriesRemoved],
    ];
    const finiteValues = series.flatMap(([, values]) => values).filter((value) => Number.isFinite(value));
    const maxValue = Math.max(1, ...finiteValues);
    const pointX = (index: number, length: number) => plotX + (plotW * index) / Math.max(length - 1, 1);
    const pointY = (value: number) => plotBottom + (plotHeight * Math.max(0, Math.min(value, maxValue))) / maxValue;

    for (let step = 0; step <= 4; step += 1) {
      const lineY = plotBottom + (plotHeight * step) / 4;
      page.drawLine({
        start: { x: plotX, y: lineY },
        end: { x: plotX + plotW, y: lineY },
        thickness: step === 0 ? 0.6 : 0.4,
        color: C.line,
      });
      const label = formatNumber(Math.round((maxValue * step) / 4));
      page.drawText(label, {
        x: plotX - 6 - regular.widthOfTextAtSize(label, 6),
        y: lineY - 2,
        size: 6,
        font: regular,
        color: C.faint,
      });
    }

    const tickIndexes = [...new Set([0, 7, 14, 21, stats.sir.length - 1])].filter(
      (index) => index >= 0 && index < stats.sir.length,
    );
    tickIndexes.forEach((index) => {
      const tickX = pointX(index, stats.sir.length);
      if (index !== 0 && index !== stats.sir.length - 1) {
        page.drawLine({
          start: { x: tickX, y: plotBottom },
          end: { x: tickX, y: plotTop },
          thickness: 0.35,
          color: C.soft,
        });
      }
      const label = String(stats.sir[index]?.day ?? index + 1);
      page.drawText(label, {
        x: tickX - regular.widthOfTextAtSize(label, 6) / 2,
        y: plotBottom - 10,
        size: 6,
        font: regular,
        color: C.faint,
      });
    });

    series.forEach(([, values, color]) => {
      for (let index = 1; index < values.length; index += 1) {
        page.drawLine({
          start: { x: pointX(index - 1, values.length), y: pointY(values[index - 1]) },
          end: { x: pointX(index, values.length), y: pointY(values[index]) },
          thickness: 1.6,
          color,
        });
      }
      const lastIndex = values.length - 1;
      if (lastIndex >= 0) {
        page.drawCircle({
          x: pointX(lastIndex, values.length),
          y: pointY(values[lastIndex]),
          size: 2.2,
          color,
          borderColor: C.white,
          borderWidth: 1,
        });
      }
    });

    let legendX = plotX;
    const legendY = cardTop - cardH + 20;
    series.forEach(([label, , color]) => {
      page.drawRectangle({ x: legendX, y: legendY - 3, width: 6.5, height: 6.5, color });
      const text = pdfSafe(label);
      page.drawText(text, { x: legendX + 10, y: legendY - 2.5, size: 6.5, font: regular, color: C.muted });
      legendX += 10 + regular.widthOfTextAtSize(text, 6.5) + 18;
    });
    const axisLabel = "Hari";
    page.drawText(axisLabel, {
      x: plotX + plotW - regular.widthOfTextAtSize(axisLabel, 6),
      y: plotBottom - 20,
      size: 6,
      font: regular,
      color: C.faint,
    });

    y = cardTop - cardH - 14;
  }

  function bullets(title: string, items: string[]) {
    if (!items.length) return;
    const firstLines = wrap(items[0], regular, 9.5, CONTENT_W - 16);
    ensure(30 + firstLines.length * 13.2 + 5);
    subsection(title);
    for (const item of items) {
      const lines = wrap(item, regular, 9.5, CONTENT_W - 16);
      const height = lines.length * 13.2 + 5;
      ensure(height);
      page.drawCircle({ x: MARGIN + 3.5, y: y + 3.2, size: 1.55, color: C.indigo });
      lines.forEach((line, index) => {
        page.drawText(line, { x: MARGIN + 13, y: y - index * 13.2, size: 9.5, font: regular, color: C.body });
      });
      y -= height;
    }
    y -= 6;
  }

  // ---------------- COVER ----------------
  y = PAGE_H - MARGIN;
  page.drawRectangle({ x: 0, y: PAGE_H - 8, width: PAGE_W, height: 8, color: C.indigo });

  const reportStatus = investigation.status === "validated"
    ? "TERVALIDASI"
    : investigation.status === "archived"
      ? "DIARSIPKAN"
      : "DRAFT";
  const reportStatusColor = investigation.status === "validated" ? C.green : investigation.status === "archived" ? C.muted : C.amber;
  const reportStatusFill = investigation.status === "validated" ? C.greenSoft : investigation.status === "archived" ? C.soft : C.amberSoft;

  const markSize = 30;
  page.drawRectangle({ x: MARGIN, y: y - markSize, width: markSize, height: markSize, color: C.indigo });
  page.drawText("BV", { x: MARGIN + 7, y: y - 20, size: 12, font: bold, color: C.white });
  page.drawText("BALAI VETERINER LAMPUNG", { x: MARGIN + 40, y: y - 12, size: 8.6, font: bold, color: C.ink });
  page.drawText("Sistem Surveilans Penyakit Hewan", { x: MARGIN + 40, y: y - 23, size: 7, font: regular, color: C.muted });

  const statusW = bold.widthOfTextAtSize(reportStatus, 6.5) + 16;
  const statusX = PAGE_W - MARGIN - statusW;
  page.drawRectangle({
    x: statusX,
    y: y - 24,
    width: statusW,
    height: 16,
    color: reportStatusFill,
    borderColor: reportStatusColor,
    borderWidth: 0.6,
  });
  page.drawText(reportStatus, { x: statusX + 8, y: y - 18.5, size: 6.5, font: bold, color: reportStatusColor });
  y -= 46;

  page.drawText("DOKUMEN INVESTIGASI TERPADU", {
    x: MARGIN,
    y,
    size: 7.5,
    font: bold,
    color: C.indigoDeep,
  });
  y -= 24;
  const coverTitleLines = wrap("Laporan Investigasi Penyakit Hewan", bold, 21, CONTENT_W);
  coverTitleLines.forEach((line) => {
    page.drawText(line, { x: MARGIN, y, size: 21, font: bold, color: C.ink });
    y -= 26;
  });
  const coverSubtitleLines = wrap(`${investigation.nomorFormulir}  ·  ${diagnosis}`, regular, 9.5, CONTENT_W);
  coverSubtitleLines.forEach((line) => {
    page.drawText(line, { x: MARGIN, y, size: 9.5, font: regular, color: C.muted });
    y -= 13;
  });
  y -= 16;

  const meta: [string, string][] = [
    ["Lokasi", location || "—"],
    ["Pemilik peternakan", value("pemilik_nama")],
    ["Tanggal investigasi", value("tgl_investigasi_mulai")],
    ["Status kasus", value("status_kasus").toUpperCase()],
    ["Ketua tim", value("ketua_tim_nama")],
    ["Status laporan", reportStatus],
  ];
  const metaGap = 8;
  const metaW = (CONTENT_W - metaGap * 2) / 3;
  for (let index = 0; index < meta.length; index += 3) {
    const row = meta.slice(index, index + 3);
    const cells = row.map(([label, content]) => {
      const lines = wrap(content, bold, 8, metaW - 20);
      return { label, lines, height: 12 + lines.length * 11 + 10 };
    });
    const rowHeight = Math.max(...cells.map((cell) => cell.height));
    ensure(rowHeight + metaGap);
    cells.forEach((cell, column) => {
      const x = MARGIN + column * (metaW + metaGap);
      page.drawRectangle({
        x,
        y: y - rowHeight,
        width: metaW,
        height: rowHeight,
        color: C.white,
        borderColor: C.line,
        borderWidth: 0.6,
      });
      page.drawRectangle({ x, y: y - rowHeight, width: 2.2, height: rowHeight, color: C.indigo });
      page.drawText(pdfSafe(cell.label).toUpperCase(), { x: x + 10, y: y - 12, size: 6.2, font: bold, color: C.faint });
      cell.lines.forEach((line, lineIndex) => {
        page.drawText(line, { x: x + 10, y: y - 24 - lineIndex * 11, size: 8, font: bold, color: C.ink });
      });
    });
    y -= rowHeight + metaGap;
  }
  y -= 2;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.7, color: C.line });
  page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + 30, y }, thickness: 1.6, color: C.indigo });
  y -= 8;

  // ---------------- 1 ----------------
  sectionTitle("1. Ringkasan eksekutif");
  const investigationType = value("jenis_investigasi");
  paragraph(
    `${investigationType === "—" ? "Investigasi" : investigationType} dilakukan di ${location || "lokasi yang belum dicantumkan"} dengan diagnosis kerja ${proseValue(value("diagnosis_kerja"))} dan status kasus: ${lowerFirst(proseValue(value("status_kasus")))}. Populasi berisiko ${formatNumber(stats.population)}, sakit ${formatNumber(stats.sick)}, dan mati ${formatNumber(stats.dead)} ekor.`,
  );
  y -= 10;
  metrics([
    ["Morbiditas", rateLabel(stats.morbidity)],
    ["Mortalitas", rateLabel(stats.mortality)],
    ["CFR", rateLabel(stats.cfr)],
    ["Estimasi R0", stats.r0 === null ? "—" : decimal(stats.r0)],
  ]);
  if (stats.sir.length > 0) {
    chart();
  } else {
    paragraph(stats.sirReason ?? "Model SIR tidak berlaku untuk data ini.");
  }

  // ---------------- 2 ----------------
  sectionTitle("2. Latar belakang & identitas");
  detailGrid([
    ["Sumber informasi", value("sumber_informasi")],
    ["Pelapor", combineParts([value("nama_pelapor"), value("kontak_pelapor")])],
    ["Tanggal laporan diterima", value("tgl_laporan_diterima")],
    ["Penyakit yang dicurigai", value("penyakit_dicurigai_awal")],
    ["Ketua tim", combineParts([value("ketua_tim_nama"), value("ketua_tim_instansi")])],
    ["Anggota tim", tableSummary(investigation.tables.anggota_tim, ["nama", "instansi", "jabatan"])],
  ]);

  // ---------------- 3 ----------------
  sectionTitle("3. Tujuan & metode");
  paragraph(
    `Investigasi dilakukan untuk mendeskripsikan kejadian penyakit, menilai faktor risiko, mengidentifikasi dugaan sumber penularan, dan menyusun rekomendasi pengendalian. Metode dan dasar penetapan: ${proseValue(value("dasar_penetapan"))}. Definisi kasus: ${proseValue(value("definisi_kasus"))}.`,
  );

  // ---------------- 4 ----------------
  sectionTitle("4. Lokasi & peternakan");
  detailGrid([
    ["Alamat lengkap", value("alamat_lengkap")],
    ["Koordinat", combineParts([value("koordinat_lat"), value("koordinat_lng")], ", ")],
    ["Tipe lokasi", value("tipe_lokasi")],
    ["Kondisi lingkungan", value("kondisi_lingkungan")],
    ["Tipe usaha", value("tipe_usaha")],
    ["Sistem pemeliharaan", value("sistem_pemeliharaan")],
    ["Biosekuriti", value("biosekuriti")],
    ["Sumber pakan / air", combineParts([value("sumber_pakan"), value("sumber_air")], " / ")],
  ]);

  // ---------------- 5 ----------------
  sectionTitle("5. Populasi & distribusi kasus");
  table(
    [
      ["spesies", "Spesies"],
      ["spesies_lain", "Spesies lain"],
      ["populasi_berisiko", "Berisiko"],
      ["jml_sakit", "Sakit"],
      ["jml_mati", "Mati"],
      ["jml_dipotong_paksa", "Dipotong"],
      ["jml_sehat_saat_ini", "Sehat"],
    ],
    (investigation.tables.populasi ?? []).map((row) => ({
      ...row,
      jml_sehat_saat_ini: String(calculateHealthyPopulation(row)),
    })),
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
      ["id_hewan", "ID hewan"],
      ["status", "Status"],
      ["dijual_kemana", "Dijual ke mana"],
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
        .map((key) => `${humanize(key.replace("nekropsi_", ""))}: ${value(key)}`)
        .filter((line) => !line.endsWith("—"))
        .join("; ") || "—",
    ],
  ]);
  table(
    [
      ["id_hewan", "ID hewan"],
      ["spesies_ras", "Spesies/ras"],
      ["umur_lengkap", "Umur"],
      ["jenis_kelamin", "Kelamin"],
      ["bcs", "BCS"],
      ["suhu_c", "Suhu °C"],
      ["denyut_nadi", "Nadi"],
      ["frek_napas", "Napas"],
    ],
    withCombinedAge(investigation.tables.pemeriksaan_fisik),
  );

  // ---------------- 8 ----------------
  sectionTitle("8. Laboratorium & diagnosis");
  detailGrid([
    ["Diagnosis kerja", value("diagnosis_kerja")],
    ["Diagnosis banding", value("diagnosis_banding")],
    ["Status kasus", value("status_kasus")],
    ["Hasil laboratorium", value("hasil_lab")],
    ["Uji cepat lapangan", value("uji_cepat_lapangan")],
    ["Tanggal pengiriman", value("tgl_kirim_sampel")],
  ]);
  table(
    [
      ["lab_tujuan", "Laboratorium tujuan"],
    ],
    investigation.tables.lab_tujuan,
  );
  table(
    [
      ["kode_sampel", "Kode sampel"],
      ["jenis_hewan", "Jenis hewan"],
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
  if (isZoonosisCase(investigation)) {
    detailGrid([
      ["Jumlah orang kontak", value("zoonosis_kontak_orang")],
      ["Orang bergejala", value("zoonosis_orang_bergejala")],
      ["APD", value("zoonosis_apd")],
      ["Dilaporkan ke Dinkes", value("zoonosis_lapor_dinkes")],
      ["Tindak lanjut", value("zoonosis_tindak_lanjut")],
    ]);
  } else {
    paragraph("Bagian ini dilewati karena kasus tidak dikategorikan sebagai zoonosis.", 9.5, C.muted);
  }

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
    ensure(Math.min(lines.length, 6) * 12 + 4);
    lines.forEach((line) => {
      ensure(12);
      page.drawText(line, { x: MARGIN, y, size: 8.5, font: regular, color: C.faint });
      y -= 12;
    });
  }

  // ---------------- 12 ----------------
  sectionTitle("12. Lampiran & parameter");
  detailGrid([
    ["Keterangan lampiran", value("lampiran_catatan")],
  ]);
  y -= 8;
  const attachments = parseAttachments(fields.lampiran_foto);
  if (attachments.length === 0) {
    paragraph("Tidak ada lampiran foto / sketsa.", 9.5, C.muted);
  } else {
    for (const attachment of attachments) {
      ensure(28);
      page.drawText(`- ${pdfSafe(attachment.name)} (${formatAttachmentSize(attachment.size)})`, {
        x: MARGIN,
        y,
        size: 9,
        font: bold,
        color: C.ink,
      });
      y -= 14;

      if (isImageAttachment(attachment)) {
        try {
          const bytes = dataUrlToBytes(attachment.dataUrl);
          const embedded = attachment.type === "image/png" || /\.png$/i.test(attachment.name)
            ? await doc.embedPng(bytes)
            : await doc.embedJpg(bytes);
          const maxW = CONTENT_W;
          const maxH = 320;
          const scale = Math.min(maxW / embedded.width, maxH / embedded.height, 1);
          const drawW = embedded.width * scale;
          const drawH = embedded.height * scale;
          ensure(drawH + 18);
          page.drawImage(embedded, { x: MARGIN, y: y - drawH, width: drawW, height: drawH });
          y -= drawH + 10;
          page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + drawW, y }, thickness: 0.5, color: C.line });
          y -= 10;
        } catch {
          paragraph("Pratinjau gambar tidak dapat dimuat pada PDF.", 8.5, C.faint, 12);
        }
      } else {
        paragraph("Dokumen PDF dilampirkan sebagai file (lihat lampiran digital / unduhan).", 8.5, C.muted, 12);
      }
    }
  }

  // ---------------- 13 ----------------
  sectionTitle("13. Pengesahan");
  if (tableHasRows(investigation.tables.pengesahan)) {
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
  } else {
    paragraph("Belum ada data pengesahan yang dicatat.", 9.5, C.muted);
  }
  y -= 4;
  const validationSummary = investigation.validatedAt
    ? `Divalidasi pada ${formatDate(investigation.validatedAt)}.`
    : "Dokumen ini belum divalidasi.";
  paragraph(
    `${validationSummary} Estimasi R0 dan simulasi epidemiologi bersifat ilustratif, bukan pengganti konfirmasi diagnostik atau penilaian epidemiolog.`,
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
