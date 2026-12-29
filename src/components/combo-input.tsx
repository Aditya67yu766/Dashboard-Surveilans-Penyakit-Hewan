"use client";

import { Check, ChevronDown } from "lucide-react";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

type PopoverPosition = {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
};

type ComboInputProps = {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  minWidth?: number;
  formatOption?: (option: string) => string;
};

function measurePosition(trigger: HTMLElement): PopoverPosition {
  const rect = trigger.getBoundingClientRect();
  const margin = 10;
  const width = Math.min(Math.max(rect.width, 220), window.innerWidth - margin * 2);
  const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
  const spaceBelow = window.innerHeight - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
  const maxHeight = Math.max(160, Math.min(360, (openAbove ? spaceAbove : spaceBelow) - 6));
  return openAbove
    ? { bottom: window.innerHeight - rect.top + 6, left, width, maxHeight }
    : { top: rect.bottom + 6, left, width, maxHeight };
}

/**
 * Kolom teks dengan dropdown modern: pilihan bisa diklik dari daftar,
 * difilter dengan mengetik, atau diisi bebas sesuai kebutuhan.
 */
export function ComboInput({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = "Pilih atau ketik",
  minWidth = 110,
  formatOption,
}: ComboInputProps) {
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const deferredFilter = useDeferredValue(filter);

  const uniqueOptions = useMemo(
    () => [...new Set(options.map((option) => option.trim()).filter(Boolean))],
    [options],
  );

  const filtered = useMemo(() => {
    const needle = deferredFilter.trim().toLowerCase();
    if (!needle) return uniqueOptions;
    return uniqueOptions.filter((option) => option.toLowerCase().includes(needle));
  }, [deferredFilter, uniqueOptions]);

  const active = activeIndex >= 0 && activeIndex < filtered.length ? activeIndex : -1;
  const displayOption = formatOption ?? ((option: string) => option.replaceAll("_", " "));

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const trigger = wrapperRef.current;
      if (trigger) setPosition(measurePosition(trigger));
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (wrapperRef.current?.contains(target) || cardRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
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
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  function openWith(nextFilter: string, nextActive: number) {
    const trigger = wrapperRef.current;
    if (trigger) setPosition(measurePosition(trigger));
    setFilter(nextFilter);
    setActiveIndex(nextActive);
    setOpen(true);
  }

  function openPicker() {
    const selectedIndex = value ? uniqueOptions.indexOf(value) : -1;
    openWith("", selectedIndex);
  }

  function choose(option: string) {
    onChange(option);
    setFilter("");
    setOpen(false);
  }

  function moveActive(next: number) {
    if (!filtered.length) return;
    const clamped = Math.max(0, Math.min(next, filtered.length - 1));
    setActiveIndex(clamped);
    requestAnimationFrame(() => {
      listRef.current?.querySelector<HTMLElement>(`[data-combo-index="${clamped}"]`)?.scrollIntoView({ block: "nearest" });
    });
  }

  function togglePicker() {
    if (open) {
      setOpen(false);
      return;
    }
    openPicker();
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  return (
    <div ref={wrapperRef} className="combo-field" style={{ minWidth }}>
      <input
        ref={inputRef}
        className="form-input combo-input"
        type="text"
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={active >= 0 ? `${listboxId}-option-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          const next = event.target.value;
          onChange(next);
          openWith(next, -1);
        }}
        onFocus={() => {
          if (!open) openPicker();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            if (!open) {
              openPicker();
              return;
            }
            moveActive(active < 0 ? 0 : active + 1);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) {
              openPicker();
              return;
            }
            moveActive(active < 0 ? filtered.length - 1 : active - 1);
          } else if (event.key === "Enter" && open) {
            if (active >= 0 && filtered[active]) {
              event.preventDefault();
              choose(filtered[active]);
            } else {
              setOpen(false);
            }
          } else if (event.key === "Escape" && open) {
            event.stopPropagation();
            setOpen(false);
          } else if (event.key === "Tab" && open) {
            setOpen(false);
          }
        }}
      />
      <button
        type="button"
        className="combo-toggle"
        aria-label={`Tampilkan pilihan ${ariaLabel}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        tabIndex={-1}
        onMouseDown={(event) => event.preventDefault()}
        onClick={togglePicker}
      >
        <ChevronDown size={13} aria-hidden="true" />
      </button>

      {open && position && createPortal(
        <div
          ref={cardRef}
          className="test-picker-card combo-card"
          style={{
            top: position.top,
            bottom: position.bottom,
            left: position.left,
            width: position.width,
            maxHeight: position.maxHeight,
          }}
          role="dialog"
          aria-label={`Pilihan ${ariaLabel}`}
        >
          <div
            ref={listRef}
            id={listboxId}
            className="test-picker-list"
            role="listbox"
            aria-label={`Daftar pilihan ${ariaLabel}`}
          >
            {filtered.length === 0 ? (
              <div className="test-picker-empty">
                Tidak ada pilihan yang cocok.<br />
                Nilai yang diketik tetap dipakai.
              </div>
            ) : filtered.map((option, index) => {
              const selected = option === value;
              return (
                <button
                  key={option}
                  id={`${listboxId}-option-${index}`}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-combo-index={index}
                  className={`test-picker-option${index === active ? " is-active" : ""}${selected ? " is-selected" : ""}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(option)}
                >
                  <span>{displayOption(option)}</span>
                  {selected && <Check size={12} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          <div className="test-picker-foot">
            <span><strong>{filtered.length}</strong> pilihan</span>
            <span>Pilih atau ketik langsung</span>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
