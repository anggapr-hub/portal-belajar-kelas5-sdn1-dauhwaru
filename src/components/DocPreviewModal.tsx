import React, { useState } from 'react';
import { Download, FileText, Printer, X } from 'lucide-react';
import { AppSettings } from '../types/portal';
import {
  DocReportSpec,
  KOP_SURAT_PATH,
  downloadDocReport,
  renderDocBodyHtml,
} from '../utils/docExport';

interface DocPreviewModalProps {
  spec: DocReportSpec | null;
  settings: AppSettings;
  onClose: () => void;
}

export function DocPreviewModal({ spec, settings, onClose }: DocPreviewModalProps) {
  const [downloading, setDownloading] = useState(false);

  if (!spec) return null;

  const previewHtml = renderDocBodyHtml(spec, settings, KOP_SURAT_PATH);

  const handleDownloadWord = async () => {
    setDownloading(true);
    try {
      await downloadDocReport(spec, settings);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-slate-100 border border-slate-200 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Action Bar */}
        <div className="no-print px-5 py-3.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-sky-50 text-sky-700 shrink-0">
              <FileText className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Pratinjau Dokumen Resmi (KOP Sekolah · Century Gothic)
              </h3>
              <p className="text-xs text-slate-500 truncate">{spec.filename}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak / PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadWord}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white hover:bg-sky-700 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Menyiapkan (.doc)...' : 'Unduh Word (.doc)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              aria-label="Tutup pratinjau"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Simulated A4 Paper Sheet */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center">
          <div
            className="bg-white border border-slate-200 shadow-md w-full max-w-[820px] p-6 sm:p-10 text-slate-900"
            style={{ fontFamily: "'Century Gothic', CenturyGothic, sans-serif" }}
          >
            <style>{`
              .doc-preview-body table.data { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 9pt; }
              .doc-preview-body table.data th, .doc-preview-body table.data td { border: 1px solid #334155; padding: 6px 8px; vertical-align: top; text-align: left; }
              .doc-preview-body table.data th { background-color: #f1f5f9; font-weight: 700; }
            `}</style>
            <div
              className="doc-preview-body"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
