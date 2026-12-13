import {
  AppSettings,
  BankSoalRow,
  DetailJawabanItem,
  HasilUjianRow,
  ParsedDetailJawaban,
} from '../types/portal';

export const BULAN_INDONESIA = [
  { value: '01', label: 'Januari' },
  { value: '02', label: 'Februari' },
  { value: '03', label: 'Maret' },
  { value: '04', label: 'April' },
  { value: '05', label: 'Mei' },
  { value: '06', label: 'Juni' },
  { value: '07', label: 'Juli' },
  { value: '08', label: 'Agustus' },
  { value: '09', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' },
];

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildTanggalLahir(tanggal: string, bulan: string, tahun: string): string {
  if (!tanggal || !bulan || !tahun) return '';
  const dd = String(tanggal).padStart(2, '0');
  const mm = String(bulan).padStart(2, '0');
  return `${tahun}-${mm}-${dd}`;
}

export function normalizeDateMatch(input: string): string {
  const s = String(input || '').trim();
  if (!s) return '';
  // Match YYYY-MM-DD
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  // Match DD-MM-YYYY or DD/MM/YYYY
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s.toLowerCase();
}

export function formatTanggalIndo(dateStr: string): string {
  if (!dateStr) return '-';
  const norm = normalizeDateMatch(dateStr);
  const parts = norm.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (parts) {
    const bulanObj = BULAN_INDONESIA.find((b) => b.value === parts[2]);
    return `${Number(parts[3])} ${bulanObj ? bulanObj.label : parts[2]} ${parts[1]}`;
  }
  const parsed = new Date(dateStr);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  return dateStr;
}

export function formatTimestampIndo(ts: string): string {
  if (!ts) return '-';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function parseDetailJawaban(raw: string): ParsedDetailJawaban {
  if (!raw || !raw.trim()) return { nisn: '', items: [] };
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { nisn: '', items: parsed };
    }
    if (parsed && typeof parsed === 'object') {
      return {
        nisn: String(parsed.nisn || ''),
        items: Array.isArray(parsed.items) ? parsed.items : [],
      };
    }
  } catch {
    // ignore malformed JSON
  }
  return { nisn: '', items: [] };
}

export function stringifyDetailJawaban(nisn: string, items: DetailJawabanItem[]): string {
  return JSON.stringify({ nisn: nisn.trim(), items });
}

export function isEssayType(tipe: string): boolean {
  const t = String(tipe || '').toUpperCase().trim();
  return (
    t === 'URAIAN' ||
    t === 'TERBUKA' ||
    t === 'JAWABAN TERBUKA' ||
    t === 'JAWABAN_TERBUKA' ||
    t === 'ESSAY' ||
    t === 'ESAI' ||
    t === 'ISIAN' ||
    t === 'ISIAN SINGKAT' ||
    t === 'URAIAN SINGKAT' ||
    t.includes('URAIAN') ||
    t.includes('TERBUKA') ||
    t.includes('ESSAY')
  );
}

export function hasOpenEndedQuestions(items: { tipe_soal: string }[]): boolean {
  return items.some((i) => isEssayType(i.tipe_soal));
}

