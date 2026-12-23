"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "next-auth/react";
import { ArrowLeft, KeyRound, Mail, Save, UserRound } from "lucide-react";

export default function ProfilePage() {
  const { data: session, update } = useSession();
  const [editedName, setEditedName] = useState<string | null>(null);
  const [editedEmail, setEditedEmail] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const name = editedName ?? session?.user.name ?? "";
  const email = editedEmail ?? session?.user.email ?? "";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (newPassword !== confirmation) {
      setError("Konfirmasi kata sandi baru tidak sama.");
      return;
    }

    setSubmitting(true);
    let profileSaved = false;
    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, currentPassword, newPassword }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error
          : "Profil tidak dapat diperbarui.";
        setError(message);
        return;
      }

      profileSaved = true;
      await update();
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      setSuccess("Profil administrator berhasil diperbarui.");
    } catch {
      setError(profileSaved
        ? "Profil tersimpan, tetapi sesi belum diperbarui. Muat ulang halaman untuk melihat perubahan."
        : "Profil tidak dapat diperbarui. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="profile-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">AKUN ADMINISTRATOR</div>
          <h1>Profil administrator</h1>
          <p>Kelola nama, email, dan kata sandi akun BVET.</p>
        </div>
        <Link href="/dashboard" className="button button-secondary"><ArrowLeft size={14} /> Kembali ke beranda</Link>
      </div>

      <section className="profile-card">
        <div className="profile-card-heading">
          <span className="profile-icon"><UserRound size={18} /></span>
          <div>
            <h2>Informasi akun</h2>
            <p>Masukkan kata sandi saat ini untuk menyimpan perubahan.</p>
          </div>
        </div>

        <form className="profile-form" onSubmit={submit}>
          <div className="profile-grid">
            <label className="profile-field" htmlFor="profile-name">
              <span className="field-label">Nama administrator</span>
              <span className="profile-input-wrap"><UserRound size={15} /><input id="profile-name" className="form-input" autoComplete="name" required maxLength={160} value={name} onChange={(event) => setEditedName(event.target.value)} /></span>
            </label>
            <label className="profile-field" htmlFor="profile-email">
              <span className="field-label">Email</span>
              <span className="profile-input-wrap"><Mail size={15} /><input id="profile-email" className="form-input" type="email" autoComplete="email" required maxLength={255} value={email} onChange={(event) => setEditedEmail(event.target.value)} /></span>
            </label>
          </div>

          <div className="profile-divider" />
          <div>
            <h3 className="profile-password-title">Ubah kata sandi <span>(opsional)</span></h3>
            <p className="field-hint">Kosongkan kedua kolom kata sandi baru jika tidak ingin mengubahnya.</p>
          </div>
          <div className="profile-grid">
            <label className="profile-field" htmlFor="profile-new-password">
              <span className="field-label">Kata sandi baru</span>
              <span className="profile-input-wrap"><KeyRound size={15} /><input id="profile-new-password" className="form-input" type="password" autoComplete="new-password" minLength={12} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></span>
            </label>
            <label className="profile-field" htmlFor="profile-confirm-password">
              <span className="field-label">Ulangi kata sandi baru</span>
              <span className="profile-input-wrap"><KeyRound size={15} /><input id="profile-confirm-password" className="form-input" type="password" autoComplete="new-password" minLength={12} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></span>
            </label>
          </div>

          <div className="profile-divider" />
          <label className="profile-field profile-current-password" htmlFor="profile-current-password">
            <span className="field-label">Kata sandi saat ini <span className="required-mark">*</span></span>
            <span className="profile-input-wrap"><KeyRound size={15} /><input id="profile-current-password" className="form-input" type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></span>
          </label>

          {error && <div className="auth-error" role="alert">{error}</div>}
          {success && <div className="profile-success" role="status">{success}</div>}
          <div className="profile-actions">
            <button type="submit" className="button button-primary" disabled={submitting}>
              <Save size={14} /> {submitting ? "Menyimpan..." : "Simpan profil"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
