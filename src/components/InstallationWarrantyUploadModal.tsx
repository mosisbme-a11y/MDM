import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Upload,
  Download,
  FileSpreadsheet,
  X,
  AlertTriangle
} from 'lucide-react';
import { InstallationWarrantyRecord } from '../types';
import { INSTALLATION_WARRANTY_HEADERS } from './InstallationManagementView';

interface InstallationWarrantyUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadRecords: (records: InstallationWarrantyRecord[], mode?: 'append' | 'replace', fileName?: string) => void;
}

type FieldKey = keyof Omit<InstallationWarrantyRecord, 'id' | 'uploadedAt' | 'sourceFile'>;

const POSITIONAL_KEYS: FieldKey[] = [
  'sn',
  'po',
  'inboundNo',
  'materialCode',
  'materialDescription',
  'modelNo',
  'standardWarrantyYears',
  'extendedWarrantyYears',
  'isTurnkeyWorkRequired',
  'isSiteReady',
  'isInstallationAndOrTrainingRequired',
  'manufacturerSupplierName',
  'localAgentName',
  'localAgentRepresentativePositionPhone',
  'region',
  'healthFacilityName',
  'healthFacilityRepresentativePhone',
  'dateOfInstallationRequestLetter',
  'installationStatus',
  'dateOfInstallation',
  'installationResponseTime',
  'isInstallationAccLetterReceived',
  'endDateOfStandardWarranty',
  'extendedWarrantyStartDate',
  'endDateOfExtendedWarranty',
  'unit',
  'poQuantity',
  'hfQuantity',
  'installedQuantity',
  'currencyForeign',
  'unitPrice',
  'totalPrice',
  'unitSparePartCost',
  'unitLaborCost',
  'unitTurnkeyCost',
  'installationCost',
  'trainingCost',
  'sourceOfFund',
  'lcNo',
  'lcRemaining',
  'payableAmountLc',
  'installationPayableAmount',
  'turnkeyWorksPayableAmount',
  'trainingPayableAmountSparePart',
  'extWarrantyPayableAmountMaterial',
  'extWarrantyPayableAmountLabor',
  'reportOrServiceMaintenanceTypeOrOriginality',
  'purposeType',
  'isPaymentToBeSettled',
  'status',
  'paymentRequestedDate',
  'remark'
];

const NUMERIC_FIELDS = new Set<FieldKey>([
  'poQuantity',
  'hfQuantity',
  'installedQuantity',
  'unitPrice',
  'totalPrice',
  'unitSparePartCost',
  'unitLaborCost',
  'unitTurnkeyCost',
  'installationCost',
  'trainingCost',
  'lcRemaining',
  'payableAmountLc',
  'installationPayableAmount',
  'turnkeyWorksPayableAmount',
  'trainingPayableAmountSparePart',
  'extWarrantyPayableAmountMaterial',
  'extWarrantyPayableAmountLabor'
]);

const DATE_FIELDS = new Set<FieldKey>([
  'dateOfInstallationRequestLetter',
  'dateOfInstallation',
  'endDateOfStandardWarranty',
  'extendedWarrantyStartDate',
  'endDateOfExtendedWarranty',
  'paymentRequestedDate'
]);

const normalizeKey = (raw: unknown): string =>
  String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const HEADER_TO_FIELD: Record<string, FieldKey> = Object.fromEntries(
  INSTALLATION_WARRANTY_HEADERS.map((h, i) => [normalizeKey(h), POSITIONAL_KEYS[i]])
) as Record<string, FieldKey>;

const HEADER_ALIASES: Record<string, FieldKey> = {
  sn: 'sn',
  sno: 'sn',
  srno: 'sn',
  no: 'sn',
  ponumber: 'po',
  purchaseorder: 'po',
  inbound: 'inboundNo',
  inboundnumber: 'inboundNo',
  matcode: 'materialCode',
  itemcode: 'materialCode',
  materialdescr: 'materialDescription',
  itemdescription: 'materialDescription',
  model: 'modelNo',
  manufacturer: 'manufacturerSupplierName',
  supplier: 'manufacturerSupplierName',
  manufacturersuppliername: 'manufacturerSupplierName',
  facilityname: 'healthFacilityName',
  healthfacility: 'healthFacilityName',
  currency: 'currencyForeign',
  lcnumber: 'lcNo',
  lcno: 'lcNo',
  remarks: 'remark'
};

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

const formatDateCell = (raw: unknown): string => {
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
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};

