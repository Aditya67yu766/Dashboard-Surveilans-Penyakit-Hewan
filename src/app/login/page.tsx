"use client";

import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useState } from "react";
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("bvetlampung@gmail.com");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const result = await signIn("credentials", { email, password, redirect: false });
      if (!result || result.error) {
        setError("Email atau kata sandi tidak sesuai, atau akun sedang dikunci sementara.");
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Login belum dapat diproses. Periksa koneksi database dan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <span className="auth-orb auth-orb-1" aria-hidden="true" />
      <span className="auth-orb auth-orb-2" aria-hidden="true" />
      <span className="auth-orb auth-orb-3" aria-hidden="true" />
      <span className="auth-sheen" aria-hidden="true" />

      <section className="auth-card">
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
      <p className="auth-footer">Balai Veteriner Lampung · Monitoring Penyakit Hewan</p>
    </main>
  );
}
