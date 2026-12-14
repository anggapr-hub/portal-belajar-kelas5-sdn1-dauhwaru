import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  FolderLock,
  FolderOpen,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConnectionMode, GuruAdminDocItem } from '../../types/portal';
import {
  getAdminDocsPin,
  loadGuruAdminDocs,
  postGasAction,
  sanitizeDriveDocUrl,
  saveAdminDocsPin,
  saveGuruAdminDocs,
} from '../../services/gasApi';
import { formatTimestampIndo } from '../../utils/helpers';

const TAHUN_PELAJARAN_OPTIONS = [
  '2026/2027',
  '2027/2028',
  '2028/2029',
  '2029/2030',
  '2030/2031',
  '2031/2032',
] as const;

const SEMESTER_OPTIONS = ['Semester 1', 'Semester 2'] as const;

const KATEGORI_OPTIONS = [
  'Modul Ajar',
  'Perangkat Ajar',
  'ATP / Prota / Promes',
  'Penilaian',
  'Jurnal',
  'Daftar Hadir',
  'Lainnya',
] as const;

const DEFAULT_TAHUN_PELAJARAN = TAHUN_PELAJARAN_OPTIONS[0];
const DEFAULT_SEMESTER = SEMESTER_OPTIONS[0];

const ADMIN_MAIN_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1oUnKmacry30lmv9YcHMl9_cslUUlGxtR?usp=drive_link';

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
const ACCEPTED_FILE_TYPES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png';

function formatDriveFolderSegment(segment: string): string {
  const clean = String(segment || '').trim();
  if (!clean) return '';
  return clean.replace(/\s*\/\s*/g, ' - ');
}

function formatTargetFolderPath(tahunPelajaran: string, semester: string, kategori: string): string {
  const cleanTahun = formatDriveFolderSegment(tahunPelajaran || DEFAULT_TAHUN_PELAJARAN);
  const cleanSemester = formatDriveFolderSegment(semester || DEFAULT_SEMESTER);
  const cleanKategori = formatDriveFolderSegment(kategori || 'Lainnya');
  return `Administrasi_Guru / ${cleanTahun} / ${cleanSemester} / ${cleanKategori}`;
}

interface AdminDocPreviewInfo {
  embedUrl: string;
  canEmbed: boolean;
  isDrive: boolean;
  sourceLabel: string;
}

function buildAdminDocPreviewInfo(rawUrl: string): AdminDocPreviewInfo {
  const url = String(rawUrl || '').trim();
  if (!url) {
    return { embedUrl: '', canEmbed: false, isDrive: false, sourceLabel: 'Tautan kosong' };
  }

  // Google Drive file (/file/d/<ID>/view | /edit -> /preview, open?id=<ID>, uc?id=<ID>)
  const driveFileMatch =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/open\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/uc\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/);
  if (driveFileMatch && driveFileMatch[1]) {
    return {
      embedUrl: `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`,
      canEmbed: true,
      isDrive: true,
      sourceLabel: 'Pratinjau Google Drive',
    };
  }

  // Google Docs / Sheets / Slides (/view or /edit -> /preview)
  const gDocsMatch = url.match(
    /docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/
  );
  if (gDocsMatch && gDocsMatch[1] && gDocsMatch[2]) {
    return {
      embedUrl: `https://docs.google.com/${gDocsMatch[1]}/d/${gDocsMatch[2]}/preview`,
      canEmbed: true,
      isDrive: true,
      sourceLabel: 'Pratinjau Google Workspace',
    };
  }

  // Generic Google Drive /view or /edit URL conversion
  if (/drive\.google\.com/i.test(url) && /\/(view|edit)(\?.*)?$/i.test(url)) {
    return {
      embedUrl: url.replace(/\/(view|edit)(\?.*)?$/i, '/preview'),
      canEmbed: true,
      isDrive: true,
      sourceLabel: 'Pratinjau Google Drive',
    };
  }

  // Google Drive folder
  const driveFolderMatch = url.match(/drive\.google\.com\/drive(?:\/u\/\d+)?\/folders\/([a-zA-Z0-9_-]+)/);
  if (driveFolderMatch && driveFolderMatch[1]) {
    return {
      embedUrl: `https://drive.google.com/embeddedfolderview?id=${driveFolderMatch[1]}#list`,
      canEmbed: true,
      isDrive: true,
      sourceLabel: 'Folder Google Drive',
    };
  }

  // Direct PDF link
  if (/\.pdf(\?|$)/i.test(url)) {
    return {
      embedUrl: url,
      canEmbed: true,
      isDrive: false,
      sourceLabel: 'Dokumen PDF',
    };
  }

  return {
    embedUrl: '',
    canEmbed: false,
    isDrive: false,
    sourceLabel: 'Tautan Eksternal',
  };
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').trim();
}

