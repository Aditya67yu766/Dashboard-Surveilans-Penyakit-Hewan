"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChartSpline,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Plus,
  X,
} from "lucide-react";
import { useState } from "react";
import { signOut, useSession } from "next-auth/react";

const navigation = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/investigasi", label: "Investigasi", icon: ClipboardList },
  { href: "/kirim-laporan", label: "Kirim laporan", icon: Mail },
  { href: "/analitik", label: "Analitik", icon: ChartSpline },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data: session } = useSession();
  const onPublicReport = pathname.startsWith("/laporan/");

  if (onPublicReport || pathname === "/login" || pathname === "/ganti-password") return <>{children}</>;

  const initials = (session?.user.name ?? "BV").slice(0, 2).toUpperCase();

  return (
    <div className="app-frame">
      {mobileOpen && <button className="mobile-backdrop" aria-label="Tutup menu" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-tile">
            <img className="brand-logo" src="/logo-bv-lampung.png" alt="Logo Balai Veteriner Lampung" />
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
            const active = href === "/" ? pathname === "/" : pathname === href || (href === "/investigasi" && pathname.startsWith("/investigasi/"));
            return (
              <Link key={href} href={href} onClick={() => setMobileOpen(false)} className={`nav-link ${active ? "nav-link-active" : ""}`}>
                <Icon size={17} strokeWidth={active ? 2.2 : 1.9} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="profile">
            <div className="avatar">{initials}</div>
            <div className="profile-copy"><strong>{session?.user.name ?? "Pengguna BVET"}</strong><span>{session?.user.role ?? "Sesi aktif"}</span></div>
            <button className="icon-button profile-logout" aria-label="Keluar" title="Keluar" onClick={() => signOut({ redirectTo: "/login" })}><LogOut size={15} /></button>
          </div>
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
            <Link
              href="/kirim-laporan"
              className={`topbar-send${pathname === "/kirim-laporan" ? " active" : ""}`}
              aria-label="Kirim laporan ke email"
              title="Kirim laporan ke email"
            >
              <Mail size={15} />
              <span>Kirim laporan</span>
            </Link>
            <button className="icon-button notification-button" aria-label="Notifikasi"><Bell size={18} /><i /></button>
            <div className="topbar-user">
              <div className="topbar-avatar">{initials}</div>
              <span className="topbar-name">{session?.user.name ?? "Pengguna BVET"}</span>
            </div>
          </div>
        </header>
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}

function pageLabel(pathname: string) {
  if (pathname === "/") return "Dashboard";
  if (pathname === "/analitik") return "Analitik investigasi";
  if (pathname === "/investigasi/baru") return "Formulir investigasi";
  if (pathname.startsWith("/investigasi/")) return "Detail investigasi";
  if (pathname === "/investigasi") return "Investigasi";
  if (pathname === "/kirim-laporan") return "Kirim laporan ke email";
  return "Dashboard";
}
