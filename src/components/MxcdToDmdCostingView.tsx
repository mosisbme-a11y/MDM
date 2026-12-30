import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Search,
  X,
  Columns,
  ChevronDown,
  Download,
  Upload,
  Plus,
  Edit3,
  Trash2,
  FileSpreadsheet,
  Package,
  Coins,
  Warehouse,
  AlertTriangle,
  CheckCircle2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Check,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  SlidersHorizontal,
  RotateCcw,
  Calculator,
  Send
} from 'lucide-react';
import { ProcurementRequestRecord, ProcurementTeamRecord, ProcurementWorkflowKey } from '../types';
import { formatNumber, downloadCSV } from '../utils/formatters';
import {
  PROCUREMENT_WORKFLOW_ROUTING,
  ProcurementDossierPanel,
  SendProcurementDossierModal,
  isDossierRecord
} from './ProcurementDossierPanel';

interface MxcdToDmdCostingViewProps {
  records: ProcurementRequestRecord[];
  onUploadData?: (
    workflowKey: ProcurementWorkflowKey,
    records: ProcurementRequestRecord[],
    mode: 'append' | 'replace',
    fileName?: string
  ) => void;
  onAddRecord?: (record: ProcurementRequestRecord) => void;
  onAddRecordsBatch?: (records: ProcurementRequestRecord[], summaryMessage: string) => void;
  onSendToProcurementTeam?: (record: ProcurementTeamRecord) => void;
  onUpdateRecord?: (record: ProcurementRequestRecord) => void;
  onDeleteRecord?: (id: string) => void;
  onClearData?: (workflowKey: ProcurementWorkflowKey) => void;
  currentUserName?: string;
  isAdmin?: boolean;
}

const DEFAULT_VISIBLE_COLUMNS = {
  sn: true,
  itemName: true,
  unit: true,
  currency: true,
  fobPrice: true,
  nbe: true,
  lc: true,
  freight: true,
  storage: true,
  custom: true,
  insurance: true,
  provision11: true,
  pms1975: true,
  margin10: true,
  finalPrice: true
};

type CostColumnKey = keyof typeof DEFAULT_VISIBLE_COLUMNS;
type SortDirection = 'asc' | 'desc';
type PageSizeOption = 25 | 50 | 100 | 250 | 'all';
type TableDensity = 'standard' | 'compact';

const MXCD_COLUMNS: Array<{
  key: CostColumnKey;
  label: string;
  align: 'left' | 'right' | 'center';
  numeric?: boolean;
}> = [
  { key: 'sn', label: 'S/N', align: 'center', numeric: true },
  { key: 'itemName', label: 'Item Description', align: 'left' },
  { key: 'unit', label: 'Unit', align: 'center' },
  { key: 'currency', label: 'Currency', align: 'center' },
  { key: 'fobPrice', label: 'FOB Price', align: 'right', numeric: true },
  { key: 'nbe', label: 'NBE', align: 'right', numeric: true },
  { key: 'lc', label: 'LC', align: 'right', numeric: true },
  { key: 'freight', label: 'Freight', align: 'right', numeric: true },
  { key: 'storage', label: 'Storage', align: 'right', numeric: true },
  { key: 'custom', label: 'Custom', align: 'right', numeric: true },
  { key: 'insurance', label: 'Insurance', align: 'right', numeric: true },
  { key: 'provision11', label: 'Provision 11%', align: 'right', numeric: true },
  { key: 'pms1975', label: 'PMS 19.75%', align: 'right', numeric: true },
  { key: 'margin10', label: 'Margin 10%', align: 'right', numeric: true },
  { key: 'finalPrice', label: 'Final Price', align: 'right', numeric: true }
];

const NUMERIC_COST_KEYS = new Set<CostColumnKey>([
  'sn',
  'fobPrice',
  'nbe',
  'lc',
  'freight',
  'storage',
  'custom',
  'insurance',
  'provision11',
  'pms1975',
  'margin10',
  'finalPrice'
]);

const SQUARE_GRID_SURFACE =
  'bg-white bg-[linear-gradient(to_right,rgba(15,23,42,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.035)_1px,transparent_1px)] [background-size:20px_20px]';