function readFileAsBase64(file: File, onProgress?: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        const pct = Math.min(45, Math.max(10, Math.round((ev.loaded / ev.total) * 45)));
        onProgress(pct);
      }
    };
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

interface GuruAdministrasiTabProps {
  adminDocs?: GuruAdminDocItem[];
  connectionMode?: ConnectionMode;
  isPinVerified: boolean;
  onVerifyPin: (pin: string) => boolean;
  onLockAdminTab: () => void;
  onUpdateAdminDocs?: (next: GuruAdminDocItem[]) => void;
  onRefreshData?: () => Promise<void> | void;
  onNotify?: (msg: string) => void;
}

export function GuruAdministrasiTab({
  adminDocs,
  connectionMode = 'live',
  isPinVerified,
  onVerifyPin,
  onLockAdminTab,
  onUpdateAdminDocs,
  onRefreshData,
  onNotify,
}: GuruAdministrasiTabProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [docs, setDocs] = useState<GuruAdminDocItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTahun, setFilterTahun] = useState<string>('SEMUA');
  const [filterSemester, setFilterSemester] = useState<string>('SEMUA');
  const [filterKategori, setFilterKategori] = useState<string>('SEMUA');

  // Form add / edit state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<'upload' | 'link'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [judulDraft, setJudulDraft] = useState('');
  const [tahunPelajaranDraft, setTahunPelajaranDraft] = useState<string>(DEFAULT_TAHUN_PELAJARAN);
  const [semesterDraft, setSemesterDraft] = useState<string>(DEFAULT_SEMESTER);
  const [kategoriDraft, setKategoriDraft] = useState<string>(KATEGORI_OPTIONS[0]);
  const [urlDraft, setUrlDraft] = useState('');
  const [catatanDraft, setCatatanDraft] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStageText, setUploadStageText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [copiedFolderLink, setCopiedFolderLink] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<GuruAdminDocItem | null>(null);
  const [previewFrameError, setPreviewFrameError] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyDriveFolderLink = async () => {
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(ADMIN_MAIN_DRIVE_FOLDER_URL);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = ADMIN_MAIN_DRIVE_FOLDER_URL;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedFolderLink(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedFolderLink(false);
      }, 2000);
    }
  };

  // Only load administrative documents when PIN is verified
  useEffect(() => {
    if (isPinVerified) {
      const initial =
        Array.isArray(adminDocs) && adminDocs.length > 0 ? adminDocs : loadGuruAdminDocs();
      setDocs(initial);
    } else {
      setDocs([]);
      setIsFormOpen(false);
      setEditingId(null);
      setSelectedFile(null);
      setConfirmDeleteId(null);
      setPreviewDoc(null);
    }
  }, [adminDocs, isPinVerified]);

  const commitDocsList = (nextDocs: GuruAdminDocItem[]) => {
    setDocs(nextDocs);
    saveGuruAdminDocs(nextDocs);
    onUpdateAdminDocs?.(nextDocs);
    try {
      localStorage.setItem('sdn1_dauhwaru_admin_docs_synced_v1', 'true');
    } catch {
      // ignore storage errors
    }
  };

  const availableTahunOptions = useMemo(() => {
    const set = new Set<string>(TAHUN_PELAJARAN_OPTIONS);
    docs.forEach((item) => {
      const tp = String(item.tahun_pelajaran || '').trim();
      if (tp) set.add(tp);
    });
    return Array.from(set);
  }, [docs]);

  const targetFolderPath = useMemo(
    () => formatTargetFolderPath(tahunPelajaranDraft, semesterDraft, kategoriDraft),
    [tahunPelajaranDraft, semesterDraft, kategoriDraft]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return docs.filter((item) => {
      const itemTahun = String(item.tahun_pelajaran || DEFAULT_TAHUN_PELAJARAN).trim();
      const itemSemester = String(item.semester || DEFAULT_SEMESTER).trim();
      if (filterTahun !== 'SEMUA' && itemTahun !== filterTahun) return false;
      if (filterSemester !== 'SEMUA' && itemSemester !== filterSemester) return false;
      if (filterKategori !== 'SEMUA' && item.kategori !== filterKategori) return false;
      if (
        q &&
        !item.judul.toLowerCase().includes(q) &&
        !item.catatan.toLowerCase().includes(q) &&
        !item.kategori.toLowerCase().includes(q) &&
        !itemTahun.toLowerCase().includes(q) &&
        !itemSemester.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [docs, filterTahun, filterSemester, filterKategori, searchQuery]);

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    if (!pinInput.trim()) {
      setPinError('Silakan masukkan PIN Administrasi Guru terlebih dahulu.');
      return;
    }
    const ok = onVerifyPin(pinInput.trim());
    if (ok) {
      setPinInput('');
      setPinError('');
    } else {
      setPinError('PIN Administrasi Guru tidak sesuai. Mohon periksa kembali PIN Anda.');
    }
  };

  // Change Administrasi PIN modal state
  const [showChangePinModal, setShowChangePinModal] = useState(false);
  const [oldPinDraft, setOldPinDraft] = useState('');
  const [newPinDraft, setNewPinDraft] = useState('');
  const [confirmNewPinDraft, setConfirmNewPinDraft] = useState('');
  const [changePinError, setChangePinError] = useState('');

  const handleSaveNewAdminPin = (e: React.FormEvent) => {
    e.preventDefault();
    setChangePinError('');
    const currentPin = getAdminDocsPin();
    if (oldPinDraft.trim() !== currentPin) {
      setChangePinError('PIN Administrasi lama tidak sesuai.');
      return;
    }
    if (newPinDraft.trim().length < 4) {
      setChangePinError('PIN Administrasi baru minimal 4 karakter.');
      return;
    }
    if (newPinDraft.trim() !== confirmNewPinDraft.trim()) {
      setChangePinError('Konfirmasi PIN baru tidak cocok.');
      return;
    }
    saveAdminDocsPin(newPinDraft.trim());
    setShowChangePinModal(false);
    setOldPinDraft('');
    setNewPinDraft('');
    setConfirmNewPinDraft('');
    onNotify?.('PIN Administrasi Guru berhasil diperbarui dan disimpan di browser.');
  };

  const resetForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setSourceMode('upload');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setJudulDraft('');
    setTahunPelajaranDraft(DEFAULT_TAHUN_PELAJARAN);
    setSemesterDraft(DEFAULT_SEMESTER);
    setKategoriDraft(KATEGORI_OPTIONS[0]);
    setUrlDraft('');
    setCatatanDraft('');
    setFormError('');
    setIsSubmitting(false);
    setUploadProgress(0);
    setUploadStageText('');
  };

  const openAddForm = () => {
    setEditingId(null);
    setSourceMode('upload');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setJudulDraft('');
    setTahunPelajaranDraft(DEFAULT_TAHUN_PELAJARAN);
    setSemesterDraft(DEFAULT_SEMESTER);
    setKategoriDraft(KATEGORI_OPTIONS[0]);
    setUrlDraft('');
    setCatatanDraft('');
    setFormError('');
    setUploadProgress(0);
    setUploadStageText('');
    setIsFormOpen(true);
  };

  const openEditForm = (item: GuruAdminDocItem) => {
    setEditingId(item.id);
    setSourceMode('link');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setJudulDraft(item.judul);
    setTahunPelajaranDraft(item.tahun_pelajaran || DEFAULT_TAHUN_PELAJARAN);
    setSemesterDraft(item.semester || DEFAULT_SEMESTER);
    setKategoriDraft(item.kategori || KATEGORI_OPTIONS[0]);
    setUrlDraft(item.url_drive);
    setCatatanDraft(item.catatan);
    setFormError('');
    setUploadProgress(0);
    setUploadStageText('');
    setIsFormOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormError('');
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFormError(
        `Ukuran file (${formatFileSize(file.size)}) melebihi batas maksimal 15 MB. Untuk file berukuran besar, pilih opsi "Tempel Tautan Google Drive".`
      );
      return;
    }

    setSelectedFile(file);
    if (!judulDraft.trim()) {
      setJudulDraft(stripFileExtension(file.name));
    }
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError('');

    const derivedJudul =
      judulDraft.trim() || (selectedFile ? stripFileExtension(selectedFile.name) : '');
    if (!derivedJudul) {
      setFormError('Nama / Judul Dokumen wajib diisi.');
      return;
    }
    if (!judulDraft.trim()) {
      setJudulDraft(derivedJudul);
    }

    const nowIso = new Date().toISOString();
    const docId = editingId || `ADM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (sourceMode === 'upload') {
      if (!selectedFile) {
        setFormError('Pilih file dokumen dari perangkat terlebih dahulu (maks. 15 MB).');
        return;
      }

      if (connectionMode !== 'live') {
        setFormError(
          'Unggah langsung memerlukan koneksi aktif ke Google Apps Script. Hubungkan server atau gunakan opsi "Tempel Tautan Google Drive".'
        );
        return;
      }

      setIsSubmitting(true);
      setUploadProgress(12);
      setUploadStageText('Membaca file dari perangkat...');

      try {
        const base64 = await readFileAsBase64(selectedFile, (pct) => {
          setUploadProgress(pct);
        });

        const currentTargetPath = formatTargetFolderPath(
          tahunPelajaranDraft,
          semesterDraft,
          kategoriDraft
        );
        setUploadProgress(65);
        setUploadStageText(
          `Mengunggah ke ${currentTargetPath} & mencatat ke Spreadsheet...`
        );

        const res = await postGasAction<{
          url_drive?: string;
          URL_Drive?: string;
          url?: string;
          driveUrl?: string;
          id?: string;
          ID?: string;
          tanggal?: string;
          Tanggal?: string;
          tahun_pelajaran?: string;
          semester?: string;
          data?: {
            url_drive?: string;
            URL_Drive?: string;
            url?: string;
            driveUrl?: string;
            id?: string;
            ID?: string;
            tanggal?: string;
            Tanggal?: string;
            tahun_pelajaran?: string;
            semester?: string;
          };
        }>(
          'uploadAdminDoc',
          {
            id: docId,
            tanggal: nowIso,
            judul_dokumen: derivedJudul,
            judul: derivedJudul,
            tahun_pelajaran: tahunPelajaranDraft,
            semester: semesterDraft,
            kategori: kategoriDraft,
            catatan: catatanDraft.trim(),
            file_name: selectedFile.name,
            mime_type: selectedFile.type || 'application/octet-stream',
            file_base64: base64,
          },
          true
        );

        if (!res.ok) {
          setIsSubmitting(false);
          setUploadProgress(0);
          setUploadStageText('');
          setFormError(
            res.message ||
              'Gagal mengunggah dokumen ke Google Drive. Pastikan Code.gs sudah memuat fungsi uploadAdminDoc.'
          );
          return;
        }

        const rawPayload = (res.data && typeof res.data === 'object' ? res.data : {}) as Record<
          string,
          any
        >;
        const nestedPayload = (
          rawPayload.data && typeof rawPayload.data === 'object' ? rawPayload.data : {}
        ) as Record<string, any>;

        const returnedUrl = String(
          res.url_drive ||
            res.URL_Drive ||
            res.url ||
            res.driveUrl ||
            rawPayload.url_drive ||
            rawPayload.URL_Drive ||
            rawPayload.url ||
            rawPayload.driveUrl ||
            nestedPayload.url_drive ||
            nestedPayload.URL_Drive ||
            nestedPayload.url ||
            nestedPayload.driveUrl ||
            ''
        ).trim();

        if (!returnedUrl) {
          setIsSubmitting(false);
          setUploadProgress(0);
          setUploadStageText('');
          setFormError(
            'Server belum mengembalikan URL Google Drive. Pastikan Code.gs sudah diperbarui dengan action uploadAdminDoc.'
          );
          return;
        }

        const returnedId = String(
          rawPayload.id || rawPayload.ID || nestedPayload.id || nestedPayload.ID || docId
        ).trim();
        const returnedTanggal = String(
          rawPayload.tanggal ||
            rawPayload.Tanggal ||
            nestedPayload.tanggal ||
            nestedPayload.Tanggal ||
            nowIso
        ).trim();
        const returnedTahun = String(
          rawPayload.tahun_pelajaran ||
            nestedPayload.tahun_pelajaran ||
            tahunPelajaranDraft
        ).trim();
        const returnedSemester = String(
          rawPayload.semester ||
            nestedPayload.semester ||
            semesterDraft
        ).trim();

        setUploadProgress(100);
        setUploadStageText('Selesai! Dokumen tersimpan di Google Drive & Administrasi_Guru.');

        const savedDoc: GuruAdminDocItem = {
          id: returnedId,
          judul: derivedJudul,
          tahun_pelajaran: returnedTahun,
          semester: returnedSemester,
          kategori: kategoriDraft,
          url_drive: returnedUrl,
          catatan: catatanDraft.trim(),
          updated_at: returnedTanggal,
        };

        const nextDocs = editingId
          ? docs.map((d) => (d.id === editingId ? savedDoc : d))
          : [savedDoc, ...docs];

        commitDocsList(nextDocs);
        onNotify?.(
          `File berhasil diunggah ke folder ${formatTargetFolderPath(returnedTahun, returnedSemester, kategoriDraft)} dan disinkronkan ke Spreadsheet.`
        );
        resetForm();
      } catch (err) {
        setIsSubmitting(false);
        setUploadProgress(0);
        setUploadStageText('');
        setFormError(
          err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses unggahan file.'
        );
      }
      return;
    }

    // Mode: Tempel Tautan Google Drive
    const safeUrl = sanitizeDriveDocUrl(urlDraft);
    if (!safeUrl) {
      setFormError('Masukkan tautan file atau folder Google Drive yang valid (diawali https://...).');
      return;
    }

    setIsSubmitting(true);
    const nextItem: GuruAdminDocItem = {
      id: docId,
      judul: derivedJudul,
      tahun_pelajaran: tahunPelajaranDraft,
      semester: semesterDraft,
      kategori: kategoriDraft,
      url_drive: safeUrl,
      catatan: catatanDraft.trim(),
      updated_at: nowIso,
    };

    const nextDocs = editingId
      ? docs.map((d) => (d.id === editingId ? nextItem : d))
      : [nextItem, ...docs];

    commitDocsList(nextDocs);

    if (connectionMode === 'live') {
      const res = await postGasAction(
        'saveAdminDoc',
        {
          id: nextItem.id,
          tanggal: nextItem.updated_at,
          judul_dokumen: nextItem.judul,
          tahun_pelajaran: nextItem.tahun_pelajaran,
          semester: nextItem.semester,
          kategori: nextItem.kategori,
          url_drive: nextItem.url_drive,
          catatan: nextItem.catatan,
        },
        true
      );
      onNotify?.(
        res.ok
          ? editingId
            ? 'Perubahan dokumen tersimpan di Google Spreadsheet (Administrasi_Guru).'
            : 'Tautan dokumen tersimpan ke Google Spreadsheet (Administrasi_Guru).'
          : 'Tautan tersimpan di browser; perbarui Code.gs agar ikut tersinkron ke sheet Administrasi_Guru.'
      );
    } else {
      onNotify?.(
        editingId
          ? 'Perubahan dokumen Administrasi Guru berhasil disimpan.'
          : 'Dokumen Administrasi Guru berhasil ditambahkan.'
      );
    }

    setIsSubmitting(false);
    resetForm();
  };

  const handleDeleteDoc = async (doc: GuruAdminDocItem) => {
    setDeletingId(doc.id);
    const nextDocs = docs.filter((d) => d.id !== doc.id);
    commitDocsList(nextDocs);
    setConfirmDeleteId(null);
    if (editingId === doc.id) resetForm();

    let serverMessage = '';
    if (connectionMode === 'live') {
      const res = await postGasAction(
        'deleteAdminDoc',
        { id: doc.id, url_drive: doc.url_drive },
        true
      );
      if (res.ok) {
        serverMessage =
          res.message ||
          'Dokumen administrasi dihapus dan file Google Drive terkait dipindahkan ke Sampah.';
      }
    }
    setDeletingId(null);
    onNotify?.(serverMessage || 'Dokumen administrasi telah dihapus dari daftar.');
  };

  const handleManualSync = async () => {
    if (!onRefreshData) return;
    setIsSyncingSheet(true);
    await onRefreshData();
    setIsSyncingSheet(false);
    onNotify?.('Daftar Administrasi Guru disegarkan dari Google Spreadsheet.');
  };

  // PIN-Restricted Gate: Never render documents or management controls until PIN is verified
  if (!isPinVerified) {
    return (
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="bg-white/95 border border-slate-200/70 rounded-3xl p-6 sm:p-10 shadow-sm shadow-slate-200/40"
      >
        <div className="max-w-xl mx-auto text-center space-y-5">
          <span className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 mx-auto">
            <FolderLock className="w-7 h-7" />
          </span>

          <div className="space-y-2">
            <h2 className="text-xl font-bold text-slate-900">
              Dokumen Administrasi Guru
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Akses dokumen Administrasi Guru bersifat terbatas untuk guru kelas. Silakan masukkan PIN Administrasi Guru untuk membuka daftar berkas.
            </p>
          </div>

          <form
            onSubmit={handlePinSubmit}
            className="bg-slate-50/80 border border-slate-200/70 rounded-2xl p-5 text-left space-y-3 max-w-md mx-auto"
          >
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              Masukkan PIN Administrasi Guru untuk Membuka Berkas
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="PIN Administrasi Guru..."
                className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-500 focus:outline-none font-mono-tabular tracking-widest transition-colors"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shadow-xs"
              >
                <ShieldCheck className="w-4 h-4" />
                Buka Akses
              </button>
            </div>
            {pinError && <p className="text-xs text-red-600 font-medium">{pinError}</p>}
          </form>
        </div>
      </motion.section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Action Toolbar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-xs">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Administrasi Guru (Google Drive)
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Terverifikasi PIN
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            Unggah berkas langsung ke folder{' '}
            <strong className="text-slate-800">Administrasi_Guru</strong> atau tempel tautan Google Drive. Tersinkron di sheet <strong className="text-slate-800">Administrasi_Guru</strong> untuk diakses dari perangkat mana pun.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 xl:justify-end">
          {onRefreshData && (
            <button
              type="button"
              onClick={handleManualSync}
              disabled={isSyncingSheet}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isSyncingSheet ? 'animate-spin' : ''}`} />
              Sinkron Sheet
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOldPinDraft('');
              setNewPinDraft('');
              setConfirmNewPinDraft('');
              setChangePinError('');
              setShowChangePinModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" /> Ubah PIN Administrasi
          </button>
          <button
            type="button"
            onClick={onLockAdminTab}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" /> Kunci Akses
          </button>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" /> Tambah Dokumen Administrasi
          </button>
        </div>
      </section>

      {/* Main Google Drive Folder Card (View Only + Copy Link) */}
      <section className="bg-sky-50/70 border border-sky-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-sky-600 text-white shrink-0 mt-0.5">
            <FolderOpen className="w-5 h-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Tautan Folder Google Drive Administrasi Guru
              </h3>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-sky-200 text-sky-800">
                Akses Lihat Saja (View Only)
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Folder utama berkas Administrasi Guru dengan akses <strong className="text-slate-800">Lihat Saja (View Only)</strong> untuk dibagikan langsung tanpa membuka Google Drive.
            </p>
            <div className="text-xs font-mono-tabular text-sky-900 bg-white/90 border border-sky-200 rounded-lg px-2.5 py-1.5 truncate select-all">
              {ADMIN_MAIN_DRIVE_FOLDER_URL}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyDriveFolderLink}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              copiedFolderLink
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-white border-sky-200 text-sky-800 hover:bg-sky-100/70'
            }`}
          >
            {copiedFolderLink ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                Link folder tersalin!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" />
                Salin Link Folder
              </>
            )}
          </button>
          <a
            href={ADMIN_MAIN_DRIVE_FOLDER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 transition-colors whitespace-nowrap"
          >
            Buka Folder <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </section>

      {/* Add / Edit Document Form */}
      <AnimatePresence>
        {isFormOpen && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSaveDoc}
            className="bg-white border border-emerald-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Edit Dokumen Administrasi' : 'Tambah Dokumen Administrasi Baru'}
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={resetForm}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer disabled:opacity-40"
                aria-label="Tutup form dokumen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Pilihan Sumber Dokumen */}
            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-slate-700">
                Sumber Dokumen
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setSourceMode('upload');
                    setFormError('');
                  }}
                  className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    sourceMode === 'upload'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileUp className="w-4 h-4 shrink-0" />
                  Unggah File dari Perangkat
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setSourceMode('link');
                    setFormError('');
                  }}
                  className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    sourceMode === 'link'
                      ? 'bg-white text-sky-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Link2 className="w-4 h-4 shrink-0" />
                  Tempel Tautan Google Drive
                </button>
              </div>
            </div>

            {sourceMode === 'upload' ? (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Pilih File Dokumen (Maks. 15 MB) <span className="text-red-600">*</span>
                </label>
                <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 transition-colors cursor-pointer">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-600 text-white shrink-0">
                      <Upload className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      {selectedFile ? (
                        <>
                          <div className="text-sm font-bold text-slate-900 truncate">
                            {selectedFile.name}
                          </div>
                          <div className="text-xs text-emerald-700 tabular-nums">
                            {formatFileSize(selectedFile.size)} · Siap diunggah ke {targetFolderPath}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-bold text-slate-800">
                            Klik untuk memilih file dari HP atau laptop
                          </div>
                          <div className="text-xs text-slate-500">
                            PDF, Word, Excel, PowerPoint, atau Gambar (JPG/PNG) · Maks. 15 MB
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <span className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg bg-white border border-emerald-200 text-xs font-bold text-emerald-800 shrink-0 whitespace-nowrap">
                    {selectedFile ? 'Ganti File' : 'Pilih File'}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_FILE_TYPES}
                    disabled={isSubmitting}
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/75 px-3.5 py-2.5 text-xs text-emerald-950 flex flex-wrap items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="font-semibold">Jalur Sub-subfolder Tujuan:</span>
                  <span className="font-mono-tabular font-bold text-emerald-800">
                    {targetFolderPath}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  File berukuran di atas 15 MB? Gunakan opsi <strong className="text-slate-700">Tempel Tautan Google Drive</strong> di atas.
                </p>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tautan File atau Folder Google Drive <span className="text-red-600">*</span>
                </label>
                <input
                  type="url"
                  required
                  disabled={isSubmitting}
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/... atau https://drive.google.com/file/d/..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tahun Pelajaran <span className="text-red-600">*</span>
                </label>
                <select
                  disabled={isSubmitting}
                  value={tahunPelajaranDraft}
                  onChange={(e) => setTahunPelajaranDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-600 focus:outline-none tabular-nums"
                >
                  {availableTahunOptions.map((tp) => (
                    <option key={tp} value={tp}>
                      {tp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Semester <span className="text-red-600">*</span>
                </label>
                <select
                  disabled={isSubmitting}
                  value={semesterDraft}
                  onChange={(e) => setSemesterDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-600 focus:outline-none"
                >
                  {SEMESTER_OPTIONS.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kategori / Sub-subfolder <span className="text-red-600">*</span>
                </label>
                <select
                  disabled={isSubmitting}
                  value={kategoriDraft}
                  onChange={(e) => setKategoriDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-600 focus:outline-none"
                >
                  {KATEGORI_OPTIONS.map((kat) => (
                    <option key={kat} value={kat}>
                      {kat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama / Judul Dokumen <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required={sourceMode === 'link' || !selectedFile}
                  disabled={isSubmitting}
                  value={judulDraft}
                  onChange={(e) => setJudulDraft(e.target.value)}
                  placeholder="Otomatis terisi nama file jika dikosongkan"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Catatan Singkat (Opsional)
              </label>
              <input
                type="text"
                disabled={isSubmitting}
                value={catatanDraft}
                onChange={(e) => setCatatanDraft(e.target.value)}
                placeholder="Contoh: Kurikulum Merdeka · Revisi Terbaru"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            {isSubmitting && sourceMode === 'upload' && (
              <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-sky-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-4 h-4 animate-spin text-sky-700 shrink-0" />
                    <span>{uploadStageText || 'Mengunggah dokumen...'}</span>
                  </span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="w-full h-2 bg-sky-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-600 transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {formError && (
              <p className="text-xs font-medium text-red-600">{formError}</p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={resetForm}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {sourceMode === 'upload' ? 'Mengunggah ke Drive...' : 'Menyimpan...'}
                  </>
                ) : editingId ? (
                  'Simpan Perubahan'
                ) : sourceMode === 'upload' ? (
                  'Unggah ke Drive & Simpan'
                ) : (
                  'Simpan Dokumen'
                )}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Search & Filter Bar (Tahun Pelajaran, Semester, Kategori) */}
      {docs.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul atau catatan dokumen..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <select
              value={filterTahun}
              onChange={(e) => setFilterTahun(e.target.value)}
              aria-label="Filter Tahun Pelajaran"
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-500 focus:outline-none tabular-nums"
            >
              <option value="SEMUA">Semua Tahun</option>
              {availableTahunOptions.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>

            <select
              value={filterSemester}
              onChange={(e) => setFilterSemester(e.target.value)}
              aria-label="Filter Semester"
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="SEMUA">Semua Semester</option>
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>

            <select
              value={filterKategori}
              onChange={(e) => setFilterKategori(e.target.value)}
              aria-label="Filter Kategori"
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="SEMUA">Semua Kategori</option>
              {KATEGORI_OPTIONS.map((kat) => (
                <option key={kat} value={kat}>
                  {kat}
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-slate-500 tabular-nums shrink-0">
            Menampilkan {filteredDocs.length} dari {docs.length} dokumen
          </div>
        </section>
      )}

      {/* Document Cards / Empty State */}
      {docs.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 mx-auto">
            <FileText className="w-6 h-6" />
          </span>
          <h3 className="text-base font-bold text-slate-900">
            Belum Ada Dokumen Administrasi Tersimpan
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Unggah berkas langsung ke folder <strong className="text-slate-700">Administrasi_Guru</strong> atau tempel tautan berkas seperti Modul Ajar, ATP, Prota/Promes, Jurnal, dan Daftar Hadir agar dapat dibuka dari perangkat mana saja.
          </p>
          {!isFormOpen && (
            <div className="pt-1">
              <button
                type="button"
                onClick={openAddForm}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Tambah Dokumen Pertama
              </button>
            </div>
          )}
        </section>
      ) : filteredDocs.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-500">
            Tidak ada dokumen yang cocok dengan pencarian atau filter yang dipilih.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilterTahun('SEMUA');
              setFilterSemester('SEMUA');
              setFilterKategori('SEMUA');
            }}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Reset Pencarian &amp; Filter
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDocs.map((doc) => {
            const safeHref = sanitizeDriveDocUrl(doc.url_drive);
            const isDeleting = confirmDeleteId === doc.id;
            const docTahun = doc.tahun_pelajaran || DEFAULT_TAHUN_PELAJARAN;
            const docSemester = doc.semester || DEFAULT_SEMESTER;

            return (
              <article
                key={doc.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/80 text-indigo-800 tabular-nums whitespace-nowrap">
                      {docTahun}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200/80 text-sky-800 whitespace-nowrap">
                      {docSemester}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/80 text-emerald-800 whitespace-nowrap">
                      {doc.kategori}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug">
                    {doc.judul}
                  </h3>

                  <div className="text-xs text-slate-500">
                    Diperbarui {formatTimestampIndo(doc.updated_at)}
                  </div>

                  {doc.catatan && (
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {doc.catatan}
                    </p>
                  )}

                  <div className="text-[11px] text-slate-400 truncate">
                    {doc.url_drive}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  {safeHref ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewFrameError(false);
                        setPreviewDoc(doc);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" /> Pratinjau (Hanya Lihat)
                    </button>
                  ) : (
                    <span className="text-xs text-red-600 font-medium">
                      Tautan tidak valid
                    </span>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(doc)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>

                    {isDeleting ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingId === doc.id}
                          onClick={() => handleDeleteDoc(doc)}
                          className="px-2.5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer disabled:opacity-60"
                        >
                          {deletingId === doc.id ? 'Menghapus...' : 'Yakin Hapus'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(doc.id)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Hapus
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Ubah PIN Administrasi Guru */}
      <AnimatePresence>
        {showChangePinModal && (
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
              onSubmit={handleSaveNewAdminPin}
              className="bg-white border border-slate-200/80 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-slate-900">
                  Ubah PIN Administrasi Guru
                </h3>
                <button
                  type="button"
                  onClick={() => setShowChangePinModal(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                  aria-label="Tutup modal ubah PIN"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500">
                PIN ini khusus untuk membuka menu Administrasi Guru (terpisah dari PIN Penilaian Siswa) dan disimpan otomatis di browser.
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  PIN Administrasi Lama
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={oldPinDraft}
                  onChange={(e) => setOldPinDraft(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  PIN Administrasi Baru (min. 4 karakter)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={newPinDraft}
                  onChange={(e) => setNewPinDraft(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Konfirmasi PIN Baru
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={confirmNewPinDraft}
                  onChange={(e) => setConfirmNewPinDraft(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                />
              </div>
              {changePinError && (
                <p className="text-xs text-red-600 font-medium">{changePinError}</p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChangePinModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                >
                  Simpan PIN Administrasi
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* In-App View Only Document Preview Modal */}
      <AnimatePresence>
        {previewDoc && (() => {
          const safeOriginalUrl = sanitizeDriveDocUrl(previewDoc.url_drive) || '';
          const previewInfo = buildAdminDocPreviewInfo(safeOriginalUrl);
          const showEmbed = previewInfo.canEmbed && Boolean(previewInfo.embedUrl) && !previewFrameError;

          return (
            <motion.div
              key="admin-doc-preview-modal"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 select-none"
              role="dialog"
              aria-modal="true"
              aria-label={`Pratinjau Hanya Lihat: ${previewDoc.judul}`}
              onContextMenu={(e) => e.preventDefault()}
              onDragStart={(e) => e.preventDefault()}
              onClick={() => setPreviewDoc(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 8 }}
                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                draggable={false}
                className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full h-[88vh] flex flex-col overflow-hidden shadow-2xl"
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        draggable={false}
                        className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 whitespace-nowrap"
                      >
                        <Eye className="w-3 h-3 shrink-0" />
                        Hanya Lihat (View Only)
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/80 text-indigo-800 tabular-nums whitespace-nowrap">
                        {previewDoc.tahun_pelajaran || DEFAULT_TAHUN_PELAJARAN}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200/80 text-sky-800 whitespace-nowrap">
                        {previewDoc.semester || DEFAULT_SEMESTER}
                      </span>
                      <span className="text-xs font-medium text-emerald-700">
                        {previewDoc.kategori}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 truncate">
                      {previewDoc.judul}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      draggable={false}
                      onClick={() => setPreviewDoc(null)}
                      aria-label="Tutup pratinjau dokumen"
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* View-Only Info Strip */}
                <div
                  draggable={false}
                  className="px-4 sm:px-6 py-2 border-b border-amber-200 bg-amber-50/70 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900"
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <span draggable={false} className="inline-flex items-center gap-1.5 font-medium">
                    <Shield className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    Dokumen dibuka dalam mode pratinjau portal (Hanya Lihat). Klik kanan dan seret elemen dinonaktifkan.
                  </span>
                  <span className="text-[11px] text-amber-800">
                    {previewInfo.sourceLabel}
                  </span>
                </div>

                {/* Preview Body */}
                <div
                  draggable={false}
                  className="relative flex-1 bg-slate-100 overflow-hidden flex items-center justify-center"
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                >
                  {showEmbed ? (
                    <iframe
                      src={previewInfo.embedUrl}
                      title={`Pratinjau Hanya Lihat: ${previewDoc.judul}`}
                      draggable={false}
                      onError={() => setPreviewFrameError(true)}
                      className="w-full h-full border-0 bg-white"
                      allow="autoplay"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div
                      draggable={false}
                      className="max-w-md mx-auto p-6 bg-white border border-slate-200 rounded-2xl text-center space-y-3 shadow-xs"
                    >
                      <span
                        draggable={false}
                        className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 mx-auto"
                      >
                        <FileText className="w-6 h-6" />
                      </span>
                      <h4 className="text-sm font-bold text-slate-900">
                        Pratinjau Langsung Tidak Didukung Tautan Ini
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Tautan ini bukan file Google Drive atau dibatasi oleh penyedia eksternal agar tidak ditampilkan di dalam bingkai portal. Anda dapat membuka tautan sumber secara terkontrol melalui tombol di bawah.
                      </p>
                      {safeOriginalUrl ? (
                        <a
                          href={safeOriginalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          draggable={false}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 transition-colors"
                        >
                          Buka Tautan Terkendali <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="text-xs font-medium text-red-600">
                          Tautan dokumen tidak valid.
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Controlled Footer Bar */}
                {showEmbed && safeOriginalUrl && (
                  <div
                    className="px-4 sm:px-6 py-2.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    <span>
                      Jika pratinjau tidak muncul karena izin akun atau ekstensi browser, gunakan opsi fallback terkontrol.
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewFrameError(true)}
                      className="font-bold text-sky-700 hover:underline cursor-pointer"
                    >
                      Tampilkan Opsi Fallback
                    </button>
                  </div>
                )}
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
