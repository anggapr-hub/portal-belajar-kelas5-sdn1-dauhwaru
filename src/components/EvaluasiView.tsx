import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  GraduationCap,
  KeyRound,
  Lock,
  Search,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  AppSettings,
  BankSoalRow,
  ConnectionMode,
  DataSiswaRow,
  DetailJawabanItem,
  HasilUjianRow,
  JenisTes,
  StudentIdentity,
} from '../types/portal';
import { postGasAction } from '../services/gasApi';
import {
  buildTanggalLahir,
  formatTimestampIndo,
  gradeSingleObjectiveItem,
  hasOpenEndedQuestions,
  isEssayType,
  parseDetailJawaban,
  shuffleArray,
  stringifyDetailJawaban,
} from '../utils/helpers';
import { BackToHomeBar, PortalFooter, StudentSubHeader } from './PortalChrome';
import { StudentIdentityForm } from './StudentIdentityForm';

interface EvaluasiViewProps {
  bankSoal: BankSoalRow[];
  hasilUjian: HasilUjianRow[];
  dataSiswa?: DataSiswaRow[];
  settings: AppSettings;
  connectionMode: ConnectionMode;
  isRefreshing: boolean;
  onRefresh: () => void;
  onBack: () => void;
  onAppendHasilUjian: (row: HasilUjianRow) => void;
  onExamRunningChange?: (running: boolean) => void;
  errorMessage?: string;
  lastSyncedAt?: Date | null;
}

interface ShuffledOption {
  originalKey: 'A' | 'B' | 'C' | 'D';
  originalIndex: number;
  text: string;
}

interface ActiveExamQuestion {
  soal: BankSoalRow;
  shuffledOptions: ShuffledOption[];
}