export function gradeSingleObjectiveItem(
  soal: BankSoalRow,
  rawAnswer: string
): { skorDidapat: number; isCorrect: boolean } {
  const tipe = String(soal.tipe_soal || 'PG').toUpperCase().trim();
  const bobot = Number(soal.bobot) > 0 ? Number(soal.bobot) : 10;
  const kunciRaw = String(soal.kunci || '').trim().toUpperCase();
  const ansRaw = String(rawAnswer || '').trim().toUpperCase();

  if (!ansRaw) {
    return { skorDidapat: 0, isCorrect: false };
  }

  if (tipe === 'PG') {
    const kunciKey = kunciRaw.charAt(0);
    const ansKey = ansRaw.charAt(0);
    const correct = kunciKey !== '' && ansKey === kunciKey;
    return { skorDidapat: correct ? bobot : 0, isCorrect: correct };
  }

  if (tipe === 'PGK') {
    const kunciSet = new Set(
      kunciRaw
        .split(/[,;|/\s]+/)
        .map((x) => x.trim())
        .filter(Boolean)
    );
    const ansSet = new Set(
      ansRaw
        .split(/[,;|/\s]+/)
        .map((x) => x.trim())
        .filter(Boolean)
    );
    if (kunciSet.size === 0) return { skorDidapat: 0, isCorrect: false };

    let right = 0;
    let wrong = 0;
    ansSet.forEach((choice) => {
      if (kunciSet.has(choice)) right += 1;
      else wrong += 1;
    });

    const exact = right === kunciSet.size && wrong === 0;
    const ratio = Math.max(0, (right - wrong) / kunciSet.size);
    const skorDidapat = Math.round(ratio * bobot * 100) / 100;
    return { skorDidapat, isCorrect: exact };
  }

  if (tipe === 'PGK_BS') {
    const parseBS = (val: string) =>
      val
        .split(/[,;|/]+/)
        .map((s) => s.trim().toUpperCase())
        .map((s) => (s.startsWith('B') ? 'B' : s.startsWith('S') ? 'S' : s))
        .filter((s) => s === 'B' || s === 'S');

    const kunciArr = parseBS(kunciRaw);
    const ansArr = ansRaw
      .split(/[,;|/]+/)
      .map((s) => s.trim().toUpperCase());

    const activeCount = [soal.opsi_a, soal.opsi_b, soal.opsi_c, soal.opsi_d].filter(
      (x) => String(x || '').trim() !== ''
    ).length;
    const count = Math.min(activeCount || kunciArr.length, kunciArr.length);
    if (count === 0) return { skorDidapat: 0, isCorrect: false };

    let matched = 0;
    for (let i = 0; i < count; i++) {
      const expected = kunciArr[i];
      const given = (ansArr[i] || '').startsWith('B')
        ? 'B'
        : (ansArr[i] || '').startsWith('S')
          ? 'S'
          : '';
      if (given && given === expected) matched += 1;
    }

    const exact = matched === count;
    const skorDidapat = Math.round((matched / count) * bobot * 100) / 100;
    return { skorDidapat, isCorrect: exact };
  }

  return { skorDidapat: 0, isCorrect: false };
}

export function extractUrlsFromText(text: string, extraLink = ''): string[] {
  const combined = `${extraLink || ''}\n${text || ''}`;
  const regex = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;
  const matches = combined.match(regex) || [];
  const unique: string[] = [];
  for (const m of matches) {
    const cleaned = m.replace(/[.,);]+$/, '');
    if (cleaned && !unique.includes(cleaned)) {
      unique.push(cleaned);
    }
  }
  return unique;
}

export interface ClassifiedMediaLink {
  url: string;
  type: 'youtube' | 'drive' | 'pdf' | 'external';
  embedUrl?: string;
  domain: string;
}

export function classifyMediaLink(rawUrl: string): ClassifiedMediaLink {
  const url = rawUrl.trim();
  let domain = 'Tautan Eksternal';
  try {
    domain = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    // ignore
  }

  // YouTube
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  if (ytMatch && ytMatch[1]) {
    return {
      url,
      type: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`,
      domain: 'YouTube',
    };
  }

  // Google Drive
  const driveIdMatch =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/uc\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/);
  if (driveIdMatch && driveIdMatch[1]) {
    return {
      url,
      type: 'drive',
      embedUrl: `https://drive.google.com/file/d/${driveIdMatch[1]}/preview`,
      domain: 'Google Drive',
    };
  }

  // Direct PDF
  if (/\.pdf(\?|$)/i.test(url)) {
    return {
      url,
      type: 'pdf',
      embedUrl: url,
      domain,
    };
  }

  return {
    url,
    type: 'external',
    domain,
  };
}

