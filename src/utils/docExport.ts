import {
  AppSettings,
  BankSoalRow,
  HasilGasingRow,
  HasilUjianRow,
  KisiKisiRow,
  MateriRow,
  SoalGasingRow,
} from '../types/portal';
import {
  downloadTextFile,
  formatTanggalIndo,
  formatTimestampIndo,
  parseDetailJawaban,
} from './helpers';

export const SCHOOL_LOGO_PATH = '/assets/aistudio/LOGO_1_DAUHWARU1.5MB_7d80db6c.png';
export const KOP_SURAT_PATH = '/assets/aistudio/KOP_Surat_16b28f26.png';
export const GASING_LOGO_PATH = '/assets/aistudio/Logo_Gasing_4cf24f85.jpg';

export interface DocReportSpec {
  filename: string;
  title: string;
  subtitle: string;
  summaryItems?: { label: string; value: string }[];
  infoPairsHtml?: string;
  calloutHtml?: string;
  tableHeaders: string[];
  tableRows: (string | number)[][];
  includeSignatures?: boolean;
}

const imageDataUrlCache = new Map<string, string>();

export async function loadImageAsDataUrl(url: string): Promise<string> {
  if (imageDataUrlCache.has(url)) {
    return imageDataUrlCache.get(url)!;
  }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Image fetch failed');
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('FileReader failed'));
      reader.readAsDataURL(blob);
    });
    if (dataUrl) {
      imageDataUrlCache.set(url, dataUrl);
      return dataUrl;
    }
  } catch {
    // Fallback to raw URL
  }
  return url;
}

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildKopHtml(kopSrc: string): string {
  return `
    <div style="text-align:center; border-bottom:3px double #0f172a; padding-bottom:8px; margin-bottom:14px;">
      <img src="${kopSrc}" alt="KOP Surat SD Negeri 1 Dauh Waru" style="width:100%; max-width:680px; height:auto; display:block; margin:0 auto;" />
    </div>
  `;
}

function buildSignatureBlockHtml(settings: AppSettings): string {
  const today = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return `
    <table style="width:100%; border-collapse:collapse; margin-top:28px; font-family:'Century Gothic', sans-serif; font-size:10pt; font-weight:normal;">
      <tr>
        <td style="width:50%; vertical-align:top; text-align:center; font-weight:normal;">
          <div style="font-weight:normal;">Mengetahui,</div>
          <div style="font-weight:normal;">Kepala SD Negeri 1 Dauh Waru</div>
          <div style="height:56px;"></div>
          <div style="font-weight:bold;">${escapeHtml(settings.nama_kepsek || '........................................')}</div>
          <div style="font-weight:normal;">NIP. ${escapeHtml(settings.nip_kepsek || '..............................')}</div>
        </td>
        <td style="width:50%; vertical-align:top; text-align:center; font-weight:normal;">
          <div style="font-weight:normal;">Dauh Waru, ${escapeHtml(today)}</div>
          <div style="font-weight:normal;">Guru Kelas 5</div>
          <div style="height:56px;"></div>
          <div style="font-weight:bold;">${escapeHtml(settings.nama_guru || '........................................')}</div>
          <div style="font-weight:normal;">NIP. ${escapeHtml(settings.nip_guru || '..............................')}</div>
        </td>
      </tr>
    </table>
  `;
}

export function renderDocBodyHtml(
  spec: DocReportSpec,
  settings: AppSettings,
  kopSrc: string
): string {
  const summaryHtml =
    spec.summaryItems && spec.summaryItems.length > 0
      ? `<table style="width:100%; border-collapse:collapse; margin-bottom:10px; font-size:9.5pt;">
          <tr>
            ${spec.summaryItems
              .map(
                (s) =>
                  `<td style="padding:4px 6px; border:1px solid #cbd5e1; background:#f8fafc;">${escapeHtml(s.label)}: <strong>${escapeHtml(s.value)}</strong></td>`
              )
              .join('')}
          </tr>
        </table>`
      : '';

  const theadHtml = spec.tableHeaders
    .map((h) => `<th>${escapeHtml(h)}</th>`)
    .join('');

  const tbodyHtml =
    spec.tableRows.length > 0
      ? spec.tableRows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
          )
          .join('')
      : `<tr><td colspan="${spec.tableHeaders.length}" style="text-align:center; padding:12px;">Belum ada data tersedia.</td></tr>`;

  return `
    ${buildKopHtml(kopSrc)}
    <div style="text-align:center; margin-bottom:12px;">
      <div style="font-size:12pt; font-weight:bold; text-decoration:underline;">${escapeHtml(spec.title)}</div>
      <div style="font-size:9.5pt; margin-top:3px; color:#334155;">${escapeHtml(spec.subtitle)}</div>
    </div>
    ${spec.infoPairsHtml || ''}
    ${summaryHtml}
    ${spec.calloutHtml || ''}
    <table class="data">
      <thead><tr>${theadHtml}</tr></thead>
      <tbody>${tbodyHtml}</tbody>
    </table>
    ${spec.includeSignatures !== false ? buildSignatureBlockHtml(settings) : ''}
  `;
}

