import React, { useState, useMemo } from 'react';
import {
  Download,
  Search,
  FileSpreadsheet,
  Plus,
  Trash2,
  Edit3,
  Eye,
  X,
  AlertTriangle,
  PackageCheck,
  Boxes,
  ClipboardList,
  ShoppingCart,
  FileCheck2,
  Filter,
  RotateCcw,
  Layers
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { SupplyPlanRecord } from '../types';
import { formatNumber, downloadCSV } from '../utils/formatters';

interface SupplyPlanManagementViewProps {
  records?: SupplyPlanRecord[];
  onUploadRecords?: (records: SupplyPlanRecord[], mode: 'append' | 'replace', fileName?: string) => void;
  onClearRecords?: () => void;
  onAddRecord?: (record: SupplyPlanRecord) => void;
  onUpdateRecord?: (record: SupplyPlanRecord) => void;
  onDeleteRecord?: (id: string) => void;
  isAdmin?: boolean;
}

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

const EMPTY_FORM_RECORD: Omit<SupplyPlanRecord, 'id'> = {
  sn: '',
  materialCode: '',
  materialDescription: '',
  unit: 'Each',
  annualDemand: 0,
  stockOnHand: 0,
  committedQuantity: 0,
  deliveredQuantity: 0,
  unmetDemand: 0,
  stockOutItems: 'No',
  tenderQty: '',
  tenderPo: '',
  tenderStatus: '',
  rootCauseForRetendering: '',
  pipelineQty: '',
  contractPo: '',
  contractStatus: '',
  rootCauseForPend: '',
  responsibleBody: '',
  edd: '',
  remark: '',
  quarter: ''
};

type QuarterKey = 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'Unassigned';
type QuarterFilterValue = 'all' | QuarterKey | string;

function monthNumberToQuarter(month: number): Exclude<QuarterKey, 'Unassigned'> | null {
  if (!Number.isFinite(month) || month < 1 || month > 12) return null;
  if (month <= 3) return 'Q1';
  if (month <= 6) return 'Q2';
  if (month <= 9) return 'Q3';
  return 'Q4';
}

function resolveQuarterFromText(
  rawText: string | undefined | null,
  allowBareNumber = false
): Exclude<QuarterKey, 'Unassigned'> | null {
  const text = String(rawText ?? '').trim();
  if (!text) return null;

  if (allowBareNumber) {
    const bare = text.match(/^[1-4]$/);
    if (bare) return `Q${bare[0]}` as Exclude<QuarterKey, 'Unassigned'>;
  }

  // Explicit Q1-Q4 / 1st Quarter / Quarter 2 patterns
  const qMatch =
    text.match(/\bQ([1-4])\b/i) ||
    text.match(/\b([1-4])(?:st|nd|rd|th)?\s*(?:quarter|qtr)\b/i) ||
    text.match(/\b(?:quarter|qtr)\s*[-:#]?\s*([1-4])\b/i);
  if (qMatch) {
    return `Q${qMatch[1]}` as Exclude<QuarterKey, 'Unassigned'>;
  }

  // ISO date YYYY-MM-DD or YYYY/MM/DD or YYYY-MM
  const isoMatch = text.match(/\b(20\d{2}|19\d{2})[-/](\d{1,2})(?:[-/](\d{1,2}))?\b/);
  if (isoMatch) {
    const q = monthNumberToQuarter(Number(isoMatch[2]));
    if (q) return q;
  }

  // Numeric slash/dash date DD/MM/YYYY or MM/DD/YYYY
  const slashMatch = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2}|19\d{2}|\d{2})\b/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    if (first > 12 && second >= 1 && second <= 12) {
      return monthNumberToQuarter(second);
    }
    if (second > 12 && first >= 1 && first <= 12) {
      return monthNumberToQuarter(first);
    }
    if (first >= 1 && first <= 12) {
      return monthNumberToQuarter(first);
    }
  }

  // Month name matching (e.g., "End of January", "Sept 2026", "March")
  const lower = text.toLowerCase();
  if (/\b(january|jan|february|feb|march|mar)\b/.test(lower)) return 'Q1';
  if (/\b(april|apr|may|june|jun)\b/.test(lower)) return 'Q2';
  if (/\b(july|jul|august|aug|september|sept|sep)\b/.test(lower)) return 'Q3';
  if (/\b(october|oct|november|nov|december|dec)\b/.test(lower)) return 'Q4';

  return null;
}

function resolveSupplyPlanQuarter(row: SupplyPlanRecord): QuarterKey {
  const explicit = resolveQuarterFromText(row.quarter, true);
  if (explicit) return explicit;

  const fromEdd = resolveQuarterFromText(row.edd, false);
  if (fromEdd) return fromEdd;

  const fromRemark = resolveQuarterFromText(row.remark, false);
  if (fromRemark) return fromRemark;

  // Only match explicit Q1-Q4 tags in source file names
  const sourceFileMatch = String(row.sourceFile ?? '').match(/\bQ([1-4])\b/i);
  if (sourceFileMatch) return `Q${sourceFileMatch[1]}` as Exclude<QuarterKey, 'Unassigned'>;

  return 'Unassigned';
}

function getSupplyPlanQuarterDisplay(row: SupplyPlanRecord): string {
  const explicit = row.quarter?.trim();
  if (explicit) return explicit;
  const resolved = resolveSupplyPlanQuarter(row);
  if (resolved !== 'Unassigned') return resolved;
  return row.remark?.trim() || '';
}

