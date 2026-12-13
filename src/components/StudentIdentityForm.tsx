import React from 'react';
import { StudentIdentity } from '../types/portal';
import { BULAN_INDONESIA } from '../utils/helpers';

interface StudentIdentityFormProps {
  identity: StudentIdentity;
  onChange: (next: StudentIdentity) => void;
}

const TANGGAL_OPTIONS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
const TAHUN_OPTIONS = Array.from({ length: 12 }, (_, i) => String(2019 - i)); // 2019..2008

export function StudentIdentityForm({ identity, onChange }: StudentIdentityFormProps) {
  const update = (field: keyof StudentIdentity, value: string) => {
    onChange({ ...identity, [field]: value });
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <div className="sm:col-span-2 lg:col-span-1">
        <label className="block text-xs font-medium text-slate-700 mb-1.5">
          Nama Lengkap Siswa <span className="text-red-600">*</span>
        </label>
        <input
          type="text"
          value={identity.nama_siswa}
          onChange={(e) => update('nama_siswa', e.target.value)}
          placeholder="Contoh: Ni Putu Ayu Lestari"
          required
          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1.5">
          No. Absen <span className="text-red-600">*</span>
        </label>
        <input
          type="text"
          inputMode="numeric"
          value={identity.no_absen}
          onChange={(e) => update('no_absen', e.target.value)}
          placeholder="Contoh: 12"
          required
          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:outline-none tabular-nums"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1.5">
          NISN <span className="text-slate-400">(Opsional / Jika Ada)</span>
        </label>
        <input
          type="text"
          inputMode="numeric"
          value={identity.nisn}
          onChange={(e) => update('nisn', e.target.value)}
          placeholder="10 digit NISN"
          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:outline-none tabular-nums"
        />
      </div>

      <div className="sm:col-span-2 lg:col-span-3">
        <label className="block text-xs font-medium text-slate-700 mb-1.5">
          Tanggal Lahir <span className="text-red-600">*</span>
        </label>
        <div className="grid grid-cols-3 gap-3">
          <select
            value={identity.tanggal}
            onChange={(e) => update('tanggal', e.target.value)}
            required
            className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:outline-none"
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
            className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:outline-none"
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
            className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:outline-none"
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
  );
}
