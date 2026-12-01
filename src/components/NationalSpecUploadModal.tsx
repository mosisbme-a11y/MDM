import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Upload,
  Download,
  FileSpreadsheet,
  X,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck
} from 'lucide-react';
import { NationalSpecField, NationalSpecRecord } from '../types';

interface NationalSpecUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadRecords: (records: NationalSpecRecord[], mode: 'append' | 'replace', fileName?: string) => void;
}

const normalizeHeader = (h: string): string =>
  String(h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

function extractSheetRows(sheet: XLSX.WorkSheet): any[][] {
  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as any[][];
  const merges = sheet['!merges'] || [];
  merges.forEach((m) => {
    const topVal = aoa[m.s.r]?.[m.s.c];
    if (topVal === undefined || topVal === '') return;
    for (let r = m.s.r; r <= m.e.r; r++) {
      if (!aoa[r]) continue;
      for (let c = m.s.c; c <= m.e.c; c++) {
        if (aoa[r][c] === undefined || aoa[r][c] === '') {
          aoa[r][c] = topVal;
        }
      }
    }
  });
  return aoa;
}

function parseWorkbookToNationalSpecRecords(
  workbook: XLSX.WorkBook,
  fileName: string
): NationalSpecRecord[] {
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];

  const aoa = extractSheetRows(workbook.Sheets[firstSheetName]);
  if (!aoa || aoa.length === 0) return [];

  // Scan first 10 rows to locate the table header row (supports Excel templates with a top title/banner row)
  let headerRowIdx = -1;
  let snColIdx = -1;
  let itemNameColIdx = -1;
  let categoryColIdx = -1;
  let actionColIdx = -1;

  for (let r = 0; r < Math.min(aoa.length, 10); r++) {
    const row = aoa[r];
    if (!Array.isArray(row)) continue;

    let tmpSn = -1;
    let tmpItem = -1;
    let tmpCat = -1;
    let tmpAction = -1;

    row.forEach((cell, idx) => {
      const raw = String(cell || '').trim();
      const norm = normalizeHeader(raw);
      if (!norm) return;

      if (norm === 'sn' || norm === 'sno' || norm === 'no' || norm === 'serialno' || norm === 'serialnumber' || norm === 'itemno') {
        if (tmpSn === -1) tmpSn = idx;
      } else if (
        norm === 'genericname' ||
        norm === 'genericnameofitem' ||
        norm === 'genericnameofitems' ||
        norm === 'genericitemname' ||
        norm === 'itemgenericname' ||
        norm === 'equipmentgenericname' ||
        norm === 'medicaldevicegenericname' ||
        norm === 'generic' ||
        norm === 'nameofitem' ||
        norm === 'nameoftheitem' ||
        norm === 'itemname' ||
        norm === 'devicename' ||
        norm === 'equipmentname' ||
        norm === 'medicaldevicename' ||
        norm === 'itemdescription' ||
        norm === 'description' ||
        norm === 'item' ||
        norm.includes('genericname')
      ) {
        if (tmpItem === -1) tmpItem = idx;
      } else if (
        norm === 'category' ||
        norm === 'itemcategory' ||
        norm === 'devicecategory' ||
        norm === 'equipmentcategory' ||
        norm === 'medicaldevicecategory' ||
        norm === 'productcategory' ||
        norm === 'group' ||
        norm === 'classification' ||
        norm === 'section' ||
        norm === 'department' ||
        norm.includes('category')
      ) {
        if (tmpCat === -1) tmpCat = idx;
      } else if (norm === 'action' || norm === 'actions') {
        if (tmpAction === -1) tmpAction = idx;
      }
    });

    if (tmpItem !== -1 || (tmpSn !== -1 && tmpCat !== -1)) {
      headerRowIdx = r;
      snColIdx = tmpSn;
      itemNameColIdx = tmpItem;
      categoryColIdx = tmpCat;
      actionColIdx = tmpAction;
      break;
    }
  }

  // Fallback to first non-empty row if headers weren't explicit
  if (headerRowIdx === -1) {
    headerRowIdx = aoa.findIndex((row) => Array.isArray(row) && row.some((c) => String(c || '').trim() !== ''));
    if (headerRowIdx === -1) return [];
    const fallbackRow = aoa[headerRowIdx];
    snColIdx = 0;
    itemNameColIdx = fallbackRow.length > 1 ? 1 : 0;
    categoryColIdx = fallbackRow.length > 2 ? 2 : -1;
  }

  const headerCells = (aoa[headerRowIdx] || []).map((c, idx) => {
    const label = String(c || '').trim();
    return label || `Column ${idx + 1}`;
  });

  // Index secondary sheets (if the workbook stores per-item specification sheets)
  const secondarySheets = workbook.SheetNames.slice(1).map((name) => ({
    name,
    norm: normalizeHeader(name),
    aoa: extractSheetRows(workbook.Sheets[name])
  }));

  const findMatchingSheetSpec = (itemName: string, sn: string, actionText: string): NationalSpecField[] => {
    if (secondarySheets.length === 0) return [];
    const normItem = normalizeHeader(itemName);
    const normSn = normalizeHeader(sn);
    const normAction = normalizeHeader(actionText);

    const matched = secondarySheets.find((s) =>
      (normAction && (s.norm === normAction || s.norm.includes(normAction))) ||
      (normItem && (s.norm === normItem || (normItem.length >= 4 && (s.norm.includes(normItem) || normItem.includes(s.norm))))) ||
      (normSn && s.norm === normSn)
    );
    if (!matched) return [];

    const extra: NationalSpecField[] = [];
    matched.aoa.forEach((sRow) => {
      if (!Array.isArray(sRow)) return;
      const cells = sRow.map((c) => String(c || '').trim()).filter(Boolean);
      if (cells.length >= 2) {
        extra.push({ label: cells[0], value: cells.slice(1).join(' — ') });
      } else if (cells.length === 1) {
        extra.push({ label: 'Specification Detail', value: cells[0] });
      }
    });
    return extra;
  };

  const records: NationalSpecRecord[] = [];
  const nowIso = new Date().toISOString();

  for (let r = headerRowIdx + 1; r < aoa.length; r++) {
    const row = aoa[r];
    if (!Array.isArray(row)) continue;
    const hasAnyValue = row.some((c) => String(c || '').trim() !== '');
    if (!hasAnyValue) continue;

    const rawItemName = itemNameColIdx >= 0 ? String(row[itemNameColIdx] || '').trim() : '';
    const rawSn = snColIdx >= 0 ? String(row[snColIdx] || '').trim() : '';
    const rawCategory = categoryColIdx >= 0 ? String(row[categoryColIdx] || '').trim() : '';
    const rawAction = actionColIdx >= 0 ? String(row[actionColIdx] || '').trim() : '';

    // Skip duplicate repeated header rows inside sheets
    const normItemCell = normalizeHeader(rawItemName);
    if (
      normItemCell === 'itemname' ||
      normItemCell === 'genericname' ||
      normItemCell === 'genericnameofitem' ||
      normalizeHeader(rawSn) === 'sn'
    ) {
      continue;
    }

    const itemName = rawItemName || String(row.find((c, i) => i !== snColIdx && String(c || '').trim() !== '') || '').trim();
    if (!itemName) continue;

    const sn = rawSn || String(records.length + 1);
    const category = rawCategory;

    const specFields: NationalSpecField[] = [];
    const primarySpecChunks: string[] = [];

    headerCells.forEach((colLabel, colIdx) => {
      if (colIdx === snColIdx || colIdx === itemNameColIdx || colIdx === categoryColIdx) return;
      const cellVal = String(row[colIdx] || '').trim();
      if (!cellVal) return;

      // If Action column only contains placeholder words like "View" or "Detail", skip clutter unless meaningful
      if (colIdx === actionColIdx && /^(view|detail|details|open|click|spec|specs)$/i.test(cellVal)) {
        return;
      }

      specFields.push({ label: colLabel, value: cellVal });
      const normCol = normalizeHeader(colLabel);
      if (
        normCol.includes('spec') ||
        normCol.includes('technical') ||
        normCol.includes('requirement') ||
        normCol.includes('detail') ||
        normCol.includes('feature') ||
        normCol.includes('parameter')
      ) {
        primarySpecChunks.push(`${colLabel}:\n${cellVal}`);
      }
    });

    // Attach any matching secondary sheet specs if present
    const linkedSheetFields = findMatchingSheetSpec(itemName, sn, rawAction);
    linkedSheetFields.forEach((f) => specFields.push(f));

    const fullSpecification =
      primarySpecChunks.length > 0
        ? primarySpecChunks.join('\n\n')
        : specFields.map((f) => `${f.label}: ${f.value}`).join('\n');

    records.push({
      id: `natspec-${Date.now()}-${r}-${Math.random().toString(36).substring(2, 7)}`,
      sn,
      itemName,
      category,
      fullSpecification,
      specFields,
      uploadedAt: nowIso,
      sourceFile: fileName
    });
  }

  return records;
}