export const SupplyPlanManagementView: React.FC<SupplyPlanManagementViewProps> = ({
  records = [],
  onClearRecords,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  isAdmin = true
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [stockOutFilter, setStockOutFilter] = useState<'all' | 'Yes' | 'No'>('all');
  const [tenderStatusFilter, setTenderStatusFilter] = useState<string>('all');
  const [contractStatusFilter, setContractStatusFilter] = useState<string>('all');
  const [responsibleFilter, setResponsibleFilter] = useState<string>('all');
  const [quarterFilter, setQuarterFilter] = useState<QuarterFilterValue>('all');

  // Add / Edit / Dossier / Clear confirmations
  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SupplyPlanRecord | null>(null);
  const [formState, setFormState] = useState<Omit<SupplyPlanRecord, 'id'>>(EMPTY_FORM_RECORD);
  const [inspectRecord, setInspectRecord] = useState<SupplyPlanRecord | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Filter options derived from uploaded records
  const uniqueTenderStatuses = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => { if (r.tenderStatus) s.add(r.tenderStatus.trim()); });
    return Array.from(s).sort();
  }, [records]);

  const uniqueContractStatuses = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => { if (r.contractStatus) s.add(r.contractStatus.trim()); });
    return Array.from(s).sort();
  }, [records]);

  const uniqueResponsibleBodies = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => { if (r.responsibleBody) s.add(r.responsibleBody.trim()); });
    return Array.from(s).sort();
  }, [records]);

  const baseFilteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter(r => {
      if (stockOutFilter !== 'all') {
        const val = (r.stockOutItems || '').trim().toLowerCase();
        if (stockOutFilter === 'Yes' && val !== 'yes') return false;
        if (stockOutFilter === 'No' && val !== 'no') return false;
      }
      if (tenderStatusFilter !== 'all' && (r.tenderStatus || '').trim() !== tenderStatusFilter) {
        return false;
      }
      if (contractStatusFilter !== 'all' && (r.contractStatus || '').trim() !== contractStatusFilter) {
        return false;
      }
      if (responsibleFilter !== 'all' && (r.responsibleBody || '').trim() !== responsibleFilter) {
        return false;
      }
      if (!q) return true;
      const resolvedQuarter = resolveSupplyPlanQuarter(r).toLowerCase();
      return (
        String(r.sn ?? '').toLowerCase().includes(q) ||
        (r.materialCode || '').toLowerCase().includes(q) ||
        (r.materialDescription || '').toLowerCase().includes(q) ||
        (r.unit || '').toLowerCase().includes(q) ||
        (r.tenderPo || '').toLowerCase().includes(q) ||
        (r.tenderStatus || '').toLowerCase().includes(q) ||
        (r.rootCauseForRetendering || '').toLowerCase().includes(q) ||
        (r.contractPo || '').toLowerCase().includes(q) ||
        (r.contractStatus || '').toLowerCase().includes(q) ||
        (r.rootCauseForPend || '').toLowerCase().includes(q) ||
        (r.responsibleBody || '').toLowerCase().includes(q) ||
        (r.edd || '').toLowerCase().includes(q) ||
        (r.remark || '').toLowerCase().includes(q) ||
        resolvedQuarter.includes(q)
      );
    });
  }, [records, searchQuery, stockOutFilter, tenderStatusFilter, contractStatusFilter, responsibleFilter]);

  const quarterCounts = useMemo(() => {
    const counts: Record<QuarterKey, number> = {
      Q1: 0,
      Q2: 0,
      Q3: 0,
      Q4: 0,
      Unassigned: 0
    };
    const customCounts: Record<string, number> = {};
    baseFilteredRecords.forEach(r => {
      const resolved = resolveSupplyPlanQuarter(r);
      if (resolved !== 'Unassigned') {
        counts[resolved] += 1;
      } else {
        const rawCustom = r.quarter?.trim();
        if (rawCustom) {
          customCounts[rawCustom] = (customCounts[rawCustom] || 0) + 1;
        } else {
          counts.Unassigned += 1;
        }
      }
    });
    return { ...counts, customCounts };
  }, [baseFilteredRecords]);

  const filteredRecords = useMemo(() => {
    if (quarterFilter === 'all') return baseFilteredRecords;
    return baseFilteredRecords.filter(r => {
      const resolved = resolveSupplyPlanQuarter(r);
      if (quarterFilter === 'Q1' || quarterFilter === 'Q2' || quarterFilter === 'Q3' || quarterFilter === 'Q4') {
        return resolved === quarterFilter;
      }
      if (quarterFilter === 'Unassigned') {
        return resolved === 'Unassigned' && !r.quarter?.trim();
      }
      return (r.quarter?.trim() || '') === quarterFilter;
    });
  }, [baseFilteredRecords, quarterFilter]);

  const totals = useMemo(() => {
    let annualDemand = 0;
    let stockOnHand = 0;
    let committedQuantity = 0;
    let deliveredQuantity = 0;
    let unmetDemand = 0;
    let stockOutYesCount = 0;
    let tenderQty = 0;
    let pipelineQty = 0;

    // Line-of-item counts for KPI cards
    let annualDemandLines = 0;
    let stockOnHandLines = 0;
    let committedLines = 0;
    let deliveredLines = 0;
    let unmetLines = 0;
    let tenderLines = 0;
    let pipelineLines = 0;

    filteredRecords.forEach(r => {
      const aDemand = Number(r.annualDemand) || 0;
      const soh = Number(r.stockOnHand) || 0;
      const committed = Number(r.committedQuantity) || 0;
      const delivered = Number(r.deliveredQuantity) || 0;
      const unmet = Number(r.unmetDemand) || 0;

      annualDemand += aDemand;
      stockOnHand += soh;
      committedQuantity += committed;
      deliveredQuantity += delivered;
      unmetDemand += unmet;

      if (aDemand > 0) annualDemandLines += 1;
      if (soh > 0) stockOnHandLines += 1;
      if (committed > 0) committedLines += 1;
      if (delivered > 0) deliveredLines += 1;
      if (unmet < 0 || unmet !== 0) unmetLines += 1;

      if ((r.stockOutItems || '').trim().toLowerCase() === 'yes') {
        stockOutYesCount += 1;
      }

      const hasTenderQty = typeof r.tenderQty === 'number' && r.tenderQty > 0;
      if (typeof r.tenderQty === 'number') tenderQty += r.tenderQty;
      if (hasTenderQty || Boolean(r.tenderPo?.trim()) || Boolean(r.tenderStatus?.trim())) {
        tenderLines += 1;
      }

      const hasPipelineQty = typeof r.pipelineQty === 'number' && r.pipelineQty > 0;
      if (typeof r.pipelineQty === 'number') pipelineQty += r.pipelineQty;
      if (hasPipelineQty || Boolean(r.contractPo?.trim()) || Boolean(r.contractStatus?.trim())) {
        pipelineLines += 1;
      }
    });

    return {
      annualDemand,
      stockOnHand,
      committedQuantity,
      deliveredQuantity,
      unmetDemand,
      stockOutYesCount,
      tenderQty,
      pipelineQty,
      annualDemandLines,
      stockOnHandLines,
      committedLines,
      deliveredLines,
      unmetLines,
      tenderLines,
      pipelineLines
    };
  }, [filteredRecords]);

  const handleDownloadOfficialTemplate = () => {
    const sampleRow = [
      1,
      '401-BEDP-',
      'Bed - Patient,',
      'Each',
      620,
      96,
      305,
      47,
      -258,
      'No',
      1173,
      '4500012345',
      'Sent to CMD',
      '',
      372,
      '4500012345',
      'Waiting',
      '',
      'PMD & CMD',
      'End of January',
      'Q1'
    ];
    const ws = XLSX.utils.aoa_to_sheet([GROUP_ROW_EXPORT, SUB_HEADER_ROW_EXPORT, sampleRow]);
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
      { s: { r: 0, c: 4 }, e: { r: 0, c: 9 } },
      { s: { r: 0, c: 10 }, e: { r: 0, c: 13 } },
      { s: { r: 0, c: 14 }, e: { r: 0, c: 17 } },
      { s: { r: 0, c: 18 }, e: { r: 0, c: 19 } }
    ];
    ws['!cols'] = [
      { wch: 7 },  // S. N
      { wch: 15 }, // Material Code
      { wch: 28 }, // Material Description
      { wch: 8 },  // Unit
      { wch: 14 }, // Annual Demand
      { wch: 14 }, // Stock On Hand
      { wch: 16 }, // Committed Quantity
      { wch: 16 }, // Delivered Quantity
      { wch: 14 }, // Unmet Demand
      { wch: 14 }, // Stock Out Items
      { wch: 10 }, // Qty
      { wch: 16 }, // PO
      { wch: 18 }, // Status
      { wch: 24 }, // Root cause For Retendering
      { wch: 13 }, // Pipeline Qty
      { wch: 16 }, // PO
      { wch: 18 }, // Status
      { wch: 22 }, // Root cause for Pend
      { wch: 18 }, // Responsible Body
      { wch: 16 }, // EDD
      { wch: 14 }  // Quarter
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MD CDSS Supply Plan');
    XLSX.writeFile(wb, 'MD_CDSS_Supply_Plan_Template.xlsx');
  };

  const handleExportExcel = () => {
    const dataRows = filteredRecords.map((r, idx) => [
      r.sn !== '' && r.sn !== undefined ? r.sn : idx + 1,
      r.materialCode,
      r.materialDescription,
      r.unit,
      r.annualDemand,
      r.stockOnHand,
      r.committedQuantity,
      r.deliveredQuantity,
      r.unmetDemand,
      r.stockOutItems,
      r.tenderQty === '' ? '' : r.tenderQty,
      r.tenderPo,
      r.tenderStatus,
      r.rootCauseForRetendering,
      r.pipelineQty === '' ? '' : r.pipelineQty,
      r.contractPo,
      r.contractStatus,
      r.rootCauseForPend,
      r.responsibleBody,
      r.edd,
      getSupplyPlanQuarterDisplay(r)
    ]);
    const ws = XLSX.utils.aoa_to_sheet([GROUP_ROW_EXPORT, SUB_HEADER_ROW_EXPORT, ...dataRows]);
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
      { s: { r: 0, c: 4 }, e: { r: 0, c: 9 } },
      { s: { r: 0, c: 10 }, e: { r: 0, c: 13 } },
      { s: { r: 0, c: 14 }, e: { r: 0, c: 17 } },
      { s: { r: 0, c: 18 }, e: { r: 0, c: 19 } }
    ];
    ws['!cols'] = [
      { wch: 7 }, { wch: 15 }, { wch: 30 }, { wch: 9 },
      { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 14 },
      { wch: 11 }, { wch: 16 }, { wch: 18 }, { wch: 24 },
      { wch: 13 }, { wch: 16 }, { wch: 18 }, { wch: 22 },
      { wch: 18 }, { wch: 16 }, { wch: 14 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MD CDSS Supply Plan');
    XLSX.writeFile(wb, `MD_CDSS_Supply_Plan_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleExportCSV = () => {
    const csvRows = filteredRecords.map((r, idx) => ({
      'S. N': r.sn !== '' && r.sn !== undefined ? r.sn : idx + 1,
      'Material Code': r.materialCode,
      'Material Description': r.materialDescription,
      'Unit': r.unit,
      'Annual Demand': r.annualDemand,
      'Stock On Hand': r.stockOnHand,
      'Committed Quantity': r.committedQuantity,
      'Delivered Quantity': r.deliveredQuantity,
      'Unmet Demand': r.unmetDemand,
      'Stock Out Items': r.stockOutItems,
      'Tender Qty': r.tenderQty,
      'Tender PO': r.tenderPo,
      'Tender Status': r.tenderStatus,
      'Root cause For Retendering': r.rootCauseForRetendering,
      'Pipeline Qty': r.pipelineQty,
      'Contract PO': r.contractPo,
      'Contract Status': r.contractStatus,
      'Root cause for Pend': r.rootCauseForPend,
      'Responsible Body': r.responsibleBody,
      'EDD': r.edd,
      'Quarter': getSupplyPlanQuarterDisplay(r)
    }));
    downloadCSV(`MD_CDSS_Supply_Plan_${new Date().toISOString().split('T')[0]}.csv`, csvRows);
  };

  const openAddModal = () => {
    setEditingRecord(null);
    setFormState({
      ...EMPTY_FORM_RECORD,
      sn: records.length + 1
    });
    setIsAddEditOpen(true);
  };

  const openEditModal = (rec: SupplyPlanRecord) => {
    setEditingRecord(rec);
    const { id: _id, uploadedAt: _up, sourceFile: _sf, ...rest } = rec;
    setFormState({
      ...rest,
      quarter: rec.quarter || ''
    });
    setIsAddEditOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedQuarter = formState.quarter?.trim() || undefined;
    if (editingRecord) {
      onUpdateRecord?.({
        ...editingRecord,
        ...formState,
        quarter: normalizedQuarter
      });
    } else {
      onAddRecord?.({
        id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...formState,
        quarter: normalizedQuarter,
        uploadedAt: new Date().toISOString(),
        sourceFile: 'Manual Entry'
      });
    }
    setIsAddEditOpen(false);
    setEditingRecord(null);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setStockOutFilter('all');
    setTenderStatusFilter('all');
    setContractStatusFilter('all');
    setResponsibleFilter('all');
    setQuarterFilter('all');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    stockOutFilter !== 'all' ||
    tenderStatusFilter !== 'all' ||
    contractStatusFilter !== 'all' ||
    responsibleFilter !== 'all' ||
    quarterFilter !== 'all';

  return (
    <div className="space-y-4">
      {/* Top Banner & Action Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-800 shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                MD CDSS Supply Plan Management
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 font-mono">
                {records.length} {records.length === 1 ? 'Item' : 'Items'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadOfficialTemplate}
            className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-amber-700" />
            <span>Download Template</span>
          </button>

          {records.length > 0 && (
            <>
              <button
                onClick={handleExportExcel}
                className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>Export Excel</span>
              </button>
              <button
                onClick={handleExportCSV}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>CSV</span>
              </button>
            </>
          )}

          {isAdmin && (
            <button
              onClick={openAddModal}
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Row</span>
            </button>
          )}

          {isAdmin && records.length > 0 && onClearRecords && (
            confirmClearAll ? (
              <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-xl px-2.5 py-1">
                <span className="text-[11px] font-bold text-rose-800">Clear all {records.length}?</span>
                <button
                  onClick={() => {
                    onClearRecords();
                    setConfirmClearAll(false);
                  }}
                  className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmClearAll(true)}
                className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* KPI Strip (Counted by Line of Item) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Supply Items</span>
            <Boxes className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-slate-900 mt-1 tabular-nums">{formatNumber(filteredRecords.length)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">of {formatNumber(records.length)} line items</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Annual Demand</span>
            <ClipboardList className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-slate-900 mt-1 tabular-nums">{formatNumber(totals.annualDemandLines)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">SOH Items: {formatNumber(totals.stockOnHandLines)}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Delivered Items</span>
            <PackageCheck className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-xl font-black text-teal-700 mt-1 tabular-nums">{formatNumber(totals.deliveredLines)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Committed: {formatNumber(totals.committedLines)} items</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Unmet / Stock Out</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-black text-rose-700 mt-1 tabular-nums">{formatNumber(totals.unmetLines)}</div>
          <div className="text-[11px] text-rose-600 font-semibold mt-0.5">{formatNumber(totals.stockOutYesCount)} Stock-Out (Yes)</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Tender Status</span>
            <ShoppingCart className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-black text-sky-700 mt-1 tabular-nums">{formatNumber(totals.tenderLines)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Active tender line items</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Contract Pipeline</span>
            <FileCheck2 className="w-4 h-4 text-lime-700" />
          </div>
          <div className="text-xl font-black text-lime-800 mt-1 tabular-nums">{formatNumber(totals.pipelineLines)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Pipeline line items</div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-xs flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search material code, description, PO, status, root cause, body, EDD, quarter..."
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-hidden focus:border-indigo-500 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold whitespace-nowrap shrink-0">
            <Filter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>

          <select
            aria-label="Quarter Filter"
            value={quarterFilter}
            onChange={(e) => setQuarterFilter(e.target.value as QuarterFilterValue)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-indigo-500 whitespace-nowrap shrink-0"
          >
            <option value="all">Quarter: All ({baseFilteredRecords.length})</option>
            <option value="Q1">Quarter: Q1 · Jan–Mar ({quarterCounts.Q1})</option>
            <option value="Q2">Quarter: Q2 · Apr–Jun ({quarterCounts.Q2})</option>
            <option value="Q3">Quarter: Q3 · Jul–Sep ({quarterCounts.Q3})</option>
            <option value="Q4">Quarter: Q4 · Oct–Dec ({quarterCounts.Q4})</option>
            {Object.entries(quarterCounts.customCounts).map(([label, count]) => (
              <option key={label} value={label}>Quarter: {label} ({count})</option>
            ))}
            {quarterCounts.Unassigned > 0 && (
              <option value="Unassigned">Quarter: Unassigned ({quarterCounts.Unassigned})</option>
            )}
          </select>

          <select
            value={stockOutFilter}
            onChange={(e) => setStockOutFilter(e.target.value as 'all' | 'Yes' | 'No')}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-indigo-500 whitespace-nowrap shrink-0"
          >
            <option value="all">Stock Out: All</option>
            <option value="Yes">Stock Out: Yes</option>
            <option value="No">Stock Out: No</option>
          </select>

          <select
            value={tenderStatusFilter}
            onChange={(e) => setTenderStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-indigo-500 max-w-[180px]"
          >
            <option value="all">Tender Status: All</option>
            {uniqueTenderStatuses.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={contractStatusFilter}
            onChange={(e) => setContractStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-indigo-500 max-w-[180px]"
          >
            <option value="all">Contract Status: All</option>
            {uniqueContractStatuses.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={responsibleFilter}
            onChange={(e) => setResponsibleFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-indigo-500 max-w-[180px]"
          >
            <option value="all">Responsible Body: All</option>
            {uniqueResponsibleBodies.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Exact 21-Column Two-Tier Supply Plan Matrix Table */}
      <div className="bg-white border border-slate-300 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              {/* TIER 1: GROUP HEADERS */}
              <tr className="border-b border-slate-400 font-extrabold text-slate-950 text-center">
                <th
                  colSpan={4}
                  className="py-2 px-3 bg-amber-300 border-r border-slate-400 tracking-wide whitespace-nowrap"
                >
                  MD CDSS Supply Plan
                </th>
                <th
                  colSpan={6}
                  className="py-2 px-3 bg-emerald-100 border-r border-slate-400 tracking-wide whitespace-nowrap"
                >
                  Demand Status
                </th>
                <th
                  colSpan={4}
                  className="py-2 px-3 bg-sky-200 border-r border-slate-400 tracking-wide whitespace-nowrap"
                >
                  Tender Status
                </th>
                <th
                  colSpan={4}
                  className="py-2 px-3 bg-lime-200 border-r border-slate-400 tracking-wide whitespace-nowrap"
                >
                  Contract Status
                </th>
                <th
                  colSpan={2}
                  className="py-2 px-3 bg-blue-300 border-r border-slate-400 tracking-wide whitespace-nowrap"
                >
                  Action Plan
                </th>
                <th
                  colSpan={1}
                  className="py-2 px-3 bg-amber-200 border-r border-slate-400 tracking-wide whitespace-nowrap"
                >
                  &nbsp;
                </th>
                <th
                  rowSpan={2}
                  className="py-2 px-2.5 bg-slate-100 border-b border-slate-400 text-[11px] font-bold text-slate-700 text-center whitespace-nowrap"
                >
                  Actions
                </th>
              </tr>

              {/* TIER 2: EXACT 21 SUB-COLUMN HEADERS */}
              <tr className="border-b-2 border-slate-400 text-[11px] font-bold text-slate-950">
                {/* Group 1: MD CDSS Supply Plan (Pink/Rose Tint) */}
                <th className="py-2 px-2.5 bg-rose-100 border-r border-slate-300 text-center whitespace-nowrap">S. N</th>
                <th className="py-2 px-2.5 bg-rose-100 border-r border-slate-300 text-left whitespace-nowrap">Material Code</th>
                <th className="py-2 px-2.5 bg-rose-100 border-r border-slate-300 text-left min-w-[200px]">Material Description</th>
                <th className="py-2 px-2.5 bg-rose-100 border-r border-slate-400 text-left whitespace-nowrap">Unit</th>

                {/* Group 2: Demand Status (Pale Green Tint) */}
                <th className="py-2 px-2.5 bg-emerald-50 border-r border-slate-300 text-right whitespace-nowrap">Annual Demand</th>
                <th className="py-2 px-2.5 bg-emerald-50 border-r border-slate-300 text-right whitespace-nowrap">Stock On Hand</th>
                <th className="py-2 px-2.5 bg-emerald-50 border-r border-slate-300 text-right whitespace-nowrap">Committed Quantity</th>
                <th className="py-2 px-2.5 bg-emerald-50 border-r border-slate-300 text-right whitespace-nowrap">Delivered Quantity</th>
                <th className="py-2 px-2.5 bg-emerald-50 border-r border-slate-300 text-right whitespace-nowrap">Unmet Demand</th>
                <th className="py-2 px-2.5 bg-emerald-50 border-r border-slate-400 text-center whitespace-nowrap">Stock Out Items</th>

                {/* Group 3: Tender Status (Light Sky Tint) */}
                <th className="py-2 px-2.5 bg-sky-100 border-r border-slate-300 text-right whitespace-nowrap">Qty</th>
                <th className="py-2 px-2.5 bg-sky-100 border-r border-slate-300 text-left whitespace-nowrap">PO</th>
                <th className="py-2 px-2.5 bg-sky-100 border-r border-slate-300 text-left whitespace-nowrap min-w-[130px]">Status</th>
                <th className="py-2 px-2.5 bg-sky-100 border-r border-slate-400 text-left min-w-[160px]">Root cause For Retendering</th>

                {/* Group 4: Contract Status (Light Lime Tint) */}
                <th className="py-2 px-2.5 bg-lime-100/70 border-r border-slate-300 text-right whitespace-nowrap">Pipeline Qty</th>
                <th className="py-2 px-2.5 bg-lime-100/70 border-r border-slate-300 text-left whitespace-nowrap">PO</th>
                <th className="py-2 px-2.5 bg-lime-100/70 border-r border-slate-300 text-left whitespace-nowrap min-w-[130px]">Status</th>
                <th className="py-2 px-2.5 bg-lime-100/70 border-r border-slate-400 text-left min-w-[150px]">Root cause for Pend</th>

                {/* Group 5: Action Plan (Blue Tint) */}
                <th className="py-2 px-2.5 bg-blue-200/80 border-r border-slate-300 text-left whitespace-nowrap">Responsible Body</th>
                <th className="py-2 px-2.5 bg-blue-200/80 border-r border-slate-400 text-left whitespace-nowrap">EDD</th>

                {/* Quarter */}
                <th className="py-2 px-2.5 bg-amber-200 border-r border-slate-400 text-left min-w-[110px] whitespace-nowrap">Quarter</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200 text-slate-900">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={22} className="py-12 px-6 text-center bg-slate-50/70">
                    <div className="max-w-md mx-auto space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center mx-auto">
                        <FileSpreadsheet className="w-6 h-6" />
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        No Supply Plan Data Uploaded Yet
                      </h3>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Upload your MD CDSS Supply Plan Excel or CSV file matching the 21 two-tier columns (MD CDSS Supply Plan, Demand Status, Tender Status, Contract Status, Action Plan, and Quarter) to populate this table.
                      </p>
                      <div className="flex items-center justify-center gap-2 pt-1">
                        <button
                          onClick={handleDownloadOfficialTemplate}
                          className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Template (.xlsx)</span>
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={22} className="py-10 text-center text-slate-500">
                    No Supply Plan rows match the active search or filter criteria.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((row, idx) => {
                  const isStockOutYes = (row.stockOutItems || '').trim().toLowerCase() === 'yes';
                  const isStockOutNo = (row.stockOutItems || '').trim().toLowerCase() === 'no';
                  const isTenderSentTo = /sent\s*to/i.test(row.tenderStatus || '');
                  const isContractSentTo = /sent\s*to|delivered|completed/i.test(row.contractStatus || '');

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50 transition-colors border-b border-slate-200"
                    >
                      <td className="py-2 px-2.5 border-r border-slate-200 text-center font-mono text-slate-700 tabular-nums">
                        {row.sn !== '' && row.sn !== undefined ? row.sn : idx + 1}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-200 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {row.materialCode || '—'}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-200 font-medium text-slate-900">
                        {row.materialDescription || '—'}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-300 text-slate-700 whitespace-nowrap">
                        {row.unit || '—'}
                      </td>

                      {/* Demand Status */}
                      <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                        {formatNumber(row.annualDemand)}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                        {formatNumber(row.stockOnHand)}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                        {formatNumber(row.committedQuantity)}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                        {formatNumber(row.deliveredQuantity)}
                      </td>
                      <td
                        className={`py-2 px-2.5 border-r border-slate-200 text-right font-mono font-semibold tabular-nums ${
                          row.unmetDemand < 0 ? 'text-rose-700' : 'text-slate-900'
                        }`}
                      >
                        {formatNumber(row.unmetDemand)}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-300 text-center whitespace-nowrap">
                        {row.stockOutItems ? (
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              isStockOutYes
                                ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                : isStockOutNo
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {row.stockOutItems}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>

                      {/* Tender Status */}
                      <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                        {row.tenderQty === '' || row.tenderQty === undefined ? '' : formatNumber(row.tenderQty)}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-200 font-mono text-slate-800 whitespace-nowrap">
                        {row.tenderPo}
                      </td>
                      <td
                        className={`py-2 px-2.5 border-r border-slate-200 font-semibold whitespace-nowrap ${
                          isTenderSentTo ? 'bg-emerald-100/80 text-emerald-900' : 'text-slate-800'
                        }`}
                      >
                        {row.tenderStatus}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-300 text-slate-700">
                        {row.rootCauseForRetendering}
                      </td>

                      {/* Contract Status */}
                      <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                        {row.pipelineQty === '' || row.pipelineQty === undefined ? '' : formatNumber(row.pipelineQty)}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-200 font-mono text-slate-800 whitespace-nowrap">
                        {row.contractPo}
                      </td>
                      <td
                        className={`py-2 px-2.5 border-r border-slate-200 font-semibold whitespace-nowrap ${
                          isContractSentTo ? 'bg-emerald-100/80 text-emerald-900' : 'text-slate-800'
                        }`}
                      >
                        {row.contractStatus}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-300 text-slate-700">
                        {row.rootCauseForPend}
                      </td>

                      {/* Action Plan */}
                      <td className="py-2 px-2.5 border-r border-slate-200 font-semibold text-slate-800 whitespace-nowrap">
                        {row.responsibleBody}
                      </td>
                      <td className="py-2 px-2.5 border-r border-slate-300 text-slate-800 whitespace-nowrap">
                        {row.edd}
                      </td>

                      {/* Quarter */}
                      <td className="py-2 px-2.5 border-r border-slate-300 font-semibold text-slate-800 whitespace-nowrap font-mono">
                        {getSupplyPlanQuarterDisplay(row) || '—'}
                      </td>

                      {/* Actions */}
                      <td className="py-2 px-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setInspectRecord(row)}
                            title="View Full Dossier"
                            className="p-1 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                onClick={() => openEditModal(row)}
                                title="Edit Row"
                                className="p-1 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onDeleteRecord?.(row.id)}
                                title="Delete Row"
                                className="p-1 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {filteredRecords.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-400 font-extrabold text-slate-900">
                  <td colSpan={4} className="py-2.5 px-3 border-r border-slate-300 text-right uppercase text-[11px] tracking-wider">
                    Totals ({filteredRecords.length} Items):
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                    {formatNumber(totals.annualDemand)}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                    {formatNumber(totals.stockOnHand)}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                    {formatNumber(totals.committedQuantity)}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                    {formatNumber(totals.deliveredQuantity)}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-200 text-right font-mono text-rose-700 tabular-nums">
                    {formatNumber(totals.unmetDemand)}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 text-center text-[11px]">
                    {totals.stockOutYesCount} Yes
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                    {formatNumber(totals.tenderQty)}
                  </td>
                  <td colSpan={3} className="py-2.5 px-2.5 border-r border-slate-300" />
                  <td className="py-2.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                    {formatNumber(totals.pipelineQty)}
                  </td>
                  <td colSpan={7} className="py-2.5 px-2.5" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Add / Edit Supply Plan Row Modal */}
      {isAddEditOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveForm}
            className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                {editingRecord ? `Edit Supply Plan Item: ${editingRecord.materialCode}` : 'Add Supply Plan Item'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddEditOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Group 1: MD CDSS Supply Plan */}
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                <div className="text-[11px] font-extrabold text-amber-900 uppercase tracking-wider">MD CDSS Supply Plan</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">S. N</label>
                    <input
                      type="text"
                      value={formState.sn}
                      onChange={e => setFormState({ ...formState, sn: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Material Code</label>
                    <input
                      type="text"
                      value={formState.materialCode}
                      onChange={e => setFormState({ ...formState, materialCode: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Material Description</label>
                    <input
                      type="text"
                      required
                      value={formState.materialDescription}
                      onChange={e => setFormState({ ...formState, materialDescription: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Unit</label>
                    <input
                      type="text"
                      value={formState.unit}
                      onChange={e => setFormState({ ...formState, unit: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Group 2: Demand Status */}
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                <div className="text-[11px] font-extrabold text-emerald-900 uppercase tracking-wider">Demand Status</div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Annual Demand</label>
                    <input
                      type="number"
                      value={formState.annualDemand}
                      onChange={e => setFormState({ ...formState, annualDemand: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Stock On Hand</label>
                    <input
                      type="number"
                      value={formState.stockOnHand}
                      onChange={e => setFormState({ ...formState, stockOnHand: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Committed Qty</label>
                    <input
                      type="number"
                      value={formState.committedQuantity}
                      onChange={e => setFormState({ ...formState, committedQuantity: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Delivered Qty</label>
                    <input
                      type="number"
                      value={formState.deliveredQuantity}
                      onChange={e => setFormState({ ...formState, deliveredQuantity: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Unmet Demand</label>
                    <input
                      type="number"
                      value={formState.unmetDemand}
                      onChange={e => setFormState({ ...formState, unmetDemand: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Stock Out Items</label>
                    <select
                      value={formState.stockOutItems}
                      onChange={e => setFormState({ ...formState, stockOutItems: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold"
                    >
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Group 3: Tender Status */}
              <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-3">
                <div className="text-[11px] font-extrabold text-sky-900 uppercase tracking-wider">Tender Status</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Qty</label>
                    <input
                      type="number"
                      value={formState.tenderQty}
                      onChange={e => setFormState({ ...formState, tenderQty: e.target.value === '' ? '' : Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">PO</label>
                    <input
                      type="text"
                      value={formState.tenderPo}
                      onChange={e => setFormState({ ...formState, tenderPo: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Status</label>
                    <input
                      type="text"
                      value={formState.tenderStatus}
                      onChange={e => setFormState({ ...formState, tenderStatus: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Root cause For Retendering</label>
                    <input
                      type="text"
                      value={formState.rootCauseForRetendering}
                      onChange={e => setFormState({ ...formState, rootCauseForRetendering: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Group 4: Contract Status */}
              <div className="p-3.5 rounded-xl bg-lime-50/70 border border-lime-200 space-y-3">
                <div className="text-[11px] font-extrabold text-lime-900 uppercase tracking-wider">Contract Status</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Pipeline Qty</label>
                    <input
                      type="number"
                      value={formState.pipelineQty}
                      onChange={e => setFormState({ ...formState, pipelineQty: e.target.value === '' ? '' : Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">PO</label>
                    <input
                      type="text"
                      value={formState.contractPo}
                      onChange={e => setFormState({ ...formState, contractPo: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Status</label>
                    <input
                      type="text"
                      value={formState.contractStatus}
                      onChange={e => setFormState({ ...formState, contractStatus: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Root cause for Pend</label>
                    <input
                      type="text"
                      value={formState.rootCauseForPend}
                      onChange={e => setFormState({ ...formState, rootCauseForPend: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Group 5: Action Plan & Quarter */}
              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                <div className="text-[11px] font-extrabold text-blue-900 uppercase tracking-wider">Action Plan & Quarter</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Responsible Body</label>
                    <input
                      type="text"
                      value={formState.responsibleBody}
                      onChange={e => setFormState({ ...formState, responsibleBody: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">EDD</label>
                    <input
                      type="text"
                      value={formState.edd}
                      onChange={e => setFormState({ ...formState, edd: e.target.value })}
                      placeholder="e.g. End of January or 2026-09-30"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Quarter</label>
                    <select
                      value={formState.quarter || ''}
                      onChange={e => setFormState({ ...formState, quarter: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold"
                    >
                      <option value="">Auto (from EDD)</option>
                      <option value="Q1">Q1 (Jan–Mar)</option>
                      <option value="Q2">Q2 (Apr–Jun)</option>
                      <option value="Q3">Q3 (Jul–Sep)</option>
                      <option value="Q4">Q4 (Oct–Dec)</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddEditOpen(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                {editingRecord ? 'Save Changes' : 'Add Supply Plan Item'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full 21-Column Row Dossier Modal */}
      {inspectRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Supply Plan Item Dossier — {inspectRecord.materialCode || inspectRecord.sn}
                </h3>
                <p className="text-[11px] text-slate-500">{inspectRecord.materialDescription}</p>
              </div>
              <button
                onClick={() => setInspectRecord(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-amber-50/70 border border-amber-200 rounded-xl p-3">
                <div><span className="text-[10px] font-bold text-slate-500 block">S. N</span><span className="font-mono font-bold">{inspectRecord.sn}</span></div>
                <div><span className="text-[10px] font-bold text-slate-500 block">MATERIAL CODE</span><span className="font-mono font-bold">{inspectRecord.materialCode || '—'}</span></div>
                <div className="col-span-2 sm:col-span-1"><span className="text-[10px] font-bold text-slate-500 block">UNIT</span><span className="font-semibold">{inspectRecord.unit || '—'}</span></div>
                <div className="col-span-2 sm:col-span-4"><span className="text-[10px] font-bold text-slate-500 block">MATERIAL DESCRIPTION</span><span className="font-bold text-slate-900">{inspectRecord.materialDescription}</span></div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
                <div><span className="text-[10px] font-bold text-slate-500 block">ANNUAL DEMAND</span><span className="font-mono font-bold">{formatNumber(inspectRecord.annualDemand)}</span></div>
                <div><span className="text-[10px] font-bold text-slate-500 block">STOCK ON HAND</span><span className="font-mono font-bold">{formatNumber(inspectRecord.stockOnHand)}</span></div>
                <div><span className="text-[10px] font-bold text-slate-500 block">COMMITTED QUANTITY</span><span className="font-mono font-bold">{formatNumber(inspectRecord.committedQuantity)}</span></div>
                <div><span className="text-[10px] font-bold text-slate-500 block">DELIVERED QUANTITY</span><span className="font-mono font-bold">{formatNumber(inspectRecord.deliveredQuantity)}</span></div>
                <div><span className="text-[10px] font-bold text-slate-500 block">UNMET DEMAND</span><span className="font-mono font-bold text-rose-700">{formatNumber(inspectRecord.unmetDemand)}</span></div>
                <div><span className="text-[10px] font-bold text-slate-500 block">STOCK OUT ITEMS</span><span className="font-bold">{inspectRecord.stockOutItems || '—'}</span></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-extrabold text-sky-900 uppercase">Tender Status</div>
                  <div><span className="text-[10px] font-bold text-slate-500 block">QTY</span><span className="font-mono font-bold">{inspectRecord.tenderQty === '' ? '—' : formatNumber(inspectRecord.tenderQty)}</span></div>
                  <div><span className="text-[10px] font-bold text-slate-500 block">PO</span><span className="font-mono">{inspectRecord.tenderPo || '—'}</span></div>
                  <div><span className="text-[10px] font-bold text-slate-500 block">STATUS</span><span className="font-semibold">{inspectRecord.tenderStatus || '—'}</span></div>
                  <div><span className="text-[10px] font-bold text-slate-500 block">ROOT CAUSE FOR RETENDERING</span><span>{inspectRecord.rootCauseForRetendering || '—'}</span></div>
                </div>

                <div className="bg-lime-50/70 border border-lime-200 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-extrabold text-lime-900 uppercase">Contract Status</div>
                  <div><span className="text-[10px] font-bold text-slate-500 block">PIPELINE QTY</span><span className="font-mono font-bold">{inspectRecord.pipelineQty === '' ? '—' : formatNumber(inspectRecord.pipelineQty)}</span></div>
                  <div><span className="text-[10px] font-bold text-slate-500 block">PO</span><span className="font-mono">{inspectRecord.contractPo || '—'}</span></div>
                  <div><span className="text-[10px] font-bold text-slate-500 block">STATUS</span><span className="font-semibold">{inspectRecord.contractStatus || '—'}</span></div>
                  <div><span className="text-[10px] font-bold text-slate-500 block">ROOT CAUSE FOR PEND</span><span>{inspectRecord.rootCauseForPend || '—'}</span></div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-blue-50/70 border border-blue-200 rounded-xl p-3">
                <div><span className="text-[10px] font-bold text-slate-500 block">RESPONSIBLE BODY</span><span className="font-semibold">{inspectRecord.responsibleBody || '—'}</span></div>
                <div><span className="text-[10px] font-bold text-slate-500 block">EDD</span><span className="font-semibold">{inspectRecord.edd || '—'}</span></div>
                <div><span className="text-[10px] font-bold text-slate-500 block">QUARTER</span><span className="font-mono font-bold text-indigo-800">{getSupplyPlanQuarterDisplay(inspectRecord) || '—'}</span></div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              {isAdmin && (
                <button
                  onClick={() => {
                    const target = inspectRecord;
                    setInspectRecord(null);
                    openEditModal(target);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
                >
                  Edit Row
                </button>
              )}
              <button
                onClick={() => setInspectRecord(null)}
                className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