const parseCostNumeric = (raw: unknown): number => {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const cleaned = String(raw)
    .replace(/,/g, '')
    .replace(/ETB|USD|EUR|GBP/gi, '')
    .replace(/\$/g, '')
    .replace(/%/g, '')
    .trim();
  if (!cleaned || cleaned === '-') return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatDec2 = (val: unknown): string => {
  const num = Number(val) || 0;
  return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const normalizeHeader = (val: unknown): string =>
  String(val ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const COST_HEADER_TOKENS = [
  'sn',
  'itemdescription',
  'description',
  'unit',
  'currency',
  'fobprice',
  'fob',
  'nbe',
  'lc',
  'freight',
  'storage',
  'custom',
  'insurance',
  'provision',
  'pms',
  'margin',
  'finalprice'
];

const scoreCostHeaderRow = (cells: unknown[]): number => {
  let score = 0;
  for (const cell of cells) {
    const norm = normalizeHeader(cell);
    if (!norm) continue;
    if (COST_HEADER_TOKENS.some((tok) => norm === tok || (tok.length >= 3 && norm.includes(tok)))) {
      score += 1;
    }
  }
  return score;
};

const pickColumnValue = (row: Record<string, unknown>, candidates: string[]): unknown => {
  const entries = Object.entries(row);
  for (const candidate of candidates) {
    const normCandidate = normalizeHeader(candidate);
    const exact = entries.find(([k]) => normalizeHeader(k) === normCandidate);
    if (exact && exact[1] !== undefined && exact[1] !== null && String(exact[1]).trim() !== '') {
      return exact[1];
    }
  }
  for (const candidate of candidates) {
    const normCandidate = normalizeHeader(candidate);
    const partial = entries.find(([k]) => normalizeHeader(k).includes(normCandidate));
    if (partial && partial[1] !== undefined && partial[1] !== null && String(partial[1]).trim() !== '') {
      return partial[1];
    }
  }
  return '';
};

interface CostDraft {
  sn: string | number;
  itemName: string;
  unit: string;
  currency: string;
  fobPrice: number;
  nbe: number;
  lc: number;
  freight: number;
  storage: number;
  custom: number;
  insurance: number;
  provision11: number;
  pms1975: number;
  margin10: number;
  finalPrice: number;
}

const createEmptyDraft = (nextSn: number): CostDraft => ({
  sn: nextSn,
  itemName: '',
  unit: 'Each',
  currency: 'ETB',
  fobPrice: 0,
  nbe: 0,
  lc: 0,
  freight: 0,
  storage: 0,
  custom: 0,
  insurance: 0,
  provision11: 0,
  pms1975: 0,
  margin10: 0,
  finalPrice: 0
});

const getNumericField = (rec: ProcurementRequestRecord, key: CostColumnKey): number => {
  if (key === 'fobPrice') return Number(rec.fobPrice ?? rec.unitEstimatedPriceUsd ?? 0) || 0;
  if (key === 'finalPrice') return Number(rec.finalPrice ?? rec.totalEstimatedPriceIncludingPsm ?? 0) || 0;
  return Number((rec as any)[key] ?? 0) || 0;
};

export const MxcdToDmdCostingView: React.FC<MxcdToDmdCostingViewProps> = ({
  records = [],
  onUploadData,
  onAddRecord,
  onAddRecordsBatch,
  onSendToProcurementTeam,
  onUpdateRecord,
  onDeleteRecord,
  onClearData,
  currentUserName = '',
  isAdmin = true
}) => {
  const workflowKey: ProcurementWorkflowKey = 'mxcd-to-dmd';
  const routing = PROCUREMENT_WORKFLOW_ROUTING[workflowKey];
  const [isSendDossierOpen, setIsSendDossierOpen] = useState(false);

  const scopedRecords = useMemo(
    () => records.filter((r) => r.workflowKey === workflowKey && !isDossierRecord(r)),
    [records]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState('all');

  const [sortField, setSortField] = useState<CostColumnKey | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);
  const [currentPage, setCurrentPage] = useState(1);
  const [density, setDensity] = useState<TableDensity>('standard');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineDraft, setInlineDraft] = useState<CostDraft | null>(null);

  const [isColumnDropdownOpen, setIsColumnDropdownOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(DEFAULT_VISIBLE_COLUMNS);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ProcurementRequestRecord | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadMode, setUploadMode] = useState<'append' | 'replace'>('append');

  const [formState, setFormState] = useState<CostDraft>(() => createEmptyDraft(1));

  const uniqueCurrencies = useMemo(() => {
    const s = new Set<string>();
    scopedRecords.forEach((r) => {
      const c = (r.currency || 'ETB').trim();
      if (c) s.add(c);
    });
    return Array.from(s).sort();
  }, [scopedRecords]);

  const uniqueUnits = useMemo(() => {
    const s = new Set<string>();
    scopedRecords.forEach((r) => {
      const u = (r.unit || '').trim();
      if (u) s.add(u);
    });
    return Array.from(s).sort();
  }, [scopedRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return scopedRecords.filter((r) => {
      const recCurrency = (r.currency || 'ETB').trim();
      const recUnit = (r.unit || '').trim();
      if (currencyFilter !== 'all' && recCurrency !== currencyFilter) return false;
      if (unitFilter !== 'all' && recUnit !== unitFilter) return false;
      if (!q) return true;
      return [r.sn, r.itemName, recUnit, recCurrency].join(' ').toLowerCase().includes(q);
    });
  }, [scopedRecords, searchQuery, currencyFilter, unitFilter]);

  const sortedRecords = useMemo(() => {
    if (!sortField) return filteredRecords;
    const copy = [...filteredRecords];
    const dir = sortDirection === 'asc' ? 1 : -1;

    copy.sort((a, b) => {
      if (NUMERIC_COST_KEYS.has(sortField)) {
        const valA = sortField === 'sn' ? Number(a.sn) : getNumericField(a, sortField);
        const valB = sortField === 'sn' ? Number(b.sn) : getNumericField(b, sortField);
        if (Number.isFinite(valA) && Number.isFinite(valB) && valA !== valB) {
          return (valA - valB) * dir;
        }
      }
      const strA = sortField === 'currency' ? (a.currency || 'ETB') : String((a as any)[sortField] ?? '');
      const strB = sortField === 'currency' ? (b.currency || 'ETB') : String((b as any)[sortField] ?? '');
      return strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' }) * dir;
    });
    return copy;
  }, [filteredRecords, sortField, sortDirection]);

  const totalPages = useMemo(() => {
    if (pageSize === 'all' || sortedRecords.length === 0) return 1;
    return Math.max(1, Math.ceil(sortedRecords.length / pageSize));
  }, [sortedRecords.length, pageSize]);

  const safeCurrentPage = Math.min(currentPage, totalPages);

  const pagedRecords = useMemo(() => {
    if (pageSize === 'all') return sortedRecords;
    const start = (safeCurrentPage - 1) * pageSize;
    return sortedRecords.slice(start, start + pageSize);
  }, [sortedRecords, safeCurrentPage, pageSize]);

  const summary = useMemo(() => {
    const totals = {
      rows: sortedRecords.length,
      fobPrice: 0,
      nbe: 0,
      lc: 0,
      freight: 0,
      storage: 0,
      custom: 0,
      insurance: 0,
      provision11: 0,
      pms1975: 0,
      margin10: 0,
      finalPrice: 0
    };
    const currencies = new Set<string>();
    const units = new Set<string>();

    sortedRecords.forEach((r) => {
      totals.fobPrice += getNumericField(r, 'fobPrice');
      totals.nbe += getNumericField(r, 'nbe');
      totals.lc += getNumericField(r, 'lc');
      totals.freight += getNumericField(r, 'freight');
      totals.storage += getNumericField(r, 'storage');
      totals.custom += getNumericField(r, 'custom');
      totals.insurance += getNumericField(r, 'insurance');
      totals.provision11 += getNumericField(r, 'provision11');
      totals.pms1975 += getNumericField(r, 'pms1975');
      totals.margin10 += getNumericField(r, 'margin10');
      totals.finalPrice += getNumericField(r, 'finalPrice');
      if ((r.currency || 'ETB').trim()) currencies.add((r.currency || 'ETB').trim());
      if ((r.unit || '').trim()) units.add((r.unit || '').trim());
    });

    return {
      ...totals,
      currencyCount: currencies.size,
      unitCount: units.size
    };
  }, [sortedRecords]);

  const visibleColCount = useMemo(
    () => Object.values(visibleColumns).filter(Boolean).length,
    [visibleColumns]
  );

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    currencyFilter !== 'all' ||
    unitFilter !== 'all' ||
    sortField !== null;

  const resetAllFilters = () => {
    setSearchQuery('');
    setCurrencyFilter('all');
    setUnitFilter('all');
    setSortField(null);
    setSortDirection('asc');
    setCurrentPage(1);
  };

  const handleSortClick = (colKey: CostColumnKey) => {
    if (sortField !== colKey) {
      setSortField(colKey);
      setSortDirection('asc');
    } else if (sortDirection === 'asc') {
      setSortDirection('desc');
    } else {
      setSortField(null);
      setSortDirection('asc');
    }
  };

  const allPageSelected =
    pagedRecords.length > 0 && pagedRecords.every((r) => selectedIds.has(r.id));

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) pagedRecords.forEach((r) => next.delete(r.id));
      else pagedRecords.forEach((r) => next.add(r.id));
      return next;
    });
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedRecords = useMemo(
    () => sortedRecords.filter((r) => selectedIds.has(r.id)),
    [sortedRecords, selectedIds]
  );

  const handleDeleteSelected = () => {
    if (selectedRecords.length === 0 || !onDeleteRecord) return;
    selectedRecords.forEach((r) => onDeleteRecord(r.id));
    setSelectedIds(new Set());
  };

  const buildRecordFromDraft = (
    draft: CostDraft,
    existing?: ProcurementRequestRecord | null
  ): ProcurementRequestRecord => {
    const fobPrice = Number(draft.fobPrice) || 0;
    const nbe = Number(draft.nbe) || 0;
    const lc = Number(draft.lc) || 0;
    const freight = Number(draft.freight) || 0;
    const storage = Number(draft.storage) || 0;
    const custom = Number(draft.custom) || 0;
    const insurance = Number(draft.insurance) || 0;
    const provision11 = Number(draft.provision11) || 0;
    const pms1975 = Number(draft.pms1975) || 0;
    const margin10 = Number(draft.margin10) || 0;
    const finalPrice = Number(draft.finalPrice) || 0;

    return {
      ...(existing || {}),
      id:
        existing?.id ||
        `proc_${workflowKey}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      workflowKey,
      sn: draft.sn !== '' ? draft.sn : scopedRecords.length + 1,
      itemName: draft.itemName.trim(),
      category: existing?.category || '',
      unit: draft.unit.trim() || 'Each',
      currency: draft.currency.trim() || 'ETB',
      fobPrice,
      nbe,
      lc,
      freight,
      storage,
      custom,
      insurance,
      provision11,
      pms1975,
      margin10,
      finalPrice,
      orderedQty: existing?.orderedQty || 1,
      unitEstimatedPriceUsd: fobPrice,
      psmPercent: existing?.psmPercent || 0,
      unitPriceIncludingPsm: finalPrice,
      totalEstimatedPriceIncludingPsm: finalPrice,
      beneficiary: existing?.beneficiary || '',
      specialtyServiceKitName: existing?.specialtyServiceKitName || '',
      sourceOfFund: existing?.sourceOfFund || '',
      year: existing?.year || new Date().getFullYear().toString(),
      uploadedAt: new Date().toISOString(),
      sourceFile: existing?.sourceFile || 'Direct Entry'
    };
  };

  const startInlineEdit = (rec: ProcurementRequestRecord) => {
    setInlineEditId(rec.id);
    setInlineDraft({
      sn: rec.sn,
      itemName: rec.itemName,
      unit: rec.unit || 'Each',
      currency: rec.currency || 'ETB',
      fobPrice: getNumericField(rec, 'fobPrice'),
      nbe: getNumericField(rec, 'nbe'),
      lc: getNumericField(rec, 'lc'),
      freight: getNumericField(rec, 'freight'),
      storage: getNumericField(rec, 'storage'),
      custom: getNumericField(rec, 'custom'),
      insurance: getNumericField(rec, 'insurance'),
      provision11: getNumericField(rec, 'provision11'),
      pms1975: getNumericField(rec, 'pms1975'),
      margin10: getNumericField(rec, 'margin10'),
      finalPrice: getNumericField(rec, 'finalPrice')
    });
  };

  const cancelInlineEdit = () => {
    setInlineEditId(null);
    setInlineDraft(null);
  };

  const saveInlineEdit = (original: ProcurementRequestRecord) => {
    if (!inlineDraft || !inlineDraft.itemName.trim()) return;
    onUpdateRecord?.(buildRecordFromDraft(inlineDraft, original));
    setInlineEditId(null);
    setInlineDraft(null);
  };

  const openAddModal = () => {
    setEditingRecord(null);
    setFormState(createEmptyDraft(scopedRecords.length + 1));
    setIsModalOpen(true);
  };

  const openEditModal = (rec: ProcurementRequestRecord) => {
    setEditingRecord(rec);
    setFormState({
      sn: rec.sn,
      itemName: rec.itemName,
      unit: rec.unit || 'Each',
      currency: rec.currency || 'ETB',
      fobPrice: getNumericField(rec, 'fobPrice'),
      nbe: getNumericField(rec, 'nbe'),
      lc: getNumericField(rec, 'lc'),
      freight: getNumericField(rec, 'freight'),
      storage: getNumericField(rec, 'storage'),
      custom: getNumericField(rec, 'custom'),
      insurance: getNumericField(rec, 'insurance'),
      provision11: getNumericField(rec, 'provision11'),
      pms1975: getNumericField(rec, 'pms1975'),
      margin10: getNumericField(rec, 'margin10'),
      finalPrice: getNumericField(rec, 'finalPrice')
    });
    setIsModalOpen(true);
  };

  const handleSaveRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.itemName.trim()) return;
    const record = buildRecordFromDraft(formState, editingRecord);
    if (editingRecord) {
      onUpdateRecord?.(record);
    } else {
      onAddRecord?.(record);
    }
    setIsModalOpen(false);
    setEditingRecord(null);
  };

  const handleAutoComputeFormPercentagesAndFinal = () => {
    setFormState((prev) => {
      const landedBase =
        (Number(prev.fobPrice) || 0) +
        (Number(prev.nbe) || 0) +
        (Number(prev.lc) || 0) +
        (Number(prev.freight) || 0) +
        (Number(prev.storage) || 0) +
        (Number(prev.custom) || 0) +
        (Number(prev.insurance) || 0);
      const provision11 =
        Number(prev.provision11) > 0 ? Number(prev.provision11) : Number((landedBase * 0.11).toFixed(2));
      const pms1975 =
        Number(prev.pms1975) > 0 ? Number(prev.pms1975) : Number((landedBase * 0.1975).toFixed(2));
      const subtotalBeforeMargin = landedBase + provision11 + pms1975;
      const margin10 =
        Number(prev.margin10) > 0
          ? Number(prev.margin10)
          : Number((subtotalBeforeMargin * 0.1).toFixed(2));
      const finalPrice = Number((subtotalBeforeMargin + margin10).toFixed(2));
      return { ...prev, provision11, pms1975, margin10, finalPrice };
    });
  };

  const handleSumToFinalPrice = () => {
    setFormState((prev) => {
      const total =
        (Number(prev.fobPrice) || 0) +
        (Number(prev.nbe) || 0) +
        (Number(prev.lc) || 0) +
        (Number(prev.freight) || 0) +
        (Number(prev.storage) || 0) +
        (Number(prev.custom) || 0) +
        (Number(prev.insurance) || 0) +
        (Number(prev.provision11) || 0) +
        (Number(prev.pms1975) || 0) +
        (Number(prev.margin10) || 0);
      return { ...prev, finalPrice: Number(total.toFixed(2)) };
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadSuccess(null);
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      if (!workbook.SheetNames.length) {
        setUploadError('The uploaded file contains no sheets.');
        return;
      }

      const now = new Date().toISOString();
      const parsed: ProcurementRequestRecord[] = [];
      let sheetsUsed = 0;

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) continue;
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          defval: '',
          blankrows: false
        });
        if (!matrix.length) continue;

        let headerRowIdx = 0;
        let bestScore = -1;
        const scanLimit = Math.min(matrix.length, 25);
        for (let r = 0; r < scanLimit; r++) {
          const rowCells = Array.isArray(matrix[r]) ? matrix[r] : [];
          const score = scoreCostHeaderRow(rowCells);
          if (score > bestScore) {
            bestScore = score;
            headerRowIdx = r;
          }
        }

        const rawHeaders = Array.isArray(matrix[headerRowIdx]) ? matrix[headerRowIdx] : [];
        const headers = rawHeaders.map((h, i) => {
          const label = String(h ?? '').trim();
          return label || `Column_${i + 1}`;
        });

        const dataRows = matrix.slice(headerRowIdx + 1);
        let sheetRowCount = 0;

        for (let rIdx = 0; rIdx < dataRows.length; rIdx++) {
          const cells = Array.isArray(dataRows[rIdx]) ? dataRows[rIdx] : [];
          if (!cells.some((c) => String(c ?? '').trim() !== '')) continue;

          const row: Record<string, unknown> = {};
          headers.forEach((h, i) => {
            row[h] = cells[i] ?? '';
          });

          const rawSn = String(
            pickColumnValue(row, ['S/N', 'SN', 'S.N', 'No', 'Item No', 'Sr No']) || ''
          ).trim();
          let itemName = String(
            pickColumnValue(row, [
              'Item Description',
              'Item Name',
              'Description',
              'Equipment Name',
              'Medical Device',
              'Item',
              'Name'
            ]) || ''
          ).trim();

          const unit = String(pickColumnValue(row, ['Unit', 'UOM', 'Unit of Measure']) || '').trim();
          const currency = String(pickColumnValue(row, ['Currency', 'Curr', 'CCY']) || '').trim();

          const lowerCheck = `${rawSn} ${itemName}`.toLowerCase();
          if (
            !unit &&
            !currency &&
            /\b(grand\s*total|sub\s*total|total\s*price|^total$)\b/.test(lowerCheck.trim())
          ) {
            continue;
          }

          if (!itemName) {
            const firstText = cells.find((c) => {
              const s = String(c ?? '').trim();
              return s !== '' && isNaN(Number(s.replace(/,/g, '')));
            });
            if (firstText) itemName = String(firstText).trim();
            else continue;
          }

          const fobPrice = parseCostNumeric(pickColumnValue(row, ['FOB Price', 'FOB', 'Unit FOB Price']));
          const nbe = parseCostNumeric(pickColumnValue(row, ['NBE', 'NBE Charge', 'NBE Fee']));
          const lc = parseCostNumeric(pickColumnValue(row, ['LC', 'L/C', 'Letter of Credit']));
          const freight = parseCostNumeric(pickColumnValue(row, ['Freight', 'Freight Cost', 'Shipping']));
          const storage = parseCostNumeric(pickColumnValue(row, ['Storage', 'Warehouse', 'Demurrage']));
          const custom = parseCostNumeric(pickColumnValue(row, ['Custom', 'Customs', 'Duty', 'Tax']));
          const insurance = parseCostNumeric(pickColumnValue(row, ['Insurance']));
          const provision11 = parseCostNumeric(
            pickColumnValue(row, ['Provision 11%', 'Provision 11 %', 'Provision11%', 'Provision'])
          );
          const pms1975 = parseCostNumeric(
            pickColumnValue(row, ['PMS 19.75%', 'PMS 19.75 %', 'PMS19.75%', 'PMS', 'PSM'])
          );
          const margin10 = parseCostNumeric(
            pickColumnValue(row, ['Margin 10%', 'Margin10%', 'Margin 10 %', 'Margin'])
          );
          const rawFinal = pickColumnValue(row, ['Final Price', 'Total Price', 'Grand Total', 'Final']);
          const parsedFinal = parseCostNumeric(rawFinal);
          const computedSum =
            fobPrice + nbe + lc + freight + storage + custom + insurance + provision11 + pms1975 + margin10;
          const finalPrice =
            String(rawFinal ?? '').trim() !== '' ? parsedFinal : Number(computedSum.toFixed(2));

          parsed.push({
            id: `proc_${workflowKey}_${Date.now()}_${parsed.length}_${Math.random().toString(36).slice(2, 6)}`,
            workflowKey,
            sn: rawSn !== '' ? rawSn : parsed.length + 1,
            itemName,
            category: '',
            unit: unit || 'Each',
            currency: currency || 'ETB',
            fobPrice,
            nbe,
            lc,
            freight,
            storage,
            custom,
            insurance,
            provision11,
            pms1975,
            margin10,
            finalPrice,
            orderedQty: 1,
            unitEstimatedPriceUsd: fobPrice,
            psmPercent: 0,
            unitPriceIncludingPsm: finalPrice,
            totalEstimatedPriceIncludingPsm: finalPrice,
            beneficiary: '',
            specialtyServiceKitName: '',
            sourceOfFund: '',
            year: new Date().getFullYear().toString(),
            uploadedAt: now,
            sourceFile: `${file.name}${workbook.SheetNames.length > 1 ? ` (${sheetName})` : ''}`
          });
          sheetRowCount += 1;
        }

        if (sheetRowCount > 0) sheetsUsed += 1;
      }

      if (parsed.length === 0) {
        setUploadError('No valid rows were found matching the 15-column MXCD TO DMD format.');
        return;
      }

      onUploadData?.(workflowKey, parsed, uploadMode, file.name);
      resetAllFilters();
      setSelectedIds(new Set());
      setUploadSuccess(
        `Uploaded ${formatNumber(parsed.length)} row(s) from "${file.name}"${
          sheetsUsed > 1 ? ` across ${sheetsUsed} sheets` : ''
        } into MXCD TO DMD (${uploadMode === 'replace' ? 'Replaced' : 'Appended'}).`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse spreadsheet.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toExportRows = (list: ProcurementRequestRecord[]) =>
    list.map((r, idx) => ({
      'S/N': r.sn || idx + 1,
      'Item Description': r.itemName,
      'Unit': r.unit || 'Each',
      'Currency': r.currency || 'ETB',
      'FOB Price': getNumericField(r, 'fobPrice'),
      'NBE': getNumericField(r, 'nbe'),
      'LC': getNumericField(r, 'lc'),
      'Freight': getNumericField(r, 'freight'),
      'Storage': getNumericField(r, 'storage'),
      'Custom': getNumericField(r, 'custom'),
      'Insurance': getNumericField(r, 'insurance'),
      'Provision 11%': getNumericField(r, 'provision11'),
      'PMS 19.75%': getNumericField(r, 'pms1975'),
      'Margin 10%': getNumericField(r, 'margin10'),
      'Final Price': getNumericField(r, 'finalPrice')
    }));

  const handleExportExcel = (rowsToExport: ProcurementRequestRecord[] = sortedRecords, suffix = 'Export') => {
    if (rowsToExport.length === 0) return;
    const ws = XLSX.utils.json_to_sheet(toExportRows(rowsToExport));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MXCD TO DMD');
    XLSX.writeFile(wb, `MXCD_TO_DMD_${suffix}.xlsx`);
  };

  const handleExportCsv = (rowsToExport: ProcurementRequestRecord[] = sortedRecords, suffix = 'Export') => {
    if (rowsToExport.length === 0) return;
    downloadCSV(`MXCD_TO_DMD_${suffix}.csv`, toExportRows(rowsToExport));
  };

  const handleDownloadTemplate = () => {
    const templateRow = [
      {
        'S/N': 1,
        'Item Description': 'MRI Machine 1.5 Tesla',
        'Unit': 'Each',
        'Currency': 'ETB',
        'FOB Price': 0,
        'NBE': 0,
        'LC': 0,
        'Freight': 0,
        'Storage': 0,
        'Custom': 0,
        'Insurance': 0,
        'Provision 11%': 0,
        'PMS 19.75%': 0,
        'Margin 10%': 0,
        'Final Price': 0
      }
    ];
    const ws = XLSX.utils.json_to_sheet(templateRow);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MXCD TO DMD');
    XLSX.writeFile(wb, 'MXCD_TO_DMD_Template_15_Columns.xlsx');
  };

  const cellPad = density === 'compact' ? 'py-1.5 px-2 text-[11px]' : 'py-2.5 px-2.5 text-xs';
  const startRowNumber =
    sortedRecords.length === 0 ? 0 : pageSize === 'all' ? 1 : (safeCurrentPage - 1) * pageSize + 1;
  const endRowNumber =
    pageSize === 'all' ? sortedRecords.length : Math.min(sortedRecords.length, safeCurrentPage * pageSize);

  return (
    <div className="space-y-3">
      {/* Square Header Banner */}
      <div className={`${SQUARE_GRID_SURFACE} border border-slate-300 rounded-none p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2.5 rounded-none text-white shrink-0 border border-slate-900/10 bg-purple-600">
            <Warehouse className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
              MXCD TO DMD
            </h3>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={openAddModal}
            className="px-3 py-2 rounded-none text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Row</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSendDossierOpen(true)}
            className="px-3 py-2 rounded-none text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            title="Send selected (or all filtered) costing rows as a named archive"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {selectedIds.size > 0
                ? `${routing.buttonLabel} (${selectedIds.size})`
                : routing.buttonLabel}
            </span>
          </button>

          <div className="inline-flex items-center rounded-none border border-slate-300 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setUploadMode('append')}
              className={`px-2.5 py-1.5 rounded-none text-[11px] font-bold cursor-pointer transition whitespace-nowrap ${
                uploadMode === 'append' ? 'bg-white text-slate-900 border border-slate-300' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Append
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('replace')}
              className={`px-2.5 py-1.5 rounded-none text-[11px] font-bold cursor-pointer transition whitespace-nowrap ${
                uploadMode === 'replace' ? 'bg-white text-slate-900 border border-slate-300' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Replace
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 rounded-none text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Excel/CSV</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3 py-2 rounded-none text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Template</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportExcel(sortedRecords, 'Export')}
            disabled={sortedRecords.length === 0}
            className="px-3 py-2 rounded-none text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-blue-600" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportCsv(sortedRecords, 'Export')}
            disabled={sortedRecords.length === 0}
            className="px-3 py-2 rounded-none text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            <span>CSV</span>
          </button>

          {isAdmin && scopedRecords.length > 0 && onClearData && (
            <button
              type="button"
              onClick={() => setIsClearConfirmOpen(true)}
              className="px-3 py-2 rounded-none text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {uploadSuccess && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-none px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{uploadSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadSuccess(null)}
            className="p-1 hover:bg-emerald-100 rounded-none cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {uploadError && (
        <div className="bg-rose-50 border border-rose-300 text-rose-800 rounded-none px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="p-1 hover:bg-rose-100 rounded-none cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sent & Received Dossiers Ledger (matches exact S/N | Date | Dossier Name | Authorized Person | Role | Status | Actions format) */}
      <ProcurementDossierPanel
        workflowKey={workflowKey}
        allRecords={records}
        onDeleteDossier={onDeleteRecord}
        onOpenSendModal={() => setIsSendDossierOpen(true)}
        sendButtonLabel={
          selectedIds.size > 0
            ? `${routing.buttonLabel} (${selectedIds.size})`
            : routing.buttonLabel
        }
        onLoadDossierItems={
          onUploadData
            ? (items, dossierName) => {
                const cloned = items.map((it, i) => ({
                  ...it,
                  id: `loaded-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
                  workflowKey,
                  recordKind: 'item' as const,
                  dossierMeta: undefined
                }));
                onUploadData(workflowKey, cloned, 'append', `Archive: ${dossierName}`);
                setUploadSuccess(`Loaded ${formatNumber(cloned.length)} row(s) from archive "${dossierName}".`);
              }
            : undefined
        }
      />

      {/* Square KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-0 border border-slate-300 bg-white">
        <div className={`${SQUARE_GRID_SURFACE} p-3.5 border-b lg:border-b-0 border-r border-slate-300`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Costed Line Items</span>
            <Package className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
            {formatNumber(summary.rows)}
          </div>
        </div>
        <div className={`${SQUARE_GRID_SURFACE} p-3.5 border-b lg:border-b-0 lg:border-r border-slate-300`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Total FOB Price</span>
            <Coins className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1 truncate">
            {formatDec2(summary.fobPrice)}
          </div>
        </div>
        <div className={`${SQUARE_GRID_SURFACE} p-3.5 border-r border-slate-300`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Total Final Price</span>
            <Coins className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-purple-700 font-mono tabular-nums mt-1 truncate">
            {formatDec2(summary.finalPrice)}
          </div>
        </div>
        <div className={`${SQUARE_GRID_SURFACE} p-3.5`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Currencies / Units</span>
            <Warehouse className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
            {formatNumber(summary.currencyCount)}{' '}
            <span className="text-sm font-semibold text-slate-500">/ {formatNumber(summary.unitCount)}</span>
          </div>
        </div>
      </div>

      {/* Filters, Density & Column Controls */}
      <div className={`${SQUARE_GRID_SURFACE} border border-slate-300 rounded-none p-3 flex flex-wrap items-center gap-2`}>
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search Item Description, S/N, Unit, or Currency..."
            className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-300 rounded-none focus:outline-none focus:border-slate-900"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={currencyFilter}
          onChange={(e) => {
            setCurrencyFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-none text-slate-700 focus:outline-none focus:border-slate-900"
        >
          <option value="all">All Currencies ({uniqueCurrencies.length})</option>
          {uniqueCurrencies.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={unitFilter}
          onChange={(e) => {
            setUnitFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-none text-slate-700 focus:outline-none focus:border-slate-900"
        >
          <option value="all">All Units ({uniqueUnits.length})</option>
          {uniqueUnits.map((u) => (
            <option key={u} value={u}>{u}</option>
          ))}
        </select>

        {/* Density Toggle */}
        <div className="inline-flex items-center border border-slate-300 bg-slate-100 rounded-none p-0.5">
          <button
            type="button"
            onClick={() => setDensity('standard')}
            className={`px-2 py-1.5 text-[11px] font-bold rounded-none cursor-pointer flex items-center gap-1 whitespace-nowrap ${
              density === 'standard' ? 'bg-white text-slate-900 border border-slate-300' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Standard</span>
          </button>
          <button
            type="button"
            onClick={() => setDensity('compact')}
            className={`px-2 py-1.5 text-[11px] font-bold rounded-none cursor-pointer whitespace-nowrap ${
              density === 'compact' ? 'bg-white text-slate-900 border border-slate-300' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Compact
          </button>
        </div>

        {/* Columns Toggle */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsColumnDropdownOpen((prev) => !prev)}
            className="px-3 py-2 text-xs font-bold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-none flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Columns className="w-3.5 h-3.5" />
            <span>Columns ({visibleColCount}/15)</span>
            <ChevronDown className="w-3 h-3" />
          </button>
          {isColumnDropdownOpen && (
            <div className="absolute right-0 mt-1 w-64 bg-white border border-slate-300 rounded-none shadow-xl z-30 p-2.5 space-y-1">
              <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <span>Toggle Cost Columns</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibleColumns(DEFAULT_VISIBLE_COLUMNS)}
                    className="text-purple-600 hover:underline cursor-pointer"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsColumnDropdownOpen(false)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-0.5">
                {MXCD_COLUMNS.map((col) => (
                  <label
                    key={col.key}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-none hover:bg-slate-50 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={visibleColumns[col.key]}
                      onChange={() =>
                        setVisibleColumns((prev) => ({ ...prev, [col.key]: !prev[col.key] }))
                      }
                      className="rounded-none border-slate-400"
                    />
                    <span className="truncate">{col.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="px-2.5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-none flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Bulk Selection Bar */}
      {selectedIds.size > 0 && (
        <div className="bg-slate-900 text-white border border-slate-800 rounded-none px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono tabular-nums font-bold">
            {formatNumber(selectedRecords.length)} row(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportExcel(selectedRecords, 'Selected')}
              className="px-2.5 py-1.5 rounded-none bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-purple-300" />
              <span>Export Selected Excel</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportCsv(selectedRecords, 'Selected')}
              className="px-2.5 py-1.5 rounded-none bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-300" />
              <span>Export Selected CSV</span>
            </button>
            {onDeleteRecord && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="px-2.5 py-1.5 rounded-none bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-2.5 py-1.5 rounded-none bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Official 15-Column Costing Sheet Table */}
      <div className="bg-white border border-slate-300 rounded-none shadow-xs overflow-hidden">
        <div className="overflow-auto max-h-[65vh]">
          <table className="w-full text-left border-collapse border border-slate-300 text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-900 text-white text-[11px] font-bold">
                <th className="py-2.5 px-2 border border-slate-700 text-center w-9">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectPage}
                    title="Select all rows on current page"
                    className="rounded-none border-slate-400 cursor-pointer accent-purple-500"
                  />
                </th>
                {MXCD_COLUMNS.map((col) =>
                  visibleColumns[col.key] ? (
                    <th
                      key={col.key}
                      className={`py-2.5 px-2 border border-slate-700 whitespace-nowrap select-none ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSortClick(col.key)}
                        className={`inline-flex items-center gap-1 hover:text-purple-300 transition-colors cursor-pointer ${
                          col.align === 'right'
                            ? 'flex-row-reverse w-full justify-start'
                            : col.align === 'center'
                            ? 'justify-center w-full'
                            : 'justify-start w-full'
                        }`}
                      >
                        <span>{col.label}</span>
                        {sortField === col.key ? (
                          sortDirection === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-purple-300 shrink-0" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-purple-300 shrink-0" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                      </button>
                    </th>
                  ) : null
                )}
                <th className="py-2.5 px-2 border border-slate-700 text-center whitespace-nowrap w-20">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="text-slate-800">
              {pagedRecords.length === 0 ? (
                <tr>
                  <td colSpan={visibleColCount + 2} className={`py-14 px-4 text-center ${SQUARE_GRID_SURFACE}`}>
                    <div className="max-w-lg mx-auto space-y-3 bg-white border border-slate-300 p-6">
                      <div className="w-11 h-11 rounded-none mx-auto flex items-center justify-center bg-purple-50 text-purple-700 border border-purple-300">
                        <Warehouse className="w-5 h-5" />
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {scopedRecords.length === 0
                          ? 'No MXCD TO DMD costing rows yet'
                          : 'No rows match your current search or filters'}
                      </div>
                      <p className="text-xs text-slate-600">
                        {scopedRecords.length === 0
                          ? 'Add a row or upload an Excel/CSV sheet matching the 15-column costing format (S/N, Item Description, Unit, Currency, FOB Price, NBE, LC, Freight, Storage, Custom, Insurance, Provision 11%, PMS 19.75%, Margin 10%, Final Price).'
                          : 'Clear your filters or search query to see all rows.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        {scopedRecords.length === 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={openAddModal}
                              className="px-3.5 py-2 rounded-none text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white flex items-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add First Row</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="px-3.5 py-2 rounded-none text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1.5 cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload Excel/CSV</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleDownloadTemplate}
                              className="px-3.5 py-2 rounded-none text-xs font-bold bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 flex items-center gap-1.5 cursor-pointer"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Download 15-Col Template</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={resetAllFilters}
                            className="px-3.5 py-2 rounded-none text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                pagedRecords.map((rec, idx) => {
                  const isSelected = selectedIds.has(rec.id);
                  const isInlineEditing = inlineEditId === rec.id && inlineDraft !== null;
                  const rowBg = isInlineEditing
                    ? 'bg-amber-50/90'
                    : isSelected
                    ? 'bg-purple-50/90'
                    : idx % 2 === 0
                    ? 'bg-white'
                    : 'bg-slate-50/75';

                  return (
                    <tr
                      key={rec.id}
                      onDoubleClick={() => {
                        if (!isInlineEditing) startInlineEdit(rec);
                      }}
                      onKeyDown={(e) => {
                        if (!isInlineEditing) return;
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          saveInlineEdit(rec);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          cancelInlineEdit();
                        }
                      }}
                      className={`${rowBg} hover:bg-purple-50/60 transition-colors`}
                    >
                      <td className={`${cellPad} border border-slate-300 text-center`}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRow(rec.id)}
                          aria-label={`Select row ${rec.itemName}`}
                          className="rounded-none border-slate-400 cursor-pointer accent-slate-900"
                        />
                      </td>

                      {visibleColumns.sn && (
                        <td className={`${cellPad} border border-slate-300 text-center font-mono tabular-nums font-semibold text-slate-700 whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.sn}
                              onChange={(e) => setInlineDraft((d) => (d ? { ...d, sn: e.target.value } : d))}
                              className="w-12 px-1 py-1 text-center font-mono bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            rec.sn || startRowNumber + idx
                          )}
                        </td>
                      )}

                      {visibleColumns.itemName && (
                        <td className={`${cellPad} border border-slate-300 font-semibold text-slate-900 min-w-[200px]`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.itemName}
                              onChange={(e) => setInlineDraft((d) => (d ? { ...d, itemName: e.target.value } : d))}
                              className="w-full px-2 py-1 bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            rec.itemName
                          )}
                        </td>
                      )}

                      {visibleColumns.unit && (
                        <td className={`${cellPad} border border-slate-300 text-center whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.unit}
                              onChange={(e) => setInlineDraft((d) => (d ? { ...d, unit: e.target.value } : d))}
                              className="w-16 px-1.5 py-1 text-center bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            rec.unit || 'Each'
                          )}
                        </td>
                      )}

                      {visibleColumns.currency && (
                        <td className={`${cellPad} border border-slate-300 text-center font-mono font-semibold whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.currency}
                              onChange={(e) => setInlineDraft((d) => (d ? { ...d, currency: e.target.value } : d))}
                              className="w-16 px-1.5 py-1 text-center font-mono bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            rec.currency || 'ETB'
                          )}
                        </td>
                      )}

                      {(
                        [
                          'fobPrice',
                          'nbe',
                          'lc',
                          'freight',
                          'storage',
                          'custom',
                          'insurance',
                          'provision11',
                          'pms1975',
                          'margin10',
                          'finalPrice'
                        ] as const
                      ).map((numKey) =>
                        visibleColumns[numKey] ? (
                          <td
                            key={numKey}
                            className={`${cellPad} border border-slate-300 text-right font-mono tabular-nums whitespace-nowrap ${
                              numKey === 'finalPrice' ? 'font-black text-slate-950 bg-purple-50/40' : 'text-slate-800'
                            }`}
                          >
                            {isInlineEditing ? (
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={inlineDraft[numKey]}
                                onChange={(e) =>
                                  setInlineDraft((d) =>
                                    d ? { ...d, [numKey]: Number(e.target.value) || 0 } : d
                                  )
                                }
                                className="w-20 px-1.5 py-1 text-right font-mono bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                              />
                            ) : (
                              formatDec2(getNumericField(rec, numKey))
                            )}
                          </td>
                        ) : null
                      )}

                      <td className={`${cellPad} border border-slate-300 text-center whitespace-nowrap`}>
                        {isInlineEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveInlineEdit(rec)}
                              title="Save row (Enter)"
                              className="p-1 rounded-none bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelInlineEdit}
                              title="Cancel (Esc)"
                              className="p-1 rounded-none bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              title="Edit row (or double-click row for inline edit)"
                              className="p-1 rounded-none hover:bg-purple-50 text-purple-700 border border-transparent hover:border-purple-300 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRecord?.(rec.id)}
                              title="Delete row"
                              className="p-1 rounded-none hover:bg-rose-50 text-rose-600 border border-transparent hover:border-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {sortedRecords.length > 0 && (
              <tfoot className="sticky bottom-0 z-10 bg-slate-100 border-t-2 border-slate-400 text-xs font-extrabold text-slate-900">
                <tr>
                  <td className="py-2.5 px-2 border border-slate-300 text-center font-mono">—</td>
                  {visibleColumns.sn && (
                    <td className="py-2.5 px-2 border border-slate-300 text-center font-mono">—</td>
                  )}
                  {visibleColumns.itemName && (
                    <td className="py-2.5 px-2 border border-slate-300 whitespace-nowrap">
                      TOTAL ({formatNumber(summary.rows)} items)
                    </td>
                  )}
                  {visibleColumns.unit && <td className="py-2.5 px-2 border border-slate-300" />}
                  {visibleColumns.currency && <td className="py-2.5 px-2 border border-slate-300" />}
                  {(
                    [
                      'fobPrice',
                      'nbe',
                      'lc',
                      'freight',
                      'storage',
                      'custom',
                      'insurance',
                      'provision11',
                      'pms1975',
                      'margin10',
                      'finalPrice'
                    ] as const
                  ).map((numKey) =>
                    visibleColumns[numKey] ? (
                      <td
                        key={numKey}
                        className={`py-2.5 px-2 border border-slate-300 text-right font-mono tabular-nums whitespace-nowrap ${
                          numKey === 'finalPrice' ? 'text-purple-800 font-black' : ''
                        }`}
                      >
                        {formatDec2(summary[numKey])}
                      </td>
                    ) : null
                  )}
                  <td className="py-2.5 px-2 border border-slate-300" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Pagination & Tip Bar */}
        <div className={`${SQUARE_GRID_SURFACE} border-t border-slate-300 px-3 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs`}>
          <div className="flex flex-wrap items-center gap-3 text-slate-600">
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              Showing {formatNumber(startRowNumber)}–{formatNumber(endRowNumber)} of {formatNumber(sortedRecords.length)} rows
            </span>
            <span className="hidden md:inline text-[11px] text-slate-500">
              · Double-click any row to edit inline · Click any column header to sort
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
              <span>Rows:</span>
              <select
                value={String(pageSize)}
                onChange={(e) => {
                  const val = e.target.value;
                  setPageSize(val === 'all' ? 'all' : (Number(val) as PageSizeOption));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 text-xs font-mono font-bold bg-white border border-slate-300 rounded-none text-slate-800 focus:outline-none focus:border-slate-900"
              >
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="100">100</option>
                <option value="250">250</option>
                <option value="all">All</option>
              </select>
            </label>

            {pageSize !== 'all' && totalPages > 1 && (
              <div className="inline-flex items-center border border-slate-300 bg-white">
                <button
                  type="button"
                  onClick={() => setCurrentPage(1)}
                  disabled={safeCurrentPage <= 1}
                  className="p-1.5 border-r border-slate-300 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safeCurrentPage <= 1}
                  className="p-1.5 border-r border-slate-300 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2.5 py-1 text-[11px] font-mono tabular-nums font-bold text-slate-800 border-r border-slate-300">
                  {safeCurrentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safeCurrentPage >= totalPages}
                  className="p-1.5 border-r border-slate-300 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={safeCurrentPage >= totalPages}
                  className="p-1.5 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add / Edit Modal (15-Column MXCD TO DMD Form) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-none border border-slate-400 shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className={`${SQUARE_GRID_SURFACE} flex items-center justify-between px-5 py-4 border-b border-slate-300`}>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {editingRecord ? 'Edit Row — MXCD TO DMD' : 'Add Row — MXCD TO DMD'}
                </h4>
                <p className="text-[11px] text-slate-600">
                  Enter costing components directly or use Auto-Calculate to fill Provision 11%, PMS 19.75%, Margin 10%, and Final Price.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-none hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRecord} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">1. S/N</label>
                  <input
                    type="text"
                    value={formState.sn}
                    onChange={(e) => setFormState((prev) => ({ ...prev, sn: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">2. Item Description *</label>
                  <input
                    type="text"
                    required
                    value={formState.itemName}
                    onChange={(e) => setFormState((prev) => ({ ...prev, itemName: e.target.value }))}
                    placeholder="e.g. MRI Machine 1.5 Tesla"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">3. Unit</label>
                  <input
                    type="text"
                    value={formState.unit}
                    onChange={(e) => setFormState((prev) => ({ ...prev, unit: e.target.value }))}
                    placeholder="e.g. Each"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">4. Currency</label>
                  <input
                    type="text"
                    value={formState.currency}
                    onChange={(e) => setFormState((prev) => ({ ...prev, currency: e.target.value }))}
                    placeholder="ETB / USD"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">5. FOB Price</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.fobPrice}
                    onChange={(e) => setFormState((p) => ({ ...p, fobPrice: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">6. NBE</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.nbe}
                    onChange={(e) => setFormState((p) => ({ ...p, nbe: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">7. LC</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.lc}
                    onChange={(e) => setFormState((p) => ({ ...p, lc: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">8. Freight</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.freight}
                    onChange={(e) => setFormState((p) => ({ ...p, freight: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">9. Storage</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.storage}
                    onChange={(e) => setFormState((p) => ({ ...p, storage: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">10. Custom</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.custom}
                    onChange={(e) => setFormState((p) => ({ ...p, custom: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">11. Insurance</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.insurance}
                    onChange={(e) => setFormState((p) => ({ ...p, insurance: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-slate-200">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">12. Provision 11%</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.provision11}
                    onChange={(e) => setFormState((p) => ({ ...p, provision11: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">13. PMS 19.75%</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.pms1975}
                    onChange={(e) => setFormState((p) => ({ ...p, pms1975: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">14. Margin 10%</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.margin10}
                    onChange={(e) => setFormState((p) => ({ ...p, margin10: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-purple-900 mb-1">15. Final Price</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.finalPrice}
                    onChange={(e) => setFormState((p) => ({ ...p, finalPrice: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 bg-purple-50 border border-purple-400 rounded-none font-mono font-bold text-purple-900 focus:bg-white focus:outline-none focus:border-purple-700"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoComputeFormPercentagesAndFinal}
                    className="px-3 py-2 rounded-none text-[11px] font-bold bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5 text-purple-700" />
                    <span>Auto-Compute 11% / 19.75% / 10% &amp; Final</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSumToFinalPrice}
                    className="px-3 py-2 rounded-none text-[11px] font-bold bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 cursor-pointer"
                  >
                    Sum All Fields &rarr; Final Price
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-none font-bold bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-none font-bold bg-purple-600 hover:bg-purple-700 text-white cursor-pointer"
                  >
                    {editingRecord ? 'Save Changes' : 'Add Row'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clear Confirmation Modal */}
      {isClearConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-none border border-slate-400 shadow-2xl w-full max-w-sm p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-none bg-rose-50 text-rose-600 border border-rose-300">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Clear MXCD TO DMD?</h4>
                <p className="text-xs text-slate-600 mt-1">
                  This removes only the {formatNumber(scopedRecords.length)} rows in <strong>MXCD TO DMD</strong>. Other procurement menus are untouched.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsClearConfirmOpen(false)}
                className="px-3.5 py-2 rounded-none text-xs font-bold bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearData?.(workflowKey);
                  setIsClearConfirmOpen(false);
                }}
                className="px-3.5 py-2 rounded-none text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Clear All Rows
              </button>
            </div>
          </div>
        </div>
      )}

      <SendProcurementDossierModal
        isOpen={isSendDossierOpen}
        onClose={() => setIsSendDossierOpen(false)}
        workflowKey={workflowKey}
        schemaType="costing-15col"
        itemsToSend={selectedIds.size > 0 ? selectedRecords : sortedRecords}
        selectedCount={selectedIds.size}
        currentUserName={currentUserName}
        onConfirmSend={({ senderRecord, receiverRecord, pmdInboxRecord, summaryMessage }) => {
          const batch: ProcurementRequestRecord[] = receiverRecord
            ? [senderRecord, receiverRecord]
            : [senderRecord];
          if (onAddRecordsBatch) {
            onAddRecordsBatch(batch, summaryMessage);
          } else if (onAddRecord) {
            batch.forEach((rec) => onAddRecord(rec));
          }
          if (pmdInboxRecord && onSendToProcurementTeam) {
            onSendToProcurementTeam(pmdInboxRecord);
          }
          setSelectedIds(new Set());
          setUploadSuccess(summaryMessage);
        }}
      />
    </div>
  );
};
