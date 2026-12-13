import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  KeyRound,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  AppSettings,
  ConnectionMode,
  HasilGasingRow,
  SoalGasingRow,
  StudentIdentity,
} from '../types/portal';
import { postGasAction } from '../services/gasApi';
import {
  buildTanggalLahir,
  compressImageFile,
  formatTanggalIndo,
  formatTimestampIndo,
  normalizeDateMatch,
  resolveDriveImageUrl,
  shuffleArray,
} from '../utils/helpers';
import { GasingLogo, PortalFooter, StudentSubHeader } from './PortalChrome';
import { StudentIdentityForm } from './StudentIdentityForm';

interface GasingViewProps {
  soalGasing: SoalGasingRow[];
  hasilGasing: HasilGasingRow[];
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

  // Active exercises shuffled once per session
  const activeExercises = useMemo(() => {
    const active = soalGasing.filter(
      (s) => String(s.status_aktif || '').toUpperCase().trim() === 'AKTIF'
    );
    return shuffleArray(active);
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

  // Cek hasil filter
  const [cekNama, setCekNama] = useState('');
  const [cekAbsen, setCekAbsen] = useState('');
  const [cekTglLahir, setCekTglLahir] = useState('');

  const effectiveSelectedId =
    selectedSoalId && activeExercises.some((s) => s.id_soal === selectedSoalId)
      ? selectedSoalId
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
    const t = normalizeDateMatch(cekTglLahir);

    if (!n && !a && !t) return hasilGasing.slice().reverse();

    return hasilGasing
      .filter((r) => {
        if (n && !r.nama_siswa.toLowerCase().includes(n)) return false;
        if (a && r.no_absen.trim() !== a) return false;
        if (t && normalizeDateMatch(r.tanggal_lahir) !== t) return false;
        return true;
      })
      .reverse();
  }, [cekAbsen, cekNama, cekTglLahir, hasilGasing]);

  const soalLookup = useMemo(() => {
    const map = new Map<string, SoalGasingRow>();
    soalGasing.forEach((s) => map.set(s.id_soal, s));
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

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Banner Header */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <GasingLogo className="w-14 h-14 border border-slate-200 p-1.5" />
            <div>
              <h2 className="text-xl font-bold text-slate-900">Ruang Latihan Matematika GASING</h2>
              <p className="text-sm text-slate-600">
                Kerjakan soal mencongak / hitung di buku tulismu, lalu foto dan unggah hasilnya untuk dinilai guru.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl self-start sm:self-center">
            <button
              type="button"
              onClick={() => setSubTab('latihan')}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'latihan'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kerjakan Latihan
            </button>
            <button
              type="button"
              onClick={() => setSubTab('cek')}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'cek'
                  ? 'bg-white text-emerald-700 shadow-sm'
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
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              Belum ada soal Matematika GASING yang berstatus AKTIF saat ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Daftar Soal GASING Aktif */}
              <div className="lg:col-span-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-700">
                  Pilih Latihan Aktif (Urutan Diacak)
                </h3>
                {activeExercises.map((soal, index) => {
                  const selected = soal.id_soal === effectiveSelectedId;
                  const imgSrc = resolveDriveImageUrl(soal.gambar_soal);
                  return (
                    <div
                      key={soal.id_soal}
                      onClick={() => setSelectedSoalId(soal.id_soal)}
                      className={`p-5 rounded-2xl border transition-colors cursor-pointer space-y-3 ${
                        selected
                          ? 'bg-emerald-50/70 border-emerald-500'
                          : 'bg-white border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-bold text-emerald-700">
                          Latihan #{index + 1} · {soal.id_soal}
                        </span>
                        <span>Bobot Maksimal: {soal.bobot}</span>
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
                      <div className="text-xs font-medium text-emerald-700">
                        {selected ? '● Terpilih untuk dikumpulkan' : 'Klik untuk memilih latihan ini'}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right: Form Identitas & Unggah Foto Pekerjaan */}
              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
                {submitSuccess && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      Foto Pekerjaan Berhasil Dikirim!
                    </div>
                    <p className="text-xs text-emerald-800">
                      Status saat ini: <strong>{submitSuccess.status}</strong>. Kamu dapat memantau nilai dan catatan guru di tab <strong>Cek Hasil GASING</strong>.
                    </p>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Kirim Foto Pekerjaan Buku Tulis
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Latihan dipilih:{' '}
                      <strong className="text-emerald-700">
                        {soalLookup.get(effectiveSelectedId)?.judul_latihan || effectiveSelectedId}
                      </strong>
                    </p>
                  </div>

                  <StudentIdentityForm identity={identity} onChange={setIdentity} />

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-700">
                      Foto Hasil Pekerjaan (Otomatis Dikompres) <span className="text-red-600">*</span>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-sm font-medium cursor-pointer transition-colors">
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

                      <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 text-sm font-medium cursor-pointer transition-colors">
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
                    className="w-full py-3 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Lahir</label>
                  <input
                    type="date"
                    value={cekTglLahir}
                    onChange={(e) => setCekTglLahir(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none"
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
                          <div className="text-xs text-slate-500">
                            Lahir: {formatTanggalIndo(row.tanggal_lahir)}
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

                      {photoUrl ? (
                        <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                          <img
                            src={photoUrl}
                            alt={`Foto pekerjaan ${row.nama_siswa}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-48 object-contain bg-white"
                          />
                          <div className="px-3 py-2 border-t border-slate-200 flex justify-end">
                            <a
                              href={row.link_foto_kerja}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
                            >
                              Buka Gambar Penuh <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2 text-xs text-slate-500">
                          <ImageIcon className="w-4 h-4" />
                          <span>Foto tidak tersedia</span>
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

      <PortalFooter />
    </div>
  );
}
