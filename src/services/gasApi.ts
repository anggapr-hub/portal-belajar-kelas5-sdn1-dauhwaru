import {
  AppSettings,
  BankSoalRow,
  DataSiswaRow,
  GasingAnnotationArtifact,
  GasingStroke,
  GuruAdminDocItem,
  HasilGasingRow,
  HasilUjianRow,
  KisiKisiRow,
  MateriRow,
  PengaturanRow,
  PortalDatabase,
  SoalGasingRow,
} from '../types/portal';
import { FALLBACK_PORTAL_DATA } from '../data/fallbackData';
import { resolveDriveImageUrl } from '../utils/helpers';

export const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbw94XRqYt8N68WVgb9KB4WTu2o8tB2J53VCK7K_TqSmSkHWHrdHs14AyrG4-bkBuZhZ/exec';

const GAS_URL_STORAGE_KEY = 'sdn1_dauhwaru_gas_url_v3';

export function getGasUrl(): string {
  try {
    localStorage.removeItem('sdn1_dauhwaru_gas_url_v2');
    const saved = localStorage.getItem(GAS_URL_STORAGE_KEY);
    if (saved && saved.trim().startsWith('https://')) {
      return saved.trim();
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_GAS_URL;
}

export function setCustomGasUrl(url: string): void {
  try {
    if (!url.trim() || url.trim() === DEFAULT_GAS_URL) {
      localStorage.removeItem(GAS_URL_STORAGE_KEY);
    } else {
      localStorage.setItem(GAS_URL_STORAGE_KEY, url.trim());
    }
  } catch {
    // ignore storage errors
  }
}

function toStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val);
}

function toNum(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeDataSiswa(rows: unknown[]): DataSiswaRow[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r: any) => ({
      no_absen: toStr(r?.no_absen ?? r?.nis_absen ?? r?.absen ?? r?.nis).trim(),
      nama_siswa: toStr(r?.nama_siswa ?? r?.nama_lengkap ?? r?.nama).trim(),
      jenis_kelamin: toStr(r?.jenis_kelamin ?? r?.jk).trim(),
      nisn: toStr(r?.nisn).trim(),
    }))
    .filter((s) => s.nama_siswa !== '');
}

function normalizeMateri(rows: unknown[]): MateriRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((r: any) => ({
    id_materi: toStr(r?.id_materi),
    mapel: toStr(r?.mapel),
    judul: toStr(r?.judul),
    ringkasan: toStr(r?.ringkasan),
    isi_materi: toStr(r?.isi_materi),
    semester: toStr(r?.semester),
    link_materi: toStr(r?.link_materi),
  }));
}

function normalizeBankSoal(rows: unknown[]): BankSoalRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((r: any) => ({
    id_soal: toStr(r?.id_soal),
    jenis_tes: toStr(r?.jenis_tes).toUpperCase(),
    paket: toStr(r?.paket),
    mapel: toStr(r?.mapel),
    tipe_soal: toStr(r?.tipe_soal || 'PG').toUpperCase(),
    pertanyaan: toStr(r?.pertanyaan),
    opsi_a: toStr(r?.opsi_a),
    opsi_b: toStr(r?.opsi_b),
    opsi_c: toStr(r?.opsi_c),
    opsi_d: toStr(r?.opsi_d),
    kunci: toStr(r?.kunci),
    bobot: toNum(r?.bobot, 10),
    pembahasan: toStr(r?.pembahasan),
    token: toStr(r?.token),
  }));
}

const DELETED_HASIL_STORAGE_KEY = 'sdn1_dauhwaru_deleted_hasil_v1';
const KOREKSI_OVERRIDE_STORAGE_KEY = 'sdn1_dauhwaru_koreksi_overrides_v1';

export function getHasilRowKey(r: Pick<HasilUjianRow, 'timestamp' | 'nama_siswa' | 'no_absen' | 'jenis_tes' | 'mapel' | 'paket'>): string {
  return [
    String(r.timestamp || '').trim(),
    String(r.nama_siswa || '').trim(),
    String(r.no_absen || '').trim(),
    String(r.jenis_tes || '').trim(),
    String(r.mapel || '').trim(),
    String(r.paket || '').trim(),
  ].join('|');
}

