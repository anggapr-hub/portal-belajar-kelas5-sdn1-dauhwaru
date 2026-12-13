import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  FolderLock,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { GuruAdminDocItem } from '../../types/portal';
import {
  getAdminDocsPin,
  loadGuruAdminDocs,
  sanitizeDriveDocUrl,
  saveAdminDocsPin,
  saveGuruAdminDocs,
} from '../../services/gasApi';
import { formatTimestampIndo } from '../../utils/helpers';

const KATEGORI_OPTIONS = [
  'Modul Ajar',
  'Perangkat Ajar',
  'ATP / Prota / Promes',
  'Penilaian',
  'Jurnal',
  'Daftar Hadir',
  'Lainnya',
] as const;

interface GuruAdministrasiTabProps {
  isPinVerified: boolean;
  onVerifyPin: (pin: string) => boolean;
  onLockAdminTab: () => void;
  onNotify?: (msg: string) => void;
}

export function GuruAdministrasiTab({
  isPinVerified,
  onVerifyPin,
  onLockAdminTab,
  onNotify,
}: GuruAdministrasiTabProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [docs, setDocs] = useState<GuruAdminDocItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKategori, setFilterKategori] = useState<string>('SEMUA');

  // Form add / edit state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [judulDraft, setJudulDraft] = useState('');
  const [kategoriDraft, setKategoriDraft] = useState<string>(KATEGORI_OPTIONS[0]);
  const [urlDraft, setUrlDraft] = useState('');
  const [catatanDraft, setCatatanDraft] = useState('');
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Change Administrasi PIN modal state
  const [showChangePinModal, setShowChangePinModal] = useState(false);
  const [oldPinDraft, setOldPinDraft] = useState('');
  const [newPinDraft, setNewPinDraft] = useState('');
  const [confirmNewPinDraft, setConfirmNewPinDraft] = useState('');
  const [changePinError, setChangePinError] = useState('');

  // Only load administrative documents when PIN is verified
  useEffect(() => {
    if (isPinVerified) {
      setDocs(loadGuruAdminDocs());
    } else {
      setDocs([]);
      setIsFormOpen(false);
      setEditingId(null);
      setConfirmDeleteId(null);
    }
  }, [isPinVerified]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return docs.filter((item) => {
      if (filterKategori !== 'SEMUA' && item.kategori !== filterKategori) return false;
      if (
        q &&
        !item.judul.toLowerCase().includes(q) &&
        !item.catatan.toLowerCase().includes(q) &&
        !item.kategori.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [docs, filterKategori, searchQuery]);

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
    setJudulDraft('');
    setKategoriDraft(KATEGORI_OPTIONS[0]);
    setUrlDraft('');
    setCatatanDraft('');
    setFormError('');
  };

  const openAddForm = () => {
    setEditingId(null);
    setJudulDraft('');
    setKategoriDraft(KATEGORI_OPTIONS[0]);
    setUrlDraft('');
    setCatatanDraft('');
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditForm = (item: GuruAdminDocItem) => {
    setEditingId(item.id);
    setJudulDraft(item.judul);
    setKategoriDraft(item.kategori || KATEGORI_OPTIONS[0]);
    setUrlDraft(item.url_drive);
    setCatatanDraft(item.catatan);
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSaveDoc = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanJudul = judulDraft.trim();
    if (!cleanJudul) {
      setFormError('Judul atau nama dokumen wajib diisi.');
      return;
    }

    const safeUrl = sanitizeDriveDocUrl(urlDraft);
    if (!safeUrl) {
      setFormError(
        'Masukkan tautan file Google Drive yang valid (diawali https://...).'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    let nextDocs: GuruAdminDocItem[];

    if (editingId) {
      nextDocs = docs.map((d) =>
        d.id === editingId
          ? {
              ...d,
              judul: cleanJudul,
              kategori: kategoriDraft,
              url_drive: safeUrl,
              catatan: catatanDraft.trim(),
              updated_at: nowIso,
            }
          : d
      );
    } else {
      const newDoc: GuruAdminDocItem = {
        id: `adm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        judul: cleanJudul,
        kategori: kategoriDraft,
        url_drive: safeUrl,
        catatan: catatanDraft.trim(),
        updated_at: nowIso,
      };
      nextDocs = [newDoc, ...docs];
    }

    setDocs(nextDocs);
    saveGuruAdminDocs(nextDocs);
    onNotify?.(
      editingId
        ? 'Perubahan dokumen Administrasi Guru berhasil disimpan.'
        : 'Dokumen Administrasi Guru berhasil ditambahkan.'
    );
    resetForm();
  };

  const handleDeleteDoc = (id: string) => {
    const nextDocs = docs.filter((d) => d.id !== id);
    setDocs(nextDocs);
    saveGuruAdminDocs(nextDocs);
    setConfirmDeleteId(null);
    if (editingId === id) resetForm();
    onNotify?.('Dokumen administrasi telah dihapus dari daftar.');
  };

  // PIN-Restricted Gate: Never render documents or management controls until PIN is verified
  if (!isPinVerified) {
    return (
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-xs">
        <div className="max-w-xl mx-auto text-center space-y-5">
          <span className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 mx-auto">
            <FolderLock className="w-7 h-7" />
          </span>

          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-700">
              Akses Khusus Pemilik PIN
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Dokumen Administrasi Guru Dilindungi
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Mohon maaf, akses dokumen Administrasi Guru bersifat terbatas dan hanya dapat dibuka oleh guru yang memiliki PIN. Apabila Anda memerlukan dokumen terkait, silakan menghubungi guru yang bersangkutan secara langsung.
            </p>
          </div>

          <form
            onSubmit={handlePinSubmit}
            className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-left space-y-3 max-w-md mx-auto"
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
                className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none font-mono-tabular tracking-widest"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-bold hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                Buka Akses
              </button>
            </div>
            {pinError && <p className="text-xs text-red-600 font-medium">{pinError}</p>}
          </form>
        </div>
      </section>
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
            Kelola tautan file atau folder Google Drive untuk Modul Ajar, ATP, Prota/Promes, Jurnal, maupun Daftar Hadir. Tersimpan otomatis di browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 xl:justify-end">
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

      {/* Add / Edit Document Form */}
      {isFormOpen && (
        <form
          onSubmit={handleSaveDoc}
          className="bg-white border border-emerald-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <h3 className="text-base font-bold text-slate-900">
              {editingId ? 'Edit Dokumen Administrasi' : 'Tambah Dokumen Administrasi Baru'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              aria-label="Tutup form dokumen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama / Judul Dokumen <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={judulDraft}
                onChange={(e) => setJudulDraft(e.target.value)}
                placeholder="Contoh: Modul Ajar IPAS Bab 3 Kelas 5"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kategori / Jenis Administrasi <span className="text-red-600">*</span>
              </label>
              <select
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
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Tautan File atau Folder Google Drive <span className="text-red-600">*</span>
            </label>
            <input
              type="url"
              required
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://drive.google.com/drive/folders/... atau https://drive.google.com/file/d/..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Catatan Singkat (Opsional)
            </label>
            <input
              type="text"
              value={catatanDraft}
              onChange={(e) => setCatatanDraft(e.target.value)}
              placeholder="Contoh: Semester Ganjil · Revisi Terbaru"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {formError && (
            <p className="text-xs font-medium text-red-600">{formError}</p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
            >
              {editingId ? 'Simpan Perubahan' : 'Simpan Dokumen'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Category Filter */}
      {docs.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-md">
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
              value={filterKategori}
              onChange={(e) => setFilterKategori(e.target.value)}
              className="px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-500 focus:outline-none"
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
            Tambahkan tautan berkas Google Drive seperti Modul Ajar, ATP, Prota/Promes, Jurnal Pembelajaran, atau Daftar Hadir agar mudah diakses kapan saja.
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
            Tidak ada dokumen yang cocok dengan pencarian atau kategori yang dipilih.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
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

            return (
              <article
                key={doc.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-bold text-emerald-700">{doc.kategori}</span>
                    <span aria-hidden="true">·</span>
                    <span>Diperbarui {formatTimestampIndo(doc.updated_at)}</span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug">
                    {doc.judul}
                  </h3>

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
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 transition-colors whitespace-nowrap"
                    >
                      Buka di Google Drive <ExternalLink className="w-3.5 h-3.5" />
                    </a>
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
                          onClick={() => handleDeleteDoc(doc.id)}
                          className="px-2.5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                        >
                          Yakin Hapus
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
      {showChangePinModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewAdminPin}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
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
          </form>
        </div>
      )}
    </div>
  );
}
