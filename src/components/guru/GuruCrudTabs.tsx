import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { AppSettings, BankSoalRow, KisiKisiRow, MateriRow } from '../../types/portal';
import { DEFAULT_SUBJECTS } from '../../data/fallbackData';
import {
  DocReportSpec,
  buildBankSoalDocSpec,
  buildKisiKisiDocSpec,
  buildMateriDocSpec,
} from '../../utils/docExport';
import { downloadTextFile, toCsv } from '../../utils/helpers';
import { TabDownloadToolbar } from './TabDownloadToolbar';

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const clean = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
}

function parseImportedSoalText(
  rawText: string,
  existingCount: number
): { rows: BankSoalRow[]; error?: string } {
  const trimmed = rawText.trim();
  if (!trimmed) return { rows: [], error: 'Silakan tempel data CSV/JSON atau unggah file.' };

  const normalizeRow = (obj: Record<string, unknown>, idx: number): BankSoalRow | null => {
    const pertanyaan = String(obj.pertanyaan || obj.soal || '').trim();
    if (!pertanyaan) return null;
    const idRaw = String(obj.id_soal || obj.id || '').trim();
    return {
      id_soal: idRaw || `SOAL-${String(existingCount + idx + 1).padStart(2, '0')}`,
      jenis_tes: String(obj.jenis_tes || 'UH').trim().toUpperCase() || 'UH',
      paket: String(obj.paket || 'Paket 1').trim(),
      mapel: String(obj.mapel || 'Matematika').trim(),
      tipe_soal: String(obj.tipe_soal || 'PG').trim().toUpperCase(),
      pertanyaan,
      opsi_a: String(obj.opsi_a || '').trim(),
      opsi_b: String(obj.opsi_b || '').trim(),
      opsi_c: String(obj.opsi_c || '').trim(),
      opsi_d: String(obj.opsi_d || '').trim(),
      kunci: String(obj.kunci || '').trim(),
      bobot: Number(obj.bobot) > 0 ? Number(obj.bobot) : 10,
      pembahasan: String(obj.pembahasan || '').trim(),
      token: String(obj.token || '').trim(),
    };
  };

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const rows = arr
        .map((item, idx) =>
          item && typeof item === 'object' ? normalizeRow(item as Record<string, unknown>, idx) : null
        )
        .filter((x): x is BankSoalRow => x !== null);
      if (rows.length === 0) {
        return { rows: [], error: 'JSON valid tetapi tidak ditemukan kolom pertanyaan yang terisi.' };
      }
      return { rows };
    } catch {
      return { rows: [], error: 'Format JSON tidak valid. Periksa tanda kurung dan koma.' };
    }
  }

  const matrix = parseCsvLines(trimmed);
  if (matrix.length < 2) {
    return {
      rows: [],
      error: 'Format CSV minimal berisi 1 baris header dan 1 baris data soal.',
    };
  }
  const headers = matrix[0].map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const rows: BankSoalRow[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const obj: Record<string, unknown> = {};
    headers.forEach((h, c) => {
      if (h) obj[h] = matrix[r][c] ?? '';
    });
    const normalized = normalizeRow(obj, rows.length);
    if (normalized) rows.push(normalized);
  }
  if (rows.length === 0) {
    return { rows: [], error: 'Tidak ada baris soal dengan kolom pertanyaan yang terisi.' };
  }
  return { rows };
}

