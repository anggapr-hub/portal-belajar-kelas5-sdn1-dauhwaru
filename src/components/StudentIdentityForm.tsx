import React from 'react';
import { DataSiswaRow, StudentIdentity } from '../types/portal';
import { BULAN_INDONESIA } from '../utils/helpers';

interface StudentIdentityFormProps {
  identity: StudentIdentity;
  onChange: (next: StudentIdentity) => void;
  studentsList?: DataSiswaRow[];
}

const TANGGAL_OPTIONS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
const TAHUN_OPTIONS = Array.from({ length: 12 }, (_, i) => String(2019 - i)); // 2019..2008

export function StudentIdentityForm({
  identity,
  onChange,
  studentsList = [],
}: StudentIdentityFormProps) {
  const update = (field: keyof StudentIdentity, value: string) => {
    onChange({ ...identity, [field]: value });
  };

  const selectedStudentIdx = studentsList.findIndex(
    (s) =>
      s.nama_siswa.trim().toLowerCase() === identity.nama_siswa.trim().toLowerCase() &&
      (!s.no_absen || s.no_absen.trim() === identity.no_absen.trim())
  );

  const handleSelectFromRoster = (idxStr: string) => {
    if (idxStr === '') return;
    const idx = Number(idxStr);
    const chosen = studentsList[idx];
    if (!chosen) return;
    onChange({
      ...identity,
      nama_siswa: chosen.nama_siswa,
      no_absen: chosen.no_absen || identity.no_absen,
      nisn: chosen.nisn || identity.nisn,
    });
  };

  return (
    <div className="space-y-3">
      {studentsList.length > 0 && (
        <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200/80">
          <label className="block text-xs font-semibold text-sky-900 mb-1">
            Pilih Nama Siswa Kelas 5 (Daftar Siswa)
          </label>
          <select
            value={selectedStudentIdx >= 0 ? String(selectedStudentIdx) : ''}
            onChange={(e) => handleSelectFromRoster(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-xl border border-sky-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none transition-colors"
          >
            <option value="">-- Pilih nama dari daftar atau ketik manual di bawah --</option>
            {studentsList.map((s, idx) => (
              <option key={`${s.nama_siswa}-${s.no_absen}-${idx}`} value={String(idx)}>
                {s.no_absen ? `Absen ${s.no_absen} · ` : ''}
                {s.nama_siswa}
                {s.jenis_kelamin ? ` (${s.jenis_kelamin})` : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-3.5">
        <div className="sm:col-span-2 lg:col-span-1">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Nama Lengkap Siswa <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            value={identity.nama_siswa}
            onChange={(e) => update('nama_siswa', e.target.value)}
            placeholder="Contoh: Ni Putu Ayu Lestari"
            required
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none transition-colors"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            No. Absen <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={identity.no_absen}
            onChange={(e) => update('no_absen', e.target.value)}
            placeholder="Contoh: 12"
            required
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none tabular-nums transition-colors"
          />
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">
          NISN <span className="text-slate-400">(Opsional / Jika Ada)</span>
        </label>
        <input
          type="text"
          inputMode="numeric"
          value={identity.nisn}
          onChange={(e) => update('nisn', e.target.value)}
          placeholder="10 digit NISN"
          className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none tabular-nums transition-colors"
        />
      </div>

      <div className="sm:col-span-2 lg:col-span-3">
        <label className="block text-xs font-medium text-slate-700 mb-1">
          Tanggal Lahir <span className="text-red-600">*</span>
        </label>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <select
            value={identity.tanggal}
            onChange={(e) => update('tanggal', e.target.value)}
            required
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none transition-colors"
          >
            <option value="">Tanggal</option>
            {TANGGAL_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {Number(t)}
              </option>
            ))}
          </select>

          <select
            value={identity.bulan}
            onChange={(e) => update('bulan', e.target.value)}
            required
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none transition-colors"
          >
            <option value="">Bulan</option>
            {BULAN_INDONESIA.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>

          <select
            value={identity.tahun}
            onChange={(e) => update('tahun', e.target.value)}
            required
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none transition-colors"
          >
            <option value="">Tahun</option>
            {TAHUN_OPTIONS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
    </div>
  );
}
