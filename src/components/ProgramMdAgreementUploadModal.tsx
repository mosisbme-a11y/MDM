import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Upload,
  Download,
  FileSpreadsheet,
  X,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react';
import { ProgramMdRecord } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';

interface ProgramMdAgreementUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  onUploadProgramMdData: (
    records: ProgramMdRecord[],
    mode: 'append' | 'replace',
    files?: { name: string; url: string }[]
  ) => void;
}

function parseRowsToProgramMdRecords(rows: any[], fileName?: string): ProgramMdRecord[] {
  const records: ProgramMdRecord[] = [];
  const normalizeKey = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, '');

  rows.forEach((row, idx) => {
    if (!row || typeof row !== 'object') return;

    let sapPo = '';
    let itemDescription = '';
    let unit = 'PCS';
    let quantity = 0;
    let deliveryAmountEtb = 0;
    let supplier = '';
    let deviceOwner = '';
    let currentStatus = 'Active';
    let managementApproach = '';
    let requestYear: string | number = new Date().getFullYear().toString();

    Object.keys(row).forEach((rawKey) => {
      const norm = normalizeKey(rawKey);
      const val = row[rawKey];
      if (val === undefined || val === null) return;

      if (norm.includes('sappo') || norm.includes('ponumber') || norm === 'po' || norm.includes('purchaseorder') || norm.includes('sap')) {
        sapPo = String(val).trim();
      } else if (norm.includes('itemdescription') || norm.includes('materialdescription') || norm === 'description' || norm === 'item') {
        itemDescription = String(val).trim();
      } else if (norm === 'unit' || norm === 'uom' || norm.includes('unitofmeasure')) {
        unit = String(val).trim();
      } else if (norm.includes('quantity') || norm === 'qty') {
        quantity = Number(val) || 0;
      } else if (norm.includes('deliveryamount') || norm.includes('amountinetb') || norm.includes('etb') || norm.includes('deliverycost') || norm.includes('totalamount') || norm === 'amount') {
        deliveryAmountEtb = Number(val) || 0;
      } else if (norm.includes('supplier') || norm.includes('vendor')) {
        supplier = String(val).trim();
      } else if (norm.includes('deviceowner') || norm.includes('owner') || norm.includes('facility') || norm.includes('healthfacility') || norm.includes('hospital')) {
        deviceOwner = String(val).trim();
      } else if (norm.includes('currentstatus') || norm === 'status' || norm === 'stage') {
        currentStatus = String(val).trim();
      } else if (norm.includes('managementapproach') || norm.includes('approach') || norm.includes('strategy')) {
        managementApproach = String(val).trim();
      } else if (norm.includes('requestyear') || norm === 'year' || norm.includes('reqyear')) {
        requestYear = String(val).trim();
      }
    });

    if (itemDescription || sapPo || supplier || deviceOwner) {
      records.push({
        id: `pmd-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
        sapPo,
        itemDescription: itemDescription || 'Medical Device Equipment Requisition',
        unit: unit || 'PCS',
        quantity,
        deliveryAmountEtb: deliveryAmountEtb || 0,
        supplier,
        deviceOwner: deviceOwner || 'Health Facility',
        currentStatus: currentStatus || 'Active',
        managementApproach: managementApproach || 'Standard Procurement',
        requestYear: String(requestYear || new Date().getFullYear()),
        uploadedAt: new Date().toISOString(),
        sourceFile: fileName || 'Uploaded File'
      });
    }
  });

  return records;
}

export const ProgramMdAgreementUploadModal: React.FC<ProgramMdAgreementUploadModalProps> = ({
  isOpen,
  onClose,
  title = 'Upload Program MD Agreement & HP Procurement File (10 Columns)',
  onUploadProgramMdData
}) => {
  const [uploadTab, setUploadTab] = useState<'file' | 'paste'>('file');
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('append');
  const [rawPastedText, setRawPastedText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewRecords, setPreviewRecords] = useState<ProgramMdRecord[]>([]);
  const [selectedFileName, setSelectedFileName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setSelectedFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet);
        if (!rows || rows.length === 0) {
          setUploadError('The selected spreadsheet appears to be empty.');
          return;
        }
        const parsed = parseRowsToProgramMdRecords(rows, file.name);
        if (parsed.length === 0) {
          setUploadError(
            'Could not find valid columns. Required: SAP PO, Item Description, Unit, Quantity, Delivery Amount in ETB, Supplier, Device Owner, Current Status, Management Approach, Request Year.'
          );
          return;
        }
        setPreviewRecords(parsed);
      } catch (err: any) {
        setUploadError(`Failed to parse file: ${err?.message || err}`);
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleParsePasted = () => {
    setUploadError(null);
    const trimmed = rawPastedText.trim();
    if (!trimmed) {
      setUploadError('Please paste spreadsheet rows including headers first.');
      return;
    }
    const lines = trimmed.split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length < 2) {
      setUploadError('Pasted text must include a header line and at least one data row.');
      return;
    }
    const delimiter = lines[0].includes('\t') ? '\t' : ',';
    const headers = lines[0].split(delimiter).map(h => h.trim().replace(/^["']|["']$/g, ''));
    const rows: any[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(delimiter).map(c => c.trim().replace(/^["']|["']$/g, ''));
      const rowObj: Record<string, any> = {};
      headers.forEach((h, hIdx) => {
        rowObj[h] = cols[hIdx] ?? '';
      });
      rows.push(rowObj);
    }
    const parsed = parseRowsToProgramMdRecords(rows, 'Pasted Data');
    if (parsed.length === 0) {
      setUploadError('Could not detect valid Program MD columns from pasted rows.');
      return;
    }
    setSelectedFileName('Pasted Agreement Data');
    setPreviewRecords(parsed);
  };

  const handleConfirm = () => {
    if (previewRecords.length === 0) return;
    onUploadProgramMdData(previewRecords, uploadMode, [{ name: selectedFileName || 'Agreement_Upload.xlsx', url: '' }]);
    setPreviewRecords([]);
    setRawPastedText('');
    onClose();
  };

  const handleDownloadTemplate = () => {
    const sample = [
      {
        'SAP PO': '4500001429',
        'Item Description': 'X-ray, Fluoroscopy, C-arm, Digital',
        'Unit': 'Each',
        'Quantity': 1,
        'Delivery Amount in ETB': 20610000,
        'Supplier': 'BOSTON MEDICAL FZE.',
        'Device Owner': 'Specialized Teaching Hospital',
        'Current Status': 'Active',
        'Management Approach': 'Turnkey Delivery',
        'Request Year': new Date().getFullYear().toString()
      }
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Program MD Agreement');
    XLSX.writeFile(wb, 'Program_MD_Agreement_10Cols_Template.xlsx');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">{title}</h3>
              <p className="text-xs text-slate-500">Syncs directly to Agreement &amp; HP Program MD Requisition Tables</p>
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

        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUploadTab('file')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                uploadTab === 'file' ? 'bg-white text-slate-900 shadow-xs border border-slate-200' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Upload Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => setUploadTab('paste')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                uploadTab === 'paste' ? 'bg-white text-slate-900 shadow-xs border border-slate-200' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Paste From Excel
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-600">Mode:</span>
            <button
              type="button"
              onClick={() => setUploadMode('replace')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                uploadMode === 'replace' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              Replace All
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('append')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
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

        {uploadTab === 'file' ? (
          <div className="space-y-3">
            <label
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-6 flex flex-col items-center justify-center gap-2 cursor-pointer bg-slate-50 hover:bg-blue-50/30 transition text-center"
            >
              <Upload className="w-8 h-8 text-blue-600" />
              <span className="text-xs font-bold text-slate-800">
                {selectedFileName ? `Selected: ${selectedFileName}` : 'Click to browse Excel (.xlsx / .xls) or CSV'}
              </span>
              <span className="text-[11px] text-slate-500">
                10 Columns: SAP PO, Item Description, Unit, Quantity, Delivery Amount in ETB, Supplier, Device Owner, Current Status, Management Approach, Request Year
              </span>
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
          <div className="space-y-2.5">
            <textarea
              value={rawPastedText}
              onChange={(e) => setRawPastedText(e.target.value)}
              rows={7}
              placeholder="Paste tab-separated rows copied from Excel including headers..."
              className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={handleParsePasted}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              Parse Pasted Rows
            </button>
          </div>
        )}

        {previewRecords.length > 0 && (
          <div className="space-y-2">
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Detected {previewRecords.length} Agreement / Program MD rows ready to import.</span>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-[11px] text-left">
                <thead className="bg-slate-100 text-slate-700 font-bold">
                  <tr>
                    <th className="px-2 py-1.5">SAP PO</th>
                    <th className="px-2 py-1.5">Item Description</th>
                    <th className="px-2 py-1.5">Unit</th>
                    <th className="px-2 py-1.5 text-right">Qty</th>
                    <th className="px-2 py-1.5 text-right">Amount (ETB)</th>
                    <th className="px-2 py-1.5">Supplier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewRecords.slice(0, 5).map((r) => (
                    <tr key={r.id}>
                      <td className="px-2 py-1.5 font-mono">{r.sapPo}</td>
                      <td className="px-2 py-1.5 max-w-[200px] truncate">{r.itemDescription}</td>
                      <td className="px-2 py-1.5">{r.unit}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{formatNumber(r.quantity)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{formatCurrency(r.deliveryAmountEtb)}</td>
                      <td className="px-2 py-1.5 max-w-[160px] truncate">{r.supplier}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="text-xs font-bold text-blue-700 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download 10-Column Template</span>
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
              disabled={previewRecords.length === 0}
              onClick={handleConfirm}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white cursor-pointer"
            >
              Confirm Upload ({previewRecords.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