export async function downloadDocReport(
  spec: DocReportSpec,
  settings: AppSettings
): Promise<void> {
  const kopDataUrl = await loadImageAsDataUrl(KOP_SURAT_PATH);
  const bodyHtml = renderDocBodyHtml(spec, settings, kopDataUrl);

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(spec.title)}</title>
        <style>
          @page { size: A4; margin: 1.6cm; }
          body { font-family: 'Century Gothic', CenturyGothic, AppleGothic, sans-serif; font-size: 10pt; color: #111827; }
          table.data { width: 100%; border-collapse: collapse; margin-top: 10px; font-family: 'Century Gothic', sans-serif; font-size: 9pt; }
          table.data th, table.data td { border: 1px solid #374151; padding: 5px 6px; vertical-align: top; }
          table.data th { background-color: #f1f5f9; font-weight: bold; text-align: left; }
        </style>
      </head>
      <body>${bodyHtml}</body>
    </html>
  `;

  downloadTextFile(spec.filename, html, 'application/msword;charset=utf-8');
}

/* ==================== SPEC BUILDERS FOR ALL 7 TEACHER TABS ==================== */

export function buildRekapAllDocSpec(
  results: HasilUjianRow[],
  settings: AppSettings,
  filterLabel: string
): DocReportSpec {
  const total = results.length;
  const lulus = results.filter((r) => r.status.toLowerCase() === 'lulus').length;
  const remedial = results.filter((r) => r.status.toLowerCase() === 'remedial').length;
  const menunggu = results.filter((r) => r.status.toLowerCase().includes('menunggu')).length;
  const avg =
    total > 0
      ? (results.reduce((sum, r) => sum + (Number(r.skor) || 0), 0) / total).toFixed(1)
      : '0';

  return {
    filename: `Rekap_Evaluasi_Kelas5_${new Date().toISOString().slice(0, 10)}.doc`,
    title: 'REKAPITULASI HASIL EVALUASI SISWA KELAS 5',
    subtitle: `Cakupan: ${filterLabel} · KKTP: ${settings.kktp}`,
    summaryItems: [
      { label: 'Total Peserta', value: String(total) },
      { label: 'Lulus', value: String(lulus) },
      { label: 'Remedial', value: String(remedial) },
      { label: 'Menunggu Koreksi', value: String(menunggu) },
      { label: 'Rata-rata', value: avg },
    ],
    tableHeaders: [
      'No',
      'Nama Siswa',
      'Absen',
      'NISN',
      'Evaluasi / Mapel / Paket',
      'Objektif',
      'Uraian',
      'Skor',
      'Status',
      'Catatan Guru',
    ],
    tableRows: results.map((r, idx) => {
      const parsed = parseDetailJawaban(r.detail_jawaban);
      return [
        idx + 1,
        r.nama_siswa,
        r.no_absen,
        parsed.nisn || '-',
        `${r.jenis_tes} · ${r.mapel} (${r.paket})`,
        r.skor_otomatis,
        r.skor_uraian,
        r.skor,
        r.status,
        r.catatan_guru || '-',
      ];
    }),
    includeSignatures: true,
  };
}

export function buildRekapSingleDocSpec(
  result: HasilUjianRow,
  settings: AppSettings
): DocReportSpec {
  const parsed = parseDetailJawaban(result.detail_jawaban);
  const safeName = (result.nama_siswa || 'Siswa').replace(/[^a-zA-Z0-9_-]/g, '_');

  const infoPairsHtml = `
    <table style="width:100%; border-collapse:collapse; margin-bottom:10px; font-size:9.5pt;">
      <tr>
        <td style="width:140px; padding:2px 0;">Nama Siswa</td>
        <td style="width:10px;">:</td>
        <td><strong>${escapeHtml(result.nama_siswa)}</strong></td>
        <td style="width:130px;">Skor Otomatis</td>
        <td style="width:10px;">:</td>
        <td>${result.skor_otomatis}</td>
      </tr>
      <tr>
        <td style="padding:2px 0;">No. Absen / NISN</td>
        <td>:</td>
        <td>${escapeHtml(result.no_absen)} / ${escapeHtml(parsed.nisn || '-')}</td>
        <td>Skor Uraian</td>
        <td>:</td>
        <td>${result.skor_uraian}</td>
      </tr>
      <tr>
        <td style="padding:2px 0;">Tanggal Lahir</td>
        <td>:</td>
        <td>${escapeHtml(formatTanggalIndo(result.tanggal_lahir))}</td>
        <td><strong>Skor Akhir</strong></td>
        <td>:</td>
        <td><strong>${result.skor} (KKTP: ${settings.kktp})</strong></td>
      </tr>
      <tr>
        <td style="padding:2px 0;">Waktu Pengerjaan</td>
        <td>:</td>
        <td>${escapeHtml(formatTimestampIndo(result.timestamp))}</td>
        <td><strong>Status</strong></td>
        <td>:</td>
        <td><strong>${escapeHtml(result.status)}</strong></td>
      </tr>
    </table>
  `;

  const calloutHtml = result.catatan_guru
    ? `<div style="border:1px solid #475569; padding:7px 10px; margin-bottom:10px; font-size:9.5pt;"><strong>Catatan Guru:</strong> ${escapeHtml(result.catatan_guru)}</div>`
    : '';

  return {
    filename: `Laporan_${safeName}_${result.mapel.replace(/\s+/g, '_')}.doc`,
    title: 'LAPORAN HASIL EVALUASI PERORANGAN',
    subtitle: `${result.jenis_tes} · ${result.mapel} · ${result.paket}`,
    infoPairsHtml,
    calloutHtml,
    tableHeaders: [
      'No',
      'Tipe',
      'Pertanyaan',
      'Jawaban Siswa',
      'Kunci / Rubrik',
      'Skor',
      'Keterangan',
    ],
    tableRows: parsed.items.map((item, idx) => [
      idx + 1,
      item.tipe_soal,
      item.pertanyaan,
      item.jawaban_siswa || '-',
      item.kunci || '-',
      `${item.skor_didapat} / ${item.bobot}`,
      item.is_correct === true
        ? 'Benar'
        : item.is_correct === false
          ? 'Salah'
          : 'Jawaban Terbuka',
    ]),
    includeSignatures: true,
  };
}

export function buildKoreksiUraianDocSpec(
  results: HasilUjianRow[],
  settings: AppSettings,
  filterLabel: string
): DocReportSpec {
  return {
    filename: `Koreksi_Jawaban_Terbuka_Kelas5_${new Date().toISOString().slice(0, 10)}.doc`,
    title: 'DAFTAR KOREKSI JAWABAN TERBUKA (URAIAN) KELAS 5',
    subtitle: `Filter: ${filterLabel} · KKTP: ${settings.kktp}`,
    tableHeaders: [
      'No',
      'Nama Siswa',
      'Absen',
      'Jenis / Mapel / Paket',
      'Objektif',
      'Uraian',
      'Skor Akhir',
      'Status',
      'Catatan Guru',
    ],
    tableRows: results.map((r, i) => [
      i + 1,
      r.nama_siswa,
      r.no_absen,
      `${r.jenis_tes} · ${r.mapel} (${r.paket})`,
      r.skor_otomatis,
      r.skor_uraian,
      r.skor,
      r.status,
      r.catatan_guru || '-',
    ]),
    includeSignatures: true,
  };
}

export function buildGasingDocSpec(
  hasilGasing: HasilGasingRow[],
  soalGasing: SoalGasingRow[],
  filterLabel: string
): DocReportSpec {
  const soalMap = new Map(soalGasing.map((s) => [s.id_soal, s.judul_latihan]));
  return {
    filename: `Rekap_Matematika_GASING_Kelas5_${new Date().toISOString().slice(0, 10)}.doc`,
    title: 'REKAPITULASI NILAI MATEMATIKA GASING KELAS 5',
    subtitle: `Filter: ${filterLabel}`,
    tableHeaders: [
      'No',
      'Waktu Kirim',
      'Nama Siswa',
      'Absen',
      'Latihan GASING',
      'Skor',
      'Status',
      'Catatan Guru',
      'Link Foto Pekerjaan',
    ],
    tableRows: hasilGasing.map((r, i) => [
      i + 1,
      formatTimestampIndo(r.timestamp),
      r.nama_siswa,
      r.no_absen,
      soalMap.get(r.id_soal) || r.id_soal,
      r.skor !== '' ? r.skor : '-',
      r.status,
      r.catatan_guru || '-',
      r.link_foto_kerja || '-',
    ]),
    includeSignatures: true,
  };
}

export interface AnalisisButirRow {
  id_soal: string;
  tipe_soal: string;
  pertanyaan: string;
  totalAttempts: number;
  correctCount: number;
  wrongCount: number;
  indeksKesukaran: number;
  kategori: string;
  rekomendasi: string;
}

export function buildAnalisisDocSpec(
  rows: AnalisisButirRow[],
  filterLabel: string
): DocReportSpec {
  return {
    filename: `Analisis_Butir_Soal_Kelas5_${new Date().toISOString().slice(0, 10)}.doc`,
    title: 'LAPORAN ANALISIS BUTIR SOAL EVALUASI KELAS 5',
    subtitle: `Cakupan: ${filterLabel}`,
    tableHeaders: [
      'No',
      'ID Soal',
      'Tipe',
      'Pertanyaan',
      'Peserta',
      'Benar',
      'Salah',
      'Indeks (P)',
      'Kategori',
      'Rekomendasi',
    ],
    tableRows: rows.map((r, i) => [
      i + 1,
      r.id_soal,
      r.tipe_soal,
      r.pertanyaan,
      r.totalAttempts,
      r.correctCount,
      r.wrongCount,
      r.indeksKesukaran.toFixed(2),
      r.kategori,
      r.rekomendasi,
    ]),
    includeSignatures: true,
  };
}

export function buildBankSoalDocSpec(
  bankSoal: BankSoalRow[],
  filterLabel: string
): DocReportSpec {
  return {
    filename: `Bank_Soal_Kelas5_${new Date().toISOString().slice(0, 10)}.doc`,
    title: 'NASKAH BANK SOAL EVALUASI KELAS 5',
    subtitle: `Cakupan: ${filterLabel} · Jumlah Butir: ${bankSoal.length}`,
    tableHeaders: [
      'No',
      'ID',
      'Tes / Mapel / Paket',
      'Tipe',
      'Pertanyaan & Pilihan',
      'Kunci',
      'Bobot',
      'Token',
    ],
    tableRows: bankSoal.map((b, i) => {
      const opts = [
        b.opsi_a ? `A. ${b.opsi_a}` : '',
        b.opsi_b ? `B. ${b.opsi_b}` : '',
        b.opsi_c ? `C. ${b.opsi_c}` : '',
        b.opsi_d ? `D. ${b.opsi_d}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      return [
        i + 1,
        b.id_soal,
        `${b.jenis_tes} · ${b.mapel} (${b.paket})`,
        b.tipe_soal,
        opts ? `${b.pertanyaan}\n[${opts}]` : b.pertanyaan,
        b.kunci || '-',
        b.bobot,
        b.token || '-',
      ];
    }),
    includeSignatures: true,
  };
}

