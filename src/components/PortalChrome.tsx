import React, { useState } from 'react';
import { ArrowLeft, GraduationCap, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { ConnectionMode } from '../types/portal';
import { GASING_LOGO_PATH, SCHOOL_LOGO_PATH } from '../utils/docExport';

export function SchoolLogo({ className = 'w-9 h-9' }: { className?: string }) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-lg bg-emerald-600 text-white shrink-0 ${className}`}
        aria-label="Logo SD Negeri 1 Dauh Waru"
      >
        <GraduationCap className="w-5 h-5" />
      </span>
    );
  }

  return (
    <img
      src={SCHOOL_LOGO_PATH}
      alt="Logo SD Negeri 1 Dauh Waru"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`object-contain shrink-0 ${className}`}
    />
  );
}

export function GasingLogo({ className = 'w-10 h-10' }: { className?: string }) {
  const [fallbackLevel, setFallbackLevel] = useState<0 | 1 | 2>(0);

  if (fallbackLevel === 2) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-sky-600 text-white shrink-0 ${className}`}
        aria-label="Logo Matematika GASING"
      >
        <svg viewBox="0 0 40 40" className="w-3/4 h-3/4" fill="none">
          <circle cx="20" cy="20" r="16" stroke="currentColor" strokeWidth="2.5" opacity="0.9" />
          <path d="M12 20h6M15 17v6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M23 17l5 6M28 17l-5 6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  return (
    <img
      src={fallbackLevel === 0 ? GASING_LOGO_PATH : '/logo-gasing.png'}
      alt="Logo Matematika GASING"
      referrerPolicy="no-referrer"
      onError={() => setFallbackLevel((prev) => (prev === 0 ? 1 : 2))}
      className={`object-contain rounded-xl bg-white shrink-0 ${className}`}
    />
  );
}

export function ConnectionStatusStrip({
  connectionMode,
  isRefreshing,
  onRefresh,
  errorMessage,
  lastSyncedAt,
}: {
  connectionMode: ConnectionMode;
  isRefreshing: boolean;
  onRefresh: () => void;
  errorMessage?: string;
  lastSyncedAt?: Date | null;
}) {
  const timeLabel = lastSyncedAt
    ? lastSyncedAt.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '';

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-2.5 text-xs text-slate-600">
      {connectionMode === 'live' && (
        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium whitespace-nowrap">
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
          </span>
          <Wifi className="w-3.5 h-3.5 shrink-0" />
          <span>Terhubung · Sinkron Otomatis</span>
          {timeLabel && (
            <span className="hidden sm:inline text-slate-400 tabular-nums">({timeLabel})</span>
          )}
        </span>
      )}
      {connectionMode === 'loading' && (
        <span className="inline-flex items-center gap-1.5 text-sky-700 font-medium whitespace-nowrap">
          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>Memuat Data Spreadsheet...</span>
        </span>
      )}
      {connectionMode === 'fallback' && (
        <span
          className="inline-flex items-center gap-1.5 text-amber-700 font-medium whitespace-nowrap"
          title={errorMessage || 'Tidak dapat terhubung ke Google Apps Script'}
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Mode Pratinjau (Koneksi Terbatas)</span>
        </span>
      )}
      <button
        type="button"
        onClick={onRefresh}
        disabled={isRefreshing}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200/90 bg-white text-slate-700 font-semibold shadow-2xs hover:bg-slate-50 hover:border-slate-300 hover:text-slate-900 active:scale-[0.98] transition-all duration-150 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
        <span>Segarkan Data</span>
      </button>
    </div>
  );
}

export function StudentSubHeader({
  title,
  subtitle,
  connectionMode,
  isRefreshing,
  onRefresh,
  errorMessage,
  lastSyncedAt,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  connectionMode: ConnectionMode;
  isRefreshing: boolean;
  onRefresh: () => void;
  errorMessage?: string;
  lastSyncedAt?: Date | null;
}) {
  return (
    <header className="no-print sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/60 shadow-2xs">
      {/* Top Utility Bar: Sync Status (without top Back button) */}
      <div className="bg-slate-50/70 border-b border-slate-200/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs font-medium text-slate-500">
            SD Negeri 1 Dauh Waru · Kelas 5
          </span>

          <ConnectionStatusStrip
            connectionMode={connectionMode}
            isRefreshing={isRefreshing}
            onRefresh={onRefresh}
            errorMessage={errorMessage}
            lastSyncedAt={lastSyncedAt}
          />
        </div>
      </div>

      {/* Dedicated Full-Width Headline Row */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center gap-3">
        <SchoolLogo className="w-9 h-9 shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">{title}</h1>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
      </div>
    </header>
  );
}

export function BackToHomeBar({
  onBack,
}: {
  onBack: () => void;
  maxWidthClass?: string;
}) {
  return (
    <>
      <div className="no-print h-16 sm:h-14" aria-hidden="true" />
      <div className="no-print fixed bottom-4 left-4 sm:bottom-5 sm:left-6 z-40 pointer-events-none">
        <button
          type="button"
          onClick={onBack}
          className="pointer-events-auto inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl bg-white/95 backdrop-blur-md text-slate-800 border border-slate-200/80 hover:bg-slate-50 hover:border-slate-300 hover:-translate-y-0.5 active:scale-[0.98] text-xs font-semibold shadow-md shadow-slate-900/10 transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 shrink-0 text-slate-600" />
          <span>Kembali ke Halaman Utama</span>
        </button>
      </div>
    </>
  );
}

export function PortalFooter({
  hasFloatingBackBar = false,
  footerText = 'Copyright © I G N Pt. Angga Pr.',
}: {
  hasFloatingBackBar?: boolean;
  footerText?: string;
}) {
  return (
    <footer
      className={`no-print w-full border-t border-slate-200/80 bg-white/90 px-4 text-center text-xs text-slate-600 ${
        hasFloatingBackBar ? 'pt-3.5 pb-16 sm:py-4 sm:px-64' : 'py-3.5'
      }`}
    >
      <p className="truncate">{footerText}</p>
    </footer>
  );
}
