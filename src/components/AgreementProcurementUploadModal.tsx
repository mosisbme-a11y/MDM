import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Upload,
  Download,
  FileSpreadsheet,
  X,
  AlertTriangle
} from 'lucide-react';
import { AgreementProcurementRecord } from '../types';

interface AgreementProcurementUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadData: (records: AgreementProcurementRecord[], mode?: 'append' | 'replace') => void;
}

const parseNullableNumber = (raw: unknown): number | null => {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const str = String(raw).replace(/,/g, '').replace(/ETB/gi, '').trim();
  if (!str || str === '-') return null;
  const parsed = Number(str);
  return Number.isFinite(parsed) ? parsed : null;
};

const formatExcelDateCell = (raw: unknown): string => {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number' && raw > 10000 && raw < 80000) {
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
  return String(raw).trim();
};

const normalizeHeaderKey = (h: string): string =>
  h.toLowerCase().replace(/[^a-z0-9]/g, '');

const getFieldValue = (rowObj: Record<string, unknown>, candidates: string[]): unknown => {
  const entries = Object.entries(rowObj);
  for (const cand of candidates) {
    const exact = entries.find(([k]) => normalizeHeaderKey(k) === cand);
    if (exact && exact[1] !== undefined && exact[1] !== null && String(exact[1]).trim() !== '') {
      return exact[1];
    }
  }
  for (const cand of candidates) {
    const partial = entries.find(([k]) => normalizeHeaderKey(k).includes(cand));
    if (partial && partial[1] !== undefined && partial[1] !== null && String(partial[1]).trim() !== '') {
      return partial[1];
    }
  }
  return undefined;
};

