import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eraser,
  ExternalLink,
  ImageOff,
  PenTool,
  RotateCcw,
  Save,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { GasingAnnotationArtifact, GasingStroke, HasilGasingRow, SoalGasingRow } from '../../types/portal';
import { formatTanggalIndo, formatTimestampIndo, resolveDriveImageUrl } from '../../utils/helpers';

type DrawTool = 'pen' | 'eraser' | 'text';
type ThicknessId = 'tipis' | 'sedang' | 'tebal';

interface Point {
  x: number;
  y: number;
}

interface GasingAnnotationModalProps {
  row: HasilGasingRow;
  soal?: SoalGasingRow;
  initialSkor: string;
  initialNote: string;
  initialStrokes?: GasingStroke[];
  onSyncDraft: (skor: string, note: string) => void;
  onSavePenilaian: (
    updated: HasilGasingRow,
    artifact?: GasingAnnotationArtifact
  ) => Promise<boolean>;
  onClose: () => void;
}

const PEN_COLORS = [
  { id: 'merah', label: 'Merah', hex: '#DC2626', swatchClass: 'bg-red-600' },
  { id: 'biru', label: 'Biru', hex: '#2563EB', swatchClass: 'bg-blue-600' },
  { id: 'hijau', label: 'Hijau', hex: '#16A34A', swatchClass: 'bg-green-600' },
  { id: 'kuning', label: 'Kuning', hex: '#EAB308', swatchClass: 'bg-yellow-500' },
] as const;

const THICKNESS_OPTIONS: { id: ThicknessId; label: string; penSize: number; eraserSize: number; dotSize: string }[] = [
  { id: 'tipis', label: 'Tipis', penSize: 4, eraserSize: 16, dotSize: 'w-2 h-2' },
  { id: 'sedang', label: 'Sedang', penSize: 8, eraserSize: 30, dotSize: 'w-3 h-3' },
  { id: 'tebal', label: 'Tebal', penSize: 15, eraserSize: 48, dotSize: 'w-4 h-4' },
];

const TEXT_STAMPS = ['✓ Benar', '✗ Perbaiki', 'Bagus!', 'Cek Hitungan'] as const;

function extractDriveFileId(rawUrl: string): string | null {
  const s = String(rawUrl || '').trim();
  const match =
    s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    s.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
    s.match(/drive\.google\.com\/uc\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/) ||
    s.match(/drive\.google\.com\/thumbnail\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/);
  return match && match[1] ? match[1] : null;
}

function loadCorsSafeImage(urls: string[]): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) {
        resolve(null);
        return;
      }
      const url = urls[idx++];
      if (!url) {
        tryNext();
        return;
      }
      const img = new Image();
      if (!url.startsWith('data:') && !url.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
        img.referrerPolicy = 'no-referrer';
      }
      const timer = window.setTimeout(() => {
        img.onload = null;
        img.onerror = null;
        tryNext();
      }, 4500);
      img.onload = () => {
        window.clearTimeout(timer);
        try {
          // Verify canvas pixel readability before accepting
          const testCanvas = document.createElement('canvas');
          testCanvas.width = 2;
          testCanvas.height = 2;
          const tctx = testCanvas.getContext('2d');
          if (tctx) {
            tctx.drawImage(img, 0, 0, 2, 2);
            testCanvas.toDataURL('image/png');
          }
          resolve(img);
        } catch {
          tryNext();
        }
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        tryNext();
      };
      img.src = url;
    };
    tryNext();
  });
}

