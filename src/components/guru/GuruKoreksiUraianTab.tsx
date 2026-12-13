import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, MessageSquareText, Save } from 'lucide-react';
import { AppSettings, DetailJawabanItem, HasilUjianRow } from '../../types/portal';
import { getHasilRowKey } from '../../services/gasApi';
import { DocReportSpec, buildKoreksiUraianDocSpec } from '../../utils/docExport';
import {
  downloadTextFile,
  formatTimestampIndo,
  hasOpenEndedQuestions,
  isEssayType,
  parseDetailJawaban,
  stringifyDetailJawaban,
  toCsv,
} from '../../utils/helpers';
import { TabDownloadToolbar } from './TabDownloadToolbar';

interface GuruKoreksiUraianTabProps {
  hasilUjian: HasilUjianRow[];
  settings: AppSettings;
  onUpdateKoreksi: (updatedRow: HasilUjianRow) => Promise<boolean>;
  onPreviewDoc: (spec: DocReportSpec) => void;
}

type KoreksiFilterMode = 'MENUNGGU' | 'SEMUA_TERBUKA' | 'SEMUA_HASIL';

export function GuruKoreksiUraianTab({
  hasilUjian,
  settings,
  onUpdateKoreksi,
  onPreviewDoc,
}: GuruKoreksiUraianTabProps) {
  const [statusFilter, setStatusFilter] = useState<KoreksiFilterMode>('SEMUA_TERBUKA');
  const [filterJenis, setFilterJenis] = useState<'SEMUA' | 'UH' | 'SAS' | 'SAT'>('SEMUA');
  const [filterMapel, setFilterMapel] = useState<string>('SEMUA');
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [itemScores, setItemScores] = useState<Record<string, number>>({});
  const [catatanGuru, setCatatanGuru] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  const mapelList = useMemo(() => {
    const set = new Set<string>();
    hasilUjian.forEach((r) => {
      if (r.mapel && r.mapel.trim()) set.add(r.mapel.trim());
    });
    return ['SEMUA', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [hasilUjian]);

  const counts = useMemo(() => {
    let menunggu = 0;
    let semuaTerbuka = 0;
    hasilUjian.forEach((r) => {
      const parsed = parseDetailJawaban(r.detail_jawaban);
      const isOpen =
        hasOpenEndedQuestions(parsed.items) ||
        r.status.toLowerCase().includes('menunggu');
      if (isOpen) {
        semuaTerbuka += 1;
        if (r.status.toLowerCase().includes('menunggu')) {
          menunggu += 1;
        }
      }
    });
    return { menunggu, semuaTerbuka, semuaHasil: hasilUjian.length };
  }, [hasilUjian]);

  const essayResults = useMemo(() => {
    return hasilUjian.filter((r) => {
      if (filterJenis !== 'SEMUA' && r.jenis_tes.toUpperCase() !== filterJenis) return false;
      if (filterMapel !== 'SEMUA' && (r.mapel || '').trim() !== filterMapel) return false;

      if (statusFilter === 'SEMUA_HASIL') return true;

      const parsed = parseDetailJawaban(r.detail_jawaban);
      const hasOpen =
        hasOpenEndedQuestions(parsed.items) ||
        r.status.toLowerCase().includes('menunggu');
      if (!hasOpen) return false;
      if (statusFilter === 'MENUNGGU') {
        return r.status.toLowerCase().includes('menunggu');
      }
      return true;
    });
  }, [filterJenis, filterMapel, hasilUjian, statusFilter]);

  const activeRow = useMemo(() => {
    if (essayResults.length === 0) return null;
    const found = essayResults.find((r) => getHasilRowKey(r) === selectedKey);
    return found || essayResults[0];
  }, [essayResults, selectedKey]);

  const parsedActive = useMemo(
    () => (activeRow ? parseDetailJawaban(activeRow.detail_jawaban) : null),
    [activeRow]
  );

  // Sync score inputs whenever activeRow changes (including initial mount)
  useEffect(() => {
    if (!activeRow || !parsedActive) {
      setItemScores({});
      setCatatanGuru('');
      return;
    }
    const initialScores: Record<string, number> = {};
    parsedActive.items.forEach((it) => {
      if (isEssayType(it.tipe_soal)) {
        initialScores[it.id_soal] = Number(it.skor_didapat) || 0;
      }
    });
    setItemScores(initialScores);
    setCatatanGuru(activeRow.catatan_guru || '');
  }, [activeRow, parsedActive]);

  const selectRow = (r: HasilUjianRow) => {
    setSelectedKey(getHasilRowKey(r));
    setSaveMessage('');
  };

  const openEndedItems = useMemo(() => {
    if (!parsedActive) return [];
    return parsedActive.items.filter((it) => isEssayType(it.tipe_soal));
  }, [parsedActive]);

  const liveCalculation = useMemo(() => {
    if (!activeRow || !parsedActive || parsedActive.items.length === 0) {
      return {
        skorOtomatis: activeRow?.skor_otomatis ?? 0,
        skorUraian: activeRow?.skor_uraian ?? 0,
        totalSkor: activeRow?.skor ?? 0,
        status: activeRow?.status ?? 'Remedial',
      };
    }

    let totalAllBobot = 0;
    let earnedObjBobot = 0;
    let earnedUraianBobot = 0;

    parsedActive.items.forEach((it) => {
      const bobot = Number(it.bobot) > 0 ? Number(it.bobot) : 10;
      totalAllBobot += bobot;
      if (isEssayType(it.tipe_soal)) {
        const rawScore =
          itemScores[it.id_soal] !== undefined
            ? Number(itemScores[it.id_soal])
            : Number(it.skor_didapat) || 0;
        earnedUraianBobot += Math.max(0, Math.min(bobot, Number.isFinite(rawScore) ? rawScore : 0));
      } else {
        earnedObjBobot += Number(it.skor_didapat) || 0;
      }
    });

    const safeTotal = totalAllBobot > 0 ? totalAllBobot : 100;
    const skorOtomatis = Math.round((earnedObjBobot / safeTotal) * 100);
    const skorUraian = Math.round((earnedUraianBobot / safeTotal) * 100);
    const totalSkor = Math.min(100, skorOtomatis + skorUraian);
    const status = totalSkor >= settings.kktp ? 'Lulus' : 'Remedial';
    return { skorOtomatis, skorUraian, totalSkor, status };
  }, [activeRow, itemScores, parsedActive, settings.kktp]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRow || !parsedActive) return;
    setSaving(true);
    setSaveMessage('');

    const updatedItems: DetailJawabanItem[] = parsedActive.items.map((it) => {
      const bobot = Number(it.bobot) > 0 ? Number(it.bobot) : 10;
      if (isEssayType(it.tipe_soal)) {
        const rawScore =
          itemScores[it.id_soal] !== undefined
            ? Number(itemScores[it.id_soal])
            : Number(it.skor_didapat) || 0;
        const clamped = Math.max(0, Math.min(bobot, Number.isFinite(rawScore) ? rawScore : 0));
        return {
          ...it,
          skor_didapat: clamped,
          is_correct: clamped >= bobot * 0.6,
        };
      }
      return it;
    });

    const updatedRow: HasilUjianRow = {
      ...activeRow,
      skor_otomatis: liveCalculation.skorOtomatis,
      skor_uraian: liveCalculation.skorUraian,
      skor: liveCalculation.totalSkor,
      status: liveCalculation.status,
      catatan_guru: catatanGuru.trim(),
      detail_jawaban: stringifyDetailJawaban(parsedActive.nisn, updatedItems),
    };

    const ok = await onUpdateKoreksi(updatedRow);
    setSaving(false);
    setSaveMessage(
      ok
        ? `Koreksi tersimpan! Total skor ${liveCalculation.totalSkor} (${liveCalculation.status}).`
        : 'Koreksi disimpan lokal, tetapi gagal menyinkronkan ke Spreadsheet.'
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Koreksi &amp; Penilaian Jawaban Terbuka
            </h3>
            <p className="text-xs text-slate-500">
              Lihat langsung setiap jawaban terbuka siswa dari UH, SAS, atau SAT, berikan poin nilai, dan hitung total skor otomatis.
            </p>
          </div>

          <TabDownloadToolbar
            docSpec={buildKoreksiUraianDocSpec(
              essayResults,
              settings,
              statusFilter === 'MENUNGGU'
                ? 'Menunggu Koreksi'
                : statusFilter === 'SEMUA_TERBUKA'
                  ? 'Semua Jawaban Terbuka'
                  : 'Semua Hasil Siswa'
            )}
            settings={settings}
            onPreviewDoc={onPreviewDoc}
            onDownloadCsv={() => {
              const headers = [
                'Timestamp',
                'Nama Siswa',
                'No Absen',
                'Jenis Tes',
                'Mapel',
                'Paket',
                'Skor Otomatis',
                'Skor Uraian',
                'Skor Akhir',
                'Status',
                'Catatan Guru',
              ];
              const rows = essayResults.map((r) => [
                r.timestamp,
                r.nama_siswa,
                r.no_absen,
                r.jenis_tes,
                r.mapel,
                r.paket,
                r.skor_otomatis,
                r.skor_uraian,
                r.skor,
                r.status,
                r.catatan_guru,
              ]);
              downloadTextFile(
                `Koreksi_Jawaban_Terbuka_${new Date().toISOString().slice(0, 10)}.csv`,
                toCsv(headers, rows),
                'text/csv;charset=utf-8'
              );
            }}
            onDownloadJson={() =>
              downloadTextFile(
                `Koreksi_Jawaban_Terbuka_${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify(essayResults, null, 2),
                'application/json;charset=utf-8'
              )
            }
          />
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setStatusFilter('MENUNGGU')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer tabular-nums ${
                statusFilter === 'MENUNGGU'
                  ? 'bg-white text-amber-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Menunggu Koreksi ({counts.menunggu})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('SEMUA_TERBUKA')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer tabular-nums ${
                statusFilter === 'SEMUA_TERBUKA'
                  ? 'bg-white text-sky-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Jawaban Terbuka ({counts.semuaTerbuka})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('SEMUA_HASIL')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer tabular-nums ${
                statusFilter === 'SEMUA_HASIL'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Hasil ({counts.semuaHasil})
            </button>
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
            {(['SEMUA', 'UH', 'SAS', 'SAT'] as const).map((j) => (
              <button
                key={j}
                type="button"
                onClick={() => setFilterJenis(j)}
                className={`px-2.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  filterJenis === j ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {j}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-700">Mapel:</label>
            <select
              value={filterMapel}
              onChange={(e) => setFilterMapel(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 bg-white"
            >
              {mapelList.map((m) => (
                <option key={m} value={m}>
                  {m === 'SEMUA' ? 'Semua Mapel' : m}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {essayResults.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-500">
            {statusFilter === 'MENUNGGU'
              ? 'Tidak ada jawaban terbuka yang sedang menunggu koreksi.'
              : 'Belum ada hasil ujian yang cocok dengan filter ini.'}
          </p>
          {statusFilter !== 'SEMUA_HASIL' && counts.semuaHasil > 0 && (
            <button
              type="button"
              onClick={() => setStatusFilter('SEMUA_HASIL')}
              className="px-4 py-2 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-sky-800 hover:bg-sky-100 cursor-pointer"
            >
              Lihat Semua Hasil Evaluasi ({counts.semuaHasil})
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Student List */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-200">
            {essayResults.map((r, i) => {
              const rowKey = getHasilRowKey(r);
              const isSelected = activeRow ? getHasilRowKey(activeRow) === rowKey : false;
              const openCount = parseDetailJawaban(r.detail_jawaban).items.filter((it) =>
                isEssayType(it.tipe_soal)
              ).length;

              return (
                <button
                  key={`${rowKey}-${i}`}
                  type="button"
                  onClick={() => selectRow(r)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      {r.nama_siswa || '(Tanpa Nama)'}
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        r.status.toLowerCase().includes('menunggu')
                          ? 'text-amber-700'
                          : r.status.toLowerCase() === 'lulus'
                            ? 'text-emerald-700'
                            : 'text-red-700'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Absen {r.no_absen || '-'} · {r.jenis_tes} {r.mapel} ({r.paket})
                  </div>
                  <div className="text-xs text-slate-600 mt-1 tabular-nums flex items-center justify-between">
                    <span>
                      Obj: {r.skor_otomatis} · Terbuka: {r.skor_uraian} · Total: {r.skor}
                    </span>
                    <span className="text-sky-700 font-medium">{openCount} terbuka</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Grading Workspace */}
          {activeRow && parsedActive && (
            <form
              onSubmit={handleSave}
              className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <div className="text-xs text-slate-500">
                    {activeRow.jenis_tes} · {activeRow.mapel} · {activeRow.paket} ·{' '}
                    {formatTimestampIndo(activeRow.timestamp)}
                  </div>
                  <h4 className="text-lg font-bold text-slate-900">
                    {activeRow.nama_siswa || '(Tanpa Nama)'} (Absen {activeRow.no_absen || '-'})
                  </h4>
                </div>

                {/* Live Total Preview */}
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Objektif + Terbuka</div>
                    <div className="text-sm font-bold text-slate-700 tabular-nums">
                      {liveCalculation.skorOtomatis} + {liveCalculation.skorUraian}
                    </div>
                  </div>
                  <div className="text-right pl-3 border-l border-slate-200">
                    <div className="text-[11px] text-slate-500">Prediksi Skor Akhir</div>
                    <div className="text-2xl font-bold text-sky-700 tabular-nums">
                      {liveCalculation.totalSkor}{' '}
                      <span
                        className={`text-xs font-bold ${
                          liveCalculation.status === 'Lulus' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        ({liveCalculation.status})
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Objective Summary */}
              {parsedActive.items.some((it) => !isEssayType(it.tipe_soal)) && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-bold text-slate-700">
                    Ringkasan Soal Objektif (Dinilai Otomatis)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {parsedActive.items
                      .filter((it) => !isEssayType(it.tipe_soal))
                      .map((it, i) => (
                        <div
                          key={`${it.id_soal}-${i}`}
                          className={`px-2.5 py-1 rounded-lg text-xs font-mono-tabular border ${
                            it.is_correct
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-red-50 border-red-200 text-red-800'
                          }`}
                        >
                          {it.id_soal}: {it.skor_didapat}/{it.bobot}
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Open-Ended Items */}
              <div className="space-y-4">
                <div className="text-sm font-bold text-slate-900">
                  Butir Jawaban Terbuka ({openEndedItems.length} soal)
                </div>

                {openEndedItems.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                    Paket tes siswa ini hanya berisi soal objektif (PG / PGK / PGK_BS). Anda tetap dapat menambahkan catatan umpan balik untuk siswa di bawah ini.
                  </div>
                ) : (
                  openEndedItems.map((it, idx) => {
                    const bobot = Number(it.bobot) > 0 ? Number(it.bobot) : 10;
                    const currentVal =
                      itemScores[it.id_soal] !== undefined
                        ? itemScores[it.id_soal]
                        : Number(it.skor_didapat) || 0;
                    const quickSteps = [
                      { label: '0', val: 0 },
                      { label: '50%', val: Math.round(bobot * 0.5 * 10) / 10 },
                      { label: '75%', val: Math.round(bobot * 0.75 * 10) / 10 },
                      { label: `Maks (${bobot})`, val: bobot },
                    ];

                    return (
                      <div
                        key={`${it.id_soal}-${idx}`}
                        className="p-4 rounded-xl border border-slate-200 space-y-3 bg-white"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-bold text-slate-800">
                            Jawaban Terbuka #{idx + 1} · {it.id_soal} ({it.tipe_soal})
                          </span>
                          <span className="tabular-nums font-medium">Bobot Maksimal: {bobot}</span>
                        </div>

                        <p className="text-sm font-medium text-slate-900 whitespace-pre-line">
                          {it.pertanyaan}
                        </p>

                        <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200">
                          <div className="text-xs font-bold text-sky-900 mb-1">
                            Jawaban Tertulis Siswa:
                          </div>
                          <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                            {it.jawaban_siswa || '(Siswa tidak mengisi jawaban)'}
                          </p>
                        </div>

                        {it.kunci && (
                          <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs text-emerald-950">
                            <span className="font-bold text-emerald-800">Rubrik / Kunci:</span>{' '}
                            {it.kunci}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="flex items-center gap-2.5">
                            <label className="text-xs font-bold text-slate-700">
                              Nilai Poin (0 – {bobot}):
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={bobot}
                              step="0.5"
                              value={currentVal}
                              onChange={(e) =>
                                setItemScores((prev) => ({
                                  ...prev,
                                  [it.id_soal]: Number(e.target.value),
                                }))
                              }
                              className="w-24 px-3 py-1.5 text-sm rounded-lg border border-slate-300 focus:border-sky-500 focus:outline-none tabular-nums font-bold"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {quickSteps.map((step) => (
                              <button
                                key={step.label}
                                type="button"
                                onClick={() =>
                                  setItemScores((prev) => ({
                                    ...prev,
                                    [it.id_soal]: step.val,
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                                  currentVal === step.val
                                    ? 'bg-sky-600 border-sky-600 text-white'
                                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {step.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Catatan Guru */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
                  <MessageSquareText className="w-4 h-4 text-slate-500" />
                  Catatan / Umpan Balik Guru untuk Siswa
                </label>
                <textarea
                  rows={2}
                  value={catatanGuru}
                  onChange={(e) => setCatatanGuru(e.target.value)}
                  placeholder="Tuliskan apresiasi atau catatan perbaikan untuk siswa..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-sky-500 focus:outline-none"
                />
              </div>

              {saveMessage && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{saveMessage}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-500">
                  KKTP Sekolah: <strong className="tabular-nums">{settings.kktp}</strong>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Menyimpan...' : 'Simpan Nilai & Hitung Total Skor'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
