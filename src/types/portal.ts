export type JenisTes = 'UH' | 'STS' | 'SAS' | 'SAT';

export type TipeSoal = 'PG' | 'PGK' | 'PGK_BS' | 'URAIAN' | 'TERBUKA';

export interface MateriRow {
  id_materi: string;
  mapel: string;
  judul: string;
  ringkasan: string;
  isi_materi: string;
  semester: string;
  link_materi: string;
}

export interface BankSoalRow {
  id_soal: string;
  jenis_tes: string;
  paket: string;
  mapel: string;
  tipe_soal: string;
  pertanyaan: string;
  opsi_a: string;
  opsi_b: string;
  opsi_c: string;
  opsi_d: string;
  kunci: string;
  bobot: number;
  pembahasan: string;
  token: string;
}

export interface DetailJawabanItem {
  id_soal: string;
  nomor?: number;
  tipe_soal: string;
  pertanyaan: string;
  jawaban_siswa: string;
  kunci: string;
  bobot: number;
  skor_didapat: number;
  is_correct: boolean | null; // null when waiting for manual essay grading
  pembahasan?: string;
  catatan_butir?: string;
  opsi_map?: Record<string, string>; // maps displayed label or original key
}

export interface ParsedDetailJawaban {
  nisn: string;
  items: DetailJawabanItem[];
}

export interface HasilUjianRow {
  timestamp: string;
  nama_siswa: string;
  no_absen: string;
  tanggal_lahir: string;
  jenis_tes: string;
  paket: string;
  mapel: string;
  skor: number;
  status: string;
  pelanggaran: number;
  detail_jawaban: string; // JSON stringified DetailJawabanItem[] or { nisn, items }
  skor_otomatis: number;
  skor_uraian: number;
  catatan_guru: string;
}

export interface KisiKisiRow {
  id_kisi: string;
  mapel: string;
  jenis_tes: string;
  paket: string;
  cp_tp: string;
  materi_pokok: string;
  indikator: string;
  bentuk_soal: string;
  nomor_soal: string;
}

export interface PengaturanRow {
  kunci_pengaturan: string;
  nilai: string;
}

export interface AppSettings {
  pin_guru: string;
  akses_kunci_siswa: boolean;
  mode_keamanan_ketat: boolean;
  kktp: number;
  token_evaluasi: string;
  token_gasing: string;
  nama_kepsek: string;
  nip_kepsek: string;
  nama_guru: string;
  nip_guru: string;
}

export interface SoalGasingRow {
  id_soal: string;
  judul_latihan: string;
  pertanyaan: string;
  gambar_soal: string;
  bobot: number;
  status_aktif: string;
}

export interface GasingStrokePoint {
  x: number;
  y: number;
}

export interface GasingStroke {
  tool: 'pen' | 'eraser' | 'text';
  color: string;
  size: number;
  points: GasingStrokePoint[];
  text?: string;
}

export interface GasingAnnotationArtifact {
  compositeDataUrl?: string;
  overlayDataUrl?: string;
  driveUploadDataUrl?: string;
  driveUploadMimeType?: string;
  strokes?: GasingStroke[];
  updatedAt?: string;
}

export interface HasilGasingRow {
  timestamp: string;
  nama_siswa: string;
  no_absen: string;
  tanggal_lahir: string;
  id_soal: string;
  link_foto_kerja: string;
  skor: number | string;
  catatan_guru: string;
  status: string;
  link_foto_koreksi?: string;
  tgl_diperiksa?: string;
  annotated_composite_url?: string;
  annotated_overlay_url?: string;
}

export interface DataSiswaRow {
  no_absen: string;
  nama_siswa: string;
  jenis_kelamin?: string;
  nisn?: string;
}

export interface PortalDatabase {
  DataSiswa: DataSiswaRow[];
  Materi: MateriRow[];
  BankSoal: BankSoalRow[];
  HasilUjian: HasilUjianRow[];
  KisiKisi: KisiKisiRow[];
  Pengaturan: PengaturanRow[];
  SoalGasing: SoalGasingRow[];
  HasilGasing: HasilGasingRow[];
  AdministrasiGuru: GuruAdminDocItem[];
}

export type ConnectionMode = 'loading' | 'live' | 'fallback';

export type ActiveView = 'welcome' | 'materi' | 'evaluasi' | 'gasing' | 'guru';

export interface StudentIdentity {
  nama_siswa: string;
  no_absen: string;
  nisn: string;
  tanggal: string;
  bulan: string;
  tahun: string;
}

export interface GuruAdminDocItem {
  id: string;
  judul: string;
  tahun_pelajaran?: string;
  semester?: string;
  kategori: string;
  url_drive: string;
  catatan: string;
  updated_at: string;
}
