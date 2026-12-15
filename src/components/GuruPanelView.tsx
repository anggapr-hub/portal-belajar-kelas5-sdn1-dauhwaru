import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FolderLock,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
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
  clearSoalGasingLocalState,
  getAdminDocsPin,
  getGasUrl,
  getHasilRowKey,
  markHasilRowsDeleted,
  markSoalGasingDeletedLocal,
  postGasAction,
  saveGasingCorrectionLocal,
  saveKoreksiOverride,
  saveSignatoriesLocal,
  saveSoalGasingLocalState,
  settingsToRows,
} from '../services/gasApi';
import { downloadTextFile, resolveDriveImageUrl } from '../utils/helpers';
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
      if (deleteTargets.includes('SoalGasing')) {
        clearSoalGasingLocalState();
      }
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
    const checkedAt = updated.tgl_diperiksa || new Date().toISOString();
    const normalizedRow: HasilGasingRow = {
      ...updated,
      status: updated.status || 'Sudah Dikoreksi',
      tgl_diperiksa: checkedAt,
    };
    saveGasingCorrectionLocal(normalizedRow, artifact);
    onUpdateDb((prev) => ({
      ...prev,
      HasilGasing: prev.HasilGasing.map((r) =>
        r.timestamp === normalizedRow.timestamp &&
        r.nama_siswa === normalizedRow.nama_siswa &&
        r.id_soal === normalizedRow.id_soal
          ? normalizedRow
          : r
      ),
    }));

    const rawAnnotatedUrl =
      artifact?.compositeDataUrl ||
      artifact?.driveUploadDataUrl ||
      artifact?.overlayDataUrl ||
      '';
    const annotatedBase64 = rawAnnotatedUrl.includes(',')
      ? rawAnnotatedUrl.split(',')[1]
      : '';
    const annotatedMimeType = rawAnnotatedUrl.startsWith('data:image/png')
      ? 'image/png'
      : artifact?.driveUploadMimeType || 'image/jpeg';

    const res = await postGasAction<{
      link_foto_koreksi?: string;
      tgl_diperiksa?: string;
      data?: { link_foto_koreksi?: string; tgl_diperiksa?: string };
    }>(
      'updateKoreksiGasing',
      {
        timestamp: normalizedRow.timestamp,
        nama_siswa: normalizedRow.nama_siswa,
        no_absen: normalizedRow.no_absen,
        id_soal: normalizedRow.id_soal,
        skor: normalizedRow.skor,
        catatan_guru: normalizedRow.catatan_guru,
        status: normalizedRow.status,
        tgl_diperiksa: checkedAt,
        has_annotation: Boolean(
          artifact?.overlayDataUrl ||
            artifact?.compositeDataUrl ||
            artifact?.driveUploadDataUrl
        ),
        annotated_foto_base64: annotatedBase64 || undefined,
        annotated_mime_type: annotatedBase64 ? annotatedMimeType : undefined,
      },
      connectionMode === 'live'
    );

    const serverData = res.data?.data && typeof res.data.data === 'object' ? res.data.data : undefined;
    const rawServerLink =
      res.data?.link_foto_koreksi || serverData?.link_foto_koreksi || '';
    const serverLink = typeof rawServerLink === 'string' ? rawServerLink.trim() : '';
    const rawServerTgl =
      res.data?.tgl_diperiksa || serverData?.tgl_diperiksa || '';
    const serverTgl = typeof rawServerTgl === 'string' ? rawServerTgl.trim() : '';

    if (res.ok && (serverLink || serverTgl)) {
      const syncedRow: HasilGasingRow = {
        ...normalizedRow,
        link_foto_koreksi: serverLink || normalizedRow.link_foto_koreksi,
        tgl_diperiksa: serverTgl || normalizedRow.tgl_diperiksa,
        annotated_composite_url:
          artifact?.compositeDataUrl ||
          (serverLink ? resolveDriveImageUrl(serverLink) : normalizedRow.annotated_composite_url),
      };
      saveGasingCorrectionLocal(syncedRow, artifact);
      onUpdateDb((prev) => ({
        ...prev,
        HasilGasing: prev.HasilGasing.map((r) =>
          r.timestamp === syncedRow.timestamp &&
          r.nama_siswa === syncedRow.nama_siswa &&
          r.id_soal === syncedRow.id_soal
            ? syncedRow
            : r
        ),
      }));
    }

    flashToast(
      res.ok
        ? serverLink
          ? 'Nilai & hasil koreksi GASING tersimpan ke Google Drive.'
          : 'Nilai & hasil coretan Matematika GASING disimpan.'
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

  const handleSaveSoalGasing = async (
    nextList: SoalGasingRow[],
    touchedItem?: SoalGasingRow,
    isNew?: boolean,
    originalId?: string
  ): Promise<{ ok: boolean; message: string }> => {
    const canSyncRemote = connectionMode === 'live' || Boolean(getGasUrl());
    saveSoalGasingLocalState(nextList, touchedItem, {
      savedToServer: false,
      originalId,
    });
    onUpdateDb((prev) => ({ ...prev, SoalGasing: nextList }));

    const payload: Record<string, unknown> = touchedItem
      ? {
          id_soal: touchedItem.id_soal,
          id: touchedItem.id_soal,
          ID: touchedItem.id_soal,
          original_id_soal: originalId || touchedItem.id_soal,
          original_id: originalId || touchedItem.id_soal,
          judul_latihan: touchedItem.judul_latihan,
          judul_soal: touchedItem.judul_latihan,
          judul: touchedItem.judul_latihan,
          pertanyaan: touchedItem.pertanyaan,
          soal: touchedItem.pertanyaan,
          gambar_soal: touchedItem.gambar_soal,
          gambar: touchedItem.gambar_soal,
          bobot: touchedItem.bobot,
          status_aktif: touchedItem.status_aktif,
          status: touchedItem.status_aktif,
          is_new: Boolean(isNew),
          soal_obj: touchedItem,
          rows: nextList,
        }
      : { sheetName: 'SoalGasing', rows: nextList };

    let res = await postGasAction(
      touchedItem ? 'saveSoalGasing' : 'replaceSheet',
      payload,
      canSyncRemote
    );

    if (canSyncRemote && touchedItem && !res.ok) {
      const fallbackRes = await postGasAction(
        'replaceSheet',
        { sheetName: 'SoalGasing', rows: nextList },
        true
      );
      if (fallbackRes.ok) {
        res = fallbackRes;
      }
    }

    if (touchedItem) {
      saveSoalGasingLocalState(nextList, touchedItem, {
        savedToServer: res.ok && canSyncRemote,
        originalId,
      });
    }

    const msg = res.ok
      ? canSyncRemote
        ? isNew
          ? `Soal ${touchedItem?.id_soal || 'GASING'} berhasil ditambahkan dan tersimpan ke server.`
          : `Perubahan soal ${touchedItem?.id_soal || 'GASING'} berhasil disimpan ke server.`
        : 'Soal GASING disimpan di mode demo/lokal.'
      : `${res.message || 'Gagal menyimpan soal GASING ke server.'} Perubahan tetap dipertahankan di penyimpanan lokal browser.`;

    flashToast(msg);
    return { ok: res.ok, message: msg };
  };

  const handleDeleteSoalGasing = async (
    idSoal: string,
    nextList: SoalGasingRow[]
  ): Promise<{ ok: boolean; message: string }> => {
    const canSyncRemote = connectionMode === 'live' || Boolean(getGasUrl());
    markSoalGasingDeletedLocal(idSoal, nextList);
    onUpdateDb((prev) => ({ ...prev, SoalGasing: nextList }));

    let res = await postGasAction(
      'deleteSoalGasing',
      { id_soal: idSoal, id: idSoal, ID: idSoal, rows: nextList },
      canSyncRemote
    );

    if (canSyncRemote && !res.ok) {
      const fallbackRes = await postGasAction(
        'replaceSheet',
        { sheetName: 'SoalGasing', rows: nextList },
        true
      );
      if (fallbackRes.ok) {
        res = fallbackRes;
      }
    }

    const msg = res.ok
      ? `Soal ${idSoal} berhasil dihapus.`
      : `${res.message || 'Gagal menghapus soal di server.'} Soal dihapus dari daftar lokal.`;

    flashToast(msg);
    return { ok: res.ok, message: msg };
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

        <main className="flex-1 flex flex-col items-center justify-center p-4 pb-8 sm:pb-10 bg-gradient-to-br from-[#f8fafc] via-indigo-50/40 to-emerald-50/35">
          <motion.form
            initial={{ opacity: 0, y: 12, scale: 0.992 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleUnlock}
            className="bg-white/95 backdrop-blur-md border border-slate-200/70 rounded-3xl max-w-lg w-full p-5 sm:p-7 space-y-4 sm:space-y-5 shadow-sm shadow-slate-200/50"
          >
            <div className="flex items-center gap-3.5">
              <SchoolLogo className="w-12 h-12 shrink-0" />
              <div className="min-w-0 flex-1">
                <h1 className="text-lg font-bold text-slate-900">Panel Guru</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Administrasi guru, rekap nilai, koreksi uraian &amp; GASING, bank soal, kisi-kisi
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-amber-50/70 border border-amber-200/70 p-3.5 text-xs text-amber-950 leading-relaxed">
              {activeMode === 'administrasi'
                ? 'Akses dokumen Administrasi Guru bersifat terbatas untuk guru kelas. Silakan verifikasi PIN guru Anda untuk melanjutkan.'
                : 'Akses Panel Guru bersifat terbatas untuk guru kelas. Silakan verifikasi PIN guru Anda untuk melanjutkan.'}
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-bold text-slate-700">
                Pilih Tujuan Akses
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSelectMode('penilaian')}
                  className={`flex items-start gap-2.5 p-3 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
                    activeMode === 'penilaian'
                      ? 'border-sky-300 bg-sky-50/80 ring-1 ring-sky-300/70 shadow-2xs'
                      : 'border-slate-200/80 bg-white hover:bg-slate-50/80'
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
                  className={`flex items-start gap-2.5 p-3 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
                    activeMode === 'administrasi'
                      ? 'border-emerald-300 bg-emerald-50/80 ring-1 ring-emerald-300/70 shadow-2xs'
                      : 'border-slate-200/80 bg-white hover:bg-slate-50/80'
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
                      Kelola tautan &amp; berkas Google Drive guru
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
                    ? 'Masukkan PIN Administrasi...'
                    : 'PIN dari sheet Pengaturan...'
                }
                required
                autoFocus
                className="w-full px-4 py-2.5 text-base rounded-xl border border-slate-200/90 focus:border-indigo-400 focus:outline-none font-mono-tabular tracking-widest transition-colors"
              />
            </div>

            {pinError && <p className="text-xs text-red-600 font-medium">{pinError}</p>}

            <button
              type="submit"
              className={`w-full py-2.5 rounded-xl text-white text-sm font-bold transition-all duration-200 active:scale-[0.99] cursor-pointer shadow-xs ${
                activeMode === 'administrasi'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {activeMode === 'administrasi'
                ? 'Verifikasi PIN & Buka Administrasi Guru'
                : 'Verifikasi PIN & Masuk Panel Guru'}
            </button>
          </motion.form>

          <BackToHomeBar onBack={onBack} maxWidthClass="max-w-lg" />
        </main>

        <PortalFooter hasFloatingBackBar />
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
    <div className="min-h-screen flex flex-col bg-[#f7f9fb]">
      {/* Top Bar */}
      <header className="no-print bg-white/90 backdrop-blur-md border-b border-slate-200/60 sticky top-0 z-30 shadow-2xs">
        {/* Top Utility Bar */}
        <div className="bg-slate-50/70 border-b border-slate-200/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-xs font-medium text-slate-500">
              SD Negeri 1 Dauh Waru · Kelas 5
            </span>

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
                ? 'Ruang khusus dokumen & tautan Google Drive guru'
                : 'Administrasi guru, rekap nilai, koreksi uraian & GASING, bank soal, kisi-kisi'}
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-8 sm:pb-10 space-y-5">
        {activeMode === 'penilaian' ? (
          <section className="no-print">
            <button
              type="button"
              onClick={() => handleSelectMode('administrasi')}
              className="w-full card-pastel-emerald flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 px-5 py-3.5 rounded-2xl border border-emerald-200/75 shadow-2xs hover:border-emerald-300/90 hover:shadow-sm active:scale-[0.995] text-left transition-all duration-200 cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/85 ring-1 ring-emerald-200/60 text-emerald-700 shadow-2xs shrink-0">
                  <FolderLock className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 leading-snug">
                    Akses Administrasi Guru
                  </div>
                  <div className="text-xs text-slate-600">
                    Kelola tautan file &amp; folder Google Drive guru
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-2xs shrink-0 whitespace-nowrap self-start sm:self-center">
                Buka Administrasi <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </section>
        ) : (
          <section className="no-print">
            <button
              type="button"
              onClick={() => handleSelectMode('penilaian')}
              className="w-full card-pastel-sky flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 px-5 py-3.5 rounded-2xl border border-sky-200/75 shadow-2xs hover:border-sky-300/90 hover:shadow-sm active:scale-[0.995] text-left transition-all duration-200 cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/85 ring-1 ring-sky-200/60 text-sky-700 shadow-2xs shrink-0">
                  <ClipboardCheck className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 leading-snug">
                    Akses Penilaian Siswa
                  </div>
                  <div className="text-xs text-slate-600">
                    Kelola Materi Belajar, Bank Soal &amp; Kisi, Hasil Evaluasi, Matematika GASING &amp; koreksi nilai
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold shadow-2xs shrink-0 whitespace-nowrap self-start sm:self-center">
                Buka Penilaian <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </section>
        )}

        {toastMsg && (
          <div className="no-print px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-xs font-bold text-emerald-800">
            {toastMsg}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {activeMode === 'administrasi' ? (
            <motion.div
              key="mode-administrasi"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            >
              <GuruAdministrasiTab
                adminDocs={db.AdministrasiGuru}
                connectionMode={connectionMode}
                isPinVerified={adminUnlocked}
                onVerifyPin={handleVerifyAdminPin}
                onLockAdminTab={handleLockAdminTab}
                onUpdateAdminDocs={(nextDocs) =>
                  onUpdateDb((prev) => ({ ...prev, AdministrasiGuru: nextDocs }))
                }
                onRefreshData={onRefresh}
                onNotify={flashToast}
              />
            </motion.div>
          ) : (
            <motion.div
              key="mode-penilaian"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              {/* Dynamic Clickable Teacher Overview KPI Strip */}
              <section className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => handleNavigateKpiCard('materi')}
                  className={`group card-pastel-emerald text-left text-[#032330] rounded-2xl border p-4 shadow-xs shadow-teal-950/10 hover:shadow-md hover:shadow-teal-950/15 hover:-translate-y-0.5 active:scale-[0.99] transition-all flex items-start justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                    activeTab === 'materi'
                      ? 'border-teal-600 ring-2 ring-teal-500/35'
                      : 'border-emerald-400/55 hover:border-teal-500/75'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#063b47] uppercase tracking-wider">
                      Materi Belajar
                    </p>
                    <p className="text-2xl font-bold text-[#032330] tabular-nums mt-1">{kpiStats.totalMateri}</p>
                    <p className="text-xs text-[#083344]/90 font-medium mt-1">Tersinkron ke Ruang Belajar</p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#032330] mt-2">
                      Kelola Materi <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/95 border border-white/80 shadow-xs shrink-0">
                    <BookOpen className="w-5 h-5 text-teal-800" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigateKpiCard('bank_soal')}
                  className={`group card-pastel-sky text-left text-[#032330] rounded-2xl border p-4 shadow-xs shadow-sky-950/10 hover:shadow-md hover:shadow-sky-950/15 hover:-translate-y-0.5 active:scale-[0.99] transition-all flex items-start justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 ${
                    activeTab === 'bank_soal'
                      ? 'border-sky-600 ring-2 ring-sky-500/35'
                      : 'border-sky-400/55 hover:border-cyan-500/75'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#063b47] uppercase tracking-wider">
                      Bank Soal &amp; Kisi
                    </p>
                    <p className="text-2xl font-bold text-[#032330] tabular-nums mt-1">{kpiStats.totalSoal}</p>
                    <p className="text-xs text-[#083344]/90 font-medium mt-1 tabular-nums">
                      {kpiStats.totalKisi} indikator kisi-kisi
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#032330] mt-2">
                      Buka Bank Soal <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/95 border border-white/80 shadow-xs shrink-0">
                    <FileSpreadsheet className="w-5 h-5 text-sky-800" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigateKpiCard('rekap')}
                  className={`group card-pastel-indigo text-left text-[#032330] rounded-2xl border p-4 shadow-xs shadow-sky-950/10 hover:shadow-md hover:shadow-sky-950/15 hover:-translate-y-0.5 active:scale-[0.99] transition-all flex items-start justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 ${
                    activeTab === 'rekap'
                      ? 'border-sky-600 ring-2 ring-sky-500/35'
                      : 'border-cyan-400/55 hover:border-sky-500/75'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#063b47] uppercase tracking-wider">
                      Hasil Evaluasi
                    </p>
                    <p className="text-2xl font-bold text-[#032330] tabular-nums mt-1">{kpiStats.totalHasil}</p>
                    <p className="text-xs text-[#083344]/90 font-medium mt-1 tabular-nums">
                      Rata-rata {kpiStats.avgScore} · {kpiStats.pendingUraian} menunggu uraian
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#032330] mt-2">
                      Lihat Rekap Nilai <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/95 border border-white/80 shadow-xs shrink-0">
                    <ClipboardCheck className="w-5 h-5 text-sky-900" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigateKpiCard('gasing')}
                  className={`group card-pastel-amber text-left text-[#032330] rounded-2xl border p-4 shadow-xs shadow-teal-950/10 hover:shadow-md hover:shadow-teal-950/15 hover:-translate-y-0.5 active:scale-[0.99] transition-all flex items-start justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                    activeTab === 'gasing'
                      ? 'border-teal-600 ring-2 ring-teal-500/35'
                      : 'border-teal-400/55 hover:border-cyan-500/75'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#063b47] uppercase tracking-wider">
                      Matematika GASING
                    </p>
                    <p className="text-2xl font-bold text-[#032330] tabular-nums mt-1">{kpiStats.totalGasingHasil}</p>
                    <p className="text-xs text-[#083344]/90 font-medium mt-1 tabular-nums">
                      {kpiStats.pendingGasing} menunggu koreksi foto
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#032330] mt-2">
                      Koreksi Foto GASING <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/95 border border-white/80 shadow-xs shrink-0">
                    <Sparkles className="w-5 h-5 text-teal-800" />
                  </span>
                </button>
              </section>

        {/* Top Settings Control Strip */}
        <section className="no-print bg-white border border-slate-200/70 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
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

        <div ref={tabSectionRef} className="scroll-mt-28 space-y-5">
          <nav className="no-print flex items-center gap-1.5 overflow-x-auto pb-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'bg-white border border-slate-200/80 text-slate-700 hover:bg-slate-50 shadow-2xs'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {/* Tab Viewports with smooth transition */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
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
                  onSaveSoalGasing={handleSaveSoalGasing}
                  onDeleteSoalGasing={handleDeleteSoalGasing}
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
            </motion.div>
          </AnimatePresence>
        </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <BackToHomeBar onBack={onBack} maxWidthClass="max-w-7xl" />

      {/* KOP Sekolah Document Preview Modal */}
      <DocPreviewModal
        spec={previewDocSpec}
        settings={settings}
        onClose={() => setPreviewDocSpec(null)}
      />

      {/* Change PIN Modal */}
      <AnimatePresence>
        {showPinModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleChangePin}
              className="bg-white border border-slate-200/80 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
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
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  Simpan PIN Baru
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Layered PIN Delete All Data Modal */}
      <AnimatePresence>
        {showDeleteModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleConfirmLayeredDelete}
              className="bg-white border border-slate-200/80 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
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
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <PortalFooter hasFloatingBackBar />
    </div>
  );
}
