import React, { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  X,
  Download,
  FileText,
  FileSpreadsheet,
  Loader2,
  AlertTriangle,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  RotateCcw
} from 'lucide-react';
import { AgreementAttachment } from '../types';
import { downloadAgreementFile, resolveAgreementPreview } from '../utils/agreementFileHelper';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface AgreementPreviewModalProps {
  file: AgreementAttachment | null;
  facilityName?: string;
  agreementYear?: string;
  onClose: () => void;
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
}

const isPdfDocUsable = (doc: pdfjsLib.PDFDocumentProxy | null): boolean => {
  if (!doc) return false;
  const transport = (doc as unknown as { _transport?: { destroyed?: boolean; messageHandler?: unknown } })._transport;
  if (transport && (transport.destroyed || !transport.messageHandler)) {
    return false;
  }
  return true;
};

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({ pdfDoc, pageNumber, scale }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    if (!isPdfDocUsable(pdfDoc)) {
      setRendering(false);
      return;
    }

    setRendering(true);

    Promise.resolve()
      .then(() => {
        if (cancelled || !isPdfDocUsable(pdfDoc)) return null;
        return pdfDoc.getPage(pageNumber);
      })
      .then((page) => {
        if (!page || cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const viewport = page.getViewport({ scale });

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }

        renderTask = page.render({
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined
        });

        return renderTask.promise;
      })
      .then(() => {
        if (!cancelled) setRendering(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'RenderingCancelledException') {
          return;
        }
        console.warn(`PDF page ${pageNumber} render notice:`, err);
        setRendering(false);
      });

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // ignore cancel errors
      }
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <div className="relative bg-white rounded-xl shadow-md border border-slate-300 overflow-hidden mx-auto">
      {rendering && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10 min-h-[240px]">
          <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
        </div>
      )}
      <canvas ref={canvasRef} className="block mx-auto max-w-full h-auto" />
      <div className="px-3 py-1 bg-slate-50 border-t border-slate-200 text-[10px] font-mono text-slate-500 text-right">
        Page {pageNumber} of {pdfDoc.numPages}
      </div>
    </div>
  );
};

