"use client";

import { CheckCheck, Search, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatAttachmentSize,
  formSections,
  isFieldVisible,
  isImageAttachment,
  isZoonosisCase,
  parseAttachments,
  textListValues,
  type FieldValue,
  type Investigation,
} from "@/lib/investigations";

type SheetProps = {
  investigation: Investigation;
  open: boolean;
  onClose: () => void;
};

export function FormDetailSheet({ investigation, open, onClose }: SheetProps) {
  if (!open) return null;
  return <SheetContent investigation={investigation} onClose={onClose} />;
}

function SheetContent({ investigation, onClose }: Omit<SheetProps, "open">) {
  const [activeId, setActiveId] = useState(formSections[0]?.id ?? "A");
  const [query, setQuery] = useState("");
  const closeButton = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const sections = useMemo(() => {
    const zoonosisCase = isZoonosisCase(investigation);
    return formSections.map((section) => {
      const skipped = section.id === "K" && !zoonosisCase;
      const definitions = section.fields.filter((definition) =>
        !(section.id === "K" && definition.key === "zoonosis_terkait")
        && isFieldVisible(definition, investigation.fields),
      );
      const fields = (skipped ? [] : definitions).map((definition) => {
        if (definition.type === "file") {
          const files = parseAttachments(investigation.fields[definition.key]);
          return {
            ...definition,
            display: files.length ? files.map((file) => file.name).join(", ") : "",
          };
        }
        return {
          ...definition,
          display: displayValue(investigation.fields[definition.key]),
        };
      });
      const tables = (skipped ? [] : (section.tables ?? [])).map((table) => ({
        ...table,
        rows: (investigation.tables[table.key] ?? []).filter((row) =>
          Object.values(row).some((value) => String(value ?? "").trim()),
        ),
      }));
      return {
        ...section,
        fields,
        tables,
        skipped,
        filled: fields.filter((field) => field.display).length,
      };
    });
  }, [investigation]);

  const totalFields = sections.reduce((total, section) => total + section.fields.length, 0);
  const filledFields = sections.reduce((total, section) => total + section.filled, 0);
  const tableRows = sections.reduce(
    (total, section) => total + section.tables.reduce((count, table) => count + table.rows.length, 0),
    0,
  );

  const normalized = query.trim().toLowerCase();
  const searchMatches = (text: string) => text.toLowerCase().includes(normalized);
  const visibleSections = normalized
    ? sections.filter(
        (section) =>
          searchMatches(section.title) ||
          section.fields.some((field) => searchMatches(field.label) || searchMatches(field.display)) ||
          section.tables.some(
            (table) =>
              searchMatches(table.title) ||
              table.rows.some((row) => Object.values(row).some((value) => searchMatches(String(value ?? "")))),
          ),
      )
    : sections.filter((section) => section.id === activeId);

  return (
    <>
      <button className="sheet-backdrop" aria-label="Tutup isian formulir" onClick={onClose} />
      <aside className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="sheet-header">
          <div className="sheet-heading">
            <div className="sheet-eyebrow">Isian formulir</div>
            <h2 className="sheet-title" id="sheet-title">
              {String(investigation.fields.diagnosis_kerja || investigation.fields.penyakit_dicurigai_awal || "Investigasi penyakit")}
            </h2>
            <div className="sheet-meta">
              {investigation.nomorFormulir}
              {textListValues(investigation.fields.pemilik_nama).length ? ` · ${textListValues(investigation.fields.pemilik_nama).join(", ")}` : ""}
            </div>
          </div>
          <div className="sheet-head-actions">
            <span className={`status-badge status-${investigation.status}`}>
              {investigation.status === "validated" ? "Tervalidasi" : investigation.status === "archived" ? "Diarsipkan" : "Draft"}
            </span>
            <button ref={closeButton} className="icon-button sheet-close" aria-label="Tutup detail isian" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="sheet-summary">
          <span className="sheet-pill"><CheckCheck size={13} /> <strong>{filledFields}</strong> dari {totalFields} isian terisi</span>
          <span className="sheet-pill"><strong>{tableRows}</strong> baris tabel</span>
          <span className="sheet-pill">Lokasi: <strong>{[investigation.fields.desa, investigation.fields.kabupaten].filter(Boolean).join(", ") || "—"}</strong></span>
        </div>

        <div className="sheet-search-row">
          <label className="sheet-search">
            <Search size={15} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari isian, misalnya diagnosis, desa, vaksin..." aria-label="Cari isian formulir" />
            {query && (
              <button className="sheet-search-clear" aria-label="Hapus pencarian" onClick={() => setQuery("")}><X size={13} /></button>
            )}
          </label>
        </div>

        {!normalized && (
          <div className="sheet-tabs" role="tablist" aria-label="Bagian formulir">
            {sections.map((section) => (
              <button
                key={section.id}
                role="tab"
                aria-selected={section.id === activeId}
                className={`sheet-tab ${section.id === activeId ? "active" : ""}`}
                onClick={() => setActiveId(section.id)}
                title={section.title}
              >
                <span className="sheet-tab-index">{section.id}</span>
                <span>{section.title}</span>
                <em>{section.skipped ? "Dilewati" : `${section.filled}/${section.fields.length}`}</em>
              </button>
            ))}
          </div>
        )}

        <div className="sheet-body">
          {visibleSections.length === 0 ? (
            <div className="sheet-empty">Tidak ada isian yang cocok dengan “{query}”.</div>
          ) : (
            visibleSections.map((section) => {
              const sectionMatches = normalized && searchMatches(section.title);
              const fields = normalized && !sectionMatches
                ? section.fields.filter((field) => searchMatches(field.label) || searchMatches(field.display))
                : section.fields;
              const tables = normalized && !sectionMatches
                ? section.tables
                    .map((table) => ({
                      ...table,
                      rows: table.rows.filter(
                        (row) =>
                          searchMatches(table.title) ||
                          Object.values(row).some((value) => searchMatches(String(value ?? ""))),
                      ),
                    }))
                    .filter((table) => table.rows.length > 0 || searchMatches(table.title))
                : section.tables;
              return (
                <section key={section.id} className="sheet-section" aria-labelledby={`sheet-section-${section.id}`}>
                  <div className="sheet-section-head">
                    <div>
                      <h3 id={`sheet-section-${section.id}`}>{section.title}</h3>
                      <p>{section.subtitle}</p>
                    </div>
                    <span className="sheet-progress">{section.skipped ? "Dilewati" : `${section.filled}/${section.fields.length} terisi`}</span>
                  </div>

                  {section.skipped && (
                    <div className="sheet-empty">Bagian ini dilewati karena kasus tidak dikategorikan sebagai zoonosis.</div>
                  )}

                  {!section.skipped && fields.length > 0 && (
                    <div className="sheet-grid">
                      {fields.map((field) => {
                        if (field.type === "file") {
                          const files = parseAttachments(investigation.fields[field.key]);
                          return (
                            <div key={field.key} className={`sheet-field field-full ${files.length ? "" : "is-empty"}`}>
                              <span>{field.label}</span>
                              {files.length === 0 ? (
                                <strong>Belum ada lampiran</strong>
                              ) : (
                                <div className="attachment-grid">
                                  {files.map((file, index) => (
                                    <div key={`${file.name}-${index}`} className="attachment-card">
                                      {isImageAttachment(file) ? (
                                        <a href={file.dataUrl} target="_blank" rel="noreferrer" download={file.name}>
                                          <Image className="attachment-preview" src={file.dataUrl} alt={file.name} width={800} height={600} unoptimized />
                                        </a>
                                      ) : (
                                        <a className="attachment-doc" href={file.dataUrl} target="_blank" rel="noreferrer" download={file.name}>
                                          <span className="attachment-doc-badge">PDF</span>
                                          <span style={{ fontSize: 12, color: "#64748b" }}>Dokumen</span>
                                        </a>
                                      )}
                                      <div className="attachment-body">
                                        <div style={{ minWidth: 0 }}>
                                          <div className="attachment-name" title={file.name}>{file.name}</div>
                                          <div className="attachment-meta">{formatAttachmentSize(file.size)}</div>
                                        </div>
                                        <a className="attachment-open" href={file.dataUrl} download={file.name} target="_blank" rel="noreferrer">Buka</a>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        }
                        return (
                          <div key={field.key} className={`sheet-field ${field.display ? "" : "is-empty"}`}>
                            <span>{field.label}</span>
                            <strong>{field.display || "Belum diisi"}</strong>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {!section.skipped && tables.map((table) => (
                    <div key={table.key} className="sheet-block">
                      <h4>{table.title}</h4>
                      {table.rows.length === 0 ? (
                        <div className="sheet-empty">Belum ada isian pada tabel ini.</div>
                      ) : (
                        <div className="sheet-table-wrap">
                          <table className="sheet-table">
                            <thead>
                              <tr>
                                {table.columns.map((column) => <th key={column.key}>{column.label}</th>)}
                              </tr>
                            </thead>
                            <tbody>
                              {table.rows.map((row, index) => (
                                <tr key={`${table.key}-${index}`}>
                                  {table.columns.map((column) => (
                                    <td key={column.key}>{displayValue(row[column.key]) || "—"}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ))}
                </section>
              );
            })
          )}
        </div>
      </aside>
    </>
  );
}

function displayValue(value: FieldValue | string | undefined): string {
  if (value === true) return "Ya";
  if (value === false) return "Tidak";
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map((item) => prettify(item)).filter(Boolean).join(", ");
  if (typeof value === "number") return new Intl.NumberFormat("id-ID").format(value);
  const text = value.trim();
  if (!text) return "";
  return prettify(text);
}

function prettify(text: string) {
  if (/^[a-z0-9_]+$/.test(text) && text.includes("_")) {
    const words = text.replaceAll("_", " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return text;
}
