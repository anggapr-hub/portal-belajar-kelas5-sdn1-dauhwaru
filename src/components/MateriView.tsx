import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  ExternalLink,
  FileText,
  PlayCircle,
  Search,
  ChevronRight,
  X,
} from 'lucide-react';
import { ConnectionMode, MateriRow } from '../types/portal';
import { DEFAULT_SUBJECTS } from '../data/fallbackData';
import { classifyMediaLink, extractUrlsFromText } from '../utils/helpers';
import { BackToHomeBar, PortalFooter, StudentSubHeader } from './PortalChrome';

interface MateriViewProps {
  materiList: MateriRow[];
  onBack: () => void;
  connectionMode: ConnectionMode;
  isRefreshing: boolean;
  onRefresh: () => void;
  errorMessage?: string;
  lastSyncedAt?: Date | null;
}

function matchSemester(rawSemester: string, filter: 'Semua' | 'Semester 1' | 'Semester 2'): boolean {
  if (filter === 'Semua') return true;
  const norm = String(rawSemester || '').toLowerCase().trim();
  if (filter === 'Semester 1') {
    return norm === '1' || norm.includes('1') || norm.includes('ganjil');
  }
  return norm === '2' || norm.includes('2') || norm.includes('genap');
}

function MediaLinkRenderer({ url }: { url: string }) {
  const media = classifyMediaLink(url);

  if (media.type === 'youtube' && media.embedUrl) {
    return (
      <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-950">
        <div className="aspect-video w-full">
          <iframe
            src={media.embedUrl}
            title="Video Pembelajaran YouTube"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
        <div className="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
            <PlayCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span className="truncate font-medium">Video Pembelajaran YouTube</span>
          </div>
          <a
            href={media.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline whitespace-nowrap shrink-0"
          >
            Buka di YouTube <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    );
  }

  if ((media.type === 'drive' || media.type === 'pdf') && media.embedUrl) {
    return (
      <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
        <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="text-sm font-medium text-slate-900 truncate">
              Dokumen Materi ({media.domain})
            </span>
          </div>
          <a
            href={media.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
          >
            Buka Dokumen <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
        <div className="h-[420px] w-full bg-slate-100">
          <iframe
            src={media.embedUrl}
            title="Pratinjau Dokumen Materi"
            className="w-full h-full border-0"
          />
        </div>
      </div>
    );
  }

  return (
    <a
      href={media.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-sky-50/70 hover:border-sky-300 transition-colors"
    >
      <div className="min-w-0">
        <div className="text-xs text-slate-500 font-medium">{media.domain}</div>
        <div className="text-sm font-medium text-sky-700 truncate">{media.url}</div>
      </div>
      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0">
        Buka Tautan <ExternalLink className="w-3.5 h-3.5" />
      </span>
    </a>
  );
}

export function MateriView({
  materiList,
  onBack,
  connectionMode,
  isRefreshing,
  onRefresh,
  errorMessage,
  lastSyncedAt,
}: MateriViewProps) {
  const [semesterFilter, setSemesterFilter] = useState<'Semua' | 'Semester 1' | 'Semester 2'>('Semua');
  const [mapelFilter, setMapelFilter] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMateri, setSelectedMateri] = useState<MateriRow | null>(null);

  const availableSubjects = useMemo(() => {
    const set = new Set<string>(DEFAULT_SUBJECTS);
    materiList.forEach((m) => {
      if (m.mapel && m.mapel.trim()) set.add(m.mapel.trim());
    });
    return ['Semua', ...Array.from(set)];
  }, [materiList]);

  const filteredMateri = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return materiList.filter((m) => {
      if (!matchSemester(m.semester, semesterFilter)) return false;
      if (mapelFilter !== 'Semua' && m.mapel.trim().toLowerCase() !== mapelFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        m.judul.toLowerCase().includes(q) ||
        m.ringkasan.toLowerCase().includes(q) ||
        m.isi_materi.toLowerCase().includes(q) ||
        m.mapel.toLowerCase().includes(q)
      );
    });
  }, [materiList, semesterFilter, mapelFilter, searchQuery]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <StudentSubHeader
        title="Ruang Belajar Siswa"
        subtitle="SD Negeri 1 Dauh Waru · Kelas 5"
        onBack={onBack}
        connectionMode={connectionMode}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
        errorMessage={errorMessage}
        lastSyncedAt={lastSyncedAt}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-8 sm:pb-10 space-y-5 sm:space-y-6">
        {/* Hero Greeting Banner */}
        <section className="rounded-2xl bg-gradient-to-r from-emerald-600 to-sky-600 text-white p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm shadow-emerald-900/10">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold">Jelajahi Materi Pembelajaran Kelas 5</h2>
            <p className="text-sm text-emerald-50/90 mt-1">
              Pilih semester dan mata pelajaran untuk membaca ringkasan, isi materi, serta menonton video atau dokumen panduan.
            </p>
          </div>
          <div className="text-xs font-medium text-white/90 whitespace-nowrap shrink-0">
            Menampilkan <strong className="tabular-nums text-base">{filteredMateri.length}</strong> materi
          </div>
        </section>

        {/* Filter Controls */}
        <section className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl self-start">
              {(['Semua', 'Semester 1', 'Semester 2'] as const).map((sem) => (
                <button
                  key={sem}
                  type="button"
                  onClick={() => setSemesterFilter(sem)}
                  className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    semesterFilter === sem
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sem}
                </button>
              ))}
            </div>

            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul atau topik materi..."
                className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            {availableSubjects.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => setMapelFilter(subj)}
                className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg border transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
                  mapelFilter === subj
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>
        </section>

        {/* Materi Grid */}
        {filteredMateri.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-slate-800 mb-1">Belum ada materi ditemukan</h2>
            <p className="text-sm text-slate-500">
              Coba ubah filter semester, mata pelajaran, atau kata kunci pencarian.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredMateri.map((item, index) => {
              const urls = extractUrlsFromText(item.isi_materi, item.link_materi);
              return (
                <motion.article
                  key={item.id_materi || `${item.judul}-${index}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(index * 0.02, 0.2) }}
                  className="bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between shadow-2xs hover:border-emerald-400 hover:shadow-sm transition-all"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                      <span className="font-bold text-emerald-700">{item.mapel || 'Umum'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.semester || 'Semua Semester'}</span>
                      {item.id_materi && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{item.id_materi}</span>
                        </>
                      )}
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2">
                      {item.judul}
                    </h3>

                    <p className="text-sm text-slate-600 line-clamp-3 leading-relaxed mb-4">
                      {item.ringkasan || item.isi_materi}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500">
                      {urls.length > 0 ? `${urls.length} media / tautan` : 'Teks bacaan'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedMateri(item)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium shadow-2xs hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Baca Materi <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </main>

      {/* Material Detail Modal */}
      <AnimatePresence>
        {selectedMateri && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setSelectedMateri(null)}
            className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-slate-200/80 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
            >
              <div className="px-6 py-4 border-b border-slate-200/70 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                    <span className="font-medium text-emerald-700">{selectedMateri.mapel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedMateri.semester || 'Umum'}</span>
                    {selectedMateri.id_materi && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{selectedMateri.id_materi}</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-xl font-bold text-slate-900">{selectedMateri.judul}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMateri(null)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
                  aria-label="Tutup materi"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-6">
                {selectedMateri.ringkasan && (
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                    <div className="text-xs font-bold text-emerald-800 mb-1">Ringkasan Materi</div>
                    <p className="text-sm text-slate-700 leading-relaxed">{selectedMateri.ringkasan}</p>
                  </div>
                )}

                {selectedMateri.isi_materi && (
                  <div className="prose prose-slate max-w-none">
                    <div className="text-xs font-bold text-slate-500 mb-2">Isi Materi</div>
                    <div className="text-base text-slate-800 leading-relaxed whitespace-pre-line">
                      {selectedMateri.isi_materi}
                    </div>
                  </div>
                )}

                {(() => {
                  const links = extractUrlsFromText(
                    selectedMateri.isi_materi,
                    selectedMateri.link_materi
                  );
                  if (links.length === 0) return null;
                  return (
                    <div className="space-y-4 pt-2 border-t border-slate-200/70">
                      <div className="text-sm font-bold text-slate-900">
                        Video, Dokumen &amp; Tautan Terkait
                      </div>
                      <div className="space-y-4">
                        {links.map((url) => (
                          <MediaLinkRenderer key={url} url={url} />
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="px-6 py-3.5 border-t border-slate-200/70 bg-slate-50 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedMateri(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-white text-sm font-medium hover:bg-slate-900 transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <BackToHomeBar onBack={onBack} maxWidthClass="max-w-7xl" />

      <PortalFooter hasFloatingBackBar />
    </div>
  );
}
