"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowLeft, ArrowRight, CalendarRange, ChartSpline, Check, CheckCircle2, ChevronDown, ClipboardList, Clock3, Layers, Plus, Save, ShieldAlert, Trash2, TrendingUp, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ComboInput } from "@/components/combo-input";
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_MAX_BYTES,
  DEFAULT_PARAMETER_NOTE,
  PARAMETER_LABELS,
  SAKIT_DEFINITION_NOTE,
  animalSpecies,
  createInvestigation,
  formatAttachmentSize,
  formSections,
  formatPercent,
  generateRecommendations,
  getAnimalIds,
  getEpidemiology,
  getPopulationCompartments,
  getPopulationSpecies,
  getTotals,
  isFieldVisible,
  isImageAttachment,
  isZoonosisCase,
  nextUnusedAnimalId,
  normalizeLegacyDates,
  parseAttachments,
  resolveEpidemiologyParameters,
  syncAnimalIdTables,
  syncLineListingDate,
  syncLineListingVillage,
  syncPopulationHealthy,
  syncVaccinationCoverage,
  validationFindings,
  type Attachment,
  type FieldDefinition,
  type FieldValue,
  type FormRow,
  type Investigation,
  type ParameterKey,
  type ParameterState,
  type TableDefinition,
  type ValidationIssue,
} from "@/lib/investigations";
import { apiUpsertInvestigation, notifyInvestigationsChanged } from "@/lib/api";
import { GroupedOptionPicker } from "@/components/grouped-option-picker";
import { RecommendationLists } from "@/components/recommendation-lists";
import { SaveToast, type SaveToastData, type SaveToastTone } from "@/components/save-toast";
import { INVESTIGATION_SESSION_DRAFT_PREFIX } from "@/lib/session-drafts";

