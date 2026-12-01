"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Plus, Save, Trash2 } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  createInvestigation,
  formSections,
  formatPercent,
  generateRecommendations,
  getEpidemiology,
  getSpeciesCalculations,
  getTotals,
  validationIssues,
  type FieldDefinition,
  type FieldValue,
  type FormRow,
  type Investigation,
  type TableDefinition,
} from "@/lib/investigations";
import { apiGetInvestigation, apiUpsertInvestigation, notifyInvestigationsChanged } from "@/lib/api";
import { RecommendationLists } from "@/components/recommendation-lists";

export default function NewInvestigationPage() {
  return <Suspense fallback={<div className="chart-empty">Memuat formulir...</div>}><NewInvestigationForm /></Suspense>;
}

function NewInvestigationForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeStep, setActiveStep] = useState(0);
  const [issues, setIssues] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const [investigation, setInvestigation] = useState<Investigation | null>(() => createInvestigation());
  const currentSection = formSections[activeStep];
  const calculations = useMemo(() => investigation ? getEpidemiology(investigation) : null, [investigation]);
  const recommendations = useMemo(() => investigation ? generateRecommendations(investigation) : null, [investigation]);

  // Mode "lanjutkan draft": muat investigasi tersimpan dari database.
  const existingId = searchParams.get("id");
  useEffect(() => {
    if (!existingId) return;
    let active = true;
    apiGetInvestigation(existingId)
      .then((existing) => {
        if (active && existing) setInvestigation(existing);
      })
      .catch((err: unknown) => {
        if (active) setIssues([err instanceof Error ? `Gagal memuat draft: ${err.message}` : "Gagal memuat draft."]);
      });
    return () => {
      active = false;
    };
  }, [existingId]);

  async function persist(next: Investigation): Promise<boolean> {
    const updated = { ...next, updatedAt: new Date().toISOString() };
    setSaving(true);
    try {
      const savedInvestigation = await apiUpsertInvestigation(updated);
      setInvestigation(savedInvestigation);
      notifyInvestigationsChanged();
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
      return true;
    } catch (err) {
      setIssues([err instanceof Error ? `Gagal menyimpan: ${err.message}` : "Gagal menyimpan investigasi."]);
      return false;
    } finally {
      setSaving(false);
    }
  }

  function changeField(key: string, value: FieldValue) {
    if (!investigation) return;
    setInvestigation({ ...investigation, fields: { ...investigation.fields, [key]: value } });
    setIssues([]);
  }

  function changeTable(key: string, rows: FormRow[]) {
    if (!investigation) return;
    setInvestigation({ ...investigation, tables: { ...investigation.tables, [key]: rows } });
    setIssues([]);
  }

  function saveDraft() {
    if (investigation && !saving) void persist(investigation);
  }

  async function validateReport() {
    if (!investigation || saving) return;
    const findings = validationIssues(investigation);
    if (findings.length) {
      setIssues(findings);
      return;
    }
    const validated = {
      ...investigation,
      status: "validated" as const,
      validatedAt: new Date().toISOString(),
    };
    const ok = await persist(validated);
    if (ok) router.push(`/investigasi/${validated.id}?validated=1`);
  }

  if (!investigation || !currentSection) return <div className="chart-empty">Memuat formulir...</div>;
  const totals = getTotals(investigation);
  const requiredDone = formSections.flatMap((section) => section.fields).filter((definition) => definition.required)
    .filter((definition) => {
      const value = investigation.fields[definition.key];
      return Array.isArray(value) ? value.length > 0 : Boolean(value);
    }).length;
  const requiredTotal = formSections.flatMap((section) => section.fields).filter((definition) => definition.required).length;

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">Formulir digital · A–N</div>
          <h1>{searchParams.has("id") ? "Lanjutkan investigasi" : "Investigasi baru"}</h1>
          <p>Nomor formulir <strong>{investigation.nomorFormulir}</strong> · Simpan sebagai draft kapan saja dan lanjutkan nanti.</p>
        </div>
        <div className="heading-actions">
          <button className="button button-secondary" onClick={saveDraft}><Save size={14} />{saved ? "Tersimpan" : "Simpan draft"}</button>
        </div>
      </div>

      <div className="notice" style={{ marginBottom: 15 }}>
        <CheckCircle2 size={15} />
        <div>Checklist wajib terisi <strong>{requiredDone} dari {requiredTotal}</strong>. Validasi akhir juga memeriksa populasi, konsistensi jumlah, tanggal, tanda klinis, tindakan, dan pengesahan ketua tim.</div>
      </div>

      <div className="form-layout">
        <aside className="form-progress" aria-label="Bagian formulir">
          <div className="progress-title">BAGIAN FORMULIR</div>
          {formSections.map((section, index) => (
            <button key={section.id} className={`step-link ${index === activeStep ? "active" : ""}`} onClick={() => { setActiveStep(index); setIssues([]); }}>
              <span className="step-number">{index < activeStep ? <Check size={12} /> : index + 1}</span>
              <span>{section.id === "lampiran" ? "Lampiran & parameter" : `${section.id}. ${section.title}`}</span>
              {index < activeStep && <Check size={12} className="step-done" />}
            </button>
          ))}
        </aside>

        <section className="form-card">
          <div className="form-card-header">
            <div><h2>{currentSection.id === "lampiran" ? currentSection.title : `Bagian ${currentSection.id} · ${currentSection.title}`}</h2><p>{currentSection.subtitle}</p></div>
            <span className="step-indicator">{activeStep + 1} / {formSections.length}</span>
          </div>
          <div className="form-body">
            {currentSection.id === "D" && (
              <div className="calculation-grid">
                <Calculation label="Morbiditas" value={formatPercent(totals.morbidity)} />
                <Calculation label="Mortalitas" value={formatPercent(totals.mortality)} />
                <Calculation label="CFR" value={formatPercent(totals.cfr)} />
                <Calculation label="Estimasi R₀" value={calculations?.r0 === null ? "—" : (calculations?.r0 ?? 0).toFixed(2)} />
              </div>
            )}
            {currentSection.id === "lampiran" && (
              <>
                <div className="notice warning" style={{ marginBottom: 17 }}>
                  <CheckCircle2 size={15} />
                  <div>R₀ dan proyeksi SIR merupakan estimasi sederhana berbasis parameter input, bukan diagnosis atau peramalan resmi. Interpretasikan bersama bukti lapangan dan hasil laboratorium.</div>
                </div>
              </>
            )}
            <div className="field-grid">
              {currentSection.fields.map((definition) => (
                <FormField key={definition.key} definition={definition} value={investigation.fields[definition.key]} onChange={(value) => changeField(definition.key, value)} />
              ))}
            </div>
            {(currentSection.tables ?? []).map((table) => (
              <RepeatableTable
                key={table.key}
                table={table}
                rows={investigation.tables[table.key] ?? []}
                onChange={(rows) => changeTable(table.key, rows)}
              />
            ))}
            {currentSection.id === "M" && recommendations && (
              <div className="notice" style={{ marginTop: 16 }}>
                <CheckCircle2 size={15} />
                <div style={{ flex: 1 }}>
                  <strong>Rekomendasi otomatis dari data formulir</strong>
                  <RecommendationLists recommendations={recommendations} />
                </div>
              </div>
            )}
            {currentSection.id === "D" && <SpeciesCalculationTable investigation={investigation} />}
            {currentSection.id === "N" && (
              <p className="field-hint" style={{ marginTop: 12 }}>Tombol validasi akan aktif setelah seluruh field wajib dan checklist pengesahan terpenuhi.</p>
            )}
          </div>
          {issues.length > 0 && (
            <div className="inline-error" role="alert">
              <strong>Belum dapat divalidasi. Periksa hal berikut:</strong>
              <ul className="validation-list">{issues.slice(0, 12).map((issue, index) => <li key={`${issue}-${index}`}>{issue}</li>)}</ul>
              {issues.length > 12 && <div>Dan {issues.length - 12} validasi lainnya.</div>}
            </div>
          )}
          <div className="form-footer">
            <button className="button button-secondary" onClick={() => activeStep > 0 ? setActiveStep(activeStep - 1) : router.push("/investigasi")}><ArrowLeft size={14} /> Sebelumnya</button>
            <div className="form-footer-right">
              <button className="button button-secondary" onClick={saveDraft}><Save size={14} /> Simpan draft</button>
              {activeStep < formSections.length - 1 ? (
                <button className="button button-primary" onClick={() => { setActiveStep(activeStep + 1); setIssues([]); }}>Berikutnya <ArrowRight size={14} /></button>
              ) : (
                <button className="button button-primary" onClick={validateReport}><CheckCircle2 size={14} /> Validasi & sahkan</button>
              )}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function Calculation({ label, value }: { label: string; value: string }) {
  return <div className="calculation-card"><span>{label}</span><strong>{value}</strong></div>;
}