/* ========================= 1. BANK SOAL TAB ========================= */
export function GuruBankSoalTab({
  bankSoal,
  settings,
  onSaveList,
  onPreviewDoc,
}: {
  bankSoal: BankSoalRow[];
  settings: AppSettings;
  onSaveList: (next: BankSoalRow[]) => Promise<boolean>;
  onPreviewDoc: (spec: DocReportSpec) => void;
}) {
  const [filterJenis, setFilterJenis] = useState<'SEMUA' | 'UH' | 'STS' | 'SAS' | 'SAT'>('SEMUA');
  const [filterMapel, setFilterMapel] = useState<string>('SEMUA');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<BankSoalRow | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  const importPreview = useMemo(
    () => (importText.trim() ? parseImportedSoalText(importText, bankSoal.length) : null),
    [importText, bankSoal.length]
  );

  const handleImportSubmit = async () => {
    if (!importPreview || importPreview.rows.length === 0) return;
    setIsImporting(true);
    const byId = new Map<string, BankSoalRow>();
    bankSoal.forEach((b) => byId.set(b.id_soal, b));
    importPreview.rows.forEach((b) => byId.set(b.id_soal, b));
    const ok = await onSaveList(Array.from(byId.values()));
    setIsImporting(false);
    if (ok) {
      setShowImport(false);
      setImportText('');
    }
  };

  const mapelOptions = useMemo(() => {
    const s = new Set<string>(DEFAULT_SUBJECTS);
    bankSoal.forEach((b) => b.mapel && s.add(b.mapel));
    return ['SEMUA', ...Array.from(s)];
  }, [bankSoal]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return bankSoal.filter((b) => {
      if (filterJenis !== 'SEMUA' && b.jenis_tes.toUpperCase() !== filterJenis) return false;
      if (filterMapel !== 'SEMUA' && b.mapel !== filterMapel) return false;
      if (!q) return true;
      return (
        b.pertanyaan.toLowerCase().includes(q) ||
        b.id_soal.toLowerCase().includes(q) ||
        b.paket.toLowerCase().includes(q)
      );
    });
  }, [bankSoal, filterJenis, filterMapel, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const next = isNew
      ? [...bankSoal, editing]
      : bankSoal.map((b) => (b.id_soal === editing.id_soal ? editing : b));
    const ok = await onSaveList(next);
    if (ok) {
      setEditing(null);
      setIsNew(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
            {(['SEMUA', 'UH', 'STS', 'SAS', 'SAT'] as const).map((j) => (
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
          <select
            value={filterMapel}
            onChange={(e) => setFilterMapel(e.target.value)}
            className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 bg-white"
          >
            {mapelOptions.map((m) => (
              <option key={m} value={m}>
                Mapel: {m}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari soal / paket..."
              className="pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <TabDownloadToolbar
            docSpec={buildBankSoalDocSpec(filtered, `${filterJenis} · ${filterMapel}`)}
            settings={settings}
            onPreviewDoc={onPreviewDoc}
            onDownloadCsv={() => {
              const headers = [
                'id_soal',
                'jenis_tes',
                'paket',
                'mapel',
                'tipe_soal',
                'pertanyaan',
                'opsi_a',
                'opsi_b',
                'opsi_c',
                'opsi_d',
                'kunci',
                'bobot',
                'pembahasan',
                'token',
              ];
              const rows = filtered.map((b) => [
                b.id_soal,
                b.jenis_tes,
                b.paket,
                b.mapel,
                b.tipe_soal,
                b.pertanyaan,
                b.opsi_a,
                b.opsi_b,
                b.opsi_c,
                b.opsi_d,
                b.kunci,
                b.bobot,
                b.pembahasan,
                b.token,
              ]);
              downloadTextFile(
                `Bank_Soal_Kelas5_${new Date().toISOString().slice(0, 10)}.csv`,
                toCsv(headers, rows),
                'text/csv;charset=utf-8'
              );
            }}
            onDownloadJson={() =>
              downloadTextFile(
                `Bank_Soal_Kelas5_${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify(filtered, null, 2),
                'application/json;charset=utf-8'
              )
            }
          />
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <Upload className="w-4 h-4 text-sky-600" /> Impor Soal (CSV/JSON)
          </button>
          <button
            type="button"
            onClick={() => {
              setIsNew(true);
              setEditing({
                id_soal: `SOAL-${String(bankSoal.length + 1).padStart(2, '0')}`,
                jenis_tes: 'UH',
                paket: 'Paket 1',
                mapel: 'Matematika',
                tipe_soal: 'PG',
                pertanyaan: '',
                opsi_a: '',
                opsi_b: '',
                opsi_c: '',
                opsi_d: '',
                kunci: 'A',
                bobot: 10,
                pembahasan: '',
                token: '',
              });
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Tambah Soal
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 text-left font-bold">ID &amp; Tipe</th>
                <th className="py-3 px-4 text-left font-bold">Tes / Mapel / Paket</th>
                <th className="py-3 px-4 text-left font-bold">Pertanyaan</th>
                <th className="py-3 px-4 text-left font-bold">Kunci</th>
                <th className="py-3 px-4 text-right font-bold">Bobot</th>
                <th className="py-3 px-4 text-right font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((b) => (
                <tr key={b.id_soal} className="hover:bg-slate-50">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-mono-tabular font-bold text-slate-900">{b.id_soal}</div>
                    <div className="text-xs text-slate-500">{b.tipe_soal}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-medium text-slate-800">
                      {b.jenis_tes} · {b.mapel}
                    </div>
                    <div className="text-xs text-slate-500">
                      {b.paket} {b.token ? `· Token: ${b.token}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 max-w-md text-xs text-slate-700 line-clamp-2">
                    {b.pertanyaan}
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-xs font-bold text-emerald-700">
                    {b.kunci || '-'}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums">{b.bobot}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNew(false);
                          setEditing({ ...b });
                        }}
                        className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSaveList(bankSoal.filter((x) => x.id_soal !== b.id_soal))}
                        className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-bold text-slate-900">
                {isNew ? 'Tambah Soal Baru' : 'Edit Soal'}
              </h4>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ID Soal</label>
                <input
                  type="text"
                  required
                  value={editing.id_soal}
                  onChange={(e) => setEditing({ ...editing, id_soal: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Jenis Tes</label>
                <select
                  value={editing.jenis_tes}
                  onChange={(e) => setEditing({ ...editing, jenis_tes: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                >
                  <option value="UH">UH</option>
                  <option value="STS">STS</option>
                  <option value="SAS">SAS</option>
                  <option value="SAT">SAT</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tipe Soal</label>
                <select
                  value={editing.tipe_soal}
                  onChange={(e) => setEditing({ ...editing, tipe_soal: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                >
                  <option value="PG">PG</option>
                  <option value="PGK">PGK</option>
                  <option value="PGK_BS">PGK_BS</option>
                  <option value="URAIAN">URAIAN (Jawaban Terbuka)</option>
                  <option value="TERBUKA">TERBUKA</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Bobot</label>
                <input
                  type="number"
                  required
                  value={editing.bobot}
                  onChange={(e) => setEditing({ ...editing, bobot: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mata Pelajaran</label>
                <input
                  type="text"
                  required
                  list="mapel-suggestions"
                  value={editing.mapel}
                  onChange={(e) => setEditing({ ...editing, mapel: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
                <datalist id="mapel-suggestions">
                  {DEFAULT_SUBJECTS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Paket</label>
                <input
                  type="text"
                  required
                  value={editing.paket}
                  onChange={(e) => setEditing({ ...editing, paket: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Token (Opsional)
                </label>
                <input
                  type="text"
                  value={editing.token}
                  onChange={(e) => setEditing({ ...editing, token: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Pertanyaan</label>
              <textarea
                rows={3}
                required
                value={editing.pertanyaan}
                onChange={(e) => setEditing({ ...editing, pertanyaan: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>

            {!['URAIAN', 'TERBUKA', 'ESSAY', 'ESAI', 'ISIAN'].includes(
              editing.tipe_soal.toUpperCase().trim()
            ) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {editing.tipe_soal === 'PGK_BS' ? 'Pernyataan 1 (A)' : 'Opsi A'}
                  </label>
                  <input
                    type="text"
                    value={editing.opsi_a}
                    onChange={(e) => setEditing({ ...editing, opsi_a: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {editing.tipe_soal === 'PGK_BS' ? 'Pernyataan 2 (B)' : 'Opsi B'}
                  </label>
                  <input
                    type="text"
                    value={editing.opsi_b}
                    onChange={(e) => setEditing({ ...editing, opsi_b: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {editing.tipe_soal === 'PGK_BS' ? 'Pernyataan 3 (C)' : 'Opsi C'}
                  </label>
                  <input
                    type="text"
                    value={editing.opsi_c}
                    onChange={(e) => setEditing({ ...editing, opsi_c: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {editing.tipe_soal === 'PGK_BS' ? 'Pernyataan 4 (D)' : 'Opsi D'}
                  </label>
                  <input
                    type="text"
                    value={editing.opsi_d}
                    onChange={(e) => setEditing({ ...editing, opsi_d: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kunci / Rubrik{' '}
                  <span className="font-normal text-slate-500">
                    (PG: A | PGK: A,C | PGK_BS: B,S,B,S)
                  </span>
                </label>
                <input
                  type="text"
                  value={editing.kunci}
                  onChange={(e) => setEditing({ ...editing, kunci: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Pembahasan</label>
                <input
                  type="text"
                  value={editing.pembahasan}
                  onChange={(e) => setEditing({ ...editing, pembahasan: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 cursor-pointer"
              >
                Simpan ke BankSoal
              </button>
            </div>
          </form>
        </div>
      )}
      {showImport && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-lg font-bold text-slate-900">Impor Soal Massal (CSV / JSON)</h4>
                <p className="text-xs text-slate-500">
                  Unggah file `.csv` / `.json` atau tempel daftar soal untuk ditambahkan ke BankSoal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-sky-600" />
                Pilih File (.csv / .json)
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => setImportText(String(reader.result || ''));
                    reader.readAsText(f, 'utf-8');
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() =>
                  setImportText(
                    [
                      'id_soal,jenis_tes,paket,mapel,tipe_soal,pertanyaan,opsi_a,opsi_b,opsi_c,opsi_d,kunci,bobot,pembahasan,token',
                      'SOAL-STS-01,STS,Paket 1,Matematika,PG,"Hasil dari 3/4 + 1/2 adalah...",5/4,4/6,1/2,3/6,A,10,"Samakan penyebut menjadi 4",',
                      'SOAL-STS-02,STS,Paket 1,IPAS,PG,"Organ utama pernapasan manusia adalah...",Jantung,Paru-paru,Lambung,Ginjal,B,10,"Paru-paru tempat pertukaran O2 dan CO2",',
                    ].join('\n')
                  )
                }
                className="px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 text-xs font-bold cursor-pointer"
              >
                Isi Contoh CSV
              </button>
            </div>

            <textarea
              rows={7}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Tempel isi file CSV (dengan header id_soal,jenis_tes,paket,mapel,tipe_soal,pertanyaan,opsi_a,...,kunci,bobot) atau array JSON di sini..."
              className="w-full px-3.5 py-2.5 text-xs font-mono-tabular rounded-xl border border-slate-200 focus:border-sky-500 focus:outline-none"
            />

            {importPreview?.error && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {importPreview.error}
              </div>
            )}

            {importPreview && !importPreview.error && importPreview.rows.length > 0 && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                <div className="text-xs font-bold text-emerald-900">
                  Siap diimpor: {importPreview.rows.length} butir soal
                </div>
                <ul className="text-xs text-emerald-800 space-y-1">
                  {importPreview.rows.slice(0, 4).map((r) => (
                    <li key={r.id_soal} className="truncate">
                      <span className="font-mono-tabular font-bold">{r.id_soal}</span> ({r.jenis_tes} · {r.mapel}): {r.pertanyaan}
                    </li>
                  ))}
                  {importPreview.rows.length > 4 && (
                    <li className="text-emerald-700 font-medium">
                      +{importPreview.rows.length - 4} soal lainnya...
                    </li>
                  )}
                </ul>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isImporting || !importPreview || importPreview.rows.length === 0}
                onClick={handleImportSubmit}
                className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 cursor-pointer disabled:opacity-50"
              >
                {isImporting ? 'Mengimpor...' : 'Impor & Simpan ke BankSoal'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ========================= 2. MATERI TAB ========================= */
export function GuruMateriTab({
  materiList,
  settings,
  onSaveList,
  onPreviewDoc,
}: {
  materiList: MateriRow[];
  settings: AppSettings;
  onSaveList: (next: MateriRow[]) => Promise<boolean>;
  onPreviewDoc: (spec: DocReportSpec) => void;
}) {
  const [semester, setSemester] = useState<'Semua' | 'Semester 1' | 'Semester 2'>('Semua');
  const [mapel, setMapel] = useState<string>('Semua');
  const [editing, setEditing] = useState<MateriRow | null>(null);
  const [isNew, setIsNew] = useState(false);

  const mapelOptions = useMemo(() => {
    const s = new Set<string>(DEFAULT_SUBJECTS);
    materiList.forEach((m) => m.mapel && s.add(m.mapel));
    return ['Semua', ...Array.from(s)];
  }, [materiList]);

  const filtered = useMemo(() => {
    return materiList.filter((m) => {
      if (semester === 'Semester 1' && !String(m.semester).toLowerCase().includes('1')) {
        return false;
      }
      if (semester === 'Semester 2' && !String(m.semester).toLowerCase().includes('2')) {
        return false;
      }
      if (mapel !== 'Semua' && m.mapel !== mapel) return false;
      return true;
    });
  }, [mapel, materiList, semester]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const next = isNew
      ? [...materiList, editing]
      : materiList.map((m) => (m.id_materi === editing.id_materi ? editing : m));
    const ok = await onSaveList(next);
    if (ok) {
      setEditing(null);
      setIsNew(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
            {(['Semua', 'Semester 1', 'Semester 2'] as const).map((sem) => (
              <button
                key={sem}
                type="button"
                onClick={() => setSemester(sem)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  semester === sem ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                {sem}
              </button>
            ))}
          </div>

          <select
            value={mapel}
            onChange={(e) => setMapel(e.target.value)}
            className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 bg-white"
          >
            {mapelOptions.map((m) => (
              <option key={m} value={m}>
                Mapel: {m}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <TabDownloadToolbar
            docSpec={buildMateriDocSpec(filtered, `${semester} · ${mapel}`)}
            settings={settings}
            onPreviewDoc={onPreviewDoc}
            onDownloadCsv={() => {
              const headers = [
                'id_materi',
                'mapel',
                'judul',
                'ringkasan',
                'isi_materi',
                'semester',
                'link_materi',
              ];
              const rows = filtered.map((m) => [
                m.id_materi,
                m.mapel,
                m.judul,
                m.ringkasan,
                m.isi_materi,
                m.semester,
                m.link_materi,
              ]);
              downloadTextFile(
                `Daftar_Materi_Kelas5_${new Date().toISOString().slice(0, 10)}.csv`,
                toCsv(headers, rows),
                'text/csv;charset=utf-8'
              );
            }}
            onDownloadJson={() =>
              downloadTextFile(
                `Daftar_Materi_Kelas5_${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify(filtered, null, 2),
                'application/json;charset=utf-8'
              )
            }
          />
          <button
            type="button"
            onClick={() => {
              setIsNew(true);
              setEditing({
                id_materi: `MAT-${String(materiList.length + 1).padStart(2, '0')}`,
                mapel: 'Matematika',
                judul: '',
                ringkasan: '',
                isi_materi: '',
                semester: 'Semester 1',
                link_materi: '',
              });
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Tambah Materi
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 text-left font-bold">ID &amp; Semester</th>
                <th className="py-3 px-4 text-left font-bold">Mapel</th>
                <th className="py-3 px-4 text-left font-bold">Judul &amp; Ringkasan</th>
                <th className="py-3 px-4 text-left font-bold">Tautan</th>
                <th className="py-3 px-4 text-right font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((m) => (
                <tr key={m.id_materi} className="hover:bg-slate-50">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-mono-tabular font-bold text-slate-900">{m.id_materi}</div>
                    <div className="text-xs text-slate-500">{m.semester}</div>
                  </td>
                  <td className="py-3 px-4 font-medium text-emerald-700 whitespace-nowrap">
                    {m.mapel}
                  </td>
                  <td className="py-3 px-4 max-w-md">
                    <div className="font-bold text-slate-900">{m.judul}</div>
                    <div className="text-xs text-slate-600 line-clamp-2">{m.ringkasan}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-sky-700 max-w-xs truncate">
                    {m.link_materi || '-'}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNew(false);
                          setEditing({ ...m });
                        }}
                        className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveList(materiList.filter((x) => x.id_materi !== m.id_materi))
                        }
                        className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-bold text-slate-900">
                {isNew ? 'Tambah Materi Baru' : 'Edit Materi'}
              </h4>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ID Materi</label>
                <input
                  type="text"
                  required
                  value={editing.id_materi}
                  onChange={(e) => setEditing({ ...editing, id_materi: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mata Pelajaran</label>
                <input
                  type="text"
                  required
                  list="mapel-materi-suggestions"
                  value={editing.mapel}
                  onChange={(e) => setEditing({ ...editing, mapel: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
                <datalist id="mapel-materi-suggestions">
                  {DEFAULT_SUBJECTS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Semester</label>
                <select
                  value={editing.semester}
                  onChange={(e) => setEditing({ ...editing, semester: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                >
                  <option value="Semester 1">Semester 1</option>
                  <option value="Semester 2">Semester 2</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Judul Materi</label>
              <input
                type="text"
                required
                value={editing.judul}
                onChange={(e) => setEditing({ ...editing, judul: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Ringkasan</label>
              <textarea
                rows={2}
                value={editing.ringkasan}
                onChange={(e) => setEditing({ ...editing, ringkasan: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Isi Materi</label>
              <textarea
                rows={5}
                value={editing.isi_materi}
                onChange={(e) => setEditing({ ...editing, isi_materi: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Link Materi (YouTube / Google Drive / PDF / Web)
              </label>
              <input
                type="text"
                value={editing.link_materi}
                onChange={(e) => setEditing({ ...editing, link_materi: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
              >
                Simpan ke Materi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ========================= 3. KISI-KISI TAB ========================= */
export function GuruKisiKisiTab({
  kisiKisi,
  settings,
  onSaveList,
  onPreviewDoc,
}: {
  kisiKisi: KisiKisiRow[];
  settings: AppSettings;
  onSaveList: (next: KisiKisiRow[]) => Promise<boolean>;
  onPreviewDoc: (spec: DocReportSpec) => void;
}) {
  const [editing, setEditing] = useState<KisiKisiRow | null>(null);
  const [isNew, setIsNew] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const next = isNew
      ? [...kisiKisi, editing]
      : kisiKisi.map((k) => (k.id_kisi === editing.id_kisi ? editing : k));
    const ok = await onSaveList(next);
    if (ok) {
      setEditing(null);
      setIsNew(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Kelola Kisi-Kisi Evaluasi</h3>
          <p className="text-xs text-slate-500">
            Pemetaan CP/TP, materi pokok, indikator soal, bentuk soal, dan nomor soal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TabDownloadToolbar
            docSpec={buildKisiKisiDocSpec(kisiKisi)}
            settings={settings}
            onPreviewDoc={onPreviewDoc}
            onDownloadCsv={() => {
              const headers = [
                'id_kisi',
                'mapel',
                'jenis_tes',
                'paket',
                'cp_tp',
                'materi_pokok',
                'indikator',
                'bentuk_soal',
                'nomor_soal',
              ];
              const rows = kisiKisi.map((k) => [
                k.id_kisi,
                k.mapel,
                k.jenis_tes,
                k.paket,
                k.cp_tp,
                k.materi_pokok,
                k.indikator,
                k.bentuk_soal,
                k.nomor_soal,
              ]);
              downloadTextFile(
                `Kisi_Kisi_Kelas5_${new Date().toISOString().slice(0, 10)}.csv`,
                toCsv(headers, rows),
                'text/csv;charset=utf-8'
              );
            }}
            onDownloadJson={() =>
              downloadTextFile(
                `Kisi_Kisi_Kelas5_${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify(kisiKisi, null, 2),
                'application/json;charset=utf-8'
              )
            }
          />
          <button
            type="button"
            onClick={() => {
              setIsNew(true);
              setEditing({
                id_kisi: `KISI-${String(kisiKisi.length + 1).padStart(2, '0')}`,
                mapel: 'Matematika',
                jenis_tes: 'UH',
                paket: 'Paket 1',
                cp_tp: '',
                materi_pokok: '',
                indikator: '',
                bentuk_soal: 'PG',
                nomor_soal: '1',
              });
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Tambah Kisi-Kisi
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 text-left font-bold">ID &amp; Paket</th>
                <th className="py-3 px-4 text-left font-bold">CP / TP</th>
                <th className="py-3 px-4 text-left font-bold">Materi Pokok &amp; Indikator</th>
                <th className="py-3 px-4 text-left font-bold">Bentuk &amp; No</th>
                <th className="py-3 px-4 text-right font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {kisiKisi.map((k) => (
                <tr key={k.id_kisi} className="hover:bg-slate-50">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-mono-tabular font-bold text-slate-900">{k.id_kisi}</div>
                    <div className="text-xs text-slate-500">
                      {k.jenis_tes} · {k.mapel} ({k.paket})
                    </div>
                  </td>
                  <td className="py-3 px-4 max-w-xs text-xs text-slate-700">{k.cp_tp}</td>
                  <td className="py-3 px-4 max-w-sm">
                    <div className="font-bold text-xs text-slate-900">{k.materi_pokok}</div>
                    <div className="text-xs text-slate-600">{k.indikator}</div>
                  </td>
                  <td className="py-3 px-4 text-xs whitespace-nowrap">
                    <div className="font-bold text-slate-800">{k.bentuk_soal}</div>
                    <div className="text-slate-500">No: {k.nomor_soal}</div>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNew(false);
                          setEditing({ ...k });
                        }}
                        className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSaveList(kisiKisi.filter((x) => x.id_kisi !== k.id_kisi))}
                        className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-bold text-slate-900">
                {isNew ? 'Tambah Kisi-Kisi' : 'Edit Kisi-Kisi'}
              </h4>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ID Kisi</label>
                <input
                  type="text"
                  required
                  value={editing.id_kisi}
                  onChange={(e) => setEditing({ ...editing, id_kisi: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Jenis Tes</label>
                <select
                  value={editing.jenis_tes}
                  onChange={(e) => setEditing({ ...editing, jenis_tes: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                >
                  <option value="UH">UH</option>
                  <option value="SAS">SAS</option>
                  <option value="SAT">SAT</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mapel</label>
                <input
                  type="text"
                  required
                  value={editing.mapel}
                  onChange={(e) => setEditing({ ...editing, mapel: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Paket</label>
                <input
                  type="text"
                  required
                  value={editing.paket}
                  onChange={(e) => setEditing({ ...editing, paket: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">CP / TP</label>
              <textarea
                rows={2}
                required
                value={editing.cp_tp}
                onChange={(e) => setEditing({ ...editing, cp_tp: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Materi Pokok</label>
              <input
                type="text"
                required
                value={editing.materi_pokok}
                onChange={(e) => setEditing({ ...editing, materi_pokok: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Indikator</label>
              <textarea
                rows={2}
                required
                value={editing.indikator}
                onChange={(e) => setEditing({ ...editing, indikator: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Bentuk Soal</label>
                <input
                  type="text"
                  value={editing.bentuk_soal}
                  onChange={(e) => setEditing({ ...editing, bentuk_soal: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nomor Soal</label>
                <input
                  type="text"
                  value={editing.nomor_soal}
                  onChange={(e) => setEditing({ ...editing, nomor_soal: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 cursor-pointer"
              >
                Simpan ke KisiKisi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
