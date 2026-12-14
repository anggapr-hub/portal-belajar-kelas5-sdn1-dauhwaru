import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Printer,
  Save,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AppSettings, BankSoalRow, ConnectionMode, HasilUjianRow, PengaturanRow } from '../../types/portal';
import { getHasilRowKey, getSavedSignatoriesLocal } from '../../services/gasApi';
import {
  DocReportSpec,
  buildRekapAllDocSpec,
  buildRekapSingleDocSpec,
  downloadDocReport,
} from '../../utils/docExport';
import {
  downloadTextFile,
  formatTanggalIndo,
  formatTimestampIndo,
  isEssayType,
  parseDetailJawaban,
  stringifyDetailJawaban,
  toCsv,
} from '../../utils/helpers';

interface GuruRekapTabProps {
  hasilUjian: HasilUjianRow[];
  bankSoal?: BankSoalRow[];
  settings: AppSettings;
  connectionMode?: ConnectionMode;
  pengaturanRows?: PengaturanRow[];
  onSaveSignatories: (next: Partial<AppSettings>) => Promise<boolean | void>;
  onDeleteHasil: (targets: HasilUjianRow[]) => Promise<boolean>;
  onUpdateKoreksi?: (updatedRow: HasilUjianRow) => Promise<boolean>;
  onPreviewDoc: (spec: DocReportSpec) => void;
}

