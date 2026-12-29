"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const [email, setEmail] = useState("bvetlampung@gmail.com");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const pageRef = useRef<HTMLElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const page = pageRef.current;
    const tilt = tiltRef.current;
    const card = cardRef.current;
    if (!page || !tilt || !card) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(hover: none)").matches) return;

    let frame = 0;
    const resetTilt = () => {
      tilt.style.setProperty("--tilt-x", "0deg");
      tilt.style.setProperty("--tilt-y", "0deg");
      card.style.setProperty("--shine-x", "50%");
      card.style.setProperty("--shine-y", "26%");
    };

    const onMove = (event: MouseEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        page.style.setProperty("--cursor-x", `${event.clientX}px`);
        page.style.setProperty("--cursor-y", `${event.clientY}px`);

        const rect = card.getBoundingClientRect();
        const overCard =
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom;
        if (!overCard) {
          resetTilt();
          return;
        }
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;
        tilt.style.setProperty("--tilt-x", `${((0.5 - py) * 2).toFixed(2)}deg`);
        tilt.style.setProperty("--tilt-y", `${((px - 0.5) * 2).toFixed(2)}deg`);
        card.style.setProperty("--shine-x", `${(px * 100).toFixed(1)}%`);
        card.style.setProperty("--shine-y", `${(py * 100).toFixed(1)}%`);
      });
    };

    const onLeave = () => {
      cancelAnimationFrame(frame);
      resetTilt();
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeave);
    return () => {
      window.removeEventListener("mousemove", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
      cancelAnimationFrame(frame);
    };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store", credentials: "same-origin" });
      if (!csrfResponse.ok) throw new Error("csrf");
      const csrfData: unknown = await csrfResponse.json();
      const csrfToken = csrfData && typeof csrfData === "object" && "csrfToken" in csrfData && typeof csrfData.csrfToken === "string"
        ? csrfData.csrfToken
        : "";
      if (!csrfToken) throw new Error("csrf");

      const response = await fetch("/api/auth/callback/credentials", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Auth-Return-Redirect": "1",
        },
        body: new URLSearchParams({
          email: email.trim(),
          password,
          csrfToken,
          callbackUrl: "/dashboard",
        }),
      });
      if (response.status >= 500) {
        setError("Server login sedang bermasalah. Coba beberapa saat lagi.");
        return;
      }
      const data: unknown = await response.json().catch(() => null);
      const rawUrl = data && typeof data === "object" && "url" in data && typeof data.url === "string" ? data.url : "";
      const redirectUrl = rawUrl ? new URL(rawUrl, window.location.origin) : null;
      const authError = redirectUrl?.searchParams.get("error") ?? null;
      if (!response.ok || !redirectUrl || authError) {
        setError(authError && authError !== "CredentialsSignin"
          ? "Login gagal karena kendala server. Coba beberapa saat lagi."
          : "Email atau kata sandi tidak sesuai, atau akun sedang dikunci sementara.");
        return;
      }
      // Navigasi penuh agar middleware dan server component membaca cookie sesi terbaru,
      // sekaligus menghindari cache router klien yang bisa memantulkan kembali ke /login.
      window.location.replace(redirectUrl.toString());
    } catch {
      setError("Login belum dapat diproses. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page" ref={pageRef}>
      <span className="auth-orb auth-orb-1" aria-hidden="true" />
      <span className="auth-orb auth-orb-2" aria-hidden="true" />
      <span className="auth-orb auth-orb-3" aria-hidden="true" />
      <span className="auth-sheen" aria-hidden="true" />
      <span className="auth-cursor-glow" aria-hidden="true" />
      <span className="auth-cursor-glow-drop" aria-hidden="true" />
      <svg className="auth-water-defs" aria-hidden="true" focusable="false">
        <defs>
          <filter id="auth-water" x="-60%" y="-60%" width="220%" height="220%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.013 0.021" numOctaves="2" seed="7" result="noise">
              <animate attributeName="baseFrequency" dur="10s" values="0.011 0.022;0.021 0.012;0.011 0.022" repeatCount="indefinite" />
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="13" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      <div className="auth-card-tilt" ref={tiltRef}>
        <section className="auth-card" ref={cardRef}>
          <div className="auth-brand">
            <Image className="brand-logo" src="/logo-bv-lampung.png" alt="Logo Balai Veteriner Lampung" width={38} height={38} />
            <div><strong>BVET LAMPUNG</strong><span>Sistem surveilans penyakit hewan</span></div>
          </div>
          <div className="auth-heading">
            <span className="auth-badge"><span className="auth-badge-dot" aria-hidden="true" />Portal internal</span>
            <h1>Masuk ke akun</h1>
            <p>Gunakan akun internal Balai Veteriner Lampung untuk melanjutkan.</p>
          </div>
          <form className="auth-form" onSubmit={submit}>
            <label className="auth-label" htmlFor="login-email">Email</label>
            <div className="auth-input-wrap"><Mail size={16} /><input id="login-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
            <label className="auth-label" htmlFor="login-password">Kata sandi</label>
            <div className="auth-input-wrap">
              <LockKeyhole size={16} />
              <input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
              <button
                type="button"
                className="auth-toggle icon-eye"
                aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <Eye size={16} /> : <EyeOff size={16} />}
              </button>
            </div>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button className="button button-primary auth-submit" type="submit" disabled={submitting}>{submitting ? "Memeriksa..." : "Masuk"}</button>
          </form>
          <div className="auth-security"><ShieldCheck size={14} /><span>Sesi login dilindungi dan hanya tersedia untuk pengguna terdaftar.</span></div>
        </section>
      </div>
      <p className="auth-footer">Balai Veteriner Lampung · Monitoring Penyakit Hewan</p>
    </main>
  );
}
