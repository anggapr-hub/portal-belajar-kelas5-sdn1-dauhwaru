import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  FolderLock,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import codeGsSource from '../../Code.gs?raw';
import {
  AppSettings,
  BankSoalRow,
  ConnectionMode,
  GasingAnnotationArtifact,
  HasilGasingRow,
  HasilUjianRow,
  KisiKisiRow,
  MateriRow,
  PortalDatabase,
  SoalGasingRow,
} from '../types/portal';
import {
  getAdminDocsPin,
  getHasilRowKey,
  markHasilRowsDeleted,
  postGasAction,
  saveGasingCorrectionLocal,
  saveKoreksiOverride,
  saveSignatoriesLocal,
  settingsToRows,
} from '../services/gasApi';
import { downloadTextFile } from '../utils/helpers';
import { DocReportSpec } from '../utils/docExport';
import { BackToHomeBar, ConnectionStatusStrip, PortalFooter, SchoolLogo } from './PortalChrome';
import { DocPreviewModal } from './DocPreviewModal';
import { GuruRekapTab } from './guru/GuruRekapTab';
import { GuruKoreksiUraianTab } from './guru/GuruKoreksiUraianTab';
import { GuruGasingTab } from './guru/GuruGasingTab';
import { GuruAnalisisTab } from './guru/GuruAnalisisTab';
import { GuruBankSoalTab, GuruKisiKisiTab, GuruMateriTab } from './guru/GuruCrudTabs';
import { GuruAdministrasiTab } from './guru/GuruAdministrasiTab';

type GuruMode = 'penilaian' | 'administrasi';

type GuruTabId =
  | 'rekap'
  | 'koreksi_uraian'
  | 'gasing'
  | 'analisis'
  | 'bank_soal'
  | 'materi'
  | 'kisi_kisi';

interface GuruPanelViewProps {
  db: PortalDatabase;
  settings: AppSettings;
  connectionMode: ConnectionMode;
  isRefreshing: boolean;
  lastSyncedAt?: Date | null;
  onRefresh: () => void;
  onBack: () => void;
  onUpdateDb: (updater: (prev: PortalDatabase) => PortalDatabase) => void;
  errorMessage?: string;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 cursor-pointer select-none"
    >
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors ${
          checked ? 'bg-emerald-600' : 'bg-slate-300'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
      <span className="text-xs font-medium text-slate-800 whitespace-nowrap">{label}</span>
    </button>
  );
}

