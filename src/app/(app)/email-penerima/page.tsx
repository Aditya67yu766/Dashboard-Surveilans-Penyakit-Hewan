"use client";

import {
  AlertCircle,
  CheckCircle2,
  Inbox,
  Loader2,
  Mail,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  apiAddEmailRecipients,
  apiDeleteEmailRecipient,
  apiListEmailRecipients,
  type EmailRecipient,
} from "@/lib/api";
import { formatWibDate } from "@/lib/datetime";

type Feedback = { tone: "success" | "warning" | "error"; text: string };

export default function EmailRecipientsPage() {
  const [items, setItems] = useState<EmailRecipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [input, setInput] = useState("");
  const [namaPenerima, setNamaPenerima] = useState("");
  const [instansi, setInstansi] = useState("");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await apiListEmailRecipients();
      setItems(data);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Daftar email penerima tidak dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiListEmailRecipients()
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((error) => {
        if (active) {
          setLoadError(error instanceof Error ? error.message : "Daftar email penerima tidak dapat dimuat.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return items;
    return items.filter(
      (item) =>
        item.email.includes(keyword) ||
        (item.namaPenerima ?? "").toLowerCase().includes(keyword) ||
        (item.instansi ?? "").toLowerCase().includes(keyword),
    );
  }, [items, query]);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.trim()) {
      setFeedback({ tone: "error", text: "Masukkan minimal satu alamat email." });
      return;
    }
    setAdding(true);
    setFeedback(null);
    try {
      const result = await apiAddEmailRecipients([
        { email: input, namaPenerima: namaPenerima.trim() || undefined, instansi: instansi.trim() || undefined },
      ]);
      setItems(result.items);
      setInput("");
      setNamaPenerima("");
      setInstansi("");
      const parts: string[] = [];
      if (result.added.length) parts.push(`${result.added.length} email ditambahkan`);
      if (result.duplicates.length) parts.push(`${result.duplicates.length} email sudah ada di daftar`);
      if (result.invalid.length) parts.push(`${result.invalid.length} email tidak valid (${result.invalid.join(", ")})`);
      const tone: Feedback["tone"] =
        result.added.length > 0 && result.invalid.length === 0
          ? "success"
          : result.added.length === 0 && result.duplicates.length === 0
            ? "error"
            : "warning";
      setFeedback({ tone, text: `${parts.join(". ")}.` });
    } catch (error) {
      setFeedback({
        tone: "error",
        text: error instanceof Error ? error.message : "Email penerima tidak dapat ditambahkan.",
      });
    } finally {
      setAdding(false);
    }
  }

  async function handleDelete(item: EmailRecipient) {
    setDeletingId(item.id);
    setFeedback(null);
    try {
      const deleted = await apiDeleteEmailRecipient(item.id);
      if (!deleted) {
        setFeedback({ tone: "error", text: `Email ${item.email} tidak ditemukan. Muat ulang daftar.` });
        return;
      }
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setFeedback({ tone: "success", text: `Email ${item.email} dihapus dari daftar.` });
    } catch (error) {
      setFeedback({
        tone: "error",
        text: error instanceof Error ? error.message : "Email penerima tidak dapat dihapus.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <div className="page-heading anim-rise" style={{ "--d": "0ms" } as React.CSSProperties}>
        <div>
          <div className="eyebrow"><span className="live-dot" aria-hidden="true" />Distribusi email</div>
          <h1>Email penerima</h1>
          <p>Simpan daftar alamat email penerima laporan agar dapat dipilih dan dicari saat mengirim laporan.</p>
        </div>
      </div>

      {feedback && (
        <div className={`recipient-feedback is-${feedback.tone} anim-rise`} role="status" aria-live="polite">
          {feedback.tone === "success" ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="panel recipient-add-panel anim-rise" style={{ "--d": "80ms" } as React.CSSProperties}>
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Tambah email penerima</h2>
            <p className="panel-subtitle">Alamat yang disimpan akan muncul sebagai saran di halaman kirim laporan.</p>
          </div>
        </div>
        <form className="recipient-add-form" onSubmit={handleAdd}>
          <div className="recipient-add-field">
            <label className="field-label" htmlFor="recipient-email-input">Alamat email</label>
            <div className="recipient-add-row">
              <input
                id="recipient-email-input"
                className="form-input"
                type="text"
                inputMode="email"
                autoComplete="off"
                value={input}
                placeholder="nama@instansi.go.id"
                disabled={adding}
                onChange={(event) => setInput(event.target.value)}
              />
              <button type="submit" className="button button-primary recipient-add-submit" disabled={adding || !input.trim()}>
                {adding ? <Loader2 size={14} className="send-spin" /> : <Plus size={15} />}
                {adding ? "Menambahkan..." : "Tambah email"}
              </button>
            </div>
          </div>

          <div className="recipient-add-grid">
            <div className="recipient-add-field">
              <label className="field-label" htmlFor="recipient-nama-penerima-input">
                Nama penerima <span className="recipient-add-optional">(opsional)</span>
              </label>
              <input
                id="recipient-nama-penerima-input"
                className="form-input"
                type="text"
                autoComplete="off"
                value={namaPenerima}
                placeholder="cth. Drh. Anisa Putri"
                disabled={adding}
                onChange={(event) => setNamaPenerima(event.target.value)}
              />
            </div>
            <div className="recipient-add-field">
              <label className="field-label" htmlFor="recipient-instansi-input">
                Instansi / organisasi <span className="recipient-add-optional">(opsional)</span>
              </label>
              <input
                id="recipient-instansi-input"
                className="form-input"
                type="text"
                autoComplete="off"
                value={instansi}
                placeholder="cth. Dinas Peternakan Kabupaten Lampung Tengah"
                disabled={adding}
                onChange={(event) => setInstansi(event.target.value)}
              />
            </div>
          </div>
        </form>
      </div>

      <div className="panel table-panel anim-rise" style={{ "--d": "160ms" } as React.CSSProperties}>
        <div className="table-toolbar">
          <div>
            <h2 className="panel-title">Daftar email penerima</h2>
            <p className="panel-subtitle">
              {loading ? "Memuat daftar..." : `${items.length} email tersimpan`}
            </p>
          </div>
          <div className="search-box">
            <Search size={14} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari email..."
              aria-label="Cari email penerima"
            />
          </div>
        </div>

        {loading ? (
          <div className="empty-state">
            <div className="empty-state-icon"><Loader2 size={18} className="send-spin" /></div>
            <h3>Memuat daftar email</h3>
            <p>Mengambil data penerima tersimpan...</p>
          </div>
        ) : loadError ? (
          <div className="empty-state">
            <div className="empty-state-icon"><AlertCircle size={18} /></div>
            <h3>Gagal memuat daftar email</h3>
            <p>{loadError}</p>
            <button type="button" className="button button-secondary button-small" onClick={() => void load()}>
              Coba lagi
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">{query ? <Search size={18} /> : <Inbox size={18} />}</div>
            <h3>{query ? "Tidak ada email yang cocok" : "Belum ada email penerima"}</h3>
            <p>
              {query
                ? "Coba kata kunci lain atau tambahkan email baru."
                : "Tambahkan alamat email penerima pertama melalui formulir di atas."}
            </p>
          </div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table recipient-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Alamat email</th>
                  <th>Nama penerima</th>
                  <th>Instansi</th>
                  <th>Ditambahkan</th>
                  <th className="recipient-table-action">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item, index) => (
                  <tr key={item.id}>
                    <td>{index + 1}</td>
                    <td>
                      <span className="recipient-email-cell">
                        <Mail size={13} /> {item.email}
                      </span>
                    </td>
                    <td>{item.namaPenerima ?? "—"}</td>
                    <td>{item.instansi ?? "—"}</td>
                    <td>{formatWibDate(item.createdAt)}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-button recipient-delete"
                          aria-label={`Hapus ${item.email}`}
                          title="Hapus email"
                          disabled={deletingId === item.id}
                          onClick={() => void handleDelete(item)}
                        >
                          {deletingId === item.id ? <Loader2 size={14} className="send-spin" /> : <Trash2 size={14} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