function SpeciesCalculationTable({ investigation }: { investigation: Investigation }) {
  const rows = getSpeciesCalculations(investigation);
  return (
    <div className="table-section">
      <div className="table-section-heading"><h3>Kalkulasi otomatis per spesies</h3><span className="field-hint">Diperbarui saat data populasi diubah</span></div>
      <div className="data-table-wrap" style={{ border: "1px solid #e9eeea", borderRadius: 7 }}>
        <table className="data-table">
          <thead><tr><th>Spesies</th><th>Berisiko</th><th>Sakit</th><th>Mati</th><th>Morbiditas</th><th>Mortalitas</th><th>CFR</th></tr></thead>
          <tbody>{rows.map((row, index) => <tr key={`${row.species}-${index}`}><td>{row.species}</td><td>{row.population}</td><td>{row.sick}</td><td>{row.dead}</td><td>{formatPercent(row.morbidity)}</td><td>{formatPercent(row.mortality)}</td><td>{formatPercent(row.cfr)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

function FormField({ definition, value, onChange }: { definition: FieldDefinition; value: FieldValue | undefined; onChange: (value: FieldValue) => void }) {
  const type = definition.type ?? "text";
  const id = `field-${definition.key}`;
  if (type === "multiselect") {
    const selected = Array.isArray(value) ? value : [];
    return (
      <div className="field field-full">
        <label className="field-label" htmlFor={id}>{definition.label}{definition.required && <span className="required-mark">*</span>}</label>
        <div className="check-grid">
          {(definition.options ?? []).map((option) => (
            <label key={option} className="check-option"><input type="checkbox" checked={selected.includes(option)} onChange={(event) => onChange(event.target.checked ? [...selected, option] : selected.filter((item) => item !== option))} />{option}</label>
          ))}
        </div>
      </div>
    );
  }
  if (type === "boolean") {
    return <div className="field"><label className="field-label">{definition.label}</label><label className="boolean-toggle"><input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />Ya</label></div>;
  }
  const control = type === "textarea"
    ? <textarea id={id} className="form-textarea" value={typeof value === "string" ? value : ""} onChange={(event) => onChange(event.target.value)} placeholder={definition.placeholder} />
    : type === "select"
      ? <select id={id} className="form-select" value={typeof value === "string" ? value : ""} onChange={(event) => onChange(event.target.value)}><option value="">Pilih...</option>{definition.options?.map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}</select>
      : <input id={id} className="form-input" type={type} min={definition.min} max={definition.max} step={definition.step} value={typeof value === "string" || typeof value === "number" ? value : ""} onChange={(event) => onChange(event.target.value)} placeholder={definition.placeholder} />;
  return <div className={`field ${type === "textarea" ? "field-full" : ""}`}><label className="field-label" htmlFor={id}>{definition.label}{definition.required && <span className="required-mark">*</span>}</label>{control}</div>;
}

function RepeatableTable({ table, rows, onChange }: { table: TableDefinition; rows: FormRow[]; onChange: (rows: FormRow[]) => void }) {
  function changeCell(rowIndex: number, key: string, value: string) {
    onChange(rows.map((row, index) => index === rowIndex ? { ...row, [key]: value } : row));
  }
  function addRow() {
    onChange([...rows, Object.fromEntries(table.columns.map((column) => [column.key, ""]))]);
  }
  return (
    <div className="table-section">
      <div className="table-section-heading"><h3>{table.title}</h3><button className="button button-secondary button-small" onClick={addRow}><Plus size={12} /> Tambah baris</button></div>
      <div className="repeat-table">
        <table>
          <thead><tr>{table.columns.map((column) => <th key={column.key}>{column.label}</th>)}<th /></tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td className="table-empty" colSpan={table.columns.length + 1}>Belum ada data. Tambahkan baris bila diperlukan.</td></tr> : rows.map((row, rowIndex) => (
              <tr key={`${table.key}-${rowIndex}`}>
                {table.columns.map((column) => (
                  <td key={column.key}>
                    {column.type === "select" ? (
                      <select className="form-select" value={row[column.key] ?? ""} onChange={(event) => changeCell(rowIndex, column.key, event.target.value)}>
                        <option value="">Pilih...</option>{column.options?.map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}
                      </select>
                    ) : (
                      <input className="form-input" type={column.type ?? "text"} min={column.type === "number" ? 0 : undefined} value={row[column.key] ?? ""} onChange={(event) => changeCell(rowIndex, column.key, event.target.value)} aria-label={`${column.label}, baris ${rowIndex + 1}`} />
                    )}
                  </td>
                ))}
                <td><button className="row-remove" aria-label={`Hapus baris ${rowIndex + 1}`} onClick={() => onChange(rows.filter((_, index) => index !== rowIndex))}><Trash2 size={13} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
