import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Upload,
  Download,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { CommittedDemandRecord } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';

interface CommittedDemandUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadRecords: (records: CommittedDemandRecord[], mode: 'append' | 'replace', fileName?: string) => void;
}

const HEADER_EXPORT = [
  'S/N',
  'Plant',
  'Material Code',
  'Item Description',
  'Unit Price',
  'Committed Qty',
  'Delivered Qty',
  'Remain Qty',
  'Delivery Amount',
  'Status'
];

const normalizeSpace = (val: unknown): string =>
  String(val ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeCompact = (val: unknown): string =>
  normalizeSpace(val)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const parseStrictNumber = (val: unknown): number => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const s = normalizeSpace(val);
  if (!s || s === '-' || s === '—') return 0;
  const isParensNegative = /^\(.*\)$/.test(s);
  const cleaned = s.replace(/[,()$\sETB]/gi, '');
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return 0;
  return isParensNegative ? -n : n;
};

const resolveDemandStatus = (
  rawStatus: string,
  committedQty: number,
  deliveredQty: number
): CommittedDemandRecord['status'] => {
  const s = rawStatus.trim().toLowerCase();
  if (s === 'delivered' || s === 'dalivered') return 'Delivered';
  if (s === 'over delivered' || s === 'overdelivered') return 'Over Delivered';
  if (s === 'partial' || s === 'partially delivered') return 'Partial';
  if (s === 'pending' || s === 'not delivered') return 'Pending';
  if (rawStatus.trim()) return rawStatus.trim();

  if (committedQty > 0 && deliveredQty > committedQty) return 'Over Delivered';
  if (committedQty > 0 && deliveredQty === committedQty) return 'Delivered';
  if (deliveredQty > 0) return 'Partial';
  return 'Pending';
};

