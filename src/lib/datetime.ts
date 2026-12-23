/**
 * Waktu di aplikasi ini ditampilkan dalam WIB (Asia/Jakarta), zona waktu yang
 * sama dengan Bandar Lampung. Jangan mengandalkan zona waktu perangkat/server.
 */
export const WIB_TIME_ZONE = "Asia/Jakarta";

function toDate(value: string | number | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatWibDateTime(value: string | number | Date, fallback = "—"): string {
  const date = toDate(value);
  if (!date) return fallback;
  const formatted = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: WIB_TIME_ZONE,
  }).format(date);
  return `${formatted} WIB`;
}

export function formatWibDate(value: string | number | Date, fallback = "—"): string {
  const date = toDate(value);
  if (!date) return fallback;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: WIB_TIME_ZONE,
  }).format(date);
}

export function formatWibShortDate(value: string | number | Date, fallback = "—"): string {
  const date = toDate(value);
  if (!date) return fallback;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
    timeZone: WIB_TIME_ZONE,
  }).format(date);
}

/** Tanggal hari ini (YYYY-MM-DD) menurut WIB, bukan UTC. */
export function todayInWib(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: WIB_TIME_ZONE,
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
