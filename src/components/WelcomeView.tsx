import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  LockKeyhole,
} from 'lucide-react';
import { ActiveView, ConnectionMode } from '../types/portal';
import {
  ConnectionStatusStrip,
  GasingLogo,
  PortalFooter,
  SchoolLogo,
} from './PortalChrome';

interface WelcomeViewProps {
  onNavigate: (view: ActiveView) => void;
  connectionMode: ConnectionMode;
  isRefreshing: boolean;
  onRefresh: () => void;
  errorMessage?: string;
  lastSyncedAt?: Date | null;
}

export function WelcomeView({
  onNavigate,
  connectionMode,
  isRefreshing,
  onRefresh,
  errorMessage,
  lastSyncedAt,
}: WelcomeViewProps) {
  const cardSpring = {
    duration: 0.28,
    ease: [0.22, 1, 0.36, 1] as const,
  };

  return (
    <div className="relative min-h-screen flex flex-col overflow-hidden bg-[#f7faf9]">
      {/* Soft Calming Pastel Backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <img
          src="/src/assets/images/hero_abstract_backdrop_1797145993745.jpg"
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover animate-gentle-drift opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-white/95 via-emerald-50/75 to-sky-50/85" />

        <svg
          className="absolute -top-24 -right-24 w-[440px] h-[440px] text-sky-300/20 animate-float-slow"
          viewBox="0 0 200 200"
          fill="none"
        >
          <circle cx="100" cy="100" r="82" stroke="currentColor" strokeWidth="16" />
          <circle cx="100" cy="100" r="44" fill="currentColor" opacity="0.28" />
        </svg>
        <svg
          className="absolute bottom-12 -left-20 w-[360px] h-[360px] text-emerald-300/20 animate-float-slow"
          style={{ animationDelay: '2.5s' }}
          viewBox="0 0 200 200"
          fill="none"
        >
          <rect x="30" y="30" width="140" height="140" rx="36" stroke="currentColor" strokeWidth="12" />
        </svg>
      </div>

      {/* Top Navigation Bar */}
      <header className="relative z-10 w-full border-b border-slate-200/55 bg-white/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-14 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SchoolLogo className="w-9 h-9" />
            <span className="text-sm sm:text-base font-bold text-slate-900 whitespace-nowrap">
              SD Negeri 1 Dauh Waru · Kelas 5
            </span>
          </div>

          <div className="shrink-0">
            <ConnectionStatusStrip
              connectionMode={connectionMode}
              isRefreshing={isRefreshing}
              onRefresh={onRefresh}
              errorMessage={errorMessage}
              lastSyncedAt={lastSyncedAt}
            />
          </div>
        </div>
      </header>

      {/* Main Welcome Hero */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-5xl"
        >
          <div className="bg-white/92 backdrop-blur-md border border-slate-200/60 rounded-3xl shadow-sm shadow-slate-200/45 p-6 sm:p-8 lg:p-10">
            {/* School Identity + Logo + KLS. 5 */}
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <SchoolLogo className="w-10 h-10" />
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs font-bold tracking-wider uppercase whitespace-nowrap">
                  KLS. 5
                </span>
                <span className="text-sm font-medium text-slate-600">
                  SD Negeri 1 Dauh Waru · Ruang Belajar &amp; Evaluasi
                </span>
              </div>
            </div>

            {/* Bebas Neue Regular Headline with Continuous Dynamic Gradient Flow */}
            <h1 className="font-display-bebas hero-title-gradient-flow bg-clip-text text-transparent text-[2rem] sm:text-[2.75rem] lg:text-[3.25rem] leading-[1.08] max-w-4xl text-balance mb-3">
              Selamat Datang di Portal Belajar &amp; Evaluasi Kelas 5 SD Negeri 1 Dauh Waru
            </h1>

            <p className="text-sm sm:text-base text-slate-600 max-w-[65ch] leading-[1.65] mb-7">
              Temukan materi pembelajaran setiap semester, ikuti evaluasi harian dan ujian dengan percaya diri, latih ketangkasan berhitung lewat Matematika GASING, serta kelola data kelas secara terpadu melalui Panel Guru.
            </p>

            {/* Clear Separation: Mode Siswa vs Mode Guru */}
            <div className="space-y-6">
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-bold text-slate-800 uppercase tracking-wider">
                    Mode Siswa
                  </span>
                  <span>Akses langsung · Pilih nama dari daftar kelas</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
                  <motion.button
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.985 }}
                    transition={cardSpring}
                    onClick={() => onNavigate('materi')}
                    className="group card-pastel-emerald flex items-center justify-between gap-3.5 p-5 rounded-2xl border border-emerald-400/55 hover:border-teal-500/75 text-[#032330] shadow-xs shadow-teal-950/10 hover:shadow-md hover:shadow-teal-950/15 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-white/95 border border-white/80 shadow-xs shrink-0">
                        <BookOpen className="w-5 h-5 text-teal-800" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-base sm:text-lg font-bold text-[#032330] leading-snug">
                          Masuk Ruang Belajar
                        </div>
                        <div className="text-xs sm:text-sm text-[#083344]/90 font-medium leading-snug mt-0.5">
                          Materi, video &amp; dokumen Semester 1–2
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/92 border border-white/80 text-teal-900 group-hover:bg-white shadow-2xs shrink-0 transition-all duration-200">
                      <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </span>
                  </motion.button>

                  <motion.button
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.985 }}
                    transition={cardSpring}
                    onClick={() => onNavigate('evaluasi')}
                    className="group card-pastel-sky flex items-center justify-between gap-3.5 p-5 rounded-2xl border border-sky-400/55 hover:border-cyan-500/75 text-[#032330] shadow-xs shadow-sky-950/10 hover:shadow-md hover:shadow-sky-950/15 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-white/95 border border-white/80 shadow-xs shrink-0">
                        <GraduationCap className="w-5 h-5 text-sky-800" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-base sm:text-lg font-bold text-[#032330] leading-snug">
                          Evaluasi
                        </div>
                        <div className="text-xs sm:text-sm text-[#083344]/90 font-medium leading-snug mt-0.5">
                          Kerjakan UH, STS, SAS &amp; cek nilai
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/92 border border-white/80 text-sky-900 group-hover:bg-white shadow-2xs shrink-0 transition-all duration-200">
                      <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </span>
                  </motion.button>

                  <motion.button
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.985 }}
                    transition={cardSpring}
                    onClick={() => onNavigate('gasing')}
                    className="group card-pastel-teal flex items-center justify-between gap-3.5 p-5 rounded-2xl border border-cyan-400/55 hover:border-teal-500/75 text-[#032330] shadow-xs shadow-cyan-950/10 hover:shadow-md hover:shadow-cyan-950/15 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <GasingLogo className="w-12 h-11 border border-white/80 bg-white/95 p-1 shadow-xs" />
                      <div className="min-w-0">
                        <div className="text-base sm:text-lg font-bold text-[#032330] leading-snug">
                          Matematika GASING
                        </div>
                        <div className="text-xs sm:text-sm text-[#083344]/90 font-medium leading-snug mt-0.5">
                          Latihan berhitung, foto &amp; cek nilai
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/92 border border-white/80 text-teal-900 group-hover:bg-white shadow-2xs shrink-0 transition-all duration-200">
                      <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </span>
                  </motion.button>
                </div>
              </section>

              <section className="pt-5 border-t border-slate-200/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-bold text-slate-800 uppercase tracking-wider">
                    Mode Guru
                  </span>
                  <span>Khusus guru kelas untuk pengelolaan nilai, kanvas GASING &amp; administrasi</span>
                </div>

                <motion.button
                  type="button"
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.99 }}
                  transition={cardSpring}
                  onClick={() => onNavigate('guru')}
                  className="w-full group card-pastel-guru flex items-center justify-between gap-4 p-5 rounded-2xl border border-teal-300/75 hover:border-sky-400/90 text-[#032330] shadow-xs shadow-teal-950/10 hover:shadow-md hover:shadow-sky-950/15 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-white/95 border border-white/80 shadow-xs shrink-0">
                      <LockKeyhole className="w-5 h-5 text-teal-800" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-base sm:text-lg font-bold text-[#032330] leading-snug">
                        Akses Panel Guru
                      </div>
                      <div className="text-xs sm:text-sm text-[#083344]/90 font-medium mt-0.5">
                        Administrasi guru, rekap nilai, koreksi uraian &amp; kanvas GASING, bank soal, kisi-kisi
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/92 border border-white/80 text-teal-900 group-hover:bg-white shadow-2xs shrink-0 transition-all duration-200">
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </span>
                </motion.button>
              </section>
            </div>
          </div>
        </motion.div>
      </main>

      <PortalFooter footerText="SD Negeri 1 Dauh Waru · Kelas 5" />
    </div>
  );
}
