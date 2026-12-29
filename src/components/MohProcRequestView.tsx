import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Building2,
  Layers,
  Send,
  Landmark,
  Warehouse,
  ShoppingBag,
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
  RotateCcw
} from 'lucide-react';
import { ProcurementRequestRecord, ProcurementTeamRecord, ProcurementWorkflowKey } from '../types';
import { formatNumber, downloadCSV } from '../utils/formatters';
import { MxcdToDmdCostingView } from './MxcdToDmdCostingView';
import {
  PROCUREMENT_WORKFLOW_ROUTING,
  ProcurementDossierPanel,
  SendProcurementDossierModal,
  isDossierRecord
} from './ProcurementDossierPanel';

export interface ProcurementWorkflowMeta {
  key: ProcurementWorkflowKey;
  title: string;
  shortLabel: string;
  description: string;
  filePrefix: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  accentRing: string;
  accentSoftBg: string;
  badgeClass: string;
  buttonClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const PROCUREMENT_WORKFLOW_META: Record<ProcurementWorkflowKey, ProcurementWorkflowMeta> = {
  'proc-received-from-moh': {
    key: 'proc-received-from-moh',
    title: 'Proc Received From MOH',
    shortLabel: 'Proc Received From MOH',
    description: 'Procurement requests and official requisitions received from the Ministry of Health (MOH)',
    filePrefix: 'Proc_Received_From_MOH',
    accentBg: 'bg-teal-600',
    accentText: 'text-teal-700',
    accentBorder: 'border-teal-500',
    accentRing: 'ring-teal-400/30',
    accentSoftBg: 'bg-teal-50/90',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-300',
    buttonClass: 'bg-teal-600 hover:bg-teal-700 text-white',
    icon: Landmark
  },
  'moh-proc-request-epss': {
    key: 'moh-proc-request-epss',
    title: 'MOH Proc Request TO EPSS',
    shortLabel: 'MOH Proc Request TO EPSS',
    description: '13-column procurement requests submitted by MOH to EPSS including PSM pricing and beneficiary details',
    filePrefix: 'MOH_Proc_Request_TO_EPSS',
    accentBg: 'bg-cyan-600',
    accentText: 'text-cyan-700',
    accentBorder: 'border-cyan-500',
    accentRing: 'ring-cyan-400/30',
    accentSoftBg: 'bg-cyan-50/90',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-300',
    buttonClass: 'bg-cyan-600 hover:bg-cyan-700 text-white',
    icon: Send
  },
  'dmd-to-pmd': {
    key: 'dmd-to-pmd',
    title: 'DMD TO PMD',
    shortLabel: 'DMD TO PMD',
    description: 'Procurement requisitions and technical dossiers transferred from DMD to PMD',
    filePrefix: 'DMD_TO_PMD',
    accentBg: 'bg-amber-500',
    accentText: 'text-amber-700',
    accentBorder: 'border-amber-500',
    accentRing: 'ring-amber-400/30',
    accentSoftBg: 'bg-amber-50/90',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    buttonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
    icon: Layers
  },
  'dmd-to-mxcd': {
    key: 'dmd-to-mxcd',
    title: 'DMD TO MXCD',
    shortLabel: 'DMD TO MXCD',
    description: 'Procurement items and specifications forwarded from DMD to MXCD',
    filePrefix: 'DMD_TO_MXCD',
    accentBg: 'bg-indigo-600',
    accentText: 'text-indigo-700',
    accentBorder: 'border-indigo-500',
    accentRing: 'ring-indigo-400/30',
    accentSoftBg: 'bg-indigo-50/90',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-300',
    buttonClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    icon: Building2
  },
  'mxcd-to-dmd': {
    key: 'mxcd-to-dmd',
    title: 'MXCD TO DMD',
    shortLabel: 'MXCD TO DMD',
    description: '15-column costing and price build-up sent from MXCD to DMD (FOB, NBE, LC, Freight, Storage, Custom, Insurance, Provision 11%, PMS 19.75%, Margin 10%, Final Price)',
    filePrefix: 'MXCD_TO_DMD',
    accentBg: 'bg-purple-600',
    accentText: 'text-purple-700',
    accentBorder: 'border-purple-500',
    accentRing: 'ring-purple-400/30',
    accentSoftBg: 'bg-purple-50/90',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-300',
    buttonClass: 'bg-purple-600 hover:bg-purple-700 text-white',
    icon: Warehouse
  },
  'facility-proc-request-epss': {
    key: 'facility-proc-request-epss',
    title: 'Facility Proc request to EPSS',
    shortLabel: 'Facility Proc request to EPSS',
    description: 'Health facility procurement requests submitted directly to EPSS',
    filePrefix: 'Facility_Proc_Request_TO_EPSS',
    accentBg: 'bg-emerald-600',
    accentText: 'text-emerald-700',
    accentBorder: 'border-emerald-500',
    accentRing: 'ring-emerald-400/30',
    accentSoftBg: 'bg-emerald-50/90',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    buttonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    icon: ShoppingBag
  }
};

const DEFAULT_VISIBLE_COLUMNS = {
  sn: true,
  itemName: true,
  category: true,
  unit: true,
  orderedQty: true,
  unitEstimatedPriceUsd: true,
  psmPercent: true,
  unitPriceIncludingPsm: true,
  totalEstimatedPriceIncludingPsm: true,
  beneficiary: true,
  specialtyServiceKitName: true,
  sourceOfFund: true,
  year: true
};

type ColumnKey = keyof typeof DEFAULT_VISIBLE_COLUMNS;
type SortDirection = 'asc' | 'desc';
type PageSizeOption = 25 | 50 | 100 | 250 | 'all';
type TableDensity = 'standard' | 'compact';

export const PROCUREMENT_WORKFLOW_COLUMNS: Array<{
  key: ColumnKey;
  label: string;
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
}> = [
  { key: 'sn', label: 'SN', align: 'center', numeric: true },
  { key: 'itemName', label: 'Item Name', align: 'left' },
  { key: 'category', label: 'Category', align: 'left' },
  { key: 'unit', label: 'Unit', align: 'center' },
  { key: 'orderedQty', label: 'Ordered Qty', align: 'right', numeric: true },
  { key: 'unitEstimatedPriceUsd', label: 'Unit Estimated Price in USD', align: 'right', numeric: true },
  { key: 'psmPercent', label: 'PSM (%)', align: 'right', numeric: true },
  { key: 'unitPriceIncludingPsm', label: 'Unit Price including PSM', align: 'right', numeric: true },
  { key: 'totalEstimatedPriceIncludingPsm', label: 'Total Estimated Price (including PSM)', align: 'right', numeric: true },
  { key: 'beneficiary', label: 'Beneficiary', align: 'left' },
  { key: 'specialtyServiceKitName', label: 'Specialty Service/Kit Name', align: 'left' },
  { key: 'sourceOfFund', label: 'Source of Fund', align: 'left' },
  { key: 'year', label: 'Year', align: 'center', numeric: true }
];

const NUMERIC_SORT_KEYS = new Set<ColumnKey>([
  'sn',
  'orderedQty',
  'unitEstimatedPriceUsd',
  'psmPercent',
  'unitPriceIncludingPsm',
  'totalEstimatedPriceIncludingPsm',
  'year'
]);

const SQUARE_GRID_SURFACE =
  'bg-white bg-[linear-gradient(to_right,rgba(15,23,42,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.035)_1px,transparent_1px)] [background-size:20px_20px]';

const parseNumeric = (raw: unknown): number => {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const cleaned = String(raw)
    .replace(/,/g, '')
    .replace(/\$/g, '')
    .replace(/%/g, '')
    .replace(/USD/gi, '')
    .trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatUsd = (val: number): string => {
  const num = Number(val) || 0;
  return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const normalizeHeader = (val: unknown): string =>
  String(val ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const HEADER_DETECT_TOKENS = [
  'itemname',
  'itemdescription',
  'description',
  'devicename',
  'equipmentname',
  'category',
  'unit',
  'uom',
  'orderedqty',
  'quantity',
  'qty',
  'price',
  'psm',
  'beneficiary',
  'specialty',
  'sourceoffund',
  'fund',
  'year',
  'sn'
];

const scoreHeaderRow = (cells: unknown[]): number => {
  let score = 0;
  for (const cell of cells) {
    const norm = normalizeHeader(cell);
    if (!norm) continue;
    if (HEADER_DETECT_TOKENS.some((tok) => norm === tok || (tok.length >= 4 && norm.includes(tok)))) {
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

interface InlineEditDraft {
  sn: string | number;
  itemName: string;
  category: string;
  unit: string;
  orderedQty: number;
  unitEstimatedPriceUsd: number;
  psmPercent: number;
  beneficiary: string;
  specialtyServiceKitName: string;
  sourceOfFund: string;
  year: string;
}

interface MohProcRequestViewProps {
  workflowKey: ProcurementWorkflowKey;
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

const MohProcRequestStandardView: React.FC<MohProcRequestViewProps> = ({
  workflowKey,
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
  const meta = PROCUREMENT_WORKFLOW_META[workflowKey];
  const routing = PROCUREMENT_WORKFLOW_ROUTING[workflowKey];
  const Icon = meta.icon;
  const [isSendDossierOpen, setIsSendDossierOpen] = useState(false);

  // Strictly scope line-item records to this single workflow button (exclude dossier envelopes)
  const scopedRecords = useMemo(
    () => records.filter((r) => r.workflowKey === workflowKey && !isDossierRecord(r)),
    [records, workflowKey]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [beneficiaryFilter, setBeneficiaryFilter] = useState('all');
  const [sourceOfFundFilter, setSourceOfFundFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');

  const [sortField, setSortField] = useState<ColumnKey | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);
  const [currentPage, setCurrentPage] = useState(1);
  const [density, setDensity] = useState<TableDensity>('standard');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineDraft, setInlineDraft] = useState<InlineEditDraft | null>(null);

  const [isColumnDropdownOpen, setIsColumnDropdownOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(DEFAULT_VISIBLE_COLUMNS);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ProcurementRequestRecord | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadMode, setUploadMode] = useState<'append' | 'replace'>('append');

  const [formState, setFormState] = useState({
    sn: '' as string | number,
    itemName: '',
    category: '',
    unit: 'PCS',
    orderedQty: 1,
    unitEstimatedPriceUsd: 0,
    psmPercent: 0,
    beneficiary: '',
    specialtyServiceKitName: '',
    sourceOfFund: '',
    year: new Date().getFullYear().toString()
  });

  // Reset ephemeral table state whenever switching between workflow tabs
  useEffect(() => {
    setSelectedIds(new Set());
    setInlineEditId(null);
    setInlineDraft(null);
    setCurrentPage(1);
    setUploadError(null);
    setUploadSuccess(null);
  }, [workflowKey]);

  const computedUnitPriceInclPsm = useMemo(() => {
    const base = Number(formState.unitEstimatedPriceUsd) || 0;
    const psm = Number(formState.psmPercent) || 0;
    return Number((base * (1 + psm / 100)).toFixed(4));
  }, [formState.unitEstimatedPriceUsd, formState.psmPercent]);

  const computedTotalInclPsm = useMemo(() => {
    const qty = Number(formState.orderedQty) || 0;
    return Number((qty * computedUnitPriceInclPsm).toFixed(2));
  }, [formState.orderedQty, computedUnitPriceInclPsm]);

  const inlineComputedUnitIncl = useMemo(() => {
    if (!inlineDraft) return 0;
    const base = Number(inlineDraft.unitEstimatedPriceUsd) || 0;
    const psm = Number(inlineDraft.psmPercent) || 0;
    return Number((base * (1 + psm / 100)).toFixed(4));
  }, [inlineDraft]);

  const inlineComputedTotalIncl = useMemo(() => {
    if (!inlineDraft) return 0;
    const qty = Number(inlineDraft.orderedQty) || 0;
    return Number((qty * inlineComputedUnitIncl).toFixed(2));
  }, [inlineDraft, inlineComputedUnitIncl]);

  const uniqueCategories = useMemo(() => {
    const s = new Set<string>();
    scopedRecords.forEach((r) => r.category?.trim() && s.add(r.category.trim()));
    return Array.from(s).sort();
  }, [scopedRecords]);

  const uniqueBeneficiaries = useMemo(() => {
    const s = new Set<string>();
    scopedRecords.forEach((r) => r.beneficiary?.trim() && s.add(r.beneficiary.trim()));
    return Array.from(s).sort();
  }, [scopedRecords]);

  const uniqueFunds = useMemo(() => {
    const s = new Set<string>();
    scopedRecords.forEach((r) => r.sourceOfFund?.trim() && s.add(r.sourceOfFund.trim()));
    return Array.from(s).sort();
  }, [scopedRecords]);

  const uniqueYears = useMemo(() => {
    const s = new Set<string>();
    scopedRecords.forEach((r) => {
      const y = String(r.year || r.remark || '').trim();
      if (y) s.add(y);
    });
    return Array.from(s).sort().reverse();
  }, [scopedRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return scopedRecords.filter((r) => {
      const recYear = String(r.year || r.remark || '').trim();
      if (categoryFilter !== 'all' && (r.category || '').trim() !== categoryFilter) return false;
      if (beneficiaryFilter !== 'all' && (r.beneficiary || '').trim() !== beneficiaryFilter) return false;
      if (sourceOfFundFilter !== 'all' && (r.sourceOfFund || '').trim() !== sourceOfFundFilter) return false;
      if (yearFilter !== 'all' && recYear !== yearFilter) return false;
      if (!q) return true;
      return [
        r.sn,
        r.itemName,
        r.category,
        r.unit,
        r.beneficiary,
        r.specialtyServiceKitName,
        r.sourceOfFund,
        recYear
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [scopedRecords, searchQuery, categoryFilter, beneficiaryFilter, sourceOfFundFilter, yearFilter]);

  const sortedRecords = useMemo(() => {
    if (!sortField) return filteredRecords;
    const copy = [...filteredRecords];
    const dir = sortDirection === 'asc' ? 1 : -1;

    copy.sort((a, b) => {
      const getVal = (rec: ProcurementRequestRecord): string | number => {
        if (sortField === 'year') return String(rec.year || rec.remark || '').trim();
        return rec[sortField] ?? '';
      };

      const rawA = getVal(a);
      const rawB = getVal(b);

      if (NUMERIC_SORT_KEYS.has(sortField)) {
        const numA = typeof rawA === 'number' ? rawA : Number(String(rawA).replace(/[^0-9.-]/g, ''));
        const numB = typeof rawB === 'number' ? rawB : Number(String(rawB).replace(/[^0-9.-]/g, ''));
        const validA = String(rawA).trim() !== '' && Number.isFinite(numA);
        const validB = String(rawB).trim() !== '' && Number.isFinite(numB);
        if (validA && validB && numA !== numB) {
          return (numA - numB) * dir;
        }
      }

      return String(rawA).localeCompare(String(rawB), undefined, {
        numeric: true,
        sensitivity: 'base'
      }) * dir;
    });

    return copy;
  }, [filteredRecords, sortField, sortDirection]);

  // Reset to page 1 when filters or sort change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, beneficiaryFilter, sourceOfFundFilter, yearFilter, sortField, sortDirection, pageSize]);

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
    let totalQty = 0;
    let totalUsd = 0;
    const funds = new Set<string>();
    const beneficiaries = new Set<string>();
    sortedRecords.forEach((r) => {
      totalQty += Number(r.orderedQty) || 0;
      totalUsd += Number(r.totalEstimatedPriceIncludingPsm) || 0;
      if (r.sourceOfFund?.trim()) funds.add(r.sourceOfFund.trim());
      if (r.beneficiary?.trim()) beneficiaries.add(r.beneficiary.trim());
    });
    return {
      rows: sortedRecords.length,
      totalQty,
      totalUsd,
      fundCount: funds.size,
      beneficiaryCount: beneficiaries.size
    };
  }, [sortedRecords]);

  const pageSummary = useMemo(() => {
    let qty = 0;
    let usd = 0;
    pagedRecords.forEach((r) => {
      qty += Number(r.orderedQty) || 0;
      usd += Number(r.totalEstimatedPriceIncludingPsm) || 0;
    });
    return { qty, usd };
  }, [pagedRecords]);

  const visibleColCount = useMemo(
    () => Object.values(visibleColumns).filter(Boolean).length,
    [visibleColumns]
  );

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    categoryFilter !== 'all' ||
    beneficiaryFilter !== 'all' ||
    sourceOfFundFilter !== 'all' ||
    yearFilter !== 'all' ||
    sortField !== null;

  const resetAllFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setBeneficiaryFilter('all');
    setSourceOfFundFilter('all');
    setYearFilter('all');
    setSortField(null);
    setSortDirection('asc');
    setCurrentPage(1);
  };

  const handleSortClick = (colKey: ColumnKey) => {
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
      if (allPageSelected) {
        pagedRecords.forEach((r) => next.delete(r.id));
      } else {
        pagedRecords.forEach((r) => next.add(r.id));
      }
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

  const selectAllFiltered = () => {
    setSelectedIds(new Set(sortedRecords.map((r) => r.id)));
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

  const startInlineEdit = (rec: ProcurementRequestRecord) => {
    setInlineEditId(rec.id);
    setInlineDraft({
      sn: rec.sn,
      itemName: rec.itemName,
      category: rec.category,
      unit: rec.unit || 'PCS',
      orderedQty: rec.orderedQty,
      unitEstimatedPriceUsd: rec.unitEstimatedPriceUsd,
      psmPercent: rec.psmPercent,
      beneficiary: rec.beneficiary,
      specialtyServiceKitName: rec.specialtyServiceKitName,
      sourceOfFund: rec.sourceOfFund,
      year: String(rec.year || rec.remark || '').trim()
    });
  };

  const cancelInlineEdit = () => {
    setInlineEditId(null);
    setInlineDraft(null);
  };

  const saveInlineEdit = (original: ProcurementRequestRecord) => {
    if (!inlineDraft || !inlineDraft.itemName.trim()) return;
    const updated: ProcurementRequestRecord = {
      ...original,
      sn: inlineDraft.sn !== '' ? inlineDraft.sn : original.sn,
      itemName: inlineDraft.itemName.trim(),
      category: inlineDraft.category.trim(),
      unit: inlineDraft.unit.trim() || 'PCS',
      orderedQty: Number(inlineDraft.orderedQty) || 0,
      unitEstimatedPriceUsd: Number(inlineDraft.unitEstimatedPriceUsd) || 0,
      psmPercent: Number(inlineDraft.psmPercent) || 0,
      unitPriceIncludingPsm: inlineComputedUnitIncl,
      totalEstimatedPriceIncludingPsm: inlineComputedTotalIncl,
      beneficiary: inlineDraft.beneficiary.trim(),
      specialtyServiceKitName: inlineDraft.specialtyServiceKitName.trim(),
      sourceOfFund: inlineDraft.sourceOfFund.trim(),
      year: inlineDraft.year.trim(),
      uploadedAt: new Date().toISOString()
    };
    onUpdateRecord?.(updated);
    setInlineEditId(null);
    setInlineDraft(null);
  };

  const openAddModal = () => {
    setEditingRecord(null);
    setFormState({
      sn: scopedRecords.length + 1,
      itemName: '',
      category: '',
      unit: 'PCS',
      orderedQty: 1,
      unitEstimatedPriceUsd: 0,
      psmPercent: 0,
      beneficiary: '',
      specialtyServiceKitName: '',
      sourceOfFund: '',
      year: new Date().getFullYear().toString()
    });
    setIsModalOpen(true);
  };

  const openEditModal = (rec: ProcurementRequestRecord) => {
    setEditingRecord(rec);
    setFormState({
      sn: rec.sn,
      itemName: rec.itemName,
      category: rec.category,
      unit: rec.unit || 'PCS',
      orderedQty: rec.orderedQty,
      unitEstimatedPriceUsd: rec.unitEstimatedPriceUsd,
      psmPercent: rec.psmPercent,
      beneficiary: rec.beneficiary,
      specialtyServiceKitName: rec.specialtyServiceKitName,
      sourceOfFund: rec.sourceOfFund,
      year: String(rec.year || rec.remark || '').trim()
    });
    setIsModalOpen(true);
  };

  const handleSaveRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.itemName.trim()) return;

    const record: ProcurementRequestRecord = {
      id:
        editingRecord?.id ||
        `proc_${workflowKey}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      workflowKey,
      sn: formState.sn !== '' ? formState.sn : scopedRecords.length + 1,
      itemName: formState.itemName.trim(),
      category: formState.category.trim(),
      unit: formState.unit.trim() || 'PCS',
      orderedQty: Number(formState.orderedQty) || 0,
      unitEstimatedPriceUsd: Number(formState.unitEstimatedPriceUsd) || 0,
      psmPercent: Number(formState.psmPercent) || 0,
      unitPriceIncludingPsm: computedUnitPriceInclPsm,
      totalEstimatedPriceIncludingPsm: computedTotalInclPsm,
      beneficiary: formState.beneficiary.trim(),
      specialtyServiceKitName: formState.specialtyServiceKitName.trim(),
      sourceOfFund: formState.sourceOfFund.trim(),
      year: formState.year.trim(),
      uploadedAt: new Date().toISOString(),
      sourceFile: editingRecord?.sourceFile || 'Direct Entry'
    };

    if (editingRecord) {
      onUpdateRecord?.(record);
    } else {
      onAddRecord?.(record);
    }
    setIsModalOpen(false);
    setEditingRecord(null);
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
          const score = scoreHeaderRow(rowCells);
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
          const hasAnyContent = cells.some((c) => String(c ?? '').trim() !== '');
          if (!hasAnyContent) continue;

          const row: Record<string, unknown> = {};
          headers.forEach((h, i) => {
            row[h] = cells[i] ?? '';
          });

          const rawSn = String(pickColumnValue(row, ['SN', 'S/N', 'S.N', 'No', 'Item No', 'Sr No']) || '').trim();
          let itemName = String(
            pickColumnValue(row, [
              'Item Name',
              'Item Description',
              'Description',
              'Medical Device',
              'Equipment Name',
              'Equipment',
              'Product Name',
              'Item',
              'Device Name',
              'Name'
            ]) || ''
          ).trim();

          const category = String(
            pickColumnValue(row, ['Category', 'Device Category', 'Group', 'Type', 'Class']) || ''
          ).trim();
          const unit = String(pickColumnValue(row, ['Unit', 'UOM', 'Unit of Measure']) || '').trim();

          const lowerCheck = `${rawSn} ${itemName}`.toLowerCase();
          if (
            !category &&
            !unit &&
            /\b(grand\s*total|sub\s*total|total\s*estimated|total\s*price|^total$)\b/.test(lowerCheck.trim())
          ) {
            continue;
          }

          if (!itemName) {
            const firstText = cells.find((c) => {
              const s = String(c ?? '').trim();
              return s !== '' && isNaN(Number(s.replace(/,/g, '')));
            });
            if (firstText) {
              itemName = String(firstText).trim();
            } else {
              continue;
            }
          }

          const orderedQty = parseNumeric(
            pickColumnValue(row, ['Ordered Qty', 'Order Qty', 'Quantity', 'Qty'])
          );
          const unitEstimatedPriceUsd = parseNumeric(
            pickColumnValue(row, [
              'Unit Estimated Price in USD',
              'Unit Estimated Price',
              'Unit Est Price',
              'Unit Price USD',
              'Unit FOB Price',
              'Unit Price'
            ])
          );
          const rawPsmCell = pickColumnValue(row, ['PSM (%)', 'PSM %', 'PSM', 'PSM Rate']);
          const rawPsm = parseNumeric(rawPsmCell);
          const psmPercent =
            rawPsm > 0 && rawPsm < 1 && !String(rawPsmCell ?? '').includes('%')
              ? Number((rawPsm * 100).toFixed(4))
              : rawPsm;

          const rawUnitIncl = parseNumeric(
            pickColumnValue(row, [
              'Unit Price including PSM',
              'Unit Price incl PSM',
              'Unit Price (incl. PSM)',
              'Unit Price With PSM'
            ])
          );
          const unitPriceIncludingPsm =
            unitEstimatedPriceUsd > 0
              ? Number((unitEstimatedPriceUsd * (1 + psmPercent / 100)).toFixed(4))
              : rawUnitIncl;

          const rawTotalIncl = parseNumeric(
            pickColumnValue(row, [
              'Total Estimated Price (including PSM)',
              'Total Estimated Price including PSM',
              'Total Estimated Price',
              'Total Price (including PSM)',
              'Total Price',
              'Total Amount',
              'Total'
            ])
          );
          const totalEstimatedPriceIncludingPsm =
            rawTotalIncl > 0 && orderedQty === 0
              ? rawTotalIncl
              : orderedQty > 0 && unitPriceIncludingPsm > 0
              ? Number((orderedQty * unitPriceIncludingPsm).toFixed(2))
              : rawTotalIncl;

          const beneficiary = String(
            pickColumnValue(row, ['Beneficiary', 'Recipient', 'Facility', 'Health Facility', 'End User', 'Hospital']) || ''
          ).trim();
          const specialtyServiceKitName = String(
            pickColumnValue(row, [
              'Specialty Service/Kit Name',
              'Specialty Service',
              'Kit Name',
              'Service/Kit',
              'Specialty',
              'Package'
            ]) || ''
          ).trim();
          const sourceOfFund = String(
            pickColumnValue(row, ['Source of Fund', 'Budget Source', 'Funding Source', 'Fund Source', 'Fund']) || ''
          ).trim();
          const year = String(
            pickColumnValue(row, [
              'Year',
              'Fiscal Year',
              'Request Year',
              'Order Year',
              'Procurement Year',
              'Budget Year',
              'FY',
              'E.C.',
              'EC',
              'GC'
            ]) ||
              pickColumnValue(row, ['Remark', 'Remarks']) ||
              ''
          ).trim();

          parsed.push({
            id: `proc_${workflowKey}_${Date.now()}_${parsed.length}_${Math.random().toString(36).slice(2, 6)}`,
            workflowKey,
            sn: rawSn !== '' ? rawSn : parsed.length + 1,
            itemName,
            category,
            unit: unit || 'PCS',
            orderedQty,
            unitEstimatedPriceUsd,
            psmPercent,
            unitPriceIncludingPsm,
            totalEstimatedPriceIncludingPsm,
            beneficiary,
            specialtyServiceKitName,
            sourceOfFund,
            year,
            uploadedAt: now,
            sourceFile: `${file.name}${workbook.SheetNames.length > 1 ? ` (${sheetName})` : ''}`
          });
          sheetRowCount += 1;
        }

        if (sheetRowCount > 0) sheetsUsed += 1;
      }

      if (parsed.length === 0) {
        setUploadError('No valid data rows were found in the uploaded file.');
        return;
      }

      onUploadData?.(workflowKey, parsed, uploadMode, file.name);
      resetAllFilters();
      setSelectedIds(new Set());
      setUploadSuccess(
        `Uploaded ${formatNumber(parsed.length)} row(s) from "${file.name}"${
          sheetsUsed > 1 ? ` across ${sheetsUsed} sheets` : ''
        } into ${meta.title} (${uploadMode === 'replace' ? 'Replaced' : 'Appended'}).`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse spreadsheet.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toExportRows = (list: ProcurementRequestRecord[]) =>
    list.map((r, idx) => ({
      'SN': r.sn || idx + 1,
      'Item Name': r.itemName,
      'Category': r.category,
      'Unit': r.unit,
      'Ordered Qty': r.orderedQty,
      'Unit Estimated Price in USD': r.unitEstimatedPriceUsd,
      'PSM (%)': r.psmPercent,
      'Unit Price including PSM': r.unitPriceIncludingPsm,
      'Total Estimated Price (including PSM)': r.totalEstimatedPriceIncludingPsm,
      'Beneficiary': r.beneficiary,
      'Specialty Service/Kit Name': r.specialtyServiceKitName,
      'Source of Fund': r.sourceOfFund,
      'Year': r.year || r.remark || ''
    }));

  const handleExportExcel = (rowsToExport: ProcurementRequestRecord[] = sortedRecords, suffix = 'Export') => {
    if (rowsToExport.length === 0) return;
    const ws = XLSX.utils.json_to_sheet(toExportRows(rowsToExport));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, meta.shortLabel.slice(0, 31));
    XLSX.writeFile(wb, `${meta.filePrefix}_${suffix}.xlsx`);
  };

  const handleExportCsv = (rowsToExport: ProcurementRequestRecord[] = sortedRecords, suffix = 'Export') => {
    if (rowsToExport.length === 0) return;
    downloadCSV(`${meta.filePrefix}_${suffix}.csv`, toExportRows(rowsToExport));
  };

  const handleDownloadTemplate = () => {
    const templateRow = [
      {
        'SN': 1,
        'Item Name': '',
        'Category': '',
        'Unit': 'PCS',
        'Ordered Qty': '',
        'Unit Estimated Price in USD': '',
        'PSM (%)': '',
        'Unit Price including PSM': '',
        'Total Estimated Price (including PSM)': '',
        'Beneficiary': '',
        'Specialty Service/Kit Name': '',
        'Source of Fund': '',
        'Year': new Date().getFullYear().toString()
      }
    ];
    const ws = XLSX.utils.json_to_sheet(templateRow);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, `${meta.filePrefix}_Template_13_Columns.xlsx`);
  };

  const cellPad = density === 'compact' ? 'py-1.5 px-2.5 text-[11px]' : 'py-2.5 px-3 text-xs';
  const startRowNumber = sortedRecords.length === 0 ? 0 : pageSize === 'all' ? 1 : (safeCurrentPage - 1) * pageSize + 1;
  const endRowNumber =
    pageSize === 'all' ? sortedRecords.length : Math.min(sortedRecords.length, safeCurrentPage * pageSize);

  return (
    <div className="space-y-3">
      {/* Square Header Banner */}
      <div className={`${SQUARE_GRID_SURFACE} border border-slate-300 rounded-none p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
        <div className="flex items-start gap-3 min-w-0">
          <div className={`p-2.5 rounded-none text-white shrink-0 border border-slate-900/10 ${meta.accentBg}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
              {meta.title}
            </h3>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={openAddModal}
            className={`px-3 py-2 rounded-none text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${meta.buttonClass}`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Row</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSendDossierOpen(true)}
            className="px-3 py-2 rounded-none text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            title={`Send selected (or all filtered) rows as a named dossier`}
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
                onUploadData(workflowKey, cloned, 'append', `Dossier: ${dossierName}`);
                setUploadSuccess(`Loaded ${formatNumber(cloned.length)} row(s) from dossier "${dossierName}".`);
              }
            : undefined
        }
      />

      {/* Square KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-0 border border-slate-300 bg-white">
        <div className={`${SQUARE_GRID_SURFACE} p-3.5 border-b lg:border-b-0 border-r border-slate-300`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Line Items</span>
            <Package className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
            {formatNumber(summary.rows)}
          </div>
        </div>
        <div className={`${SQUARE_GRID_SURFACE} p-3.5 border-b lg:border-b-0 lg:border-r border-slate-300`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Total Ordered Qty</span>
            <Layers className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
            {formatNumber(summary.totalQty)}
          </div>
        </div>
        <div className={`${SQUARE_GRID_SURFACE} p-3.5 border-r border-slate-300`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Total Est. (incl. PSM)</span>
            <Coins className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 font-mono tabular-nums mt-1 truncate">
            ${formatUsd(summary.totalUsd)}
          </div>
        </div>
        <div className={`${SQUARE_GRID_SURFACE} p-3.5`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Beneficiaries / Funds</span>
            <Building2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
            {formatNumber(summary.beneficiaryCount)}{' '}
            <span className="text-sm font-semibold text-slate-500">/ {formatNumber(summary.fundCount)}</span>
          </div>
        </div>
      </div>

      {/* Smart Filters, Density & Column Controls */}
      <div className={`${SQUARE_GRID_SURFACE} border border-slate-300 rounded-none p-3 flex flex-wrap items-center gap-2`}>
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search inside ${meta.title}...`}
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
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-none text-slate-700 focus:outline-none focus:border-slate-900"
        >
          <option value="all">All Categories ({uniqueCategories.length})</option>
          {uniqueCategories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={beneficiaryFilter}
          onChange={(e) => setBeneficiaryFilter(e.target.value)}
          className="px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-none text-slate-700 focus:outline-none focus:border-slate-900"
        >
          <option value="all">All Beneficiaries ({uniqueBeneficiaries.length})</option>
          {uniqueBeneficiaries.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>

        <select
          value={sourceOfFundFilter}
          onChange={(e) => setSourceOfFundFilter(e.target.value)}
          className="px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-none text-slate-700 focus:outline-none focus:border-slate-900"
        >
          <option value="all">All Sources of Fund ({uniqueFunds.length})</option>
          {uniqueFunds.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>

        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-none text-slate-700 focus:outline-none focus:border-slate-900"
        >
          <option value="all">All Years ({uniqueYears.length})</option>
          {uniqueYears.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>

        {/* Density Toggle */}
        <div className="inline-flex items-center border border-slate-300 bg-slate-100 rounded-none p-0.5">
          <button
            type="button"
            onClick={() => setDensity('standard')}
            title="Standard row height"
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
            title="Compact spreadsheet row height"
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
            <span>Columns ({visibleColCount}/13)</span>
            <ChevronDown className="w-3 h-3" />
          </button>
          {isColumnDropdownOpen && (
            <div className="absolute right-0 mt-1 w-72 bg-white border border-slate-300 rounded-none shadow-xl z-30 p-2.5 space-y-1">
              <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <span>Toggle Columns</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibleColumns(DEFAULT_VISIBLE_COLUMNS)}
                    className="text-blue-600 hover:underline cursor-pointer"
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
                {PROCUREMENT_WORKFLOW_COLUMNS.map((col) => (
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

      {/* Bulk Selection Action Bar */}
      {selectedIds.size > 0 && (
        <div className="bg-slate-900 text-white border border-slate-800 rounded-none px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono tabular-nums font-bold">
              {formatNumber(selectedRecords.length)} row(s) selected
            </span>
            {selectedRecords.length < sortedRecords.length && (
              <button
                type="button"
                onClick={selectAllFiltered}
                className="underline text-cyan-300 hover:text-cyan-200 font-semibold cursor-pointer"
              >
                Select all {formatNumber(sortedRecords.length)} filtered rows
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportExcel(selectedRecords, 'Selected')}
              className="px-2.5 py-1.5 rounded-none bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-cyan-300" />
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

      {/* Square Grid Smart Table */}
      <div className="bg-white border border-slate-300 rounded-none shadow-xs overflow-hidden">
        <div className="overflow-auto max-h-[65vh]">
          <table className="w-full text-left border-collapse border border-slate-300 text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-900 text-white text-[11px] font-bold">
                <th className="py-2.5 px-2.5 border border-slate-700 text-center w-9">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectPage}
                    title="Select all rows on current page"
                    className="rounded-none border-slate-400 cursor-pointer accent-cyan-500"
                  />
                </th>
                {PROCUREMENT_WORKFLOW_COLUMNS.map((col) =>
                  visibleColumns[col.key] ? (
                    <th
                      key={col.key}
                      className={`py-2.5 px-2.5 border border-slate-700 whitespace-nowrap select-none ${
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
                        className={`inline-flex items-center gap-1 hover:text-cyan-300 transition-colors cursor-pointer ${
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
                            <ArrowUp className="w-3 h-3 text-cyan-300 shrink-0" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-cyan-300 shrink-0" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                      </button>
                    </th>
                  ) : null
                )}
                <th className="py-2.5 px-2.5 border border-slate-700 text-center whitespace-nowrap w-24">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="text-slate-800">
              {pagedRecords.length === 0 ? (
                <tr>
                  <td colSpan={visibleColCount + 2} className={`py-14 px-4 text-center ${SQUARE_GRID_SURFACE}`}>
                    <div className="max-w-md mx-auto space-y-3 bg-white border border-slate-300 p-6">
                      <div className={`w-11 h-11 rounded-none mx-auto flex items-center justify-center ${meta.accentSoftBg} ${meta.accentText} border ${meta.badgeClass}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {scopedRecords.length === 0
                          ? `No records in ${meta.title} yet`
                          : 'No records match your current search or filters'}
                      </div>
                      <p className="text-xs text-slate-600">
                        {scopedRecords.length === 0
                          ? 'Upload an Excel/CSV file or add a row directly using the 13 required columns.'
                          : 'Clear your filters or search query to see all rows.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        {scopedRecords.length === 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={openAddModal}
                              className={`px-3.5 py-2 rounded-none text-xs font-bold flex items-center gap-1.5 cursor-pointer ${meta.buttonClass}`}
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
                              <span>Download Template</span>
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
                    ? 'bg-cyan-50/90'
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
                      className={`${rowBg} hover:bg-cyan-50/60 transition-colors`}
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
                        <td className={`${cellPad} border border-slate-300 text-center font-mono tabular-nums font-semibold text-slate-600 whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.sn}
                              onChange={(e) => setInlineDraft((d) => (d ? { ...d, sn: e.target.value } : d))}
                              className="w-14 px-1.5 py-1 text-center font-mono bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            rec.sn || startRowNumber + idx
                          )}
                        </td>
                      )}

                      {visibleColumns.itemName && (
                        <td className={`${cellPad} border border-slate-300 font-semibold text-slate-900 min-w-[210px]`}>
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

                      {visibleColumns.category && (
                        <td className={`${cellPad} border border-slate-300 whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.category}
                              onChange={(e) => setInlineDraft((d) => (d ? { ...d, category: e.target.value } : d))}
                              className="w-32 px-2 py-1 bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : rec.category ? (
                            <span className="font-medium text-slate-800">{rec.category}</span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}

                      {visibleColumns.unit && (
                        <td className={`${cellPad} border border-slate-300 text-center font-mono whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.unit}
                              onChange={(e) => setInlineDraft((d) => (d ? { ...d, unit: e.target.value } : d))}
                              className="w-16 px-1.5 py-1 text-center font-mono bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            rec.unit || '—'
                          )}
                        </td>
                      )}

                      {visibleColumns.orderedQty && (
                        <td className={`${cellPad} border border-slate-300 text-right font-mono tabular-nums font-semibold whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={inlineDraft.orderedQty}
                              onChange={(e) =>
                                setInlineDraft((d) =>
                                  d ? { ...d, orderedQty: Number(e.target.value) || 0 } : d
                                )
                              }
                              className="w-20 px-1.5 py-1 text-right font-mono bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            formatNumber(rec.orderedQty)
                          )}
                        </td>
                      )}

                      {visibleColumns.unitEstimatedPriceUsd && (
                        <td className={`${cellPad} border border-slate-300 text-right font-mono tabular-nums whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={inlineDraft.unitEstimatedPriceUsd}
                              onChange={(e) =>
                                setInlineDraft((d) =>
                                  d ? { ...d, unitEstimatedPriceUsd: Number(e.target.value) || 0 } : d
                                )
                              }
                              className="w-24 px-1.5 py-1 text-right font-mono bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            `$${formatUsd(rec.unitEstimatedPriceUsd)}`
                          )}
                        </td>
                      )}

                      {visibleColumns.psmPercent && (
                        <td className={`${cellPad} border border-slate-300 text-right font-mono tabular-nums whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={inlineDraft.psmPercent}
                              onChange={(e) =>
                                setInlineDraft((d) =>
                                  d ? { ...d, psmPercent: Number(e.target.value) || 0 } : d
                                )
                              }
                              className="w-16 px-1.5 py-1 text-right font-mono bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            `${Number(rec.psmPercent || 0).toFixed(2)}%`
                          )}
                        </td>
                      )}

                      {visibleColumns.unitPriceIncludingPsm && (
                        <td className={`${cellPad} border border-slate-300 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap`}>
                          ${formatUsd(isInlineEditing ? inlineComputedUnitIncl : rec.unitPriceIncludingPsm)}
                        </td>
                      )}

                      {visibleColumns.totalEstimatedPriceIncludingPsm && (
                        <td className={`${cellPad} border border-slate-300 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap`}>
                          ${formatUsd(isInlineEditing ? inlineComputedTotalIncl : rec.totalEstimatedPriceIncludingPsm)}
                        </td>
                      )}

                      {visibleColumns.beneficiary && (
                        <td className={`${cellPad} border border-slate-300 min-w-[140px]`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.beneficiary}
                              onChange={(e) =>
                                setInlineDraft((d) => (d ? { ...d, beneficiary: e.target.value } : d))
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            rec.beneficiary || <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}

                      {visibleColumns.specialtyServiceKitName && (
                        <td className={`${cellPad} border border-slate-300 min-w-[160px]`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.specialtyServiceKitName}
                              onChange={(e) =>
                                setInlineDraft((d) =>
                                  d ? { ...d, specialtyServiceKitName: e.target.value } : d
                                )
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            rec.specialtyServiceKitName || <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}

                      {visibleColumns.sourceOfFund && (
                        <td className={`${cellPad} border border-slate-300 whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.sourceOfFund}
                              onChange={(e) =>
                                setInlineDraft((d) => (d ? { ...d, sourceOfFund: e.target.value } : d))
                              }
                              className="w-28 px-2 py-1 bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            rec.sourceOfFund || <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}

                      {visibleColumns.year && (
                        <td className={`${cellPad} border border-slate-300 text-center font-mono tabular-nums font-semibold text-slate-700 whitespace-nowrap`}>
                          {isInlineEditing ? (
                            <input
                              type="text"
                              value={inlineDraft.year}
                              onChange={(e) => setInlineDraft((d) => (d ? { ...d, year: e.target.value } : d))}
                              className="w-20 px-1.5 py-1 text-center font-mono bg-white border border-slate-400 rounded-none focus:outline-none focus:border-slate-900"
                            />
                          ) : (
                            rec.year || rec.remark || <span className="text-slate-400">—</span>
                          )}
                        </td>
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
                              title="Edit row (or double-click row for quick inline edit)"
                              className="p-1 rounded-none hover:bg-blue-50 text-blue-700 border border-transparent hover:border-blue-300 cursor-pointer"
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
                  <td className="py-2.5 px-2.5 border border-slate-300 text-center font-mono">—</td>
                  {visibleColumns.sn && (
                    <td className="py-2.5 px-2.5 border border-slate-300 text-center font-mono">—</td>
                  )}
                  {visibleColumns.itemName && (
                    <td className="py-2.5 px-2.5 border border-slate-300 whitespace-nowrap">
                      TOTAL ({formatNumber(summary.rows)} filtered
                      {pageSize !== 'all' && sortedRecords.length > pagedRecords.length
                        ? ` · Page ${formatNumber(pagedRecords.length)}`
                        : ''}
                      )
                    </td>
                  )}
                  {visibleColumns.category && <td className="py-2.5 px-2.5 border border-slate-300" />}
                  {visibleColumns.unit && <td className="py-2.5 px-2.5 border border-slate-300" />}
                  {visibleColumns.orderedQty && (
                    <td className="py-2.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatNumber(summary.totalQty)}
                      {pageSize !== 'all' && sortedRecords.length > pagedRecords.length && (
                        <div className="text-[10px] font-semibold text-slate-500">
                          Page: {formatNumber(pageSummary.qty)}
                        </div>
                      )}
                    </td>
                  )}
                  {visibleColumns.unitEstimatedPriceUsd && (
                    <td className="py-2.5 px-2.5 border border-slate-300" />
                  )}
                  {visibleColumns.psmPercent && (
                    <td className="py-2.5 px-2.5 border border-slate-300" />
                  )}
                  {visibleColumns.unitPriceIncludingPsm && (
                    <td className="py-2.5 px-2.5 border border-slate-300" />
                  )}
                  {visibleColumns.totalEstimatedPriceIncludingPsm && (
                    <td className="py-2.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                      ${formatUsd(summary.totalUsd)}
                      {pageSize !== 'all' && sortedRecords.length > pagedRecords.length && (
                        <div className="text-[10px] font-semibold text-slate-600">
                          Page: ${formatUsd(pageSummary.usd)}
                        </div>
                      )}
                    </td>
                  )}
                  {visibleColumns.beneficiary && <td className="py-2.5 px-2.5 border border-slate-300" />}
                  {visibleColumns.specialtyServiceKitName && (
                    <td className="py-2.5 px-2.5 border border-slate-300" />
                  )}
                  {visibleColumns.sourceOfFund && <td className="py-2.5 px-2.5 border border-slate-300" />}
                  {visibleColumns.year && <td className="py-2.5 px-2.5 border border-slate-300" />}
                  <td className="py-2.5 px-2.5 border border-slate-300" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Smart Pagination & Tip Bar */}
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
                  title="First page"
                  className="p-1.5 border-r border-slate-300 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safeCurrentPage <= 1}
                  title="Previous page"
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
                  title="Next page"
                  className="p-1.5 border-r border-slate-300 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={safeCurrentPage >= totalPages}
                  title="Last page"
                  className="p-1.5 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add / Edit Modal (Square Ledger Form) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-none border border-slate-400 shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className={`${SQUARE_GRID_SURFACE} flex items-center justify-between px-5 py-4 border-b border-slate-300`}>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {editingRecord ? `Edit Row — ${meta.title}` : `Add Row — ${meta.title}`}
                </h4>
                <p className="text-[11px] text-slate-600">
                  Unit Price including PSM and Total Estimated Price auto-calculate from price, PSM (%), and qty.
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
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">1. SN</label>
                  <input
                    type="text"
                    value={formState.sn}
                    onChange={(e) => setFormState((prev) => ({ ...prev, sn: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">2. Item Name *</label>
                  <input
                    type="text"
                    required
                    value={formState.itemName}
                    onChange={(e) => setFormState((prev) => ({ ...prev, itemName: e.target.value }))}
                    placeholder="Enter medical device or item name"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">3. Category</label>
                  <input
                    type="text"
                    value={formState.category}
                    onChange={(e) => setFormState((prev) => ({ ...prev, category: e.target.value }))}
                    placeholder="e.g. Diagnostic, ICU, Lab"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">4. Unit</label>
                  <input
                    type="text"
                    value={formState.unit}
                    onChange={(e) => setFormState((prev) => ({ ...prev, unit: e.target.value }))}
                    placeholder="e.g. PCS, Set, Unit"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">5. Ordered Qty</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.orderedQty}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, orderedQty: Number(e.target.value) || 0 }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">6. Unit Estimated Price in USD</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.unitEstimatedPriceUsd}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        unitEstimatedPriceUsd: Number(e.target.value) || 0
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">7. PSM (%)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formState.psmPercent}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, psmPercent: Number(e.target.value) || 0 }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">8. Unit Price including PSM</label>
                  <div className="w-full px-3 py-2 bg-slate-100 border border-slate-300 rounded-none font-mono tabular-nums font-bold text-slate-900">
                    ${formatUsd(computedUnitPriceInclPsm)}
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    9. Total Estimated Price (including PSM)
                  </label>
                  <div className="w-full px-3 py-2 bg-emerald-50 border border-emerald-300 rounded-none font-mono tabular-nums font-bold text-emerald-700">
                    ${formatUsd(computedTotalInclPsm)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">10. Beneficiary</label>
                  <input
                    type="text"
                    value={formState.beneficiary}
                    onChange={(e) => setFormState((prev) => ({ ...prev, beneficiary: e.target.value }))}
                    placeholder="Hospital / Region / Program"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">11. Specialty Service/Kit Name</label>
                  <input
                    type="text"
                    value={formState.specialtyServiceKitName}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, specialtyServiceKitName: e.target.value }))
                    }
                    placeholder="e.g. Maternal Care Kit, Cardiac ICU"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">12. Source of Fund</label>
                  <input
                    type="text"
                    value={formState.sourceOfFund}
                    onChange={(e) => setFormState((prev) => ({ ...prev, sourceOfFund: e.target.value }))}
                    placeholder="e.g. RDF, GFATM, MOH, World Bank"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">13. Year</label>
                <input
                  type="text"
                  value={formState.year}
                  onChange={(e) => setFormState((prev) => ({ ...prev, year: e.target.value }))}
                  placeholder="e.g. 2026 or 2018 E.C."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-none font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-none font-bold bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-none font-bold cursor-pointer ${meta.buttonClass}`}
                >
                  {editingRecord ? 'Save Changes' : 'Add Row'}
                </button>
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
                <h4 className="text-sm font-bold text-slate-900">Clear {meta.title}?</h4>
                <p className="text-xs text-slate-600 mt-1">
                  This removes only the {formatNumber(scopedRecords.length)} rows in <strong>{meta.title}</strong>. Other procurement menus are untouched.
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
        schemaType="standard-13col"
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

export const MohProcRequestView: React.FC<MohProcRequestViewProps> = (props) => {
  if (props.workflowKey === 'mxcd-to-dmd') {
    return (
      <MxcdToDmdCostingView
        records={props.records}
        onUploadData={props.onUploadData}
        onAddRecord={props.onAddRecord}
        onAddRecordsBatch={props.onAddRecordsBatch}
        onSendToProcurementTeam={props.onSendToProcurementTeam}
        onUpdateRecord={props.onUpdateRecord}
        onDeleteRecord={props.onDeleteRecord}
        onClearData={props.onClearData}
        currentUserName={props.currentUserName}
        isAdmin={props.isAdmin}
      />
    );
  }
  return <MohProcRequestStandardView {...props} />;
};