export function resolveDriveImageUrl(url: string): string {
  const s = String(url || '').trim();
  if (!s) return '';
  const match =
    s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    s.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
    s.match(/drive\.google\.com\/uc\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w1200`;
  }
  return s;
}

export async function compressImageFile(
  file: File,
  maxWidth = 1280,
  quality = 0.75
): Promise<{ base64DataUrl: string; base64Pure: string; mimeType: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        let targetW = img.naturalWidth || img.width;
        let targetH = img.naturalHeight || img.height;
        if (targetW > maxWidth) {
          targetH = Math.round((targetH * maxWidth) / targetW);
          targetW = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia di browser.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64Pure = dataUrl.split(',')[1] || '';
        resolve({
          base64DataUrl: dataUrl,
          base64Pure,
          mimeType: 'image/jpeg',
          width: targetW,
          height: targetH,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function toCsv(headers: string[], rows: (string | number | boolean)[][]): string {
  const escape = (cell: string | number | boolean) => {
    const s = String(cell ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildKopSuratHtml(): string {
  return `
    <table style="width:100%; border-collapse:collapse; border-bottom:3px double #000000; margin-bottom:14px; font-family:'Century Gothic', sans-serif;">
      <tr>
        <td style="text-align:center; padding-bottom:8px;">
          <div style="font-size:11pt; font-weight:bold; letter-spacing:0.5px;">PEMERINTAH KABUPATEN JEMBRANA</div>
          <div style="font-size:11pt; font-weight:bold;">DINAS PENDIDIKAN KEPEMUDAAN DAN OLAHRAGA</div>
          <div style="font-size:14pt; font-weight:bold; margin-top:2px;">SD NEGERI 1 DAUH WARU</div>
          <div style="font-size:9pt; margin-top:2px;">Laporan Resmi Portal Belajar &amp; Evaluasi Kelas 5</div>
        </td>
      </tr>
    </table>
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

function wrapWordDoc(title: string, bodyHtml: string): string {
  return `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          @page { size: A4; margin: 1.8cm; }
          body { font-family: 'Century Gothic', CenturyGothic, AppleGothic, sans-serif; font-size: 10pt; color: #111827; }
          table.data { width: 100%; border-collapse: collapse; margin-top: 10px; font-family: 'Century Gothic', sans-serif; font-size: 9.5pt; }
          table.data th, table.data td { border: 1px solid #374151; padding: 5px 7px; vertical-align: top; }
          table.data th { background-color: #f1f5f9; font-weight: bold; text-align: left; }
        </style>
      </head>
      <body>
        ${bodyHtml}
      </body>
    </html>
  `;
}

export function exportRekapDocAll(
  results: HasilUjianRow[],
  settings: AppSettings,
  filterLabel: string
): void {
  const total = results.length;
  const lulus = results.filter((r) => r.status.toLowerCase() === 'lulus').length;
  const remedial = results.filter((r) => r.status.toLowerCase() === 'remedial').length;
  const menunggu = results.filter((r) => r.status.toLowerCase().includes('menunggu')).length;
  const avg =
    total > 0 ? (results.reduce((sum, r) => sum + (Number(r.skor) || 0), 0) / total).toFixed(1) : '0';

  const rowsHtml = results
    .map((r, idx) => {
      const parsed = parseDetailJawaban(r.detail_jawaban);
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td>${escapeHtml(r.nama_siswa)}</td>
          <td style="text-align:center;">${escapeHtml(r.no_absen)}</td>
          <td>${escapeHtml(parsed.nisn || '-')}</td>
          <td>${escapeHtml(r.jenis_tes)} · ${escapeHtml(r.mapel)} (${escapeHtml(r.paket)})</td>
          <td style="text-align:center;">${r.skor_otomatis}</td>
          <td style="text-align:center;">${r.skor_uraian}</td>
          <td style="text-align:center; font-weight:bold;">${r.skor}</td>
          <td>${escapeHtml(r.status)}</td>
          <td>${escapeHtml(r.catatan_guru || '-')}</td>
        </tr>
      `;
    })
    .join('');

  const body = `
    ${buildKopSuratHtml()}
    <div style="text-align:center; margin-bottom:12px;">
      <div style="font-size:12pt; font-weight:bold; text-decoration:underline;">REKAPITULASI HASIL EVALUASI SISWA KELAS 5</div>
      <div style="font-size:10pt; margin-top:3px;">Cakupan: ${escapeHtml(filterLabel)} · KKTP: ${settings.kktp}</div>
    </div>
    <table style="width:100%; border-collapse:collapse; margin-bottom:10px; font-size:9.5pt;">
      <tr>
        <td>Total Peserta: <strong>${total}</strong></td>
        <td>Lulus: <strong>${lulus}</strong></td>
        <td>Remedial: <strong>${remedial}</strong></td>
        <td>Menunggu Koreksi: <strong>${menunggu}</strong></td>
        <td>Rata-rata Skor: <strong>${avg}</strong></td>
      </tr>
    </table>
    <table class="data">
      <thead>
        <tr>
          <th style="width:28px; text-align:center;">No</th>
          <th>Nama Siswa</th>
          <th style="width:48px; text-align:center;">Absen</th>
          <th>NISN</th>
          <th>Evaluasi / Mapel / Paket</th>
          <th style="width:52px; text-align:center;">Objektif</th>
          <th style="width:52px; text-align:center;">Uraian</th>
          <th style="width:52px; text-align:center;">Skor</th>
          <th>Status</th>
          <th>Catatan Guru</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml || '<tr><td colspan="10" style="text-align:center;">Belum ada data hasil evaluasi.</td></tr>'}
      </tbody>
    </table>
    ${buildSignatureBlockHtml(settings)}
  `;

  downloadTextFile(
    `Rekap_Evaluasi_Kelas5_${new Date().toISOString().slice(0, 10)}.doc`,
    wrapWordDoc('Rekapitulasi Hasil Evaluasi Kelas 5', body),
    'application/msword;charset=utf-8'
  );
}

export function exportRekapDocSingle(result: HasilUjianRow, settings: AppSettings): void {
  const parsed = parseDetailJawaban(result.detail_jawaban);
  const itemsHtml = parsed.items
    .map((item, idx) => {
      const statusLabel =
        item.is_correct === true
          ? 'Benar'
          : item.is_correct === false
            ? 'Salah'
            : 'Jawaban Terbuka';
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td>${escapeHtml(item.tipe_soal)}</td>
          <td>${escapeHtml(item.pertanyaan)}</td>
          <td>${escapeHtml(item.jawaban_siswa || '-')}</td>
          <td>${escapeHtml(item.kunci || '-')}</td>
          <td style="text-align:center;">${item.skor_didapat} / ${item.bobot}</td>
          <td>${escapeHtml(statusLabel)}</td>
        </tr>
      `;
    })
    .join('');

  const body = `
    ${buildKopSuratHtml()}
    <div style="text-align:center; margin-bottom:14px;">
      <div style="font-size:12pt; font-weight:bold; text-decoration:underline;">LAPORAN HASIL EVALUASI PERORANGAN</div>
      <div style="font-size:10pt; margin-top:3px;">${escapeHtml(result.jenis_tes)} · ${escapeHtml(result.mapel)} · ${escapeHtml(result.paket)}</div>
    </div>
    <table style="width:100%; border-collapse:collapse; margin-bottom:12px; font-size:10pt;">
      <tr>
        <td style="width:160px; padding:3px 0;">Nama Siswa</td>
        <td style="width:12px;">:</td>
        <td><strong>${escapeHtml(result.nama_siswa)}</strong></td>
        <td style="width:140px;">Skor Otomatis</td>
        <td style="width:12px;">:</td>
        <td>${result.skor_otomatis}</td>
      </tr>
      <tr>
        <td style="padding:3px 0;">No. Absen / NISN</td>
        <td>:</td>
        <td>${escapeHtml(result.no_absen)} / ${escapeHtml(parsed.nisn || '-')}</td>
        <td>Skor Uraian</td>
        <td>:</td>
        <td>${result.skor_uraian}</td>
      </tr>
      <tr>
        <td style="padding:3px 0;">Tanggal Lahir</td>
        <td>:</td>
        <td>${escapeHtml(formatTanggalIndo(result.tanggal_lahir))}</td>
        <td><strong>Skor Akhir</strong></td>
        <td>:</td>
        <td><strong>${result.skor} (KKTP: ${settings.kktp})</strong></td>
      </tr>
      <tr>
        <td style="padding:3px 0;">Waktu Pengerjaan</td>
        <td>:</td>
        <td>${escapeHtml(formatTimestampIndo(result.timestamp))}</td>
        <td><strong>Status</strong></td>
        <td>:</td>
        <td><strong>${escapeHtml(result.status)}</strong></td>
      </tr>
    </table>
    ${
      result.catatan_guru
        ? `<div style="border:1px solid #475569; padding:8px 10px; margin-bottom:12px; font-size:9.5pt;"><strong>Catatan Guru:</strong> ${escapeHtml(result.catatan_guru)}</div>`
        : ''
    }
    <table class="data">
      <thead>
        <tr>
          <th style="width:28px; text-align:center;">No</th>
          <th style="width:70px;">Tipe</th>
          <th>Pertanyaan</th>
          <th>Jawaban Siswa</th>
          <th>Kunci / Rubrik</th>
          <th style="width:65px; text-align:center;">Skor</th>
          <th style="width:90px;">Keterangan</th>
        </tr>
      </thead>
      <tbody>
        ${itemsHtml || '<tr><td colspan="7" style="text-align:center;">Detail jawaban tidak tersedia.</td></tr>'}
      </tbody>
    </table>
    ${buildSignatureBlockHtml(settings)}
  `;

  const safeName = (result.nama_siswa || 'Siswa').replace(/[^a-zA-Z0-9_-]/g, '_');
  downloadTextFile(
    `Laporan_${safeName}_${result.mapel.replace(/\s+/g, '_')}.doc`,
    wrapWordDoc(`Laporan Evaluasi ${result.nama_siswa}`, body),
    'application/msword;charset=utf-8'
  );
}
