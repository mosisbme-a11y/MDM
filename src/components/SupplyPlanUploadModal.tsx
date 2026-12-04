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
import { SupplyPlanRecord } from '../types';
import { formatNumber } from '../utils/formatters';

interface SupplyPlanUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadRecords: (records: SupplyPlanRecord[], mode: 'append' | 'replace', fileName?: string) => void;
}

type SupplyPlanFieldKey =
  | 'sn'
  | 'materialCode'
  | 'materialDescription'
  | 'unit'
  | 'annualDemand'
  | 'stockOnHand'
  | 'committedQuantity'
  | 'deliveredQuantity'
  | 'unmetDemand'
  | 'stockOutItems'
  | 'tenderQty'
  | 'tenderPo'
  | 'tenderStatus'
  | 'rootCauseForRetendering'
  | 'pipelineQty'
  | 'contractPo'
  | 'contractStatus'
  | 'rootCauseForPend'
  | 'responsibleBody'
  | 'edd'
  | 'remark'
  | 'quarter';

const POSITIONAL_KEYS: SupplyPlanFieldKey[] = [
  'sn',
  'materialCode',
  'materialDescription',
  'unit',
  'annualDemand',
  'stockOnHand',
  'committedQuantity',
  'deliveredQuantity',
  'unmetDemand',
  'stockOutItems',
  'tenderQty',
  'tenderPo',
  'tenderStatus',
  'rootCauseForRetendering',
  'pipelineQty',
  'contractPo',
  'contractStatus',
  'rootCauseForPend',
  'responsibleBody',
  'edd',
  'quarter'
];

const GROUP_ROW_EXPORT = [
  'MD CDSS Supply Plan', '', '', '',
  'Demand Status', '', '', '', '', '',
  'Tender Status', '', '', '',
  'Contract Status', '', '', '',
  'Action Plan', '',
  ''
];

const SUB_HEADER_ROW_EXPORT = [
  'S. N',
  'Material Code',
  'Material Description',
  'Unit',
  'Annual Demand',
  'Stock On Hand',
  'Committed Quantity',
  'Delivered Quantity',
  'Unmet Demand',
  'Stock Out Items',
  'Qty',
  'PO',
  'Status',
  'Root cause For Retendering',
  'Pipeline Qty',
  'PO',
  'Status',
  'Root cause for Pend',
  'Responsible Body',
  'EDD',
  'Quarter'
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

const formatCellString = (rawVal: unknown, formattedVal?: unknown): string => {
  if (rawVal === null || rawVal === undefined || rawVal === '') {
    return normalizeSpace(formattedVal ?? '');
  }
  if (typeof rawVal === 'number') {
    if (!Number.isFinite(rawVal)) return '';
    if (Math.abs(rawVal) >= 1e6 && Number.isInteger(rawVal)) {
      return rawVal.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 0 });
    }
    return String(rawVal);
  }
  const fStr = normalizeSpace(formattedVal ?? '');
  if (fStr && !/^#+$/.test(fStr)) {
    return fStr;
  }
  return normalizeSpace(rawVal);
};

const formatPoString = (rawVal: unknown, formattedVal?: unknown): string => {
  if (rawVal === null || rawVal === undefined || rawVal === '') return '';
  if (typeof rawVal === 'number') {
    if (!Number.isFinite(rawVal)) return '';
    return Math.round(rawVal).toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 0 });
  }
  const rawStr = normalizeSpace(rawVal);
  if (rawStr && !/^#+$/.test(rawStr)) return rawStr;
  const fStr = normalizeSpace(formattedVal ?? '');
  return /^#+$/.test(fStr) ? '' : fStr;
};