export function getDeletedHasilKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_HASIL_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markHasilRowsDeleted(rows: HasilUjianRow[]): void {
  try {
    const current = getDeletedHasilKeys();
    rows.forEach((r) => current.add(getHasilRowKey(r)));
    localStorage.setItem(DELETED_HASIL_STORAGE_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // ignore storage errors
  }
}

function getKoreksiOverrides(): Record<string, HasilUjianRow> {
  try {
    const raw = localStorage.getItem(KOREKSI_OVERRIDE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveKoreksiOverride(row: HasilUjianRow): void {
  try {
    const map = getKoreksiOverrides();
    map[getHasilRowKey(row)] = row;
    localStorage.setItem(KOREKSI_OVERRIDE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function normalizeHasilUjian(rows: unknown[]): HasilUjianRow[] {
  if (!Array.isArray(rows)) return [];
  const deletedKeys = getDeletedHasilKeys();
  const overrides = getKoreksiOverrides();
  return rows
    .map((r: any) => {
      const normalized: HasilUjianRow = {
        timestamp: toStr(r?.timestamp),
        nama_siswa: toStr(r?.nama_siswa ?? r?.nama),
        no_absen: toStr(r?.no_absen ?? r?.absen),
        tanggal_lahir: toStr(r?.tanggal_lahir),
        jenis_tes: toStr(r?.jenis_tes ?? r?.jenis).toUpperCase(),
        paket: toStr(r?.paket),
        mapel: toStr(r?.mapel),
        skor: toNum(r?.skor, 0),
        status: toStr(r?.status),
        pelanggaran: toNum(r?.pelanggaran, 0),
        detail_jawaban:
          typeof r?.detail_jawaban === 'string'
            ? r.detail_jawaban
            : r?.detail_jawaban
              ? JSON.stringify(r.detail_jawaban)
              : '',
        skor_otomatis: toNum(r?.skor_otomatis, 0),
        skor_uraian: toNum(r?.skor_uraian, 0),
        catatan_guru: toStr(r?.catatan_guru),
      };
      const override = overrides[getHasilRowKey(normalized)];
      return override ? { ...normalized, ...override } : normalized;
    })
    .filter((row) => !deletedKeys.has(getHasilRowKey(row)));
}

function normalizeKisiKisi(rows: unknown[]): KisiKisiRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((r: any) => ({
    id_kisi: toStr(r?.id_kisi),
    mapel: toStr(r?.mapel),
    jenis_tes: toStr(r?.jenis_tes),
    paket: toStr(r?.paket),
    cp_tp: toStr(r?.cp_tp),
    materi_pokok: toStr(r?.materi_pokok),
    indikator: toStr(r?.indikator),
    bentuk_soal: toStr(r?.bentuk_soal),
    nomor_soal: toStr(r?.nomor_soal),
  }));
}

function normalizePengaturan(rows: unknown[]): PengaturanRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((r: any) => ({
    kunci_pengaturan: toStr(r?.kunci_pengaturan),
    nilai: toStr(r?.nilai),
  }));
}

export const SOAL_GASING_STORAGE_KEY = 'sdn1_dauhwaru_soal_gasing_v1';
const SOAL_GASING_OVERRIDES_KEY = 'sdn1_dauhwaru_soal_gasing_overrides_v1';
const SOAL_GASING_DELETED_KEY = 'sdn1_dauhwaru_soal_gasing_deleted_v1';
const SOAL_GASING_SYNCED_TTL_MS = 30 * 60 * 1000;
const SOAL_GASING_UNSYNCED_TTL_MS = 24 * 60 * 60 * 1000;

export function isSoalGasingActive(status: unknown): boolean {
  const s = String(status ?? '').trim().toUpperCase();
  if (!s) return true;
  if (
    s === 'NONAKTIF' ||
    s === 'NON-AKTIF' ||
    s === 'NON AKTIF' ||
    s === 'TIDAK AKTIF' ||
    s === 'INACTIVE' ||
    s === 'FALSE' ||
    s === 'NO' ||
    s === 'TIDAK' ||
    s === '0' ||
    s === 'OFF' ||
    s === 'ARSIP' ||
    s === 'SEMBUNYI'
  ) {
    return false;
  }
  return (
    s === 'AKTIF' ||
    s === 'ACTIVE' ||
    s === 'TRUE' ||
    s === 'YA' ||
    s === 'YES' ||
    s === '1' ||
    s === 'ON' ||
    s === 'TAMPIL' ||
    s.includes('AKTIF')
  );
}

function normSoalId(id: string): string {
  return String(id || '').trim().toLowerCase();
}

function normSoalTitle(title: string): string {
  return String(title || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeSoalGasingRow(r: any, idx = 0): SoalGasingRow | null {
  if (!r || typeof r !== 'object') return null;
  const idSoal = toStr(
    r?.id_soal ?? r?.id ?? r?.ID_Soal ?? r?.ID ?? r?.kode_soal
  ).trim();
  const judulLatihan = toStr(
    r?.judul_latihan ??
      r?.judul_soal ??
      r?.judul ??
      r?.Judul_Latihan ??
      r?.Judul ??
      r?.title
  ).trim();
  const pertanyaan = toStr(
    r?.pertanyaan ??
      r?.soal ??
      r?.isi_soal ??
      r?.instruksi ??
      r?.Pertanyaan ??
      r?.question
  ).trim();

  if (!idSoal && !judulLatihan && !pertanyaan) return null;

  const rawStatus = toStr(
    r?.status_aktif ?? r?.status ?? r?.Status_Aktif ?? r?.Status ?? r?.aktif
  ).trim();

  return {
    id_soal: idSoal || `GASING-${String(idx + 1).padStart(2, '0')}`,
    judul_latihan: judulLatihan,
    pertanyaan,
    gambar_soal: toStr(
      r?.gambar_soal ?? r?.gambar ?? r?.url_gambar ?? r?.image_url
    ).trim(),
    bobot: toNum(r?.bobot ?? r?.Bobot ?? r?.skor_maks ?? r?.poin, 100),
    status_aktif: rawStatus ? (isSoalGasingActive(rawStatus) ? 'AKTIF' : 'NONAKTIF') : 'AKTIF',
  };
}

function normalizeSoalGasing(rows: unknown[]): SoalGasingRow[] {
  if (!Array.isArray(rows)) return [];
  const out: SoalGasingRow[] = [];
  rows.forEach((r, idx) => {
    const normalized = normalizeSoalGasingRow(r, idx);
    if (normalized) out.push(normalized);
  });
  return out;
}

export function loadLocalSoalGasing(): SoalGasingRow[] {
  try {
    const raw = localStorage.getItem(SOAL_GASING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return normalizeSoalGasing(parsed);
  } catch {
    return [];
  }
}

function getDeletedSoalGasingIds(): Set<string> {
  try {
    const raw = localStorage.getItem(SOAL_GASING_DELETED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map((x) => normSoalId(String(x)))) : new Set();
  } catch {
    return new Set();
  }
}

function setDeletedSoalGasingIds(ids: Set<string>): void {
  try {
    localStorage.setItem(SOAL_GASING_DELETED_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage errors
  }
}

interface SoalGasingOverrideEntry {
  item: SoalGasingRow;
  updatedAt: number;
  savedToServer?: boolean;
  originalId?: string;
}

function getSoalGasingOverrides(): Record<string, SoalGasingOverrideEntry> {
  try {
    const raw = localStorage.getItem(SOAL_GASING_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function setSoalGasingOverrides(map: Record<string, SoalGasingOverrideEntry>): void {
  try {
    localStorage.setItem(SOAL_GASING_OVERRIDES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function saveSoalGasingLocalState(
  nextList: SoalGasingRow[],
  touchedItem?: SoalGasingRow,
  options?: { savedToServer?: boolean; originalId?: string }
): void {
  try {
    localStorage.setItem(SOAL_GASING_STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // ignore storage errors
  }

  if (touchedItem) {
    const idKey = normSoalId(touchedItem.id_soal);
    const origKey = normSoalId(options?.originalId || '');
    if (origKey && idKey && origKey !== idKey) {
      const deleted = getDeletedSoalGasingIds();
      deleted.add(origKey);
      setDeletedSoalGasingIds(deleted);

      const overrides = getSoalGasingOverrides();
      if (overrides[origKey]) {
        delete overrides[origKey];
        setSoalGasingOverrides(overrides);
      }
    }

    if (idKey) {
      const deleted = getDeletedSoalGasingIds();
      if (deleted.has(idKey)) {
        deleted.delete(idKey);
        setDeletedSoalGasingIds(deleted);
      }
      const overrides = getSoalGasingOverrides();
      const prevEntry = overrides[idKey];
      overrides[idKey] = {
        item: touchedItem,
        updatedAt: Date.now(),
        savedToServer:
          options?.savedToServer !== undefined
            ? options.savedToServer
            : prevEntry?.savedToServer ?? false,
        originalId: options?.originalId || prevEntry?.originalId,
      };
      setSoalGasingOverrides(overrides);
    }
  }
}

export function markSoalGasingDeletedLocal(
  idSoal: string,
  nextList: SoalGasingRow[]
): void {
  const idKey = normSoalId(idSoal);
  try {
    localStorage.setItem(SOAL_GASING_STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // ignore storage errors
  }

  if (idKey) {
    const deleted = getDeletedSoalGasingIds();
    deleted.add(idKey);
    setDeletedSoalGasingIds(deleted);

    const overrides = getSoalGasingOverrides();
    if (overrides[idKey]) {
      delete overrides[idKey];
      setSoalGasingOverrides(overrides);
    }
  }
}

export function clearSoalGasingLocalState(): void {
  try {
    localStorage.removeItem(SOAL_GASING_STORAGE_KEY);
    localStorage.removeItem(SOAL_GASING_OVERRIDES_KEY);
    localStorage.removeItem(SOAL_GASING_DELETED_KEY);
  } catch {
    // ignore storage errors
  }
}

function soalMatchesServer(a: SoalGasingRow, b: SoalGasingRow): boolean {
  return (
    normSoalId(a.id_soal) === normSoalId(b.id_soal) &&
    normSoalTitle(a.judul_latihan) === normSoalTitle(b.judul_latihan) &&
    a.pertanyaan.trim() === b.pertanyaan.trim() &&
    Number(a.bobot) === Number(b.bobot) &&
    a.status_aktif.toUpperCase() === b.status_aktif.toUpperCase()
  );
}

export function mergeSoalGasingLists(
  serverRows: SoalGasingRow[],
  localRows: SoalGasingRow[] = loadLocalSoalGasing()
): SoalGasingRow[] {
  const deletedIds = getDeletedSoalGasingIds();
  const overrides = getSoalGasingOverrides();
  const now = Date.now();
  let overridesDirty = false;

  const filteredServer = (Array.isArray(serverRows) ? serverRows : []).filter(
    (s) => !deletedIds.has(normSoalId(s.id_soal))
  );

  // Clean deletedIds that the server has already dropped
  if (Array.isArray(serverRows) && serverRows.length > 0 && deletedIds.size > 0) {
    const serverIdSet = new Set(serverRows.map((s) => normSoalId(s.id_soal)));
    let deletedDirty = false;
    deletedIds.forEach((delId) => {
      if (!serverIdSet.has(delId)) {
        deletedIds.delete(delId);
        deletedDirty = true;
      }
    });
    if (deletedDirty) {
      setDeletedSoalGasingIds(deletedIds);
    }
  }

  const merged: SoalGasingRow[] = [];
  const seenIds = new Set<string>();
  const seenTitleQuestions = new Set<string>();

  const makeTitleQuestionKey = (s: SoalGasingRow): string => {
    const t = normSoalTitle(s.judul_latihan);
    const q = String(s.pertanyaan || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return t && q ? `${t}::${q}` : '';
  };

  for (const srv of filteredServer) {
    const idKey = normSoalId(srv.id_soal);
    const override = overrides[idKey];

    let resolved = srv;
    if (override) {
      const ttl =
        override.savedToServer === false
          ? SOAL_GASING_UNSYNCED_TTL_MS
          : SOAL_GASING_SYNCED_TTL_MS;
      const isFresh = now - override.updatedAt < ttl;
      if (soalMatchesServer(srv, override.item)) {
        delete overrides[idKey];
        overridesDirty = true;
      } else if (isFresh) {
        resolved = override.item;
      }
    }

    if (idKey && seenIds.has(idKey)) continue;
    if (idKey) seenIds.add(idKey);
    const tqKey = makeTitleQuestionKey(resolved);
    if (tqKey) seenTitleQuestions.add(tqKey);
    merged.push(resolved);
  }

  for (const loc of localRows) {
    const idKey = normSoalId(loc.id_soal);
    if (idKey && deletedIds.has(idKey)) continue;

    const matchedById = Boolean(idKey && seenIds.has(idKey));
    const tqKey = makeTitleQuestionKey(loc);
    const matchedByTitleAndQuestion = Boolean(tqKey && seenTitleQuestions.has(tqKey));
    if (matchedById || matchedByTitleAndQuestion) continue;

    if (idKey) seenIds.add(idKey);
    if (tqKey) seenTitleQuestions.add(tqKey);
    merged.push(loc);
  }

  if (overridesDirty) {
    setSoalGasingOverrides(overrides);
  }

  return merged;
}

const GASING_KOREKSI_STORAGE_KEY = 'sdn1_dauhwaru_gasing_koreksi_v1';
const GASING_IDB_NAME = 'sdn1_dauhwaru_media_db';
const GASING_IDB_STORE = 'gasing_annotations';

export interface SavedGasingCorrectionEntry {
  skor: number | string;
  catatan_guru: string;
  status: string;
  link_foto_koreksi?: string;
  tgl_diperiksa?: string;
  compositeDataUrl?: string;
  overlayDataUrl?: string;
  strokes?: GasingStroke[];
  updatedAt?: string;
}

function normGasingTs(ts: string): string {
  return String(ts || '')
    .trim()
    .replace(/\.\d+Z?$/, '')
    .replace(/Z$/, '')
    .slice(0, 19);
}

export function getGasingRowKey(
  r: Pick<HasilGasingRow, 'timestamp' | 'nama_siswa' | 'no_absen' | 'id_soal'>
): string {
  return [
    normGasingTs(r.timestamp),
    String(r.nama_siswa || '').trim().toLowerCase(),
    String(r.id_soal || '').trim(),
  ].join('|');
}

export function getGasingFallbackKey(
  r: Pick<HasilGasingRow, 'nama_siswa' | 'no_absen' | 'id_soal'>
): string {
  return [
    String(r.nama_siswa || '').trim().toLowerCase(),
    String(r.no_absen || '').trim(),
    String(r.id_soal || '').trim(),
  ].join('||');
}

function getGasingKoreksiMap(): Record<string, SavedGasingCorrectionEntry> {
  try {
    const raw = localStorage.getItem(GASING_KOREKSI_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getSavedGasingAnnotation(
  row: Pick<HasilGasingRow, 'timestamp' | 'nama_siswa' | 'no_absen' | 'id_soal'>
): SavedGasingCorrectionEntry | null {
  const map = getGasingKoreksiMap();
  return map[getGasingRowKey(row)] || map[getGasingFallbackKey(row)] || null;
}

function openGasingIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(GASING_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(GASING_IDB_STORE)) {
          db.createObjectStore(GASING_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveGasingEntryToIdb(key: string, entry: SavedGasingCorrectionEntry): Promise<void> {
  const db = await openGasingIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(GASING_IDB_STORE, 'readwrite');
      tx.objectStore(GASING_IDB_STORE).put(entry, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadAllGasingAnnotationsFromIdb(): Promise<
  Record<string, SavedGasingCorrectionEntry>
> {
  const db = await openGasingIdb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(GASING_IDB_STORE, 'readonly');
      const store = tx.objectStore(GASING_IDB_STORE);
      const result: Record<string, SavedGasingCorrectionEntry> = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          result[String(cursor.key)] = cursor.value as SavedGasingCorrectionEntry;
          cursor.continue();
        } else {
          db.close();
          resolve(result);
        }
      };
      cursorReq.onerror = () => {
        db.close();
        resolve({});
      };
    } catch {
      db.close();
      resolve({});
    }
  });
}

export function saveGasingCorrectionLocal(
  row: HasilGasingRow,
  artifact?: GasingAnnotationArtifact
): void {
  const primaryKey = getGasingRowKey(row);
  const existing = getSavedGasingAnnotation(row);
  const fullEntry: SavedGasingCorrectionEntry = {
    skor: row.skor,
    catatan_guru: row.catatan_guru,
    status: row.status,
    link_foto_koreksi: row.link_foto_koreksi || existing?.link_foto_koreksi,
    tgl_diperiksa: row.tgl_diperiksa || existing?.tgl_diperiksa,
    compositeDataUrl:
      artifact !== undefined ? artifact.compositeDataUrl : existing?.compositeDataUrl,
    overlayDataUrl:
      artifact !== undefined ? artifact.overlayDataUrl : existing?.overlayDataUrl,
    strokes: artifact !== undefined ? artifact.strokes : existing?.strokes,
    updatedAt: new Date().toISOString(),
  };

  // Persist full-resolution composite + strokes to IndexedDB (no 5MB localStorage limit)
  void saveGasingEntryToIdb(primaryKey, fullEntry);

  // Also persist to localStorage (strip large composite only if quota exceeded)
  try {
    const map = getGasingKoreksiMap();
    map[primaryKey] = fullEntry;
    localStorage.setItem(GASING_KOREKSI_STORAGE_KEY, JSON.stringify(map));
  } catch {
    try {
      const map = getGasingKoreksiMap();
      // Keep overlay & strokes lightweight if quota is tight
      Object.keys(map).forEach((k) => {
        if (k !== primaryKey && map[k]?.compositeDataUrl) {
          map[k] = { ...map[k], compositeDataUrl: undefined };
        }
      });
      map[primaryKey] = fullEntry;
      localStorage.setItem(GASING_KOREKSI_STORAGE_KEY, JSON.stringify(map));
    } catch {
      try {
        const map = getGasingKoreksiMap();
        map[primaryKey] = {
          ...fullEntry,
          compositeDataUrl: undefined,
        };
        localStorage.setItem(GASING_KOREKSI_STORAGE_KEY, JSON.stringify(map));
      } catch {
        // ignore final storage error
      }
    }
  }
}

function normalizeHasilGasing(rows: unknown[]): HasilGasingRow[] {
  if (!Array.isArray(rows)) return [];
  const savedMap = getGasingKoreksiMap();
  return rows.map((r: any) => {
    const rawKoreksiLink = toStr(r?.link_foto_koreksi).trim();
    const rawTglDiperiksa = toStr(r?.tgl_diperiksa).trim();
    const resolvedKoreksiImg = rawKoreksiLink ? resolveDriveImageUrl(rawKoreksiLink) : undefined;
    const normalized: HasilGasingRow = {
      timestamp: toStr(r?.timestamp),
      nama_siswa: toStr(r?.nama_siswa),
      no_absen: toStr(r?.no_absen),
      tanggal_lahir: toStr(r?.tanggal_lahir),
      id_soal: toStr(r?.id_soal),
      link_foto_kerja: toStr(r?.link_foto_kerja),
      skor: r?.skor === '' || r?.skor === null || r?.skor === undefined ? '' : toNum(r?.skor, 0),
      catatan_guru: toStr(r?.catatan_guru),
      status: toStr(r?.status || 'Menunggu Koreksi'),
      link_foto_koreksi: rawKoreksiLink || undefined,
      tgl_diperiksa: rawTglDiperiksa || undefined,
      annotated_composite_url: resolvedKoreksiImg,
    };
    const saved =
      savedMap[getGasingRowKey(normalized)] || savedMap[getGasingFallbackKey(normalized)];
    if (saved) {
      const mergedKoreksiLink = normalized.link_foto_koreksi || saved.link_foto_koreksi;
      const mergedTglDiperiksa = normalized.tgl_diperiksa || saved.tgl_diperiksa;
      return {
        ...normalized,
        skor: normalized.skor !== '' ? normalized.skor : saved.skor,
        catatan_guru: normalized.catatan_guru || saved.catatan_guru,
        status:
          normalized.status && !normalized.status.toLowerCase().includes('menunggu')
            ? normalized.status
            : saved.status || normalized.status,
        link_foto_koreksi: mergedKoreksiLink || undefined,
        tgl_diperiksa: mergedTglDiperiksa || undefined,
        annotated_composite_url:
          saved.compositeDataUrl ||
          normalized.annotated_composite_url ||
          (mergedKoreksiLink ? resolveDriveImageUrl(mergedKoreksiLink) : undefined),
        annotated_overlay_url: saved.overlayDataUrl || undefined,
      };
    }
    return normalized;
  });
}

function normalizeAdministrasiGuru(rows: unknown[]): GuruAdminDocItem[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r: any, idx: number) => ({
      id: toStr(r?.ID ?? r?.id ?? r?.id_dokumen).trim() || `adm-sheet-${idx + 1}`,
      judul: toStr(r?.Judul_Dokumen ?? r?.judul_dokumen ?? r?.judul).trim(),
      tahun_pelajaran:
        toStr(r?.Tahun_Pelajaran ?? r?.tahun_pelajaran ?? r?.tahunPelajaran).trim() || '2026/2027',
      semester: toStr(r?.Semester ?? r?.semester).trim() || 'Semester 1',
      kategori: toStr(r?.Kategori ?? r?.kategori).trim() || 'Lainnya',
      url_drive: toStr(r?.URL_Drive ?? r?.url_drive ?? r?.url).trim(),
      catatan: toStr(r?.Catatan ?? r?.catatan).trim(),
      updated_at:
        toStr(r?.Tanggal ?? r?.tanggal ?? r?.updated_at).trim() || new Date().toISOString(),
    }))
    .filter((item) => item.judul !== '' && item.url_drive !== '')
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

const ADMIN_DOCS_SERVER_SYNCED_KEY = 'sdn1_dauhwaru_admin_docs_synced_v1';

export async function fetchAllPortalData(): Promise<{
  data: PortalDatabase;
  isLive: boolean;
  errorMessage?: string;
}> {
  const url = getGasUrl();
  try {
    const separator = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${separator}action=getAll&t=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow',
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const json = await res.json();
    // Accept either { status: 'ok', data: { ... } } or direct { Materi: [...], ... }
    const payload = json?.data && typeof json.data === 'object' ? json.data : json;

    if (!payload || typeof payload !== 'object') {
      throw new Error('Format respons Spreadsheet tidak valid');
    }

    const rawAdmin =
      payload.Administrasi_Guru ?? payload.AdministrasiGuru ?? payload.administrasi_guru;
    const hasServerAdminTab = Array.isArray(rawAdmin);
    let resolvedAdminDocs: GuruAdminDocItem[] = loadGuruAdminDocs();

    if (hasServerAdminTab) {
      const serverDocs = normalizeAdministrasiGuru(rawAdmin);
      let previouslySynced = false;
      try {
        previouslySynced = localStorage.getItem(ADMIN_DOCS_SERVER_SYNCED_KEY) === 'true';
      } catch {
        previouslySynced = false;
      }

      if (serverDocs.length > 0 || previouslySynced) {
        resolvedAdminDocs = serverDocs;
        saveGuruAdminDocs(serverDocs);
        try {
          localStorage.setItem(ADMIN_DOCS_SERVER_SYNCED_KEY, 'true');
        } catch {
          // ignore storage errors
        }
      }
    }

    const rawSoalGasing =
      payload.SoalGasing ??
      payload.soal_gasing ??
      payload.Soal_Gasing ??
      payload.SOAL_GASING ??
      payload.soalGasing ??
      payload.gasing_soal ??
      json?.soal_gasing ??
      json?.SoalGasing ??
      [];
    const serverSoalGasing = normalizeSoalGasing(rawSoalGasing);
    const mergedSoalGasing = mergeSoalGasingLists(serverSoalGasing, loadLocalSoalGasing());
    if (mergedSoalGasing.length > 0) {
      saveSoalGasingLocalState(mergedSoalGasing);
    }

    // IMPORTANT: Keep actual spreadsheet arrays even if empty — NEVER overwrite live data with dummy data
    const liveData: PortalDatabase = {
      DataSiswa: normalizeDataSiswa(
        payload.Data_Siswa ?? payload.DataSiswa ?? payload.data_siswa ?? []
      ),
      Materi: normalizeMateri(payload.Materi ?? payload.materi ?? []),
      BankSoal: normalizeBankSoal(payload.BankSoal ?? payload.soal ?? []),
      HasilUjian: normalizeHasilUjian(payload.HasilUjian ?? payload.hasil ?? []),
      KisiKisi: normalizeKisiKisi(payload.KisiKisi ?? payload.kisi_kisi ?? []),
      Pengaturan: normalizePengaturan(payload.Pengaturan ?? payload.pengaturan ?? []),
      SoalGasing: mergedSoalGasing,
      HasilGasing: normalizeHasilGasing(payload.HasilGasing ?? payload.hasil_gasing ?? []),
      AdministrasiGuru: resolvedAdminDocs,
    };

    return { data: liveData, isLive: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal terhubung ke Spreadsheet';
    const localSoalGasing = loadLocalSoalGasing();
    return {
      data: {
        ...structuredClone(FALLBACK_PORTAL_DATA),
        SoalGasing: mergeSoalGasingLists(FALLBACK_PORTAL_DATA.SoalGasing, localSoalGasing),
        AdministrasiGuru: loadGuruAdminDocs(),
      },
      isLive: false,
      errorMessage: message,
    };
  }
}

export async function postGasAction<T = any>(
  action: string,
  payload: Record<string, unknown> = {},
  isLiveMode = true
): Promise<{
  ok: boolean;
  data?: T;
  message?: string;
  url_drive?: string;
  URL_Drive?: string;
  url?: string;
  driveUrl?: string;
}> {
  if (!isLiveMode) {
    // Allow local preview simulation while warning user it's offline preview
    return { ok: true, message: 'Tersimpan sementara di mode pratinjau lokal.' };
  }

  const url = getGasUrl();
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({ action, ...payload }),
      redirect: 'follow',
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const text = await res.text();
    try {
      const parsed = JSON.parse(text);
      if (parsed?.status === 'error' || parsed?.ok === false) {
        return { ok: false, message: parsed?.message || 'Terjadi kesalahan pada server GAS.' };
      }
      const nested = parsed?.data && typeof parsed.data === 'object' ? parsed.data : {};
      const resolvedUrl =
        parsed?.url_drive ||
        parsed?.URL_Drive ||
        parsed?.url ||
        parsed?.driveUrl ||
        nested?.url_drive ||
        nested?.URL_Drive ||
        nested?.url ||
        nested?.driveUrl ||
        undefined;
      return {
        ok: true,
        data: parsed,
        message: parsed?.message,
        url_drive: resolvedUrl,
        URL_Drive: parsed?.URL_Drive || nested?.URL_Drive,
        url: parsed?.url || nested?.url,
        driveUrl: parsed?.driveUrl || nested?.driveUrl,
      };
    } catch {
      if (/<!doctype|<html|<title>|script\s+error|exception:/i.test(text)) {
        return {
          ok: false,
          message:
            'Respons Google Apps Script tidak valid (halaman HTML/error). Pastikan Web App sudah di-deploy ulang dengan akses publik.',
        };
      }
      return { ok: true };
    }
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gagal mengirim data ke Google Apps Script.',
    };
  }
}

const SIGNATORY_STORAGE_KEY = 'sdn1_dauhwaru_signatories_v1';

export interface SavedSignatoryBackup {
  nama_kepsek: string;
  nip_kepsek: string;
  nama_guru: string;
  nip_guru: string;
  updatedAt?: string;
  savedToServer?: boolean;
}

export function getSavedSignatoriesLocal(): SavedSignatoryBackup | null {
  try {
    const raw = localStorage.getItem(SIGNATORY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      nama_kepsek: toStr(parsed.nama_kepsek),
      nip_kepsek: toStr(parsed.nip_kepsek),
      nama_guru: toStr(parsed.nama_guru),
      nip_guru: toStr(parsed.nip_guru),
      updatedAt: parsed.updatedAt ? toStr(parsed.updatedAt) : undefined,
      savedToServer: Boolean(parsed.savedToServer),
    };
  } catch {
    return null;
  }
}

export function saveSignatoriesLocal(patch: Partial<SavedSignatoryBackup>): SavedSignatoryBackup {
  const existing = getSavedSignatoriesLocal();
  const next: SavedSignatoryBackup = {
    nama_kepsek: patch.nama_kepsek !== undefined ? patch.nama_kepsek : existing?.nama_kepsek || '',
    nip_kepsek: patch.nip_kepsek !== undefined ? patch.nip_kepsek : existing?.nip_kepsek || '',
    nama_guru: patch.nama_guru !== undefined ? patch.nama_guru : existing?.nama_guru || '',
    nip_guru: patch.nip_guru !== undefined ? patch.nip_guru : existing?.nip_guru || '',
    updatedAt: new Date().toISOString(),
    savedToServer:
      patch.savedToServer !== undefined ? patch.savedToServer : existing?.savedToServer ?? false,
  };
  try {
    localStorage.setItem(SIGNATORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function extractSettings(rows: PengaturanRow[]): AppSettings {
  const map = new Map<string, string>();
  for (const row of rows) {
    if (row.kunci_pengaturan) {
      map.set(row.kunci_pengaturan.trim(), String(row.nilai ?? '').trim());
    }
  }

  const localSig = getSavedSignatoriesLocal();
  const serverNamaKepsek = map.get('nama_kepsek') || '';
  const serverNipKepsek = map.get('nip_kepsek') || '';
  const serverNamaGuru = map.get('nama_guru') || '';
  const serverNipGuru = map.get('nip_guru') || '';

  return {
    pin_guru: map.get('pin_guru') || '123456',
    akses_kunci_siswa: (map.get('akses_kunci_siswa') ?? 'true').toLowerCase() !== 'false',
    mode_keamanan_ketat: (map.get('mode_keamanan_ketat') ?? 'false').toLowerCase() === 'true',
    kktp: Number(map.get('kktp') || 75) || 75,
    token_evaluasi: map.get('token_evaluasi') || '',
    token_gasing: map.get('token_gasing') || '',
    nama_kepsek: serverNamaKepsek || localSig?.nama_kepsek || '',
    nip_kepsek: serverNipKepsek || localSig?.nip_kepsek || '',
    nama_guru:
      serverNamaGuru ||
      localSig?.nama_guru ||
      'I Gusti Ngurah Putu Angga Prawita, S.Pd.',
    nip_guru: serverNipGuru || localSig?.nip_guru || '',
  };
}

export function settingsToRows(settings: AppSettings): PengaturanRow[] {
  return [
    { kunci_pengaturan: 'pin_guru', nilai: settings.pin_guru },
    { kunci_pengaturan: 'akses_kunci_siswa', nilai: String(settings.akses_kunci_siswa) },
    { kunci_pengaturan: 'mode_keamanan_ketat', nilai: String(settings.mode_keamanan_ketat) },
    { kunci_pengaturan: 'kktp', nilai: String(settings.kktp) },
    { kunci_pengaturan: 'token_evaluasi', nilai: settings.token_evaluasi },
    { kunci_pengaturan: 'token_gasing', nilai: settings.token_gasing },
    { kunci_pengaturan: 'nama_kepsek', nilai: settings.nama_kepsek },
    { kunci_pengaturan: 'nip_kepsek', nilai: settings.nip_kepsek },
    { kunci_pengaturan: 'nama_guru', nilai: settings.nama_guru },
    { kunci_pengaturan: 'nip_guru', nilai: settings.nip_guru },
  ];
}

const GURU_ADMIN_DOCS_STORAGE_KEY = 'sdn1_dauhwaru_admin_docs_v1';

export function sanitizeDriveDocUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (/^(drive|docs|sheets|slides)\.google\.com\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function loadGuruAdminDocs(): import('../types/portal').GuruAdminDocItem[] {
  try {
    const raw = localStorage.getItem(GURU_ADMIN_DOCS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object' && toStr(item.judul) && toStr(item.url_drive))
      .map((item) => ({
        id: toStr(item.id) || `doc-${Date.now()}`,
        judul: toStr(item.judul),
        tahun_pelajaran: toStr(item.tahun_pelajaran).trim() || '2026/2027',
        semester: toStr(item.semester).trim() || 'Semester 1',
        kategori: toStr(item.kategori) || 'Lainnya',
        url_drive: toStr(item.url_drive),
        catatan: toStr(item.catatan),
        updated_at: toStr(item.updated_at) || new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

export function saveGuruAdminDocs(docs: import('../types/portal').GuruAdminDocItem[]): void {
  try {
    localStorage.setItem(GURU_ADMIN_DOCS_STORAGE_KEY, JSON.stringify(docs));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * PIN default awal khusus untuk akses "Administrasi Guru"
 * (terpisah dari PIN Penilaian Siswa / Panel Guru pada sheet Pengaturan).
 */
export const DEFAULT_ADMIN_DOCS_PIN = '654321';
const ADMIN_DOCS_PIN_STORAGE_KEY = 'sdn1_dauhwaru_admin_docs_pin_v1';

export function getAdminDocsPin(): string {
  try {
    const saved = localStorage.getItem(ADMIN_DOCS_PIN_STORAGE_KEY);
    if (saved && saved.trim().length >= 4) {
      return saved.trim();
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_ADMIN_DOCS_PIN;
}

export function saveAdminDocsPin(nextPin: string): void {
  try {
    localStorage.setItem(ADMIN_DOCS_PIN_STORAGE_KEY, nextPin.trim());
  } catch {
    // ignore storage errors
  }
}
