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
import { DonationReceivingRecord } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';

interface DonationReceivingUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadRecords: (records: DonationReceivingRecord[], mode: 'append' | 'replace', fileName?: string) => void;
}

const HEADER_EXPORT = [
  'S/N',
  'Date Received',
  'Item Description',
  'Manufacturer',
  'Quantity',
  'Unit Price',
  'Total Price',
  'Receiving Organization',
  'Donor Organization',
  'Accessories / Manual Included?'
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

const formatDateCell = (rawVal: unknown, formattedVal?: unknown): string => {
  if (typeof rawVal === 'number' && rawVal > 20000 && rawVal < 80000) {
    const parsed = XLSX.SSF.parse_date_code(rawVal);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const fStr = normalizeSpace(formattedVal ?? '');
  if (fStr && !/^#+$/.test(fStr)) return fStr;
  return normalizeSpace(rawVal);
};

export const DonationReceivingUploadModal: React.FC<DonationReceivingUploadModalProps> = ({
  isOpen,
  onClose,
  onUploadRecords
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [fileName, setFileName] = useState('');
  const [parsedPreview, setParsedPreview] = useState<DonationReceivingRecord[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDownloadTemplate = () => {
    const sampleRows = [
      [1, '2026-03-15', 'Patient Monitor, Multi-Parameter', 'Mindray', 10, 125000, 1250000, 'Federal Ministry of Health / EPSS', 'WHO Ethiopia', 'Yes'],
      [2, '2026-03-22', 'Ultrasound System, Portable', 'GE Healthcare', 4, 480000, 1920000, 'St. Peter Specialized Hospital', 'UNICEF', 'Yes'],
      [3, '2026-04-04', 'Oxygen Concentrator 10L', 'Philips', 25, 65000, 1625000, 'AA01 · Addis Ababa Hub', 'Global Fund', 'Partial (Accessories only)']
    ];

    const ws = XLSX.utils.aoa_to_sheet([HEADER_EXPORT, ...sampleRows]);
    ws['!cols'] = [
      { wch: 7 },  // S/N
      { wch: 15 }, // Date Received
      { wch: 32 }, // Item Description
      { wch: 18 }, // Manufacturer
      { wch: 11 }, // Quantity
      { wch: 14 }, // Unit Price
      { wch: 16 }, // Total Price
      { wch: 28 }, // Receiving Organization
      { wch: 24 }, // Donor Organization
      { wch: 26 }  // Accessories / Manual Included?
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Donation Receiving');
    XLSX.writeFile(wb, 'EPSS_Donation_Receiving_Template.xlsx');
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
        const workbook = XLSX.read(data, { type: 'array', raw: true });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rawRows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '', raw: true });
        const fmtRows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '', raw: false });

        if (!rawRows || rawRows.length < 2) {
          setErrorMessage('Spreadsheet appears empty. Please verify your Donation Receiving rows.');
          setParsedPreview([]);
          return;
        }

        let headerRowIdx = -1;
        let colMap: Record<string, number> = {};

        for (let r = 0; r < Math.min(12, rawRows.length); r++) {
          const row = rawRows[r] || [];
          const candidate: Record<string, number> = {};
          row.forEach((cell, cIdx) => {
            const norm = normalizeCompact(cell);
            if (!norm) return;
            if (norm === 'sn' || norm === 'no' || norm === 'serialno' || norm === 'serialnumber') candidate.sn = cIdx;
            else if (norm.includes('datereceived') || norm === 'receiveddate' || norm === 'date') candidate.dateReceived = cIdx;
            else if (norm.includes('itemdesc') || norm.includes('materialdesc') || norm === 'description' || norm === 'item' || norm === 'device') candidate.itemDescription = cIdx;
            else if (norm.includes('manufactur') || norm === 'brand' || norm === 'make') candidate.manufacturer = cIdx;
            else if (norm === 'quantity' || norm === 'qty') candidate.quantity = cIdx;
            else if (norm === 'unitprice' || norm === 'unitcost' || norm === 'price') candidate.unitPrice = cIdx;
            else if (norm === 'totalprice' || norm === 'totalvalue' || norm === 'totalamount' || norm === 'amount' || norm === 'total') candidate.totalPrice = cIdx;
            else if (norm.includes('receivingorg') || norm.includes('receivedby') || norm.includes('receivingbody') || norm.includes('recipient') || norm.includes('receivinginstitution')) candidate.receivingOrganization = cIdx;
            else if (norm.includes('donororg') || norm === 'donor' || norm.includes('donatedby')) candidate.donorOrganization = cIdx;
            else if (norm.includes('accessor') || norm.includes('manual') || norm.includes('included')) candidate.accessoriesManualIncluded = cIdx;
          });

          if (
            candidate.itemDescription !== undefined ||
            candidate.donorOrganization !== undefined ||
            candidate.receivingOrganization !== undefined
          ) {
            headerRowIdx = r;
            colMap = candidate;
            break;
          }
        }

        const startIdx = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;
        const nowIso = new Date().toISOString();
        const records: DonationReceivingRecord[] = [];

        for (let r = startIdx; r < rawRows.length; r++) {
          const rawRow = rawRows[r] || [];
          const fmtRow = fmtRows[r] || [];
          const getCol = (key: string, fallbackIdx: number) => {
            const idx = colMap[key] !== undefined ? colMap[key] : fallbackIdx;
            return { raw: rawRow[idx], fmt: fmtRow[idx] };
          };

          const snCell = getCol('sn', 0);
          const dateCell = getCol('dateReceived', 1);
          const itemCell = getCol('itemDescription', 2);
          const mfgCell = getCol('manufacturer', 3);
          const qtyCell = getCol('quantity', 4);
          const unitPriceCell = getCol('unitPrice', 5);
          const totalPriceCell = getCol('totalPrice', 6);
          const recvOrgCell = getCol('receivingOrganization', 7);
          const donorOrgCell = getCol('donorOrganization', 8);
          const accCell = getCol('accessoriesManualIncluded', 9);

          const rawSn = normalizeSpace(snCell.fmt || snCell.raw);
          const dateReceived = formatDateCell(dateCell.raw, dateCell.fmt);
          const itemDescription = normalizeSpace(itemCell.fmt || itemCell.raw);
          const manufacturer = normalizeSpace(mfgCell.fmt || mfgCell.raw);
          const quantity = parseStrictNumber(qtyCell.raw ?? qtyCell.fmt);
          const unitPrice = parseStrictNumber(unitPriceCell.raw ?? unitPriceCell.fmt);
          const rawTotalPrice = normalizeSpace(totalPriceCell.fmt || totalPriceCell.raw);
          const totalPrice = rawTotalPrice !== '' ? parseStrictNumber(totalPriceCell.raw ?? totalPriceCell.fmt) : quantity * unitPrice;
          const receivingOrganization = normalizeSpace(recvOrgCell.fmt || recvOrgCell.raw);
          const donorOrganization = normalizeSpace(donorOrgCell.fmt || donorOrgCell.raw);
          const accessoriesManualIncluded = normalizeSpace(accCell.fmt || accCell.raw);

          if (!itemDescription && !receivingOrganization && !donorOrganization && !dateReceived) {
            continue;
          }
          const lowerCheck = `${rawSn} ${itemDescription} ${receivingOrganization} ${donorOrganization}`.toLowerCase();
          if (lowerCheck.includes('grand total') || itemDescription.toLowerCase() === 'total' || rawSn.toLowerCase() === 'total') {
            continue;
          }

          records.push({
            id: `don-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`,
            sn: rawSn || records.length + 1,
            dateReceived,
            itemDescription,
            manufacturer,
            quantity,
            unitPrice,
            totalPrice,
            receivingOrganization,
            donorOrganization,
            accessoriesManualIncluded,
            uploadedAt: nowIso,
            sourceFile: file.name
          });
        }

        if (records.length === 0) {
          setErrorMessage('No valid Donation Receiving rows found. Expected 10 columns: S/N, Date Received, Item Description, Manufacturer, Quantity, Unit Price, Total Price, Receiving Organization, Donor Organization, Accessories / Manual Included?.');
          setParsedPreview([]);
          return;
        }

        setParsedPreview(records);
      } catch (err) {
        console.error('Failed parsing Donation Receiving spreadsheet:', err);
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

  const totalQty = parsedPreview.reduce((s, r) => s + r.quantity, 0);
  const totalVal = parsedPreview.reduce((s, r) => s + r.totalPrice, 0);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700 border border-emerald-200">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Upload Donation Receiving Data (10-Column Format)
              </h3>
              <p className="text-[11px] text-slate-500">
                Columns: S/N, Date Received, Item Description, Manufacturer, Quantity, Unit Price, Total Price, Receiving Organization, Donor Organization, Accessories / Manual Included?
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700">Upload Mode:</span>
              <button
                type="button"
                onClick={() => setUploadMode('replace')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  uploadMode === 'replace'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                Replace Existing Data
              </button>
              <button
                type="button"
                onClick={() => setUploadMode('append')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  uploadMode === 'append'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                Append Rows
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Download 10-Column Template</span>
            </button>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50 hover:bg-emerald-50/40 rounded-2xl p-6 text-center cursor-pointer transition"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelect}
              className="hidden"
            />
            <Upload className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-800">
              {fileName ? `Selected: ${fileName}` : 'Click to select Donation Receiving Excel or CSV file'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Supports .xlsx, .xls, and .csv matching the 10-column Donation Receiving table format
            </p>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {parsedPreview.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Parsed {formatNumber(parsedPreview.length)} Donation Receiving records</span>
                </div>
                <div className="text-slate-600 font-mono text-[11px]">
                  Total Qty: <strong>{formatNumber(totalQty)}</strong> · Total Value: <strong>{formatCurrency(totalVal)}</strong>
                </div>
              </div>

              <div className="border border-slate-300 overflow-x-auto max-h-64">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                    <tr>
                      <th className="p-2 border-r border-slate-300">S/N</th>
                      <th className="p-2 border-r border-slate-300">Date Received</th>
                      <th className="p-2 border-r border-slate-300">Item Description</th>
                      <th className="p-2 border-r border-slate-300">Manufacturer</th>
                      <th className="p-2 border-r border-slate-300 text-right">Quantity</th>
                      <th className="p-2 border-r border-slate-300 text-right">Unit Price</th>
                      <th className="p-2 border-r border-slate-300 text-right">Total Price</th>
                      <th className="p-2 border-r border-slate-300">Receiving Org</th>
                      <th className="p-2 border-r border-slate-300">Donor Org</th>
                      <th className="p-2">Accessories / Manual?</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {parsedPreview.slice(0, 12).map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="p-2 border-r border-slate-200 font-mono">{row.sn}</td>
                        <td className="p-2 border-r border-slate-200 font-mono whitespace-nowrap">{row.dateReceived || '—'}</td>
                        <td className="p-2 border-r border-slate-200 font-medium text-slate-900 max-w-[200px] truncate">{row.itemDescription}</td>
                        <td className="p-2 border-r border-slate-200">{row.manufacturer || '—'}</td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono">{formatNumber(row.quantity)}</td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono">{row.unitPrice ? formatCurrency(row.unitPrice) : '—'}</td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">{row.totalPrice ? formatCurrency(row.totalPrice) : '—'}</td>
                        <td className="p-2 border-r border-slate-200 max-w-[160px] truncate">{row.receivingOrganization || '—'}</td>
                        <td className="p-2 border-r border-slate-200 max-w-[160px] truncate">{row.donorOrganization || '—'}</td>
                        <td className="p-2">{row.accessoriesManualIncluded || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsedPreview.length > 12 && (
                <p className="text-[11px] text-slate-500 text-right">
                  Showing first 12 of {parsedPreview.length} parsed rows.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={parsedPreview.length === 0}
            onClick={handleConfirm}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
          >
            Save {parsedPreview.length > 0 ? `${formatNumber(parsedPreview.length)} Rows` : 'Data'}
          </button>
        </div>
      </div>
    </div>
  );
};
