import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  KeyRound,
  Maximize2,
  RefreshCw,
  Search,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppSettings,
  ConnectionMode,
  DataSiswaRow,
  HasilGasingRow,
  SoalGasingRow,
  StudentIdentity,
} from '../types/portal';
import {
  SavedGasingCorrectionEntry,
  getGasingFallbackKey,
  getGasingRowKey,
  getSavedGasingAnnotation,
  isSoalGasingActive,
  loadAllGasingAnnotationsFromIdb,
  postGasAction,
} from '../services/gasApi';
import {
  buildTanggalLahir,
  compressImageFile,
  formatTimestampIndo,
  resolveDriveImageUrl,
} from '../utils/helpers';
import { BackToHomeBar, GasingLogo, PortalFooter, StudentSubHeader } from './PortalChrome';
import { StudentIdentityForm } from './StudentIdentityForm';

interface GasingPhotoInspection {
  namaSiswa: string;
  title: string;
  compositeSrc: string;
  overlaySrc: string;
  originalSrc: string;
  driveUrl: string;
  correctedDriveUrl?: string;
}

interface GasingViewProps {
  soalGasing: SoalGasingRow[];
  hasilGasing: HasilGasingRow[];
  dataSiswa?: DataSiswaRow[];
  settings: AppSettings;
  connectionMode: ConnectionMode;
  isRefreshing: boolean;
  onRefresh: () => void;
  onBack: () => void;
  onAppendHasilGasing: (row: HasilGasingRow) => void;
  errorMessage?: string;
  lastSyncedAt?: Date | null;
}