const formatEddString = (rawVal: unknown, formattedVal?: unknown): string => {
  const fStr = normalizeSpace(formattedVal ?? '');
  if (fStr && !/^#+$/.test(fStr)) return fStr;
  if (typeof rawVal === 'number' && rawVal > 20000 && rawVal < 80000) {
    const parsed = XLSX.SSF.parse_date_code(rawVal);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  return normalizeSpace(rawVal);
};

const parseStrictNumber = (val: unknown): number => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const s = normalizeSpace(val);
  if (!s) return 0;
  const isParensNegative = /^\(.*\)$/.test(s);
  const cleaned = s.replace(/[,()$\s]/g, '');
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return 0;
  return isParensNegative ? -Math.abs(n) : n;
};

const parseOptionalNumber = (val: unknown): number | '' => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : '';
  const s = normalizeSpace(val);
  if (!s || s === '-') return '';
  const isParensNegative = /^\(.*\)$/.test(s);
  const cleaned = s.replace(/[,()$\s]/g, '');
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return '';
  return isParensNegative ? -Math.abs(n) : n;
};

function expandGroupRowWithMerges(
  ws: XLSX.WorkSheet | null,
  rawGroupRow: any[],
  colCount: number,
  groupHeaderIdx: number
): string[] {
  const result = new Array<string>(colCount).fill('');
  for (let c = 0; c < colCount; c++) {
    result[c] = normalizeSpace(rawGroupRow[c] ?? '');
  }
  if (ws && Array.isArray(ws['!merges'])) {
    for (const m of ws['!merges']) {
      if (m.s.r <= groupHeaderIdx && m.e.r >= groupHeaderIdx) {
        const startLabel = normalizeSpace(rawGroupRow[m.s.c] ?? '');
        if (startLabel) {
          for (let c = m.s.c; c <= Math.min(m.e.c, colCount - 1); c++) {
            if (!result[c]) result[c] = startLabel;
          }
        }
      }
    }
  }
  let currentGroup = '';
  for (let c = 0; c < colCount; c++) {
    const val = result[c];
    if (val) {
      currentGroup = val;
    } else if (currentGroup && !/remark/i.test(currentGroup)) {
      result[c] = currentGroup;
    }
  }
  return result;
}