function renderStrokesToContext(ctx: CanvasRenderingContext2D, strokes: GasingStroke[]) {
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();

    if (stroke.tool === 'text') {
      const p = stroke.points[0];
      const label = (stroke.text || '').trim();
      if (label) {
        const fontSize = Math.max(20, Math.round(stroke.size * 3.4));
        ctx.globalCompositeOperation = 'source-over';
        ctx.font = `700 ${fontSize}px Roboto, sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.24));
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.strokeText(label, p.x, p.y);
        ctx.fillStyle = stroke.color;
        ctx.fillText(label, p.x, p.y);
      }
      ctx.restore();
      continue;
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = stroke.size;

    if (stroke.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.fillStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
    }

    if (stroke.points.length === 1) {
      const p = stroke.points[0];
      ctx.beginPath();
      ctx.arc(p.x, p.y, stroke.size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        const prev = stroke.points[i - 1];
        const curr = stroke.points[i];
        const midX = (prev.x + curr.x) / 2;
        const midY = (prev.y + curr.y) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
      }
      const last = stroke.points[stroke.points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function GasingAnnotationModal({
  row,
  soal,
  initialSkor,
  initialNote,
  initialStrokes = [],
  onSyncDraft,
  onSavePenilaian,
  onClose,
}: GasingAnnotationModalProps) {
  const previewSrc = resolveDriveImageUrl(row.link_foto_kerja);
  const maxBobot = soal?.bobot || 100;

  const [tool, setTool] = useState<DrawTool>('pen');
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].hex);
  const [thickness, setThickness] = useState<ThicknessId>('sedang');
  const [annotationText, setAnnotationText] = useState<string>('✓ Benar');
  const [strokes, setStrokes] = useState<GasingStroke[]>(initialStrokes);

  const [skorVal, setSkorVal] = useState<string>(initialSkor);
  const [noteVal, setNoteVal] = useState<string>(initialNote);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{
    tone: 'emerald' | 'amber';
    text: string;
  } | null>(null);

  const [bgLoaded, setBgLoaded] = useState(false);
  const [bgFailed, setBgFailed] = useState(!previewSrc);
  const [canvasDims, setCanvasDims] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 900,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<GasingStroke | null>(null);
  const isDrawingRef = useRef<boolean>(false);

  const redrawCanvas = useCallback(
    (extraStroke?: GasingStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      renderStrokesToContext(ctx, strokes);
      if (extraStroke) {
        renderStrokesToContext(ctx, [extraStroke]);
      }
    },
    [strokes]
  );

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas, canvasDims]);

  const getScaledPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();

    const opt = THICKNESS_OPTIONS.find((t) => t.id === thickness) || THICKNESS_OPTIONS[1];
    const point = getScaledPoint(e);

    if (tool === 'text') {
      const label = annotationText.trim();
      if (!label) {
        setStatusFeedback({
          tone: 'amber',
          text: 'Ketik teks catatan terlebih dahulu sebelum mengetuk papan foto.',
        });
        return;
      }
      const textStroke: GasingStroke = {
        tool: 'text',
        color: penColor,
        size: opt.penSize,
        points: [point],
        text: label,
      };
      setStrokes((prev) => [...prev, textStroke]);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const stroke: GasingStroke = {
      tool,
      color: penColor,
      size: tool === 'eraser' ? opt.eraserSize : opt.penSize,
      points: [point],
    };
    activeStrokeRef.current = stroke;
    isDrawingRef.current = true;
    redrawCanvas(stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    e.preventDefault();
    const point = getScaledPoint(e);
    const pts = activeStrokeRef.current.points;
    const last = pts[pts.length - 1];
    if (last && Math.hypot(point.x - last.x, point.y - last.y) < 1.5) return;
    pts.push(point);
    redrawCanvas(activeStrokeRef.current);
  };

  const finishStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    if (e && e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const completed = activeStrokeRef.current;
    activeStrokeRef.current = null;
    isDrawingRef.current = false;
    setStrokes((prev) => [...prev, completed]);
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleReset = () => {
    setStrokes([]);
  };

  const handleDownloadPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsExporting(true);
    setStatusFeedback(null);

    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = canvas.width;
      exportCanvas.height = canvas.height;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak didukung browser.');

      // Build candidate URLs for CORS-safe pixel read
      const candidates: string[] = [];
      if (previewSrc) candidates.push(previewSrc);
      const driveId = extractDriveFileId(row.link_foto_kerja);
      if (driveId) {
        candidates.push(`https://lh3.googleusercontent.com/d/${driveId}=w1600`);
        candidates.push(`https://drive.google.com/thumbnail?id=${driveId}&sz=w1600`);
      }

      const corsBg = await loadCorsSafeImage(candidates);

      if (corsBg) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
        ctx.drawImage(corsBg, 0, 0, exportCanvas.width, exportCanvas.height);
        ctx.drawImage(canvas, 0, 0);
      } else {
        // Safe CORS fallback: clean ruled annotation sheet with student header + teacher strokes
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        for (let y = 76; y < exportCanvas.height; y += 44) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(exportCanvas.width, y);
          ctx.stroke();
        }

        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(0, 0, exportCanvas.width, 64);
        ctx.strokeStyle = '#CBD5E1';
        ctx.beginPath();
        ctx.moveTo(0, 64);
        ctx.lineTo(exportCanvas.width, 64);
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText(
          `Koreksi GASING: ${row.nama_siswa} (Absen ${row.no_absen}) · ${row.id_soal}`,
          24,
          39
        );
        ctx.drawImage(canvas, 0, 0);

        setStatusFeedback({
          tone: 'amber',
          text: 'Foto Google Drive dibatasi aturan CORS browser sehingga PNG berisi lembar coretan anotasi guru (tanpa error). Foto asli tetap dapat dibuka di Google Drive.',
        });
      }

      const dataUrl = exportCanvas.toDataURL('image/png');
      const safeNama = (row.nama_siswa || 'Siswa').replace(/[^a-zA-Z0-9_-]/g, '_');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `Coretan_GASING_${safeNama}_${row.id_soal || 'Latihan'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      if (corsBg) {
        setStatusFeedback({
          tone: 'emerald',
          text: 'Hasil coretan foto berhasil diunduh sebagai gambar PNG.',
        });
      }
    } catch {
      setStatusFeedback({
        tone: 'amber',
        text: 'Unduhan PNG mengalami batasan akses gambar sumber. Coretan tetap aman di papan.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveGradeClick = async () => {
    setIsSaving(true);
    setStatusFeedback(null);
    const parsedNum = skorVal.trim() === '' ? 0 : Number(skorVal);
    const clampedScore = Number.isFinite(parsedNum)
      ? Math.max(0, Math.min(maxBobot, parsedNum))
      : 0;

    onSyncDraft(String(clampedScore), noteVal);

    let overlayDataUrl = '';
    let compositeDataUrl = '';
    let driveUploadDataUrl = '';

    const canvas = canvasRef.current;
    if (canvas && strokes.length > 0) {
      try {
        overlayDataUrl = canvas.toDataURL('image/png');
      } catch {
        overlayDataUrl = '';
      }

      try {
        const candidates: string[] = [];
        const driveId = extractDriveFileId(row.link_foto_kerja);
        if (driveId) {
          candidates.push(`https://lh3.googleusercontent.com/d/${driveId}=w1200`);
          candidates.push(`https://drive.google.com/thumbnail?id=${driveId}&sz=w1200`);
        }
        if (previewSrc && !candidates.includes(previewSrc)) {
          candidates.push(previewSrc);
        }
        const corsBg = await loadCorsSafeImage(candidates);
        const maxW = 960;
        const scale = canvas.width > maxW ? maxW / canvas.width : 1;
        const outW = Math.round(canvas.width * scale);
        const outH = Math.round(canvas.height * scale);
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = outW;
        exportCanvas.height = outH;
        const ctx = exportCanvas.getContext('2d');

        if (corsBg && ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(corsBg, 0, 0, outW, outH);
          ctx.drawImage(canvas, 0, 0, outW, outH);
          compositeDataUrl = exportCanvas.toDataURL('image/jpeg', 0.85);
          driveUploadDataUrl = compositeDataUrl;
        } else if (ctx) {
          // CORS-safe ruled sheet composite so Drive always receives a clear teacher correction image
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, outW, outH);
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1;
          for (let y = 70; y < outH; y += 38) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(outW, y);
            ctx.stroke();
          }
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(0, 0, outW, 56);
          ctx.strokeStyle = '#CBD5E1';
          ctx.beginPath();
          ctx.moveTo(0, 56);
          ctx.lineTo(outW, 56);
          ctx.stroke();
          ctx.fillStyle = '#0F172A';
          ctx.font = 'bold 18px sans-serif';
          ctx.fillText(
            `Koreksi GASING: ${row.nama_siswa} (Absen ${row.no_absen}) · Nilai ${clampedScore}`,
            18,
            34
          );
          ctx.drawImage(canvas, 0, 0, outW, outH);
          driveUploadDataUrl = exportCanvas.toDataURL('image/jpeg', 0.85);
        }
      } catch {
        compositeDataUrl = '';
      }
    }

    const nowCheckedIso = new Date().toISOString();

    const artifact: GasingAnnotationArtifact = {
      compositeDataUrl: compositeDataUrl || undefined,
      overlayDataUrl: overlayDataUrl || undefined,
      driveUploadDataUrl: driveUploadDataUrl || undefined,
      driveUploadMimeType: driveUploadDataUrl ? 'image/jpeg' : undefined,
      strokes,
      updatedAt: nowCheckedIso,
    };

    const updatedRow: HasilGasingRow = {
      ...row,
      skor: clampedScore,
      catatan_guru: noteVal.trim(),
      status: 'Sudah Dikoreksi',
      tgl_diperiksa: nowCheckedIso,
      annotated_composite_url: compositeDataUrl || row.annotated_composite_url || undefined,
      annotated_overlay_url: overlayDataUrl || undefined,
    };

    const ok = await onSavePenilaian(updatedRow, artifact);

    setIsSaving(false);
    setStatusFeedback(
      ok
        ? {
            tone: 'emerald',
            text:
              strokes.length > 0
                ? 'Penilaian & hasil coretan berhasil disimpan untuk ditampilkan di Cek Hasil GASING.'
                : 'Penilaian & catatan berhasil disimpan ke sheet HasilGasing.',
          }
        : {
            tone: 'amber',
            text: 'Hasil penilaian & coretan tersimpan di penyimpanan lokal browser; periksa koneksi server.',
          }
    );
  };

  const handleBgImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const natW = img.naturalWidth || 1200;
    const natH = img.naturalHeight || 900;
    const maxDim = 1440;
    const ratio = natW > maxDim ? maxDim / natW : 1;
    setCanvasDims({
      width: Math.max(600, Math.round(natW * ratio)),
      height: Math.max(450, Math.round(natH * ratio)),
    });
    setBgLoaded(true);
    setBgFailed(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Papan Koreksi Foto GASING ${row.nama_siswa}`}
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-6xl w-full max-h-[95vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              {soal?.judul_latihan || row.id_soal} · {formatTimestampIndo(row.timestamp)}
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              Papan Coret &amp; Koreksi GASING — {row.nama_siswa} (Absen {row.no_absen})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {row.link_foto_koreksi && (
              <a
                href={row.link_foto_koreksi}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-700 hover:bg-emerald-100 whitespace-nowrap"
              >
                Buka Hasil Coretan <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {row.link_foto_kerja && (
              <a
                href={row.link_foto_kerja}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-sky-700 hover:bg-sky-50 whitespace-nowrap"
              >
                Buka Asli di Drive <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup papan koreksi"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Annotation Toolbar */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Pen / Text / Eraser */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setTool('pen')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  tool === 'pen'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" /> Pena/Kuas
              </button>
              <button
                type="button"
                onClick={() => setTool('text')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  tool === 'text'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <Type className="w-3.5 h-3.5" /> Teks
              </button>
              <button
                type="button"
                onClick={() => setTool('eraser')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  tool === 'eraser'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" /> Penghapus
              </button>
            </div>

            {/* Colors */}
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 mr-1 hidden sm:inline">
                Warna:
              </span>
              {PEN_COLORS.map((c) => {
                const active = (tool === 'pen' || tool === 'text') && penColor === c.hex;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      if (tool === 'eraser') setTool('pen');
                      setPenColor(c.hex);
                    }}
                    title={`Warna ${c.label}`}
                    aria-label={`Pilih warna ${c.label}`}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium cursor-pointer transition-all ${
                      active
                        ? 'bg-white ring-2 ring-slate-900 text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${c.swatchClass} border border-black/15`} />
                    <span className="hidden md:inline">{c.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Line Thickness */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
              {THICKNESS_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThickness(t.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    thickness === t.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className={`rounded-full bg-current ${t.dotSize}`} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Undo, Reset, Download PNG */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokes.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Undo2 className="w-3.5 h-3.5" /> Undo
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={strokes.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Coretan
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {isExporting ? 'Menyiapkan PNG...' : 'Unduh Hasil Coretan (PNG)'}
            </button>
          </div>
        </div>

        {/* Optional Text Stamp Controls when tool === 'text' */}
        {tool === 'text' && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-sky-200 bg-sky-50/70 flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold text-sky-900">Teks Tempel:</span>
            <input
              type="text"
              value={annotationText}
              onChange={(e) => setAnnotationText(e.target.value)}
              placeholder="Ketik catatan singkat lalu ketuk foto..."
              maxLength={48}
              className="px-3 py-1.5 text-xs rounded-lg border border-sky-300 bg-white text-slate-900 min-w-[200px] focus:border-sky-600 focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {TEXT_STAMPS.map((stamp) => (
                <button
                  key={stamp}
                  type="button"
                  onClick={() => setAnnotationText(stamp)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                    annotationText === stamp
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-sky-200 bg-white text-sky-800 hover:bg-sky-100'
                  }`}
                >
                  {stamp}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-sky-800 ml-auto">
              Ketuk area foto di bawah untuk menempelkan teks
            </span>
          </div>
        )}

        {/* Main Split Area: Canvas Board + Grading Panel */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] bg-slate-100">
          {/* Interactive Annotation Canvas */}
          <div className="p-3 sm:p-5 flex items-center justify-center min-h-[340px] overflow-auto">
            <div className="relative inline-block max-w-full bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden select-none">
              {previewSrc && !bgFailed ? (
                <img
                  src={previewSrc}
                  alt={`Foto pekerjaan ${row.nama_siswa}`}
                  referrerPolicy="no-referrer"
                  onLoad={handleBgImageLoad}
                  onError={() => setBgFailed(true)}
                  draggable={false}
                  className="block max-w-full max-h-[60vh] w-auto h-auto object-contain pointer-events-none select-none"
                />
              ) : (
                <div className="w-[min(82vw,680px)] h-[420px] flex flex-col items-center justify-center p-6 text-center bg-slate-50 text-slate-500 gap-2">
                  <ImageOff className="w-8 h-8 text-slate-400" />
                  <p className="text-sm font-bold text-slate-700">
                    Pratinjau foto tidak dapat dimuat langsung
                  </p>
                  <p className="text-xs max-w-sm">
                    Anda tetap dapat mencoret pada papan ini, melihat foto asli lewat tautan Google Drive, dan menyimpan nilai siswa.
                  </p>
                </div>
              )}

              {/* Transparent Drawing Canvas Overlay */}
              <canvas
                ref={canvasRef}
                width={canvasDims.width}
                height={canvasDims.height}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishStroke}
                onPointerCancel={finishStroke}
                className={`absolute inset-0 w-full h-full touch-none ${
                  tool === 'eraser' ? 'cursor-cell' : tool === 'text' ? 'cursor-text' : 'cursor-crosshair'
                }`}
              />

              {previewSrc && !bgLoaded && !bgFailed && (
                <div className="absolute inset-0 bg-white/80 flex items-center justify-center text-xs font-medium text-slate-600 pointer-events-none">
                  Memuat foto pekerjaan siswa...
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Grading Controls */}
          <aside className="bg-white border-t lg:border-t-0 lg:border-l border-slate-200 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs text-slate-500">Identitas Pekerjaan</div>
                <div className="text-sm font-bold text-slate-900">{row.nama_siswa}</div>
                <div className="text-xs text-slate-600">
                  Absen {row.no_absen} · Lahir {formatTanggalIndo(row.tanggal_lahir)}
                </div>
                {soal?.pertanyaan && (
                  <p className="text-xs text-slate-700 pt-2 mt-2 border-t border-slate-200 whitespace-pre-line line-clamp-4">
                    {soal.pertanyaan}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Skor Penilaian (0 – {maxBobot})
                  </label>
                  <span className="text-[11px] font-medium text-slate-500">
                    Status: <strong className="text-slate-800">{row.status}</strong>
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  max={maxBobot}
                  value={skorVal}
                  onChange={(e) => {
                    setSkorVal(e.target.value);
                    onSyncDraft(e.target.value, noteVal);
                  }}
                  placeholder={`0 - ${maxBobot}`}
                  className="w-full px-3.5 py-2.5 text-base font-bold rounded-xl border border-slate-200 focus:border-emerald-500 focus:outline-none tabular-nums"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    { label: '0', val: 0 },
                    { label: '50%', val: Math.round(maxBobot * 0.5) },
                    { label: '75%', val: Math.round(maxBobot * 0.75) },
                    { label: `Maks (${maxBobot})`, val: maxBobot },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        const s = String(preset.val);
                        setSkorVal(s);
                        onSyncDraft(s, noteVal);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 text-xs font-bold text-slate-700 cursor-pointer tabular-nums"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Catatan Guru
                </label>
                <textarea
                  rows={3}
                  value={noteVal}
                  onChange={(e) => {
                    setNoteVal(e.target.value);
                    onSyncDraft(skorVal, e.target.value);
                  }}
                  placeholder="Contoh: Cara mencongak sudah benar dan rapi!"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {statusFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    statusFeedback.tone === 'emerald'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  {statusFeedback.tone === 'emerald' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <span>{statusFeedback.text}</span>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handleSaveGradeClick}
                disabled={isSaving}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <Save className="w-4 h-4" />
                {isSaving ? 'Menyimpan Penilaian...' : 'Simpan Penilaian'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Tutup Papan Koreksi
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
