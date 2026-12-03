"use client";

import { Check, ChevronDown, FileText, MapPin, Search, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Investigation } from "@/lib/investigations";

const MAX_VISIBLE = 40;

type ReportPickerProps = {
  reports: Investigation[];
  value: string;
  onChange: (id: string) => void;
};

export function ReportPicker({ reports, value, onChange }: ReportPickerProps) {
  const selected = reports.find((report) => report.id === value) ?? reports[0] ?? null;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const deferredQuery = useDeferredValue(query);

  const haystacks = useMemo(
    () => new Map(reports.map((report) => [report.id, searchText(report)])),
    [reports],
  );

  const filtered = useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase();
    if (!needle) return reports;
    return reports.filter((report) => (haystacks.get(report.id) ?? "").includes(needle));
  }, [deferredQuery, haystacks, reports]);

  const visible = filtered.slice(0, MAX_VISIBLE);
  const active = Math.min(activeIndex, Math.max(visible.length - 1, 0));

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function openPicker() {
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  }

  function choose(report: Investigation) {
    onChange(report.id);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function moveActive(next: number) {
    const clamped = Math.max(0, Math.min(next, visible.length - 1));
    setActiveIndex(clamped);
    requestAnimationFrame(() => {
      listRef.current?.querySelector<HTMLElement>(`[data-index="${clamped}"]`)?.scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <div className={`report-picker${open ? " open" : ""}`} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className={`report-picker-trigger${open ? " open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPicker())}
      >
        <span className="report-picker-icon"><FileText size={15} /></span>
        <span className="report-picker-copy">
          <strong>{selected?.nomorFormulir ?? "Pilih laporan"}</strong>
          <small>{selected ? `${diagnosisOf(selected)} · ${placeOf(selected)}` : "Belum ada laporan tervalidasi"}</small>
        </span>
        <ChevronDown size={15} className="report-picker-caret" aria-hidden="true" />
      </button>

      {open && (
        <div className="report-picker-pop">
          <div className="report-picker-search">
            <Search size={14} aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              placeholder="Cari nomor, diagnosis, desa, pemilik…"
              aria-label="Cari laporan"
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  moveActive(active + 1);
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  moveActive(active - 1);
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  const report = visible[active];
                  if (report) choose(report);
                }
              }}
            />
            {query && (
              <button type="button" className="report-picker-clear" aria-label="Hapus pencarian" onClick={() => setQuery("")}>
                <X size={11} />
              </button>
            )}
          </div>

          <div className="report-picker-list" role="listbox" aria-label="Daftar laporan" ref={listRef}>
            {visible.length === 0 ? (
              <div className="report-picker-empty">Tidak ada laporan yang cocok dengan “{query}”.</div>
            ) : (
              visible.map((report, index) => {
                const isSelected = report.id === selected?.id;
                return (
                  <button
                    key={report.id}
                    type="button"
                    role="option"
                    data-index={index}
                    aria-selected={isSelected}
                    className={`report-picker-option${index === active ? " is-active" : ""}${isSelected ? " is-selected" : ""}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(report)}
                  >
                    <span className="report-picker-option-main">
                      <strong>{report.nomorFormulir}</strong>
                      <small>{diagnosisOf(report)}</small>
                    </span>
                    <span className="report-picker-option-meta">
                      <span><MapPin size={9} /> {placeOf(report)}</span>
                      <span>{shortDate(report)}</span>
                    </span>
                    {isSelected && <Check size={13} className="report-picker-check" aria-hidden="true" />}
                  </button>
                );
              })
            )}
          </div>

          <div className="report-picker-foot">
            <span>
              {filtered.length > MAX_VISIBLE
                ? <>Menampilkan <strong>{visible.length}</strong> dari {filtered.length} laporan</>
                : <><strong>{filtered.length}</strong> laporan</>}
            </span>
            {filtered.length > MAX_VISIBLE && <span className="report-picker-hint">Ketik untuk mempersempit</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function searchText(report: Investigation) {
  return [
    report.nomorFormulir,
    report.fields.diagnosis_kerja,
    report.fields.penyakit_dicurigai_awal,
    report.fields.desa,
    report.fields.kecamatan,
    report.fields.kabupaten,
    report.fields.provinsi,
    report.fields.pemilik_nama,
    report.fields.status_kasus,
  ]
    .map((value) => (Array.isArray(value) ? value.join(" ") : value == null ? "" : String(value)))
    .join(" ")
    .toLowerCase();
}

function diagnosisOf(report: Investigation) {
  const value = report.fields.diagnosis_kerja || report.fields.penyakit_dicurigai_awal;
  return value ? String(value) : "Investigasi penyakit hewan";
}

function placeOf(report: Investigation) {
  const parts = [report.fields.desa, report.fields.kecamatan, report.fields.kabupaten]
    .map((value) => (value ? String(value) : ""))
    .filter(Boolean);
  return parts.length ? parts.join(", ") : "Lokasi belum diisi";
}

function shortDate(report: Investigation) {
  const raw = report.validatedAt ?? report.createdAt;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "2-digit" }).format(date);
}