function mapColumnsFromHeaders(
  subHeaders: string[],
  groupHeaders: string[]
): Map<number, SupplyPlanFieldKey> {
  const map = new Map<number, SupplyPlanFieldKey>();
  const usedKeys = new Set<SupplyPlanFieldKey>();

  const assign = (colIdx: number, key: SupplyPlanFieldKey) => {
    if (!usedKeys.has(key)) {
      map.set(colIdx, key);
      usedKeys.add(key);
      return true;
    }
    return false;
  };

  for (let c = 0; c < subHeaders.length; c++) {
    const sub = normalizeCompact(subHeaders[c]);
    const grp = normalizeCompact(groupHeaders[c] || '');
    if (!sub) continue;

    if (sub === 'sn' || sub === 'sno' || sub === 'serialno' || sub === 'serialnumber' || sub === 'no') {
      assign(c, 'sn');
    } else if (sub.includes('materialcode') || sub === 'code' || sub === 'matcode') {
      assign(c, 'materialCode');
    } else if (sub.includes('materialdesc') || sub.includes('itemdesc') || sub === 'description') {
      assign(c, 'materialDescription');
    } else if (sub === 'unit' || sub === 'uom') {
      assign(c, 'unit');
    } else if (sub.includes('annualdemand') || (sub.includes('annual') && sub.includes('demand'))) {
      assign(c, 'annualDemand');
    } else if (sub.includes('stockonhand') || sub === 'soh') {
      assign(c, 'stockOnHand');
    } else if (sub.includes('committed') || sub.includes('committe')) {
      assign(c, 'committedQuantity');
    } else if (sub.includes('delivered') || sub.includes('delivere')) {
      assign(c, 'deliveredQuantity');
    } else if (sub.includes('unmet')) {
      assign(c, 'unmetDemand');
    } else if (sub.includes('stockout')) {
      assign(c, 'stockOutItems');
    } else if (sub.includes('pipelineqty') || sub === 'pipeline') {
      assign(c, 'pipelineQty');
    } else if (sub === 'qty' || sub === 'quantity' || sub === 'tenderqty') {
      assign(c, 'tenderQty');
    } else if (sub === 'po' || sub === 'ponumber' || sub === 'pono') {
      if (grp.includes('contract')) {
        assign(c, 'contractPo');
      } else if (grp.includes('tender')) {
        assign(c, 'tenderPo');
      } else if (!usedKeys.has('tenderPo')) {
        assign(c, 'tenderPo');
      } else {
        assign(c, 'contractPo');
      }
    } else if (sub === 'tenderpo') {
      assign(c, 'tenderPo');
    } else if (sub === 'contractpo') {
      assign(c, 'contractPo');
    } else if (sub === 'status') {
      if (grp.includes('contract')) {
        assign(c, 'contractStatus');
      } else if (grp.includes('tender')) {
        assign(c, 'tenderStatus');
      } else if (!usedKeys.has('tenderStatus')) {
        assign(c, 'tenderStatus');
      } else {
        assign(c, 'contractStatus');
      }
    } else if (sub === 'tenderstatus') {
      assign(c, 'tenderStatus');
    } else if (sub === 'contractstatus') {
      assign(c, 'contractStatus');
    } else if (sub.includes('retender') || (sub.includes('rootcause') && grp.includes('tender'))) {
      assign(c, 'rootCauseForRetendering');
    } else if (sub.includes('pend') || (sub.includes('rootcause') && grp.includes('contract'))) {
      assign(c, 'rootCauseForPend');
    } else if (sub.includes('rootcause')) {
      if (!usedKeys.has('rootCauseForRetendering')) assign(c, 'rootCauseForRetendering');
      else assign(c, 'rootCauseForPend');
    } else if (sub.includes('responsible')) {
      assign(c, 'responsibleBody');
    } else if (sub === 'edd' || sub.includes('estimateddelivery')) {
      assign(c, 'edd');
    } else if (sub.includes('remark') || sub.includes('note')) {
      assign(c, 'remark');
    } else if (
      sub === 'quarter' ||
      sub === 'qtr' ||
      sub === 'reportingquarter' ||
      sub === 'fiscalquarter' ||
      sub === 'period'
    ) {
      assign(c, 'quarter');
    }
  }

  return map;
}

function findHeaderRowIndex(aoa: any[][]): { subHeaderIdx: number; groupHeaderIdx: number } {
  const limit = Math.min(aoa.length, 20);
  let bestIdx = -1;
  let bestScore = 0;

  for (let r = 0; r < limit; r++) {
    const row = aoa[r] || [];
    const tokens = row.map(cell => normalizeCompact(cell));
    let score = 0;
    for (const t of tokens) {
      if (!t) continue;
      if (t.includes('materialcode')) score += 3;
      if (t.includes('materialdesc')) score += 3;
      if (t.includes('annualdemand')) score += 3;
      if (t.includes('stockonhand')) score += 2;
      if (t.includes('committed')) score += 2;
      if (t.includes('delivered')) score += 2;
      if (t.includes('unmet')) score += 2;
      if (t.includes('stockout')) score += 2;
      if (t.includes('pipeline')) score += 2;
      if (t.includes('responsible')) score += 2;
      if (t === 'edd') score += 2;
      if (t.includes('remark') || t === 'quarter' || t === 'qtr') score += 2;
      if (t === 'sn' || t === 'unit' || t === 'qty' || t === 'po' || t === 'status') score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = r;
    }
  }

  if (bestIdx >= 0 && bestScore >= 4) {
    const prevIdx = bestIdx - 1;
    let groupHeaderIdx = -1;
    if (prevIdx >= 0) {
      const prevText = (aoa[prevIdx] || []).map(c => normalizeCompact(c)).join(' ');
      if (
        prevText.includes('supplyplan') ||
        prevText.includes('demandstatus') ||
        prevText.includes('tenderstatus') ||
        prevText.includes('contractstatus') ||
        prevText.includes('actionplan')
      ) {
        groupHeaderIdx = prevIdx;
      }
    }
    return { subHeaderIdx: bestIdx, groupHeaderIdx };
  }

  return { subHeaderIdx: -1, groupHeaderIdx: -1 };
}

