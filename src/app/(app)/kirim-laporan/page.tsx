"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Copy,
  FileText,
  History,
  Inbox,
  Link2,
  Loader2,
  LockKeyhole,
  Mail,

  Paperclip,
  Plus,
  RotateCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  apiDeleteReportSend,
  apiGetEmailDeliveryStatus,
  apiGetReportSendHistory,
  apiListEmailRecipients,
  apiSendReport,
  type EmailDeliveryStatus,
  type EmailRecipient,
  type ReportSendHistoryItem,
  type ReportSendResult,
} from "@/lib/api";
import {
  formatPercent,
  getEpidemiology,
  type FieldValue,
  type Investigation,
} from "@/lib/investigations";
import { useInvestigationsStore } from "@/lib/use-investigations";
import { formatWibDate, formatWibDateTime } from "@/lib/datetime";
import { ReportPicker } from "@/components/report-picker";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_RECIPIENTS = 10;

export default function SendReportPage() {
  const { investigations, loading } = useInvestigationsStore();
  const { data: session } = useSession();
  const [reportId, setReportId] = useState("");
  const [recipients, setRecipients] = useState<string[]>([]);
  const [draftEmail, setDraftEmail] = useState("");
  const [savedRecipients, setSavedRecipients] = useState<EmailRecipient[]>([]);
  const [recipientMenuOpen, setRecipientMenuOpen] = useState(false);
  const [recipientHighlight, setRecipientHighlight] = useState(0);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includePdf, setIncludePdf] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ReportSendResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [emailStatus, setEmailStatus] = useState<EmailDeliveryStatus | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<ReportSendHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");

  useEffect(() => {
    let active = true;
    apiGetEmailDeliveryStatus()
      .then((status) => {
        if (active) setEmailStatus(status);
      })
      .catch(() => undefined);
    apiListEmailRecipients()
      .then((items) => {
        if (active) setSavedRecipients(items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const items = await apiGetReportSendHistory(30);
      setHistoryItems(items);
    } catch {
      // Riwayat bersifat pelengkap; jangan ganggu alur kirim.
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!historyOpen) return;
    const timer = setTimeout(() => {
      void loadHistory();
    }, 0);
    return () => clearTimeout(timer);
  }, [historyOpen, loadHistory]);

  useEffect(() => {
    if (!historyOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHistoryOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [historyOpen]);

  async function handleDeleteHistory(id: string) {
    const deleted = await apiDeleteReportSend(id);
    if (!deleted) return;
    setHistoryItems((items) => items.filter((item) => item.id !== id));
  }

  const filteredHistory = useMemo(() => {
    const query = historyQuery.trim().toLowerCase();
    if (!query) return historyItems;
    const haystack = (item: ReportSendHistoryItem) =>
      [item.nomorFormulir, item.diagnosis, item.subject, item.recipients.join(" "), item.attachmentName ?? ""]
        .join(" ")
        .toLowerCase();
    return historyItems.filter((item) => haystack(item).includes(query));
  }, [historyItems, historyQuery]);

  const validated = useMemo(
    () =>
      investigations
        .filter((item) => item.status === "validated")
        .sort((a, b) => (b.validatedAt ?? b.createdAt).localeCompare(a.validatedAt ?? a.createdAt)),
    [investigations],
  );

  const selected = validated.find((item) => item.id === reportId) ?? validated[0] ?? null;

  const summary = useMemo(() => (selected ? getEpidemiology(selected) : null), [selected]);
  const diagnosis = selected ? diagnosisOf(selected) : "Investigasi penyakit hewan";
  const location = selected ? locationOf(selected) : "Lokasi belum diisi";
  const autoSubject = selected
    ? `Laporan investigasi ${selected.nomorFormulir} — ${diagnosis}`
    : "Laporan investigasi penyakit hewan";
  const displaySubject = subject.trim() || autoSubject;
  const recipientLabel = recipients.length ? recipients.join(", ") : "Belum ada penerima";
  const myEmail = session?.user.email?.toLowerCase() ?? "";
  const normalizedDraft = draftEmail.trim().toLowerCase();
  const recipientSuggestions = useMemo(() => {
    const selectedSet = new Set(recipients);
    const keyword = draftEmail.trim().toLowerCase();
    return savedRecipients
      .filter((item) => !selectedSet.has(item.email))
      .filter((item) => !keyword || item.email.includes(keyword))
      .slice(0, 8);
  }, [savedRecipients, recipients, draftEmail]);
  const activeSuggestionIndex = recipientSuggestions.length
    ? Math.min(recipientHighlight, recipientSuggestions.length - 1)
    : -1;
  const showRecipientMenu = recipientMenuOpen && (recipientSuggestions.length > 0 || normalizedDraft.length > 0);
  const canAddTypedEmail =
    Boolean(normalizedDraft) &&
    EMAIL_RE.test(normalizedDraft) &&
    !recipients.includes(normalizedDraft) &&
    !savedRecipients.some((item) => item.email === normalizedDraft);

  function addRecipients(raw: string) {
    const candidates = raw
      .split(/[,;\s]+/)
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    if (candidates.length === 0) return;

    const invalid = candidates.filter((email) => !EMAIL_RE.test(email));
    const known = new Set(recipients);
    const fresh = candidates.filter((email) => EMAIL_RE.test(email) && !known.has(email));
    const merged = [...recipients, ...fresh];

    if (merged.length > MAX_RECIPIENTS) {
      setError(`Maksimal ${MAX_RECIPIENTS} penerima dalam satu pengiriman.`);
      setRecipients(merged.slice(0, MAX_RECIPIENTS));
    } else {
      setRecipients(merged);
      setError(invalid.length ? `Alamat email tidak valid: ${invalid.join(", ")}.` : "");
    }
    setDraftEmail("");
  }

  function removeRecipient(email: string) {
    setRecipients((current) => current.filter((item) => item !== email));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) {
      setError("Pilih laporan tervalidasi terlebih dahulu.");
      return;
    }

    const pending = draftEmail
      .split(/[,;\s]+/)
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    const invalid = pending.filter((email) => !EMAIL_RE.test(email));
    if (invalid.length > 0) {
      setError(`Alamat email tidak valid: ${invalid.join(", ")}.`);
      return;
    }
    const effective = [...new Set([...recipients, ...pending])].slice(0, MAX_RECIPIENTS);
    if (effective.length === 0) {
      setError("Tambahkan minimal satu alamat email penerima.");
      return;
    }
    if (effective.length !== recipients.length) {
      setRecipients(effective);
      setDraftEmail("");
    }

    setSending(true);
    setError("");
    setResult(null);
    try {
      const response = await apiSendReport({
        investigationId: selected.id,
        recipients: effective,
        subject: displaySubject,
        message,
        includeSummary,
        includePdf,
      });
      setResult(response);
      void loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim laporan. Coba lagi.");
    } finally {
      setSending(false);
    }
  }

  async function copyReportLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(`Salin tautan secara manual: ${link}`);
    }
  }

  return (
    <>
      <div className="page-heading anim-rise" style={{ "--d": "0ms" } as React.CSSProperties}>
        <div>
          <div className="eyebrow"><span className="live-dot" aria-hidden="true" />Distribusi · Email</div>
          <h1>Kirim laporan ke email</h1>
          <p>Pilih laporan tervalidasi, tentukan penerima, lalu kirim tautan laporan read-only dalam satu langkah.</p>
        </div>
        <Link className="button button-secondary" href="/investigasi">
          <ClipboardList size={14} /> Daftar investigasi
        </Link>
      </div>

      <div className="send-layout">
        <section className="panel send-card anim-rise" style={{ "--d": "80ms" } as React.CSSProperties}>
          <div className="send-hero">
            <span className="send-hero-icon"><Mail size={19} /></span>
            <div className="send-hero-copy">
              <strong>Distribusi laporan yang aman</strong>
              <span>Hanya laporan tervalidasi · tautan read-only 30 hari</span>
            </div>
            <div className="send-hero-actions">
              <button
                type="button"
                className="send-history-btn"
                onClick={() => setHistoryOpen(true)}
                aria-label="Buka riwayat pengiriman"
              >
                <History size={14} />
                <span>Riwayat</span>
                {historyItems.length > 0 && <i className="send-history-count">{historyItems.length}</i>}
              </button>
              <span className="send-hero-badge"><ShieldCheck size={12} /> Terlindungi</span>
            </div>
          </div>

          {emailStatus && (
            <div className={`send-status${emailStatus.configured && !emailStatus.testMode ? " is-ready" : ""}`} role="status">
              {emailStatus.configured ? <CheckCircle2 size={13} /> : <ShieldAlert size={13} />}
              <span>
                {!emailStatus.configured
                  ? "Email otomatis belum aktif. Setelah tautan dibuat, Anda dapat mengirim lewat aplikasi email atau menyalin tautannya."
                  : emailStatus.testMode
                    ? "Mode uji Resend aktif — pengiriman hanya berhasil ke email pemilik akun Resend sampai domain pengirim diverifikasi."
                    : emailStatus.provider === "smtp"
                      ? "Email otomatis aktif via SMTP — laporan dikirim langsung dari server."
                      : "Email otomatis aktif — laporan dikirim langsung dari server."}
              </span>
            </div>
          )}

          {loading ? (
            <div className="send-empty"><Loader2 size={20} className="send-spin" /><p>Memuat laporan tervalidasi…</p></div>
          ) : !selected ? (
            <div className="send-empty">
              <span className="send-empty-icon"><FileText size={19} /></span>
              <h3>Belum ada laporan tervalidasi</h3>
              <p>Validasi laporan investigasi terlebih dahulu agar dapat dikirim ke email.</p>
              <Link className="button button-primary button-small" href="/investigasi">Buka investigasi</Link>
            </div>
          ) : (
            <form className="send-form" onSubmit={handleSubmit}>
              <div className="send-step">
                <span className="send-step-index">1</span>
                <div className="send-step-body">
                  <div className="send-step-title">
                    <h3>Pilih laporan</h3>
                    <span>{validated.length} laporan tervalidasi</span>
                  </div>
                  <ReportPicker
                    reports={validated}
                    value={selected.id}
                    onChange={(id) => {
                      setReportId(id);
                      setResult(null);
                    }}
                  />
                </div>
              </div>

              <div className="send-step">
                <span className="send-step-index">2</span>
                <div className="send-step-body">
                  <div className="send-step-title">
                    <h3>Penerima</h3>
                    <span>{recipients.length}/{MAX_RECIPIENTS} email</span>
                  </div>
                  <div
                    className="send-recipient-box"
                    onBlur={(event) => {
                      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                      setRecipientMenuOpen(false);
                      if (draftEmail.trim()) addRecipients(draftEmail);
                    }}
                  >
                    {recipients.map((email) => (
                      <span className="send-recipient" key={email}>
                        {email}
                        <button type="button" aria-label={`Hapus ${email}`} onClick={() => removeRecipient(email)}><X size={10} /></button>
                      </span>
                    ))}
                    <input
                      className="send-recipient-input"
                      type="email"
                      inputMode="email"
                      autoComplete="off"
                      role="combobox"
                      aria-label="Alamat email penerima"
                      aria-autocomplete="list"
                      aria-expanded={showRecipientMenu}
                      aria-controls="recipient-email-suggestions"
                      value={draftEmail}
                      placeholder={recipients.length ? "Cari atau tambah email lain…" : "Cari email tersimpan atau ketik email baru…"}
                      onFocus={() => setRecipientMenuOpen(true)}
                      onChange={(event) => {
                        setDraftEmail(event.target.value);
                        setRecipientHighlight(0);
                        setRecipientMenuOpen(true);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "ArrowDown") {
                          event.preventDefault();
                          setRecipientMenuOpen(true);
                          if (recipientSuggestions.length > 0) {
                            setRecipientHighlight((current) => {
                              const base = Math.min(current, recipientSuggestions.length - 1);
                              return (base + 1) % recipientSuggestions.length;
                            });
                          }
                          return;
                        }
                        if (event.key === "ArrowUp") {
                          event.preventDefault();
                          setRecipientMenuOpen(true);
                          if (recipientSuggestions.length > 0) {
                            setRecipientHighlight((current) => {
                              const base = Math.min(current, recipientSuggestions.length - 1);
                              return (base - 1 + recipientSuggestions.length) % recipientSuggestions.length;
                            });
                          }
                          return;
                        }
                        if (event.key === "Escape") {
                          setRecipientMenuOpen(false);
                          return;
                        }
                        if (event.key === "Enter" || event.key === "," || event.key === ";") {
                          event.preventDefault();
                          if (
                            event.key === "Enter" &&
                            normalizedDraft &&
                            !EMAIL_RE.test(normalizedDraft) &&
                            showRecipientMenu &&
                            activeSuggestionIndex >= 0
                          ) {
                            addRecipients(recipientSuggestions[activeSuggestionIndex].email);
                          } else {
                            addRecipients(draftEmail);
                          }
                          setRecipientHighlight(0);
                          setRecipientMenuOpen(true);
                        }
                        if (event.key === "Backspace" && !draftEmail && recipients.length > 0) {
                          removeRecipient(recipients[recipients.length - 1]);
                        }
                      }}
                      onPaste={(event) => {
                        const pasted = event.clipboardData.getData("text");
                        if (/[,;\s]/.test(pasted)) {
                          event.preventDefault();
                          addRecipients(pasted);
                        }
                      }}
                    />
                    {showRecipientMenu && (
                      <div className="send-recipient-menu" id="recipient-email-suggestions" role="listbox">
                        {recipientSuggestions.length > 0 && (
                          <>
                            <div className="send-recipient-menu-label">Daftar tersimpan</div>
                            <div className="send-recipient-menu-list">
                              {recipientSuggestions.map((item, index) => (
                                <button
                                  type="button"
                                  key={item.id}
                                  role="option"
                                  aria-selected={index === activeSuggestionIndex}
                                  className={`send-recipient-option ${index === activeSuggestionIndex ? "is-active" : ""}`}
                                  onMouseEnter={() => setRecipientHighlight(index)}
                                  onMouseDown={(event) => event.preventDefault()}
                                  onClick={() => {
                                    addRecipients(item.email);
                                    setRecipientHighlight(0);
                                  }}
                                >
                                  <span className="send-recipient-option-icon"><Users size={12} /></span>
                                  <div className="send-recipient-option-text">
                                    <span className="send-recipient-option-email">{item.email}</span>
                                    {(item.namaPenerima || item.instansi) && (
                                      <span className="send-recipient-option-meta">
                                        {[item.namaPenerima, item.instansi].filter(Boolean).join(" · ")}
                                      </span>
                                    )}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                        {recipientSuggestions.length === 0 && normalizedDraft && !EMAIL_RE.test(normalizedDraft) && (
                          <div className="send-recipient-menu-empty">
                            Tidak ada email tersimpan yang cocok. Ketik alamat email lengkap untuk menambah.
                          </div>
                        )}
                        {canAddTypedEmail && (
                          <button
                            type="button"
                            className="send-recipient-option is-new"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              addRecipients(normalizedDraft);
                              setRecipientHighlight(0);
                            }}
                          >
                            <span className="send-recipient-option-icon"><Plus size={12} /></span>
                            <span className="send-recipient-option-email">Tambah email baru: <strong>{normalizedDraft}</strong></span>
                          </button>
                        )}
                        <div className="send-recipient-menu-foot">
                          <span>{savedRecipients.length} email tersimpan</span>
                          <Link href="/email-penerima" onClick={() => setRecipientMenuOpen(false)}>Kelola daftar</Link>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="send-recipient-foot">
                    <span>Cari dari daftar tersimpan atau ketik email baru lalu tekan Enter.</span>
                    <span className="send-recipient-foot-actions">
                      <Link href="/email-penerima" className="send-use-self">
                        <Users size={11} /> Kelola daftar email
                      </Link>
                      {session?.user.email && !recipients.includes(myEmail) && (
                        <button type="button" className="send-use-self" onClick={() => addRecipients(myEmail)}>
                          <Sparkles size={11} /> Gunakan email saya
                        </button>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <div className="send-step">
                <span className="send-step-index">3</span>
                <div className="send-step-body">
                  <div className="send-step-title">
                    <h3>Isi email</h3>
                    <span>Opsional</span>
                  </div>
                  <label className="field">
                    <span className="field-label">Subjek</span>
                    <input
                      className="form-input"
                      value={subject}
                      placeholder={autoSubject}
                      maxLength={180}
                      onChange={(event) => setSubject(event.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Pesan singkat</span>
                    <textarea
                      className="form-textarea"
                      value={message}
                      placeholder="Contoh: Mohon tinjau laporan ini sebelum rapat koordinasi besok pagi."
                      maxLength={2000}
                      rows={3}
                      onChange={(event) => setMessage(event.target.value)}
                    />
                  </label>

                  <label className="send-switch">
                    <input
                      type="checkbox"
                      checked={includeSummary}
                      onChange={(event) => setIncludeSummary(event.target.checked)}
                    />
                    <span className="send-switch-track" aria-hidden="true" />
                    <span className="send-switch-copy">
                      <strong>Sertakan ringkasan epidemiologi</strong>
                      <small>Populasi, kasus, kematian, morbiditas, dan CFR di badan email.</small>
                    </span>
                  </label>

                  <label className="send-switch">
                    <input
                      type="checkbox"
                      checked={includePdf}
                      onChange={(event) => setIncludePdf(event.target.checked)}
                    />
                    <span className="send-switch-track" aria-hidden="true" />
                    <span className="send-switch-copy">
                      <strong>Lampirkan laporan PDF</strong>
                      <small>Penerima langsung menerima dokumen laporan, tanpa perlu membuka tautan.</small>
                    </span>
                  </label>
                </div>
              </div>

              {error && <div className="send-alert" role="alert"><ShieldAlert size={15} /><span>{error}</span></div>}

              {result && (
                result.delivered ? (
                  <div className="send-result" role="status">
                    <span className="send-result-icon"><CheckCircle2 size={18} /></span>
                    <div>
                      <strong>Laporan berhasil dikirim</strong>
                      <p>
                        Email {result.attachment ? `beserta lampiran ${result.attachment} ` : ""}sudah dikirim ke {result.recipients.join(", ")}.
                      </p>
                      <div className="send-result-actions">
                        <a className="button button-secondary button-small" href={result.reportUrl} target="_blank" rel="noreferrer">
                          <ArrowUpRight size={12} /> Buka laporan
                        </a>
                        <button type="button" className="button button-secondary button-small" onClick={() => copyReportLink(result.reportUrl)}>
                          {copied ? <CheckCircle2 size={12} /> : <Copy size={12} />} {copied ? "Tersalin" : "Salin tautan"}
                        </button>
                        <button type="button" className="button button-secondary button-small" onClick={() => setResult(null)}>Kirim lagi</button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="send-result send-result-warn" role="status">
                    <span className="send-result-icon"><Mail size={18} /></span>
                    <div>
                      <strong>Email otomatis belum terhubung</strong>
                      <p>Tautan laporan sudah disiapkan. Buka aplikasi email untuk mengirimkannya secara manual, atau salin tautannya.</p>
                      <div className="send-result-actions">
                        <a
                          className="button button-primary button-small"
                          href={mailtoLink(result.recipients, result.subject ?? displaySubject, result.body ?? "")}
                        >
                          <Mail size={12} /> Buka aplikasi email
                        </a>
                        <button type="button" className="button button-secondary button-small" onClick={() => copyReportLink(result.reportUrl)}>
                          {copied ? <CheckCircle2 size={12} /> : <Link2 size={12} />} {copied ? "Tersalin" : "Salin tautan"}
                        </button>
                      </div>
                    </div>
                  </div>
                )
              )}

              <div className="send-actions">
                <span className="send-actions-note"><LockKeyhole size={12} /> Tautan dibuat otomatis jika belum ada</span>
                <button className="button button-primary send-submit" type="submit" disabled={sending || (recipients.length === 0 && !draftEmail.trim())}>
                  {sending ? <Loader2 size={14} className="send-spin" /> : <Send size={14} />}
                  {sending ? "Mengirim…" : "Kirim laporan"}
                </button>
              </div>
            </form>
          )}
        </section>

        <aside className="send-preview anim-rise" style={{ "--d": "140ms" } as React.CSSProperties}>
          <div className="send-preview-head">
            <div>
              <span className="send-preview-kicker">Pratinjau</span>
              <strong>Email yang akan diterima</strong>
            </div>
            <span className="send-preview-badge"><LockKeyhole size={11} /> Read-only</span>
          </div>

          {selected && summary ? (
            <>
              <div className="send-mail">
                <div className="send-mail-toolbar">
                  <span className="send-mail-dot" style={{ background: "#fca5a5" }} />
                  <span className="send-mail-dot" style={{ background: "#fcd34d" }} />
                  <span className="send-mail-dot" style={{ background: "#86efac" }} />
                  <span className="send-mail-url">surveilans.bvetlampung</span>
                </div>
                <div className="send-mail-head">
                  <div><span>Dari</span><strong>Balai Veteriner Lampung</strong></div>
                  <div><span>Kepada</span><strong>{recipientLabel}</strong></div>
                  <div><span>Subjek</span><strong>{displaySubject}</strong></div>
                </div>
                <div className="send-mail-body">
                  <div className="send-mail-hero">
                    <span>Laporan investigasi penyakit hewan</span>
                    <h3>{diagnosis}</h3>
                    <p>{selected.nomorFormulir} · Tervalidasi</p>
                  </div>
                  {message.trim() && <div className="send-mail-note">{message.trim()}</div>}
                  {includeSummary && (
                    <div className="send-mail-stats">
                      <div><span>Populasi</span><strong>{formatNumber(summary.population)}</strong></div>
                      <div><span>Hewan sakit</span><strong>{formatNumber(summary.sick)}</strong></div>
                      <div><span>Kematian</span><strong>{formatNumber(summary.dead)}</strong></div>
                      <div><span>CFR</span><strong>{formatPercent(summary.cfr)}</strong></div>
                    </div>
                  )}
                  <div className="send-mail-details">
                    <div><span>Lokasi</span><strong>{location}</strong></div>
                    <div><span>Pemilik</span><strong>{text(selected.fields.pemilik_nama, "—")}</strong></div>
                  </div>
                  {includePdf && (
                    <div className="send-mail-attachment">
                      <span className="send-mail-attachment-icon"><FileText size={13} /></span>
                      <span className="send-mail-attachment-copy">
                        <strong>Laporan-{selected.nomorFormulir}.pdf</strong>
                        <small>Lampiran PDF · dokumen laporan lengkap</small>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="send-mail send-mail-placeholder">
              <span className="send-empty-icon"><Mail size={19} /></span>
              <h3>Belum ada laporan dipilih</h3>
              <p>Pilih laporan tervalidasi untuk melihat pratinjau email.</p>
            </div>
          )}
        </aside>
      </div>

      {historyOpen && (
        <div className="send-history-root" role="dialog" aria-modal="true" aria-label="Riwayat pengiriman laporan">
          <button className="send-history-backdrop" aria-label="Tutup riwayat" onClick={() => setHistoryOpen(false)} />
          <aside className="send-history-panel">
            <div className="send-history-head">
              <div>
                <span className="send-history-kicker"><History size={12} /> Riwayat</span>
                <h2>Pengiriman laporan</h2>
                <p>{historyItems.length > 0 ? `${historyItems.length} pengiriman terbaru` : "Belum ada riwayat pengiriman"}</p>
              </div>
              <div className="send-history-head-actions">
                <button
                  type="button"
                  className="send-history-icon-btn"
                  onClick={() => void loadHistory()}
                  aria-label="Muat ulang riwayat"
                  disabled={historyLoading}
                >
                  <RotateCw size={14} className={historyLoading ? "send-spin" : ""} />
                </button>
                <button type="button" className="send-history-icon-btn" onClick={() => setHistoryOpen(false)} aria-label="Tutup">
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="send-history-body">
              <div className="send-history-search">
                <Search size={13} />
                <input
                  value={historyQuery}
                  onChange={(event) => setHistoryQuery(event.target.value)}
                  placeholder="Cari nomor, diagnosis, penerima, subjek…"
                  aria-label="Cari riwayat pengiriman"
                />
                {historyQuery && (
                  <button type="button" className="send-history-clear" onClick={() => setHistoryQuery("")} aria-label="Hapus pencarian">
                    <X size={11} />
                  </button>
                )}
              </div>
              {historyLoading && historyItems.length === 0 ? (
                <div className="send-history-empty"><Loader2 size={18} className="send-spin" /><span>Memuat riwayat…</span></div>
              ) : filteredHistory.length === 0 ? (
                <div className="send-history-empty">
                  <span className="send-history-empty-icon"><Inbox size={18} /></span>
                  <strong>Belum ada pengiriman</strong>
                  <span>Riwayat akan muncul setelah Anda mengirim laporan ke email.</span>
                </div>
              ) : (
                <div className="send-history-list">
                  {filteredHistory.map((item) => {
                    const tone = outcomeTone(item.outcome);
                    return (
                      <article key={item.id} className={`send-history-item is-${tone}`}>
                        <div className="send-history-item-top">
                          <span className={`send-history-status is-${tone}`}>
                            {outcomeIcon(item.outcome)}
                            {outcomeLabel(item.outcome)}
                          </span>
                          <span className="send-history-time" title={formatWibDateTime(item.createdAt)}>
                            <Clock3 size={11} />
                            {formatSendTime(item.createdAt)}
                          </span>
                        </div>

                        <div className="send-history-item-main">
                          <strong>{item.nomorFormulir}</strong>
                          <span>{item.diagnosis}</span>
                        </div>

                        <div className="send-history-recipients">
                          <Users size={11} />
                          <span>{item.recipients.join(", ")}</span>
                        </div>

                        <div className="send-history-meta">
                          {item.attachmentName && (
                            <span className="send-history-chip"><Paperclip size={10} /> {item.attachmentName}</span>
                          )}
                          <span className="send-history-chip is-muted">{providerLabel(item.provider)}</span>
                        </div>

                        {item.errorMessage && item.outcome === "failed" && (
                          <p className="send-history-error">{item.errorMessage}</p>
                        )}

                        <div className="send-history-item-actions">
                          <button
                            type="button"
                            className="send-history-delete"
                            onClick={() => void handleDeleteHistory(item.id)}
                            aria-label="Hapus riwayat pengiriman"
                          >
                            <Trash2 size={12} />
                          </button>
                          <Link className="send-history-link" href={`/investigasi/${item.investigationId}`}>
                            Buka laporan <ArrowUpRight size={11} />
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

function diagnosisOf(item: Investigation) {
  return text(item.fields.diagnosis_kerja || item.fields.penyakit_dicurigai_awal, "Investigasi penyakit hewan");
}

function locationOf(item: Investigation) {
  const parts = [item.fields.desa, item.fields.kecamatan, item.fields.kabupaten, item.fields.provinsi]
    .map((value) => text(value, ""))
    .filter(Boolean);
  return parts.length ? parts.join(", ") : "Lokasi belum diisi";
}

function text(value: FieldValue | undefined, fallback: string) {
  if (Array.isArray(value)) return value.join(", ") || fallback;
  if (value === true) return "Ya";
  if (value === false || value === undefined || value === null || value === "") return fallback;
  return String(value);
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(value);
}

function mailtoLink(recipients: string[], subject: string, body: string) {
  return `mailto:${recipients.join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function outcomeTone(outcome: ReportSendHistoryItem["outcome"]) {
  if (outcome === "delivered") return "success";
  if (outcome === "failed") return "danger";
  return "warn";
}

function outcomeLabel(outcome: ReportSendHistoryItem["outcome"]) {
  if (outcome === "delivered") return "Terkirim";
  if (outcome === "failed") return "Gagal";
  return "Perlu tindakan";
}

function outcomeIcon(outcome: ReportSendHistoryItem["outcome"]) {
  if (outcome === "delivered") return <CheckCircle2 size={11} />;
  if (outcome === "failed") return <AlertCircle size={11} />;
  return <ShieldAlert size={11} />;
}

function providerLabel(provider: string) {
  if (provider === "smtp") return "SMTP";
  if (provider === "resend") return "Resend";
  return "Manual";
}

function formatSendTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Date.now() - date.getTime();
  const minute = 60_000;
  const hour = 3_600_000;
  const day = 86_400_000;
  if (diff < minute) return "Baru saja";
  if (diff < hour) return `${Math.round(diff / minute)} mnt lalu`;
  if (diff < day) return `${Math.round(diff / hour)} jam lalu`;
  if (diff < day * 7) return `${Math.round(diff / day)} hari lalu`;
  return formatWibDate(date);
}