function parseRowsArrayToNationalSpecRecords(rows: Record<string, any>[], sourceName: string): NationalSpecRecord[] {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'National_Spec');
  return parseWorkbookToNationalSpecRecords(wb, sourceName);
}

export const NationalSpecUploadModal: React.FC<NationalSpecUploadModalProps> = ({
  isOpen,
  onClose,
  onUploadRecords
}) => {
  const [uploadTab, setUploadTab] = useState<'file' | 'paste'>('file');
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [rawPastedText, setRawPastedText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewRecords, setPreviewRecords] = useState<NationalSpecRecord[]>([]);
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
        const parsed = parseWorkbookToNationalSpecRecords(workbook, file.name);
        if (parsed.length === 0) {
          setUploadError(
            'Could not find valid National Spec columns. Expected columns: S/N, Item Name, Category (plus your specification columns).'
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
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setUploadError('Pasted text must include a header row and at least one item row.');
      return;
    }
    const delimiter = lines[0].includes('\t') ? '\t' : ',';
    const headers = lines[0].split(delimiter).map((h) => h.trim().replace(/^["']|["']$/g, ''));
    const rows: Record<string, any>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(delimiter).map((c) => c.trim().replace(/^["']|["']$/g, ''));
      const rowObj: Record<string, any> = {};
      headers.forEach((h, hIdx) => {
        rowObj[h] = cols[hIdx] ?? '';
      });
      rows.push(rowObj);
    }
    const parsed = parseRowsArrayToNationalSpecRecords(rows, 'Pasted National Spec Data');
    if (parsed.length === 0) {
      setUploadError('Could not detect S/N, Item Name, or Category columns from the pasted text.');
      return;
    }
    setSelectedFileName('Pasted National Spec Data');
    setPreviewRecords(parsed);
  };

  const handleConfirmUpload = () => {
    if (previewRecords.length === 0) return;
    onUploadRecords(previewRecords, uploadMode, selectedFileName || 'National_Spec_Upload.xlsx');
    setPreviewRecords([]);
    setRawPastedText('');
    setSelectedFileName('');
    onClose();
  };

  const handleDownloadTemplate = () => {
    const sample = [
      {
        'S/N': 1,
        'Item Name': 'Patient Monitor - Multiparameter (ICU)',
        'Category': 'Monitoring & Diagnostic',
        'Technical Specification':
          '12.1" high-resolution color TFT display; 5-lead ECG, NIBP, SpO2, Temp, Resp, IBP; Built-in thermal recorder; 4-hour rechargeable Li-ion battery.',
        'Intended Use': 'Continuous bedside vital signs monitoring for ICU, OR, and Emergency units.',
        'Power Supply': '100-240V AC, 50/60Hz with internal battery backup',
        'Accessories': 'Adult/Pediatric/Neonatal SpO2 sensors, NIBP cuffs (3 sizes), ECG cable, 2 rolls thermal paper',
        'Standards & Certification': 'ISO 13485, CE Marked or US FDA Cleared',
        'Action': 'View Spec'
      },
      {
        'S/N': 2,
        'Item Name': 'Anesthesia Machine with Ventilator',
        'Category': 'Operating Theatre',
        'Technical Specification':
          'Integrated electronic anesthesia ventilator (VCV, PCV, SIMV, PSV); Dual vaporizer mount; O2/N2O/Air flowmeters with hypoxic guard; CO2 absorber.',
        'Intended Use': 'Administration of inhalational anesthesia and mechanical ventilation in operating rooms.',
        'Power Supply': '220-240V AC, 50Hz with 90-minute backup battery',
        'Accessories': 'Breathing circuits, reservoir bags, masks (Adult/Pediatric), scavenging hose',
        'Standards & Certification': 'ISO 80601-2-13, CE / FDA',
        'Action': 'View Spec'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'National_Spec');
    XLSX.writeFile(wb, 'EPSS_National_Spec_Template.xlsx');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-slate-900 px-6 py-4 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/20 border border-emerald-500/30 rounded-xl text-emerald-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">Upload National Spec Dataset</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Columns: S/N, Item Name, Category &amp; Full Specification columns (Excel / CSV)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
          {/* Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUploadTab('file')}
                className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                  uploadTab === 'file' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-300'
                }`}
              >
                Upload Excel / CSV File
              </button>
              <button
                type="button"
                onClick={() => setUploadTab('paste')}
                className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                  uploadTab === 'paste' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-300'
                }`}
              >
                Paste Rows
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={uploadMode}
                onChange={(e) => setUploadMode(e.target.value as 'replace' | 'append')}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
              >
                <option value="replace">Replace Existing National Spec</option>
                <option value="append">Append to Existing National Spec</option>
              </select>

              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Template</span>
              </button>
            </div>
          </div>

          {uploadError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl flex items-start gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadTab === 'file' ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50 hover:bg-emerald-50/30 rounded-2xl p-8 text-center cursor-pointer transition"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.ods"
                onChange={handleFileUpload}
                className="hidden"
              />
              <FileSpreadsheet className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
              <div className="text-sm font-bold text-slate-900">
                {selectedFileName ? `Selected: ${selectedFileName}` : 'Click to select National Spec Excel / CSV file'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Extracts S/N, Item Name &amp; Category for the list view, and keeps all specification columns ready when an item is clicked.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <textarea
                rows={7}
                value={rawPastedText}
                onChange={(e) => setRawPastedText(e.target.value)}
                placeholder={'S/N\tItem Name\tCategory\tTechnical Specification\n1\tPatient Monitor\tICU Equipment\t12.1 inch TFT display...'}
                className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl font-mono text-xs text-slate-800 focus:outline-hidden focus:border-emerald-600"
              />
              <button
                type="button"
                onClick={handleParsePasted}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
              >
                Parse Pasted National Spec
              </button>
            </div>
          )}

          {/* Preview */}
          {previewRecords.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>{previewRecords.length} National Spec items parsed and ready to upload</span>
                </div>
              </div>
              <div className="border border-slate-300 max-h-60 overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 border-b border-slate-300 sticky top-0 font-bold text-slate-800">
                    <tr>
                      <th className="py-2 px-3 border-r border-slate-300 w-16">S/N</th>
                      <th className="py-2 px-3 border-r border-slate-300">Item Name</th>
                      <th className="py-2 px-3 border-r border-slate-300">Category</th>
                      <th className="py-2 px-3 text-center">Detected Spec Fields</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {previewRecords.slice(0, 25).map((rec, i) => (
                      <tr key={rec.id || i} className="hover:bg-slate-50">
                        <td className="py-1.5 px-3 border-r border-slate-200 font-mono text-slate-600">{rec.sn}</td>
                        <td className="py-1.5 px-3 border-r border-slate-200 font-semibold text-slate-900">{rec.itemName}</td>
                        <td className="py-1.5 px-3 border-r border-slate-200 text-slate-700">{rec.category || 'Uncategorized'}</td>
                        <td className="py-1.5 px-3 text-center font-mono text-emerald-700 font-semibold">
                          {rec.specFields?.length || 0} fields
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {previewRecords.length > 25 && (
                <p className="text-[11px] text-slate-500">Showing first 25 of {previewRecords.length} parsed items.</p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={previewRecords.length === 0}
            onClick={handleConfirmUpload}
            className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              previewRecords.length > 0
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>Save {previewRecords.length > 0 ? `${previewRecords.length} Items` : 'National Spec'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
