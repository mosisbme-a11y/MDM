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
  Building2,
  Layers,
  Send,
  Landmark,
  Warehouse,
  ShoppingBag,
  AlertTriangle
} from 'lucide-react';
import { ProcurementRequestRecord, ProcurementWorkflowKey } from '../types';
import { formatNumber, downloadCSV } from '../utils/formatters';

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
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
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
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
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
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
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
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    buttonClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    icon: Building2
  },
  'mxcd-to-dmd': {
    key: 'mxcd-to-dmd',
    title: 'MXCD TO DMD',
    shortLabel: 'MXCD TO DMD',
    description: 'Procurement feedback, requests, and status lists submitted from MXCD to DMD',
    filePrefix: 'MXCD_TO_DMD',
    accentBg: 'bg-purple-600',
    accentText: 'text-purple-700',
    accentBorder: 'border-purple-500',
    accentRing: 'ring-purple-400/30',
    accentSoftBg: 'bg-purple-50/90',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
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
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    buttonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    icon: ShoppingBag
  }
};

export const PROCUREMENT_WORKFLOW_COLUMNS: Array<{
  key: keyof typeof DEFAULT_VISIBLE_COLUMNS;
  label: string;
  align?: 'left' | 'right' | 'center';
}> = [
  { key: 'sn', label: 'SN', align: 'center' },
  { key: 'itemName', label: 'Item Name', align: 'left' },
  { key: 'category', label: 'Category', align: 'left' },
  { key: 'unit', label: 'Unit', align: 'center' },
  { key: 'orderedQty', label: 'Ordered Qty', align: 'right' },
  { key: 'unitEstimatedPriceUsd', label: 'Unit Estimated Price in USD', align: 'right' },
  { key: 'psmPercent', label: 'PSM (%)', align: 'right' },
  { key: 'unitPriceIncludingPsm', label: 'Unit Price including PSM', align: 'right' },
  { key: 'totalEstimatedPriceIncludingPsm', label: 'Total Estimated Price (including PSM)', align: 'right' },
  { key: 'beneficiary', label: 'Beneficiary', align: 'left' },
  { key: 'specialtyServiceKitName', label: 'Specialty Service/Kit Name', align: 'left' },
  { key: 'sourceOfFund', label: 'Source of Fund', align: 'left' },
  { key: 'remark', label: 'Remark', align: 'left' }
];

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
  remark: true
};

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

const pickColumnValue = (row: Record<string, unknown>, candidates: string[]): unknown => {
  const entries = Object.entries(row);
  for (const candidate of candidates) {
    const normCandidate = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
    const exact = entries.find(([k]) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === normCandidate);
    if (exact && exact[1] !== undefined && exact[1] !== null && String(exact[1]).trim() !== '') {
      return exact[1];
    }
  }
  for (const candidate of candidates) {
    const normCandidate = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
    const partial = entries.find(([k]) => k.toLowerCase().replace(/[^a-z0-9]/g, '').includes(normCandidate));
    if (partial && partial[1] !== undefined && partial[1] !== null && String(partial[1]).trim() !== '') {
      return partial[1];
    }
  }
  return '';
};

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
  onUpdateRecord?: (record: ProcurementRequestRecord) => void;
  onDeleteRecord?: (id: string) => void;
  onClearData?: (workflowKey: ProcurementWorkflowKey) => void;
  isAdmin?: boolean;
}

