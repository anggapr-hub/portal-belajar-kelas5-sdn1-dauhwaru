import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Brush,
  CheckCircle2,
  Edit3,
  ExternalLink,
  KeyRound,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppSettings,
  GasingAnnotationArtifact,
  HasilGasingRow,
  SoalGasingRow,
} from '../../types/portal';
import { getSavedGasingAnnotation, isSoalGasingActive } from '../../services/gasApi';
import { DocReportSpec, buildGasingDocSpec } from '../../utils/docExport';
import {
  downloadTextFile,
  formatTanggalIndo,
  formatTimestampIndo,
  resolveDriveImageUrl,
  toCsv,
} from '../../utils/helpers';
import { GasingAnnotationModal } from './GasingAnnotationModal';
import { TabDownloadToolbar } from './TabDownloadToolbar';

interface GuruGasingTabProps {
  soalGasing: SoalGasingRow[];
  hasilGasing: HasilGasingRow[];
  settings: AppSettings;
  onSaveKoreksiGasing: (
    updated: HasilGasingRow,
    artifact?: GasingAnnotationArtifact
  ) => Promise<boolean>;
  onSaveSoalGasing: (
    nextList: SoalGasingRow[],
    touchedItem?: SoalGasingRow,
    isNew?: boolean,
    originalId?: string
  ) => Promise<{ ok: boolean; message: string }>;
  onDeleteSoalGasing: (
    idSoal: string,
    nextList: SoalGasingRow[]
  ) => Promise<{ ok: boolean; message: string }>;
  onSaveTokenGasing: (token: string) => Promise<void>;
  onPreviewDoc: (spec: DocReportSpec) => void;
}