function formatTimerClock(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function EvaluasiView({
  bankSoal,
  hasilUjian,
  dataSiswa = [],
  settings,
  connectionMode,
  isRefreshing,
  onRefresh,
  onBack,
  onAppendHasilUjian,
  onExamRunningChange,
  errorMessage,
  lastSyncedAt,
}: EvaluasiViewProps) {
  const [subTab, setSubTab] = useState<'kerjakan' | 'cek'>('kerjakan');

  // Exam selection state
  const [jenisTes, setJenisTes] = useState<JenisTes>('UH');
  const [selectedMapel, setSelectedMapel] = useState<string>('');
  const [selectedPaket, setSelectedPaket] = useState<string>('');
  const [tokenInput, setTokenInput] = useState<string>('');
  const [identity, setIdentity] = useState<StudentIdentity>({
    nama_siswa: '',
    no_absen: '',
    nisn: '',
    tanggal: '',
    bulan: '',
    tahun: '',
  });
  const [setupError, setSetupError] = useState<string>('');

  // Running exam state
  const [examQuestions, setExamQuestions] = useState<ActiveExamQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [raguMap, setRaguMap] = useState<Record<string, boolean>>({});
  const [violations, setViolations] = useState<number>(0);
  const [securityWarning, setSecurityWarning] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submittedResult, setSubmittedResult] = useState<HasilUjianRow | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Check results filter state
  const [cekNama, setCekNama] = useState('');
  const [cekAbsen, setCekAbsen] = useState('');
  const [inspectedResult, setInspectedResult] = useState<HasilUjianRow | null>(null);

  const lastViolationRef = useRef<number>(0);
  const hasAutoSubmittedRef = useRef<boolean>(false);

  useEffect(() => {
    onExamRunningChange?.(Boolean(examQuestions));
  }, [examQuestions, onExamRunningChange]);

  useEffect(() => {
    if (!examQuestions || isSubmitting) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [examQuestions, isSubmitting]);

  const mapelOptions = useMemo(() => {
    const set = new Set<string>();
    bankSoal
      .filter((s) => s.jenis_tes.toUpperCase() === jenisTes)
      .forEach((s) => {
        if (s.mapel) set.add(s.mapel.trim());
      });
    return Array.from(set);
  }, [bankSoal, jenisTes]);

  useEffect(() => {
    if (mapelOptions.length > 0 && !mapelOptions.includes(selectedMapel)) {
      setSelectedMapel(mapelOptions[0]);
    } else if (mapelOptions.length === 0) {
      setSelectedMapel('');
    }
  }, [mapelOptions, selectedMapel]);

  const paketOptions = useMemo(() => {
    const set = new Set<string>();
    bankSoal
      .filter(
        (s) =>
          s.jenis_tes.toUpperCase() === jenisTes &&
          (!selectedMapel || s.mapel.trim() === selectedMapel)
      )
      .forEach((s) => {
        if (s.paket) set.add(s.paket.trim());
      });
    return Array.from(set);
  }, [bankSoal, jenisTes, selectedMapel]);

  useEffect(() => {
    if (paketOptions.length > 0 && !paketOptions.includes(selectedPaket)) {
      setSelectedPaket(paketOptions[0]);
    } else if (paketOptions.length === 0) {
      setSelectedPaket('');
    }
  }, [paketOptions, selectedPaket]);

  const matchingQuestions = useMemo(() => {
    return bankSoal.filter(
      (s) =>
        s.jenis_tes.toUpperCase() === jenisTes &&
        s.mapel.trim() === selectedMapel &&
        s.paket.trim() === selectedPaket
    );
  }, [bankSoal, jenisTes, selectedMapel, selectedPaket]);

  // Token can come from BankSoal.token on that package OR global Pengaturan.token_evaluasi
  const packageToken = useMemo(() => {
    const found = matchingQuestions.find((s) => s.token && s.token.trim() !== '');
    return found ? found.token.trim() : '';
  }, [matchingQuestions]);

  const requiredToken = packageToken || (settings.token_evaluasi ? settings.token_evaluasi.trim() : '');

  const isQuestionAnswered = useCallback(
    (q: ActiveExamQuestion, rawAns: string): boolean => {
      const tipe = q.soal.tipe_soal.toUpperCase().trim();
      if (tipe === 'PGK_BS') {
        return String(rawAns || '')
          .split(',')
          .some((v) => v === 'B' || v === 'S');
      }
      return String(rawAns || '').replace(/,/g, '').trim().length > 0;
    },
    []
  );

  const questionStatusSummary = useMemo(() => {
    if (!examQuestions) {
      return { terjawab: 0, ragu: 0, belum: 0, totalAnswered: 0 };
    }
    let terjawab = 0;
    let ragu = 0;
    let belum = 0;
    let totalAnswered = 0;
    for (const q of examQuestions) {
      const id = q.soal.id_soal;
      const answered = isQuestionAnswered(q, answers[id] || '');
      if (answered) totalAnswered += 1;
      if (raguMap[id]) {
        ragu += 1;
      } else if (answered) {
        terjawab += 1;
      } else {
        belum += 1;
      }
    }
    return { terjawab, ragu, belum, totalAnswered };
  }, [answers, examQuestions, isQuestionAnswered, raguMap]);

  const answeredCount = questionStatusSummary.totalAnswered;

  const handleSubmitExam = useCallback(
    async (violationCountOverride?: number, isAuto = false) => {
      if (!examQuestions || isSubmitting) return;
      setIsSubmitting(true);

      const finalViolations = violationCountOverride ?? violations;
      const tglLahir = buildTanggalLahir(identity.tanggal, identity.bulan, identity.tahun);

      let totalAllBobot = 0;
      let earnedObjectiveBobot = 0;
      const containsEssay = hasOpenEndedQuestions(examQuestions.map((q) => q.soal));

      const detailItems: DetailJawabanItem[] = examQuestions.map((q, idx) => {
        const soal = q.soal;
        const bobot = Number(soal.bobot) > 0 ? Number(soal.bobot) : 10;
        totalAllBobot += bobot;
        const rawAns = answers[soal.id_soal] || '';

        if (isEssayType(soal.tipe_soal)) {
          return {
            id_soal: soal.id_soal,
            nomor: idx + 1,
            tipe_soal: soal.tipe_soal,
            pertanyaan: soal.pertanyaan,
            jawaban_siswa: rawAns,
            kunci: soal.kunci,
            bobot,
            skor_didapat: 0,
            is_correct: null,
            pembahasan: soal.pembahasan,
          };
        }

        const graded = gradeSingleObjectiveItem(soal, rawAns);
        earnedObjectiveBobot += graded.skorDidapat;
        return {
          id_soal: soal.id_soal,
          nomor: idx + 1,
          tipe_soal: soal.tipe_soal,
          pertanyaan: soal.pertanyaan,
          jawaban_siswa: rawAns,
          kunci: soal.kunci,
          bobot,
          skor_didapat: graded.skorDidapat,
          is_correct: graded.isCorrect,
          pembahasan: soal.pembahasan,
        };
      });

      const safeTotal = totalAllBobot > 0 ? totalAllBobot : 100;
      const skorOtomatis = Math.round((earnedObjectiveBobot / safeTotal) * 100);
      const skorUraian = 0;
      const totalSkor = skorOtomatis;
      const status = containsEssay
        ? 'Menunggu Koreksi Guru'
        : totalSkor >= settings.kktp
          ? 'Lulus'
          : 'Remedial';

      const newRow: HasilUjianRow = {
        timestamp: new Date().toISOString(),
        nama_siswa: identity.nama_siswa.trim(),
        no_absen: identity.no_absen.trim(),
        tanggal_lahir: tglLahir,
        jenis_tes: jenisTes,
        paket: selectedPaket,
        mapel: selectedMapel,
        skor: totalSkor,
        status,
        pelanggaran: finalViolations,
        detail_jawaban: stringifyDetailJawaban(identity.nisn, detailItems),
        skor_otomatis: skorOtomatis,
        skor_uraian: skorUraian,
        catatan_guru: isAuto
          ? 'Dikirim otomatis karena batas pelanggaran keamanan tercapai.'
          : '',
      };

      const res = await postGasAction(
        'submitHasilUjian',
        {
          ...newRow,
          nisn: identity.nisn.trim(),
          row: newRow,
        },
        connectionMode === 'live'
      );

      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }

      if (res.data?.timestamp) {
        newRow.timestamp = res.data.timestamp;
      }

      onAppendHasilUjian(newRow);
      setExamQuestions(null);
      setSubmittedResult(newRow);
      setIsSubmitting(false);
    },
    [
      answers,
      connectionMode,
      examQuestions,
      identity,
      isSubmitting,
      jenisTes,
      onAppendHasilUjian,
      selectedMapel,
      selectedPaket,
      settings.kktp,
      violations,
    ]
  );

  // Strict security mode listeners during active exam
  useEffect(() => {
    if (!examQuestions || !settings.mode_keamanan_ketat) return;

    const recordViolation = (reason: string) => {
      const now = Date.now();
      if (now - lastViolationRef.current < 1500) return;
      lastViolationRef.current = now;

      setViolations((prev) => {
        const next = prev + 1;
        setSecurityWarning(
          `Peringatan Keamanan (${next}/3): ${reason}. Jika mencapai 3 pelanggaran, ujian dikirim otomatis.`
        );
        if (next >= 3 && !hasAutoSubmittedRef.current) {
          hasAutoSubmittedRef.current = true;
          setTimeout(() => {
            handleSubmitExam(next, true);
          }, 400);
        }
        return next;
      });
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        recordViolation('Terdeteksi meninggalkan tab/halaman ujian');
      }
    };
    const onBlur = () => {
      recordViolation('Fokus jendela ujian berpindah');
    };
    const blockEvent = (e: Event) => {
      e.preventDefault();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        ['c', 'v', 'x', 'u', 'p', 'a'].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    document.addEventListener('copy', blockEvent);
    document.addEventListener('cut', blockEvent);
    document.addEventListener('paste', blockEvent);
    document.addEventListener('contextmenu', blockEvent);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('copy', blockEvent);
      document.removeEventListener('cut', blockEvent);
      document.removeEventListener('paste', blockEvent);
      document.removeEventListener('contextmenu', blockEvent);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [examQuestions, handleSubmitExam, settings.mode_keamanan_ketat]);

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError('');

    if (!identity.nama_siswa.trim() || !identity.no_absen.trim()) {
      setSetupError('Mohon lengkapi Nama Siswa dan No. Absen terlebih dahulu.');
      return;
    }
    if (!identity.tanggal || !identity.bulan || !identity.tahun) {
      setSetupError('Mohon pilih Tanggal, Bulan, dan Tahun Lahir secara lengkap.');
      return;
    }
    if (matchingQuestions.length === 0) {
      setSetupError('Belum ada soal tersedia pada pilihan jenis tes, mapel, dan paket ini.');
      return;
    }
    if (requiredToken && tokenInput.trim().toUpperCase() !== requiredToken.toUpperCase()) {
      setSetupError('Token evaluasi tidak sesuai. Silakan periksa kembali token dari guru.');
      return;
    }

    const prepared: ActiveExamQuestion[] = shuffleArray(matchingQuestions).map((soal) => {
      const rawOpts: ShuffledOption[] = (
        [
          { originalKey: 'A', originalIndex: 0, text: soal.opsi_a },
          { originalKey: 'B', originalIndex: 1, text: soal.opsi_b },
          { originalKey: 'C', originalIndex: 2, text: soal.opsi_c },
          { originalKey: 'D', originalIndex: 3, text: soal.opsi_d },
        ] as ShuffledOption[]
      ).filter((o) => String(o.text || '').trim() !== '');

      return {
        soal,
        shuffledOptions: isEssayType(soal.tipe_soal) ? [] : shuffleArray(rawOpts),
      };
    });

    hasAutoSubmittedRef.current = false;
    setViolations(0);
    setSecurityWarning('');
    setAnswers({});
    setRaguMap({});
    setElapsedSeconds(0);
    setSubmittedResult(null);
    setExamQuestions(prepared);

    if (settings.mode_keamanan_ketat) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  const setPgAnswer = (idSoal: string, originalKey: string) => {
    setAnswers((prev) => ({ ...prev, [idSoal]: originalKey }));
  };

  const togglePgkAnswer = (idSoal: string, originalKey: string) => {
    setAnswers((prev) => {
      const current = new Set(
        (prev[idSoal] || '')
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
      );
      if (current.has(originalKey)) current.delete(originalKey);
      else current.add(originalKey);
      return { ...prev, [idSoal]: Array.from(current).sort().join(',') };
    });
  };

  const setPgkBsAnswer = (idSoal: string, originalIndex: number, bsValue: 'B' | 'S') => {
    setAnswers((prev) => {
      const arr = (prev[idSoal] || ',,,').split(',');
      while (arr.length < 4) arr.push('');
      arr[originalIndex] = bsValue;
      return { ...prev, [idSoal]: arr.slice(0, 4).join(',') };
    });
  };

  const filteredCekResults = useMemo(() => {
    const n = cekNama.toLowerCase().trim();
    const a = cekAbsen.trim();

    if (!n && !a) return hasilUjian.slice().reverse();

    return hasilUjian
      .filter((r) => {
        if (n && !r.nama_siswa.toLowerCase().includes(n)) return false;
        if (a && r.no_absen.trim() !== a) return false;
        return true;
      })
      .reverse();
  }, [cekAbsen, cekNama, hasilUjian]);

  const renderResultDetail = (result: HasilUjianRow) => {
    const parsed = parseDetailJawaban(result.detail_jawaban);
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="text-xs text-slate-500 mb-1">
              {result.jenis_tes} · {result.mapel} · {result.paket}
            </div>
            <h2 className="text-xl font-bold text-slate-900">{result.nama_siswa}</h2>
            <div className="text-xs text-slate-600 mt-0.5">
              No. Absen {result.no_absen}
              {parsed.nisn ? ` · NISN ${parsed.nisn}` : ''}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-500">Skor Akhir</div>
              <div className="text-3xl font-bold text-slate-900 tabular-nums">{result.skor}</div>
            </div>
            <div
              className={`px-3.5 py-2 rounded-xl text-sm font-bold ${
                result.status.toLowerCase() === 'lulus'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : result.status.toLowerCase().includes('menunggu')
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {result.status}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500">Skor Otomatis (Objektif)</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {result.skor_otomatis}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500">Skor Uraian (Koreksi Guru)</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {result.status.toLowerCase().includes('menunggu') ? 'Menunggu' : result.skor_uraian}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500">KKTP / Pelanggaran</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {settings.kktp} / {result.pelanggaran}
            </div>
          </div>
        </div>

        {result.catatan_guru && (
          <div className="p-4 rounded-xl bg-sky-50 border border-sky-200">
            <div className="text-xs font-bold text-sky-900 mb-1">Catatan Guru</div>
            <p className="text-sm text-slate-800">{result.catatan_guru}</p>
          </div>
        )}

        {!settings.akses_kunci_siswa ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3 text-sm text-slate-600">
            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              Kunci jawaban dan pembahasan sedang dinonaktifkan oleh guru. Hubungi guru kelas jika memerlukan pembahasan.
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Rincian Jawaban &amp; Pembahasan</h3>
            {parsed.items.map((item, idx) => (
              <div
                key={`${item.id_soal}-${idx}`}
                className="p-4 rounded-xl border border-slate-200 bg-white space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Soal {idx + 1} · {item.tipe_soal} · Bobot {item.bobot}
                  </span>
                  <span className="font-bold tabular-nums text-slate-700">
                    Skor: {item.skor_didapat} / {item.bobot}
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-900 whitespace-pre-line">
                  {item.pertanyaan}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block mb-0.5">Jawaban Kamu:</span>
                    <span className="font-medium text-slate-900">{item.jawaban_siswa || '(Kosong)'}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                    <span className="text-emerald-700 block mb-0.5">Kunci / Rubrik:</span>
                    <span className="font-medium text-emerald-950">{item.kunci || '-'}</span>
                  </div>
                </div>
                {item.pembahasan && (
                  <div className="text-xs text-slate-600 pt-1">
                    <span className="font-bold text-slate-700">Pembahasan:</span> {item.pembahasan}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`min-h-screen flex flex-col bg-slate-50 ${
        examQuestions && settings.mode_keamanan_ketat ? 'select-none' : ''
      }`}
    >
      {!examQuestions && (
        <StudentSubHeader
          title="Evaluasi Pembelajaran (UH, SAS, SAT)"
          subtitle="SD Negeri 1 Dauh Waru · Kelas 5"
          onBack={onBack}
          connectionMode={connectionMode}
          isRefreshing={isRefreshing}
          onRefresh={onRefresh}
          errorMessage={errorMessage}
          lastSyncedAt={lastSyncedAt}
        />
      )}

      <main
        className={`flex-1 w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-8 sm:pb-10 ${
          examQuestions ? 'max-w-7xl' : 'max-w-5xl'
        }`}
      >
        {examQuestions ? (
          <div className="space-y-6">
            {/* Sticky Exam Header with Live Progress Bar */}
            <div className="sticky top-2 z-30 bg-white/95 backdrop-blur border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500">
                    {jenisTes} · {selectedMapel} · {selectedPaket}
                  </div>
                  <div className="text-base font-bold text-slate-900">
                    {identity.nama_siswa} (Absen {identity.no_absen})
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                    <span>{formatTimerClock(elapsedSeconds)}</span>
                  </span>
                  <span className="text-xs font-bold text-slate-600 tabular-nums">
                    Terjawab {answeredCount} / {examQuestions.length}
                  </span>
                  {settings.mode_keamanan_ketat && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 tabular-nums">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      Pelanggaran: {violations} / 3
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSubmitExam()}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    {isSubmitting ? 'Mengirim...' : 'Kumpulkan Jawaban'}
                  </button>
                </div>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-sky-600 transition-all duration-300"
                  style={{
                    width: `${
                      examQuestions.length > 0
                        ? Math.round((answeredCount / examQuestions.length) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            {securityWarning && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-3 text-sm font-medium">
                <AlertTriangle className="w-5 h-5 shrink-0 text-red-600" />
                <span>{securityWarning}</span>
              </div>
            )}

            {/* Split Workspace: Questions (Left) + Question Status & Ragu-ragu Navigator (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-6 items-start">
              {/* Question Cards */}
              <div className="space-y-5 order-2 lg:order-1">
                {examQuestions.map((item, idx) => {
                  const { soal, shuffledOptions } = item;
                  const tipe = soal.tipe_soal.toUpperCase().trim();
                  const currentAns = answers[soal.id_soal] || '';
                  const isRagu = Boolean(raguMap[soal.id_soal]);
                  const isAnswered = isQuestionAnswered(item, currentAns);

                  return (
                    <section
                      key={soal.id_soal}
                      id={`exam-soal-${idx + 1}`}
                      className={`scroll-mt-32 bg-white border rounded-2xl p-5 sm:p-6 space-y-4 transition-colors ${
                        isRagu
                          ? 'border-amber-300'
                          : isAnswered
                            ? 'border-emerald-200'
                            : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center justify-center px-2.5 py-1 rounded-lg font-bold tabular-nums ${
                              isRagu
                                ? 'bg-amber-100 text-amber-900'
                                : isAnswered
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            Soal {idx + 1}
                          </span>
                          <span>
                            {tipe === 'PG'
                              ? 'Pilihan Ganda'
                              : tipe === 'PGK'
                                ? 'Pilihan Ganda Kompleks (Bisa pilih lebih dari 1)'
                                : tipe === 'PGK_BS'
                                  ? 'Benar / Salah'
                                  : 'Jawaban Terbuka / Uraian'}
                            {' · '}Bobot {soal.bobot}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setRaguMap((prev) => ({
                              ...prev,
                              [soal.id_soal]: !prev[soal.id_soal],
                            }))
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            isRagu
                              ? 'bg-amber-400 border-amber-500 text-amber-950'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-800'
                          }`}
                        >
                          <Flag className="w-3.5 h-3.5" />
                          {isRagu ? 'Ragu-ragu' : 'Tandai Ragu-ragu'}
                        </button>
                      </div>

                    <div className="text-base text-slate-900 leading-relaxed whitespace-pre-line font-medium">
                      {soal.pertanyaan}
                    </div>

                    {tipe === 'PG' && (
                      <div className="space-y-2.5 pt-1">
                        {shuffledOptions.map((opt, optIdx) => {
                          const displayLetter = ['A', 'B', 'C', 'D'][optIdx] || 'A';
                          const selected = currentAns === opt.originalKey;
                          return (
                            <button
                              key={opt.originalKey}
                              type="button"
                              onClick={() => setPgAnswer(soal.id_soal, opt.originalKey)}
                              className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3 cursor-pointer ${
                                selected
                                  ? 'bg-sky-50 border-sky-500 text-sky-950'
                                  : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <span
                                className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold shrink-0 ${
                                  selected
                                    ? 'bg-sky-600 text-white'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {displayLetter}
                              </span>
                              <span className="text-sm leading-relaxed pt-0.5">{opt.text}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {tipe === 'PGK' && (
                      <div className="space-y-2.5 pt-1">
                        {shuffledOptions.map((opt) => {
                          const selectedList = currentAns
                            .split(',')
                            .map((x) => x.trim())
                            .filter(Boolean);
                          const selected = selectedList.includes(opt.originalKey);
                          return (
                            <button
                              key={opt.originalKey}
                              type="button"
                              onClick={() => togglePgkAnswer(soal.id_soal, opt.originalKey)}
                              className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3 cursor-pointer ${
                                selected
                                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                                  : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <span
                                className={`inline-flex items-center justify-center w-6 h-6 rounded-md border text-xs font-bold shrink-0 mt-0.5 ${
                                  selected
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-white border-slate-300 text-transparent'
                                }`}
                              >
                                ✓
                              </span>
                              <span className="text-sm leading-relaxed">{opt.text}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {tipe === 'PGK_BS' && (
                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <table className="w-full text-sm">
                          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                            <tr>
                              <th className="text-left py-2.5 px-4 font-bold">Pernyataan</th>
                              <th className="text-center py-2.5 px-3 font-bold w-36">Pilihan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {shuffledOptions.map((opt) => {
                              const arr = (currentAns || ',,,').split(',');
                              const val = arr[opt.originalIndex] || '';
                              return (
                                <tr key={opt.originalKey}>
                                  <td className="py-3 px-4 text-slate-800">{opt.text}</td>
                                  <td className="py-3 px-3">
                                    <div className="flex items-center justify-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPgkBsAnswer(soal.id_soal, opt.originalIndex, 'B')
                                        }
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                                          val === 'B'
                                            ? 'bg-emerald-600 border-emerald-600 text-white'
                                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                        }`}
                                      >
                                        Benar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPgkBsAnswer(soal.id_soal, opt.originalIndex, 'S')
                                        }
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                                          val === 'S'
                                            ? 'bg-red-600 border-red-600 text-white'
                                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                        }`}
                                      >
                                        Salah
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {isEssayType(tipe) && (
                      <div className="pt-1">
                        <textarea
                          rows={4}
                          value={currentAns}
                          onChange={(e) =>
                            setAnswers((prev) => ({ ...prev, [soal.id_soal]: e.target.value }))
                          }
                          placeholder="Tuliskan jawaban lengkap dan jelas di sini..."
                          className="w-full px-4 py-3 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                    )}
                    </section>
                  );
                })}
              </div>

              {/* Right Sidebar: Color-coded Status & Question Navigator */}
              <aside className="order-1 lg:order-2 lg:sticky lg:top-28 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Rincian Status Soal</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Klik nomor soal untuk langsung menuju butir soal tersebut.
                  </p>
                </div>

                {/* 3 Color-Coded Counters */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="text-lg font-bold text-emerald-700 tabular-nums">
                      {questionStatusSummary.terjawab}
                    </div>
                    <div className="text-[11px] font-bold text-emerald-800">Terjawab</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300">
                    <div className="text-lg font-bold text-amber-800 tabular-nums">
                      {questionStatusSummary.ragu}
                    </div>
                    <div className="text-[11px] font-bold text-amber-900">Ragu-ragu</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200">
                    <div className="text-lg font-bold text-slate-700 tabular-nums">
                      {questionStatusSummary.belum}
                    </div>
                    <div className="text-[11px] font-bold text-slate-600">Belum</div>
                  </div>
                </div>

                {/* Number Grid */}
                <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-2">
                  {examQuestions.map((item, idx) => {
                    const id = item.soal.id_soal;
                    const isRagu = Boolean(raguMap[id]);
                    const isAnswered = isQuestionAnswered(item, answers[id] || '');
                    const btnStyle = isRagu
                      ? 'bg-amber-400 border-amber-500 text-amber-950 hover:bg-amber-500'
                      : isAnswered
                        ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200';
                    const statusLabel = isRagu
                      ? 'Ragu-ragu'
                      : isAnswered
                        ? 'Sudah Terjawab'
                        : 'Belum Terjawab';

                    return (
                      <button
                        key={id}
                        type="button"
                        title={`Soal ${idx + 1}: ${statusLabel}`}
                        onClick={() => {
                          document
                            .getElementById(`exam-soal-${idx + 1}`)
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className={`h-9 rounded-lg border text-xs font-bold tabular-nums transition-colors cursor-pointer ${btnStyle}`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                {/* Color Legend */}
                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 rounded-xs bg-emerald-600 shrink-0" />
                    <span>Hijau: Sudah terjawab</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 rounded-xs bg-amber-400 border border-amber-500 shrink-0" />
                    <span>Kuning: Ditandai ragu-ragu</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 rounded-xs bg-slate-100 border border-slate-300 shrink-0" />
                    <span>Abu-abu: Belum terjawab</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSubmitExam()}
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  {isSubmitting ? 'Mengirim Jawaban...' : 'Selesai & Kumpulkan'}
                </button>
              </aside>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => handleSubmitExam()}
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 text-white text-base font-bold hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {isSubmitting ? 'Mengirim Jawaban...' : 'Selesai & Kumpulkan Evaluasi'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setSubTab('kerjakan');
                  setInspectedResult(null);
                }}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  subTab === 'kerjakan'
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Kerjakan Evaluasi
              </button>
              <button
                type="button"
                onClick={() => setSubTab('cek')}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  subTab === 'cek'
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cek Hasil &amp; Nilai Saya
              </button>
            </div>

            {subTab === 'kerjakan' ? (
              submittedResult ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span className="text-sm font-medium">
                        Evaluasi berhasil dikumpulkan dan dicatat ke sistem.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubmittedResult(null)}
                      className="px-3.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Kerjakan Evaluasi Lain
                    </button>
                  </div>
                  {renderResultDetail(submittedResult)}
                </div>
              ) : (
                <form
                  onSubmit={handleStartExam}
                  className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-sm shadow-slate-200/50"
                >
                  <div className="flex items-start gap-3">
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-sky-600 to-indigo-700 text-white shadow-sm shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                        Persiapan Evaluasi Pembelajaran
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                        Pilih jenis tes, mata pelajaran, paket soal, lengkapi data dirimu, dan masukkan token evaluasi sebelum memulai.
                      </p>
                    </div>
                  </div>

                  {settings.mode_keamanan_ketat && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900">
                      <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold">Mode Keamanan Ketat Aktif</div>
                        <p className="text-xs mt-0.5 text-amber-800">
                          Ujian berjalan dalam layar penuh, fitur salin/tempel dinonaktifkan, dan berpindah tab/aplikasi akan tercatat sebagai pelanggaran (batas 3 kali sebelum terkirim otomatis).
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Step 1: Jenis Tes, Mapel, Paket */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        1. Pilih Jenis Tes
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
                        {(
                          [
                            { id: 'UH', label: 'Ulangan Harian (UH)' },
                            { id: 'STS', label: 'Sumatif Tengah Semester (STS)' },
                            { id: 'SAS', label: 'Sumatif Akhir Semester (SAS)' },
                            { id: 'SAT', label: 'Sumatif Akhir Tahun (SAT)' },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setJenisTes(t.id)}
                            className={`p-2.5 sm:p-3 rounded-xl border text-xs font-bold transition-all duration-150 active:scale-[0.985] cursor-pointer ${
                              jenisTes === t.id
                                ? 'bg-sky-600 border-sky-600 text-white shadow-xs'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Mata Pelajaran
                        </label>
                        <select
                          value={selectedMapel}
                          onChange={(e) => setSelectedMapel(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none transition-colors"
                        >
                          {mapelOptions.length === 0 ? (
                            <option value="">Belum ada soal {jenisTes}</option>
                          ) : (
                            mapelOptions.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Paket Soal
                        </label>
                        <select
                          value={selectedPaket}
                          onChange={(e) => setSelectedPaket(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none transition-colors"
                        >
                          {paketOptions.length === 0 ? (
                            <option value="">Belum ada paket</option>
                          ) : (
                            paketOptions.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Step 2: Identitas Siswa */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-100">
                    <div className="text-xs font-bold text-slate-700">2. Identitas Siswa</div>
                    <StudentIdentityForm
                      identity={identity}
                      onChange={setIdentity}
                      studentsList={dataSiswa}
                    />
                  </div>

                  {/* Step 3: Token Evaluasi (Always Visible) */}
                  <div className="space-y-1.5 pt-3 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-700">
                      3. Token Evaluasi{' '}
                      {requiredToken ? (
                        <span className="text-red-600">* (Wajib Diisi)</span>
                      ) : (
                        <span className="font-normal text-slate-500">
                          (Opsional — paket ini terbuka tanpa token khusus)
                        </span>
                      )}
                    </label>
                    <div className="relative max-w-md">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                        placeholder={
                          requiredToken
                            ? 'Masukkan token evaluasi dari guru'
                            : 'Masukkan token jika diberikan guru'
                        }
                        required={Boolean(requiredToken)}
                        className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none font-mono-tabular uppercase transition-colors"
                      />
                    </div>
                  </div>

                  {setupError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>{setupError}</span>
                    </div>
                  )}

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-500">
                      {matchingQuestions.length > 0
                        ? `Tersedia ${matchingQuestions.length} butir soal pada paket ini · Urutan soal & opsi diacak otomatis`
                        : 'Pilih paket soal yang tersedia'}
                    </div>
                    <button
                      type="submit"
                      disabled={matchingQuestions.length === 0}
                      className="group inline-flex items-center gap-3 pl-3 pr-5 py-2.5 rounded-2xl bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 text-white text-sm font-bold shadow-md shadow-sky-600/20 hover:from-sky-700 hover:via-blue-700 hover:to-indigo-700 hover:shadow-lg active:scale-[0.985] transition-all duration-150 cursor-pointer disabled:opacity-50"
                    >
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/20 ring-1 ring-white/30">
                        <GraduationCap className="w-4 h-4 text-white" />
                      </span>
                      <span>Mulai Kerjakan Evaluasi</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </form>
              )
            ) : (
              <div className="space-y-5">
                <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3.5 shadow-xs">
                  <h2 className="text-lg font-bold text-slate-900">
                    Cari &amp; Cek Hasil Evaluasi Saya
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Nama Siswa
                      </label>
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={cekNama}
                          onChange={(e) => setCekNama(e.target.value)}
                          placeholder="Ketik nama..."
                          className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        No. Absen
                      </label>
                      <input
                        type="text"
                        value={cekAbsen}
                        onChange={(e) => setCekAbsen(e.target.value)}
                        placeholder="Contoh: 12"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>
                </section>

                {inspectedResult ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setInspectedResult(null)}
                      className="text-sm font-medium text-sky-700 hover:underline cursor-pointer"
                    >
                      ← Kembali ke Daftar Hasil
                    </button>
                    {renderResultDetail(inspectedResult)}
                  </div>
                ) : filteredCekResults.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                    Belum ada hasil evaluasi yang cocok dengan pencarian.
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                          <tr>
                            <th className="text-left py-3 px-4 font-bold">Nama &amp; Absen</th>
                            <th className="text-left py-3 px-4 font-bold">Evaluasi</th>
                            <th className="text-right py-3 px-4 font-bold">Objektif</th>
                            <th className="text-right py-3 px-4 font-bold">Uraian</th>
                            <th className="text-right py-3 px-4 font-bold">Skor</th>
                            <th className="text-left py-3 px-4 font-bold">Status</th>
                            <th className="text-right py-3 px-4 font-bold">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredCekResults.map((r, i) => (
                            <tr key={`${r.timestamp}-${r.nama_siswa}-${i}`} className="hover:bg-slate-50">
                              <td className="py-3 px-4">
                                <div className="font-bold text-slate-900">{r.nama_siswa}</div>
                                <div className="text-xs text-slate-500">
                                  Absen {r.no_absen} · {formatTimestampIndo(r.timestamp)}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-medium text-slate-800">
                                  {r.jenis_tes} · {r.mapel}
                                </div>
                                <div className="text-xs text-slate-500">{r.paket}</div>
                              </td>
                              <td className="py-3 px-4 text-right tabular-nums">{r.skor_otomatis}</td>
                              <td className="py-3 px-4 text-right tabular-nums">
                                {r.status.toLowerCase().includes('menunggu') ? '-' : r.skor_uraian}
                              </td>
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
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => setInspectedResult(r)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
                                >
                                  <Eye className="w-3.5 h-3.5" /> Detail
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {!examQuestions && <BackToHomeBar onBack={onBack} maxWidthClass="max-w-5xl" />}

      <PortalFooter hasFloatingBackBar={!examQuestions} />
    </div>
  );
}
