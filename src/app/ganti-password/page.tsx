"use client";

import { signOut } from "next-auth/react";
import { useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { clearInvestigationSessionDrafts } from "@/lib/session-drafts";

export default function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmation) {
      setError("Konfirmasi kata sandi baru tidak sama.");
      return;
    }
    if (newPassword.length < 12) {
      setError("Gunakan kata sandi baru minimal 12 karakter.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error
          : "Kata sandi tidak dapat diperbarui.";
        setError(message);
        return;
      }
      try {
        clearInvestigationSessionDrafts();
      } catch (cleanupError) {
        setError(cleanupError instanceof Error
          ? `Kata sandi berhasil diperbarui, tetapi draft otomatis belum dapat dihapus: ${cleanupError.message}`
          : "Kata sandi berhasil diperbarui, tetapi draft otomatis belum dapat dihapus.");
        return;
      }
      await signOut({ redirectTo: "/login" });
    } catch {
      setError("Kata sandi tidak dapat diperbarui. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark"><KeyRound size={20} /></div>
          <div><strong>Perbarui kata sandi</strong><span>Langkah keamanan akun</span></div>
        </div>
        <div className="notice warning auth-notice"><ShieldCheck size={15} /><div>Kata sandi awal harus diganti sebelum menggunakan sistem. Buat kata sandi unik minimal 12 karakter.</div></div>
        <form className="auth-form" onSubmit={submit}>
          <label className="auth-label" htmlFor="current-password">Kata sandi saat ini</label>
          <div className="auth-input-wrap"><KeyRound size={16} /><input id="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></div>
          <label className="auth-label" htmlFor="new-password">Kata sandi baru</label>
          <div className="auth-input-wrap"><KeyRound size={16} /><input id="new-password" type="password" autoComplete="new-password" minLength={12} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></div>
          <label className="auth-label" htmlFor="confirm-password">Ulangi kata sandi baru</label>
          <div className="auth-input-wrap"><KeyRound size={16} /><input id="confirm-password" type="password" autoComplete="new-password" minLength={12} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></div>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="button button-primary auth-submit" type="submit" disabled={submitting}>{submitting ? "Memperbarui..." : "Simpan kata sandi baru"}</button>
        </form>
      </section>
    </main>
  );
}
