import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import {
  Upload,
  FileSpreadsheet,
  X,
  AlertTriangle,
  CheckCircle2,
  Download
} from 'lucide-react';
import {
  DspRequestTemplateRow,
  TODAY_ISO_DATE,
  downloadDspRequestTemplateExcel
} from '../data/defaultDspRequestTemplateData';

interface DspRequestTemplateUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (count: number) => void;
}

export const DspRequestTemplateUploadModal: React.FC<DspRequestTemplateUploadModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [parsedUploadRows, setParsedUploadRows] = useState<DspRequestTemplateRow[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const processUploadedData = (rows: any[], explicitHeaders?: string[]) => {
    if (!rows || rows.length === 0) {
      setUploadError('Uploaded file contains no data rows.');
      return;
    }

    const detectedHeaders =
      explicitHeaders && explicitHeaders.length > 0
        ? explicitHeaders
        : Array.from(
            rows.reduce((set: Set<string>, r: any) => {
              Object.keys(r || {}).forEach((k) => {
                if (k && !k.startsWith('__EMPTY')) set.add(k);
              });
              return set;
            }, new Set<string>())
          );

    const mappedRows: DspRequestTemplateRow[] = [];

    rows.forEach((row, idx) => {
      const getVal = (possibleKeys: string[]) => {
        for (const k of possibleKeys) {
          for (const rowKey of Object.keys(row)) {
            if (rowKey.trim().toLowerCase() === k.trim().toLowerCase()) {
              return row[rowKey];
            }
          }
        }
        return '';
      };

      const rawSn = getVal(['S/N', 'Sr. No', 'Sr No', 'No', '#']);
      const material = String(getVal(['Material', 'Material Code', 'Item Code', 'Item No', 'Material Number']) ?? '').trim();
      const materialDescription = String(getVal(['Material Description', 'Description', 'Item Description', 'Equipment Name']) ?? '').trim();
      const rawQty = getVal(['Qty', 'Quantity', 'Unrestricted Stock', 'Stock Qty']);
      const qty = rawQty !== '' && rawQty !== null && rawQty !== undefined ? Number(rawQty) || 0 : 0;
      const rawAmt = getVal(['Total Amount', 'Amount', 'Total Value', 'Current Value (ETB)', 'Total Price']);
      const totalAmount = rawAmt !== '' && rawAmt !== null && rawAmt !== undefined ? Number(rawAmt) || 0 : 0;
      const valuationTypeDesc = String(getVal(['Valuation Type Desc', 'Valuation Type', 'Manufacturer', 'Supplier', 'Make']) ?? '').trim();
      const wbsElement = String(getVal(['WBS Element', 'WBS', 'Project Code', 'Grant Ref']) ?? '').trim();
      const budgetSource = String(getVal(['Budget Source', 'Funding Source', 'Donor', 'Budget']) ?? '').trim();
      const requestDate = String(getVal(['Request Date', 'Date']) ?? '').trim();
      const dspRequestTo = String(getVal(['DSP request to', 'DSP Request To', 'Target', 'DSP Target', 'Recipient']) ?? '').trim();

      const hasAnyValue = Object.values(row || {}).some((v) => String(v ?? '').trim() !== '');
      if (hasAnyValue) {
        const cleanRawRow: Record<string, any> = {};
        detectedHeaders.forEach((col) => {
          cleanRawRow[col] = row[col] ?? '';
        });

        mappedRows.push({
          id: `uploaded-row-${idx}-${Date.now()}`,
          srNo: Number(rawSn) || idx + 1,
          material: material || String(cleanRawRow[detectedHeaders[1]] ?? cleanRawRow[detectedHeaders[0]] ?? `MAT-${1000 + idx}`).trim(),
          materialDescription: materialDescription || String(cleanRawRow[detectedHeaders[2]] ?? '').trim(),
          qty,
          totalAmount,
          valuationTypeDesc,
          wbsElement,
          budgetSource,
          requestDate: requestDate || TODAY_ISO_DATE,
          dspRequestTo: dspRequestTo || 'MOH',
          rawColumns: detectedHeaders.length > 0 ? detectedHeaders : undefined,
          rawRowData: detectedHeaders.length > 0 ? cleanRawRow : undefined
        });
      }
    });

    if (mappedRows.length === 0) {
      setUploadError('Could not find recognizable rows in the uploaded file.');
      return;
    }

    setParsedUploadRows(mappedRows);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    const reader = new FileReader();

    if (file.name.endsWith('.csv')) {
      reader.onload = (event) => {
        try {
          const csvText = event.target?.result as string;
          Papa.parse(csvText, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
              processUploadedData(results.data, results.meta?.fields);
            },
            error: (err: any) => {
              setUploadError(`CSV Parse Error: ${err.message}`);
            }
          });
        } catch (err: any) {
          setUploadError(`Failed to read CSV: ${err.message}`);
        }
      };
      reader.readAsText(file);
    } else {
      reader.onload = (event) => {
        try {
          const data = new Uint8Array(event.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const headerAoa = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1 });
          const headerFields = Array.isArray(headerAoa?.[0])
            ? headerAoa[0].map((h: any) => String(h ?? '').trim()).filter(Boolean)
            : undefined;
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
          processUploadedData(jsonData, headerFields);
        } catch (err: any) {
          setUploadError(`Failed to parse Excel file: ${err.message}`);
        }
      };
      reader.readAsArrayBuffer(file);
    }
  };

  const handleApply = () => {
    if (parsedUploadRows.length === 0) return;
    let existing: DspRequestTemplateRow[] = [];
    try {
      const saved = localStorage.getItem('epss_dsp_request_moh_rows');
      if (saved) existing = JSON.parse(saved);
    } catch {}

    const finalRows =
      uploadMode === 'replace'
        ? parsedUploadRows.map((r, idx) => ({
            ...r,
            srNo: r.srNo || idx + 1,
            requestDate: r.requestDate || TODAY_ISO_DATE,
            dspRequestTo: r.dspRequestTo || 'MOH'
          }))
        : [
            ...existing,
            ...parsedUploadRows.map((r, idx) => ({
              ...r,
              srNo: r.srNo || existing.length + idx + 1,
              requestDate: r.requestDate || TODAY_ISO_DATE,
              dspRequestTo: r.dspRequestTo || 'MOH'
            }))
          ];

    try {
      localStorage.setItem('epss_dsp_request_moh_rows', JSON.stringify(finalRows));
    } catch {}
    window.dispatchEvent(new CustomEvent('epss:dsp_request_rows_updated', { detail: finalRows }));

    onSuccess?.(parsedUploadRows.length);
    setParsedUploadRows([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Upload DSP Request to MOH Template (10 Columns)</h3>
              <p className="text-xs text-slate-500">Loads Program (HP) equipment requisition items into Stage 1.1</p>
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
              Replace Template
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

        {uploadError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{uploadError}</span>
          </div>
        )}

        <label
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-slate-50 hover:bg-indigo-50/30 transition text-center"
        >
          <Upload className="w-8 h-8 text-indigo-600" />
          <div>
            <span className="text-xs font-bold text-slate-800 block">Click to browse Excel (.xlsx / .xls) or CSV</span>
            <span className="text-[11px] text-slate-500">
              S/N, Material, Material Description, Qty, Total Amount, Valuation Type Desc, WBS Element, Budget Source, Request Date, DSP request to
            </span>
          </div>
        </label>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileUpload}
          className="hidden"
        />

        {parsedUploadRows.length > 0 && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Parsed {parsedUploadRows.length} DSP Request rows ready to apply.</span>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => downloadDspRequestTemplateExcel([])}
            className="text-xs font-bold text-indigo-700 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Blank Template</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={parsedUploadRows.length === 0}
              onClick={handleApply}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white cursor-pointer"
            >
              Apply ({parsedUploadRows.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
