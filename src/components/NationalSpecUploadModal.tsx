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

function normalizeSheetCategoryName(sheetName: string): string | null {
  const clean = String(sheetName || '').trim();
  const norm = normalizeHeader(clean);
  if (norm === 'th' || norm === 'tertiaryhospital' || norm === 'tertiaryhospitals') return 'TH';
  if (
    norm === 'phhc' ||
    norm === 'phandhc' ||
    norm === 'primaryhospitalandhealthcenter' ||
    norm === 'primaryhospitalhealthcenter' ||
    norm === 'ph' ||
    norm === 'hc'
  ) {
    return 'PH&HC';
  }
  if (norm === 'gh' || norm === 'generalhospital' || norm === 'generalhospitals') return 'GH';
  return null;
}

function isTruthyMarker(val: string): boolean {
  const trimmed = String(val || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return !['no', 'false', '0', '-', '--', 'n/a', 'na', 'none'].includes(lower);
}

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

interface DetectedColumns {
  headerRowIdx: number;
  snColIdx: number;
  itemNameColIdx: number;
  categoryColIdx: number;
  actionColIdx: number;
  thColIdx: number;
  phHcColIdx: number;
  ghColIdx: number;
}

function detectTableColumns(aoa: any[][]): DetectedColumns {
  let headerRowIdx = -1;
  let snColIdx = -1;
  let itemNameColIdx = -1;
  let categoryColIdx = -1;
  let actionColIdx = -1;
  let thColIdx = -1;
  let phHcColIdx = -1;
  let ghColIdx = -1;

  for (let r = 0; r < Math.min(aoa.length, 12); r++) {
    const row = aoa[r];
    if (!Array.isArray(row)) continue;

    let tmpSn = -1;
    let tmpItem = -1;
    let tmpCat = -1;
    let tmpAction = -1;
    let tmpTh = -1;
    let tmpPhHc = -1;
    let tmpGh = -1;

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
        norm === 'facilitylevel' ||
        norm === 'level' ||
        norm === 'group' ||
        norm === 'classification' ||
        norm === 'section' ||
        norm === 'department' ||
        norm.includes('category')
      ) {
        if (tmpCat === -1) tmpCat = idx;
      } else if (norm === 'action' || norm === 'actions') {
        if (tmpAction === -1) tmpAction = idx;
      } else if (norm === 'th' || norm === 'tertiaryhospital') {
        if (tmpTh === -1) tmpTh = idx;
      } else if (norm === 'phhc' || norm === 'phandhc' || norm === 'primaryhospitalandhealthcenter') {
        if (tmpPhHc === -1) tmpPhHc = idx;
      } else if (norm === 'gh' || norm === 'generalhospital') {
        if (tmpGh === -1) tmpGh = idx;
      }
    });

    const hasLevelCols = tmpTh !== -1 || tmpPhHc !== -1 || tmpGh !== -1;
    if (tmpItem !== -1 || (tmpSn !== -1 && (tmpCat !== -1 || hasLevelCols))) {
      headerRowIdx = r;
      snColIdx = tmpSn;
      itemNameColIdx = tmpItem;
      categoryColIdx = tmpCat;
      actionColIdx = tmpAction;
      thColIdx = tmpTh;
      phHcColIdx = tmpPhHc;
      ghColIdx = tmpGh;
      break;
    }
  }

  return {
    headerRowIdx,
    snColIdx,
    itemNameColIdx,
    categoryColIdx,
    actionColIdx,
    thColIdx,
    phHcColIdx,
    ghColIdx
  };
}

function parseHyperlinkTarget(target: string): { sheetName: string; rowIdx: number } | null {
  if (!target || typeof target !== 'string') return null;
  let cleaned = target.trim();
  if (cleaned.startsWith('#')) cleaned = cleaned.slice(1);
  const bangIdx = cleaned.lastIndexOf('!');
  if (bangIdx === -1) return null;
  let sheetPart = cleaned.slice(0, bangIdx).trim();
  if (sheetPart.startsWith("'") && sheetPart.endsWith("'")) {
    sheetPart = sheetPart.slice(1, -1).replace(/''/g, "'");
  }
  const cellPart = cleaned.slice(bangIdx + 1).trim();
  const rowMatch = cellPart.match(/(\d+)/);
  const rowIdx = rowMatch ? Math.max(0, parseInt(rowMatch[1], 10) - 1) : 0;
  return { sheetName: sheetPart, rowIdx };
}

