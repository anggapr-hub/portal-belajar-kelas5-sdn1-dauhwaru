import React, { useMemo, useState } from 'react';
import { Download, Eye, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { AppSettings, BankSoalRow, HasilUjianRow } from '../../types/portal';
import { DocReportSpec, buildAnalisisDocSpec, downloadDocReport } from '../../utils/docExport';
import { downloadTextFile, parseDetailJawaban, toCsv } from '../../utils/helpers';

interface GuruAnalisisTabProps {
  bankSoal: BankSoalRow[];
  hasilUjian: HasilUjianRow[];
  settings: AppSettings;
  onPreviewDoc: (spec: DocReportSpec) => void;
}

export function GuruAnalisisTab({
  bankSoal,
  hasilUjian,
  settings,
  onPreviewDoc,
}: GuruAnalisisTabProps) {
  const [filterJenis, setFilterJenis] = useState<'SEMUA' | 'UH' | 'SAS' | 'SAT'>('SEMUA');
  const [filterMapel, setFilterMapel] = useState<string>('SEMUA');

  const mapelList = useMemo(() => {
    const set = new Set<string>();
    hasilUjian.forEach((r) => {
      if (r.mapel) set.add(r.mapel);
    });
    bankSoal.forEach((b) => {
      if (b.mapel) set.add(b.mapel);
    });
    return ['SEMUA', ...Array.from(set)];
  }, [bankSoal, hasilUjian]);

  const itemAnalysis = useMemo(() => {
    const filteredHasil = hasilUjian.filter((r) => {
      if (filterJenis !== 'SEMUA' && r.jenis_tes.toUpperCase() !== filterJenis) return false;
      if (filterMapel !== 'SEMUA' && r.mapel !== filterMapel) return false;
      return true;
    });

    const map = new Map<
      string,
      {
        id_soal: string;
        tipe_soal: string;
        pertanyaan: string;
        bobot: number;
        totalAttempts: number;
        correctCount: number;
        wrongCount: number;
        avgScoreRatio: number;
        sumRatio: number;
      }
    >();

    filteredHasil.forEach((r) => {
      const parsed = parseDetailJawaban(r.detail_jawaban);
      parsed.items.forEach((it) => {
        const existing = map.get(it.id_soal) || {
          id_soal: it.id_soal,
          tipe_soal: it.tipe_soal,
          pertanyaan: it.pertanyaan,
          bobot: it.bobot || 10,
          totalAttempts: 0,
          correctCount: 0,
          wrongCount: 0,
          avgScoreRatio: 0,
          sumRatio: 0,
        };
        existing.totalAttempts += 1;
        const bobot = it.bobot > 0 ? it.bobot : 10;
        const ratio = Math.min(1, Math.max(0, (Number(it.skor_didapat) || 0) / bobot));
        existing.sumRatio += ratio;
        if (it.is_correct === true || ratio >= 0.75) {
          existing.correctCount += 1;
        } else {
          existing.wrongCount += 1;
        }
        existing.avgScoreRatio = existing.sumRatio / existing.totalAttempts;
        map.set(it.id_soal, existing);
      });
    });

    return Array.from(map.values()).map((row) => {
      const p = row.totalAttempts > 0 ? row.avgScoreRatio : 0;
      let kategori = 'Sedang';
      let rekomendasi = 'Pertahankan butir soal di bank soal';
      if (p > 0.7) {
        kategori = 'Mudah';
        rekomendasi = 'Baik untuk pemanasan / tambah variasi HOTS';
      } else if (p < 0.3) {
        kategori = 'Sukar';
        rekomendasi = 'Perlu remidial materi & tinjau kejelasan redaksi soal';
      }
      return {
        ...row,
        indeksKesukaran: p,
        kategori,
        rekomendasi,
      };
    });
  }, [filterJenis, filterMapel, hasilUjian]);

  const handleCsv = () => {
    const headers = [
      'ID Soal',
      'Tipe',
      'Pertanyaan',
      'Jumlah Menjawab',
      'Benar',
      'Salah/Kurang',
      'Indeks Kesukaran (P)',
      'Kategori',
      'Rekomendasi',
    ];
    const rows = itemAnalysis.map((r) => [
      r.id_soal,
      r.tipe_soal,
      r.pertanyaan,
      r.totalAttempts,
      r.correctCount,
      r.wrongCount,
      r.indeksKesukaran.toFixed(2),
      r.kategori,
      r.rekomendasi,
    ]);
    downloadTextFile(
      `Analisis_Butir_Soal_${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(headers, rows),
      'text/csv;charset=utf-8'
    );
  };

  const handleJson = () => {
    downloadTextFile(
      `Analisis_Butir_Soal_${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(itemAnalysis, null, 2),
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="space-y-5">
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
            {(['SEMUA', 'UH', 'SAS', 'SAT'] as const).map((j) => (
              <button
                key={j}
                type="button"
                onClick={() => setFilterJenis(j)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  filterJenis === j ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {j}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-700 whitespace-nowrap">Mapel:</label>
            <select
              value={filterMapel}
              onChange={(e) => setFilterMapel(e.target.value)}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 bg-white"
            >
              {mapelList.map((m) => (
                <option key={m} value={m}>
                  {m === 'SEMUA' ? 'Semua Mapel' : m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onPreviewDoc(buildAnalisisDocSpec(itemAnalysis, `${filterJenis} · ${filterMapel}`))
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 text-xs font-bold cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" /> Pratinjau KOP
          </button>
          <button
            type="button"
            onClick={() =>
              downloadDocReport(
                buildAnalisisDocSpec(itemAnalysis, `${filterJenis} · ${filterMapel}`),
                settings
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 text-white hover:bg-sky-700 text-xs font-bold cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" /> Unduh (.doc)
          </button>
          <button
            type="button"
            onClick={handleCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={handleJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak / PDF
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 text-left font-bold">ID Soal &amp; Tipe</th>
                <th className="py-3 px-4 text-left font-bold">Pertanyaan</th>
                <th className="py-3 px-4 text-right font-bold">Peserta</th>
                <th className="py-3 px-4 text-right font-bold">Benar</th>
                <th className="py-3 px-4 text-right font-bold">Salah</th>
                <th className="py-3 px-4 text-right font-bold">Indeks (P)</th>
                <th className="py-3 px-4 text-left font-bold">Kesukaran</th>
                <th className="py-3 px-4 text-left font-bold">Rekomendasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {itemAnalysis.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Belum ada data jawaban siswa untuk dianalisis.
                  </td>
                </tr>
              ) : (
                itemAnalysis.map((row) => (
                  <tr key={row.id_soal} className="hover:bg-slate-50">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono-tabular font-bold text-slate-900">
                        {row.id_soal}
                      </div>
                      <div className="text-xs text-slate-500">{row.tipe_soal}</div>
                    </td>
                    <td className="py-3 px-4 max-w-sm text-xs text-slate-700 line-clamp-2">
                      {row.pertanyaan}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">{row.totalAttempts}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-emerald-700 font-bold">
                      {row.correctCount}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-red-700 font-bold">
                      {row.wrongCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-bold">
                      {row.indeksKesukaran.toFixed(2)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-bold ${
                          row.kategori === 'Mudah'
                            ? 'text-emerald-700'
                            : row.kategori === 'Sukar'
                              ? 'text-red-700'
                              : 'text-sky-700'
                        }`}
                      >
                        {row.kategori}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{row.rekomendasi}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