export function GuruRekapTab({
  hasilUjian,
  bankSoal = [],
  settings,
  connectionMode = 'live',
  pengaturanRows = [],
  onSaveSignatories,
  onDeleteHasil,
  onUpdateKoreksi,
  onPreviewDoc,
}: GuruRekapTabProps) {
  const [filterJenis, setFilterJenis] = useState<'SEMUA' | 'UH' | 'STS' | 'SAS' | 'SAT'>('SEMUA');
  const [filterMapel, setFilterMapel] = useState<string>('SEMUA');
  const [viewMode, setViewMode] = useState<'all' | 'per_student' | 'matrik'>('all');
  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [pendingDeleteTargets, setPendingDeleteTargets] = useState<HasilUjianRow[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [inlineScores, setInlineScores] = useState<Record<string, number>>({});
  const [inlineCatatan, setInlineCatatan] = useState('');
  const [savingInline, setSavingInline] = useState(false);

  const [namaKepsek, setNamaKepsek] = useState(settings.nama_kepsek);
  const [nipKepsek, setNipKepsek] = useState(settings.nip_kepsek);
  const [namaGuru, setNamaGuru] = useState(settings.nama_guru);
  const [nipGuru, setNipGuru] = useState(settings.nip_guru);
  const [isSignatoryDirty, setIsSignatoryDirty] = useState(false);
  const [savingSignatory, setSavingSignatory] = useState(false);
  const [signatorySavedNote, setSignatorySavedNote] = useState('');

  useEffect(() => {
    if (!isSignatoryDirty) {
      setNamaKepsek(settings.nama_kepsek);
      setNipKepsek(settings.nip_kepsek);
      setNamaGuru(settings.nama_guru);
      setNipGuru(settings.nip_guru);
    }
  }, [
    isSignatoryDirty,
    settings.nama_kepsek,
    settings.nip_kepsek,
    settings.nama_guru,
    settings.nip_guru,
  ]);

  const { completedMapels, bankOnlyMapels } = useMemo(() => {
    const counts = new Map<string, number>();
    hasilUjian.forEach((r) => {
      if (filterJenis !== 'SEMUA' && r.jenis_tes.toUpperCase() !== filterJenis) return;
      const m = (r.mapel || '').trim();
      if (m) {
        counts.set(m, (counts.get(m) || 0) + 1);
      }
    });

    const completed = Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const completedSet = new Set(completed.map((c) => c.name));
    const bankSet = new Set<string>();
    bankSoal.forEach((b) => {
      if (filterJenis !== 'SEMUA' && b.jenis_tes.toUpperCase() !== filterJenis) return;
      const m = (b.mapel || '').trim();
      if (m && !completedSet.has(m)) {
        bankSet.add(m);
      }
    });

    return {
      completedMapels: completed,
      bankOnlyMapels: Array.from(bankSet).sort((a, b) => a.localeCompare(b)),
    };
  }, [bankSoal, filterJenis, hasilUjian]);

  const filtered = useMemo(() => {
    return hasilUjian.filter((r) => {
      if (filterJenis !== 'SEMUA' && r.jenis_tes.toUpperCase() !== filterJenis) return false;
      if (filterMapel !== 'SEMUA' && (r.mapel || '').trim() !== filterMapel) return false;
      return true;
    });
  }, [filterJenis, filterMapel, hasilUjian]);

  const emptyIdentityRows = useMemo(
    () =>
      filtered.filter(
        (r) => !String(r.nama_siswa || '').trim() && !String(r.mapel || '').trim()
      ),
    [filtered]
  );

  const toggleRowSelection = (row: HasilUjianRow) => {
    const key = getHasilRowKey(row);
    setSelectedRowKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((r) => selectedRowKeys.includes(getHasilRowKey(r)));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filtered.map(getHasilRowKey));
      setSelectedRowKeys((prev) => prev.filter((k) => !filteredSet.has(k)));
    } else {
      const next = new Set(selectedRowKeys);
      filtered.forEach((r) => next.add(getHasilRowKey(r)));
      setSelectedRowKeys(Array.from(next));
    }
  };

  const selectedFilteredRows = useMemo(
    () => filtered.filter((r) => selectedRowKeys.includes(getHasilRowKey(r))),
    [filtered, selectedRowKeys]
  );

  const handleConfirmDelete = async () => {
    if (!pendingDeleteTargets || pendingDeleteTargets.length === 0) return;
    setIsDeleting(true);
    const ok = await onDeleteHasil(pendingDeleteTargets);
    setIsDeleting(false);
    if (ok) {
      const removedSet = new Set(pendingDeleteTargets.map(getHasilRowKey));
      setSelectedRowKeys((prev) => prev.filter((k) => !removedSet.has(k)));
      setPendingDeleteTargets(null);
      setSelectedIdx(0);
    }
  };

  // Statistics per jenis tes & filtered
  const stats = useMemo(() => {
    const total = filtered.length;
    const lulus = filtered.filter((r) => r.status.toLowerCase() === 'lulus').length;
    const remedial = filtered.filter((r) => r.status.toLowerCase() === 'remedial').length;
    const menunggu = filtered.filter((r) => r.status.toLowerCase().includes('menunggu')).length;
    const avg =
      total > 0
        ? (filtered.reduce((acc, r) => acc + (Number(r.skor) || 0), 0) / total).toFixed(1)
        : '0.0';
    return { total, lulus, remedial, menunggu, avg };
  }, [filtered]);

  const statsByJenis = useMemo(() => {
    return (['UH', 'STS', 'SAS', 'SAT'] as const).map((jenis) => {
      const subset = hasilUjian.filter((r) => r.jenis_tes.toUpperCase() === jenis);
      const total = subset.length;
      const lulus = subset.filter((r) => r.status.toLowerCase() === 'lulus').length;
      const remedial = subset.filter((r) => r.status.toLowerCase() === 'remedial').length;
      const avg =
        total > 0
          ? (subset.reduce((acc, r) => acc + (Number(r.skor) || 0), 0) / total).toFixed(1)
          : '0.0';
      return { jenis, total, lulus, remedial, avg };
    });
  }, [hasilUjian]);

  // Matrix columns derived from unique question IDs in filtered set
  const matrixQuestions = useMemo(() => {
    const ids: string[] = [];
    filtered.forEach((r) => {
      const parsed = parseDetailJawaban(r.detail_jawaban);
      parsed.items.forEach((item) => {
        if (item.id_soal && !ids.includes(item.id_soal)) {
          ids.push(item.id_soal);
        }
      });
    });
    return ids;
  }, [filtered]);

  const activeSignatorySettings: AppSettings = {
    ...settings,
    nama_kepsek: namaKepsek,
    nip_kepsek: nipKepsek,
    nama_guru: namaGuru,
    nip_guru: nipGuru,
  };

  const handleSaveSignatories = async () => {
    setSavingSignatory(true);
    const ok = await onSaveSignatories({
      nama_kepsek: namaKepsek.trim(),
      nip_kepsek: nipKepsek.trim(),
      nama_guru: namaGuru.trim(),
      nip_guru: nipGuru.trim(),
    });
    setIsSignatoryDirty(false);
    setSavingSignatory(false);
    const timeLabel = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setSignatorySavedNote(
      ok && connectionMode === 'live'
        ? `Tersimpan permanen ke Pengaturan server & browser (${timeLabel})`
        : `Tersimpan di cadangan lokal browser (${timeLabel})`
    );
  };

  const signatoryPersistenceStatus = useMemo(() => {
    if (isSignatoryDirty) {
      return {
        tone: 'amber' as const,
        label: 'Ada perubahan belum disimpan — klik Simpan Identitas Pengesahan',
      };
    }
    const serverHasSignatory = pengaturanRows.some(
      (r) =>
        (r.kunci_pengaturan === 'nama_kepsek' || r.kunci_pengaturan === 'nama_guru') &&
        String(r.nilai || '').trim() !== ''
    );
    const localBackup = getSavedSignatoriesLocal();
    const hasValues = Boolean(
      settings.nama_kepsek || settings.nama_guru || settings.nip_kepsek || settings.nip_guru
    );
    if (signatorySavedNote) {
      return { tone: 'emerald' as const, label: signatorySavedNote };
    }
    if (serverHasSignatory) {
      return {
        tone: 'emerald' as const,
        label: 'Tersimpan di sheet Pengaturan server & cadangan browser',
      };
    }
    if (localBackup && hasValues) {
      return {
        tone: 'sky' as const,
        label: 'Terisi otomatis dari cadangan tersimpan di browser',
      };
    }
    return {
      tone: 'slate' as const,
      label: 'Belum ada data pengesahan tersimpan',
    };
  }, [
    isSignatoryDirty,
    pengaturanRows,
    settings.nama_guru,
    settings.nama_kepsek,
    settings.nip_guru,
    settings.nip_kepsek,
    signatorySavedNote,
  ]);

  const handleExportCsv = () => {
    const headers = [
      'Timestamp',
      'Nama Siswa',
      'No Absen',
      'NISN',
      'Tanggal Lahir',
      'Jenis Tes',
      'Mapel',
      'Paket',
      'Skor Otomatis',
      'Skor Uraian',
      'Skor Akhir',
      'Status',
      'Pelanggaran',
      'Catatan Guru',
    ];
    const rows = filtered.map((r) => {
      const parsed = parseDetailJawaban(r.detail_jawaban);
      return [
        r.timestamp,
        r.nama_siswa,
        r.no_absen,
        parsed.nisn,
        r.tanggal_lahir,
        r.jenis_tes,
        r.mapel,
        r.paket,
        r.skor_otomatis,
        r.skor_uraian,
        r.skor,
        r.status,
        r.pelanggaran,
        r.catatan_guru,
      ];
    });
    downloadTextFile(
      `Rekap_Hasil_Kelas5_${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(headers, rows),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportJson = () => {
    downloadTextFile(
      `Rekap_Hasil_Kelas5_${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(filtered, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const safeSelected = filtered[selectedIdx] || filtered[0] || null;

  useEffect(() => {
    if (!safeSelected) {
      setInlineScores({});
      setInlineCatatan('');
      return;
    }
    const parsed = parseDetailJawaban(safeSelected.detail_jawaban);
    const nextScores: Record<string, number> = {};
    parsed.items.forEach((it) => {
      if (isEssayType(it.tipe_soal)) {
        nextScores[it.id_soal] = Number(it.skor_didapat) || 0;
      }
    });
    setInlineScores(nextScores);
    setInlineCatatan(safeSelected.catatan_guru || '');
  }, [safeSelected]);

  const handleSaveInlineKoreksi = async () => {
    if (!safeSelected || !onUpdateKoreksi) return;
    setSavingInline(true);
    const parsed = parseDetailJawaban(safeSelected.detail_jawaban);
    let totalBobot = 0;
    let earnedObj = 0;
    let earnedOpen = 0;

    const updatedItems = parsed.items.map((it) => {
      const bobot = Number(it.bobot) > 0 ? Number(it.bobot) : 10;
      totalBobot += bobot;
      if (isEssayType(it.tipe_soal)) {
        const val =
          inlineScores[it.id_soal] !== undefined
            ? Number(inlineScores[it.id_soal])
            : Number(it.skor_didapat) || 0;
        const clamped = Math.max(0, Math.min(bobot, Number.isFinite(val) ? val : 0));
        earnedOpen += clamped;
        return {
          ...it,
          skor_didapat: clamped,
          is_correct: clamped >= bobot * 0.6,
        };
      }
      earnedObj += Number(it.skor_didapat) || 0;
      return it;
    });

    const safeTotal = totalBobot > 0 ? totalBobot : 100;
    const skorOtomatis = Math.round((earnedObj / safeTotal) * 100);
    const skorUraian = Math.round((earnedOpen / safeTotal) * 100);
    const totalSkor = Math.min(100, skorOtomatis + skorUraian);
    const nextStatus = totalSkor >= settings.kktp ? 'Lulus' : 'Remedial';

    await onUpdateKoreksi({
      ...safeSelected,
      skor_otomatis: skorOtomatis,
      skor_uraian: skorUraian,
      skor: totalSkor,
      status: nextStatus,
      catatan_guru: inlineCatatan.trim(),
      detail_jawaban: stringifyDetailJawaban(parsed.nisn, updatedItems),
    });
    setSavingInline(false);
  };

  return (
    <div className="space-y-6">
      {/* Per Jenis Tes Summary Table */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statsByJenis.map((s) => (
          <div key={s.jenis} className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span className="font-bold text-slate-800">Statistik {s.jenis}</span>
              <span className="tabular-nums">Rata-rata: {s.avg}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
              <div>
                <div className="text-xs text-slate-500">Peserta</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums">{s.total}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Lulus</div>
                <div className="text-lg font-bold text-emerald-700 tabular-nums">{s.lulus}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Remedial</div>
                <div className="text-lg font-bold text-red-700 tabular-nums">{s.remedial}</div>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Signatories / Pengesahan Identity */}
      <section className="no-print bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Identitas Pengesahan Laporan (.doc &amp; Cetak)
            </h3>
            <p className="text-xs text-slate-500">
              Otomatis disimpan ke Google Apps Script (sheet Pengaturan) &amp; cadangan browser agar tidak hilang.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                signatoryPersistenceStatus.tone === 'emerald'
                  ? 'text-emerald-700'
                  : signatoryPersistenceStatus.tone === 'sky'
                    ? 'text-sky-700'
                    : signatoryPersistenceStatus.tone === 'amber'
                      ? 'text-amber-700'
                      : 'text-slate-500'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{signatoryPersistenceStatus.label}</span>
            </span>

            <button
              type="button"
              onClick={handleSaveSignatories}
              disabled={savingSignatory}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {savingSignatory ? 'Menyimpan...' : 'Simpan Identitas Pengesahan'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Nama Kepala Sekolah
            </label>
            <input
              type="text"
              value={namaKepsek}
              onChange={(e) => {
                setNamaKepsek(e.target.value);
                setIsSignatoryDirty(true);
                setSignatorySavedNote('');
              }}
              placeholder="Nama lengkap & gelar"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              NIP Kepala Sekolah
            </label>
            <input
              type="text"
              value={nipKepsek}
              onChange={(e) => {
                setNipKepsek(e.target.value);
                setIsSignatoryDirty(true);
                setSignatorySavedNote('');
              }}
              placeholder="19xxxxxxxxxxxxxx"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:border-sky-500 focus:outline-none font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Nama Guru / Wali Kelas 5
            </label>
            <input
              type="text"
              value={namaGuru}
              onChange={(e) => {
                setNamaGuru(e.target.value);
                setIsSignatoryDirty(true);
                setSignatorySavedNote('');
              }}
              placeholder="Nama lengkap & gelar"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              NIP Guru / Wali Kelas
            </label>
            <input
              type="text"
              value={nipGuru}
              onChange={(e) => {
                setNipGuru(e.target.value);
                setIsSignatoryDirty(true);
                setSignatorySavedNote('');
              }}
              placeholder="19xxxxxxxxxxxxxx"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:border-sky-500 focus:outline-none font-mono-tabular"
            />
          </div>
        </div>
      </section>

      {/* Filter & Export Action Bar */}
      <section className="no-print bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
            {(['SEMUA', 'UH', 'STS', 'SAS', 'SAT'] as const).map((j) => (
              <button
                key={j}
                type="button"
                onClick={() => setFilterJenis(j)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  filterJenis === j
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {j}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-700 whitespace-nowrap">Mapel:</label>
            <select
              value={filterMapel}
              onChange={(e) => setFilterMapel(e.target.value)}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:outline-none"
            >
              <option value="SEMUA">Semua Mapel</option>
              {completedMapels.length > 0 && (
                <optgroup label="Mapel Sudah Dikerjakan">
                  {completedMapels.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name} ({m.count})
                    </option>
                  ))}
                </optgroup>
              )}
              {bankOnlyMapels.length > 0 && (
                <optgroup label="Mapel di Bank Soal">
                  {bankOnlyMapels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                viewMode === 'all' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Seluruh Siswa
            </button>
            <button
              type="button"
              onClick={() => setViewMode('per_student')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                viewMode === 'per_student' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" /> Per Siswa Lengkap
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrik')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                viewMode === 'matrik' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              Matrik Respon
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak / PDF
          </button>
          <button
            type="button"
            onClick={() =>
              onPreviewDoc(
                buildRekapAllDocSpec(
                  filtered,
                  activeSignatorySettings,
                  `${filterJenis} · ${filterMapel}`
                )
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 text-xs font-bold cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" /> Pratinjau KOP
          </button>
          <button
            type="button"
            onClick={() =>
              downloadDocReport(
                buildRekapAllDocSpec(
                  filtered,
                  activeSignatorySettings,
                  `${filterJenis} · ${filterMapel}`
                ),
                activeSignatorySettings
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 text-white hover:bg-sky-700 text-xs font-bold cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" /> Unduh Detail (.doc)
          </button>
        </div>
      </section>

      {/* Active Filtered Stats Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-5 gap-4 text-center">
        <div>
          <div className="text-xs text-slate-500">Total Peserta</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">{stats.total}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Lulus (≥ {settings.kktp})</div>
          <div className="text-xl font-bold text-emerald-700 tabular-nums">{stats.lulus}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Perlu Remedial</div>
          <div className="text-xl font-bold text-red-700 tabular-nums">{stats.remedial}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Menunggu Koreksi</div>
          <div className="text-xl font-bold text-amber-700 tabular-nums">{stats.menunggu}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Rata-rata Skor</div>
          <div className="text-xl font-bold text-sky-700 tabular-nums">{stats.avg}</div>
        </div>
      </div>

      {/* Data Views */}
      {viewMode === 'all' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {(selectedFilteredRows.length > 0 || emptyIdentityRows.length > 0) && (
            <div className="no-print px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-600">
                {selectedFilteredRows.length > 0 ? (
                  <span>
                    <strong className="text-slate-900">{selectedFilteredRows.length}</strong> data
                    rekap dipilih
                  </span>
                ) : (
                  <span>
                    Ditemukan{' '}
                    <strong className="text-amber-700">{emptyIdentityRows.length}</strong> baris
                    kosong tanpa nama siswa
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {emptyIdentityRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteTargets(emptyIdentityRows)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-bold text-amber-900 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Bersihkan Baris Kosong (
                    {emptyIdentityRows.length})
                  </button>
                )}
                {selectedFilteredRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteTargets(selectedFilteredRows)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Hapus Terpilih ({selectedFilteredRows.length})
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="no-print py-3 px-3 text-center w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      aria-label="Pilih semua baris"
                      className="cursor-pointer"
                    />
                  </th>
                  <th className="text-left py-3 px-4 font-bold">No</th>
                  <th className="text-left py-3 px-4 font-bold">Siswa &amp; Identitas</th>
                  <th className="text-left py-3 px-4 font-bold">Tes / Mapel / Paket</th>
                  <th className="text-right py-3 px-4 font-bold">Objektif</th>
                  <th className="text-right py-3 px-4 font-bold">Uraian</th>
                  <th className="text-right py-3 px-4 font-bold">Skor</th>
                  <th className="text-left py-3 px-4 font-bold">Status</th>
                  <th className="no-print text-right py-3 px-4 font-bold">Aksi &amp; Laporan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-500">
                      Belum ada hasil ujian pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r, idx) => {
                    const parsed = parseDetailJawaban(r.detail_jawaban);
                    const rowKey = getHasilRowKey(r);
                    const isChecked = selectedRowKeys.includes(rowKey);
                    return (
                      <tr
                        key={`${rowKey}-${idx}`}
                        className={isChecked ? 'bg-sky-50/50' : 'hover:bg-slate-50'}
                      >
                        <td className="no-print py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowSelection(r)}
                            aria-label={`Pilih ${r.nama_siswa || 'baris'}`}
                            className="cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4 tabular-nums text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">
                            {r.nama_siswa || <span className="text-slate-400 italic">(Tanpa Nama)</span>}
                          </div>
                          <div className="text-xs text-slate-500">
                            Absen {r.no_absen || '-'} · {formatTanggalIndo(r.tanggal_lahir) || '-'}
                            {parsed.nisn ? ` · NISN ${parsed.nisn}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800">
                            {r.jenis_tes || '-'} · {r.mapel || '-'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {r.paket || '-'} · Pelanggaran: {r.pelanggaran}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">{r.skor_otomatis}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{r.skor_uraian}</td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">
                          {r.skor}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-bold ${
                              r.status.toLowerCase() === 'lulus'
                                ? 'text-emerald-700'
                                : r.status.toLowerCase().includes('menunggu')
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="no-print py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedIdx(idx);
                                setViewMode('per_student');
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              Rincian
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewDoc(buildRekapSingleDocSpec(r, activeSignatorySettings))
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-sky-800 text-xs font-medium hover:bg-sky-100 cursor-pointer whitespace-nowrap"
                            >
                              Pratinjau
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                downloadDocReport(
                                  buildRekapSingleDocSpec(r, activeSignatorySettings),
                                  activeSignatorySettings
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                            >
                              Unduh (.doc)
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteTargets([r])}
                              title="Hapus data ini"
                              className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewMode === 'per_student' && (
        <div className="space-y-4">
          {filtered.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Belum ada data siswa pada filter ini.
            </div>
          ) : (
            <>
              <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="text-xs font-bold text-slate-700">Pilih Siswa:</label>
                  <select
                    value={selectedIdx}
                    onChange={(e) => setSelectedIdx(Number(e.target.value))}
                    className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                  >
                    {filtered.map((r, i) => (
                      <option key={`${r.timestamp}-${i}`} value={i}>
                        {r.nama_siswa} (Absen {r.no_absen}) — {r.jenis_tes} {r.mapel} ({r.skor})
                      </option>
                    ))}
                  </select>
                </div>
                {safeSelected && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onPreviewDoc(buildRekapSingleDocSpec(safeSelected, activeSignatorySettings))
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-800 text-xs font-bold hover:bg-sky-100 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Pratinjau KOP
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadDocReport(
                          buildRekapSingleDocSpec(safeSelected, activeSignatorySettings),
                          activeSignatorySettings
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> Unduh Perorangan (.doc)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteTargets([safeSelected])}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus Data Ini
                    </button>
                  </div>
                )}
              </div>

              {safeSelected && (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                    <div>
                      <div className="text-xs text-slate-500">
                        {safeSelected.jenis_tes} · {safeSelected.mapel} · {safeSelected.paket} ·{' '}
                        {formatTimestampIndo(safeSelected.timestamp)}
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mt-0.5">
                        {safeSelected.nama_siswa} (Absen {safeSelected.no_absen})
                      </h3>
                      <div className="text-xs text-slate-600">
                        Tanggal Lahir: {formatTanggalIndo(safeSelected.tanggal_lahir)} · NISN:{' '}
                        {parseDetailJawaban(safeSelected.detail_jawaban).nisn || '-'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Skor Akhir / Status</div>
                      <div className="text-2xl font-bold text-slate-900 tabular-nums">
                        {safeSelected.skor}{' '}
                        <span className="text-sm font-bold text-sky-700">({safeSelected.status})</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900">
                      Analisis Butir Soal &amp; Koreksi Langsung Per Siswa
                    </h4>
                    {onUpdateKoreksi &&
                      parseDetailJawaban(safeSelected.detail_jawaban).items.some((it) =>
                        isEssayType(it.tipe_soal)
                      ) && (
                        <button
                          type="button"
                          onClick={handleSaveInlineKoreksi}
                          disabled={savingInline}
                          className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingInline ? 'Menyimpan...' : 'Simpan Nilai Jawaban Terbuka'}
                        </button>
                      )}
                  </div>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs sm:text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 text-center font-bold w-10">No</th>
                          <th className="py-2.5 px-3 text-left font-bold">ID &amp; Tipe</th>
                          <th className="py-2.5 px-3 text-left font-bold">Pertanyaan</th>
                          <th className="py-2.5 px-3 text-left font-bold">Jawaban Siswa</th>
                          <th className="py-2.5 px-3 text-left font-bold">Kunci</th>
                          <th className="py-2.5 px-3 text-right font-bold">Skor</th>
                          <th className="py-2.5 px-3 text-left font-bold">Hasil</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {parseDetailJawaban(safeSelected.detail_jawaban).items.map((item, i) => {
                          const isOpen = isEssayType(item.tipe_soal);
                          const currentVal =
                            inlineScores[item.id_soal] !== undefined
                              ? inlineScores[item.id_soal]
                              : Number(item.skor_didapat) || 0;
                          return (
                            <tr key={`${item.id_soal}-${i}`}>
                              <td className="py-2.5 px-3 text-center tabular-nums">{i + 1}</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div className="font-mono-tabular font-bold">{item.id_soal}</div>
                                <div className="text-xs text-slate-500">{item.tipe_soal}</div>
                              </td>
                              <td className="py-2.5 px-3 max-w-xs whitespace-pre-line">
                                {item.pertanyaan}
                              </td>
                              <td className="py-2.5 px-3 font-medium whitespace-pre-line">
                                {item.jawaban_siswa || '-'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 whitespace-pre-line">
                                {item.kunci}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums font-bold">
                                {isOpen && onUpdateKoreksi ? (
                                  <div className="inline-flex items-center gap-1 justify-end">
                                    <input
                                      type="number"
                                      min={0}
                                      max={item.bobot}
                                      step="0.5"
                                      value={currentVal}
                                      onChange={(e) =>
                                        setInlineScores((prev) => ({
                                          ...prev,
                                          [item.id_soal]: Number(e.target.value),
                                        }))
                                      }
                                      className="no-print w-16 px-2 py-1 text-xs rounded-lg border border-sky-300 bg-sky-50/50 text-right font-bold tabular-nums focus:outline-none focus:border-sky-600"
                                    />
                                    <span className="text-slate-500">/ {item.bobot}</span>
                                  </div>
                                ) : (
                                  <span>
                                    {item.skor_didapat} / {item.bobot}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                {isOpen ? (
                                  <span className="text-amber-700 font-bold">Terbuka</span>
                                ) : item.is_correct === true ? (
                                  <span className="text-emerald-700 font-bold">Benar</span>
                                ) : item.is_correct === false ? (
                                  <span className="text-red-700 font-bold">Salah</span>
                                ) : (
                                  <span className="text-amber-700 font-bold">Uraian</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {onUpdateKoreksi &&
                    parseDetailJawaban(safeSelected.detail_jawaban).items.some((it) =>
                      isEssayType(it.tipe_soal)
                    ) && (
                      <div className="no-print flex flex-col sm:flex-row sm:items-end gap-3 pt-1">
                        <div className="flex-1">
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Catatan Guru (Opsional)
                          </label>
                          <input
                            type="text"
                            value={inlineCatatan}
                            onChange={(e) => setInlineCatatan(e.target.value)}
                            placeholder="Tambahkan umpan balik langsung..."
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-sky-500 focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveInlineKoreksi}
                          disabled={savingInline}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingInline ? 'Menyimpan...' : 'Simpan Nilai & Hitung Skor'}
                        </button>
                      </div>
                    )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {viewMode === 'matrik' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Matrik Respon Siswa per Butir Soal
            </h3>
            <span className="text-xs text-slate-500">
              ✓ Benar · ✕ Salah · ~ Parsial/Uraian
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 text-left font-bold sticky left-0 bg-slate-50">
                    Nama Siswa
                  </th>
                  {matrixQuestions.map((idSoal) => (
                    <th key={idSoal} className="py-2.5 px-2 text-center font-mono-tabular font-bold">
                      {idSoal}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right font-bold">Skor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((r, rIdx) => {
                  const items = parseDetailJawaban(r.detail_jawaban).items;
                  const map = new Map(items.map((it) => [it.id_soal, it]));
                  return (
                    <tr key={`${r.nama_siswa}-${rIdx}`}>
                      <td className="py-2.5 px-3 font-medium text-slate-900 sticky left-0 bg-white whitespace-nowrap">
                        {r.nama_siswa} ({r.no_absen})
                      </td>
                      {matrixQuestions.map((idSoal) => {
                        const it = map.get(idSoal);
                        if (!it) {
                          return (
                            <td key={idSoal} className="py-2.5 px-2 text-center text-slate-300">
                              -
                            </td>
                          );
                        }
                        if (it.is_correct === true) {
                          return (
                            <td
                              key={idSoal}
                              className="py-2.5 px-2 text-center font-bold text-emerald-700 bg-emerald-50/40"
                            >
                              ✓
                            </td>
                          );
                        }
                        if (it.is_correct === false && it.skor_didapat === 0) {
                          return (
                            <td
                              key={idSoal}
                              className="py-2.5 px-2 text-center font-bold text-red-700 bg-red-50/40"
                            >
                              ✕
                            </td>
                          );
                        }
                        return (
                          <td
                            key={idSoal}
                            className="py-2.5 px-2 text-center font-mono-tabular font-bold text-amber-700 bg-amber-50/40"
                          >
                            {it.skor_didapat}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums">{r.skor}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* Delete Confirmation Modal */}
      {pendingDeleteTargets && pendingDeleteTargets.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-700">
                <AlertTriangle className="w-5 h-5" />
                <h4 className="text-base font-bold">Konfirmasi Hapus Data Rekap</h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingDeleteTargets(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Anda akan menghapus{' '}
              <strong className="text-slate-900">{pendingDeleteTargets.length}</strong> data hasil
              evaluasi dari rekapan.
              {pendingDeleteTargets.length === 1 && (
                <span className="block mt-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800">
                  <strong>{pendingDeleteTargets[0].nama_siswa || '(Tanpa Nama)'}</strong> · Absen{' '}
                  {pendingDeleteTargets[0].no_absen || '-'} ·{' '}
                  {pendingDeleteTargets[0].jenis_tes || '-'} {pendingDeleteTargets[0].mapel || '-'}
                </span>
              )}
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingDeleteTargets(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