function parseAoaToRecords(aoa: unknown[][], sourceName: string): InstallationWarrantyRecord[] {
  if (!aoa || aoa.length === 0) return [];

  let headerIdx = -1;
  let colMap: Partial<Record<FieldKey, number>> = {};

  for (let r = 0; r < Math.min(aoa.length, 8); r++) {
    const row = aoa[r] || [];
    const found: Partial<Record<FieldKey, number>> = {};
    row.forEach((cell, cIdx) => {
      const norm = normalizeKey(cell);
      if (!norm) return;
      const field = HEADER_TO_FIELD[norm] || HEADER_ALIASES[norm];
      if (field && found[field] === undefined) {
        found[field] = cIdx;
      }
    });
    if (Object.keys(found).length >= 5) {
      headerIdx = r;
      colMap = found;
      break;
    }
  }

  let startRow = headerIdx + 1;
  if (headerIdx === -1) {
    headerIdx = 0;
    POSITIONAL_KEYS.forEach((key, idx) => {
      colMap[key] = idx;
    });
    const firstCellNorm = normalizeKey(aoa[0]?.[0]);
    startRow = firstCellNorm === 'sn' || firstCellNorm === 'sno' ? 1 : 0;
  }

  const nowIso = new Date().toISOString();
  const parsed: InstallationWarrantyRecord[] = [];

  for (let r = startRow; r < aoa.length; r++) {
    const row = aoa[r];
    if (!Array.isArray(row)) continue;

    const recordObj: Record<string, any> = {
      id: `iw-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`,
      uploadedAt: nowIso,
      sourceFile: sourceName
    };

    let hasAnyValue = false;
    POSITIONAL_KEYS.forEach((field) => {
      const idx = colMap[field];
      const raw = idx !== undefined ? row[idx] : undefined;
      if (NUMERIC_FIELDS.has(field)) {
        const num = parseNullableNumber(raw);
        recordObj[field] = num;
        if (num !== null) hasAnyValue = true;
      } else if (DATE_FIELDS.has(field)) {
        const txt = formatDateCell(raw);
        recordObj[field] = txt;
        if (txt) hasAnyValue = true;
      } else {
        const txt = cleanCellText(raw);
        recordObj[field] = txt;
        if (txt && field !== 'sn') hasAnyValue = true;
      }
    });

    if (!hasAnyValue) continue;
    if (
      String(recordObj.po || '').toLowerCase() === 'total' ||
      String(recordObj.materialCode || '').toLowerCase() === 'total' ||
      String(recordObj.materialDescription || '').toLowerCase() === 'total' ||
      String(recordObj.sn || '').toLowerCase() === 'total'
    ) {
      continue;
    }

    if (!recordObj.sn) recordObj.sn = parsed.length + 1;
    if (recordObj.totalPrice === null && recordObj.poQuantity !== null && recordObj.unitPrice !== null) {
      recordObj.totalPrice = recordObj.poQuantity * recordObj.unitPrice;
    }

    parsed.push(recordObj as InstallationWarrantyRecord);
  }

  return parsed;
}

export const InstallationWarrantyUploadModal: React.FC<InstallationWarrantyUploadModalProps> = ({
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
          setUploadError('No valid rows detected. Please make sure the file uses the 52-column Installation & Warranty format.');
          return;
        }
        onUploadRecords(parsed, uploadMode, file.name);
        onClose();
      } catch (err: any) {
        setUploadError(err?.message || 'Failed to parse uploaded file.');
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
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      setUploadError('Please paste tab-separated or comma-separated rows from Excel first.');
      return;
    }
    const aoa = lines.map((line) => (line.includes('\t') ? line.split('\t') : line.split(',')));
    const parsed = parseAoaToRecords(aoa, 'Pasted Table');
    if (parsed.length === 0) {
      setUploadError('Could not parse rows from the pasted text.');
      return;
    }
    onUploadRecords(parsed, uploadMode, 'Pasted Table');
    setRawPasteText('');
    onClose();
  };

  const handleDownloadTemplate = () => {
    const aoa: unknown[][] = [
      [...INSTALLATION_WARRANTY_HEADERS],
      [1, ...new Array(INSTALLATION_WARRANTY_HEADERS.length - 1).fill('')]
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = INSTALLATION_WARRANTY_HEADERS.map((h) => ({ wch: Math.max(14, Math.min(34, h.length + 3)) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Installation & Warranty');
    XLSX.writeFile(wb, 'Installation_and_Warranty_Template.xlsx');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-teal-600 text-white shadow-xs">
              <Upload className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Upload Installation &amp; Warranty Data</h3>
              <p className="text-xs text-slate-500">52-column installation tracking, warranty, turnkey &amp; payable format</p>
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
              className="border-2 border-dashed border-slate-300 hover:border-teal-500 rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-slate-50 hover:bg-teal-50/30 transition text-center group"
            >
              <div className="p-3 rounded-full bg-white shadow-xs group-hover:scale-105 transition">
                <FileSpreadsheet className="w-8 h-8 text-teal-600" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-800 block">Click to browse Excel (.xlsx / .xls) or CSV</span>
                <span className="text-[11px] text-slate-500">All 52 columns (PO, Warranty, Costs, Payables &amp; Status) sync immediately</span>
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
              placeholder="Paste copied Excel rows including the 52 headers..."
              className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-teal-500"
            />
            <button
              type="button"
              onClick={handlePasteImport}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white transition cursor-pointer shadow-xs"
            >
              Parse &amp; Save Pasted Rows
            </button>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="text-xs font-bold text-teal-700 hover:text-teal-800 flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download 52-Column Template</span>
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