type SessionDraft = {
  investigation: Investigation;
  activeStep: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSessionDraft(value: unknown): value is SessionDraft {
  if (!isRecord(value) || !isRecord(value.investigation)) return false;
  const investigation = value.investigation;
  return typeof investigation.id === "string"
    && typeof investigation.nomorFormulir === "string"
    && ["draft", "validated", "archived"].includes(String(investigation.status))
    && isRecord(investigation.fields)
    && isRecord(investigation.tables)
    && Number.isInteger(value.activeStep)
    && Number(value.activeStep) >= 0
    && Number(value.activeStep) < formSections.length;
}

function readSessionDraft(key: string): { draft: SessionDraft | null; error?: string } {
  try {
    const stored = window.sessionStorage.getItem(key);
    if (!stored) return { draft: null };
    const parsed: unknown = JSON.parse(stored);
    return isSessionDraft(parsed)
      ? { draft: parsed }
      : { draft: null, error: "Draft otomatis tidak dapat dibaca. Formulir baru akan dimulai." };
  } catch (error) {
    return {
      draft: null,
      error: error instanceof Error
        ? `Draft otomatis tidak dapat diakses: ${error.message}`
        : "Draft otomatis tidak dapat diakses oleh browser.",
    };
  }
}

export function InvestigationForm({
  existingId,
  initialInvestigation,
  initialError,
  sectionParam,
}: {
  existingId: string | null;
  initialInvestigation: Investigation | null;
  initialError: string | null;
  sectionParam: string | null;
}) {
  const router = useRouter();
  const [savedDraftId, setSavedDraftId] = useState<string | null>(null);
  const currentDraftId = existingId ?? savedDraftId;
  const hydrationDraftKey = `${INVESTIGATION_SESSION_DRAFT_PREFIX}${existingId ?? "baru"}`;
  const sessionDraftKey = `${INVESTIGATION_SESSION_DRAFT_PREFIX}${currentDraftId ?? "baru"}`;
  const [activeStep, setActiveStep] = useState(0);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [sessionDraftError, setSessionDraftError] = useState<string | null>(null);
  const [readyDraftKey, setReadyDraftKey] = useState<string | null>(null);
  const [pendingTarget, setPendingTarget] = useState<{ key: string; step: number; token: number } | null>(null);
  const handledTarget = useRef<number | null>(null);
  const targetSequence = useRef(0);
  const formCardRef = useRef<HTMLElement | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [validating, setValidating] = useState(false);
  const redirectTimer = useRef<number | null>(null);
  const [saveToast, setSaveToast] = useState<SaveToastData | null>(null);

  // Pastikan timer pengalihan setelah validasi tidak tertinggal saat halaman dilepas.
  useEffect(() => () => {
    if (redirectTimer.current !== null) window.clearTimeout(redirectTimer.current);
  }, []);

  const [investigation, setInvestigation] = useState<Investigation | null>(() =>
    existingId && initialInvestigation
      ? syncPopulationHealthy(syncVaccinationCoverage(normalizeLegacyDates(initialInvestigation)))
      : null,
  );
  const currentSection = formSections[activeStep];
  const validationResults = useMemo(
    () => (checking && investigation ? validationFindings(investigation) : []),
    [checking, investigation],
  );
  const findings = useMemo(
    () => validationResults.filter((finding) => finding.severity !== "warning"),
    [validationResults],
  );
  const warnings = useMemo(
    () => validationResults.filter((finding) => finding.severity === "warning"),
    [validationResults],
  );
  const calculations = useMemo(() => investigation ? getEpidemiology(investigation) : null, [investigation]);
  const compartments = useMemo(() => investigation ? getPopulationCompartments(investigation) : null, [investigation]);
  const recommendations = useMemo(() => investigation ? generateRecommendations(investigation) : null, [investigation]);
  const parameterStates = useMemo(
    () => resolveEpidemiologyParameters(investigation?.fields ?? {}),
    [investigation?.fields],
  );

  // Mode "lanjutkan draft": data awal sudah dikirim server (tanpa fetch API terpisah).
  useEffect(() => {
    const storedDraft = readSessionDraft(hydrationDraftKey);
    // Hydrate browser-only draft state after the initial server render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSessionDraftError(storedDraft.error ?? null);
    if (!existingId) {
      if (storedDraft.draft) {
        setInvestigation(syncPopulationHealthy(normalizeLegacyDates(storedDraft.draft.investigation)));
        setActiveStep(storedDraft.draft.activeStep);
      } else {
        setInvestigation(createInvestigation());
        setActiveStep(0);
      }
      setReadyDraftKey(hydrationDraftKey);
      return;
    }

    const serverInvestigation = initialInvestigation
      ? syncPopulationHealthy(syncVaccinationCoverage(normalizeLegacyDates(initialInvestigation)))
      : null;
    const stored = storedDraft.draft && storedDraft.draft.investigation.id === existingId
      ? storedDraft.draft
      : null;
    const storedTime = stored ? Date.parse(stored.investigation.updatedAt) || 0 : -1;
    const serverTime = serverInvestigation ? Date.parse(serverInvestigation.updatedAt) || 0 : -1;

    // Data server yang lebih baru (mis. setelah simpan dari perangkat/tab lain)
    // menang atas draft sessionStorage yang lebih lama.
    if (serverInvestigation && (!stored || serverTime > storedTime)) {
      setInvestigation(serverInvestigation);
      setActiveStep(0);
      setReadyDraftKey(hydrationDraftKey);
      return;
    }

    if (stored) {
      setInvestigation(syncPopulationHealthy(normalizeLegacyDates(stored.investigation)));
      setActiveStep(stored.activeStep);
      setReadyDraftKey(hydrationDraftKey);
      return;
    }

    setInvestigation(null);
    setReadyDraftKey(hydrationDraftKey);
  }, [existingId, hydrationDraftKey, initialInvestigation]);

  // Tautan dalam dari menu Analitik/validasi, mis. ?section=D atau ?section=lampiran.
  const deepLinkApplied = useRef(false);
  useEffect(() => {
    if (deepLinkApplied.current || !sectionParam) return;
    if (!investigation || readyDraftKey !== sessionDraftKey) return;
    const wanted = sectionParam.trim().toLowerCase().replace(/^bagian[\s_-]*/, "");
    const index = formSections.findIndex((section) => section.id.toLowerCase() === wanted);
    if (index < 0) return;
    deepLinkApplied.current = true;
    // Terapkan bagian yang dituju setelah draft selesai dimuat.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveStep(index);
  }, [investigation, readyDraftKey, sectionParam, sessionDraftKey]);

  useEffect(() => {
    if (!investigation || readyDraftKey !== sessionDraftKey) return;
    try {
      window.sessionStorage.setItem(sessionDraftKey, JSON.stringify({ investigation, activeStep }));
      // Keep the visible storage status in sync with the successful write.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSessionDraftError(null);
    } catch (err) {
      setSessionDraftError(err instanceof Error
        ? `Draft otomatis gagal disimpan: ${err.message}`
        : "Draft otomatis gagal disimpan di browser.");
    }
  }, [activeStep, investigation, readyDraftKey, sessionDraftKey]);

  // Gulir dan fokuskan field/tabel yang dipilih dari daftar temuan validasi.
  useEffect(() => {
    if (!pendingTarget || pendingTarget.step !== activeStep) return;
    if (handledTarget.current === pendingTarget.token) return;
    handledTarget.current = pendingTarget.token;
    const target = document.querySelector(`[data-field-key="${pendingTarget.key}"], [data-table-key="${pendingTarget.key}"]`);
    if (!target) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    const control = target instanceof HTMLElement && target.matches("input, select, textarea")
      ? target
      : target.querySelector("input, select, textarea");
    if (control instanceof HTMLElement) control.focus({ preventScroll: true });
  }, [pendingTarget, activeStep]);

  async function persist(next: Investigation): Promise<{ ok: boolean; message?: string }> {
    if (savingRef.current) {
      return { ok: false, message: "Penyimpanan lain masih diproses. Tunggu sebentar lalu coba lagi." };
    }
    savingRef.current = true;
    const updated = { ...syncPopulationHealthy(syncVaccinationCoverage(next)), updatedAt: new Date().toISOString() };
    const isFirstSaveOfNewDraft = !currentDraftId;
    setSaving(true);
    try {
      const savedInvestigation = await apiUpsertInvestigation(updated);
      const savedState: Investigation = {
        ...updated,
        createdAt: savedInvestigation.createdAt,
        updatedAt: savedInvestigation.updatedAt,
        status: savedInvestigation.status,
        validatedAt: savedInvestigation.validatedAt,
      };
      setInvestigation((current) => current
        ? {
            ...current,
            createdAt: savedInvestigation.createdAt,
            updatedAt: savedInvestigation.updatedAt,
            status: savedInvestigation.status,
            validatedAt: savedInvestigation.validatedAt,
          }
        : savedInvestigation);
      if (isFirstSaveOfNewDraft) {
        const nextKey = `${INVESTIGATION_SESSION_DRAFT_PREFIX}${updated.id}`;
        try {
          window.sessionStorage.removeItem(hydrationDraftKey);
          window.sessionStorage.setItem(nextKey, JSON.stringify({ investigation: savedState, activeStep }));
          setSessionDraftError(null);
        } catch (err) {
          setSessionDraftError(err instanceof Error
            ? `Draft otomatis gagal disimpan: ${err.message}`
            : "Draft otomatis gagal disimpan di browser.");
        }
        setSavedDraftId(updated.id);
        setReadyDraftKey(nextKey);
        window.history.replaceState(window.history.state, "", `/investigasi/baru?id=${encodeURIComponent(updated.id)}`);
      }
      notifyInvestigationsChanged();
      setError(null);
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? `Gagal menyimpan: ${err.message}` : "Gagal menyimpan investigasi.";
      setError(message);
      return { ok: false, message };
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function showToast(tone: SaveToastTone, title: string, detail?: string, duration?: number) {
    setSaveToast((previous) => ({
      id: (previous?.id ?? 0) + 1,
      title,
      detail,
      tone,
      duration,
    }));
  }

  function changeField(key: string, value: FieldValue) {
    if (!investigation) return;
    const fields = { ...investigation.fields, [key]: value };
    const lineDateSync: Record<string, string> = {
      tgl_hewan_pertama_sakit: "tgl_sakit",
      tgl_hewan_pertama_mati: "tgl_mati_sembuh",
    };
    const column = lineDateSync[key];
    if (column) {
      const previous = typeof investigation.fields[key] === "string"
        ? String(investigation.fields[key])
        : "";
      const next = typeof value === "string" ? value : "";
      const currentRows = investigation.tables.line_listing;
      const lineListing = currentRows
        ? syncLineListingDate(currentRows, column, previous, next)
        : currentRows;
      if (lineListing && lineListing !== currentRows) {
        setInvestigation({
          ...investigation,
          fields,
          tables: { ...investigation.tables, line_listing: lineListing },
        });
        setError(null);
        return;
      }
    }
    let next: Investigation = { ...investigation, fields };
    if (key === "id_hewan_pertama_sakit") next = syncAnimalIdTables(next);
    setInvestigation(next);
    setError(null);
  }

  function changeLocation(values: Partial<LocationValues>) {
    if (!investigation) return;
    const fields = { ...investigation.fields, ...values };
    let next: Investigation = { ...investigation, fields };
    if (typeof values.desa === "string") {
      const previous = typeof investigation.fields.desa === "string" ? investigation.fields.desa : "";
      const rows = investigation.tables.line_listing;
      if (rows) {
        const synced = syncLineListingVillage(rows, previous, values.desa);
        if (synced !== rows) {
          next = { ...next, tables: { ...next.tables, line_listing: synced } };
        }
      }
    }
    setInvestigation(next);
    setError(null);
  }

  function changeTable(key: string, rows: FormRow[]) {
    if (!investigation) return;
    const tables = { ...investigation.tables, [key]: rows };
    const fields = { ...investigation.fields };
    // ID hewan pertama sakit terisi dari baris pertama line listing, tanpa menimpa isian manual.
    if (key === "line_listing" && !String(fields.id_hewan_pertama_sakit ?? "").trim()) {
      const firstRow = rows.find((row) => String(row.id_hewan ?? "").trim());
      const firstId = String(firstRow?.id_hewan ?? "").trim();
      if (firstId) fields.id_hewan_pertama_sakit = firstId;
    }
    let next = syncPopulationHealthy(syncVaccinationCoverage({ ...investigation, fields, tables }));
    if (key === "line_listing") next = syncAnimalIdTables(next);
    setInvestigation(next);
    setError(null);
  }

  function goToIssue(finding: ValidationIssue) {
    setActiveStep(finding.sectionIndex);
    const key = finding.fieldKey ?? finding.tableKey;
    if (key) {
      targetSequence.current += 1;
      setPendingTarget({ key, step: finding.sectionIndex, token: targetSequence.current });
    }
  }

  // Pindah bagian selalu mulai dari atas kartu formulir agar tidak mendarat di
  // tengah/bawah bagian baru saat pengguna sedang menggulir halaman.
  function goToStep(index: number) {
    const nextIndex = Math.min(Math.max(index, 0), formSections.length - 1);
    const changed = nextIndex !== activeStep;
    if (changed) setActiveStep(nextIndex);
    const scroll = () => {
      const card = formCardRef.current;
      if (!card) return;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const top = Math.max(0, card.getBoundingClientRect().top + window.scrollY - 80);
      window.scrollTo({ top, behavior: reduceMotion ? "auto" : "smooth" });
    };
    if (changed) {
      window.requestAnimationFrame(scroll);
    } else {
      scroll();
    }
  }

  async function saveDraft() {
    if (!investigation || savingRef.current) return;
    const result = await persist(investigation);
    if (!result.ok) {
      showToast("error", "Draft gagal disimpan", result.message);
      return;
    }
    showToast(
      "success",
      "Draft disimpan",
      `Formulir ${investigation.nomorFormulir} sudah tersimpan dan bisa dilanjutkan kapan saja.`,
    );
  }

  async function validateReport() {
    if (!investigation || saving || validating) return;
    setChecking(true);
    setError(null);
    const problems = validationFindings(investigation).filter((finding) => finding.severity !== "warning");
    if (problems.length) {
      showToast(
        "error",
        "Belum dapat divalidasi",
        `${problems.length} temuan perlu diperbaiki. Formulir diarahkan ke bagian ${issueSectionLabel(problems[0])}.`,
        4200,
      );
      goToIssue(problems[0]);
      return;
    }
    setValidating(true);
    const validated = {
      ...investigation,
      status: "validated" as const,
      validatedAt: new Date().toISOString(),
    };
    const result = await persist(validated);
    if (!result.ok) {
      setValidating(false);
      showToast("error", "Validasi gagal disimpan", result.message, 4200);
      return;
    }
    showToast(
      "success",
      "Laporan berhasil divalidasi",
      `Formulir ${validated.nomorFormulir} sudah disahkan. Membuka ringkasan investigasi...`,
      2200,
    );
    redirectTimer.current = window.setTimeout(() => {
      router.push(`/investigasi/${validated.id}?validated=1`);
    }, 1200);
  }

  if (!investigation || !currentSection) {
    if (currentDraftId && readyDraftKey === sessionDraftKey) {
      return (
        <div className="empty-state panel">
          <h3>Draft tidak dapat dimuat</h3>
          <p>{error ?? "Investigasi tidak ditemukan atau sudah dihapus."}</p>
          <Link href="/investigasi" className="button button-secondary button-small"><ArrowLeft size={13} /> Kembali ke daftar</Link>
        </div>
      );
    }
    return <div className="chart-empty">Memuat formulir...</div>;
  }
  const totals = getTotals(investigation);
  const flaggedFields = new Set(findings.flatMap((finding) => finding.fieldKey ? [finding.fieldKey] : []));
  const flaggedTables = new Set(findings.flatMap((finding) => finding.tableKey ? [finding.tableKey] : []));
  const issuesBySection = new Map<string, number>();
  for (const finding of findings) {
    issuesBySection.set(finding.sectionId, (issuesBySection.get(finding.sectionId) ?? 0) + 1);
  }
  const requiredDefinitions = formSections.flatMap((section) => section.fields)
    .filter((definition) => definition.required && isFieldVisible(definition, investigation.fields));
  const requiredDone = requiredDefinitions
    .filter((definition) => {
      const value = investigation.fields[definition.key];
      return Array.isArray(value) ? value.length > 0 : Boolean(value);
    }).length;
  const requiredTotal = requiredDefinitions.length;
  const zoonosisCase = isZoonosisCase(investigation);
  const zoonosisSkipped = currentSection.id === "K" && !zoonosisCase;
  const populationSpecies = getPopulationSpecies(investigation);
  const animalIds = getAnimalIds(investigation);

  return (
    <div className="investigation-page">
      <div className="page-heading anim-rise" style={{ "--d": "0ms" } as React.CSSProperties}>
        <div>
          <div className="eyebrow"><span className="live-dot" aria-hidden="true" />Formulir digital · A–N</div>
          <h1>{currentDraftId ? "Lanjutkan investigasi" : "Investigasi baru"}</h1>
          <p>Nomor formulir <strong>{investigation.nomorFormulir}</strong> · Simpan sebagai draft kapan saja dan lanjutkan nanti.</p>
          <div className="record-meta">
            <Clock3 size={12} />
            <span>Diinput {formatRecordTime(investigation.createdAt)}</span>
            <span className="record-meta-sep" aria-hidden="true">·</span>
            <span>Terakhir diperbarui {formatRecordTime(investigation.updatedAt)}</span>
          </div>
        </div>
        <div className="heading-actions">
          <button className="button button-secondary" onClick={saveDraft} disabled={saving}><Save size={14} />{saving ? "Menyimpan..." : "Simpan draft"}</button>
        </div>
      </div>

      {sessionDraftError && (
        <div className="notice warning" role="alert" style={{ marginBottom: 15 }}>
          <CheckCircle2 size={15} />
          <div>{sessionDraftError}</div>
        </div>
      )}

      <div className="notice anim-rise investigation-checklist" style={{ marginBottom: 15, "--d": "60ms" } as React.CSSProperties}>
        <CheckCircle2 size={15} />
        <div>Checklist wajib terisi <strong>{requiredDone} dari {requiredTotal}</strong>. Validasi akhir juga memeriksa populasi, konsistensi jumlah, tanggal, tanda klinis, tindakan, dan pengesahan ketua tim.</div>
      </div>

      <div className="form-layout">
        <aside className="form-progress anim-rise" style={{ "--d": "120ms" } as React.CSSProperties} aria-label="Bagian formulir">
          <div className="progress-head">
            <div>
              <div className="progress-title">Bagian formulir</div>
              <strong>{activeStep + 1} dari {formSections.length}</strong>
            </div>
            <span className="progress-percent">{Math.round(((activeStep + 1) / formSections.length) * 100)}%</span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <span style={{ width: `${((activeStep + 1) / formSections.length) * 100}%` }} />
          </div>
          <div className="progress-steps">
            {formSections.map((section, index) => (
              <button
                key={section.id}
                className={`step-link ${index === activeStep ? "active" : ""} ${index < activeStep ? "done" : ""}`}
                onClick={() => goToStep(index)}
              >
                <span className="step-number">{index < activeStep ? <Check size={12} /> : index + 1}</span>
                <span>{section.id === "lampiran" ? "Lampiran & parameter" : `${section.id}. ${section.title}`}</span>
                {issuesBySection.has(section.id) && (
                  <span className="step-issue" title={`${issuesBySection.get(section.id)} temuan validasi`}>{issuesBySection.get(section.id)}</span>
                )}
                {section.id === "K" && !zoonosisCase && (
                  <span className="step-skip" title="Bagian zoonosis dilewati">Dilewati</span>
                )}
                {index < activeStep && !issuesBySection.has(section.id) && !(section.id === "K" && !zoonosisCase) && <Check size={12} className="step-done" />}
              </button>
            ))}
          </div>
        </aside>

        <section ref={formCardRef} className="form-card anim-rise" style={{ "--d": "180ms" } as React.CSSProperties}>
          <div className="form-card-header">
            <div className="form-card-heading">
              <span className="form-card-icon"><ClipboardList size={18} /></span>
              <div>
                <h2>{currentSection.id === "lampiran" ? currentSection.title : `Bagian ${currentSection.id} · ${currentSection.title}`}</h2>
                <p>{currentSection.subtitle}</p>
              </div>
            </div>
            <span className="step-indicator">{activeStep + 1} / {formSections.length}</span>
          </div>
          <div className="form-body">
            <div className="form-step-pane" key={activeStep}>
            {currentSection.id === "D" && (
              <div className="d-overview">
                <section className="d-card d-summary-card" aria-label="Ringkasan indikator epidemiologi otomatis">
                  <div className="d-card-head">
                    <span className="d-card-icon d-tone-indigo" aria-hidden="true"><Activity size={16} /></span>
                    <div className="d-card-title">
                      <span className="d-card-kicker">Ringkasan otomatis</span>
                      <h3>Indikator epidemiologi</h3>
                    </div>
                    <span className="d-chip">Dari tabel di bawah</span>
                  </div>
                  <div className="d-metric-grid">
                    <DMetric
                      label="Morbiditas"
                      value={formatPercent(totals.morbidity)}
                      caption={totals.morbidity === null ? totals.morbidityReason ?? "Penyebut kosong atau 0." : "sakit ÷ populasi berisiko"}
                      icon={<TrendingUp />}
                      tone="indigo"
                    />
                    <DMetric
                      label="Mortalitas"
                      value={formatPercent(totals.mortality)}
                      caption={totals.mortality === null ? totals.mortalityReason ?? "Penyebut kosong atau 0." : "mati ÷ populasi berisiko"}
                      icon={<Activity />}
                      tone="amber"
                    />
                    <DMetric
                      label="CFR"
                      value={formatPercent(totals.cfr)}
                      caption={totals.cfr === null ? totals.cfrReason ?? "Belum ada hewan sakit." : "mati ÷ sakit"}
                      icon={<ShieldAlert />}
                      tone="red"
                    />
                    <DMetric
                      label="Estimasi R₀"
                      value={calculations?.r0 === null || calculations === null
                        ? "—"
                        : calculations.r0.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      caption={calculations?.r0 === null
                        ? calculations.r0Reason ?? "Belum dapat dihitung."
                        : calculations?.r0UsesDefault
                          ? DEFAULT_PARAMETER_NOTE
                          : "kontak × transmisi × periode infeksius"}
                      icon={<ChartSpline />}
                      tone="teal"
                    />
                  </div>
                  {(totals.morbidity === null || totals.mortality === null || totals.cfr === null || calculations?.r0 === null) && (
                    <p className="d-note">
                      Tanda &ldquo;—&rdquo; berarti angka belum dapat dihitung karena penyebut kosong/0 atau data belum lengkap;
                      nilai tersebut tidak ditampilkan sebagai 0%.
                    </p>
                  )}
                </section>
                {compartments && (
                  <section className="d-card d-compartment-card" aria-label="Total kompartemen dari tabel populasi per spesies">
                    <div className="d-card-head">
                      <span className="d-card-icon d-tone-teal" aria-hidden="true"><Layers size={16} /></span>
                      <div className="d-card-title">
                        <span className="d-card-kicker">Kompartemen populasi</span>
                        <h3>Total dari tabel Populasi per spesies</h3>
                      </div>
                      <span className="d-chip">Otomatis</span>
                    </div>
                    <div className="d-stat-grid" role="group" aria-label="Total kompartemen dari tabel populasi per spesies">
                      <CompartmentItem label="Populasi berisiko" value={compartments.population} tone="indigo" primary />
                      <CompartmentItem label="Rentan (S₀)" value={compartments.susceptible} tone="slate" />
                      <CompartmentItem label="Sakit aktif (I₀)" value={compartments.activeSick} tone="amber" />
                      <CompartmentItem label="Mati" value={compartments.dead} tone="red" />
                      <CompartmentItem label="Dipotong paksa" value={compartments.culled} tone="rose" />
                      <CompartmentItem label="Sembuh" value={compartments.recovered} tone="teal" />
                      <CompartmentItem label="Sehat saat ini" value={compartments.healthy} tone="sky" />
                    </div>
                    <p className="d-note">
                      <b>Rentan</b> = populasi berisiko − sakit aktif − (mati + dipotong paksa + sembuh). <b>Sembuh</b> dihitung
                      dari baris line listing berstatus sembuh. Kurva harian tetap memerlukan Tanggal sakit di Line listing.
                    </p>
                  </section>
                )}
              </div>
            )}
            {currentSection.id === "lampiran" && (
              <>
                <div className="notice warning" style={{ marginBottom: 17 }}>
                  <CheckCircle2 size={15} />
                  <div>
                    R₀ dan proyeksi SIR merupakan estimasi sederhana berbasis parameter input, bukan diagnosis atau peramalan resmi.
                    Interpretasikan bersama bukti lapangan dan hasil laboratorium. Parameter penularan yang tampil dengan tanda
                    &ldquo;{DEFAULT_PARAMETER_NOTE}&rdquo; memakai nilai bawaan formulir sampai diverifikasi petugas.
                  </div>
                </div>
              </>
            )}
            {currentSection.id === "K" && (
              <ZoonosisGate
                enabled={zoonosisCase}
                onChange={(enabled) => changeField("zoonosis_terkait", enabled)}
              />
            )}
            <div className={currentSection.id === "D" ? "d-card d-fields-card" : undefined}>
              {currentSection.id === "D" && (
                <div className="d-card-head">
                  <span className="d-card-icon d-tone-indigo" aria-hidden="true"><CalendarRange size={16} /></span>
                  <div className="d-card-title">
                    <span className="d-card-kicker">Kronologi kasus</span>
                    <h3>Tanggal acuan &amp; pola penyebaran</h3>
                  </div>
                </div>
              )}
              <div className="field-grid">
              {currentSection.fields
                .filter((definition) => !(currentSection.id === "K" && definition.key === "zoonosis_terkait"))
                .filter(() => !zoonosisSkipped)
                .filter((definition) => isFieldVisible(definition, investigation.fields))
                .filter((definition) => !["kabupaten", "kecamatan", "desa"].includes(definition.key))
                .map((definition) => definition.key === "provinsi" ? (
                  <LocationFields
                    key="lokasi-administratif"
                    values={{
                      provinsi: String(investigation.fields.provinsi ?? ""),
                      kabupaten: String(investigation.fields.kabupaten ?? ""),
                      kecamatan: String(investigation.fields.kecamatan ?? ""),
                      desa: String(investigation.fields.desa ?? ""),
                    }}
                    invalidFields={flaggedFields}
                    onChange={changeLocation}
                  />
                ) : (() => {
                  const paramKey = definition.key in PARAMETER_LABELS ? (definition.key as ParameterKey) : null;
                  const paramState = paramKey ? parameterStateFor(parameterStates, paramKey) : null;
                  return (
                    <FormField
                      key={definition.key}
                      definition={definition}
                      value={investigation.fields[definition.key]}
                      invalid={flaggedFields.has(definition.key)}
                      note={paramState?.isDefault ? DEFAULT_PARAMETER_NOTE : undefined}
                      onChange={(value) => changeField(definition.key, value)}
                    />
                  );
                })())}
              </div>
            </div>
            {(currentSection.tables ?? []).map((table) => (
              <RepeatableTable
                key={table.key}
                table={table}
                rows={investigation.tables[table.key] ?? []}
                invalid={flaggedTables.has(table.key)}
                framed={currentSection.id === "D"}
                onChange={(rows) => changeTable(table.key, rows)}
                populationSpecies={populationSpecies}
                animalIds={animalIds}
                firstSickDate={typeof investigation.fields.tgl_hewan_pertama_sakit === "string"
                  ? investigation.fields.tgl_hewan_pertama_sakit
                  : ""}
                firstDeadDate={typeof investigation.fields.tgl_hewan_pertama_mati === "string"
                  ? investigation.fields.tgl_hewan_pertama_mati
                  : ""}
                village={typeof investigation.fields.desa === "string" ? investigation.fields.desa : ""}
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
            {currentSection.id === "N" && (
              <p className="field-hint" style={{ marginTop: 12 }}>Tombol validasi akan aktif setelah seluruh field wajib dan checklist pengesahan terpenuhi.</p>
            )}
            </div>
          </div>
          {warnings.length > 0 && (
            <div className="notice warning" role="status" style={{ margin: "0 24px 16px" }}>
              <CheckCircle2 size={15} />
              <div>
                <strong>Peringatan (tidak menghalangi validasi)</strong>
                <ul className="validation-list">
                  {warnings.map((warning, index) => (
                    <li key={`${warning.message}-${index}`}>
                      <button type="button" className="validation-jump" onClick={() => goToIssue(warning)}>
                        <span className="validation-jump-text">{warning.message}</span>
                        <span className="validation-jump-target">{issueSectionLabel(warning)} <ArrowRight size={11} /></span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {findings.length > 0 && (
            <div className="inline-error" role="alert">
              <strong>Belum dapat divalidasi. Periksa {findings.length} hal berikut:</strong>
              <p className="inline-error-hint">Klik salah satu temuan untuk langsung membuka bagian formulir yang perlu diperbaiki.</p>
              <ul className="validation-list">
                {findings.slice(0, 12).map((finding, index) => (
                  <li key={`${finding.message}-${index}`}>
                    <button type="button" className="validation-jump" onClick={() => goToIssue(finding)}>
                      <span className="validation-jump-text">{finding.message}</span>
                      <span className="validation-jump-target">{issueSectionLabel(finding)} <ArrowRight size={11} /></span>
                    </button>
                  </li>
                ))}
              </ul>
              {findings.length > 12 && (
                <div className="validation-more">
                  Dan {findings.length - 12} temuan lainnya.
                  <button type="button" className="validation-jump-link" onClick={() => goToIssue(findings[0])}>Buka temuan pertama</button>
                </div>
              )}
            </div>
          )}
          {error && (
            <div className="inline-error" role="alert"><strong>{error}</strong></div>
          )}
          <div className="form-footer">
            <button className="button button-secondary" onClick={() => activeStep > 0 ? goToStep(activeStep - 1) : router.push("/investigasi")}><ArrowLeft size={14} /> Sebelumnya</button>
            <div className="form-footer-right">
              <button className="button button-secondary" onClick={saveDraft} disabled={saving}><Save size={14} /> {saving ? "Menyimpan..." : "Simpan draft"}</button>
              {activeStep < formSections.length - 1 ? (
                <button className="button button-primary" onClick={() => goToStep(activeStep + 1)}>Berikutnya <ArrowRight size={14} /></button>
              ) : (
                <button className="button button-primary" onClick={validateReport} disabled={saving || validating}><CheckCircle2 size={14} /> {validating ? "Memvalidasi..." : "Validasi & sahkan"}</button>
              )}
            </div>
          </div>
        </section>
      </div>
      <SaveToast toast={saveToast} onClose={() => setSaveToast(null)} />
    </div>
  );
}

type RegionOption = { code: string; name: string };
type RegionLevel = "provinces" | "regencies" | "districts" | "villages";
type LocationValues = { provinsi: string; kabupaten: string; kecamatan: string; desa: string };
type RegionResult = { parentCode: string | null; options: RegionOption[]; error?: string };

async function fetchRegionOptions(level: RegionLevel, parentCode?: string, signal?: AbortSignal): Promise<RegionOption[]> {
  const params = new URLSearchParams({ level });
  if (parentCode) params.set("parentCode", parentCode);
  const response = await fetch(`/api/regions?${params.toString()}`, { signal });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
      ? payload.error
      : "Gagal memuat data wilayah.";
    throw new Error(message);
  }
  if (!payload || typeof payload !== "object" || !("data" in payload) || !Array.isArray(payload.data)) {
    throw new Error("Format data wilayah tidak valid.");
  }
  return payload.data.filter((option): option is RegionOption =>
    Boolean(option)
    && typeof option === "object"
    && "code" in option
    && typeof option.code === "string"
    && "name" in option
    && typeof option.name === "string",
  );
}

function LocationFields({
  values,
  invalidFields,
  onChange,
}: {
  values: LocationValues;
  invalidFields: Set<string>;
  onChange: (values: Partial<LocationValues>) => void;
}) {
  const [provinceResult, setProvinceResult] = useState<RegionResult | null>(null);
  const [regencyResult, setRegencyResult] = useState<RegionResult | null>(null);
  const [districtResult, setDistrictResult] = useState<RegionResult | null>(null);
  const [villageResult, setVillageResult] = useState<RegionResult | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const provinces = provinceResult?.options ?? [];
  const provinceCode = provinces.find((option) => option.name === values.provinsi)?.code;
  const regencies = provinceCode && regencyResult?.parentCode === provinceCode ? regencyResult.options : [];
  const regencyCode = regencies.find((option) => option.name === values.kabupaten)?.code;
  const districts = regencyCode && districtResult?.parentCode === regencyCode
    ? districtResult.options
    : [];
  const districtCode = districts.find((option) => option.name === values.kecamatan)?.code;
  const villages = districtCode && villageResult?.parentCode === districtCode
    ? villageResult.options
    : [];

  useEffect(() => {
    const controller = new AbortController();
    fetchRegionOptions("provinces", undefined, controller.signal)
      .then((options) => setProvinceResult({ parentCode: null, options }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setProvinceResult({
            parentCode: null,
            options: [],
            error: error instanceof Error ? error.message : "Gagal memuat provinsi.",
          });
        }
      });
    return () => controller.abort();
  }, [retryKey]);

  useEffect(() => {
    if (!provinceCode) return;
    const controller = new AbortController();
    fetchRegionOptions("regencies", provinceCode, controller.signal)
      .then((options) => setRegencyResult({ parentCode: provinceCode, options }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setRegencyResult({
            parentCode: provinceCode,
            options: [],
            error: error instanceof Error ? error.message : "Gagal memuat kabupaten/kota.",
          });
        }
      });
    return () => controller.abort();
  }, [provinceCode, retryKey]);

  useEffect(() => {
    if (!regencyCode) return;
    const controller = new AbortController();
    fetchRegionOptions("districts", regencyCode, controller.signal)
      .then((options) => setDistrictResult({ parentCode: regencyCode, options }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setDistrictResult({
            parentCode: regencyCode,
            options: [],
            error: error instanceof Error ? error.message : "Gagal memuat kecamatan.",
          });
        }
      });
    return () => controller.abort();
  }, [regencyCode, retryKey]);

  useEffect(() => {
    if (!districtCode) return;
    const controller = new AbortController();
    fetchRegionOptions("villages", districtCode, controller.signal)
      .then((options) => setVillageResult({ parentCode: districtCode, options }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setVillageResult({
            parentCode: districtCode,
            options: [],
            error: error instanceof Error ? error.message : "Gagal memuat desa/kelurahan.",
          });
        }
      });
    return () => controller.abort();
  }, [districtCode, retryKey]);

  function retryRegions() {
    setProvinceResult(null);
    setRegencyResult(null);
    setDistrictResult(null);
    setVillageResult(null);
    setRetryKey((key) => key + 1);
  }

  return (
    <>
      <RegionDropdown
        fieldKey="provinsi"
        label="Provinsi"
        value={values.provinsi}
        options={provinces}
        required
        invalid={invalidFields.has("provinsi")}
        loading={!provinceResult}
        error={provinceResult?.error ?? null}
        onRetry={retryRegions}
        onChange={(name) => onChange({ provinsi: name, kabupaten: "", kecamatan: "", desa: "" })}
      />
      <RegionDropdown
        fieldKey="kabupaten"
        label="Kabupaten/Kota"
        value={values.kabupaten}
        options={regencies}
        required
        disabled={!provinceCode}
        loading={Boolean(provinceCode) && regencyResult?.parentCode !== provinceCode}
        invalid={invalidFields.has("kabupaten")}
        error={provinceCode && regencyResult?.parentCode === provinceCode ? regencyResult?.error ?? null : null}
        onRetry={retryRegions}
        onChange={(name) => onChange({ kabupaten: name, kecamatan: "", desa: "" })}
      />
      <RegionDropdown
        fieldKey="kecamatan"
        label="Kecamatan"
        value={values.kecamatan}
        options={districts}
        required
        disabled={!regencyCode}
        loading={Boolean(regencyCode) && districtResult?.parentCode !== regencyCode}
        invalid={invalidFields.has("kecamatan")}
        error={regencyCode && districtResult?.parentCode === regencyCode ? districtResult?.error ?? null : null}
        onRetry={retryRegions}
        onChange={(name) => onChange({ kecamatan: name, desa: "" })}
      />
      <RegionDropdown
        fieldKey="desa"
        label="Desa/Kelurahan"
        value={values.desa}
        options={villages}
        required
        disabled={!districtCode}
        loading={Boolean(districtCode) && villageResult?.parentCode !== districtCode}
        invalid={invalidFields.has("desa")}
        error={districtCode && villageResult?.parentCode === districtCode ? villageResult?.error ?? null : null}
        onRetry={retryRegions}
        onChange={(name) => onChange({ desa: name })}
      />
    </>
  );
}

function RegionDropdown({
  fieldKey,
  label,
  value,
  options,
  required,
  disabled = false,
  loading,
  invalid,
  error,
  onRetry,
  onChange,
}: {
  fieldKey: keyof LocationValues;
  label: string;
  value: string;
  options: RegionOption[];
  required: boolean;
  disabled?: boolean;
  loading: boolean;
  invalid: boolean;
  error: string | null;
  onRetry: () => void;
  onChange: (value: string) => void;
}) {
  const id = `field-${fieldKey}`;
  const placeholder = loading ? "Memuat pilihan..." : disabled ? "Pilih wilayah sebelumnya" : "Pilih...";
  return (
    <div className={`field ${invalid ? "field-invalid" : ""}`} data-field-key={fieldKey}>
      <label className="field-label" htmlFor={id}>{label}{required && <span className="required-mark">*</span>}</label>
      <select
        id={id}
        className="form-select"
        value={value}
        disabled={disabled || loading || Boolean(error)}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{placeholder}</option>
        {value && !options.some((option) => option.name === value) && (
          <option value={value}>{value} (data tersimpan)</option>
        )}
        {options.map((option) => <option key={option.code} value={option.name}>{option.name}</option>)}
      </select>
      {error && (
        <span className="field-hint" role="alert">
          {error}{" "}
          <button type="button" className="validation-jump-link" onClick={onRetry}>Coba lagi</button>
        </span>
      )}
    </div>
  );
}

function parameterStateFor(states: ReturnType<typeof resolveEpidemiologyParameters>, key: ParameterKey): ParameterState {
  switch (key) {
    case "inkubasi_min_hari":
      return states.incubationMin;
    case "inkubasi_max_hari":
      return states.incubationMax;
    case "infectious_period_hari":
      return states.infectiousPeriod;
    case "contact_rate":
      return states.contactRate;
    case "prob_transmisi":
      return states.transmission;
  }
}

type DAccentTone = "indigo" | "amber" | "red" | "teal" | "slate" | "rose" | "sky";

function CompartmentItem({
  label,
  value,
  tone = "slate",
  primary = false,
}: {
  label: string;
  value: number;
  tone?: DAccentTone;
  primary?: boolean;
}) {
  return (
    <div className={`d-stat d-tone-${tone}${primary ? " d-stat-primary" : ""}`}>
      <span className="d-stat-label">{label}</span>
      <div className="d-stat-value-row">
        <strong>{value.toLocaleString("id-ID")}</strong>
        <small>ekor</small>
      </div>
    </div>
  );
}

function DMetric({
  label,
  value,
  caption,
  icon,
  tone,
}: {
  label: string;
  value: string;
  caption?: string;
  icon: React.ReactNode;
  tone: DAccentTone;
}) {
  return (
    <div className={`d-metric d-tone-${tone}`} title={caption}>
      <div className="d-metric-top">
        <span className="d-metric-label">{label}</span>
        <span className="d-metric-icon" aria-hidden="true">{icon}</span>
      </div>
      <strong className="d-metric-value">{value}</strong>
      {caption && <small className="d-metric-caption">{caption}</small>}
    </div>
  );
}

function issueSectionLabel(finding: ValidationIssue) {
  const section = formSections.find((item) => item.id === finding.sectionId);
  if (!section) return "Formulir";
  return section.id === "lampiran" ? "Lampiran & parameter" : `Bagian ${section.id} · ${section.title}`;
}

function ZoonosisGate({ enabled, onChange }: { enabled: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className={`zoonosis-gate${enabled ? " is-on" : ""}`} data-field-key="zoonosis_terkait">
      <label className="zoonosis-gate-label">
        <input
          type="checkbox"
          className="zoonosis-gate-input"
          checked={enabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="zoonosis-gate-copy">
          <strong>Kasus ini termasuk zoonosis</strong>
          <small>
            {enabled
              ? "Lanjutkan mengisi data paparan manusia dan tindak lanjut kesehatan masyarakat di bawah."
              : "Tidak termasuk zoonosis? Bagian ini boleh dilewati tanpa mengisi data di bawah."}
          </small>
        </span>
        <span className={`zoonosis-gate-state${enabled ? " is-on" : ""}`}>
          {enabled ? <><Check size={10} /> Diisi</> : "Dilewati"}
        </span>
      </label>
      {!enabled && (
        <p className="zoonosis-gate-note">
          Centang bila penyakit berpotensi menular ke manusia (mis. rabies, antraks, brucellosis). Data yang pernah diisi tetap tersimpan, tetapi tidak ditampilkan pada laporan selama bagian ini dilewati.
        </p>
      )}
    </div>
  );
}

function FormField({
  definition,
  value,
  invalid,
  note,
  onChange,
}: {
  definition: FieldDefinition;
  value: FieldValue | undefined;
  invalid?: boolean;
  note?: string;
  onChange: (value: FieldValue) => void;
}) {
  const type = definition.type ?? "text";
  const id = `field-${definition.key}`;
  const fullWidth = definition.fullWidth || type === "multiselect" || type === "list" || type === "textarea" || type === "file";
  const fieldClass = (extra = "") => `field ${extra} ${fullWidth ? "field-full" : ""} ${invalid ? "field-invalid" : ""}`.trim();
  if (type === "list") {
    const entries = Array.isArray(value)
      ? value.map((item) => String(item))
      : typeof value === "string" && value
        ? [value]
        : [];
    const rows = entries.length ? entries : [""];
    const labelText = definition.placeholder ?? definition.label;
    return (
      <div className={fieldClass()} data-field-key={definition.key}>
        <label className="field-label" htmlFor={id}>{definition.label}{definition.required && <span className="required-mark">*</span>}</label>
        <div className="list-rows">
          {rows.map((entry, index) => (
            <div className="list-row" key={index}>
              <input
                id={index === 0 ? id : `${id}-${index + 1}`}
                className="form-input"
                type="text"
                value={entry}
                onChange={(event) => {
                  const nextRows = [...rows];
                  nextRows[index] = event.target.value;
                  onChange(nextRows);
                }}
                placeholder={rows.length > 1 ? `${labelText} ${index + 1}` : labelText}
              />
              {rows.length > 1 && (
                <button
                  type="button"
                  className="row-remove"
                  aria-label={`Hapus ${labelText} ${index + 1}`}
                  onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
        <button type="button" className="button button-secondary button-small list-add" onClick={() => onChange([...rows, ""])}>
          <Plus size={12} /> {definition.addLabel ?? "Tambah"}
        </button>
      </div>
    );
  }
  if (type === "multiselect") {
    const selected = Array.isArray(value) ? value : [];
    return (
      <div className={fieldClass("field-full")} data-field-key={definition.key}>
        <label className="field-label" htmlFor={id}>{definition.label}{definition.required && <span className="required-mark">*</span>}</label>
        <div className="check-grid">
          {(definition.options ?? []).map((option) => (
            <label key={option} className="check-option"><input type="checkbox" checked={selected.includes(option)} onChange={(event) => onChange(event.target.checked ? [...selected, option] : selected.filter((item) => item !== option))} />{option}</label>
          ))}
        </div>
      </div>
    );
  }
  if (type === "choice") {
    const selected = typeof value === "string" ? value : "";
    return (
      <div className={fieldClass()} data-field-key={definition.key} role="radiogroup" aria-label={definition.label}>
        <span className="field-label">{definition.label}{definition.required && <span className="required-mark">*</span>}</span>
        <div className="choice-row">
          {(definition.options ?? []).map((option) => (
            <label key={option} className="check-option">
              <input
                type="radio"
                name={id}
                value={option}
                checked={selected === option}
                onChange={() => onChange(option)}
              />
              {option}
            </label>
          ))}
        </div>
        {note && <span className="field-hint">{note}</span>}
      </div>
    );
  }
  if (type === "boolean") {
    return <div className={fieldClass()} data-field-key={definition.key}><label className="field-label">{definition.label}</label><label className="boolean-toggle"><input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />Ya</label></div>;
  }
  if (type === "file") {
    return (
      <div className={fieldClass("field-full")} data-field-key={definition.key}>
        <label className="field-label" htmlFor={id}>{definition.label}{definition.required && <span className="required-mark">*</span>}</label>
        <FilePickerField id={id} value={typeof value === "string" ? value : ""} onChange={(next) => onChange(next)} accept={definition.accept ?? ATTACHMENT_ACCEPT} maxSizeMB={definition.maxSizeMB ?? ATTACHMENT_MAX_BYTES / (1024 * 1024)} />
      </div>
    );
  }
  const control = type === "textarea"
    ? <textarea id={id} className="form-textarea" value={typeof value === "string" ? value : ""} onChange={(event) => onChange(event.target.value)} placeholder={definition.placeholder} />
    : type === "select"
      ? <select id={id} className="form-select" value={typeof value === "string" ? value : ""} onChange={(event) => onChange(event.target.value)}><option value="">Pilih...</option>{definition.options?.map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}</select>
      : type === "decimal"
        ? <input id={id} className="form-input" type="text" inputMode="decimal" value={typeof value === "string" || typeof value === "number" ? value : ""} onChange={(event) => onChange(event.target.value.replace(/,/g, "."))} placeholder={definition.placeholder} />
        : type === "date"
          ? <input id={id} className="form-input" type="date" value={typeof value === "string" ? value.slice(0, 10) : ""} onChange={(event) => onChange(event.target.value)} placeholder={definition.placeholder} />
          : <input id={id} className="form-input" type={type} min={definition.min} max={definition.max} step={definition.step} value={typeof value === "string" || typeof value === "number" ? value : ""} onChange={(event) => onChange(event.target.value)} placeholder={definition.placeholder} />;
  return (
    <div className={fieldClass()} data-field-key={definition.key}>
      <label className="field-label" htmlFor={id}>{definition.label}{definition.required && <span className="required-mark">*</span>}</label>
      {control}
      {definition.hint && <span className="field-hint">{definition.hint}</span>}
      {note && <span className="field-hint field-default-note">{note}</span>}
    </div>
  );
}

function FilePickerField({
  id,
  value,
  onChange,
  accept,
  maxSizeMB,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  accept: string;
  maxSizeMB: number;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const attachments = parseAttachments(value);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const next: Attachment[] = [...attachments];
      for (const file of Array.from(fileList)) {
        const ext = `.${(file.name.split(".").pop() ?? "").toLowerCase()}`;
        const allowedExt = new Set([".pdf", ".jpg", ".jpeg", ".png"]);
        const allowedType = new Set(["application/pdf", "image/jpeg", "image/png", "image/jpg"]);
        if (!allowedExt.has(ext) && !allowedType.has(file.type)) {
          setMessage(`"${file.name}" ditolak. Gunakan PDF, JPG, JPEG, atau PNG.`);
          continue;
        }
        if (file.size > maxSizeMB * 1024 * 1024) {
          setMessage(`"${file.name}" melebihi ${maxSizeMB} MB.`);
          continue;
        }
        const dataUrl = await readAsDataUrl(file);
        next.push({ name: file.name, type: file.type || mimeFromExt(ext), size: file.size, dataUrl });
      }
      onChange(JSON.stringify(next));
    } catch {
      setMessage("Gagal membaca file. Coba lagi.");
    } finally {
      setBusy(false);
      const input = document.getElementById(id) as HTMLInputElement | null;
      if (input) input.value = "";
    }
  }

  function removeAt(index: number) {
    const next = attachments.filter((_, i) => i !== index);
    onChange(next.length ? JSON.stringify(next) : "");
  }

  return (
    <div className="file-picker">
      <label className={`file-dropzone${busy ? " is-busy" : ""}`} htmlFor={id}>
        <input
          id={id}
          type="file"
          accept={accept}
          multiple
          className="file-dropzone-input"
          onChange={(event) => void handleFiles(event.target.files)}
          disabled={busy}
        />
        <span className="file-dropzone-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4"/><path d="m8 8 4-4 4 4"/><path d="M20 16.5v1A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-1"/></svg>
        </span>
        <span className="file-dropzone-copy">
          <strong>{busy ? "Memproses file..." : "Pilih file lampiran"}</strong>
          <span>PDF, JPG, PNG, atau JPEG · Maksimal {maxSizeMB} MB per file</span>
        </span>
        <span className="file-dropzone-cta">Pilih file</span>
      </label>

      {message && <div className="file-picker-message" role="alert">{message}</div>}

      {attachments.length > 0 && (
        <div className="file-list">
          {attachments.map((file, index) => (
            <div key={`${file.name}-${index}`} className="file-card">
              {isImageAttachment(file) ? (
                <Image className="file-card-thumb" src={file.dataUrl} alt={file.name} width={56} height={56} unoptimized />
              ) : (
                <div className="file-card-doc" aria-hidden="true">
                  <span className="file-card-ext">PDF</span>
                </div>
              )}
              <div className="file-card-meta">
                <div className="file-card-name" title={file.name}>{file.name}</div>
                <div className="file-card-size">{formatAttachmentSize(file.size)}</div>
              </div>
              <div className="file-card-actions">
                <a className="file-card-link" href={file.dataUrl} download={file.name} target="_blank" rel="noreferrer">Lihat</a>
                <button type="button" className="file-card-remove" onClick={() => removeAt(index)} aria-label={`Hapus ${file.name}`}>Hapus</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("invalid result")));
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

function mimeFromExt(ext: string): string {
  if (ext === ".pdf") return "application/pdf";
  if (ext === ".png") return "image/png";
  return "image/jpeg";
}

const tableCardMeta: Record<string, { icon: React.ReactNode; subtitle: string; tone: DAccentTone }> = {
  populasi: {
    icon: <Users size={14} />,
    subtitle: "Jumlah ternak berisiko dan kasus per spesies.",
    tone: "indigo",
  },
  kurva_epidemik: {
    icon: <ChartSpline size={14} />,
    subtitle: "Cukup tanggal mulai sakit dan jumlah hewan sakit (kasus baru) per hari.",
    tone: "teal",
  },
  line_listing: {
    icon: <ClipboardList size={14} />,
    subtitle: "Data per ekor untuk analitik lanjutan dan pelacakan kontak.",
    tone: "amber",
  },
};

function RepeatableTable({
  table,
  rows,
  invalid,
  framed,
  onChange,
  populationSpecies,
  animalIds,
  firstSickDate,
  firstDeadDate,
  village,
}: {
  table: TableDefinition;
  rows: FormRow[];
  invalid?: boolean;
  framed?: boolean;
  onChange: (rows: FormRow[]) => void;
  populationSpecies: string[];
  animalIds: string[];
  firstSickDate: string;
  firstDeadDate: string;
  village: string;
}) {
  const meta = framed ? tableCardMeta[table.key] : undefined;
  const visibleColumns = table.columns.filter(
    (column) => !column.showWhenRow || rows.some((row) => row[column.showWhenRow!.key] === column.showWhenRow!.equals),
  );

  // Nilai lama/klien khusus yang belum ada di daftar opsi tetap ditampilkan
  // agar data tersimpan tidak tampak kosong atau tertimpa saat dropdown dibuka.
  function columnOptions(key: string, value: string) {
    const column = table.columns.find((item) => item.key === key);
    const list = column?.suggestionsFrom === "species"
      ? [...new Set([...populationSpecies, ...animalSpecies])]
      : column?.optionsFrom === "populationSpecies"
        ? (populationSpecies.length ? populationSpecies : animalSpecies)
        : column?.optionsFrom === "animalIds"
          ? animalIds
          : column?.options ?? column?.optionGroups?.flatMap((group) => group.options) ?? [];
    return value && !list.includes(value) ? [value, ...list] : list;
  }

  // Lebar minimum mengikuti opsi terpanjang agar teks pilihan tidak terpotong
  // atau tertimpa ikon panah pada tabel yang sempit.
  function selectMinWidth(key: string, value: string) {
    const longest = columnOptions(key, value).reduce((max, option) => Math.max(max, option.length), 0);
    return Math.min(220, Math.max(96, longest * 5.8 + 34));
  }

  function changeCell(rowIndex: number, key: string, value: string) {
    onChange(rows.map((row, index) => {
      if (index !== rowIndex) return row;
      const next = { ...row, [key]: value };
      for (const column of table.columns) {
        if (column.showWhenRow?.key === key && value !== column.showWhenRow.equals) next[column.key] = "";
      }
      return next;
    }));
  }
  function addRow() {
    const next: FormRow = Object.fromEntries(table.columns.map((column) => [column.key, ""]));
    if (table.key === "kurva_epidemik") {
      const filled = rows.filter((row) => String(row.tanggal ?? "").trim() && (Number(row.jumlah_kasus) || 0) > 0);
      const lastDate = filled[filled.length - 1]?.tanggal ?? "";
      if (lastDate) {
        const parsed = new Date(`${lastDate.slice(0, 10)}T12:00:00`);
        if (!Number.isNaN(parsed.getTime())) {
          parsed.setDate(parsed.getDate() + 1);
          next.tanggal = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
        }
      } else if (firstSickDate) {
        next.tanggal = firstSickDate;
      }
    }
    if (table.key === "line_listing") {
      if (populationSpecies.length === 1) next.spesies = populationSpecies[0];
      if (firstSickDate) next.tgl_sakit = firstSickDate;
      if (firstDeadDate) next.tgl_mati_sembuh = firstDeadDate;
      if (village) next.desa_kasus = village;
    }
    if (table.key === "timeline" || table.key === "pemeriksaan_fisik") {
      const nextId = nextUnusedAnimalId(animalIds, rows.map((row) => row.id_hewan ?? ""));
      if (nextId) next.id_hewan = nextId;
    }
    onChange([...rows, next]);
  }
  return (
    <div className={`table-section ${framed ? "d-card table-section-card" : ""} ${invalid ? "table-section-invalid" : ""}`.trim()} data-table-key={table.key}>
      {framed && meta ? (
        <div className="table-section-heading">
          <div className="table-heading">
            <span className={`d-card-icon d-tone-${meta.tone}`} aria-hidden="true">{meta.icon}</span>
            <div className="table-heading-copy">
              <h3>{table.title}</h3>
              <p className="table-heading-sub">{meta.subtitle}</p>
            </div>
          </div>
          <div className="table-heading-actions">
            {rows.length > 0 && <span className="d-chip">{rows.length} baris</span>}
            <button className="button button-secondary button-small" onClick={addRow}><Plus size={12} /> Tambah baris</button>
          </div>
        </div>
      ) : (
        <div className="table-section-heading"><h3>{table.title}</h3><button className="button button-secondary button-small" onClick={addRow}><Plus size={12} /> Tambah baris</button></div>
      )}
      {table.key === "kurva_epidemik" && (
        <details className="d-guide" role="note" aria-label="Panduan pengisian tabel kurva epidemik">
          <summary>
            <span className="d-guide-icon" aria-hidden="true"><ChartSpline size={14} /></span>
            <span className="d-guide-summary">
              <strong>Panduan pengisian kurva epidemik</strong>
              <small>Isi <b>tanggal mulai sakit</b> (onset), bukan tanggal mati/sembuh — hewan yang mati/sembuh tetap dihitung pada tanggal mulai sakitnya.</small>
            </span>
            <ChevronDown size={15} className="d-guide-chevron" aria-hidden="true" />
          </summary>
          <div className="d-guide-body">
            <div className="d-guide-rules">
              <div><span>1</span><p><b>Tanggal mulai sakit</b> — kapan gejala pertama muncul pada hewan.</p></div>
              <div><span>2</span><p><b>Jumlah hewan sakit (kasus baru)</b> — berapa ekor yang mulai sakit pada tanggal itu. Hewan yang kemudian mati atau sembuh tetap dihitung satu kali pada tanggal mulai sakitnya.</p></div>
              <div><span>3</span><p><b>Tidak perlu status per ekor</b> dan tidak perlu tanggal mati/sembuh — cukup jumlah kasus baru per tanggal mulai sakit.</p></div>
            </div>
            <div className="d-guide-example" aria-label="Contoh pengisian tabel kurva">
              <div className="d-guide-example-title">Contoh pengisian (25 kasus)</div>
              <table>
                <thead>
                  <tr><th>Tanggal mulai sakit</th><th>Jumlah hewan sakit (kasus baru)</th></tr>
                </thead>
                <tbody>
                  <tr><td>16 Des 2026</td><td>2</td></tr>
                  <tr><td>17 Des 2026</td><td>9</td></tr>
                  <tr><td>18 Des 2026</td><td>6</td></tr>
                  <tr><td>19 Des 2026</td><td>4</td></tr>
                  <tr><td>20 Des 2026</td><td>3</td></tr>
                  <tr><td>21 Des 2026</td><td>1</td></tr>
                </tbody>
              </table>
              <div className="d-guide-example-foot">
                Artinya: 2 ekor mulai sakit pada 16 Des, 9 ekor mulai sakit pada 17 Des, dan seterusnya.
              </div>
            </div>
          </div>
          <div className="d-guide-extra">
            <div className="d-guide-block">
              <div className="d-guide-block-label">Ditentukan dari</div>
              <div className="d-guide-list">
                <div className="d-guide-list-item">
                  <span className="d-guide-list-num">1</span>
                  <div><b>Kurva epidemik harian</b> (tanggal mulai sakit + jumlah hewan sakit/kasus baru) → sumber utama bila terisi; bukan tanggal mati/sembuh, tidak perlu status per ekor.</div>
                </div>
                <div className="d-guide-list-item">
                  <span className="d-guide-list-num">2</span>
                  <div><b>Tanggal sakit</b> pada Line listing → sumber cadangan bila tabel kurva harian kosong; status <b>sehat</b> tidak dihitung.</div>
                </div>
                <div className="d-guide-list-item">
                  <span className="d-guide-list-num">3</span>
                  <div><b>Tanggal pertama sakit</b> dan <b>tanggal kasus terakhir</b> → acuan kronologi dan pengisian otomatis tanggal baris baru.</div>
                </div>
              </div>
            </div>
            <div className="d-guide-block">
              <div className="d-guide-block-label">Pola yang dikenali</div>
              <div className="d-guide-patterns" aria-label="Pola kurva epidemik yang dapat terdeteksi">
                <div className="d-guide-pill d-guide-pill-point"><i aria-hidden="true" /><div><b>Point source</b><small>Satu puncak</small></div></div>
                <div className="d-guide-pill d-guide-pill-continuous"><i aria-hidden="true" /><div><b>Continuous common source</b><small>≥4 hari di ≥60% puncak</small></div></div>
                <div className="d-guide-pill d-guide-pill-propagated"><i aria-hidden="true" /><div><b>Propagated</b><small>Puncak tidak menurun</small></div></div>
                <div className="d-guide-pill d-guide-pill-intermittent"><i aria-hidden="true" /><div><b>Intermittent</b><small>Ada puncak lebih rendah</small></div></div>
              </div>
            </div>
          </div>
          <div className="d-guide-foots">
            <p>
              <b>Kapan dipakai:</b> bila tabel ini terisi, kurva dan pola di menu Analitik dihitung dari sini (mengalahkan data line listing).
              Biarkan kosong bila ingin memakai <b>Tanggal sakit</b> pada line listing.
            </p>
            <p>Ambang 20% dan 60% dari puncak adalah alat bantu, bukan baku Thrusfield.</p>
            <p>
              <b>Syarat pola otomatis:</b> minimal 5 ekor hewan kasus (sakit, mati, atau sembuh) dengan tanggal sakit
              valid di <b>formulir ini</b>. Satu formulir = satu lokasi/kejadian, jadi yang dihitung adalah 5 hewan di
              lokasi ini — bukan 5 lokasi atau 5 formulir. Investigasi tetap sah dan bisa disimpan/dinilai meski
              jumlah kasusnya kurang dari 5; hanya label polanya yang menjadi &ldquo;Data belum cukup&rdquo;.
            </p>
          </div>
        </details>
      )}
      {table.key === "kurva_epidemik" && (
        <div className="d-note-box">
          <ChartSpline size={14} aria-hidden="true" />
          <div>
            <b>Penentu kurva epidemik:</b> lengkapi <b>Tanggal sakit</b> tiap hewan; status <b>sehat</b> tidak dihitung. Kurva dan
            polanya muncul otomatis di menu Analitik. Pola otomatis butuh minimal 5 ekor hewan kasus bertanggal valid di
            formulir ini (bukan 5 lokasi); investigasi tetap sah bila kurang dari 5.
            {" "}<b>Tanggal mati/sembuh tidak wajib</b> — kurva hanya memakai tanggal sakit, jadi jika tidak sempat mencatat
            tanggal mati/sembuh tiap ekor, biarkan kosong.
          </div>
        </div>
      )}
      <div className="repeat-table">
        <table>
          <thead><tr>{visibleColumns.map((column) => <th key={column.key}>{column.label}</th>)}<th /></tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td className="table-empty" colSpan={visibleColumns.length + 1}>Belum ada data. Tambahkan baris bila diperlukan.</td></tr> : rows.map((row, rowIndex) => (
              <tr key={`${table.key}-${rowIndex}`}>
                {visibleColumns.map((column) => {
                  const showCell = !column.showWhenRow || row[column.showWhenRow.key] === column.showWhenRow.equals;
                  return (
                  <td key={column.key}>
                    {!showCell ? (
                      <span className="field-hint">—</span>
                    ) : column.computed ? (
                      <input
                        className="form-input form-input-computed"
                        type="text"
                        value={row[column.key] ?? ""}
                        readOnly
                        tabIndex={-1}
                        placeholder="Otomatis"
                        aria-label={`${column.label} (otomatis), baris ${rowIndex + 1}`}
                      />
                    ) : column.optionGroups ? (
                      <GroupedOptionPicker
                        groups={column.optionGroups}
                        value={row[column.key] ?? ""}
                        onChange={(next) => changeCell(rowIndex, column.key, next)}
                        ariaLabel={`${column.label}, baris ${rowIndex + 1}`}
                      />
                    ) : column.allowCustom || column.suggestionsFrom === "species" ? (
                      <ComboInput
                        value={row[column.key] ?? ""}
                        options={columnOptions(column.key, row[column.key] ?? "")}
                        onChange={(next) => changeCell(rowIndex, column.key, next)}
                        ariaLabel={`${column.label}, baris ${rowIndex + 1}`}
                        minWidth={selectMinWidth(column.key, row[column.key] ?? "")}
                      />
                    ) : column.type === "select" ? (
                      <select
                        className="form-select"
                        value={row[column.key] ?? ""}
                        title={row[column.key] || undefined}
                        aria-label={`${column.label}, baris ${rowIndex + 1}`}
                        style={{ minWidth: selectMinWidth(column.key, row[column.key] ?? "") }}
                        onChange={(event) => changeCell(rowIndex, column.key, event.target.value)}
                      >
                        <option value="">Pilih...</option>
                        {columnOptions(column.key, row[column.key] ?? "").map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}
                      </select>
                    ) : (
                      <input className="form-input" type={column.type ?? "text"} min={column.min ?? (column.type === "number" ? 0 : undefined)} max={column.max} step={column.step} value={row[column.key] ?? ""} onChange={(event) => changeCell(rowIndex, column.key, event.target.value)} aria-label={`${column.label}, baris ${rowIndex + 1}`} />
                    )}
                  </td>
                  );
                })}
                <td><button className="row-remove" aria-label={`Hapus baris ${rowIndex + 1}`} onClick={() => onChange(rows.filter((_, index) => index !== rowIndex))}><Trash2 size={13} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.key === "spesimen" && (
        <p className="incubation-footnote">Uji diminta dikelompokkan per laboratorium. Klik kolom Uji diminta lalu cari nama uji atau nama lab; pilihan disimpan bersama labnya agar tidak tertukar.</p>
      )}
      {table.key === "populasi" && (
        <p className="d-note d-note-foot">{SAKIT_DEFINITION_NOTE}</p>
      )}
      {table.key === "vaksinasi" && (
        <p className="incubation-footnote">
          Cakupan dihitung otomatis: jumlah hewan divaksinasi ÷ populasi berisiko spesies yang sama di Bagian D × 100.
          Isi kolom Spesies pada baris vaksinasi (atau lengkapi populasi satu spesies) agar cakupan muncul; cakupan &gt;100% ditandai untuk diperiksa.
        </p>
      )}
      {table.key === "pemeriksaan_fisik" && (
        <p className="incubation-footnote">Pilih satuan umur (tahun atau bulan), lalu lengkapi BCS, suhu, nadi, dan napas tiap hewan sampel. Temuan rinci dapat ditulis pada catatan pemeriksaan fisik.</p>
      )}
    </div>
  );
}

function formatRecordTime(iso?: string) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(date);
}