function extractSpecFieldsFromTargetSheet(aoa: any[][], startRowIdx: number): NationalSpecField[] {
  const extra: NationalSpecField[] = [];
  if (!Array.isArray(aoa) || aoa.length === 0) return extra;

  const isTopOfSheet = startRowIdx <= 2;
  const start = isTopOfSheet ? 0 : startRowIdx;
  const maxEnd = isTopOfSheet ? aoa.length : Math.min(aoa.length, startRowIdx + 80);
  let consecutiveBlanks = 0;

  for (let r = start; r < maxEnd; r++) {
    const sRow = aoa[r];
    if (!Array.isArray(sRow)) continue;
    const cells = sRow.map((c) => String(c || '').trim()).filter(Boolean);
    if (cells.length === 0) {
      consecutiveBlanks++;
      if (!isTopOfSheet && extra.length > 0 && consecutiveBlanks >= 3) break;
      continue;
    }
    consecutiveBlanks = 0;

    // Stop if hitting a "Back" navigation link or the start of another numbered spec section
    if (!isTopOfSheet && r > startRowIdx && /^(back|return|home|go back)/i.test(cells[0])) {
      break;
    }

    if (cells.length >= 2) {
      extra.push({ label: cells[0], value: cells.slice(1).join(' — ') });
    } else {
      extra.push({ label: 'Specification Detail', value: cells[0] });
    }
  }
  return extra;
}

