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
    <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
      {connectionMode === 'live' && (
        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium whitespace-nowrap">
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
          Memuat Data Spreadsheet...
        </span>
      )}
      {connectionMode === 'fallback' && (
        <span
          className="inline-flex items-center gap-1.5 text-amber-700 font-medium"
          title={errorMessage || 'Tidak dapat terhubung ke Google Apps Script'}
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          Mode Pratinjau (Koneksi Terbatas)
        </span>
      )}
      <button
        type="button"
        onClick={onRefresh}
        disabled={isRefreshing}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
        Segarkan Data
      </button>
    </div>
  );
}

export function StudentSubHeader({
  title,
  subtitle,
  onBack,
  connectionMode,
  isRefreshing,
  onRefresh,
  errorMessage,
  lastSyncedAt,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  connectionMode: ConnectionMode;
  isRefreshing: boolean;
  onRefresh: () => void;
  errorMessage?: string;
  lastSyncedAt?: Date | null;
}) {
  return (
    <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
      {/* Top Utility Bar: Back navigation + Sync Status */}
      <div className="bg-slate-50/90 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Kembali ke Halaman Utama</span>
          </button>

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

export function PortalFooter() {
  return (
    <footer className="no-print w-full border-t border-slate-200/80 bg-white/90 py-3.5 px-4 text-center text-xs text-slate-600">
      <p className="truncate">Copyright © I G N Pt. Angga Pr.</p>
    </footer>
  );
}
