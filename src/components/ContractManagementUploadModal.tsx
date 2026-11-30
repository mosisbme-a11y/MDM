import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Upload,
  Download,
  FileSpreadsheet,
  X,
  AlertTriangle
} from 'lucide-react';
import { ContractManagementRecord, ContractTrackingStatus } from '../types';

interface ContractManagementUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadRecords: (records: ContractManagementRecord[], mode?: 'append' | 'replace', fileName?: string) => void;
}

const CONTRACT_TRACKING_STATUSES: ContractTrackingStatus[] = [
  'Under Production',
  'Shipped',
  'Arrived Djibouti',
  'Original Document Received',
  'Under Taking Letter and Marin Time',
  'Mojo Dry Port',
  'Custom Assessment',
  'Paid Tax',
  'EFDA Apply',
  'Send Declaration to EPSS',
  'Inbound Create',
  'Deliver To WOS'
];

const EXACT_HEADERS = [
  'S/N',
  'Material code',
  'Material Description',
  'Unit',
  'Quantity',
  'Unit Price',
  'Total Price',
  'PO',
  'Supplier',
  'Contract Signing',
  'PG',
  'Payment Status',
  'LC opening',
  'Status'
] as const;

const normalizeHeaderKey = (h: unknown): string =>
  String(h ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const cleanCellText = (raw: unknown): string => {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return '';
    if (Math.abs(raw) >= 1e6 && Number.isInteger(raw)) {
      return raw.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 0 });
    }
    return String(raw);
  }
  return String(raw).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
};

const formatDateOrText = (raw: unknown): string => {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    try {
      const parsed = XLSX.SSF.parse_date_code(raw);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        const dd = String(parsed.d).padStart(2, '0');
        const mm = String(parsed.m).padStart(2, '0');
        return `${dd}/${mm}/${parsed.y}`;
      }
    } catch {
      // fall through
    }
  }
  return cleanCellText(raw);
};

const parseNullableNumber = (raw: unknown): number | null => {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).replace(/,/g, '').replace(/ETB|USD|EUR/gi, '').trim();
  if (!cleaned || cleaned === '-') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
};

const canonicalizeStatus = (raw: unknown): string => {
  const txt = cleanCellText(raw);
  if (!txt) return 'Under Production';
  const compact = normalizeHeaderKey(txt);
  const matched = CONTRACT_TRACKING_STATUSES.find((s) => normalizeHeaderKey(s) === compact);
  if (matched) return matched;
  if (compact.includes('underproduction')) return 'Under Production';
  if (compact === 'shipped' || compact.includes('shipped')) return 'Shipped';
  if (compact.includes('djibouti')) return 'Arrived Djibouti';
  if (compact.includes('originaldoc')) return 'Original Document Received';
  if (compact.includes('undertaking') || compact.includes('marintime') || compact.includes('maritime')) {
    return 'Under Taking Letter and Marin Time';
  }
  if (compact.includes('mojo')) return 'Mojo Dry Port';
  if (compact.includes('customassess')) return 'Custom Assessment';
  if (compact.includes('paidtax')) return 'Paid Tax';
  if (compact.includes('efda')) return 'EFDA Apply';
  if (compact.includes('declaration')) return 'Send Declaration to EPSS';
  if (compact.includes('inbound')) return 'Inbound Create';
  if (compact.includes('wos') || compact.includes('delivertowos')) return 'Deliver To WOS';
  return txt;
};