export function buildMateriDocSpec(
  materiList: MateriRow[],
  filterLabel: string
): DocReportSpec {
  return {
    filename: `Daftar_Materi_Kelas5_${new Date().toISOString().slice(0, 10)}.doc`,
    title: 'DAFTAR MATERI PEMBELAJARAN KELAS 5',
    subtitle: `Cakupan: ${filterLabel} · Jumlah Materi: ${materiList.length}`,
    tableHeaders: [
      'No',
      'ID Materi',
      'Semester',
      'Mata Pelajaran',
      'Judul Materi',
      'Ringkasan',
      'Link Materi',
    ],
    tableRows: materiList.map((m, i) => [
      i + 1,
      m.id_materi,
      m.semester,
      m.mapel,
      m.judul,
      m.ringkasan,
      m.link_materi || '-',
    ]),
    includeSignatures: true,
  };
}

export function buildKisiKisiDocSpec(kisiKisi: KisiKisiRow[]): DocReportSpec {
  return {
    filename: `Kisi_Kisi_Evaluasi_Kelas5_${new Date().toISOString().slice(0, 10)}.doc`,
    title: 'KISI-KISI PENULISAN SOAL EVALUASI KELAS 5',
    subtitle: `SD Negeri 1 Dauh Waru · Jumlah Baris: ${kisiKisi.length}`,
    tableHeaders: [
      'No',
      'ID Kisi',
      'Tes / Mapel / Paket',
      'CP / TP',
      'Materi Pokok',
      'Indikator Soal',
      'Bentuk',
      'No Soal',
    ],
    tableRows: kisiKisi.map((k, i) => [
      i + 1,
      k.id_kisi,
      `${k.jenis_tes} · ${k.mapel} (${k.paket})`,
      k.cp_tp,
      k.materi_pokok,
      k.indikator,
      k.bentuk_soal,
      k.nomor_soal,
    ]),
    includeSignatures: true,
  };
}
