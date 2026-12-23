"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  BellOff,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Link2,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  getEpidemiology,
  isZoonosisAlert,
  type FieldValue,
  type Investigation,
} from "@/lib/investigations";
import { useHasHydrated, useInvestigationsStore } from "@/lib/use-investigations";

type NotificationTone = "danger" | "warning" | "info" | "success";
type NotificationKind = "zoonosis" | "draft" | "expiring" | "validated" | "r0";

type AppNotification = {
  id: string;
  kind: NotificationKind;
  tone: NotificationTone;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  priority: number;
};

const STORAGE_KEY = "bvet:notifications-read:v1";
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_STORED_IDS = 400;

const kindIcons = {
  zoonosis: ShieldAlert,
  draft: ClipboardList,
  expiring: Link2,
  validated: CheckCircle2,
  r0: TrendingUp,
} satisfies Record<NotificationKind, typeof Bell>;

function text(value: FieldValue | undefined): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
}

function buildNotifications(investigations: Investigation[]): AppNotification[] {
  const now = Date.now();
  const items: AppNotification[] = [];

  for (const investigation of investigations) {
    if (investigation.status === "archived") continue;

    const fields = investigation.fields;
    const diagnosis =
      text(fields.diagnosis_kerja) || text(fields.penyakit_dicurigai_awal) || "Diagnosis belum diisi";
    const location = [text(fields.desa), text(fields.kabupaten)].filter(Boolean).join(", ");
    const where = location ? ` di ${location}` : "";
    const caughtAt = investigation.updatedAt || investigation.createdAt;

    if (isZoonosisAlert(investigation)) {
      items.push({
        id: `zoonosis:${investigation.id}`,
        kind: "zoonosis",
        tone: "danger",
        title: "Peringatan zoonosis",
        body: `${diagnosis}${where} mencatat kontak manusia. Tindak lanjuti protokol kesehatan masyarakat.`,
        href: `/investigasi/${investigation.id}`,
        createdAt: caughtAt,
        priority: 0,
      });
    }

    if (investigation.status === "draft") {
      items.push({
        id: `draft:${investigation.id}:${investigation.updatedAt}`,
        kind: "draft",
        tone: "warning",
        title: "Draft menunggu validasi",
        body: `${investigation.nomorFormulir} · ${diagnosis}${where}. Lengkapi lalu sahkan laporannya.`,
        href: `/investigasi/baru?id=${investigation.id}`,
        createdAt: caughtAt,
        priority: 2,
      });
    }

    const r0 = getEpidemiology(investigation).r0;
    if (r0 !== null && r0 >= 2) {
      items.push({
        id: `r0:${investigation.id}:${investigation.updatedAt}`,
        kind: "r0",
        tone: "info",
        title: "Estimasi R₀ tinggi",
        body: `${investigation.nomorFormulir} · ${diagnosis} memiliki R₀ ${r0.toFixed(2)}. Tinjau pengendalian.`,
        href: `/investigasi/${investigation.id}`,
        createdAt: caughtAt,
        priority: 2,
      });
    }

    if (
      investigation.status === "validated" &&
      investigation.validatedAt &&
      now - new Date(investigation.validatedAt).getTime() < 7 * DAY_MS
    ) {
      items.push({
        id: `validated:${investigation.id}:${investigation.validatedAt}`,
        kind: "validated",
        tone: "success",
        title: "Laporan tervalidasi",
        body: `${investigation.nomorFormulir} · ${diagnosis} sudah disahkan dan siap dibagikan.`,
        href: `/investigasi/${investigation.id}`,
        createdAt: investigation.validatedAt,
        priority: 3,
      });
    }

    if (investigation.shareExpiresAt && !investigation.shareRevoked) {
      const expiresAt = new Date(investigation.shareExpiresAt).getTime();
      const remaining = expiresAt - now;
      if (remaining > 0 && remaining <= 7 * DAY_MS) {
        const days = Math.max(1, Math.ceil(remaining / DAY_MS));
        items.push({
          id: `expiring:${investigation.id}:${investigation.shareExpiresAt}`,
          kind: "expiring",
          tone: "warning",
          title: "Tautan laporan akan kedaluwarsa",
          body: `Tautan ${investigation.nomorFormulir} berlaku ${days} hari lagi. Perbarui bila masih diperlukan.`,
          href: `/investigasi/${investigation.id}`,
          createdAt: caughtAt,
          priority: 1,
        });
      }
    }
  }

  return items.sort((a, b) => a.priority - b.priority || b.createdAt.localeCompare(a.createdAt));
}

function relativeTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return "";
  const diff = Math.max(0, Date.now() - time);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(time);
}

function readStoredIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((id): id is string => typeof id === "string")) : new Set();
  } catch {
    return new Set();
  }
}

export function NotificationBell() {
  const { investigations } = useInvestigationsStore();
  const hydrated = useHasHydrated();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [readIds, setReadIds] = useState<Set<string>>(readStoredIds);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const notifications = useMemo(() => buildNotifications(investigations), [investigations]);
  const unread = useMemo(() => notifications.filter((item) => !readIds.has(item.id)), [notifications, readIds]);
  const visible = tab === "unread" ? unread : notifications;

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function persist(next: Set<string>) {
    setReadIds(next);
    try {
      const latest = notifications.map((item) => item.id);
      const kept = [...next].filter((id) => latest.includes(id)).slice(-MAX_STORED_IDS);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
    } catch {
      // Penyimpanan lokal bisa diblokir; notifikasi tetap berfungsi untuk sesi ini.
    }
  }

  function markRead(id: string) {
    if (readIds.has(id)) return;
    persist(new Set(readIds).add(id));
  }

  function markAllRead() {
    persist(new Set([...readIds, ...notifications.map((item) => item.id)]));
  }

  return (
    <div className="notification-wrap" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`icon-button notification-button${open ? " is-open" : ""}`}
        aria-label={open ? "Tutup notifikasi" : "Buka notifikasi"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="notification-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={18} />
        {hydrated && unread.length > 0 && (
          <span className="notification-count" aria-hidden="true">
            {unread.length > 9 ? "9+" : unread.length}
          </span>
        )}
        {hydrated && unread.length > 0 && (
          <span className="visually-hidden">{unread.length} notifikasi belum dibaca</span>
        )}
      </button>

      {open && (
        <div className="notif-panel" id="notification-panel" role="dialog" aria-label="Notifikasi">
          <div className="notif-head">
            <div className="notif-head-title">
              <h3>Notifikasi</h3>
              <span className="notif-head-sub">{hydrated ? `${unread.length} belum dibaca` : "Memuat..."}</span>
            </div>
            <button
              type="button"
              className="notif-mark"
              onClick={markAllRead}
              disabled={!hydrated || unread.length === 0}
            >
              <CheckCheck size={13} /> Tandai semua
            </button>
          </div>

          <div className="notif-tabs" role="tablist" aria-label="Filter notifikasi">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "all"}
              className={`notif-tab${tab === "all" ? " is-active" : ""}`}
              onClick={() => setTab("all")}
            >
              Semua
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "unread"}
              className={`notif-tab${tab === "unread" ? " is-active" : ""}`}
              onClick={() => setTab("unread")}
            >
              Belum dibaca
            </button>
          </div>

          <div className="notif-list" role="tabpanel">
            {!hydrated ? (
              <div className="notif-empty">
                <span className="notif-spinner" aria-hidden="true" />
                <p>Memuat notifikasi...</p>
              </div>
            ) : visible.length === 0 ? (
              <div className="notif-empty">
                <span className="notif-empty-icon"><BellOff size={18} /></span>
                <strong>{tab === "unread" ? "Semua sudah dibaca" : "Belum ada notifikasi"}</strong>
                <p>Peringatan zoonosis, draft, dan tautan laporan akan muncul di sini.</p>
              </div>
            ) : (
              visible.map((item) => {
                const Icon = kindIcons[item.kind];
                const isUnread = !readIds.has(item.id);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className={`notif-item tone-${item.tone}${isUnread ? " is-unread" : ""}`}
                    onClick={() => {
                      markRead(item.id);
                      setOpen(false);
                    }}
                  >
                    <span className={`notif-icon tone-${item.tone}`}>
                      <Icon size={15} />
                    </span>
                    <span className="notif-main">
                      <span className="notif-title">
                        {item.title}
                        {isUnread && <i className="notif-dot" aria-label="Belum dibaca" />}
                      </span>
                      <span className="notif-body">{item.body}</span>
                      <span className="notif-time"><Clock3 size={10} /> {relativeTime(item.createdAt)}</span>
                    </span>
                    <ArrowUpRight className="notif-arrow" size={14} />
                  </Link>
                );
              })
            )}
          </div>

          <div className="notif-foot">
            <Link href="/investigasi" onClick={() => setOpen(false)}>
              Lihat semua investigasi
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