function parseAoaToRecords(aoa: unknown[][], sourceName: string): ContractManagementRecord[] {
  if (!aoa || aoa.length === 0) return [];

  let headerIdx = -1;
  let colMap: Record<string, number> = {};

  const matchKey = (norm: string): string | null => {
    if (norm === 'sn' || norm === 'srno' || norm === 'sno' || norm === 'no') return 'sn';
    if (norm === 'materialcode' || norm === 'matcode' || norm === 'itemcode' || norm === 'code') return 'materialCode';
    if (norm === 'materialdescription' || norm === 'itemdescription' || norm === 'description' || norm === 'materialdescr') return 'materialDescription';
    if (norm === 'unit' || norm === 'uom' || norm === 'baseunit') return 'unit';
    if (norm === 'quantity' || norm === 'qty') return 'quantity';
    if (norm === 'unitprice' || norm === 'price') return 'unitPrice';
    if (norm === 'totalprice' || norm === 'totalamount' || norm === 'totalvalue' || norm === 'amount') return 'totalPrice';
    if (norm === 'po' || norm === 'ponumber' || norm === 'purchaseorder') return 'po';
    if (norm === 'supplier' || norm === 'vendor') return 'supplier';
    if (norm === 'contractsigning' || norm === 'contractsigndate' || norm === 'signingdate') return 'contractSigning';
    if (norm === 'pg' || norm === 'performanceguarantee') return 'pg';
    if (norm === 'paymentstatus' || norm === 'payment') return 'paymentStatus';
    if (norm === 'lcopening' || norm === 'lcstatus' || norm === 'lc') return 'lcOpening';
    if (norm === 'status' || norm === 'deliverystatus' || norm === 'trackingstatus') return 'status';
    return null;
  };

  for (let r = 0; r < Math.min(aoa.length, 8); r++) {
    const row = aoa[r] || [];
    const found: Record<string, number> = {};
    row.forEach((cell, idx) => {
      const key = matchKey(normalizeHeaderKey(cell));
      if (key && found[key] === undefined) {
        found[key] = idx;
      }
    });
    if (Object.keys(found).length >= 4) {
      headerIdx = r;
      colMap = found;
      break;
    }
  }

  if (headerIdx === -1) {
    headerIdx = 0;
    colMap = {
      sn: 0,
      materialCode: 1,
      materialDescription: 2,
      unit: 3,
      quantity: 4,
      unitPrice: 5,
      totalPrice: 6,
      po: 7,
      supplier: 8,
      contractSigning: 9,
      pg: 10,
      paymentStatus: 11,
      lcOpening: 12,
      status: 13
    };
  }

  const nowIso = new Date().toISOString();
  const parsed: ContractManagementRecord[] = [];
  const startRow = headerIdx === 0 && Object.keys(colMap).length === 14 && matchKey(normalizeHeaderKey(aoa[0]?.[1])) === null ? 0 : headerIdx + 1;

  for (let r = startRow; r < aoa.length; r++) {
    const row = aoa[r];
    if (!Array.isArray(row)) continue;
    const getVal = (field: string) => (colMap[field] !== undefined ? row[colMap[field]] : undefined);

    const materialCode = cleanCellText(getVal('materialCode'));
    const materialDescription = cleanCellText(getVal('materialDescription'));
    const unit = cleanCellText(getVal('unit'));
    const quantity = parseNullableNumber(getVal('quantity'));
    const unitPrice = parseNullableNumber(getVal('unitPrice'));
    const rawTotal = parseNullableNumber(getVal('totalPrice'));
    const totalPrice = rawTotal !== null ? rawTotal : quantity !== null && unitPrice !== null ? quantity * unitPrice : null;
    const po = cleanCellText(getVal('po'));
    const supplier = cleanCellText(getVal('supplier'));
    const contractSigning = formatDateOrText(getVal('contractSigning'));
    const pg = cleanCellText(getVal('pg'));
    const paymentStatus = cleanCellText(getVal('paymentStatus'));
    const lcOpening = formatDateOrText(getVal('lcOpening'));
    const statusRaw = cleanCellText(getVal('status'));
    const snVal = cleanCellText(getVal('sn'));

    if (
      !materialCode &&
      !materialDescription &&
      !po &&
      !supplier &&
      quantity === null &&
      unitPrice === null &&
      totalPrice === null &&
      !statusRaw
    ) {
      continue;
    }
    if (
      materialCode.toLowerCase() === 'total' ||
      materialDescription.toLowerCase() === 'total' ||
      snVal.toLowerCase() === 'total'
    ) {
      continue;
    }

    parsed.push({
      id: `cm-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`,
      sn: snVal || parsed.length + 1,
      materialCode,
      materialDescription,
      unit,
      quantity,
      unitPrice,
      totalPrice,
      po,
      supplier,
      contractSigning,
      pg,
      paymentStatus,
      lcOpening,
      status: canonicalizeStatus(statusRaw),
      uploadedAt: nowIso,
      sourceFile: sourceName
    });
  }

  return parsed;
}

