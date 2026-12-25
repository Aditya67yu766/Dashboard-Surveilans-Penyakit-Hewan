"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  ChartSpline,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Mail,
  MailPlus,
  Menu,
  Moon,
  Plus,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { NotificationBell } from "@/components/notification-bell";
import { clearInvestigationSessionDrafts } from "@/lib/session-drafts";

const navigation = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/investigasi", label: "Investigasi", icon: ClipboardList },
  { href: "/kirim-laporan", label: "Kirim laporan", icon: Mail },
  { href: "/email-penerima", label: "Email penerima", icon: MailPlus },
  { href: "/analitik", label: "Analitik", icon: ChartSpline },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const { data: session } = useSession();
  const onPublicReport = pathname.startsWith("/laporan/");

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
      document.body.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
      document.body.classList.remove("dark");
    }
  }, [darkMode]);

  if (onPublicReport || pathname === "/login" || pathname === "/ganti-password") return <>{children}</>;

  const initials = (session?.user.name ?? "BV").slice(0, 2).toUpperCase();

  async function logout() {
    try {
      clearInvestigationSessionDrafts();
    } catch (error) {
      window.alert(error instanceof Error
        ? `Draft otomatis tidak dapat dihapus. Logout dibatalkan: ${error.message}`
        : "Draft otomatis tidak dapat dihapus. Logout dibatalkan.");
      return;
    }
    await signOut({ redirectTo: "/login" });
  }

  return (
    <div className="app-frame">
      {mobileOpen && <button className="mobile-backdrop" aria-label="Tutup menu" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-tile">
            <Image className="brand-logo" src="/logo-bv-lampung.png" alt="Logo Balai Veteriner Lampung" width={38} height={38} />
          </div>
          <div>
            <div className="brand-title">BVET Lampung</div>
            <div className="brand-subtitle">Surveilans penyakit hewan</div>
          </div>
          <button className="icon-button mobile-close" aria-label="Tutup navigasi" onClick={() => setMobileOpen(false)}><X size={18} /></button>
        </div>

        <Link href="/investigasi/baru" onClick={() => setMobileOpen(false)} className="nav-cta">
          <Plus size={16} /> Investigasi baru
        </Link>

        <div className="workspace-label">MENU</div>
        <nav className="side-nav" aria-label="Navigasi utama">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = href === "/dashboard" ? pathname === "/dashboard" : pathname === href || (href === "/investigasi" && pathname.startsWith("/investigasi/"));
            return (
              <Link key={href} href={href} onClick={() => setMobileOpen(false)} className={`nav-link ${active ? "nav-link-active" : ""}`}>
                <Icon size={17} strokeWidth={active ? 2.2 : 1.9} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <button
            type="button"
            className="sidebar-logout"
            onClick={() => void logout()}
          >
            <LogOut size={14} />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" aria-label="Buka navigasi" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
            <div className="topbar-heading">
              <strong>{pageLabel(pathname)}</strong>
              <span>Balai Veteriner Lampung</span>
            </div>
          </div>
          <div className="topbar-actions">
            <NotificationBell />
            <button
              type="button"
              className="icon-button theme-toggle"
              aria-label={darkMode ? "Aktifkan tema terang" : "Aktifkan tema gelap"}
              title={darkMode ? "Tema terang" : "Tema gelap"}
              onClick={() => setDarkMode((prev) => !prev)}
            >
              {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Link href="/profil" className="topbar-user" aria-label="Buka profil administrator" title="Profil administrator">
              <div className="topbar-avatar">{initials}</div>
              <span className="topbar-name">{session?.user.name ?? "Pengguna BVET"}</span>
            </Link>
          </div>
        </header>
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}

function pageLabel(pathname: string) {
  if (pathname === "/dashboard") return "Dashboard";
  if (pathname === "/analitik") return "Analitik investigasi";
  if (pathname === "/investigasi/baru") return "Formulir investigasi";
  if (pathname === "/profil") return "Profil administrator";
  if (pathname.startsWith("/investigasi/")) return "Detail investigasi";
  if (pathname === "/investigasi") return "Investigasi";
  if (pathname === "/kirim-laporan") return "Kirim laporan ke email";
  if (pathname === "/email-penerima") return "Email penerima";
  return "Dashboard";
}