function parseWorkbookToNationalSpecRecords(
  workbook: XLSX.WorkBook,
  fileName: string
): NationalSpecRecord[] {
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) return [];

  const rawSheets = workbook.SheetNames.map((name, idx) => {
    const sheet = workbook.Sheets[name];
    const aoa = extractSheetRows(sheet);
    const cols = detectTableColumns(aoa);
    const canonicalSheetCategory = normalizeSheetCategoryName(name);
    const hasExplicitCategoryCol =
      cols.categoryColIdx !== -1 || cols.thColIdx !== -1 || cols.phHcColIdx !== -1 || cols.ghColIdx !== -1;

    return {
      idx,
      name,
      norm: normalizeHeader(name),
      sheet,
      aoa,
      cols,
      canonicalSheetCategory,
      hasExplicitCategoryCol
    };
  });

  const firstSheetHasHeader = rawSheets[0]?.cols.headerRowIdx !== -1;
  const sheetData = rawSheets.map((s) => {
    const isTableSheet =
      (s.idx === 0 && (s.cols.headerRowIdx !== -1 || rawSheets.length === 1)) ||
      s.canonicalSheetCategory !== null ||
      (s.cols.headerRowIdx !== -1 && s.cols.itemNameColIdx !== -1 && s.hasExplicitCategoryCol) ||
      (!firstSheetHasHeader && s.cols.headerRowIdx !== -1 && s.cols.itemNameColIdx !== -1 && s.cols.snColIdx !== -1);
    return { ...s, isTableSheet };
  });

  const secondarySpecSheets = sheetData.filter((s) => !s.isTableSheet);
  const sheetByName = new Map(sheetData.map((s) => [s.name.toLowerCase(), s]));

  const findMatchingSheetSpec = (
    sourceSheet: XLSX.WorkSheet,
    rowIdx: number,
    cols: DetectedColumns,
    itemName: string,
    sn: string,
    actionText: string
  ): NationalSpecField[] => {
    // 1. Check Excel hyperlinks on Action or Item Name cell
    const linkCandidateCols = [cols.actionColIdx, cols.itemNameColIdx].filter((c) => c >= 0);
    for (const cIdx of linkCandidateCols) {
      const cellAddr = XLSX.utils.encode_cell({ r: rowIdx, c: cIdx });
      const target = sourceSheet[cellAddr]?.l?.Target;
      if (target) {
        const parsedLink = parseHyperlinkTarget(target);
        if (parsedLink) {
          const targetSheet = sheetByName.get(parsedLink.sheetName.toLowerCase());
          if (targetSheet) {
            const linkedFields = extractSpecFieldsFromTargetSheet(targetSheet.aoa, parsedLink.rowIdx);
            if (linkedFields.length > 0) return linkedFields;
          }
        }
      }
    }

    // 2. Fallback: match non-table secondary sheets by Action text, Item Name, or S/N
    if (secondarySpecSheets.length === 0) return [];
    const normItem = normalizeHeader(itemName);
    const normSn = normalizeHeader(sn);
    const normAction = normalizeHeader(actionText);

    const matched = secondarySpecSheets.find((s) =>
      (normAction && (s.norm === normAction || s.norm.includes(normAction))) ||
      (normItem && (s.norm === normItem || (normItem.length >= 4 && (s.norm.includes(normItem) || normItem.includes(s.norm))))) ||
      (normSn && s.norm === normSn)
    );
    if (!matched) return [];

    return extractSpecFieldsFromTargetSheet(matched.aoa, 0);
  };

  const tableSheets = sheetData.filter((s) => s.isTableSheet);
  const records: NationalSpecRecord[] = [];
  const nowIso = new Date().toISOString();

  tableSheets.forEach((ts) => {
    const { aoa, sheet, canonicalSheetCategory } = ts;
    if (!aoa || aoa.length === 0) return;

    let cols = { ...ts.cols };
    if (cols.headerRowIdx === -1) {
      const firstNonEmpty = aoa.findIndex((row) => Array.isArray(row) && row.some((c) => String(c || '').trim() !== ''));
      if (firstNonEmpty === -1) return;
      const fallbackRow = aoa[firstNonEmpty];
      cols.headerRowIdx = firstNonEmpty;
      cols.snColIdx = 0;
      cols.itemNameColIdx = fallbackRow.length > 1 ? 1 : 0;
      cols.categoryColIdx = fallbackRow.length > 2 ? 2 : -1;
    }

    const headerCells = (aoa[cols.headerRowIdx] || []).map((c, idx) => {
      const label = String(c || '').trim();
      return label || `Column ${idx + 1}`;
    });

    for (let r = cols.headerRowIdx + 1; r < aoa.length; r++) {
      const row = aoa[r];
      if (!Array.isArray(row)) continue;
      const hasAnyValue = row.some((c) => String(c || '').trim() !== '');
      if (!hasAnyValue) continue;

      const rawItemName = cols.itemNameColIdx >= 0 ? String(row[cols.itemNameColIdx] || '').trim() : '';
      const rawSn = cols.snColIdx >= 0 ? String(row[cols.snColIdx] || '').trim() : '';
      const rawCategory = cols.categoryColIdx >= 0 ? String(row[cols.categoryColIdx] || '').trim() : '';
      const rawAction = cols.actionColIdx >= 0 ? String(row[cols.actionColIdx] || '').trim() : '';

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

      const itemName =
        rawItemName || String(row.find((c, i) => i !== cols.snColIdx && String(c || '').trim() !== '') || '').trim();
      if (!itemName) continue;

      const sn = rawSn || String(records.length + 1);

      // Determine category from explicit Category column, TH/PH&HC/GH columns, or sheet name
      let category = rawCategory;
      const hasLevelCols = cols.thColIdx !== -1 || cols.phHcColIdx !== -1 || cols.ghColIdx !== -1;
      if (!category && hasLevelCols) {
        const levelTags: string[] = [];
        if (cols.thColIdx >= 0 && isTruthyMarker(String(row[cols.thColIdx] || ''))) levelTags.push('TH');
        if (cols.phHcColIdx >= 0 && isTruthyMarker(String(row[cols.phHcColIdx] || ''))) levelTags.push('PH&HC');
        if (cols.ghColIdx >= 0 && isTruthyMarker(String(row[cols.ghColIdx] || ''))) levelTags.push('GH');
        if (levelTags.length > 0) category = levelTags.join(', ');
      }
      if (!category && canonicalSheetCategory) {
        category = canonicalSheetCategory;
      }

      const specFields: NationalSpecField[] = [];
      const primarySpecChunks: string[] = [];

      headerCells.forEach((colLabel, colIdx) => {
        if (
          colIdx === cols.snColIdx ||
          colIdx === cols.itemNameColIdx ||
          colIdx === cols.categoryColIdx ||
          colIdx === cols.thColIdx ||
          colIdx === cols.phHcColIdx ||
          colIdx === cols.ghColIdx
        ) {
          return;
        }
        const cellVal = String(row[colIdx] || '').trim();
        if (!cellVal) return;

        // If Action column only contains placeholder words like "View" or "Detail", skip clutter unless meaningful
        if (colIdx === cols.actionColIdx && /^(view|detail|details|open|click|click here|spec|specs|view spec)$/i.test(cellVal)) {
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

      // Attach any matching hyperlinked or secondary sheet specs if present
      const linkedSheetFields = findMatchingSheetSpec(sheet, r, cols, itemName, sn, rawAction);
      linkedSheetFields.forEach((f) => specFields.push(f));

      const fullSpecification =
        primarySpecChunks.length > 0
          ? primarySpecChunks.join('\n\n')
          : specFields.map((f) => `${f.label}: ${f.value}`).join('\n');

      records.push({
        id: `natspec-${Date.now()}-${records.length}-${r}-${Math.random().toString(36).substring(2, 7)}`,
        sn,
        itemName,
        category,
        fullSpecification,
        specFields,
        uploadedAt: nowIso,
        sourceFile: fileName
      });
    }
  });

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
        'Category': 'TH',
        'Technical Specification':
          '12.1" high-resolution color TFT display; 5-lead ECG, NIBP, SpO2, Temp, Resp, IBP; Built-in thermal recorder; 4-hour rechargeable Li-ion battery.',
        'Intended Use': 'Continuous bedside vital signs monitoring for Tertiary Hospital ICU and OR units.',
        'Power Supply': '100-240V AC, 50/60Hz with internal battery backup',
        'Accessories': 'Adult/Pediatric/Neonatal SpO2 sensors, NIBP cuffs (3 sizes), ECG cable, 2 rolls thermal paper',
        'Standards & Certification': 'ISO 13485, CE Marked or US FDA Cleared',
        'Action': 'View Spec'
      },
      {
        'S/N': 2,
        'Item Name': 'Pulse Oximeter - Tabletop / Handheld',
        'Category': 'PH&HC',
        'Technical Specification':
          'Dual-wavelength LED SpO2 and pulse rate monitor; Range 0-100% SpO2, 25-250 bpm; Audible and visual alarms; 24-hour internal battery.',
        'Intended Use': 'Routine oxygen saturation screening in Primary Hospitals and Health Centers.',
        'Power Supply': '100-240V AC / Rechargeable battery',
        'Accessories': 'Adult & Pediatric reusable SpO2 probes',
        'Standards & Certification': 'ISO 80601-2-61, CE / FDA',
        'Action': 'View Spec'
      },
      {
        'S/N': 3,
        'Item Name': 'Anesthesia Machine with Ventilator',
        'Category': 'GH',
        'Technical Specification':
          'Integrated electronic anesthesia ventilator (VCV, PCV, SIMV, PSV); Dual vaporizer mount; O2/N2O/Air flowmeters with hypoxic guard; CO2 absorber.',
        'Intended Use': 'Administration of inhalational anesthesia and mechanical ventilation in General Hospital operating rooms.',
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
                Supports single or multi-sheet Excel files (including TH, PH&amp;HC, GH sheets/columns &amp; hyperlinked specs).
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <textarea
                rows={7}
                value={rawPastedText}
                onChange={(e) => setRawPastedText(e.target.value)}
                placeholder={'S/N\tItem Name\tCategory\tTechnical Specification\n1\tPatient Monitor\tTH\t12.1 inch TFT display...'}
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