export function GuruGasingTab({
  soalGasing,
  hasilGasing,
  settings,
  onSaveKoreksiGasing,
  onSaveSoalGasing,
  onDeleteSoalGasing,
  onSaveTokenGasing,
  onPreviewDoc,
}: GuruGasingTabProps) {
  const [section, setSection] = useState<'koreksi' | 'kelola'>('koreksi');
  const [filterStatus, setFilterStatus] = useState<'SEMUA' | 'MENUNGGU' | 'DINILAI'>('SEMUA');

  // Koreksi state
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string>('');
  const [annotatingTarget, setAnnotatingTarget] = useState<{
    row: HasilGasingRow;
    rowKey: string;
  } | null>(null);

  // Kelola Soal state
  const [tokenDraft, setTokenDraft] = useState(settings.token_gasing);
  const [editingSoal, setEditingSoal] = useState<SoalGasingRow | null>(null);
  const [editingOriginalId, setEditingOriginalId] = useState<string | null>(null);
  const [isNewSoal, setIsNewSoal] = useState(false);
  const [isSavingSoal, setIsSavingSoal] = useState(false);
  const [soalFormError, setSoalFormError] = useState('');
  const [kelolaNotice, setKelolaNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setTokenDraft(settings.token_gasing);
  }, [settings.token_gasing]);

  useEffect(() => {
    setAnnotatingTarget((prev) => {
      if (!prev) return null;
      const latest = hasilGasing.find(
        (r) =>
          r.timestamp === prev.row.timestamp &&
          r.nama_siswa === prev.row.nama_siswa &&
          r.id_soal === prev.row.id_soal
      );
      if (!latest || latest === prev.row) return prev;
      return { ...prev, row: latest };
    });
  }, [hasilGasing]);

  const soalMap = useMemo(() => {
    const m = new Map<string, SoalGasingRow>();
    soalGasing.forEach((s) => m.set(s.id_soal, s));
    return m;
  }, [soalGasing]);

  const filteredHasil = useMemo(() => {
    return hasilGasing
      .filter((r) => {
        const st = r.status.toLowerCase();
        if (filterStatus === 'MENUNGGU') return st.includes('menunggu');
        if (filterStatus === 'DINILAI') return st.includes('sudah');
        return true;
      })
      .slice()
      .reverse();
  }, [filterStatus, hasilGasing]);

  const generateNextGasingId = (): string => {
    const usedIds = new Set(soalGasing.map((s) => s.id_soal.trim().toLowerCase()));
    let maxNum = 0;
    soalGasing.forEach((s) => {
      const m = s.id_soal.match(/(\d+)\s*$/);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > maxNum) maxNum = n;
      }
    });
    let candidateNum = Math.max(maxNum + 1, soalGasing.length + 1);
    let candidate = `GASING-${String(candidateNum).padStart(2, '0')}`;
    while (usedIds.has(candidate.toLowerCase())) {
      candidateNum += 1;
      candidate = `GASING-${String(candidateNum).padStart(2, '0')}`;
    }
    return candidate;
  };

  const handleSaveGrade = async (row: HasilGasingRow, rowKey: string) => {
    setSavingKey(rowKey);
    const skorVal =
      scoreDrafts[rowKey] !== undefined ? Number(scoreDrafts[rowKey]) : Number(row.skor || 0);
    const noteVal = noteDrafts[rowKey] !== undefined ? noteDrafts[rowKey] : row.catatan_guru;

    await onSaveKoreksiGasing({
      ...row,
      skor: Number.isFinite(skorVal) ? skorVal : 0,
      catatan_guru: noteVal,
      status: 'Sudah Dinilai',
    });
    setSavingKey('');
  };

  const handleToggleStatusSoal = async (soal: SoalGasingRow) => {
    const nextStatus = isSoalGasingActive(soal.status_aktif) ? 'NONAKTIF' : 'AKTIF';
    const updatedItem: SoalGasingRow = { ...soal, status_aktif: nextStatus };
    const nextList = soalGasing.map((s) =>
      s.id_soal.trim().toLowerCase() === soal.id_soal.trim().toLowerCase()
        ? updatedItem
        : s
    );
    const res = await onSaveSoalGasing(nextList, updatedItem, false, soal.id_soal);
    setKelolaNotice({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handleDeleteSoal = async (idSoal: string) => {
    const nextList = soalGasing.filter((s) => s.id_soal !== idSoal);
    const res = await onDeleteSoalGasing(idSoal, nextList);
    setKelolaNotice({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handleSaveSoalForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSoal || isSavingSoal) return;

    const cleanId = editingSoal.id_soal.trim();
    const cleanJudul = editingSoal.judul_latihan.trim();
    const cleanPertanyaan = editingSoal.pertanyaan.trim();
    const cleanGambar = editingSoal.gambar_soal.trim();
    const cleanBobot = Number.isFinite(Number(editingSoal.bobot))
      ? Math.max(1, Number(editingSoal.bobot))
      : 100;
    const cleanStatus = (editingSoal.status_aktif || 'AKTIF').trim().toUpperCase();

    if (!cleanId || !cleanJudul || !cleanPertanyaan) {
      setSoalFormError('ID Soal, Judul Latihan, dan Pertanyaan wajib diisi.');
      return;
    }

    if (
      isNewSoal &&
      soalGasing.some((s) => s.id_soal.trim().toLowerCase() === cleanId.toLowerCase())
    ) {
      setSoalFormError(`ID Soal "${cleanId}" sudah ada. Silakan gunakan ID lain.`);
      return;
    }

    const cleanItem: SoalGasingRow = {
      id_soal: cleanId,
      judul_latihan: cleanJudul,
      pertanyaan: cleanPertanyaan,
      gambar_soal: cleanGambar,
      bobot: cleanBobot,
      status_aktif: cleanStatus,
    };

    const matchTargetId = (editingOriginalId || cleanId).trim().toLowerCase();
    if (
      !isNewSoal &&
      cleanId.toLowerCase() !== matchTargetId &&
      soalGasing.some((s) => s.id_soal.trim().toLowerCase() === cleanId.toLowerCase())
    ) {
      setSoalFormError(`ID Soal "${cleanId}" sudah digunakan soal lain.`);
      return;
    }

    const nextList: SoalGasingRow[] = isNewSoal
      ? [...soalGasing, cleanItem]
      : soalGasing.map((s) =>
          s.id_soal.trim().toLowerCase() === matchTargetId ? cleanItem : s
        );

    setSoalFormError('');
    setIsSavingSoal(true);
    try {
      const res = await onSaveSoalGasing(
        nextList,
        cleanItem,
        isNewSoal,
        isNewSoal ? undefined : editingOriginalId || cleanId
      );
      setKelolaNotice({
        type: res.ok ? 'success' : 'error',
        text: res.message,
      });
      setEditingSoal(null);
      setEditingOriginalId(null);
      setIsNewSoal(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan soal GASING.';
      setSoalFormError(msg);
      setKelolaNotice({ type: 'error', text: msg });
    } finally {
      setIsSavingSoal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setSection('koreksi')}
            className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-lg cursor-pointer ${
              section === 'koreksi' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Koreksi Pekerjaan Siswa
          </button>
          <button
            type="button"
            onClick={() => setSection('kelola')}
            className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-lg cursor-pointer ${
              section === 'kelola' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Kelola Soal GASING
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {section === 'koreksi' && (
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
              {(['SEMUA', 'MENUNGGU', 'DINILAI'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilterStatus(f)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                    filterStatus === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {f === 'SEMUA' ? 'Semua' : f === 'MENUNGGU' ? 'Menunggu Koreksi' : 'Sudah Dinilai'}
                </button>
              ))}
            </div>
          )}

          <TabDownloadToolbar
            docSpec={buildGasingDocSpec(filteredHasil, soalGasing, filterStatus)}
            settings={settings}
            onPreviewDoc={onPreviewDoc}
            onDownloadCsv={() => {
              const headers = [
                'Timestamp',
                'Nama Siswa',
                'No Absen',
                'Tanggal Lahir',
                'ID Soal',
                'Skor',
                'Status',
                'Catatan Guru',
                'Link Foto Kerja',
                'Link Foto Koreksi',
                'Tgl Diperiksa',
              ];
              const rows = filteredHasil.map((r) => [
                r.timestamp,
                r.nama_siswa,
                r.no_absen,
                r.tanggal_lahir,
                r.id_soal,
                r.skor,
                r.status,
                r.catatan_guru,
                r.link_foto_kerja,
                r.link_foto_koreksi || '',
                r.tgl_diperiksa || '',
              ]);
              downloadTextFile(
                `Rekap_Matematika_GASING_${new Date().toISOString().slice(0, 10)}.csv`,
                toCsv(headers, rows),
                'text/csv;charset=utf-8'
              );
            }}
            onDownloadJson={() =>
              downloadTextFile(
                `Data_GASING_${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify({ soalGasing, hasilGasing: filteredHasil }, null, 2),
                'application/json;charset=utf-8'
              )
            }
          />
        </div>
      </div>

      {section === 'koreksi' ? (
        filteredHasil.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            Belum ada kiriman foto pekerjaan Matematika GASING pada filter ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredHasil.map((row, idx) => {
              const rowKey = `${row.timestamp}::${row.nama_siswa}::${row.id_soal}::${idx}`;
              const previewSrc = resolveDriveImageUrl(row.link_foto_kerja);
              const soal = soalMap.get(row.id_soal);
              const skorInput =
                scoreDrafts[rowKey] !== undefined
                  ? scoreDrafts[rowKey]
                  : row.skor !== ''
                    ? String(row.skor)
                    : '';
              const noteInput =
                noteDrafts[rowKey] !== undefined ? noteDrafts[rowKey] : row.catatan_guru;

              return (
                <article
                  key={rowKey}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">
                        {soal?.judul_latihan || row.id_soal} · {formatTimestampIndo(row.timestamp)}
                      </div>
                      <h4 className="text-base font-bold text-slate-900">
                        {row.nama_siswa} (Absen {row.no_absen})
                      </h4>
                      <div className="text-xs text-slate-500">
                        Lahir: {formatTanggalIndo(row.tanggal_lahir)}
                        {row.tgl_diperiksa ? (
                          <span className="ml-2 text-emerald-700 font-medium">
                            · Diperiksa: {formatTimestampIndo(row.tgl_diperiksa)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                        row.status.toLowerCase().includes('sudah')
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {row.status}
                    </span>
                  </div>

                  {(() => {
                    const savedAnnot = getSavedGasingAnnotation(row);
                    const compositeSrc =
                      row.annotated_composite_url ||
                      (row.link_foto_koreksi ? resolveDriveImageUrl(row.link_foto_koreksi) : '') ||
                      savedAnnot?.compositeDataUrl ||
                      '';
                    const overlaySrc =
                      row.annotated_overlay_url || savedAnnot?.overlayDataUrl || '';
                    const hasAnnotation = Boolean(
                      compositeSrc || overlaySrc || row.link_foto_koreksi
                    );

                    if (!previewSrc && !hasAnnotation) {
                      return (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2 text-xs text-slate-600">
                          <span>Foto belum tersedia atau format link tidak terbaca.</span>
                          <button
                            type="button"
                            onClick={() => setAnnotatingTarget({ row, rowKey })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700 cursor-pointer shrink-0"
                          >
                            <Brush className="w-3.5 h-3.5" /> Buka &amp; Coret Foto
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                        {hasAnnotation ? (
                          <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {/* Foto Awal Kiriman Siswa */}
                            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col">
                              <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-slate-700">Foto Awal Siswa</span>
                                {row.link_foto_kerja && (
                                  <a
                                    href={row.link_foto_kerja}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                                  >
                                    Buka <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => setAnnotatingTarget({ row, rowKey })}
                                title="Klik untuk membuka papan coret-coret koreksi foto"
                                className="group flex-1 flex items-center justify-center p-1.5 bg-white cursor-pointer overflow-hidden"
                              >
                                {previewSrc ? (
                                  <img
                                    src={previewSrc}
                                    alt={`Foto awal ${row.nama_siswa}`}
                                    referrerPolicy="no-referrer"
                                    className="block max-w-full h-48 w-auto object-contain transition-transform group-hover:scale-[1.01]"
                                  />
                                ) : (
                                  <span className="text-xs text-slate-400 py-10">
                                    Pratinjau tidak tersedia
                                  </span>
                                )}
                              </button>
                            </div>

                            {/* Foto Hasil Coretan / Diperiksa */}
                            <div className="rounded-lg border border-emerald-200 bg-white overflow-hidden flex flex-col">
                              <div className="px-2.5 py-1.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-emerald-800">
                                  Hasil Coretan / Diperiksa
                                </span>
                                {row.link_foto_koreksi && (
                                  <a
                                    href={row.link_foto_koreksi}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
                                  >
                                    Buka Drive <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => setAnnotatingTarget({ row, rowKey })}
                                title="Klik untuk mengedit coretan koreksi foto"
                                className="group flex-1 flex items-center justify-center p-1.5 bg-white cursor-pointer overflow-hidden"
                              >
                                <div className="relative inline-block max-w-full">
                                  <img
                                    src={compositeSrc || previewSrc}
                                    alt={`Hasil coretan koreksi ${row.nama_siswa}`}
                                    referrerPolicy="no-referrer"
                                    className="block max-w-full h-48 w-auto object-contain bg-white transition-transform group-hover:scale-[1.01]"
                                  />
                                  {!compositeSrc && overlaySrc && (
                                    <img
                                      src={overlaySrc}
                                      alt="Lapisan coretan guru"
                                      className="absolute inset-0 w-full h-full pointer-events-none select-none"
                                    />
                                  )}
                                </div>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setAnnotatingTarget({ row, rowKey })}
                            title="Klik untuk membuka papan coret-coret koreksi foto"
                            className="group relative flex items-center justify-center w-full bg-white cursor-pointer overflow-hidden"
                          >
                            <img
                              src={previewSrc}
                              alt={`Pekerjaan ${row.nama_siswa}`}
                              referrerPolicy="no-referrer"
                              className="block max-w-full h-60 w-auto object-contain bg-white transition-transform group-hover:scale-[1.01]"
                            />
                          </button>
                        )}
                        <div className="px-3 py-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setAnnotatingTarget({ row, rowKey })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700 cursor-pointer transition-colors"
                            >
                              <Brush className="w-3.5 h-3.5" /> Buka &amp; Coret Foto
                            </button>
                            {hasAnnotation && (
                              <span className="text-[11px] font-bold text-emerald-700">
                                Tercoret Guru
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 ml-auto">
                            {row.link_foto_koreksi && (
                              <a
                                href={row.link_foto_koreksi}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
                              >
                                Hasil Koreksi <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {row.link_foto_kerja && (
                              <a
                                href={row.link_foto_kerja}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                              >
                                Foto Asli <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Skor (0–{soal?.bobot || 100})
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={soal?.bobot || 100}
                        value={skorInput}
                        onChange={(e) =>
                          setScoreDrafts((prev) => ({ ...prev, [rowKey]: e.target.value }))
                        }
                        placeholder="0 - 100"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:border-emerald-500 focus:outline-none tabular-nums font-bold"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Catatan Guru
                      </label>
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [rowKey]: e.target.value }))
                        }
                        placeholder="Contoh: Langkah mencongak sudah tepat!"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleSaveGrade(row, rowKey)}
                      disabled={savingKey === rowKey}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {savingKey === rowKey ? 'Menyimpan...' : 'Simpan Nilai (Sudah Dinilai)'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        /* Kelola Soal GASING */
        <div className="space-y-5">
          {/* Token GASING & Add Button */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                  Token Bersama GASING (Opsional)
                </label>
                <input
                  type="text"
                  value={tokenDraft}
                  onChange={(e) => setTokenDraft(e.target.value)}
                  placeholder="Kosongkan jika tanpa token"
                  className="px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                />
              </div>
              <button
                type="button"
                onClick={() => onSaveTokenGasing(tokenDraft.trim())}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Simpan Token
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSoalFormError('');
                setEditingOriginalId(null);
                setIsNewSoal(true);
                setEditingSoal({
                  id_soal: generateNextGasingId(),
                  judul_latihan: '',
                  pertanyaan: '',
                  gambar_soal: '',
                  bobot: 100,
                  status_aktif: 'AKTIF',
                });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Tambah Soal GASING
            </button>
          </div>

          {kelolaNotice && (
            <div
              className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm ${
                kelolaNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {kelolaNotice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                )}
                <span>{kelolaNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setKelolaNotice(null)}
                className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
                aria-label="Tutup pemberitahuan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Soal List */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-3 px-4 text-left font-bold">ID Soal</th>
                    <th className="py-3 px-4 text-left font-bold">Judul &amp; Pertanyaan</th>
                    <th className="py-3 px-4 text-right font-bold">Bobot</th>
                    <th className="py-3 px-4 text-left font-bold">Status</th>
                    <th className="py-3 px-4 text-right font-bold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {soalGasing.map((s) => (
                    <tr key={s.id_soal} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono-tabular font-bold text-slate-700">
                        {s.id_soal}
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-bold text-slate-900">{s.judul_latihan}</div>
                        <div className="text-xs text-slate-600 line-clamp-2 whitespace-pre-line">
                          {s.pertanyaan}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">{s.bobot}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleStatusSoal(s)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                            isSoalGasingActive(s.status_aktif)
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-100 border-slate-200 text-slate-600'
                          }`}
                        >
                          {isSoalGasingActive(s.status_aktif) ? 'AKTIF' : 'NONAKTIF'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSoalFormError('');
                              setEditingOriginalId(s.id_soal);
                              setIsNewSoal(false);
                              setEditingSoal({ ...s });
                            }}
                            className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                            title="Edit Soal"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSoal(s.id_soal)}
                            className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Hapus Soal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Interactive GASING Photo Annotation Modal */}
      {annotatingTarget && (
        <GasingAnnotationModal
          row={annotatingTarget.row}
          soal={soalMap.get(annotatingTarget.row.id_soal)}
          initialSkor={
            scoreDrafts[annotatingTarget.rowKey] !== undefined
              ? scoreDrafts[annotatingTarget.rowKey]
              : annotatingTarget.row.skor !== ''
                ? String(annotatingTarget.row.skor)
                : ''
          }
          initialNote={
            noteDrafts[annotatingTarget.rowKey] !== undefined
              ? noteDrafts[annotatingTarget.rowKey]
              : annotatingTarget.row.catatan_guru
          }
          initialStrokes={getSavedGasingAnnotation(annotatingTarget.row)?.strokes || []}
          onSyncDraft={(skor, note) => {
            const key = annotatingTarget.rowKey;
            setScoreDrafts((prev) => ({ ...prev, [key]: skor }));
            setNoteDrafts((prev) => ({ ...prev, [key]: note }));
          }}
          onSavePenilaian={async (updated, artifact) => {
            const ok = await onSaveKoreksiGasing(updated, artifact);
            setAnnotatingTarget((prev) => (prev ? { ...prev, row: updated } : null));
            return ok;
          }}
          onClose={() => setAnnotatingTarget(null)}
        />
      )}

      {/* Edit / Add Soal GASING Modal */}
      {editingSoal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSoalForm}
            className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-bold text-slate-900">
                {isNewSoal ? 'Tambah Soal GASING' : 'Edit Soal GASING'}
              </h4>
              <button
                type="button"
                disabled={isSavingSoal}
                onClick={() => {
                  if (!isSavingSoal) {
                    setSoalFormError('');
                    setEditingSoal(null);
                  }
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {soalFormError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{soalFormError}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ID Soal</label>
                <input
                  type="text"
                  required
                  value={editingSoal.id_soal}
                  onChange={(e) => setEditingSoal({ ...editingSoal, id_soal: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Bobot</label>
                <input
                  type="number"
                  required
                  value={editingSoal.bobot}
                  onChange={(e) =>
                    setEditingSoal({ ...editingSoal, bobot: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Judul Latihan</label>
              <input
                type="text"
                required
                value={editingSoal.judul_latihan}
                onChange={(e) =>
                  setEditingSoal({ ...editingSoal, judul_latihan: e.target.value })
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Pertanyaan / Instruksi Soal
              </label>
              <textarea
                rows={4}
                required
                value={editingSoal.pertanyaan}
                onChange={(e) => setEditingSoal({ ...editingSoal, pertanyaan: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  URL Gambar Soal (Opsional)
                </label>
                <input
                  type="text"
                  value={editingSoal.gambar_soal}
                  onChange={(e) =>
                    setEditingSoal({ ...editingSoal, gambar_soal: e.target.value })
                  }
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Status Aktif</label>
                <select
                  value={editingSoal.status_aktif}
                  onChange={(e) =>
                    setEditingSoal({ ...editingSoal, status_aktif: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                >
                  <option value="AKTIF">AKTIF</option>
                  <option value="NONAKTIF">NONAKTIF</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSavingSoal}
                onClick={() => {
                  if (!isSavingSoal) {
                    setSoalFormError('');
                    setEditingSoal(null);
                  }
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingSoal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
              >
                {isSavingSoal ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  'Simpan Soal GASING'
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