export const CommittedDemandUploadModal: React.FC<CommittedDemandUploadModalProps> = ({
  isOpen,
  onClose,
  onUploadRecords
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [fileName, setFileName] = useState('');
  const [parsedPreview, setParsedPreview] = useState<CommittedDemandRecord[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDownloadTemplate = () => {
    const sampleRows = [
      ['AD01', '402-ELSU-0101N', 'Electrosurgical unit', 145000, 5, 5, 0, 725000, 'Delivered'],
      ['AA01', '403-ECGM-0102N', 'ECG Machine - 12 Channel', 85000, 14, 10, 4, 850000, 'Partial'],
      ['AA01', '402-DEFM-0101', 'Defribrelator with Monitor', 220000, 6, 0, 6, 0, 'Pending']
    ].map((row, idx) => [idx + 1, ...row]);

    const ws = XLSX.utils.aoa_to_sheet([HEADER_EXPORT, ...sampleRows]);
    ws['!cols'] = [
      { wch: 8 },
      { wch: 10 },
      { wch: 22 },
      { wch: 36 },
      { wch: 14 },
      { wch: 15 },
      { wch: 15 },
      { wch: 14 },
      { wch: 18 },
      { wch: 16 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Committed Demand');
    XLSX.writeFile(wb, 'EPSS_Committed_Demand_Template.xlsx');
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setErrorMessage(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' });

        if (!rows || rows.length < 2) {
          setErrorMessage('Spreadsheet appears empty. Please verify your Committed Demand data.');
          setParsedPreview([]);
          return;
        }

        // Find header row in first 10 rows
        let headerRowIdx = 0;
        let colMap: Record<string, number> = {};

        for (let r = 0; r < Math.min(10, rows.length); r++) {
          const row = rows[r] || [];
          const candidate: Record<string, number> = {};
          row.forEach((cell, cIdx) => {
            const norm = normalizeCompact(cell);
            if (!norm) return;
            if (norm === 'sn' || norm === 'no' || norm === 'serialno' || norm === 'serialnumber') candidate.sn = cIdx;
            else if (norm === 'plant' || norm === 'plantcode' || norm === 'hub' || norm === 'planthub') candidate.plant = cIdx;
            else if (norm === 'materialcode' || norm === 'material' || norm === 'itemcode' || norm === 'code') candidate.materialCode = cIdx;
            else if (norm === 'itemdescription' || norm === 'materialdescription' || norm === 'description' || norm === 'itemname' || norm === 'device') candidate.itemDescription = cIdx;
            else if (norm === 'unitprice' || norm === 'price' || norm === 'unitcost') candidate.unitPrice = cIdx;
            else if (norm === 'committedqty' || norm === 'committedquantity' || norm === 'committeddemand' || norm === 'committed') candidate.committedQty = cIdx;
            else if (norm === 'deliveredqty' || norm === 'deliveredquantity' || norm === 'delivered') candidate.deliveredQty = cIdx;
            else if (norm === 'remainqty' || norm === 'remainingqty' || norm === 'remain' || norm === 'remaining' || norm === 'unmetdemand' || norm === 'balanceqty') candidate.remainQty = cIdx;
            else if (norm === 'deliveryamount' || norm === 'deliveredamount' || norm === 'amount' || norm === 'totalamount' || norm === 'deliveryvalue') candidate.deliveryAmount = cIdx;
            else if (norm === 'status' || norm === 'deliverystatus') candidate.status = cIdx;
          });

          if (
            candidate.materialCode !== undefined ||
            candidate.itemDescription !== undefined ||
            candidate.committedQty !== undefined
          ) {
            headerRowIdx = r;
            colMap = candidate;
            break;
          }
        }

        const nowIso = new Date().toISOString();
        const records: CommittedDemandRecord[] = [];

        for (let r = headerRowIdx + 1; r < rows.length; r++) {
          const row = rows[r] || [];
          const getCol = (key: string, fallbackIdx: number) =>
            colMap[key] !== undefined ? row[colMap[key]] : row[fallbackIdx];

          const rawSn = normalizeSpace(getCol('sn', 0));
          const plant = normalizeSpace(getCol('plant', 1));
          const materialCode = normalizeSpace(getCol('materialCode', 2));
          const itemDescription = normalizeSpace(getCol('itemDescription', 3));
          const unitPrice = parseStrictNumber(getCol('unitPrice', 4));
          const committedQty = parseStrictNumber(getCol('committedQty', 5));
          const deliveredQty = parseStrictNumber(getCol('deliveredQty', 6));
          const rawRemain = normalizeSpace(getCol('remainQty', 7));
          const rawAmount = normalizeSpace(getCol('deliveryAmount', 8));
          const rawStatus = normalizeSpace(getCol('status', 9));

          if (!plant && !materialCode && !itemDescription) continue;
          const lowerCheck = `${rawSn} ${plant} ${materialCode} ${itemDescription}`.toLowerCase();
          if (lowerCheck.includes('grand total') || materialCode.toLowerCase() === 'total' || itemDescription.toLowerCase() === 'total') {
            continue;
          }

          const remainQty = rawRemain !== '' ? parseStrictNumber(rawRemain) : committedQty - deliveredQty;
          const deliveryAmount = rawAmount !== '' ? parseStrictNumber(rawAmount) : deliveredQty * unitPrice;
          const status = resolveDemandStatus(rawStatus, committedQty, deliveredQty);

          records.push({
            id: `cmd-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`,
            sn: rawSn || records.length + 1,
            plant: plant || 'AA01',
            materialCode,
            itemDescription,
            unitPrice,
            committedQty,
            deliveredQty,
            remainQty,
            deliveryAmount,
            status,
            uploadedAt: nowIso,
            sourceFile: file.name
          });
        }

        if (records.length === 0) {
          setErrorMessage('No valid Committed Demand rows found. Expected columns: S/N, Plant, Material Code, Item Description, Unit Price, Committed Qty, Delivered Qty, Remain Qty, Delivery Amount, Status.');
          setParsedPreview([]);
          return;
        }

        setParsedPreview(records);
      } catch (err) {
        console.error('Failed parsing Committed Demand spreadsheet:', err);
        setErrorMessage('Failed to read spreadsheet file. Please upload a valid .xlsx, .xls, or .csv file.');
        setParsedPreview([]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleConfirm = () => {
    if (parsedPreview.length === 0) return;
    onUploadRecords(parsedPreview, uploadMode, fileName);
    setParsedPreview([]);
    setFileName('');
    onClose();
  };

  const totalCommitted = parsedPreview.reduce((s, r) => s + r.committedQty, 0);
  const totalDelivered = parsedPreview.reduce((s, r) => s + r.deliveredQty, 0);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700 border border-indigo-200">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Upload Committed Demand Management Data
              </h3>
              <p className="text-[11px] text-slate-500">
                10-Column Schema: S/N, Plant, Material Code, Item Description, Unit Price, Committed Qty, Delivered Qty, Remain Qty, Delivery Amount, Status
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUploadMode('replace')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  uploadMode === 'replace'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-300 hover:bg-slate-100'
                }`}
              >
                Replace Existing Data
              </button>
              <button
                type="button"
                onClick={() => setUploadMode('append')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  uploadMode === 'append'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-300 hover:bg-slate-100'
                }`}
              >
                Append Rows
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>Download Excel Template</span>
            </button>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-indigo-300 hover:border-indigo-500 bg-indigo-50/40 hover:bg-indigo-50/80 rounded-2xl p-6 text-center cursor-pointer transition"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.ods"
              onChange={handleFileSelect}
              className="hidden"
            />
            <Upload className="w-8 h-8 text-indigo-600 mx-auto mb-2" />
            <p className="text-xs font-bold text-slate-800">
              {fileName ? `Selected: ${fileName}` : 'Click to select Committed Demand Excel (.xlsx, .xls) or CSV file'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Automatically computes blank Remain Qty, Delivery Amount, and Status fields.
            </p>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs text-rose-700 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {parsedPreview.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Ready to import {formatNumber(parsedPreview.length)} rows</span>
                </span>
                <span className="font-mono text-slate-600">
                  Committed: <strong>{formatNumber(totalCommitted)}</strong> • Delivered: <strong className="text-emerald-700">{formatNumber(totalDelivered)}</strong>
                </span>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-64">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead className="bg-slate-100 sticky top-0 text-slate-700 font-bold uppercase">
                    <tr>
                      <th className="py-2 px-2.5">S/N</th>
                      <th className="py-2 px-2.5">Plant</th>
                      <th className="py-2 px-2.5">Material Code</th>
                      <th className="py-2 px-2.5">Item Description</th>
                      <th className="py-2 px-2.5 text-right">Unit Price</th>
                      <th className="py-2 px-2.5 text-center">Committed</th>
                      <th className="py-2 px-2.5 text-center">Delivered</th>
                      <th className="py-2 px-2.5 text-center">Remain</th>
                      <th className="py-2 px-2.5 text-right">Amount</th>
                      <th className="py-2 px-2.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-800">
                    {parsedPreview.slice(0, 50).map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2.5 font-mono">{row.sn}</td>
                        <td className="py-1.5 px-2.5 font-mono font-bold text-indigo-700">{row.plant}</td>
                        <td className="py-1.5 px-2.5 font-mono">{row.materialCode}</td>
                        <td className="py-1.5 px-2.5 font-medium max-w-[200px] truncate">{row.itemDescription}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono">{row.unitPrice ? formatCurrency(row.unitPrice) : '-'}</td>
                        <td className="py-1.5 px-2.5 text-center font-mono font-bold">{row.committedQty}</td>
                        <td className="py-1.5 px-2.5 text-center font-mono font-bold text-emerald-700">{row.deliveredQty}</td>
                        <td className="py-1.5 px-2.5 text-center font-mono font-bold text-amber-700">{row.remainQty}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono">{row.deliveryAmount ? formatCurrency(row.deliveryAmount) : '-'}</td>
                        <td className="py-1.5 px-2.5 text-center font-semibold">{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 bg-white border border-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={parsedPreview.length === 0}
            onClick={handleConfirm}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 transition cursor-pointer shadow-xs"
          >
            Save {parsedPreview.length > 0 ? `${parsedPreview.length} Records` : 'to Committed Demand'}
          </button>
        </div>
      </div>
    </div>
  );
};
