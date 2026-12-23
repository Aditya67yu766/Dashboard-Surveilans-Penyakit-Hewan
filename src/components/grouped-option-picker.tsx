"use client";

import { Check, ChevronDown, Search, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { groupedTableOptions, type GroupedTableOption, type TableOptionGroup } from "@/lib/investigations";

type PopoverPosition = {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
};

type GroupedOptionPickerProps = {
  groups: TableOptionGroup[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
};

function measurePosition(trigger: HTMLElement): PopoverPosition {
  const rect = trigger.getBoundingClientRect();
  const margin = 10;
  const width = Math.min(Math.max(rect.width, 330), window.innerWidth - margin * 2);
  const left = Math.min(Math.max(margin, rect.left), Math.max(margin, window.innerWidth - width - margin));
  const spaceBelow = window.innerHeight - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const openAbove = spaceBelow < 240 && spaceAbove > spaceBelow;
  const maxHeight = Math.max(180, Math.min(420, (openAbove ? spaceAbove : spaceBelow) - 6));
  return openAbove
    ? { bottom: window.innerHeight - rect.top + 6, left, width, maxHeight }
    : { top: rect.bottom + 6, left, width, maxHeight };
}

/**
 * Dropdown uji laboratorium yang dikelompokkan per lab.
 * Daftar dirender lewat portal dengan posisi fixed supaya tidak terpotong
 * atau tertimpa oleh wadah tabel yang memiliki overflow.
 */
export function GroupedOptionPicker({
  groups,
  value,
  onChange,
  ariaLabel,
  placeholder = "Pilih uji...",
}: GroupedOptionPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const deferredQuery = useDeferredValue(query);

  const baseOptions = useMemo(() => groupedTableOptions(groups), [groups]);

  // Nilai lama (sebelum ada pengelompokan per lab) tetap dikenali dan
  // ditampilkan pada grup asalnya selama namanya hanya ada di satu lab.
  const selected = useMemo<GroupedTableOption | null>(() => {
    const exact = baseOptions.find((option) => option.value === value);
    if (exact) return exact;
    if (!value) return null;
    const sameLabel = baseOptions.filter((option) => option.label === value);
    return sameLabel.length === 1 ? sameLabel[0] : null;
  }, [baseOptions, value]);

  const options = useMemo<GroupedTableOption[]>(() => {
    if (!value || selected) return baseOptions;
    return [{ group: "Nilai tersimpan", label: value, value }, ...baseOptions];
  }, [baseOptions, selected, value]);

  const filtered = useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) => `${option.label} ${option.group}`.toLowerCase().includes(needle));
  }, [deferredQuery, options]);

  const visibleGroups = useMemo(() => {
    const map = new Map<string, { option: GroupedTableOption; index: number }[]>();
    filtered.forEach((option, index) => {
      const items = map.get(option.group) ?? [];
      items.push({ option, index });
      map.set(option.group, items);
    });
    return [...map.entries()];
  }, [filtered]);

  const active = Math.min(activeIndex, Math.max(filtered.length - 1, 0));

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (trigger) setPosition(measurePosition(trigger));
    };

    const frame = requestAnimationFrame(() => searchRef.current?.focus());

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || cardRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onScroll = (event: Event) => {
      if (cardRef.current?.contains(event.target as Node)) return;
      updatePosition();
    };
    const onResize = () => updatePosition();

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  function openPicker() {
    const trigger = triggerRef.current;
    if (trigger) setPosition(measurePosition(trigger));
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  }

  function choose(option: GroupedTableOption | null) {
    onChange(option?.value ?? "");
    setOpen(false);
  }

  function moveActive(next: number) {
    if (!filtered.length) return;
    const clamped = Math.max(0, Math.min(next, filtered.length - 1));
    setActiveIndex(clamped);
    requestAnimationFrame(() => {
      listRef.current?.querySelector<HTMLElement>(`[data-option-index="${clamped}"]`)?.scrollIntoView({ block: "nearest" });
    });
  }

  const isSelected = (option: GroupedTableOption) =>
    selected ? option.value === selected.value : option.value === value;

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        className={`test-picker-trigger${open ? " is-open" : ""}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={selected ? `${selected.label} — ${selected.group}` : value || undefined}
        onClick={() => (open ? setOpen(false) : openPicker())}
      >
        <span className="test-picker-copy">
          <strong>{selected?.label ?? (value || placeholder)}</strong>
          <small>{selected?.group ?? (value ? "Nilai tersimpan" : "Pilih laboratorium & uji")}</small>
        </span>
        <ChevronDown size={14} className="test-picker-caret" aria-hidden="true" />
      </button>

      {open && position && createPortal(
        <div
          ref={cardRef}
          className="test-picker-card"
          style={{
            top: position.top,
            bottom: position.bottom,
            left: position.left,
            width: position.width,
            maxHeight: position.maxHeight,
          }}
          role="dialog"
          aria-label="Pilih uji laboratorium"
        >
          <div className="test-picker-search">
            <Search size={13} aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              placeholder="Cari uji atau laboratorium..."
              aria-label="Cari uji laboratorium"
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
                  const option = filtered[active];
                  if (option) choose(option);
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="test-picker-search-clear"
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
          </div>

          <div className="test-picker-list" role="listbox" aria-label="Daftar uji per laboratorium" ref={listRef}>
            {visibleGroups.length === 0 ? (
              <div className="test-picker-empty">Tidak ada uji yang cocok dengan “{query}”.</div>
            ) : (
              visibleGroups.map(([group, items]) => (
                <div key={group} className="test-picker-group">
                  <div className="test-picker-group-label">
                    {group}
                    <span>{items.length}</span>
                  </div>
                  {items.map(({ option, index }) => {
                    const activeOption = isSelected(option);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={activeOption}
                        data-option-index={index}
                        className={`test-picker-option${index === active ? " is-active" : ""}${activeOption ? " is-selected" : ""}`}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => {
                          onChange(option.value);
                          setOpen(false);
                        }}
                      >
                        <span>{option.label}</span>
                        {activeOption && <Check size={12} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          <div className="test-picker-foot">
            <span><strong>{filtered.length}</strong> uji · {visibleGroups.length} lab</span>
            {value && (
              <button
                type="button"
                className="test-picker-clear"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                Kosongkan
              </button>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