function parseSupplyPlanMatrix(
  rawAoa: any[][],
  formattedAoa: any[][],
  ws: XLSX.WorkSheet | null,
  sourceFile?: string
): { records: SupplyPlanRecord[]; matchedHeaderCount: number; headerDetected: boolean } {
  const { subHeaderIdx, groupHeaderIdx } = findHeaderRowIndex(rawAoa);
  const maxCols = Math.max(
    21,
    ...rawAoa.slice(0, 25).map(r => (Array.isArray(r) ? r.length : 0))
  );

  let colMap: Map<number, SupplyPlanFieldKey>;
  let dataStartRow = 0;
  let headerDetected = false;

  if (subHeaderIdx >= 0) {
    headerDetected = true;
    const subHeaders = (rawAoa[subHeaderIdx] || []).map((c, idx) =>
      normalizeSpace(c || formattedAoa[subHeaderIdx]?.[idx] || '')
    );
    const rawGroupRow = groupHeaderIdx >= 0 ? rawAoa[groupHeaderIdx] || [] : [];
    const groupHeaders = groupHeaderIdx >= 0
      ? expandGroupRowWithMerges(ws, rawGroupRow, maxCols, groupHeaderIdx)
      : new Array<string>(maxCols).fill('');

    colMap = mapColumnsFromHeaders(subHeaders, groupHeaders);

    if (colMap.size >= 8 && (colMap.get(0) === 'sn' || colMap.get(1) === 'materialCode')) {
      for (let c = 0; c < POSITIONAL_KEYS.length; c++) {
        if (!colMap.has(c)) {
          const fallbackKey = POSITIONAL_KEYS[c];
          const alreadyAssigned = Array.from(colMap.values()).includes(fallbackKey);
          if (!alreadyAssigned) {
            colMap.set(c, fallbackKey);
          }
        }
      }
    }
    dataStartRow = subHeaderIdx + 1;
  } else {
    colMap = new Map<number, SupplyPlanFieldKey>();
    POSITIONAL_KEYS.forEach((k, idx) => colMap.set(idx, k));
    dataStartRow = 0;
  }

  const nowIso = new Date().toISOString();
  const records: SupplyPlanRecord[] = [];

  for (let r = dataStartRow; r < rawAoa.length; r++) {
    const rawRow = rawAoa[r] || [];
    const fmtRow = formattedAoa[r] || [];

    const getRaw = (key: SupplyPlanFieldKey): { raw: unknown; fmt: unknown } => {
      for (const [colIdx, mappedKey] of colMap.entries()) {
        if (mappedKey === key) {
          return { raw: rawRow[colIdx], fmt: fmtRow[colIdx] };
        }
      }
      return { raw: '', fmt: '' };
    };

    const snCell = getRaw('sn');
    const codeCell = getRaw('materialCode');
    const descCell = getRaw('materialDescription');
    const unitCell = getRaw('unit');
    const annualCell = getRaw('annualDemand');
    const sohCell = getRaw('stockOnHand');
    const committedCell = getRaw('committedQuantity');
    const deliveredCell = getRaw('deliveredQuantity');
    const unmetCell = getRaw('unmetDemand');
    const stockOutCell = getRaw('stockOutItems');
    const tenderQtyCell = getRaw('tenderQty');
    const tenderPoCell = getRaw('tenderPo');
    const tenderStatusCell = getRaw('tenderStatus');
    const retenderCell = getRaw('rootCauseForRetendering');
    const pipelineQtyCell = getRaw('pipelineQty');
    const contractPoCell = getRaw('contractPo');
    const contractStatusCell = getRaw('contractStatus');
    const pendCell = getRaw('rootCauseForPend');
    const respCell = getRaw('responsibleBody');
    const eddCell = getRaw('edd');
    const remarkCell = getRaw('remark');
    const quarterCell = getRaw('quarter');

    const materialCode = formatCellString(codeCell.raw, codeCell.fmt);
    const materialDescription = formatCellString(descCell.raw, descCell.fmt);
    const snStr = formatCellString(snCell.raw, snCell.fmt);
    const unit = formatCellString(unitCell.raw, unitCell.fmt);
    const tenderStatus = formatCellString(tenderStatusCell.raw, tenderStatusCell.fmt);
    const contractStatus = formatCellString(contractStatusCell.raw, contractStatusCell.fmt);
    const responsibleBody = formatCellString(respCell.raw, respCell.fmt);

    const rowTextLower = `${snStr} ${materialCode} ${materialDescription}`.trim().toLowerCase();
    if (
      !materialCode &&
      !materialDescription &&
      !tenderStatus &&
      !contractStatus &&
      !responsibleBody
    ) {
      continue;
    }
    if (
      rowTextLower === 's. n material code material description' ||
      /^total\b/i.test(materialCode) ||
      /^grand\s*total\b/i.test(materialDescription) ||
      /^total\b/i.test(snStr)
    ) {
      continue;
    }

    const rawStockOut = formatCellString(stockOutCell.raw, stockOutCell.fmt);
    const annualDemand = parseStrictNumber(annualCell.raw ?? annualCell.fmt);
    const stockOnHand = parseStrictNumber(sohCell.raw ?? sohCell.fmt);
    const committedQuantity = parseStrictNumber(committedCell.raw ?? committedCell.fmt);
    const deliveredQuantity = parseStrictNumber(deliveredCell.raw ?? deliveredCell.fmt);
    const unmetDemand = parseStrictNumber(unmetCell.raw ?? unmetCell.fmt);

    records.push({
      id: `sp-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 7)}`,
      sn: snStr || records.length + 1,
      materialCode,
      materialDescription,
      unit,
      annualDemand,
      stockOnHand,
      committedQuantity,
      deliveredQuantity,
      unmetDemand,
      stockOutItems: rawStockOut,
      tenderQty: parseOptionalNumber(tenderQtyCell.raw ?? tenderQtyCell.fmt),
      tenderPo: formatPoString(tenderPoCell.raw, tenderPoCell.fmt),
      tenderStatus,
      rootCauseForRetendering: formatCellString(retenderCell.raw, retenderCell.fmt),
      pipelineQty: parseOptionalNumber(pipelineQtyCell.raw ?? pipelineQtyCell.fmt),
      contractPo: formatPoString(contractPoCell.raw, contractPoCell.fmt),
      contractStatus,
      rootCauseForPend: formatCellString(pendCell.raw, pendCell.fmt),
      responsibleBody,
      edd: formatEddString(eddCell.raw, eddCell.fmt),
      remark: formatCellString(remarkCell.raw, remarkCell.fmt),
      quarter: formatCellString(quarterCell.raw, quarterCell.fmt) || undefined,
      uploadedAt: nowIso,
      sourceFile: sourceFile || 'Uploaded Sheet'
    });
  }

  return {
    records,
    matchedHeaderCount: colMap.size,
    headerDetected
  };
}

