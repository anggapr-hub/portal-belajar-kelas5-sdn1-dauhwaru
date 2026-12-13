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
  return (
    <div className="relative min-h-screen flex flex-col overflow-hidden bg-slate-50">
      {/* Animated Kid-Friendly Abstract Green/Blue/White Backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <img
          src="/src/assets/images/hero_abstract_backdrop_1797145993745.jpg"
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover animate-gentle-drift opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-white/92 via-emerald-50/80 to-sky-100/88" />

        <svg
          className="absolute -top-24 -right-24 w-[460px] h-[460px] text-sky-400/20 animate-float-slow"
          viewBox="0 0 200 200"
          fill="none"
        >
          <circle cx="100" cy="100" r="82" stroke="currentColor" strokeWidth="18" />
          <circle cx="100" cy="100" r="46" fill="currentColor" opacity="0.35" />
        </svg>
        <svg
          className="absolute bottom-12 -left-20 w-[380px] h-[380px] text-emerald-400/20 animate-float-slow"
          style={{ animationDelay: '2.5s' }}
          viewBox="0 0 200 200"
          fill="none"
        >
          <rect x="30" y="30" width="140" height="140" rx="36" stroke="currentColor" strokeWidth="14" />
        </svg>
      </div>

      {/* Top Navigation Bar */}
      <header className="relative z-10 w-full border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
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
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-6 sm:py-9">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-5xl"
        >
          <div className="bg-white/94 backdrop-blur-md border border-slate-200/90 rounded-3xl shadow-sm p-6 sm:p-8 lg:p-10">
            {/* School Identity + Logo + KLS. 5 Badge */}
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <SchoolLogo className="w-11 h-11" />
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center px-3 py-1 rounded-md bg-gradient-to-r from-emerald-600 to-sky-600 text-white text-xs font-bold tracking-wider uppercase whitespace-nowrap">
                  KLS. 5
                </span>
                <span className="text-sm font-medium text-slate-600">
                  SD Negeri 1 Dauh Waru · Ruang Belajar &amp; Evaluasi
                </span>
              </div>
            </div>

            {/* Bebas Neue Regular Headline */}
            <h1 className="font-display-bebas text-[2rem] sm:text-[2.75rem] lg:text-[3.25rem] leading-[1.08] text-slate-900 max-w-4xl text-balance mb-3">
              Selamat Datang di Portal Belajar &amp; Evaluasi Kelas 5 SD Negeri 1 Dauh Waru
            </h1>

            <p className="text-sm sm:text-base text-slate-600 max-w-[65ch] leading-[1.7] mb-7">
              Temukan materi pembelajaran setiap semester, ikuti evaluasi harian dan ujian dengan percaya diri, latih ketangkasan berhitung lewat Matematika GASING, serta kelola data kelas secara terpadu melalui Panel Guru.
            </p>

            {/* Four Primary Action Buttons — No Summary Counts Shown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                transition={{ duration: 0.16 }}
                onClick={() => onNavigate('materi')}
                className="group flex items-center justify-between gap-4 p-5 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-600 to-emerald-700 text-white hover:from-emerald-600 hover:to-emerald-800 shadow-xs transition-all text-left cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-white/15 shrink-0">
                    <BookOpen className="w-6 h-6" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-lg font-bold leading-snug">Masuk Ruang Belajar</div>
                    <div className="text-sm text-emerald-50/90">
                      Baca ringkasan, materi, video &amp; dokumen pelajaran
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 shrink-0 transition-transform group-hover:translate-x-1" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                transition={{ duration: 0.16 }}
                onClick={() => onNavigate('evaluasi')}
                className="group flex items-center justify-between gap-4 p-5 rounded-2xl border border-sky-400/30 bg-gradient-to-br from-sky-600 via-blue-600 to-indigo-700 text-white hover:from-sky-600 hover:to-indigo-800 shadow-xs transition-all text-left cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur-xs shrink-0">
                    <GraduationCap className="w-6 h-6 text-white" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-lg font-bold leading-snug">Evaluasi</div>
                    <div className="text-sm text-sky-50/90">
                      Kerjakan UH, SAS, SAT &amp; cek nilai hasil belajar
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 shrink-0 transition-transform group-hover:translate-x-1" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                transition={{ duration: 0.16 }}
                onClick={() => onNavigate('gasing')}
                className="group flex items-center justify-between gap-4 p-5 rounded-2xl border border-slate-200 bg-white text-slate-900 hover:border-emerald-400 hover:bg-emerald-50/40 shadow-xs transition-all text-left cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <GasingLogo className="w-14 h-12 border border-slate-200 p-1" />
                  <div className="min-w-0">
                    <div className="text-lg font-bold leading-snug text-slate-900">
                      Matematika GASING
                    </div>
                    <div className="text-sm text-slate-600">
                      Latihan berhitung, unggah foto &amp; cek nilai
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-slate-400 shrink-0 transition-transform group-hover:translate-x-1 group-hover:text-emerald-600" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                transition={{ duration: 0.16 }}
                onClick={() => onNavigate('guru')}
                className="group flex items-center justify-between gap-4 p-5 rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-800 text-white hover:from-slate-800 hover:to-slate-950 shadow-xs transition-all text-left cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-white/10 shrink-0">
                    <LockKeyhole className="w-6 h-6 text-sky-300" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-lg font-bold leading-snug">Akses Panel Guru</div>
                    <div className="text-sm text-slate-300">
                      Administrasi guru, rekap nilai, koreksi uraian &amp; GASING, bank soal, kisi-kisi
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-slate-300 shrink-0 transition-transform group-hover:translate-x-1" />
              </motion.button>
            </div>
          </div>
        </motion.div>
      </main>

      <PortalFooter />
    </div>
  );
}