export function GasingView({
  soalGasing,
  hasilGasing,
  dataSiswa = [],
  settings,
  connectionMode,
  isRefreshing,
  onRefresh,
  onBack,
  onAppendHasilGasing,
  errorMessage,
  lastSyncedAt,
}: GasingViewProps) {
  const [subTab, setSubTab] = useState<'latihan' | 'cek'>('latihan');
  const [tokenInput, setTokenInput] = useState('');
  const [tokenUnlocked, setTokenUnlocked] = useState(false);

  // Active exercises preserved in latest order from GAS + Panel Guru (no random re-shuffle on sync)
  const activeExercises = useMemo(() => {
    return soalGasing.filter((s) => isSoalGasingActive(s.status_aktif));
  }, [soalGasing]);

  const [selectedSoalId, setSelectedSoalId] = useState<string>('');
  const [identity, setIdentity] = useState<StudentIdentity>({
    nama_siswa: '',
    no_absen: '',
    nisn: '',
    tanggal: '',
    bulan: '',
    tahun: '',
  });

  const [compressedPreview, setCompressedPreview] = useState<string>('');
  const [compressedBase64, setCompressedBase64] = useState<string>('');
  const [imageDims, setImageDims] = useState<string>('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState<HasilGasingRow | null>(null);

  // Cek hasil filter & annotation cache
  const [cekNama, setCekNama] = useState('');
  const [cekAbsen, setCekAbsen] = useState('');
  const [idbAnnotations, setIdbAnnotations] = useState<
    Record<string, SavedGasingCorrectionEntry>
  >({});
  const [failedPhotoMap, setFailedPhotoMap] = useState<Record<string, boolean>>({});
  const [inspectedPhoto, setInspectedPhoto] = useState<GasingPhotoInspection | null>(null);

  useEffect(() => {
    let active = true;
    void loadAllGasingAnnotationsFromIdb().then((map) => {
      if (active && map && Object.keys(map).length > 0) {
        setIdbAnnotations(map);
      }
    });
    return () => {
      active = false;
    };
  }, [hasilGasing]);

  const effectiveSelectedId =
    selectedSoalId &&
    activeExercises.some(
      (s) => s.id_soal.trim().toLowerCase() === selectedSoalId.trim().toLowerCase()
    )
      ? activeExercises.find(
          (s) => s.id_soal.trim().toLowerCase() === selectedSoalId.trim().toLowerCase()
        )!.id_soal
      : activeExercises[0]?.id_soal || '';

  const needsToken = Boolean(settings.token_gasing && settings.token_gasing.trim() !== '');
  const isLockedByToken = needsToken && !tokenUnlocked;

  const handleUnlockToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (tokenInput.trim() === settings.token_gasing.trim()) {
      setTokenUnlocked(true);
      setFormError('');
    } else {
      setFormError('Token GASING tidak sesuai. Silakan periksa dari guru.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    setIsCompressing(true);
    try {
      const res = await compressImageFile(file, 1280, 0.75);
      setCompressedPreview(res.base64DataUrl);
      setCompressedBase64(res.base64Pure);
      const approxKb = Math.round((res.base64Pure.length * 3) / 4 / 1024);
      setImageDims(`${res.width}×${res.height} px · ~${approxKb} KB`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!effectiveSelectedId) {
      setFormError('Pilih latihan Matematika GASING terlebih dahulu.');
      return;
    }
    if (!identity.nama_siswa.trim() || !identity.no_absen.trim()) {
      setFormError('Lengkapi Nama Siswa dan No. Absen.');
      return;
    }
    if (!identity.tanggal || !identity.bulan || !identity.tahun) {
      setFormError('Pilih Tanggal, Bulan, dan Tahun Lahir secara lengkap.');
      return;
    }
    if (!compressedBase64) {
      setFormError('Unggah foto hasil pekerjaan di buku tulis terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    const tglLahir = buildTanggalLahir(identity.tanggal, identity.bulan, identity.tahun);
    const ts = new Date().toISOString();

    const res = await postGasAction(
      'submitHasilGasing',
      {
        timestamp: ts,
        nama_siswa: identity.nama_siswa.trim(),
        no_absen: identity.no_absen.trim(),
        nisn: identity.nisn.trim(),
        tanggal_lahir: tglLahir,
        id_soal: effectiveSelectedId,
        foto_base64: compressedBase64,
        mime_type: 'image/jpeg',
      },
      connectionMode === 'live'
    );

    setIsSubmitting(false);
    if (!res.ok) {
      setFormError(res.message || 'Gagal mengunggah foto pekerjaan.');
      return;
    }

    const newRow: HasilGasingRow = {
      timestamp: res.data?.timestamp || ts,
      nama_siswa: identity.nama_siswa.trim(),
      no_absen: identity.no_absen.trim(),
      tanggal_lahir: tglLahir,
      id_soal: effectiveSelectedId,
      link_foto_kerja: res.data?.link_foto_kerja || compressedPreview,
      skor: '',
      catatan_guru: '',
      status: 'Menunggu Koreksi',
    };

    onAppendHasilGasing(newRow);
    setSubmitSuccess(newRow);
    setCompressedPreview('');
    setCompressedBase64('');
    setImageDims('');
  };

  const filteredHasil = useMemo(() => {
    const n = cekNama.toLowerCase().trim();
    const a = cekAbsen.trim();

    if (!n && !a) return hasilGasing.slice().reverse();

    return hasilGasing
      .filter((r) => {
        if (n && !r.nama_siswa.toLowerCase().includes(n)) return false;
        if (a && r.no_absen.trim() !== a) return false;
        return true;
      })
      .reverse();
  }, [cekAbsen, cekNama, hasilGasing]);

  const soalLookup = useMemo(() => {
    const map = new Map<string, SoalGasingRow>();
    soalGasing.forEach((s) => {
      map.set(s.id_soal, s);
      map.set(s.id_soal.trim().toLowerCase(), s);
    });
    return map;
  }, [soalGasing]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <StudentSubHeader
        title="Matematika GASING"
        subtitle="Gampang, Asyik, dan Menyenangkan · Kelas 5"
        onBack={onBack}
        connectionMode={connectionMode}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
        errorMessage={errorMessage}
        lastSyncedAt={lastSyncedAt}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-8 sm:pb-10 space-y-5">
        {/* Banner Header */}
        <section className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <GasingLogo className="w-12 h-12 sm:w-14 sm:h-14 border border-slate-200 p-1.5 shadow-2xs" />
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">Ruang Latihan Matematika GASING</h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Kerjakan soal mencongak / hitung di buku tulismu, lalu foto dan unggah hasilnya untuk dinilai guru.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl self-start sm:self-center shadow-2xs">
            <button
              type="button"
              onClick={() => setSubTab('latihan')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'latihan'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kerjakan Latihan
            </button>
            <button
              type="button"
              onClick={() => setSubTab('cek')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'cek'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cek Hasil GASING
            </button>
          </div>
        </section>

        {subTab === 'latihan' ? (
          isLockedByToken ? (
            <form
              onSubmit={handleUnlockToken}
              className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md mx-auto space-y-4"
            >
              <div className="flex items-center gap-3">
                <KeyRound className="w-5 h-5 text-emerald-600 shrink-0" />
                <h3 className="text-base font-bold text-slate-900">Masukkan Token Matematika GASING</h3>
              </div>
              <input
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Token dari guru..."
                required
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-emerald-500 focus:outline-none font-mono-tabular"
              />
              {formError && <p className="text-xs text-red-600">{formError}</p>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 cursor-pointer"
              >
                Buka Daftar Latihan
              </button>
            </form>
          ) : activeExercises.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-3">
              <p className="text-sm text-slate-600">
                Belum ada soal Matematika GASING yang berstatus <strong>AKTIF</strong> saat ini.
              </p>
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isRefreshing ? 'Memuat...' : 'Segarkan Soal GASING'}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Daftar Soal GASING Aktif */}
              <div className="lg:col-span-6 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-700">
                    Daftar Latihan GASING Aktif ({activeExercises.length} soal)
                  </h3>
                  <button
                    type="button"
                    onClick={onRefresh}
                    disabled={isRefreshing}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                    <span>Segarkan Soal</span>
                  </button>
                </div>
                {activeExercises.map((soal, index) => {
                  const selected =
                    soal.id_soal.trim().toLowerCase() ===
                    effectiveSelectedId.trim().toLowerCase();
                  const imgSrc = resolveDriveImageUrl(soal.gambar_soal);
                  return (
                    <div
                      key={soal.id_soal}
                      onClick={() => setSelectedSoalId(soal.id_soal)}
                      className={`p-4 sm:p-5 rounded-2xl border transition-all duration-150 active:scale-[0.995] cursor-pointer space-y-2.5 ${
                        selected
                          ? 'bg-emerald-50/85 border-emerald-500 ring-1 ring-emerald-400/50 shadow-xs'
                          : 'bg-white border-slate-200 hover:border-emerald-300 shadow-2xs'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-emerald-700">
                            Latihan #{index + 1} · {soal.id_soal}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100/80 text-emerald-800 text-[10px] font-bold">
                            AKTIF
                          </span>
                        </div>
                        <span className="tabular-nums">Bobot: {soal.bobot}</span>
                      </div>
                      <h4 className="text-base font-bold text-slate-900">{soal.judul_latihan}</h4>
                      <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                        {soal.pertanyaan}
                      </p>
                      {imgSrc && (
                        <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
                          <img
                            src={imgSrc}
                            alt={`Ilustrasi ${soal.judul_latihan}`}
                            referrerPolicy="no-referrer"
                            className="w-full max-h-64 object-contain"
                          />
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <span className="text-xs font-medium text-emerald-700">
                          {selected ? '● Terpilih untuk dikumpulkan' : 'Ketuk untuk memilih latihan ini'}
                        </span>
                        {selected && (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              document
                                .getElementById('gasing-submit-form')
                                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className="lg:hidden px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Kirim Foto ↓
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right: Form Identitas & Unggah Foto Pekerjaan */}
              <div
                id="gasing-submit-form"
                className="lg:col-span-6 bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-6 space-y-4 shadow-sm shadow-slate-200/50"
              >
                {submitSuccess && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1.5">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      Foto Pekerjaan Berhasil Dikirim!
                    </div>
                    <p className="text-xs text-emerald-800">
                      Status saat ini: <strong>{submitSuccess.status}</strong>. Kamu dapat memantau nilai dan catatan guru di tab <strong>Cek Hasil GASING</strong>.
                    </p>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Kirim Foto Pekerjaan Buku Tulis
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Latihan dipilih:{' '}
                      <strong className="text-emerald-700">
                        {soalLookup.get(effectiveSelectedId)?.judul_latihan ||
                          soalLookup.get(effectiveSelectedId.trim().toLowerCase())?.judul_latihan ||
                          effectiveSelectedId}
                      </strong>
                    </p>
                  </div>

                  <StudentIdentityForm
                    identity={identity}
                    onChange={setIdentity}
                    studentsList={dataSiswa}
                  />

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-700">
                      Foto Hasil Pekerjaan (Otomatis Dikompres) <span className="text-red-600">*</span>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                      <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 active:scale-[0.985] text-sm font-medium cursor-pointer transition-all duration-150">
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>Ambil Foto Kamera</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                      </label>

                      <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-[0.985] text-sm font-medium cursor-pointer transition-all duration-150">
                        <Upload className="w-4 h-4 shrink-0" />
                        <span>Pilih File Gambar</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {isCompressing && (
                      <p className="text-xs text-sky-700 font-medium">
                        Sedang memproses dan mengompres gambar...
                      </p>
                    )}

                    {compressedPreview && (
                      <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 mt-2">
                        <img
                          src={compressedPreview}
                          alt="Pratinjau foto pekerjaan GASING"
                          className="w-full max-h-64 object-contain bg-white"
                        />
                        <div className="px-3 py-2 text-xs text-slate-600 border-t border-slate-200 flex items-center justify-between">
                          <span>Siap dikirim ({imageDims})</span>
                          <button
                            type="button"
                            onClick={() => {
                              setCompressedPreview('');
                              setCompressedBase64('');
                            }}
                            className="text-red-600 hover:underline cursor-pointer"
                          >
                            Hapus Foto
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {formError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting || isCompressing}
                    className="w-full py-2.5 sm:py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-sm font-bold shadow-sm shadow-emerald-600/20 hover:from-emerald-700 hover:to-teal-700 active:scale-[0.99] transition-all duration-150 cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting ? 'Mengunggah ke Google Drive...' : 'Kirim Pekerjaan GASING'}
                  </button>
                </form>
              </div>
            </div>
          )
        ) : (
          /* Cek Hasil GASING */
          <div className="space-y-6">
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <h3 className="text-lg font-bold text-slate-900">Cek Hasil Koreksi Matematika GASING</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nama Siswa</label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={cekNama}
                      onChange={(e) => setCekNama(e.target.value)}
                      placeholder="Ketik nama..."
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">No. Absen</label>
                  <input
                    type="text"
                    value={cekAbsen}
                    onChange={(e) => setCekAbsen(e.target.value)}
                    placeholder="Contoh: 12"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none tabular-nums"
                  />
                </div>
              </div>
            </section>

            {filteredHasil.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                Belum ada kiriman Matematika GASING yang ditemukan.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredHasil.map((row, idx) => {
                  const soal = soalLookup.get(row.id_soal);
                  const photoUrl = resolveDriveImageUrl(row.link_foto_kerja);
                  const rowKey = getGasingRowKey(row);
                  const fallbackKey = getGasingFallbackKey(row);
                  const localSaved = getSavedGasingAnnotation(row);
                  const idbSaved = idbAnnotations[rowKey] || idbAnnotations[fallbackKey];

                  const compositeSrc =
                    row.annotated_composite_url ||
                    (row.link_foto_koreksi ? resolveDriveImageUrl(row.link_foto_koreksi) : '') ||
                    idbSaved?.compositeDataUrl ||
                    localSaved?.compositeDataUrl ||
                    '';
                  const overlaySrc =
                    row.annotated_overlay_url ||
                    idbSaved?.overlayDataUrl ||
                    localSaved?.overlayDataUrl ||
                    '';
                  const hasAnnotation = Boolean(
                    compositeSrc || overlaySrc || row.link_foto_koreksi
                  );
                  const originalFailed = Boolean(failedPhotoMap[`${rowKey}-${idx}`]);

                  return (
                    <article
                      key={`${row.timestamp}-${row.nama_siswa}-${idx}`}
                      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs text-slate-500">
                            {soal?.judul_latihan || row.id_soal} · {formatTimestampIndo(row.timestamp)}
                          </div>
                          <h4 className="text-base font-bold text-slate-900 mt-0.5">
                            {row.nama_siswa} (Absen {row.no_absen})
                          </h4>
                          {row.tgl_diperiksa && (
                            <div className="text-xs text-emerald-700 font-medium mt-0.5">
                              Diperiksa: {formatTimestampIndo(row.tgl_diperiksa)}
                            </div>
                          )}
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

                      {(photoUrl && !originalFailed) || hasAnnotation ? (
                        hasAnnotation ? (
                          <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {/* Foto Awal Kiriman Siswa */}
                            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col">
                              <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-slate-700">Foto Awal Siswa</span>
                                <div className="flex items-center gap-2">
                                  {photoUrl && !originalFailed && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setInspectedPhoto({
                                          namaSiswa: `${row.nama_siswa} (Absen ${row.no_absen})`,
                                          title: soal?.judul_latihan || row.id_soal,
                                          compositeSrc: '',
                                          overlaySrc: '',
                                          originalSrc: photoUrl,
                                          driveUrl: row.link_foto_kerja,
                                          correctedDriveUrl: row.link_foto_koreksi || '',
                                        })
                                      }
                                      className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                                    >
                                      <Maximize2 className="w-3 h-3" /> Perbesar
                                    </button>
                                  )}
                                  {row.link_foto_kerja && (
                                    <a
                                      href={row.link_foto_kerja}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                                    >
                                      Drive <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectedPhoto({
                                    namaSiswa: `${row.nama_siswa} (Absen ${row.no_absen})`,
                                    title: soal?.judul_latihan || row.id_soal,
                                    compositeSrc: '',
                                    overlaySrc: '',
                                    originalSrc: photoUrl,
                                    driveUrl: row.link_foto_kerja,
                                    correctedDriveUrl: row.link_foto_koreksi || '',
                                  })
                                }
                                title="Klik untuk memperbesar foto awal siswa"
                                className="group flex-1 flex items-center justify-center p-1.5 bg-white cursor-pointer overflow-hidden min-h-[11rem]"
                              >
                                {photoUrl && !originalFailed ? (
                                  <img
                                    src={photoUrl}
                                    alt={`Foto awal pekerjaan ${row.nama_siswa}`}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setFailedPhotoMap((prev) => ({
                                        ...prev,
                                        [`${rowKey}-${idx}`]: true,
                                      }))
                                    }
                                    className="block max-w-full h-44 w-auto object-contain bg-white transition-transform group-hover:scale-[1.01]"
                                  />
                                ) : (
                                  <span className="text-xs text-slate-400 px-3 text-center">
                                    Pratinjau foto awal tidak tersedia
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
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInspectedPhoto({
                                        namaSiswa: `${row.nama_siswa} (Absen ${row.no_absen})`,
                                        title: soal?.judul_latihan || row.id_soal,
                                        compositeSrc,
                                        overlaySrc,
                                        originalSrc: photoUrl,
                                        driveUrl: row.link_foto_kerja,
                                        correctedDriveUrl: row.link_foto_koreksi || '',
                                      })
                                    }
                                    className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:text-emerald-950 cursor-pointer"
                                  >
                                    <Maximize2 className="w-3 h-3" /> Perbesar
                                  </button>
                                  {row.link_foto_koreksi && (
                                    <a
                                      href={row.link_foto_koreksi}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
                                    >
                                      Drive <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectedPhoto({
                                    namaSiswa: `${row.nama_siswa} (Absen ${row.no_absen})`,
                                    title: soal?.judul_latihan || row.id_soal,
                                    compositeSrc,
                                    overlaySrc,
                                    originalSrc: photoUrl,
                                    driveUrl: row.link_foto_kerja,
                                    correctedDriveUrl: row.link_foto_koreksi || '',
                                  })
                                }
                                title="Klik untuk memperbesar hasil coretan koreksi guru"
                                className="group flex-1 flex items-center justify-center p-1.5 bg-white cursor-pointer overflow-hidden min-h-[11rem]"
                              >
                                <div className="relative inline-block max-w-full">
                                  {compositeSrc || (!originalFailed && photoUrl) ? (
                                    <img
                                      src={compositeSrc || photoUrl}
                                      alt={`Hasil coretan koreksi guru untuk ${row.nama_siswa}`}
                                      referrerPolicy="no-referrer"
                                      className="block max-w-full h-44 w-auto object-contain bg-white transition-transform group-hover:scale-[1.01]"
                                    />
                                  ) : (
                                    <div className="w-full h-44 bg-slate-50 flex items-center justify-center text-xs text-slate-500 px-3 text-center">
                                      Lembar Coretan Koreksi Guru
                                    </div>
                                  )}
                                  {!compositeSrc && overlaySrc && (
                                    <img
                                      src={overlaySrc}
                                      alt="Coretan koreksi guru"
                                      className="absolute inset-0 w-full h-full pointer-events-none select-none"
                                    />
                                  )}
                                </div>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                            <button
                              type="button"
                              onClick={() =>
                                setInspectedPhoto({
                                  namaSiswa: `${row.nama_siswa} (Absen ${row.no_absen})`,
                                  title: soal?.judul_latihan || row.id_soal,
                                  compositeSrc: '',
                                  overlaySrc: '',
                                  originalSrc: photoUrl,
                                  driveUrl: row.link_foto_kerja,
                                  correctedDriveUrl: row.link_foto_koreksi || '',
                                })
                              }
                              title="Klik untuk memperbesar hasil foto"
                              className="group relative flex items-center justify-center w-full bg-white cursor-pointer overflow-hidden min-h-[12rem]"
                            >
                              <img
                                src={photoUrl}
                                alt={`Foto pekerjaan ${row.nama_siswa}`}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedPhotoMap((prev) => ({
                                    ...prev,
                                    [`${rowKey}-${idx}`]: true,
                                  }))
                                }
                                className="block max-w-full h-52 w-auto object-contain bg-white transition-transform group-hover:scale-[1.01]"
                              />
                            </button>

                            <div className="px-3 py-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-slate-600">Foto Awal Siswa</span>
                              <div className="flex flex-wrap items-center gap-3 ml-auto">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInspectedPhoto({
                                      namaSiswa: `${row.nama_siswa} (Absen ${row.no_absen})`,
                                      title: soal?.judul_latihan || row.id_soal,
                                      compositeSrc: '',
                                      overlaySrc: '',
                                      originalSrc: photoUrl,
                                      driveUrl: row.link_foto_kerja,
                                      correctedDriveUrl: row.link_foto_koreksi || '',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                                >
                                  <Maximize2 className="w-3.5 h-3.5" /> Perbesar
                                </button>
                                {row.link_foto_kerja && (
                                  <a
                                    href={row.link_foto_kerja}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                                  >
                                    Buka Drive <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      ) : (
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-2">
                            <ImageIcon className="w-4 h-4 shrink-0" />
                            <span>Foto tidak tersedia</span>
                          </span>
                          {row.link_foto_kerja && (
                            <a
                              href={row.link_foto_kerja}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline shrink-0"
                            >
                              Cek Tautan <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                        <div>
                          <div className="text-xs text-slate-500">Nilai GASING</div>
                          <div className="text-xl font-bold text-slate-900 tabular-nums">
                            {row.skor !== '' ? row.skor : '-'}
                          </div>
                        </div>
                        <div className="col-span-2">
                          <div className="text-xs text-slate-500">Catatan Guru</div>
                          <div className="text-sm text-slate-800">
                            {row.catatan_guru || 'Belum ada catatan'}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Enlarged Photo / Annotated Correction Inspection Modal */}
      <AnimatePresence>
        {inspectedPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setInspectedPhoto(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white border border-slate-200/80 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">{inspectedPhoto.title}</div>
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    {inspectedPhoto.compositeSrc || inspectedPhoto.overlaySrc
                      ? `Hasil Koreksi Guru — ${inspectedPhoto.namaSiswa}`
                      : `Foto Pekerjaan — ${inspectedPhoto.namaSiswa}`}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {inspectedPhoto.correctedDriveUrl && (
                    <a
                      href={inspectedPhoto.correctedDriveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-700 hover:bg-emerald-100 whitespace-nowrap"
                    >
                      Buka Hasil Koreksi <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {inspectedPhoto.driveUrl && (
                    <a
                      href={inspectedPhoto.driveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-sky-700 hover:bg-sky-50 whitespace-nowrap"
                    >
                      {inspectedPhoto.correctedDriveUrl ? 'Buka Foto Asli' : 'Buka Gambar Penuh'}{' '}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setInspectedPhoto(null)}
                    className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                    aria-label="Tutup pratinjau"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-4 bg-slate-100 flex items-center justify-center overflow-auto flex-1">
                <div className="relative inline-block max-w-full bg-white rounded-xl border border-slate-200 overflow-hidden">
                  {inspectedPhoto.compositeSrc || inspectedPhoto.originalSrc ? (
                    <img
                      src={inspectedPhoto.compositeSrc || inspectedPhoto.originalSrc}
                      alt={`Hasil pekerjaan ${inspectedPhoto.namaSiswa}`}
                      referrerPolicy="no-referrer"
                      className="block max-w-full max-h-[72vh] w-auto h-auto object-contain"
                    />
                  ) : (
                    <div className="w-[min(80vw,560px)] h-80 flex items-center justify-center text-sm text-slate-500">
                      Lembar Coretan Koreksi Guru
                    </div>
                  )}
                  {!inspectedPhoto.compositeSrc && inspectedPhoto.overlaySrc && (
                    <img
                      src={inspectedPhoto.overlaySrc}
                      alt="Coretan koreksi guru"
                      className="absolute inset-0 w-full h-full pointer-events-none select-none"
                    />
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <BackToHomeBar onBack={onBack} maxWidthClass="max-w-6xl" />

      <PortalFooter hasFloatingBackBar />
    </div>
  );
}
