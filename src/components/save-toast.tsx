"use client";

import { Check, ShieldAlert, X } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";

export type SaveToastTone = "success" | "error";

export type SaveToastData = {
  /** Nilai unik agar animasi dan penghitung waktu dimulai ulang pada setiap penyimpanan. */
  id: number;
  title: string;
  detail?: string;
  duration?: number;
  tone?: SaveToastTone;
};

const DEFAULT_DURATION = 2800;

/**
 * Kartu notifikasi di tengah layar. Dirender lewat portal agar tidak terpengaruh
 * transform/overflow elemen induk, dan penghitung waktu selalu dibersihkan
 * ketika kartu diganti atau komponen dilepas.
 */
export function SaveToast({ toast, onClose }: { toast: SaveToastData | null; onClose: () => void }) {
  const closeRef = useRef(onClose);
  const duration = toast?.duration ?? DEFAULT_DURATION;

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => closeRef.current(), duration);
    return () => window.clearTimeout(timer);
  }, [toast, duration]);

  useEffect(() => {
    if (!toast) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toast]);

  if (!toast || typeof document === "undefined") return null;
  const isError = toast.tone === "error";

  return createPortal(
    <div className="save-toast-layer">
      <div
        key={toast.id}
        className={`save-toast-card${isError ? " save-toast-card-error" : ""}`}
        role={isError ? "alert" : "status"}
        aria-live={isError ? "assertive" : "polite"}
        aria-atomic="true"
        style={{ "--save-toast-duration": `${duration}ms` } as CSSProperties}
      >
        <span className="save-toast-icon" aria-hidden="true">
          {isError ? <ShieldAlert size={19} strokeWidth={2.5} /> : <Check size={19} strokeWidth={3} />}
        </span>
        <div className="save-toast-copy">
          <strong className="save-toast-title">{toast.title}</strong>
          {toast.detail && <p className="save-toast-detail">{toast.detail}</p>}
        </div>
        <button type="button" className="save-toast-close" onClick={onClose} aria-label="Tutup notifikasi">
          <X size={13} />
        </button>
        <span className="save-toast-progress" aria-hidden="true"><span /></span>
      </div>
    </div>,
    document.body,
  );
}