export const MohProcRequestView: React.FC<MohProcRequestViewProps> = ({
  workflowKey,
  records = [],
  onUploadData,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onClearData,
  isAdmin = true
}) => {
  const meta = PROCUREMENT_WORKFLOW_META[workflowKey];
  const Icon = meta.icon;

  // Strictly scope records to this single workflow button (zero cross-tab bleed)
  const scopedRecords = useMemo(
    () => records.filter((r) => r.workflowKey === workflowKey),
    [records, workflowKey]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [beneficiaryFilter, setBeneficiaryFilter] = useState('all');
  const [sourceOfFundFilter, setSourceOfFundFilter] = useState('all');

  const [isColumnDropdownOpen, setIsColumnDropdownOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(DEFAULT_VISIBLE_COLUMNS);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ProcurementRequestRecord | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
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
    remark: ''
  });

  const computedUnitPriceInclPsm = useMemo(() => {
    const base = Number(formState.unitEstimatedPriceUsd) || 0;
    const psm = Number(formState.psmPercent) || 0;
    return Number((base * (1 + psm / 100)).toFixed(4));
  }, [formState.unitEstimatedPriceUsd, formState.psmPercent]);

  const computedTotalInclPsm = useMemo(() => {
    const qty = Number(formState.orderedQty) || 0;
    return Number((qty * computedUnitPriceInclPsm).toFixed(2));
  }, [formState.orderedQty, computedUnitPriceInclPsm]);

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

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return scopedRecords.filter((r) => {
      if (categoryFilter !== 'all' && (r.category || '').trim() !== categoryFilter) return false;
      if (beneficiaryFilter !== 'all' && (r.beneficiary || '').trim() !== beneficiaryFilter) return false;
      if (sourceOfFundFilter !== 'all' && (r.sourceOfFund || '').trim() !== sourceOfFundFilter) return false;
      if (!q) return true;
      return [
        r.sn,
        r.itemName,
        r.category,
        r.unit,
        r.beneficiary,
        r.specialtyServiceKitName,
        r.sourceOfFund,
        r.remark
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [scopedRecords, searchQuery, categoryFilter, beneficiaryFilter, sourceOfFundFilter]);

  const summary = useMemo(() => {
    let totalQty = 0;
    let totalUsd = 0;
    const funds = new Set<string>();
    const beneficiaries = new Set<string>();
    filteredRecords.forEach((r) => {
      totalQty += Number(r.orderedQty) || 0;
      totalUsd += Number(r.totalEstimatedPriceIncludingPsm) || 0;
      if (r.sourceOfFund?.trim()) funds.add(r.sourceOfFund.trim());
      if (r.beneficiary?.trim()) beneficiaries.add(r.beneficiary.trim());
    });
    return {
      rows: filteredRecords.length,
      totalQty,
      totalUsd,
      fundCount: funds.size,
      beneficiaryCount: beneficiaries.size
    };
  }, [filteredRecords]);

  const visibleColCount = useMemo(
    () => Object.values(visibleColumns).filter(Boolean).length,
    [visibleColumns]
  );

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
      remark: ''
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
      remark: rec.remark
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
      remark: formState.remark.trim(),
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
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        setUploadError('The uploaded file contains no sheets.');
        return;
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], {
        defval: ''
      });
      if (!rows.length) {
        setUploadError('No data rows found in the uploaded sheet.');
        return;
      }

      const now = new Date().toISOString();
      const parsed: ProcurementRequestRecord[] = rows
        .map((row, idx) => {
          const snVal = pickColumnValue(row, ['SN', 'S/N', 'S.N', 'No', 'Item No']);
          const itemName = String(
            pickColumnValue(row, ['Item Name', 'Item Description', 'Description', 'Item', 'Device Name']) || ''
          ).trim();
          if (!itemName) return null;

          const category = String(pickColumnValue(row, ['Category', 'Device Category', 'Group']) || '').trim();
          const unit = String(pickColumnValue(row, ['Unit', 'UOM']) || 'PCS').trim();
          const orderedQty = parseNumeric(pickColumnValue(row, ['Ordered Qty', 'Quantity', 'Qty', 'Order Qty']));
          const unitEstimatedPriceUsd = parseNumeric(
            pickColumnValue(row, [
              'Unit Estimated Price in USD',
              'Unit Estimated Price',
              'Unit Est Price',
              'Unit Price USD',
              'Unit Price'
            ])
          );
          const rawPsm = parseNumeric(pickColumnValue(row, ['PSM (%)', 'PSM %', 'PSM']));
          const psmPercent = rawPsm > 0 && rawPsm < 1 && !String(pickColumnValue(row, ['PSM (%)', 'PSM %', 'PSM'])).includes('%')
            ? Number((rawPsm * 100).toFixed(4))
            : rawPsm;

          const rawUnitIncl = parseNumeric(
            pickColumnValue(row, ['Unit Price including PSM', 'Unit Price incl PSM', 'Unit Price (incl. PSM)'])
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
              'Total Price'
            ])
          );
          const totalEstimatedPriceIncludingPsm =
            orderedQty > 0 && unitPriceIncludingPsm > 0
              ? Number((orderedQty * unitPriceIncludingPsm).toFixed(2))
              : rawTotalIncl;

          const beneficiary = String(
            pickColumnValue(row, ['Beneficiary', 'Recipient', 'Facility', 'End User']) || ''
          ).trim();
          const specialtyServiceKitName = String(
            pickColumnValue(row, ['Specialty Service/Kit Name', 'Specialty Service', 'Kit Name', 'Service/Kit']) || ''
          ).trim();
          const sourceOfFund = String(
            pickColumnValue(row, ['Source of Fund', 'Budget Source', 'Funding Source', 'Fund']) || ''
          ).trim();
          const remark = String(pickColumnValue(row, ['Remark', 'Remarks', 'Note', 'Notes']) || '').trim();

          return {
            id: `proc_${workflowKey}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            workflowKey,
            sn: snVal !== '' ? String(snVal).trim() : idx + 1,
            itemName,
            category,
            unit,
            orderedQty,
            unitEstimatedPriceUsd,
            psmPercent,
            unitPriceIncludingPsm,
            totalEstimatedPriceIncludingPsm,
            beneficiary,
            specialtyServiceKitName,
            sourceOfFund,
            remark,
            uploadedAt: now,
            sourceFile: file.name
          } as ProcurementRequestRecord;
        })
        .filter((r): r is ProcurementRequestRecord => r !== null);

      if (parsed.length === 0) {
        setUploadError('Could not find any rows with an "Item Name" column.');
        return;
      }

      onUploadData?.(workflowKey, parsed, uploadMode, file.name);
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
      'Remark': r.remark
    }));

  const handleExportExcel = () => {
    if (filteredRecords.length === 0) return;
    const ws = XLSX.utils.json_to_sheet(toExportRows(filteredRecords));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, meta.shortLabel.slice(0, 31));
    XLSX.writeFile(wb, `${meta.filePrefix}_Export.xlsx`);
  };

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) return;
    downloadCSV(`${meta.filePrefix}_Export.csv`, toExportRows(filteredRecords));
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
        'Remark': ''
      }
    ];
    const ws = XLSX.utils.json_to_sheet(templateRow);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, `${meta.filePrefix}_Template_13_Columns.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className={`p-2.5 rounded-xl text-white shrink-0 shadow-xs ${meta.accentBg}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                {meta.title}
              </h3>
              <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${meta.badgeClass}`}>
                13 Columns
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">{meta.description}</p>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddModal}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs ${meta.buttonClass}`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Row</span>
          </button>

          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setUploadMode('append')}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                uploadMode === 'append' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Append
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('replace')}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                uploadMode === 'replace' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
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
            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1.5 transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Excel/CSV</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 flex items-center gap-1.5 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Template</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredRecords.length === 0}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 text-blue-600" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRecords.length === 0}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>CSV</span>
          </button>

          {isAdmin && scopedRecords.length > 0 && onClearData && (
            <button
              type="button"
              onClick={() => setIsClearConfirmOpen(true)}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {uploadError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="p-1 hover:bg-rose-100 rounded-md cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Line Items</span>
            <Package className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono mt-1">
            {formatNumber(summary.rows)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Total Ordered Qty</span>
            <Layers className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono mt-1">
            {formatNumber(summary.totalQty)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Total Est. (incl. PSM)</span>
            <Coins className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-700 font-mono mt-1 truncate">
            ${formatUsd(summary.totalUsd)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Beneficiaries / Funds</span>
            <Building2 className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono mt-1">
            {formatNumber(summary.beneficiaryCount)}{' '}
            <span className="text-sm font-semibold text-slate-400">/ {formatNumber(summary.fundCount)}</span>
          </div>
        </div>
      </div>

      {/* Filters & Column Toggle */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-2xs flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search inside ${meta.title}...`}
            className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-slate-400"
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
          className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-slate-400"
        >
          <option value="all">All Categories ({uniqueCategories.length})</option>
          {uniqueCategories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={beneficiaryFilter}
          onChange={(e) => setBeneficiaryFilter(e.target.value)}
          className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-slate-400"
        >
          <option value="all">All Beneficiaries ({uniqueBeneficiaries.length})</option>
          {uniqueBeneficiaries.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>

        <select
          value={sourceOfFundFilter}
          onChange={(e) => setSourceOfFundFilter(e.target.value)}
          className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-slate-400"
        >
          <option value="all">All Sources of Fund ({uniqueFunds.length})</option>
          {uniqueFunds.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>

        <div className="relative">
          <button
            type="button"
            onClick={() => setIsColumnDropdownOpen((prev) => !prev)}
            className="px-3 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <Columns className="w-3.5 h-3.5" />
            <span>Columns ({visibleColCount}/13)</span>
            <ChevronDown className="w-3 h-3" />
          </button>
          {isColumnDropdownOpen && (
            <div className="absolute right-0 mt-1.5 w-72 bg-white border border-slate-200 rounded-xl shadow-xl z-30 p-2.5 space-y-1">
              <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-slate-100 text-[10px] font-bold uppercase text-slate-500">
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
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={visibleColumns[col.key]}
                      onChange={() =>
                        setVisibleColumns((prev) => ({ ...prev, [col.key]: !prev[col.key] }))
                      }
                      className="rounded border-slate-300"
                    />
                    <span className="truncate">{col.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Exact 13-Column Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white text-[11px] font-bold">
                {PROCUREMENT_WORKFLOW_COLUMNS.map((col) =>
                  visibleColumns[col.key] ? (
                    <th
                      key={col.key}
                      className={`py-3 px-3 border-r border-slate-700/70 whitespace-nowrap ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                      }`}
                    >
                      {col.label}
                    </th>
                  ) : null
                )}
                <th className="py-3 px-3 text-center whitespace-nowrap w-20">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-800">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={visibleColCount + 1} className="py-12 px-4 text-center">
                    <div className="max-w-md mx-auto space-y-3">
                      <div className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${meta.accentSoftBg} ${meta.accentText} border ${meta.badgeClass}`}>
                        <Icon className="w-6 h-6" />
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {scopedRecords.length === 0
                          ? `No records in ${meta.title} yet`
                          : 'No records match your current search or filters'}
                      </div>
                      <p className="text-xs text-slate-500">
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
                              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${meta.buttonClass}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add First Row</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1.5 cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload Excel/CSV</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleDownloadTemplate}
                              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1.5 cursor-pointer"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Download Template</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setCategoryFilter('all');
                              setBeneficiaryFilter('all');
                              setSourceOfFundFilter('all');
                            }}
                            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec, idx) => (
                  <tr key={rec.id} className="hover:bg-slate-50/90 transition-colors">
                    {visibleColumns.sn && (
                      <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-600 whitespace-nowrap">
                        {rec.sn || idx + 1}
                      </td>
                    )}
                    {visibleColumns.itemName && (
                      <td className="py-2.5 px-3 font-semibold text-slate-900 min-w-[200px]">
                        {rec.itemName}
                      </td>
                    )}
                    {visibleColumns.category && (
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {rec.category ? (
                          <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.badgeClass}`}>
                            {rec.category}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                    {visibleColumns.unit && (
                      <td className="py-2.5 px-3 text-center font-mono whitespace-nowrap">
                        {rec.unit || '—'}
                      </td>
                    )}
                    {visibleColumns.orderedQty && (
                      <td className="py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap">
                        {formatNumber(rec.orderedQty)}
                      </td>
                    )}
                    {visibleColumns.unitEstimatedPriceUsd && (
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        ${formatUsd(rec.unitEstimatedPriceUsd)}
                      </td>
                    )}
                    {visibleColumns.psmPercent && (
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        {Number(rec.psmPercent || 0).toFixed(2)}%
                      </td>
                    )}
                    {visibleColumns.unitPriceIncludingPsm && (
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        ${formatUsd(rec.unitPriceIncludingPsm)}
                      </td>
                    )}
                    {visibleColumns.totalEstimatedPriceIncludingPsm && (
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                        ${formatUsd(rec.totalEstimatedPriceIncludingPsm)}
                      </td>
                    )}
                    {visibleColumns.beneficiary && (
                      <td className="py-2.5 px-3 min-w-[140px]">{rec.beneficiary || '—'}</td>
                    )}
                    {visibleColumns.specialtyServiceKitName && (
                      <td className="py-2.5 px-3 min-w-[160px]">{rec.specialtyServiceKitName || '—'}</td>
                    )}
                    {visibleColumns.sourceOfFund && (
                      <td className="py-2.5 px-3 whitespace-nowrap">{rec.sourceOfFund || '—'}</td>
                    )}
                    {visibleColumns.remark && (
                      <td className="py-2.5 px-3 min-w-[160px] text-slate-600">{rec.remark || '—'}</td>
                    )}
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(rec)}
                          title="Edit row"
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRecord?.(rec.id)}
                          title="Delete row"
                          className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredRecords.length > 0 && (
              <tfoot className="bg-slate-100 border-t-2 border-slate-300 text-xs font-extrabold text-slate-900">
                <tr>
                  {visibleColumns.sn && <td className="py-2.5 px-3 text-center">—</td>}
                  {visibleColumns.itemName && (
                    <td className="py-2.5 px-3">TOTAL ({formatNumber(summary.rows)} rows)</td>
                  )}
                  {visibleColumns.category && <td className="py-2.5 px-3" />}
                  {visibleColumns.unit && <td className="py-2.5 px-3" />}
                  {visibleColumns.orderedQty && (
                    <td className="py-2.5 px-3 text-right font-mono">{formatNumber(summary.totalQty)}</td>
                  )}
                  {visibleColumns.unitEstimatedPriceUsd && <td className="py-2.5 px-3" />}
                  {visibleColumns.psmPercent && <td className="py-2.5 px-3" />}
                  {visibleColumns.unitPriceIncludingPsm && <td className="py-2.5 px-3" />}
                  {visibleColumns.totalEstimatedPriceIncludingPsm && (
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                      ${formatUsd(summary.totalUsd)}
                    </td>
                  )}
                  {visibleColumns.beneficiary && <td className="py-2.5 px-3" />}
                  {visibleColumns.specialtyServiceKitName && <td className="py-2.5 px-3" />}
                  {visibleColumns.sourceOfFund && <td className="py-2.5 px-3" />}
                  {visibleColumns.remark && <td className="py-2.5 px-3" />}
                  <td className="py-2.5 px-3" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {editingRecord ? `Edit Row — ${meta.title}` : `Add Row — ${meta.title}`}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Unit Price including PSM and Total Estimated Price auto-calculate from price, PSM (%), and qty.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-slate-400"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-slate-400"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">4. Unit</label>
                  <input
                    type="text"
                    value={formState.unit}
                    onChange={(e) => setFormState((prev) => ({ ...prev, unit: e.target.value }))}
                    placeholder="e.g. PCS, Set, Unit"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-slate-400"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-slate-400"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-slate-400"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">8. Unit Price including PSM</label>
                  <div className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-mono font-bold text-slate-900">
                    ${formatUsd(computedUnitPriceInclPsm)}
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    9. Total Estimated Price (including PSM)
                  </label>
                  <div className="w-full px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl font-mono font-bold text-emerald-700">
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-slate-400"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">12. Source of Fund</label>
                  <input
                    type="text"
                    value={formState.sourceOfFund}
                    onChange={(e) => setFormState((prev) => ({ ...prev, sourceOfFund: e.target.value }))}
                    placeholder="e.g. RDF, GFATM, MOH, World Bank"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">13. Remark</label>
                <textarea
                  rows={2}
                  value={formState.remark}
                  onChange={(e) => setFormState((prev) => ({ ...prev, remark: e.target.value }))}
                  placeholder="Additional notes, specification status, or remarks..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-slate-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl font-bold cursor-pointer shadow-xs ${meta.buttonClass}`}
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
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200">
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
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearData?.(workflowKey);
                  setIsClearConfirmOpen(false);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Clear All Rows
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