export const ContractManagementUploadModal: React.FC<ContractManagementUploadModalProps> = ({
  isOpen,
  onClose,
  onUploadRecords
}) => {
  const [uploadTab, setUploadTab] = useState<'file' | 'paste'>('file');
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [rawPasteText, setRawPasteText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        if (!data) {
          setUploadError('Could not read the uploaded file.');
          return;
        }
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!firstSheet) {
          setUploadError('The uploaded workbook contains no sheets.');
          return;
        }
        const aoa = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: '' });
        const parsed = parseAoaToRecords(aoa, file.name);
        if (parsed.length === 0) {
          setUploadError('No contract rows found. Please make sure the sheet uses the 14-column Contract Management format.');
          return;
        }
        onUploadRecords(parsed, uploadMode, file.name);
        onClose();
      } catch (err: any) {
        setUploadError(err?.message || 'Failed to parse the uploaded file.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handlePasteImport = () => {
    setUploadError(null);
    const lines = rawPasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setUploadError('Please paste tab-separated or comma-separated rows from Excel first.');
      return;
    }
    const aoa = lines.map((line) => (line.includes('\t') ? line.split('\t') : line.split(',')));
    const parsed = parseAoaToRecords(aoa, 'Pasted Table');
    if (parsed.length === 0) {
      setUploadError('Could not detect valid contract rows from the pasted text.');
      return;
    }
    onUploadRecords(parsed, uploadMode, 'Pasted Table');
    setRawPasteText('');
    onClose();
  };

  const handleDownloadTemplate = () => {
    const aoa: unknown[][] = [
      [...EXACT_HEADERS],
      ...CONTRACT_TRACKING_STATUSES.map((st, idx) => [
        idx + 1, '', '', '', '', '', '', '', '', '', '', '', '', st
      ])
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Contract Management');
    XLSX.writeFile(wb, 'Contract_Management_12Stage_Template.xlsx');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-orange-600 text-white shadow-xs">
              <Upload className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Upload Contract Management Data</h3>
              <p className="text-xs text-slate-500">14-column 12-stage logistics &amp; LC clearing tracking format</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between bg-slate-50 p-2 rounded-xl border border-slate-200 text-xs">
          <span className="font-bold text-slate-700 pl-1">Import Mode:</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUploadMode('replace')}
              className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                uploadMode === 'replace' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              Replace Table
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('append')}
              className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                uploadMode === 'append' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              Append Rows
            </button>
          </div>
        </div>

        <div className="flex bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setUploadTab('file')}
            className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
              uploadTab === 'file' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Upload Excel / CSV File
          </button>
          <button
            type="button"
            onClick={() => setUploadTab('paste')}
            className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
              uploadTab === 'paste' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Paste From Excel
          </button>
        </div>

        {uploadError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{uploadError}</span>
          </div>
        )}

        {uploadTab === 'file' ? (
          <div className="space-y-3">
            <label
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 hover:border-orange-500 rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-slate-50 hover:bg-orange-50/30 transition text-center group"
            >
              <div className="p-3 rounded-full bg-white shadow-xs group-hover:scale-105 transition">
                <FileSpreadsheet className="w-8 h-8 text-orange-600" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-800 block">Click to browse Excel (.xlsx / .xls) or CSV</span>
                <span className="text-[11px] text-slate-500">14 Columns: S/N, Material code, Description, Unit, Qty, Prices, PO, Supplier, Signing, PG, Payment, LC, Status</span>
              </div>
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        ) : (
          <div className="space-y-3">
            <textarea
              value={rawPasteText}
              onChange={(e) => setRawPasteText(e.target.value)}
              rows={7}
              placeholder="Paste copied Excel rows including the 14 headers..."
              className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-orange-500"
            />
            <button
              type="button"
              onClick={handlePasteImport}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white transition cursor-pointer shadow-xs"
            >
              Parse &amp; Save Pasted Rows
            </button>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="text-xs font-bold text-orange-700 hover:text-orange-800 flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download 14-Column Template</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