export const AgreementPreviewModal: React.FC<AgreementPreviewModalProps> = ({
  file,
  facilityName,
  agreementYear,
  onClose
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('');
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pdfScale, setPdfScale] = useState<number>(1.35);
  const [sheetRows, setSheetRows] = useState<string[][] | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);

  const prevObjectUrlRef = useRef<string | null>(null);
  const prevLoadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const isMountedRef = useRef(true);

  const fileKey = file ? `${file.id}|${file.fileUrl}|${file.fileName}` : '';

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      setTimeout(() => {
        if (!isMountedRef.current) {
          if (prevObjectUrlRef.current) {
            URL.revokeObjectURL(prevObjectUrlRef.current);
            prevObjectUrlRef.current = null;
          }
          if (prevLoadingTaskRef.current) {
            prevLoadingTaskRef.current.destroy().catch(() => {});
            prevLoadingTaskRef.current = null;
          }
        }
      }, 250);
    };
  }, []);

  useEffect(() => {
    if (!file) {
      if (prevObjectUrlRef.current) {
        URL.revokeObjectURL(prevObjectUrlRef.current);
        prevObjectUrlRef.current = null;
      }
      if (prevLoadingTaskRef.current) {
        prevLoadingTaskRef.current.destroy().catch(() => {});
        prevLoadingTaskRef.current = null;
      }
      setObjectUrl(null);
      setPdfDoc(null);
      setSheetRows(null);
      setTextContent(null);
      setError(null);
      return;
    }

    let active = true;

    setLoading(true);
    setError(null);
    setPdfDoc(null);
    setPdfScale(1.35);
    setSheetRows(null);
    setTextContent(null);

    resolveAgreementPreview(file)
      .then(async (resolved) => {
        if (!active) {
          if (resolved.revoke && resolved.objectUrl) URL.revokeObjectURL(resolved.objectUrl);
          return;
        }

        if (prevObjectUrlRef.current && prevObjectUrlRef.current !== resolved.objectUrl) {
          URL.revokeObjectURL(prevObjectUrlRef.current);
        }
        prevObjectUrlRef.current = resolved.revoke ? resolved.objectUrl : null;
        setObjectUrl(resolved.objectUrl);
        setMimeType(resolved.mimeType);

        const ext = (file.fileType || file.fileName.split('.').pop() || '').toUpperCase();
        const isPdfFile = ext === 'PDF' || resolved.mimeType.includes('pdf');

        if (isPdfFile && resolved.arrayBuffer) {
          const loadingTask = pdfjsLib.getDocument({
            data: new Uint8Array(resolved.arrayBuffer.slice(0))
          });
          const doc = await loadingTask.promise;
          if (!active) {
            loadingTask.destroy().catch(() => {});
            return;
          }
          if (prevLoadingTaskRef.current && prevLoadingTaskRef.current !== loadingTask) {
            prevLoadingTaskRef.current.destroy().catch(() => {});
          }
          prevLoadingTaskRef.current = loadingTask;
          setPdfDoc(doc);
        } else if (resolved.arrayBuffer && ['XLSX', 'XLS', 'CSV'].includes(ext)) {
          try {
            const wb = XLSX.read(resolved.arrayBuffer, { type: 'array' });
            const first = wb.Sheets[wb.SheetNames[0]];
            if (first) {
              const rows = XLSX.utils.sheet_to_json<string[]>(first, { header: 1, defval: '' });
              setSheetRows(rows.slice(0, 200).map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : [])));
            }
          } catch {
            // ignore sheet preview errors, download still works
          }
        } else if (resolved.textContent !== undefined) {
          setTextContent(resolved.textContent);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to view this agreement file.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fileKey]);

  if (!file) return null;

  const ext = (file.fileType || file.fileName.split('.').pop() || '').toUpperCase();
  const isPdf = ext === 'PDF' || mimeType.includes('pdf');
  const isImage = ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'BMP', 'SVG'].includes(ext) || mimeType.startsWith('image/');
  const isSpreadsheet = Boolean(sheetRows && sheetRows.length > 0);
  const isText = Boolean(textContent !== null && !isSpreadsheet);

  const handleDownload = async () => {
    try {
      await downloadAgreementFile(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download file.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="p-2 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-300 shrink-0">
              {isSpreadsheet ? <FileSpreadsheet className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">{file.fileName}</h3>
              <p className="text-[11px] text-slate-300 truncate">
                {facilityName ? `${facilityName}` : 'Agreement Document'}
                {agreementYear ? ` · Year ${agreementYear}` : ''}
                {` · ${ext} (${file.fileSize})`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pdfDoc && (
              <div className="hidden md:flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-xl px-2 py-1 text-xs">
                <button
                  type="button"
                  onClick={() => setPdfScale((s) => Math.max(0.7, Number((s - 0.2).toFixed(2))))}
                  className="p-1 rounded hover:bg-slate-700 text-slate-200 cursor-pointer"
                  title="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 font-mono text-[11px] text-slate-200 min-w-[44px] text-center">
                  {Math.round((pdfScale / 1.35) * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setPdfScale((s) => Math.min(2.6, Number((s + 0.2).toFixed(2))))}
                  className="p-1 rounded hover:bg-slate-700 text-slate-200 cursor-pointer"
                  title="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPdfScale(1.35)}
                  className="p-1 rounded hover:bg-slate-700 text-slate-300 cursor-pointer"
                  title="Reset zoom"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            )}
            {objectUrl && (isPdf || isImage) && (
              <a
                href={objectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Open Tab</span>
              </a>
            )}
            <button
              type="button"
              onClick={handleDownload}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              aria-label="Close view"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-[420px] bg-slate-200/80 overflow-auto p-3 sm:p-5 flex flex-col">
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-600 py-20">
              <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
              <span className="text-xs font-semibold">Rendering agreement document clearly...</span>
            </div>
          ) : error ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 py-14 text-center bg-white rounded-xl border border-slate-200">
              <div className="p-3 rounded-full bg-rose-100 text-rose-600">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="text-xs font-bold text-slate-800 max-w-md">{error}</div>
              <button
                type="button"
                onClick={handleDownload}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Agreement File</span>
              </button>
            </div>
          ) : isPdf && pdfDoc && isPdfDocUsable(pdfDoc) ? (
            <div className="space-y-4 w-full">
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white rounded-xl border border-slate-200 shadow-2xs text-xs">
                <span className="font-bold text-slate-700">
                  PDF Document · {pdfDoc.numPages} {pdfDoc.numPages === 1 ? 'Page' : 'Pages'}
                </span>
                <div className="flex md:hidden items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPdfScale((s) => Math.max(0.7, Number((s - 0.2).toFixed(2))))}
                    className="p-1 rounded bg-slate-100 text-slate-700 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 font-mono text-[11px]">{Math.round((pdfScale / 1.35) * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => setPdfScale((s) => Math.min(2.6, Number((s + 0.2).toFixed(2))))}
                    className="p-1 rounded bg-slate-100 text-slate-700 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="hidden md:inline text-[11px] text-slate-500">
                  Scroll to view all pages · Use zoom controls above if needed
                </span>
              </div>
              <div className="space-y-4 pb-2 flex flex-col items-center">
                {Array.from({ length: pdfDoc.numPages }, (_, idx) => (
                  <PdfPageCanvas
                    key={`${file.id}-page-${idx + 1}`}
                    pdfDoc={pdfDoc}
                    pageNumber={idx + 1}
                    scale={pdfScale}
                  />
                ))}
              </div>
            </div>
          ) : isImage && objectUrl ? (
            <div className="flex-1 flex items-center justify-center bg-white rounded-xl border border-slate-200 p-4">
              <img
                src={objectUrl}
                alt={file.fileName}
                className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-xs"
              />
            </div>
          ) : isSpreadsheet && sheetRows ? (
            <div className="bg-white rounded-xl border border-slate-200 overflow-auto max-h-[70vh]">
              <table className="w-full text-left border-collapse text-xs">
                <tbody>
                  {sheetRows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className={rIdx === 0 ? 'bg-slate-100 font-bold text-slate-900 border-b border-slate-300' : 'border-b border-slate-100 hover:bg-amber-50/40'}
                    >
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : isText && textContent !== null ? (
            <pre className="bg-white p-4 rounded-xl border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap overflow-auto max-h-[70vh]">
              {textContent}
            </pre>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-white rounded-xl border border-slate-200 py-16 px-6 text-center">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600">
                <FileText className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">{file.fileName}</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-md">
                  This {ext} document is attached and ready. Click Download below to open it in its native application.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownload}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Download className="w-4 h-4" />
                <span>Download {file.fileName}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