function pickBestSupplyPlanSheet(wb: XLSX.WorkBook): string {
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    const preview = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '', raw: true }).slice(0, 15);
    const { subHeaderIdx } = findHeaderRowIndex(preview);
    if (subHeaderIdx >= 0) return name;
  }
  const byName = wb.SheetNames.find(n => /supply\s*plan|cdss/i.test(n));
  return byName || wb.SheetNames[0] || '';
}

export const SupplyPlanUploadModal: React.FC<SupplyPlanUploadModalProps> = ({
  isOpen,
  onClose,
  onUploadRecords
}) => {
  const [uploadTab, setUploadTab] = useState<'file' | 'paste'>('file');
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [workbookRef, setWorkbookRef] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [parsedPreview, setParsedPreview] = useState<SupplyPlanRecord[]>([]);
  const [parseNotice, setParseNotice] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [pastedText, setPastedText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const parseSheetFromWorkbook = (wb: XLSX.WorkBook, sheetName: string, fileName: string) => {
    setParseError(null);
    setParseNotice(null);
    const ws = wb.Sheets[sheetName];
    if (!ws) {
      setParseError(`Sheet "${sheetName}" could not be read.`);
      setParsedPreview([]);
      return;
    }

    const rawAoa = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '', raw: true });
    const fmtAoa = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '', raw: false });
    const { records: parsed, matchedHeaderCount, headerDetected } = parseSupplyPlanMatrix(rawAoa, fmtAoa, ws, fileName);

    if (parsed.length === 0) {
      setParseError('No Supply Plan data rows were found in this sheet.');
      setParsedPreview([]);
      return;
    }

    setParsedPreview(parsed);
    setParseNotice(
      headerDetected
        ? `Matched ${matchedHeaderCount} header columns across ${parsed.length} Supply Plan rows from "${sheetName}".`
        : `Parsed ${parsed.length} rows using standard 21-column Supply Plan layout.`
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setParseError(null);
    setParseNotice(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        if (!buffer) {
          setParseError('Failed to read file contents.');
          return;
        }
        const wb = XLSX.read(buffer, { type: 'array', raw: true });
        if (!wb.SheetNames || wb.SheetNames.length === 0) {
          setParseError('No worksheets detected inside the uploaded file.');
          return;
        }
        const bestSheet = pickBestSupplyPlanSheet(wb);
        setWorkbookRef(wb);
        setSheetNames(wb.SheetNames);
        setSelectedSheet(bestSheet);
        parseSheetFromWorkbook(wb, bestSheet, file.name);
      } catch (err: any) {
        setParseError(`Could not parse workbook: ${err?.message || 'Unknown error'}`);
        setParsedPreview([]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSheetChange = (sheetName: string) => {
    setSelectedSheet(sheetName);
    if (workbookRef) {
      parseSheetFromWorkbook(workbookRef, sheetName, selectedFileName || 'Uploaded Sheet');
    }
  };

  const handleParsePastedText = () => {
    setParseError(null);
    setParseNotice(null);
    const trimmed = pastedText.trim();
    if (!trimmed) {
      setParseError('Please paste tab-delimited or CSV rows from your Supply Plan spreadsheet.');
      return;
    }

    const lines = trimmed.split(/\r?\n/).filter(l => l.trim().length > 0);
    const aoa = lines.map(line => (line.includes('\t') ? line.split('\t') : line.split(',')));
    const { records: parsed, matchedHeaderCount, headerDetected } = parseSupplyPlanMatrix(aoa, aoa, null, 'Pasted Table');

    if (parsed.length === 0) {
      setParseError('Could not detect valid Supply Plan rows from pasted text.');
      setParsedPreview([]);
      return;
    }

    setParsedPreview(parsed);
    setParseNotice(
      headerDetected
        ? `Matched ${matchedHeaderCount} header columns across ${parsed.length} pasted Supply Plan rows.`
        : `Parsed ${parsed.length} pasted rows using standard 21-column Supply Plan order.`
    );
  };

  const handleConfirmUpload = () => {
    if (parsedPreview.length === 0) return;
    onUploadRecords(parsedPreview, uploadMode, selectedFileName || 'Pasted Supply Plan');
    onClose();
  };

  const handleDownloadTemplate = () => {
    const sampleRow = [
      1, '403-DEV-001', 'Patient Monitor, Multi-parameter', 'Each',
      150, 20, 40, 10, 80, 'Yes',
      60, '4500001801', 'Under Evaluation', '',
      20, '450001802', 'Contract Signed', '',
      'EPSS Procurement', '2026-09-30', 'Q3'
    ];
    const ws = XLSX.utils.aoa_to_sheet([GROUP_ROW_EXPORT, SUB_HEADER_ROW_EXPORT, sampleRow]);
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
      { s: { r: 0, c: 4 }, e: { r: 0, c: 9 } },
      { s: { r: 0, c: 10 }, e: { r: 0, c: 13 } },
      { s: { r: 0, c: 14 }, e: { r: 0, c: 17 } },
      { s: { r: 0, c: 18 }, e: { r: 0, c: 19 } }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MD CDSS Supply Plan');
    XLSX.writeFile(wb, 'EPSS_Supply_Plan_Template_21Cols.xlsx');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-indigo-600 text-white shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Upload Supply Plan Excel / CSV (21-Column Matrix)</h3>
              <p className="text-xs text-slate-500">Supports grouped two-tier headers (Demand, Tender, Contract &amp; Action Plan)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUploadTab('file')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                uploadTab === 'file' ? 'bg-white text-slate-900 shadow-xs border border-slate-200' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Excel / CSV File
            </button>
            <button
              type="button"
              onClick={() => setUploadTab('paste')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                uploadTab === 'paste' ? 'bg-white text-slate-900 shadow-xs border border-slate-200' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Paste Rows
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

        {uploadTab === 'file' ? (
          <div className="space-y-3">
            <label
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-2xl p-6 flex flex-col items-center justify-center gap-2 cursor-pointer bg-slate-50 hover:bg-indigo-50/30 transition text-center"
            >
              <Upload className="w-8 h-8 text-indigo-600" />
              <div className="text-xs font-bold text-slate-800">
                {selectedFileName ? `Selected: ${selectedFileName}` : 'Click to choose Supply Plan Excel (.xlsx / .xls / .csv)'}
              </div>
              <div className="text-[11px] text-slate-500">
                21 Columns: S.N, Material Code, Description, Unit, Demand Status (6), Tender Status (4), Contract Status (4), Action Plan (2), Quarter
              </div>
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            {sheetNames.length > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-slate-700">Worksheet:</span>
                <select
                  value={selectedSheet}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800"
                >
                  {sheetNames.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={7}
              placeholder="Paste tab-separated rows copied directly from your Supply Plan Excel sheet..."
              className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={handleParsePastedText}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
            >
              Parse Pasted Rows
            </button>
          </div>
        )}

        {parseError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {parseNotice && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{parseNotice}</span>
          </div>
        )}

        {parsedPreview.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-700 border-b border-slate-200">
              Preview ({parsedPreview.length} rows ready — showing first 5)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-left">
                <thead className="bg-slate-100 text-slate-700 font-bold">
                  <tr>
                    <th className="px-2 py-1.5">S.N</th>
                    <th className="px-2 py-1.5">Material Code</th>
                    <th className="px-2 py-1.5">Material Description</th>
                    <th className="px-2 py-1.5 text-right">Annual Demand</th>
                    <th className="px-2 py-1.5 text-right">SOH</th>
                    <th className="px-2 py-1.5 text-right">Unmet</th>
                    <th className="px-2 py-1.5">Tender Status</th>
                    <th className="px-2 py-1.5">Contract Status</th>
                    <th className="px-2 py-1.5">Quarter</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedPreview.slice(0, 5).map((r) => (
                    <tr key={r.id}>
                      <td className="px-2 py-1.5 font-mono">{r.sn}</td>
                      <td className="px-2 py-1.5 font-mono">{r.materialCode}</td>
                      <td className="px-2 py-1.5 max-w-[220px] truncate">{r.materialDescription}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{formatNumber(r.annualDemand)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{formatNumber(r.stockOnHand)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{formatNumber(r.unmetDemand)}</td>
                      <td className="px-2 py-1.5">{r.tenderStatus || '-'}</td>
                      <td className="px-2 py-1.5">{r.contractStatus || '-'}</td>
                      <td className="px-2 py-1.5 font-mono">{r.quarter || r.remark || '-'}</td>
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
            className="text-xs font-bold text-indigo-700 hover:text-indigo-800 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download 21-Column Template</span>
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
              disabled={parsedPreview.length === 0}
              onClick={handleConfirmUpload}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white cursor-pointer"
            >
              Save {parsedPreview.length > 0 ? `${parsedPreview.length} Rows` : 'Supply Plan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