export function GuruPanelView({
  db,
  settings,
  connectionMode,
  isRefreshing,
  lastSyncedAt,
  onRefresh,
  onBack,
  onUpdateDb,
  errorMessage,
}: GuruPanelViewProps) {
  const [activeMode, setActiveMode] = useState<GuruMode>('penilaian');
  const [penilaianUnlocked, setPenilaianUnlocked] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [activeTab, setActiveTab] = useState<GuruTabId>('rekap');

  const [kktpDraft, setKktpDraft] = useState(String(settings.kktp));
  const [tokenEvaluasiDraft, setTokenEvaluasiDraft] = useState(settings.token_evaluasi || '');
  const [previewDocSpec, setPreviewDocSpec] = useState<DocReportSpec | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const tabSectionRef = useRef<HTMLDivElement | null>(null);

  const handleNavigateKpiCard = (tabId: GuruTabId) => {
    setActiveTab(tabId);
    window.setTimeout(() => {
      tabSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  useEffect(() => {
    setKktpDraft(String(settings.kktp));
  }, [settings.kktp]);

  useEffect(() => {
    setTokenEvaluasiDraft(settings.token_evaluasi || '');
  }, [settings.token_evaluasi]);

  const kpiStats = useMemo(() => {
    const pendingUraian = db.HasilUjian.filter((r) =>
      String(r.status || '').toLowerCase().includes('menunggu')
    ).length;
    const pendingGasing = db.HasilGasing.filter((r) =>
      String(r.status || '').toLowerCase().includes('menunggu')
    ).length;
    const avgScore =
      db.HasilUjian.length > 0
        ? Math.round(
            (db.HasilUjian.reduce((acc, r) => acc + (Number(r.skor) || 0), 0) /
              db.HasilUjian.length) *
              10
          ) / 10
        : 0;
    return {
      totalMateri: db.Materi.length,
      totalSoal: db.BankSoal.length,
      totalKisi: db.KisiKisi.length,
      totalHasil: db.HasilUjian.length,
      pendingUraian,
      avgScore,
      totalGasingHasil: db.HasilGasing.length,
      pendingGasing,
    };
  }, [db.Materi, db.BankSoal, db.KisiKisi, db.HasilUjian, db.HasilGasing]);

  // Change PIN modal
  const [showPinModal, setShowPinModal] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinModalErr, setPinModalErr] = useState('');

  // Delete all data modal (dataset selection + layered PIN confirmation)
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);
  const [deleteTargets, setDeleteTargets] = useState<string[]>(['HasilUjian', 'HasilGasing']);
  const [deletePin1, setDeletePin1] = useState('');
  const [deletePin2, setDeletePin2] = useState('');
  const [deleteErr, setDeleteErr] = useState('');

  // Code.gs modal
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const isCurrentModeUnlocked =
    activeMode === 'penilaian' ? penilaianUnlocked : adminUnlocked;

  const handleSelectMode = (nextMode: GuruMode) => {
    setActiveMode(nextMode);
    setPinInput('');
    setPinError('');
  };

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const entered = pinInput.trim();
    if (activeMode === 'penilaian') {
      if (entered === settings.pin_guru.trim()) {
        setPenilaianUnlocked(true);
        setPinInput('');
        setPinError('');
        setKktpDraft(String(settings.kktp));
      } else {
        setPinError('PIN Panel Guru tidak sesuai. Periksa kembali PIN pada sheet Pengaturan.');
      }
      return;
    }

    if (entered === getAdminDocsPin()) {
      setAdminUnlocked(true);
      setPinInput('');
      setPinError('');
    } else {
      setPinError('PIN Administrasi Guru tidak sesuai. Silakan periksa kembali PIN Administrasi Anda.');
    }
  };

  const handleVerifyAdminPin = (candidate: string): boolean => {
    if (candidate.trim() === getAdminDocsPin()) {
      setAdminUnlocked(true);
      return true;
    }
    return false;
  };

  const handleLockAdminTab = () => {
    setAdminUnlocked(false);
    setPinInput('');
    setPinError('');
    flashToast('Akses dokumen Administrasi Guru dikunci kembali.');
  };

  const handleReturnToAccessGate = () => {
    setPenilaianUnlocked(false);
    setAdminUnlocked(false);
    setPinInput('');
    setPinError('');
  };

  const saveSettingsPartial = async (
    patch: Partial<AppSettings>,
    label = 'Pengaturan'
  ): Promise<boolean> => {
    const nextSettings: AppSettings = { ...settings, ...patch };
    const nextRows = settingsToRows(nextSettings);
    const hasSignatoryChange =
      patch.nama_kepsek !== undefined ||
      patch.nip_kepsek !== undefined ||
      patch.nama_guru !== undefined ||
      patch.nip_guru !== undefined;

    if (hasSignatoryChange) {
      saveSignatoriesLocal({
        nama_kepsek: nextSettings.nama_kepsek,
        nip_kepsek: nextSettings.nip_kepsek,
        nama_guru: nextSettings.nama_guru,
        nip_guru: nextSettings.nip_guru,
        savedToServer: false,
      });
    }

    onUpdateDb((prev) => ({ ...prev, Pengaturan: nextRows }));
    const res = await postGasAction(
      'saveSettings',
      { rows: nextRows, ...nextSettings },
      connectionMode === 'live'
    );

    if (hasSignatoryChange && res.ok && connectionMode === 'live') {
      saveSignatoriesLocal({
        nama_kepsek: nextSettings.nama_kepsek,
        nip_kepsek: nextSettings.nip_kepsek,
        nama_guru: nextSettings.nama_guru,
        nip_guru: nextSettings.nip_guru,
        savedToServer: true,
      });
    }

    flashToast(
      res.ok
        ? connectionMode === 'live'
          ? `${label} berhasil disimpan permanen ke server & browser.`
          : `${label} tersimpan ke cadangan lokal browser.`
        : hasSignatoryChange
          ? `${label} dicadangkan di browser (${res.message || 'server belum merespons'}).`
          : res.message || 'Gagal menyimpan pengaturan.'
    );
    return res.ok;
  };

  const handleUpdateKktp = () => {
    const val = Math.max(0, Math.min(100, Number(kktpDraft) || 75));
    setKktpDraft(String(val));
    saveSettingsPartial({ kktp: val }, 'KKTP');
  };

  const handleUpdateTokenEvaluasi = () => {
    const clean = tokenEvaluasiDraft.trim().toUpperCase();
    setTokenEvaluasiDraft(clean);
    saveSettingsPartial({ token_evaluasi: clean }, 'Token Evaluasi');
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinModalErr('');
    if (oldPin.trim() !== settings.pin_guru.trim()) {
      setPinModalErr('PIN lama tidak sesuai.');
      return;
    }
    if (newPin.trim().length < 4) {
      setPinModalErr('PIN baru minimal 4 karakter.');
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      setPinModalErr('Konfirmasi PIN baru tidak cocok.');
      return;
    }
    await saveSettingsPartial({ pin_guru: newPin.trim() }, 'PIN Panel Guru');
    setShowPinModal(false);
    setOldPin('');
    setNewPin('');
    setConfirmPin('');
  };

  const handleDownloadAllJson = () => {
    downloadTextFile(
      `Backup_Portal_SDN1DauhWaru_Kls5_${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(db, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const toggleDeleteTarget = (sheet: string) => {
    setDeleteTargets((prev) =>
      prev.includes(sheet) ? prev.filter((x) => x !== sheet) : [...prev, sheet]
    );
  };

  const handleConfirmLayeredDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteErr('');
    if (deleteStep === 1) {
      if (deleteTargets.length === 0) {
        setDeleteErr('Pilih minimal satu dataset yang akan dihapus.');
        return;
      }
      if (deletePin1.trim() !== settings.pin_guru.trim()) {
        setDeleteErr('PIN konfirmasi pertama salah.');
        return;
      }
      setDeleteStep(2);
      return;
    }

    if (deletePin2.trim() !== settings.pin_guru.trim()) {
      setDeleteErr('PIN konfirmasi kedua salah. Penghapusan dibatalkan.');
      return;
    }

    const res = await postGasAction(
      'deleteAllData',
      { sheets: deleteTargets },
      connectionMode === 'live'
    );
    if (res.ok) {
      onUpdateDb((prev) => {
        const next = { ...prev };
        deleteTargets.forEach((sh) => {
          if (sh in next) {
            (next as any)[sh] = [];
          }
        });
        return next;
      });
      flashToast(`Dataset (${deleteTargets.join(', ')}) telah dikosongkan.`);
      setShowDeleteModal(false);
      setDeleteStep(1);
      setDeletePin1('');
      setDeletePin2('');
    } else {
      setDeleteErr(res.message || 'Gagal menghapus data di Spreadsheet.');
    }
  };

  // Updaters for child tabs
  const handleUpdateKoreksiUjian = async (updatedRow: HasilUjianRow): Promise<boolean> => {
    const targetKey = getHasilRowKey(updatedRow);
    saveKoreksiOverride(updatedRow);
    onUpdateDb((prev) => ({
      ...prev,
      HasilUjian: prev.HasilUjian.map((r) => (getHasilRowKey(r) === targetKey ? updatedRow : r)),
    }));
    const res = await postGasAction(
      'updateKoreksiUraian',
      {
        timestamp: updatedRow.timestamp,
        nama_siswa: updatedRow.nama_siswa,
        no_absen: updatedRow.no_absen,
        jenis_tes: updatedRow.jenis_tes,
        mapel: updatedRow.mapel,
        paket: updatedRow.paket,
        skor_otomatis: updatedRow.skor_otomatis,
        skor: updatedRow.skor,
        status: updatedRow.status,
        skor_uraian: updatedRow.skor_uraian,
        catatan_guru: updatedRow.catatan_guru,
        detail_jawaban: updatedRow.detail_jawaban,
        row: updatedRow,
      },
      connectionMode === 'live'
    );
    flashToast(res.ok ? 'Koreksi jawaban terbuka tersimpan.' : res.message || 'Gagal memperbarui.');
    return res.ok;
  };

  const handleSaveKoreksiGasing = async (
    updated: HasilGasingRow,
    artifact?: GasingAnnotationArtifact
  ): Promise<boolean> => {
    saveGasingCorrectionLocal(updated, artifact);
    onUpdateDb((prev) => ({
      ...prev,
      HasilGasing: prev.HasilGasing.map((r) =>
        r.timestamp === updated.timestamp &&
        r.nama_siswa === updated.nama_siswa &&
        r.id_soal === updated.id_soal
          ? updated
          : r
      ),
    }));
    const res = await postGasAction(
      'updateKoreksiGasing',
      {
        timestamp: updated.timestamp,
        nama_siswa: updated.nama_siswa,
        no_absen: updated.no_absen,
        id_soal: updated.id_soal,
        skor: updated.skor,
        catatan_guru: updated.catatan_guru,
        status: 'Sudah Dinilai',
        has_annotation: Boolean(artifact?.overlayDataUrl || artifact?.compositeDataUrl),
      },
      connectionMode === 'live'
    );
    flashToast(
      res.ok
        ? 'Nilai & hasil coretan Matematika GASING disimpan.'
        : res.message || 'Gagal menyimpan ke server.'
    );
    return res.ok;
  };

  const replaceSheetHelper = async <T,>(
    sheetName: 'BankSoal' | 'Materi' | 'KisiKisi' | 'SoalGasing' | 'HasilUjian',
    rows: T[]
  ): Promise<boolean> => {
    onUpdateDb((prev) => ({ ...prev, [sheetName]: rows }));
    const res = await postGasAction(
      'replaceSheet',
      { sheetName, rows },
      connectionMode === 'live'
    );
    flashToast(
      res.ok ? `Sheet ${sheetName} diperbarui.` : res.message || `Gagal memperbarui ${sheetName}.`
    );
    return res.ok;
  };

  const handleDeleteHasilUjian = async (targets: HasilUjianRow[]): Promise<boolean> => {
    const targetKeys = new Set(targets.map(getHasilRowKey));
    const nextRows = db.HasilUjian.filter((r) => !targetKeys.has(getHasilRowKey(r)));

    markHasilRowsDeleted(targets);
    onUpdateDb((prev) => ({ ...prev, HasilUjian: nextRows }));

    const resDel = await postGasAction(
      'deleteHasilUjian',
      {
        rows: targets,
        timestamp: targets[0]?.timestamp || '',
        nama_siswa: targets[0]?.nama_siswa || '',
        no_absen: targets[0]?.no_absen || '',
      },
      connectionMode === 'live'
    );

    if (connectionMode === 'live') {
      await postGasAction(
        'replaceSheet',
        { sheetName: 'HasilUjian', rows: nextRows },
        true
      );
    }

    flashToast(
      resDel.ok
        ? `${targets.length} data hasil evaluasi berhasil dihapus.`
        : resDel.message || 'Gagal menghapus data di server.'
    );
    return true;
  };

  if (!isCurrentModeUnlocked) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <header className="bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-2.5">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <SchoolLogo className="w-7 h-7" />
              <span className="text-xs sm:text-sm font-bold text-slate-800">
                Panel Guru · SD Negeri 1 Dauh Waru
              </span>
            </div>
            <ConnectionStatusStrip
              connectionMode={connectionMode}
              isRefreshing={isRefreshing}
              lastSyncedAt={lastSyncedAt}
              onRefresh={onRefresh}
              errorMessage={errorMessage}
            />
          </div>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center p-4 bg-gradient-to-br from-slate-50 via-emerald-50/40 to-sky-50/50">
          <motion.form
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            onSubmit={handleUnlock}
            className="bg-white border border-slate-200/90 rounded-2xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-md shadow-slate-200/60"
          >
            <div className="flex items-center gap-3.5">
              <SchoolLogo className="w-12 h-12 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  <Lock className="w-3.5 h-3.5" /> Akses Terproteksi PIN
                </div>
                <h1 className="text-lg font-bold text-slate-900">Panel Guru</h1>
                <p className="text-xs text-slate-500">
                  Administrasi guru, rekap nilai, koreksi uraian &amp; GASING, bank soal, kisi-kisi
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-amber-50/80 border border-amber-200/90 p-3.5 text-xs text-amber-950 leading-relaxed">
              {activeMode === 'administrasi'
                ? 'Mohon maaf, akses dokumen Administrasi Guru bersifat terbatas dan hanya dapat dibuka oleh guru yang memiliki PIN. Apabila Anda memerlukan dokumen terkait, silakan menghubungi guru yang bersangkutan secara langsung.'
                : 'Mohon maaf, akses Panel Guru bersifat terbatas dan hanya dapat dibuka oleh guru yang memiliki PIN. Apabila Anda memerlukan informasi atau dokumen terkait, silakan menghubungi guru yang bersangkutan secara langsung.'}
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-bold text-slate-700">
                Pilih Tujuan Akses
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSelectMode('penilaian')}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    activeMode === 'penilaian'
                      ? 'border-sky-600 bg-sky-50/80 ring-1 ring-sky-600'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <ClipboardCheck
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      activeMode === 'penilaian' ? 'text-sky-700' : 'text-slate-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">Panel Guru</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Rekap nilai, koreksi uraian &amp; GASING, bank soal, kisi-kisi
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectMode('administrasi')}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    activeMode === 'administrasi'
                      ? 'border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-600'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <FolderLock
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      activeMode === 'administrasi' ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">Akses Administrasi Guru</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Tautan file &amp; folder Google Drive (PIN khusus)
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {activeMode === 'administrasi'
                  ? 'Masukkan PIN Administrasi Guru'
                  : 'Masukkan PIN Panel Guru'}
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder={
                  activeMode === 'administrasi'
                    ? 'PIN khusus Administrasi Guru...'
                    : 'PIN dari sheet Pengaturan...'
                }
                required
                autoFocus
                className="w-full px-4 py-2.5 text-base rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none font-mono-tabular tracking-widest"
              />
            </div>

            {pinError && <p className="text-xs text-red-600 font-medium">{pinError}</p>}

            <button
              type="submit"
              className={`w-full py-2.5 rounded-xl text-white text-sm font-bold transition-colors cursor-pointer ${
                activeMode === 'administrasi'
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-slate-900 hover:bg-slate-800'
              }`}
            >
              {activeMode === 'administrasi'
                ? 'Verifikasi PIN & Buka Administrasi Guru'
                : 'Verifikasi PIN & Masuk Panel Guru'}
            </button>
          </motion.form>

          <BackToHomeBar onBack={onBack} maxWidthClass="max-w-lg" />
        </main>

        <PortalFooter />
      </div>
    );
  }

  const tabs: { id: GuruTabId; label: string }[] = [
    { id: 'rekap', label: 'Rekap Hasil & Pengesahan' },
    { id: 'koreksi_uraian', label: 'Koreksi Jawaban Terbuka' },
    { id: 'gasing', label: 'GASING' },
    { id: 'analisis', label: 'Analisis Butir Soal' },
    { id: 'bank_soal', label: 'Bank Soal' },
    { id: 'materi', label: 'Materi' },
    { id: 'kisi_kisi', label: 'Kisi-Kisi' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Bar */}
      <header className="no-print bg-white/95 backdrop-blur border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        {/* Top Utility Bar */}
        <div className="bg-slate-50/90 border-b border-slate-200/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {activeMode === 'penilaian' && (
                <button
                  type="button"
                  onClick={() => setShowCodeModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Code2 className="w-3.5 h-3.5" /> Code.gs
                </button>
              )}
              {activeMode === 'administrasi' && (
                <button
                  type="button"
                  onClick={() => handleSelectMode('penilaian')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  ← Kembali ke Panel Guru
                </button>
              )}
              <button
                type="button"
                onClick={handleReturnToAccessGate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" /> Kembali ke Pilihan Akses
              </button>
            </div>

            <ConnectionStatusStrip
              connectionMode={connectionMode}
              isRefreshing={isRefreshing}
              lastSyncedAt={lastSyncedAt}
              onRefresh={onRefresh}
              errorMessage={errorMessage}
            />
          </div>
        </div>

        {/* Dedicated Full-Width Headline Row */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center gap-3">
          <SchoolLogo className="w-9 h-9 shrink-0" />
          <div className="min-w-0 flex-1">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              {activeMode === 'administrasi'
                ? 'Administrasi Guru · Kelas 5 SD Negeri 1 Dauh Waru'
                : 'Panel Guru · Kelas 5 SD Negeri 1 Dauh Waru'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeMode === 'administrasi'
                ? 'Ruang khusus dokumen & tautan Google Drive guru (terproteksi PIN Administrasi)'
                : 'Administrasi guru, rekap nilai, koreksi uraian & GASING, bank soal, kisi-kisi'}
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {activeMode === 'penilaian' ? (
          <section className="no-print">
            <button
              type="button"
              onClick={() => handleSelectMode('administrasi')}
              className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 px-5 py-3.5 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-teal-50/70 hover:border-emerald-400 hover:shadow-xs text-left transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-600 text-white shrink-0">
                  <FolderLock className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 leading-snug">
                    Akses Administrasi Guru
                  </div>
                  <div className="text-xs text-slate-600">
                    Kelola tautan file &amp; folder Google Drive guru (terproteksi PIN khusus)
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold shrink-0 whitespace-nowrap self-start sm:self-center">
                Buka Administrasi <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </section>
        ) : (
          <section className="no-print">
            <button
              type="button"
              onClick={() => handleSelectMode('penilaian')}
              className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 px-5 py-3.5 rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50/70 hover:border-sky-400 hover:shadow-xs text-left transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-sky-600 text-white shrink-0">
                  <ClipboardCheck className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 leading-snug">
                    Akses Penilaian Siswa
                  </div>
                  <div className="text-xs text-slate-600">
                    Buka 4 kartu ringkasan (Materi Belajar, Bank Soal &amp; Kisi, Hasil Evaluasi, Matematika GASING) &amp; koreksi nilai
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-700 text-white text-xs font-bold shrink-0 whitespace-nowrap self-start sm:self-center">
                Buka Penilaian <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </section>
        )}

        {toastMsg && (
          <div className="no-print px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
            {toastMsg}
          </div>
        )}

        {activeMode === 'administrasi' ? (
          <GuruAdministrasiTab
            isPinVerified={adminUnlocked}
            onVerifyPin={handleVerifyAdminPin}
            onLockAdminTab={handleLockAdminTab}
            onNotify={flashToast}
          />
        ) : (
          <>
            {/* Dynamic Clickable Teacher Overview KPI Strip */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
        >
          <button
            type="button"
            onClick={() => handleNavigateKpiCard('materi')}
            className={`group text-left bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-2xl p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex items-start justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
              activeTab === 'materi' ? 'ring-2 ring-offset-2 ring-emerald-700' : ''
            }`}
          >
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-emerald-100 uppercase tracking-wider">
                Materi Belajar
              </p>
              <p className="text-2xl font-bold tabular-nums mt-1">{kpiStats.totalMateri}</p>
              <p className="text-xs text-emerald-50/90 mt-1">Tersinkron ke Ruang Belajar</p>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/95 mt-2">
                Kelola Materi <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/20 shrink-0">
              <BookOpen className="w-5 h-5 text-white" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNavigateKpiCard('bank_soal')}
            className={`group text-left bg-gradient-to-br from-sky-600 to-blue-700 text-white rounded-2xl p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex items-start justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              activeTab === 'bank_soal' ? 'ring-2 ring-offset-2 ring-blue-700' : ''
            }`}
          >
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-sky-100 uppercase tracking-wider">
                Bank Soal &amp; Kisi
              </p>
              <p className="text-2xl font-bold tabular-nums mt-1">{kpiStats.totalSoal}</p>
              <p className="text-xs text-sky-50/90 mt-1 tabular-nums">
                {kpiStats.totalKisi} indikator kisi-kisi
              </p>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/95 mt-2">
                Buka Bank Soal <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/20 shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-white" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNavigateKpiCard('rekap')}
            className={`group text-left bg-gradient-to-br from-indigo-600 to-violet-700 text-white rounded-2xl p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex items-start justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 ${
              activeTab === 'rekap' ? 'ring-2 ring-offset-2 ring-indigo-700' : ''
            }`}
          >
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-indigo-100 uppercase tracking-wider">
                Hasil Evaluasi
              </p>
              <p className="text-2xl font-bold tabular-nums mt-1">{kpiStats.totalHasil}</p>
              <p className="text-xs text-indigo-50/90 mt-1 tabular-nums">
                Rata-rata {kpiStats.avgScore} · {kpiStats.pendingUraian} menunggu uraian
              </p>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/95 mt-2">
                Lihat Rekap Nilai <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/20 shrink-0">
              <ClipboardCheck className="w-5 h-5 text-white" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNavigateKpiCard('gasing')}
            className={`group text-left bg-gradient-to-br from-amber-600 to-orange-700 text-white rounded-2xl p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex items-start justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 ${
              activeTab === 'gasing' ? 'ring-2 ring-offset-2 ring-orange-700' : ''
            }`}
          >
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-amber-100 uppercase tracking-wider">
                Matematika GASING
              </p>
              <p className="text-2xl font-bold tabular-nums mt-1">{kpiStats.totalGasingHasil}</p>
              <p className="text-xs text-amber-50/95 mt-1 tabular-nums">
                {kpiStats.pendingGasing} menunggu koreksi foto
              </p>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/95 mt-2">
                Koreksi Foto GASING <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/20 shrink-0">
              <Sparkles className="w-5 h-5 text-white" />
            </span>
          </button>
        </motion.section>

        {/* Top Settings Control Strip */}
        <section className="no-print bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5">
              <ToggleSwitch
                checked={settings.akses_kunci_siswa}
                onChange={(next) =>
                  saveSettingsPartial({ akses_kunci_siswa: next }, 'Akses Kunci Siswa')
                }
                label="Akses Kunci Siswa"
              />

              <ToggleSwitch
                checked={settings.mode_keamanan_ketat}
                onChange={(next) =>
                  saveSettingsPartial({ mode_keamanan_ketat: next }, 'Mode Keamanan Ketat')
                }
                label="Mode Keamanan Ketat"
              />

              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-700 whitespace-nowrap">KKTP:</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={kktpDraft}
                  onChange={(e) => setKktpDraft(e.target.value)}
                  className="w-20 px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 tabular-nums font-bold"
                />
                <button
                  type="button"
                  onClick={handleUpdateKktp}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
                >
                  Simpan
                </button>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                  Token Evaluasi Global:
                </label>
                <input
                  type="text"
                  value={tokenEvaluasiDraft}
                  onChange={(e) => setTokenEvaluasiDraft(e.target.value.toUpperCase())}
                  placeholder="Opsional"
                  className="w-28 px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 font-mono-tabular uppercase"
                />
                <button
                  type="button"
                  onClick={handleUpdateTokenEvaluasi}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                >
                  Set Token
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPinModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" /> Ubah PIN Panel Guru
              </button>

              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} /> Refresh Data
              </button>

              <button
                type="button"
                onClick={handleDownloadAllJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> Unduh Semua Data (JSON)
              </button>

              <button
                type="button"
                onClick={() => {
                  setDeleteStep(1);
                  setDeletePin1('');
                  setDeletePin2('');
                  setDeleteErr('');
                  setShowDeleteModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus Semua Data
              </button>
            </div>
          </div>

        </section>
          </>
        )}

        {activeMode === 'penilaian' && (
        <div ref={tabSectionRef} className="scroll-mt-28 space-y-5">
          <nav className="no-print flex items-center gap-1.5 overflow-x-auto pb-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {/* Tab Viewports */}
          {activeTab === 'rekap' && (
            <GuruRekapTab
              hasilUjian={db.HasilUjian}
              bankSoal={db.BankSoal}
              settings={settings}
              connectionMode={connectionMode}
              pengaturanRows={db.Pengaturan}
              onSaveSignatories={(patch) => saveSettingsPartial(patch, 'Identitas Pengesahan')}
              onDeleteHasil={handleDeleteHasilUjian}
              onUpdateKoreksi={handleUpdateKoreksiUjian}
              onPreviewDoc={setPreviewDocSpec}
            />
          )}

        {activeTab === 'koreksi_uraian' && (
          <GuruKoreksiUraianTab
            hasilUjian={db.HasilUjian}
            settings={settings}
            onUpdateKoreksi={handleUpdateKoreksiUjian}
            onPreviewDoc={setPreviewDocSpec}
          />
        )}

        {activeTab === 'gasing' && (
          <GuruGasingTab
            soalGasing={db.SoalGasing}
            hasilGasing={db.HasilGasing}
            settings={settings}
            onSaveKoreksiGasing={handleSaveKoreksiGasing}
            onSaveSoalGasingList={(next: SoalGasingRow[]) => replaceSheetHelper('SoalGasing', next)}
            onSaveTokenGasing={async (tok) => {
              await saveSettingsPartial({ token_gasing: tok }, 'Token GASING');
            }}
            onPreviewDoc={setPreviewDocSpec}
          />
        )}

        {activeTab === 'analisis' && (
          <GuruAnalisisTab
            bankSoal={db.BankSoal}
            hasilUjian={db.HasilUjian}
            settings={settings}
            onPreviewDoc={setPreviewDocSpec}
          />
        )}

        {activeTab === 'bank_soal' && (
          <GuruBankSoalTab
            bankSoal={db.BankSoal}
            settings={settings}
            onSaveList={(next: BankSoalRow[]) => replaceSheetHelper('BankSoal', next)}
            onPreviewDoc={setPreviewDocSpec}
          />
        )}

        {activeTab === 'materi' && (
          <GuruMateriTab
            materiList={db.Materi}
            settings={settings}
            onSaveList={(next: MateriRow[]) => replaceSheetHelper('Materi', next)}
            onPreviewDoc={setPreviewDocSpec}
          />
        )}

        {activeTab === 'kisi_kisi' && (
          <GuruKisiKisiTab
            kisiKisi={db.KisiKisi}
            settings={settings}
            onSaveList={(next: KisiKisiRow[]) => replaceSheetHelper('KisiKisi', next)}
            onPreviewDoc={setPreviewDocSpec}
          />
        )}
        </div>
        )}
      </main>

      <BackToHomeBar onBack={onBack} maxWidthClass="max-w-7xl" />

      {/* KOP Sekolah Document Preview Modal */}
      <DocPreviewModal
        spec={previewDocSpec}
        settings={settings}
        onClose={() => setPreviewDocSpec(null)}
      />

      {/* Change PIN Modal */}
      {showPinModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleChangePin}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Ubah PIN Panel Guru</h3>
              <button
                type="button"
                onClick={() => setShowPinModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">PIN Lama</label>
              <input
                type="password"
                required
                value={oldPin}
                onChange={(e) => setOldPin(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">PIN Baru</label>
              <input
                type="password"
                required
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Konfirmasi PIN Baru
              </label>
              <input
                type="password"
                required
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
              />
            </div>
            {pinModalErr && <p className="text-xs text-red-600">{pinModalErr}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPinModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Simpan PIN Baru
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Layered PIN Delete All Data Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmLayeredDelete}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-700">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="text-base font-bold">
                  Hapus Dataset ({deleteStep === 1 ? 'Tahap 1/2' : 'Konfirmasi Akhir 2/2'})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {deleteStep === 1 ? (
              <>
                <p className="text-xs text-slate-600">
                  Pilih dataset Spreadsheet yang ingin dikosongkan. Header kolom akan tetap dipertahankan.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'HasilUjian', label: 'HasilUjian' },
                    { id: 'HasilGasing', label: 'HasilGasing' },
                    { id: 'BankSoal', label: 'BankSoal' },
                    { id: 'Materi', label: 'Materi' },
                    { id: 'KisiKisi', label: 'KisiKisi' },
                    { id: 'SoalGasing', label: 'SoalGasing' },
                  ].map((item) => (
                    <label
                      key={item.id}
                      className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 text-xs font-medium cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={deleteTargets.includes(item.id)}
                        onChange={() => toggleDeleteTarget(item.id)}
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Masukkan PIN Panel Guru (Tahap 1)
                  </label>
                  <input
                    type="password"
                    required
                    value={deletePin1}
                    onChange={(e) => setDeletePin1(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                  Dataset berikut akan dikosongkan secara permanen:{' '}
                  <strong>{deleteTargets.join(', ')}</strong>. Tindakan ini tidak dapat dibatalkan.
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Masukkan Ulang PIN Panel Guru (Konfirmasi Akhir)
                  </label>
                  <input
                    type="password"
                    required
                    value={deletePin2}
                    onChange={(e) => setDeletePin2(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                  />
                </div>
              </>
            )}

            {deleteErr && <p className="text-xs text-red-600 font-medium">{deleteErr}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
              >
                {deleteStep === 1 ? 'Lanjut Konfirmasi' : 'Hapus Dataset Terpilih'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Code.gs Modal */}
      {showCodeModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Kode Google Apps Script (Code.gs)
                </h3>
                <p className="text-xs text-slate-500">
                  Salin ke Extensions → Apps Script pada Spreadsheet &quot;Ruang Belajar &amp; Evaluasi Kelas 5&quot;.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(codeGsSource);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedCode ? 'Tersalin!' : 'Salin Code.gs'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCodeModal(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <pre className="p-5 text-xs font-mono-tabular bg-slate-950 text-slate-100 overflow-auto flex-1">
              {codeGsSource}
            </pre>
          </div>
        </div>
      )}

      <PortalFooter />
    </div>
  );
}
