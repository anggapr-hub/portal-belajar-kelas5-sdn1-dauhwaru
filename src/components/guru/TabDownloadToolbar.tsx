import React from 'react';
import { Download, Eye, FileSpreadsheet, FileText } from 'lucide-react';
import { AppSettings } from '../../types/portal';
import { DocReportSpec, downloadDocReport } from '../../utils/docExport';

interface TabDownloadToolbarProps {
  docSpec: DocReportSpec;
  settings: AppSettings;
  onPreviewDoc: (spec: DocReportSpec) => void;
  onDownloadCsv: () => void;
  onDownloadJson: () => void;
}

export function TabDownloadToolbar({
  docSpec,
  settings,
  onPreviewDoc,
  onDownloadCsv,
  onDownloadJson,
}: TabDownloadToolbarProps) {
  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => onPreviewDoc(docSpec)}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 text-xs font-bold cursor-pointer whitespace-nowrap"
      >
        <Eye className="w-3.5 h-3.5" /> Pratinjau KOP
      </button>
      <button
        type="button"
        onClick={() => downloadDocReport(docSpec, settings)}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 text-white hover:bg-sky-700 text-xs font-bold cursor-pointer whitespace-nowrap"
      >
        <FileText className="w-3.5 h-3.5" /> Unduh (.doc)
      </button>
      <button
        type="button"
        onClick={onDownloadCsv}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
      >
        <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
      </button>
      <button
        type="button"
        onClick={onDownloadJson}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" /> JSON
      </button>
    </div>
  );
}
