"use client";

import { Check, ChevronDown, Search, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Investigation } from "@/lib/investigations";

const MAX_VISIBLE = 50;

type InvestigationPickerProps = {
  options: Investigation[];
  value: string;
  onChange: (id: string) => void;
};

export function InvestigationPicker({ options, value, onChange }: InvestigationPickerProps) {
  const selected = options.find((item) => item.id === value) ?? options[0] ?? null;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const deferredQuery = useDeferredValue(query);

  const haystacks = useMemo(() => new Map(options.map((item) => [item.id, searchText(item)])), [options]);

  const filtered = useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((item) => (haystacks.get(item.id) ?? "").includes(needle));
  }, [deferredQuery, haystacks, options]);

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

  function choose(item: Investigation) {
    onChange(item.id);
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
    <div className={`picker${open ? " open" : ""}`} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className="picker-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPicker())}
      >
        <span className="picker-trigger-copy">
          <strong>{selected?.nomorFormulir || "Investigasi"}</strong>
          <small>{selected ? suffixOf(selected) : "Belum ada investigasi"}</small>
        </span>
        <ChevronDown size={15} className="picker-caret" aria-hidden="true" />
      </button>

      {open && (
        <div className="picker-card">
          <form
            className="picker-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              const item = visible[active];
              if (item) choose(item);
            }}
          >
            <input
              ref={searchRef}
              value={query}
              placeholder="Cari nomor formulir, diagnosis, nama pemilik, atau lokasi"
              aria-label="Cari formulir investigasi"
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
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="picker-search-clear"
                aria-label="Hapus pencarian"
                onClick={() => {
                  setQuery("");
                  setActiveIndex(0);
                  searchRef.current?.focus();
                }}
              >
                <X size={11} />
              </button>
            )}
            <button type="submit" className="picker-search-btn" aria-label="Cari" title="Cari">
              <Search size={14} />
            </button>
          </form>

          <div className="picker-list" role="listbox" aria-label="Daftar formulir investigasi" ref={listRef}>
            {visible.length === 0 ? (
              <div className="picker-empty">Tidak ada formulir yang cocok dengan “{query}”.</div>
            ) : (
              visible.map((item, index) => {
                const isSelected = item.id === selected?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    data-index={index}
                    aria-selected={isSelected}
                    className={`picker-option${index === active ? " is-active" : ""}${isSelected ? " is-selected" : ""}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(item)}
                  >
                    <span className="picker-option-main">
                      <strong>{item.nomorFormulir || "Investigasi"}</strong>
                      <small>{suffixOf(item)}</small>
                    </span>
                    <span className={`status-badge status-${item.status}`}>{statusLabel(item.status)}</span>
                    {isSelected && <Check size={13} className="picker-check" aria-hidden="true" />}
                  </button>
                );
              })
            )}
          </div>

          <div className="picker-foot">
            <span><strong>{filtered.length}</strong> formulir</span>
            {filtered.length > MAX_VISIBLE && <span className="picker-hint">Ketik untuk mempersempit pilihan</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function suffixOf(item: Investigation) {
  const diagnosis = text(item.fields.diagnosis_kerja);
  const status = text(item.fields.status_kasus);
  return diagnosis !== "—" ? diagnosis : status !== "—" ? status : "Draft";
}

function statusLabel(status: Investigation["status"]) {
  if (status === "validated") return "Tervalidasi";
  if (status === "archived") return "Diarsipkan";
  return "Draft";
}

function searchText(item: Investigation) {
  return [
    item.nomorFormulir,
    item.fields.diagnosis_kerja,
    item.fields.penyakit_dicurigai_awal,
    item.fields.status_kasus,
    item.fields.jenis_investigasi,
    item.fields.desa,
    item.fields.kecamatan,
    item.fields.kabupaten,
    item.fields.provinsi,
    item.fields.pemilik_nama,
    statusLabel(item.status),
  ]
    .map((value) => (Array.isArray(value) ? value.join(" ") : value == null ? "" : String(value)))
    .join(" ")
    .toLowerCase();
}

function text(value: Investigation["fields"][string] | undefined) {
  if (Array.isArray(value)) return value.join(", ") || "—";
  if (value === true) return "Ya";
  if (value === false || value === undefined || value === null || value === "") return "—";
  return String(value);
}