function parseRawRowsToRecords(rows: Record<string, unknown>[], sourceName: string): AgreementProcurementRecord[] {
  const nowIso = new Date().toISOString();
  const parsed: AgreementProcurementRecord[] = [];

  rows.forEach((rawRow, idx) => {
    const agreementYearVal = getFieldValue(rawRow, ['agreementyear', 'year']);
    const executionDateVal = getFieldValue(rawRow, ['executiondate', 'execdate']);
    const facilityNameVal = getFieldValue(rawRow, ['facilityname', 'facility', 'healthfacility']);
    const totalContractVal = getFieldValue(rawRow, ['totalcontractvalue', 'contractvalue', 'totalvalue']);
    const advancePaymentVal = getFieldValue(rawRow, ['advancepayment', 'advance']);
    const amountVal = getFieldValue(rawRow, ['deliveredamount', 'amount', 'balance']);
    const additionalPaymentVal = getFieldValue(rawRow, ['additionalpayment', 'additional', 'extrapayment']);
    const deliveryDateVal = getFieldValue(rawRow, ['deliverydate', 'delivereddate']);
    const fulfillmentStatusVal = getFieldValue(rawRow, ['fulfillmentstatus', 'deliverystatus', 'status']);

    const facilityName = facilityNameVal !== undefined ? String(facilityNameVal).trim() : '';
    const agreementYear = agreementYearVal !== undefined ? String(agreementYearVal).trim() : '';
    const executionDate = formatExcelDateCell(executionDateVal);
    const deliveryDate = formatExcelDateCell(deliveryDateVal);
    const fulfillmentStatus = fulfillmentStatusVal !== undefined ? String(fulfillmentStatusVal).trim().replace(/\s+/g, ' ') : '';

    const totalContractValue = parseNullableNumber(totalContractVal);
    const advancePayment = parseNullableNumber(advancePaymentVal);
    const amount = parseNullableNumber(amountVal);
    const additionalPayment = parseNullableNumber(additionalPaymentVal);

    if (
      !facilityName &&
      !agreementYear &&
      !executionDate &&
      totalContractValue === null &&
      advancePayment === null &&
      amount === null &&
      additionalPayment === null
    ) {
      return;
    }
    if (facilityName.toLowerCase() === 'total' || agreementYear.toLowerCase() === 'total') {
      return;
    }

    parsed.push({
      id: `apr-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      agreementYear,
      executionDate,
      facilityName,
      totalContractValue,
      advancePayment,
      amount,
      additionalPayment,
      deliveryDate,
      fulfillmentStatus,
      uploadedAt: nowIso,
      sourceFile: sourceName
    });
  });

  return parsed;
}

export const AgreementProcurementUploadModal: React.FC<AgreementProcurementUploadModalProps> = ({
  isOpen,
  onClose,
  onUploadData
}) => {
  const [uploadTab, setUploadTab] = useState<'file' | 'paste'>('file');
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [rawPasteText, setRawPasteText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);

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
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
        const parsed = parseRawRowsToRecords(jsonRows, file.name);
        if (parsed.length === 0) {
          setUploadError(
            'No valid rows found. Please verify headers: S/N, Agreement Year, Execution Date, Facility Name, Total Contract Value, Advance Payment, Delivered Amount, Additional Payment, Remaining Amount, Delivery Date, Fulfillment Status.'
          );
          return;
        }
        onUploadData(parsed, uploadMode);
        onClose();
      } catch {
        setUploadError('Failed to parse Excel/CSV file. Make sure it is a valid .xlsx, .xls, or .csv spreadsheet.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handlePasteUpload = () => {
    setUploadError(null);
    const trimmed = rawPasteText.trim();
    if (!trimmed) {
      setUploadError('Please paste spreadsheet rows first.');
      return;
    }

    try {
      const wb = XLSX.read(trimmed, { type: 'string' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
      const parsed = parseRawRowsToRecords(jsonRows, 'Pasted Table Data');
      if (parsed.length === 0) {
        setUploadError(
          'Could not detect columns. Include the header row: S/N, Agreement Year, Execution Date, Facility Name, Total Contract Value, Advance Payment, Delivered Amount, Additional Payment, Remaining Amount, Delivery Date, Fulfillment Status.'
        );
        return;
      }
      onUploadData(parsed, uploadMode);
      setRawPasteText('');
      onClose();
    } catch {
      setUploadError('Could not parse pasted text. Copy directly from Excel including column headers.');
    }
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        'S/N': 1,
        'Agreement Year': '2012',
        'Execution Date': '2012',
        'Facility Name': 'BGRHB',
        'Total Contract Value': '',
        'Advance Payment': 3580000,
        'Delivered Amount': 3580000,
        'Additional Payment': '',
        'Remaining Amount': 0,
        'Delivery Date': '',
        'Fulfillment Status': 'Not Delivered'
      },
      {
        'S/N': 2,
        'Agreement Year': '2012',
        'Execution Date': '29/10/2012',
        'Facility Name': 'Ambo University',
        'Total Contract Value': 65000000,
        'Advance Payment': 82354461.96,
        'Delivered Amount': 82354461.96,
        'Additional Payment': 0,
        'Remaining Amount': 0,
        'Delivery Date': '',
        'Fulfillment Status': 'Delivered'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Agreement_Financial_Management');
    XLSX.writeFile(wb, 'Agreement_Financial_Management_Template.xlsx');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-500 text-white shadow-xs">
              <Upload className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Upload Agreement Financial Management</h3>
              <p className="text-xs text-slate-500">Upload spreadsheet matching your 11 financial agreement columns</p>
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

        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200 text-xs">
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
            <label className="border-2 border-dashed border-slate-300 hover:border-amber-500 rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-slate-50 hover:bg-amber-50/30 transition text-center group">
              <div className="p-3 rounded-full bg-white shadow-xs group-hover:scale-105 transition">
                <FileSpreadsheet className="w-8 h-8 text-amber-500" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-800 block">Click to browse Excel (.xlsx / .xls) or CSV</span>
                <span className="text-[11px] text-slate-500">Uploaded rows appear immediately inside Agreement Financial Management</span>
              </div>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200 text-[11px] text-amber-900 space-y-1">
              <span className="font-bold block">Expected Columns (Remaining Amount & Delivered Amount auto-calculate):</span>
              <p className="leading-relaxed">
                S/N, Agreement Year, Execution Date, Facility Name, Total Contract Value, Advance Payment, Delivered Amount, Additional Payment, Remaining Amount, Delivery Date, Fulfillment Status
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <textarea
              value={rawPasteText}
              onChange={(e) => setRawPasteText(e.target.value)}
              rows={8}
              placeholder={`Paste copied Excel rows including headers:\nS/N\tAgreement Year\tExecution Date\tFacility Name\tTotal Contract Value\tAdvance Payment\tDelivered Amount\tAdditional Payment\tRemaining Amount\tDelivery Date\tFulfillment Status`}
              className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={handlePasteUpload}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition cursor-pointer shadow-xs"
            >
              Parse &amp; Display Pasted Rows
            </button>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="text-xs font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Sample Template</span>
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
