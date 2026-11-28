import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Wrench,
  Activity,
  FileCheck2,
  CircleDollarSign,
  CheckCircle2,
  Download,
  Search,
  Hospital,
  FileSpreadsheet,
  Upload,
  Plus,
  Edit3,
  Trash2,
  X,
  AlertTriangle,
  Filter,
  RotateCcw,
  Eye
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { MedicalDeviceItem, EpssSubTab, InstallationWarrantyRecord } from '../types';
import { formatCurrency, formatNumber, downloadCSV } from '../utils/formatters';

export const INSTALLATION_WARRANTY_HEADERS = [
  'S/N',
  'PO',
  'Inbound No.',
  'Material Code',
  'Material Description',
  'Model No.',
  'Standard Warranty Years',
  'Extended Warranty Years',
  'Is Turnkey Work Required?',
  'Is Site Ready?',
  'Is Installation and/or Training Required?',
  'Manufacturer Name/Supplier Name',
  'Local Agent Name',
  'Local Agent Representative Position-Phone',
  'Region',
  'Health Facility Name',
  'Health Facility Representative Phone',
  'Date of Installation Request Letter',
  'Installation Status',
  'Date of Installation',
  'Installation Response Time',
  'Is Installation Acc. Letter Received?',
  'End Date of Standard Warranty',
  'Extended Warranty Start Date',
  'End Date of Extended Warranty',
  'Unit',
  'PO Quantity',
  'HF Quantity',
  'Installed Quantity',
  'Currency (Foreign)',
  'Unit Price',
  'Total Price',
  'Unit Spare Part Cost',
  'Unit Labor Cost',
  'Unit Turnkey Cost',
  'Installation Cost',
  'Training Cost',
  'Source of Fund',
  'L/C No',
  'LC Remaining',
  'Payable Amount (LC)',
  'Installation Payable Amount',
  'Turnkey Works Payable Amount',
  'Training Payable Amount (Spare Part)',
  'Ext. Warranty Payable Amount (Material)',
  'Ext. Warranty Payable Amount (Labor)',
  'Is Installation/Turnkey Works Report/Service Maintenance Type or Originality',
  'Purpose/Type',
  'Is Payment to be settled?',
  'Status',
  'Payment Requested Date',
  'Remark'
] as const;

type FieldKey = keyof Omit<InstallationWarrantyRecord, 'id' | 'uploadedAt' | 'sourceFile'>;

const POSITIONAL_KEYS: FieldKey[] = [
  'sn',
  'po',
  'inboundNo',
  'materialCode',
  'materialDescription',
  'modelNo',
  'standardWarrantyYears',
  'extendedWarrantyYears',
  'isTurnkeyWorkRequired',
  'isSiteReady',
  'isInstallationAndOrTrainingRequired',
  'manufacturerSupplierName',
  'localAgentName',
  'localAgentRepresentativePositionPhone',
  'region',
  'healthFacilityName',
  'healthFacilityRepresentativePhone',
  'dateOfInstallationRequestLetter',
  'installationStatus',
  'dateOfInstallation',
  'installationResponseTime',
  'isInstallationAccLetterReceived',
  'endDateOfStandardWarranty',
  'extendedWarrantyStartDate',
  'endDateOfExtendedWarranty',
  'unit',
  'poQuantity',
  'hfQuantity',
  'installedQuantity',
  'currencyForeign',
  'unitPrice',
  'totalPrice',
  'unitSparePartCost',
  'unitLaborCost',
  'unitTurnkeyCost',
  'installationCost',
  'trainingCost',
  'sourceOfFund',
  'lcNo',
  'lcRemaining',
  'payableAmountLc',
  'installationPayableAmount',
  'turnkeyWorksPayableAmount',
  'trainingPayableAmountSparePart',
  'extWarrantyPayableAmountMaterial',
  'extWarrantyPayableAmountLabor',
  'reportOrServiceMaintenanceTypeOrOriginality',
  'purposeType',
  'isPaymentToBeSettled',
  'status',
  'paymentRequestedDate',
  'remark'
];

const NUMERIC_FIELDS = new Set<FieldKey>([
  'poQuantity',
  'hfQuantity',
  'installedQuantity',
  'unitPrice',
  'totalPrice',
  'unitSparePartCost',
  'unitLaborCost',
  'unitTurnkeyCost',
  'installationCost',
  'trainingCost',
  'lcRemaining',
  'payableAmountLc',
  'installationPayableAmount',
  'turnkeyWorksPayableAmount',
  'trainingPayableAmountSparePart',
  'extWarrantyPayableAmountMaterial',
  'extWarrantyPayableAmountLabor'
]);

const DATE_FIELDS = new Set<FieldKey>([
  'dateOfInstallationRequestLetter',
  'dateOfInstallation',
  'endDateOfStandardWarranty',
  'extendedWarrantyStartDate',
  'endDateOfExtendedWarranty',
  'paymentRequestedDate'
]);

const normalizeKey = (raw: unknown): string =>
  String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const HEADER_TO_FIELD: Record<string, FieldKey> = Object.fromEntries(
  INSTALLATION_WARRANTY_HEADERS.map((h, i) => [normalizeKey(h), POSITIONAL_KEYS[i]])
) as Record<string, FieldKey>;

const HEADER_ALIASES: Record<string, FieldKey> = {
  sn: 'sn',
  sno: 'sn',
  srno: 'sn',
  no: 'sn',
  ponumber: 'po',
  purchaseorder: 'po',
  inbound: 'inboundNo',
  inboundnumber: 'inboundNo',
  matcode: 'materialCode',
  itemcode: 'materialCode',
  materialdescr: 'materialDescription',
  itemdescription: 'materialDescription',
  model: 'modelNo',
  manufacturer: 'manufacturerSupplierName',
  supplier: 'manufacturerSupplierName',
  manufacturersuppliername: 'manufacturerSupplierName',
  facilityname: 'healthFacilityName',
  healthfacility: 'healthFacilityName',
  currency: 'currencyForeign',
  lcnumber: 'lcNo',
  lcno: 'lcNo',
  remarks: 'remark'
};

const cleanCellText = (raw: unknown): string => {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return '';
    if (Math.abs(raw) >= 1e6 && Number.isInteger(raw)) {
      return raw.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 0 });
    }
    return String(raw);
  }
  return String(raw).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
};

const formatDateCell = (raw: unknown): string => {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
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
  return cleanCellText(raw);
};

const parseNullableNumber = (raw: unknown): number | null => {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).replace(/,/g, '').replace(/ETB|USD|EUR/gi, '').trim();
  if (!cleaned || cleaned === '-') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};

const EMPTY_FORM_STATE: Record<FieldKey, string> = Object.fromEntries(
  POSITIONAL_KEYS.map((k) => [k, ''])
) as Record<FieldKey, string>;

interface InstallationManagementViewProps {
  currentSubTab?: EpssSubTab;
  onSelectSubTab?: (tab: EpssSubTab) => void;
  items?: MedicalDeviceItem[];
  onSelectItem?: (item: MedicalDeviceItem) => void;
  records?: InstallationWarrantyRecord[];
  onUploadRecords?: (records: InstallationWarrantyRecord[], mode?: 'append' | 'replace', fileName?: string) => void;
  onClearRecords?: () => void;
  onAddRecord?: (record: InstallationWarrantyRecord) => void;
  onUpdateRecord?: (record: InstallationWarrantyRecord) => void;
  onDeleteRecord?: (id: string) => void;
  isAdmin?: boolean;
}

export const InstallationManagementView: React.FC<InstallationManagementViewProps> = ({
  currentSubTab = 'installation',
  onSelectSubTab,
  records = [],
  onUploadRecords,
  onClearRecords,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  isAdmin = true
}) => {
  const [selectedRecord, setSelectedRecord] = useState<InstallationWarrantyRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRegion, setSelectedRegion] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedPaymentFilter, setSelectedPaymentFilter] = useState('all');

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadTab, setUploadTab] = useState<'file' | 'paste'>('file');
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [rawPasteText, setRawPasteText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<InstallationWarrantyRecord | null>(null);
  const [formState, setFormState] = useState<Record<FieldKey, string>>(EMPTY_FORM_STATE);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const activeMode: 'performance' | 'status-record' | 'payment-status' = useMemo(() => {
    if (currentSubTab === 'installation-performance') return 'performance';
    if (currentSubTab === 'installation-status-record') return 'status-record';
    if (currentSubTab === 'installation-payment-status') return 'payment-status';
    return 'performance';
  }, [currentSubTab]);

  const uniqueRegions = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.region && r.region.trim()) set.add(r.region.trim());
    });
    return Array.from(set).sort();
  }, [records]);

  const uniqueInstallationStatuses = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.installationStatus && r.installationStatus.trim()) set.add(r.installationStatus.trim());
    });
    return Array.from(set).sort();
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return records.filter((r) => {
      if (selectedRegion !== 'all' && r.region.trim() !== selectedRegion) return false;
      if (selectedStatus !== 'all' && r.installationStatus.trim() !== selectedStatus) return false;
      if (selectedPaymentFilter !== 'all' && r.isPaymentToBeSettled.trim() !== selectedPaymentFilter) return false;
      if (q) {
        const hay = [
          r.po,
          r.inboundNo,
          r.materialCode,
          r.materialDescription,
          r.modelNo,
          r.manufacturerSupplierName,
          r.localAgentName,
          r.region,
          r.healthFacilityName,
          r.installationStatus,
          r.lcNo,
          r.sourceOfFund,
          r.status,
          r.remark
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, selectedRegion, selectedStatus, selectedPaymentFilter, searchQuery]);

  const totals = useMemo(() => {
    let poQty = 0;
    let hfQty = 0;
    let installedQty = 0;
    let totalPrice = 0;
    let unitSparePartCost = 0;
    let unitLaborCost = 0;
    let unitTurnkeyCost = 0;
    let installationCost = 0;
    let trainingCost = 0;
    let lcRemaining = 0;
    let payableAmountLc = 0;
    let installationPayableAmount = 0;
    let turnkeyWorksPayableAmount = 0;
    let trainingPayableAmountSparePart = 0;
    let extWarrantyPayableAmountMaterial = 0;
    let extWarrantyPayableAmountLabor = 0;
    let installedLines = 0;

    filteredRecords.forEach((r) => {
      poQty += Number(r.poQuantity) || 0;
      hfQty += Number(r.hfQuantity) || 0;
      installedQty += Number(r.installedQuantity) || 0;
      totalPrice += Number(r.totalPrice) || 0;
      unitSparePartCost += Number(r.unitSparePartCost) || 0;
      unitLaborCost += Number(r.unitLaborCost) || 0;
      unitTurnkeyCost += Number(r.unitTurnkeyCost) || 0;
      installationCost += Number(r.installationCost) || 0;
      trainingCost += Number(r.trainingCost) || 0;
      lcRemaining += Number(r.lcRemaining) || 0;
      payableAmountLc += Number(r.payableAmountLc) || 0;
      installationPayableAmount += Number(r.installationPayableAmount) || 0;
      turnkeyWorksPayableAmount += Number(r.turnkeyWorksPayableAmount) || 0;
      trainingPayableAmountSparePart += Number(r.trainingPayableAmountSparePart) || 0;
      extWarrantyPayableAmountMaterial += Number(r.extWarrantyPayableAmountMaterial) || 0;
      extWarrantyPayableAmountLabor += Number(r.extWarrantyPayableAmountLabor) || 0;
      if (/install|commission|done|complet/i.test(r.installationStatus || '') || (Number(r.installedQuantity) || 0) > 0) {
        installedLines += 1;
      }
    });

    const completionRate = hfQty > 0 ? Math.min(100, Math.round((installedQty / hfQty) * 100)) : 0;
    const totalPayables =
      payableAmountLc +
      installationPayableAmount +
      turnkeyWorksPayableAmount +
      trainingPayableAmountSparePart +
      extWarrantyPayableAmountMaterial +
      extWarrantyPayableAmountLabor;

    return {
      poQty,
      hfQty,
      installedQty,
      totalPrice,
      unitSparePartCost,
      unitLaborCost,
      unitTurnkeyCost,
      installationCost,
      trainingCost,
      lcRemaining,
      payableAmountLc,
      installationPayableAmount,
      turnkeyWorksPayableAmount,
      trainingPayableAmountSparePart,
      extWarrantyPayableAmountMaterial,
      extWarrantyPayableAmountLabor,
      installedLines,
      completionRate,
      totalPayables
    };
  }, [filteredRecords]);

  const regionalChartData = useMemo(() => {
    const map: Record<string, { region: string; hfQty: number; installedQty: number }> = {};
    filteredRecords.forEach((r) => {
      const reg = r.region?.trim() || 'Unspecified';
      if (!map[reg]) map[reg] = { region: reg, hfQty: 0, installedQty: 0 };
      map[reg].hfQty += Number(r.hfQuantity) || 0;
      map[reg].installedQty += Number(r.installedQuantity) || 0;
    });
    return Object.values(map);
  }, [filteredRecords]);

  const statusDistributionPie = useMemo(() => {
    const buckets: Record<string, number> = {};
    filteredRecords.forEach((r) => {
      const st = r.installationStatus?.trim() || 'Unspecified';
      buckets[st] = (buckets[st] || 0) + 1;
    });
    const palette = ['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#EF4444', '#06B6D4'];
    return Object.entries(buckets).map(([name, value], idx) => ({
      name,
      value,
      color: palette[idx % palette.length]
    }));
  }, [filteredRecords]);

  const parseAoaToRecords = (aoa: unknown[][], sourceName: string): InstallationWarrantyRecord[] => {
    if (!aoa || aoa.length === 0) return [];

    let headerIdx = -1;
    let colMap: Partial<Record<FieldKey, number>> = {};

    for (let r = 0; r < Math.min(aoa.length, 8); r++) {
      const row = aoa[r] || [];
      const found: Partial<Record<FieldKey, number>> = {};
      row.forEach((cell, cIdx) => {
        const norm = normalizeKey(cell);
        if (!norm) return;
        const field = HEADER_TO_FIELD[norm] || HEADER_ALIASES[norm];
        if (field && found[field] === undefined) {
          found[field] = cIdx;
        }
      });
      if (Object.keys(found).length >= 5) {
        headerIdx = r;
        colMap = found;
        break;
      }
    }

    let startRow = headerIdx + 1;
    if (headerIdx === -1) {
      headerIdx = 0;
      POSITIONAL_KEYS.forEach((key, idx) => {
        colMap[key] = idx;
      });
      const firstCellNorm = normalizeKey(aoa[0]?.[0]);
      startRow = firstCellNorm === 'sn' || firstCellNorm === 'sno' ? 1 : 0;
    }

    const nowIso = new Date().toISOString();
    const parsed: InstallationWarrantyRecord[] = [];

    for (let r = startRow; r < aoa.length; r++) {
      const row = aoa[r];
      if (!Array.isArray(row)) continue;

      const recordObj: Record<string, any> = {
        id: `iw-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`,
        uploadedAt: nowIso,
        sourceFile: sourceName
      };

      let hasAnyValue = false;
      POSITIONAL_KEYS.forEach((field) => {
        const idx = colMap[field];
        const raw = idx !== undefined ? row[idx] : undefined;
        if (NUMERIC_FIELDS.has(field)) {
          const num = parseNullableNumber(raw);
          recordObj[field] = num;
          if (num !== null) hasAnyValue = true;
        } else if (DATE_FIELDS.has(field)) {
          const txt = formatDateCell(raw);
          recordObj[field] = txt;
          if (txt) hasAnyValue = true;
        } else {
          const txt = cleanCellText(raw);
          recordObj[field] = txt;
          if (txt && field !== 'sn') hasAnyValue = true;
        }
      });

      if (!hasAnyValue) continue;
      if (
        String(recordObj.po || '').toLowerCase() === 'total' ||
        String(recordObj.materialCode || '').toLowerCase() === 'total' ||
        String(recordObj.materialDescription || '').toLowerCase() === 'total' ||
        String(recordObj.sn || '').toLowerCase() === 'total'
      ) {
        continue;
      }

      if (!recordObj.sn) recordObj.sn = parsed.length + 1;
      if (recordObj.totalPrice === null && recordObj.poQuantity !== null && recordObj.unitPrice !== null) {
        recordObj.totalPrice = recordObj.poQuantity * recordObj.unitPrice;
      }

      parsed.push(recordObj as InstallationWarrantyRecord);
    }

    return parsed;
  };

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
        const aoa = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: '' });
        const parsed = parseAoaToRecords(aoa, file.name);
        if (parsed.length === 0) {
          setUploadError('No valid rows detected. Please make sure the file uses the 52-column Installation & Warranty format.');
          return;
        }
        onUploadRecords?.(parsed, uploadMode, file.name);
        setIsUploadModalOpen(false);
      } catch (err: any) {
        setUploadError(err?.message || 'Failed to parse uploaded file.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handlePasteImport = () => {
    setUploadError(null);
    const lines = rawPasteText
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      setUploadError('Please paste tab-separated or comma-separated rows from Excel first.');
      return;
    }
    const aoa = lines.map((line) => (line.includes('\t') ? line.split('\t') : line.split(',')));
    const parsed = parseAoaToRecords(aoa, 'Pasted Table');
    if (parsed.length === 0) {
      setUploadError('Could not parse rows from the pasted text.');
      return;
    }
    onUploadRecords?.(parsed, uploadMode, 'Pasted Table');
    setRawPasteText('');
    setIsUploadModalOpen(false);
  };

  const handleDownloadTemplate = () => {
    const aoa: unknown[][] = [
      [...INSTALLATION_WARRANTY_HEADERS],
      [1, ...new Array(INSTALLATION_WARRANTY_HEADERS.length - 1).fill('')]
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = INSTALLATION_WARRANTY_HEADERS.map((h) => ({ wch: Math.max(14, Math.min(34, h.length + 3)) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Installation & Warranty');
    XLSX.writeFile(wb, 'Installation_and_Warranty_Template.xlsx');
  };

  const recordToExportRow = (r: InstallationWarrantyRecord, idx: number): unknown[] =>
    POSITIONAL_KEYS.map((key) => {
      if (key === 'sn') return r.sn || idx + 1;
      const val = r[key];
      return val === null || val === undefined ? '' : val;
    });

  const handleExportExcel = () => {
    const totalRow = POSITIONAL_KEYS.map((key) => {
      if (key === 'po') return 'TOTAL';
      if (key === 'materialDescription') return `${filteredRecords.length} Record(s)`;
      if (key === 'poQuantity') return totals.poQty;
      if (key === 'hfQuantity') return totals.hfQty;
      if (key === 'installedQuantity') return totals.installedQty;
      if (key === 'totalPrice') return totals.totalPrice;
      if (key === 'unitSparePartCost') return totals.unitSparePartCost;
      if (key === 'unitLaborCost') return totals.unitLaborCost;
      if (key === 'unitTurnkeyCost') return totals.unitTurnkeyCost;
      if (key === 'installationCost') return totals.installationCost;
      if (key === 'trainingCost') return totals.trainingCost;
      if (key === 'lcRemaining') return totals.lcRemaining;
      if (key === 'payableAmountLc') return totals.payableAmountLc;
      if (key === 'installationPayableAmount') return totals.installationPayableAmount;
      if (key === 'turnkeyWorksPayableAmount') return totals.turnkeyWorksPayableAmount;
      if (key === 'trainingPayableAmountSparePart') return totals.trainingPayableAmountSparePart;
      if (key === 'extWarrantyPayableAmountMaterial') return totals.extWarrantyPayableAmountMaterial;
      if (key === 'extWarrantyPayableAmountLabor') return totals.extWarrantyPayableAmountLabor;
      return '';
    });

    const aoa: unknown[][] = [
      [...INSTALLATION_WARRANTY_HEADERS],
      ...filteredRecords.map((r, idx) => recordToExportRow(r, idx)),
      totalRow
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = INSTALLATION_WARRANTY_HEADERS.map((h) => ({ wch: Math.max(14, Math.min(34, h.length + 3)) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Installation & Warranty');
    XLSX.writeFile(wb, `Installation_and_Warranty_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleExportCSV = () => {
    const rowsForCsv = filteredRecords.map((r, idx) => {
      const obj: Record<string, unknown> = {};
      INSTALLATION_WARRANTY_HEADERS.forEach((header, hIdx) => {
        const key = POSITIONAL_KEYS[hIdx];
        if (key === 'sn') obj[header] = r.sn || idx + 1;
        else {
          const val = r[key];
          obj[header] = val === null || val === undefined ? '' : val;
        }
      });
      return obj;
    });
    downloadCSV(`Installation_and_Warranty_${new Date().toISOString().split('T')[0]}.csv`, rowsForCsv);
  };

  const openAddModal = () => {
    setEditingRecord(null);
    setFormState({
      ...EMPTY_FORM_STATE,
      sn: String(records.length + 1)
    });
    setIsFormOpen(true);
  };

  const openEditModal = (rec: InstallationWarrantyRecord) => {
    setEditingRecord(rec);
    const nextState: Record<FieldKey, string> = { ...EMPTY_FORM_STATE };
    POSITIONAL_KEYS.forEach((key) => {
      const val = rec[key];
      nextState[key] = val === null || val === undefined ? '' : String(val);
    });
    setFormState(nextState);
    setIsFormOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const out: Record<string, any> = {
      id: editingRecord?.id || `iw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uploadedAt: editingRecord?.uploadedAt || new Date().toISOString(),
      sourceFile: editingRecord?.sourceFile || 'Manual Entry'
    };

    POSITIONAL_KEYS.forEach((key) => {
      if (NUMERIC_FIELDS.has(key)) {
        out[key] = parseNullableNumber(formState[key]);
      } else {
        out[key] = formState[key].trim();
      }
    });

    if (!out.sn) out.sn = editingRecord?.sn || records.length + 1;
    if (out.totalPrice === null && out.poQuantity !== null && out.unitPrice !== null) {
      out.totalPrice = out.poQuantity * out.unitPrice;
    }

    if (editingRecord) {
      onUpdateRecord?.(out as InstallationWarrantyRecord);
    } else {
      onAddRecord?.(out as InstallationWarrantyRecord);
    }
    setIsFormOpen(false);
    setEditingRecord(null);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedRegion('all');
    setSelectedStatus('all');
    setSelectedPaymentFilter('all');
  };

  const formatCellDisplay = (rec: InstallationWarrantyRecord, key: FieldKey, idx: number): string => {
    if (key === 'sn') return String(rec.sn || idx + 1);
    const val = rec[key];
    if (val === null || val === undefined || val === '') return '-';
    if (NUMERIC_FIELDS.has(key) && typeof val === 'number') {
      return formatNumber(val);
    }
    return String(val);
  };

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-purple-700 shrink-0">
            <Wrench className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black text-slate-900 tracking-tight">
                Installation and Warranty Management
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 font-mono">
                {records.length} {records.length === 1 ? 'Record' : 'Records'} • 52 Columns
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              End-to-end tracking across PO, Inbound, Warranty Periods, Turnkey & Site Readiness, Installation Timeline, Costs, L/C, and Payable Settlement.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              setIsUploadModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Excel / CSV</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-amber-700" />
            <span>Download Template</span>
          </button>

          {records.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>Export Excel</span>
              </button>
              <button
                type="button"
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
              type="button"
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
                  type="button"
                  onClick={() => {
                    onClearRecords();
                    setConfirmClearAll(false);
                  }}
                  className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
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

      {/* 3 Sub-View Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 border border-slate-200 p-1.5 rounded-2xl shadow-xs">
        <button
          type="button"
          onClick={() => onSelectSubTab?.('installation-performance')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeMode === 'performance'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Installation Performance</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-white/85 text-purple-800 font-bold">
            {totals.completionRate}%
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectSubTab?.('installation-status-record')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeMode === 'status-record'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <FileCheck2 className="w-4 h-4" />
          <span>Installation & Warranty Record</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-white/85 text-emerald-800 font-bold">
            {formatNumber(totals.installedQty)} / {formatNumber(totals.hfQty)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectSubTab?.('installation-payment-status')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeMode === 'payment-status'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <CircleDollarSign className="w-4 h-4" />
          <span>LC & Payment Settlement</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-white/85 text-amber-800 font-bold">
            {formatCurrency(totals.totalPayables)}
          </span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">Total Price (PO Value)</div>
            <div className="text-xl font-black text-slate-900 mt-0.5 font-mono">{formatCurrency(totals.totalPrice)}</div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              PO Qty: {formatNumber(totals.poQty)} • HF Qty: {formatNumber(totals.hfQty)}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-200 text-purple-600">
            <Hospital className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">Installed Quantity</div>
            <div className="text-xl font-black text-emerald-600 mt-0.5 font-mono">
              {formatNumber(totals.installedQty)} / {formatNumber(totals.hfQty)}
            </div>
            <div className="text-[10px] text-emerald-700 mt-0.5">
              {totals.installedLines} of {filteredRecords.length} line(s) active/installed
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">LC Remaining</div>
            <div className="text-xl font-black text-cyan-700 mt-0.5 font-mono">{formatCurrency(totals.lcRemaining)}</div>
            <div className="text-[10px] text-cyan-700/80 mt-0.5">Payable (LC): {formatCurrency(totals.payableAmountLc)}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-600">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">Total Payable Breakdown</div>
            <div className="text-xl font-black text-amber-600 mt-0.5 font-mono">{formatCurrency(totals.totalPayables)}</div>
            <div className="text-[10px] text-amber-700 mt-0.5">
              Inst: {formatCurrency(totals.installationPayableAmount)} • Turnkey: {formatCurrency(totals.turnkeyWorksPayableAmount)}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-600">
            <CircleDollarSign className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Charts for Performance Mode when records exist */}
      {activeMode === 'performance' && filteredRecords.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Regional HF Quantity vs Installed Quantity
                </h3>
                <p className="text-[11px] text-slate-500">Installation coverage across health facilities by region</p>
              </div>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regionalChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.8} />
                  <XAxis dataKey="region" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '0.75rem', fontSize: '11px' }} />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <Bar dataKey="hfQty" name="HF Quantity" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="installedQty" name="Installed Quantity" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-1">
                Installation Status Breakdown
              </h3>
              <div className="h-40 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusDistributionPie} cx="50%" cy="50%" innerRadius={35} outerRadius={62} paddingAngle={3} dataKey="value">
                      {statusDistributionPie.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '0.75rem', fontSize: '11px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="space-y-1 pt-2 border-t border-slate-100 max-h-24 overflow-y-auto">
              {statusDistributionPie.map((entry, idx) => (
                <div key={idx} className="flex items-center justify-between text-[10px]">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                    <span className="text-slate-600 truncate max-w-[160px]">{entry.name}</span>
                  </div>
                  <span className="font-mono font-bold text-slate-900">{entry.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-2.5 shadow-xs">
        <div className="relative flex-1 min-w-[230px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search PO, Inbound No., Material Code, Description, Model, Supplier, Local Agent, Health Facility, L/C No..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-hidden focus:bg-white focus:border-purple-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 text-xs text-slate-500 font-semibold">
            <Filter className="w-3.5 h-3.5" />
            <span>Filter:</span>
          </div>

          <select
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            className="bg-slate-50 border border-slate-300 text-xs text-slate-800 rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:border-purple-500 cursor-pointer"
          >
            <option value="all">All Regions</option>
            {uniqueRegions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="bg-slate-50 border border-slate-300 text-xs text-slate-800 rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:border-purple-500 cursor-pointer"
          >
            <option value="all">All Installation Statuses</option>
            {uniqueInstallationStatuses.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={selectedPaymentFilter}
            onChange={(e) => setSelectedPaymentFilter(e.target.value)}
            className="bg-slate-50 border border-slate-300 text-xs text-slate-800 rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:border-purple-500 cursor-pointer"
          >
            <option value="all">Payment Settlement: All</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>

          {(searchQuery || selectedRegion !== 'all' || selectedStatus !== 'all' || selectedPaymentFilter !== 'all') && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Exact 52-Column Installation & Warranty Table */}
      <div className="bg-white border border-slate-300 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto max-h-[68vh]">
          <table className="w-full text-left text-[11px] border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-100 text-slate-900 border-b border-slate-300">
              <tr>
                {INSTALLATION_WARRANTY_HEADERS.map((header, idx) => (
                  <th
                    key={header}
                    className={`p-2.5 font-bold border-r border-slate-300 whitespace-nowrap ${
                      idx === 0 ? 'text-center' : NUMERIC_FIELDS.has(POSITIONAL_KEYS[idx]) ? 'text-right' : 'text-left'
                    }`}
                  >
                    {header}
                  </th>
                ))}
                <th className="p-2.5 font-bold text-center whitespace-nowrap">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={INSTALLATION_WARRANTY_HEADERS.length + 1} className="p-10 text-center">
                    <div className="max-w-lg mx-auto space-y-3">
                      <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
                      <div className="text-sm font-bold text-slate-800">
                        {records.length === 0
                          ? 'No Installation & Warranty Records Yet'
                          : 'No Records Match Your Filters'}
                      </div>
                      <p className="text-xs text-slate-500">
                        {records.length === 0
                          ? 'Upload your 52-column Excel/CSV sheet, download the exact template, or add a row manually.'
                          : 'Adjust or reset your search and filter selections to view records.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        {records.length === 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setIsUploadModalOpen(true)}
                              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload Excel / CSV</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleDownloadTemplate}
                              className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              <span>Download 52-Col Template</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={openAddModal}
                                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Row</span>
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec, rowIdx) => (
                  <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                    {POSITIONAL_KEYS.map((key, colIdx) => {
                      const isNumeric = NUMERIC_FIELDS.has(key);
                      const displayVal = formatCellDisplay(rec, key, rowIdx);
                      return (
                        <td
                          key={key}
                          className={`p-2.5 border-r border-slate-200 whitespace-nowrap ${
                            colIdx === 0
                              ? 'text-center font-mono font-bold text-slate-500'
                              : isNumeric
                              ? 'text-right font-mono font-semibold text-slate-900'
                              : key === 'materialCode' || key === 'po' || key === 'inboundNo' || key === 'lcNo'
                              ? 'font-mono font-semibold text-indigo-700'
                              : key === 'materialDescription' || key === 'healthFacilityName'
                              ? 'font-semibold text-slate-900 max-w-[260px] truncate'
                              : 'text-slate-700'
                          }`}
                          title={displayVal !== '-' ? displayVal : undefined}
                        >
                          {key === 'installationStatus' && displayVal !== '-' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                              {displayVal}
                            </span>
                          ) : key === 'status' && displayVal !== '-' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {displayVal}
                            </span>
                          ) : (
                            displayVal
                          )}
                        </td>
                      );
                    })}
                    <td className="p-2.5 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(rec)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-purple-100 text-slate-700 hover:text-purple-800 transition cursor-pointer"
                          title="Inspect Full Dossier"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 transition cursor-pointer"
                              title="Edit Row"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRecord?.(rec.id)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-rose-700 transition cursor-pointer"
                              title="Delete Row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {filteredRecords.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-slate-900">
                  {POSITIONAL_KEYS.map((key, idx) => {
                    if (idx === 0) return <td key={key} className="p-2.5 border-r border-slate-300 text-center">Σ</td>;
                    if (key === 'po') return <td key={key} className="p-2.5 border-r border-slate-300">TOTAL</td>;
                    if (key === 'materialDescription') {
                      return (
                        <td key={key} className="p-2.5 border-r border-slate-300">
                          {filteredRecords.length} Line Item(s)
                        </td>
                      );
                    }
                    if (key === 'poQuantity') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.poQty)}</td>;
                    if (key === 'hfQuantity') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.hfQty)}</td>;
                    if (key === 'installedQuantity') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono text-emerald-700">{formatNumber(totals.installedQty)}</td>;
                    if (key === 'totalPrice') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono text-emerald-800">{formatNumber(totals.totalPrice)}</td>;
                    if (key === 'unitSparePartCost') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.unitSparePartCost)}</td>;
                    if (key === 'unitLaborCost') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.unitLaborCost)}</td>;
                    if (key === 'unitTurnkeyCost') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.unitTurnkeyCost)}</td>;
                    if (key === 'installationCost') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.installationCost)}</td>;
                    if (key === 'trainingCost') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.trainingCost)}</td>;
                    if (key === 'lcRemaining') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.lcRemaining)}</td>;
                    if (key === 'payableAmountLc') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.payableAmountLc)}</td>;
                    if (key === 'installationPayableAmount') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.installationPayableAmount)}</td>;
                    if (key === 'turnkeyWorksPayableAmount') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.turnkeyWorksPayableAmount)}</td>;
                    if (key === 'trainingPayableAmountSparePart') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.trainingPayableAmountSparePart)}</td>;
                    if (key === 'extWarrantyPayableAmountMaterial') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.extWarrantyPayableAmountMaterial)}</td>;
                    if (key === 'extWarrantyPayableAmountLabor') return <td key={key} className="p-2.5 border-r border-slate-300 text-right font-mono">{formatNumber(totals.extWarrantyPayableAmountLabor)}</td>;
                    return <td key={key} className="p-2.5 border-r border-slate-300" />;
                  })}
                  <td className="p-2.5" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Upload / Paste Modal */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-extrabold text-slate-900">Upload Installation & Warranty Data</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setUploadTab('file')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    uploadTab === 'file' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Excel / CSV File
                </button>
                <button
                  type="button"
                  onClick={() => setUploadTab('paste')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    uploadTab === 'paste' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Paste from Excel
                </button>
              </div>

              <div className="flex items-center gap-4 text-xs">
                <span className="font-bold text-slate-700">Import Mode:</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" checked={uploadMode === 'replace'} onChange={() => setUploadMode('replace')} />
                  <span>Replace existing</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" checked={uploadMode === 'append'} onChange={() => setUploadMode('append')} />
                  <span>Append to existing</span>
                </label>
              </div>

              {uploadError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {uploadTab === 'file' ? (
                <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center space-y-3 bg-slate-50">
                  <FileSpreadsheet className="w-9 h-9 text-indigo-600 mx-auto" />
                  <div className="text-xs text-slate-700 font-medium">
                    Select an <span className="font-bold">.xlsx</span>, <span className="font-bold">.xls</span>, or{' '}
                    <span className="font-bold">.csv</span> file with the 52 Installation & Warranty columns.
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileUpload}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 cursor-pointer"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <textarea
                    rows={7}
                    value={rawPasteText}
                    onChange={(e) => setRawPasteText(e.target.value)}
                    placeholder="Copy rows directly from Excel (all 52 columns) and paste here..."
                    className="w-full p-3 border border-slate-300 rounded-xl text-xs font-mono focus:outline-hidden focus:border-indigo-500"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handlePasteImport}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Import Pasted Rows</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit 52-Column Row Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-extrabold text-slate-900">
                {editingRecord ? 'Edit Installation & Warranty Row (52 Fields)' : 'Add Installation & Warranty Row (52 Fields)'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {INSTALLATION_WARRANTY_HEADERS.map((label, idx) => {
                  const key = POSITIONAL_KEYS[idx];
                  const isNumeric = NUMERIC_FIELDS.has(key);
                  return (
                    <div key={key} className={key === 'materialDescription' || key === 'remark' ? 'sm:col-span-2' : ''}>
                      <label className="block font-bold text-slate-700 mb-1 truncate" title={label}>
                        {label}
                      </label>
                      <input
                        type={isNumeric ? 'number' : 'text'}
                        step={isNumeric ? 'any' : undefined}
                        value={formState[key]}
                        onChange={(e) => setFormState({ ...formState, [key]: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg focus:outline-hidden focus:border-purple-500"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 sticky bottom-0 bg-white">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold cursor-pointer"
                >
                  {editingRecord ? 'Save Changes' : 'Add Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Full 52-Column Dossier Modal */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-5 space-y-4 text-slate-900">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-purple-50 text-purple-700 border border-purple-200">
                    PO: {selectedRecord.po || '-'}
                  </span>
                  <span className="text-xs font-bold text-slate-900">{selectedRecord.healthFacilityName || '-'}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 mt-1">{selectedRecord.materialDescription || '-'}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {INSTALLATION_WARRANTY_HEADERS.map((label, idx) => {
                const key = POSITIONAL_KEYS[idx];
                const rawVal = selectedRecord[key];
                const valStr =
                  rawVal === null || rawVal === undefined || rawVal === ''
                    ? '-'
                    : NUMERIC_FIELDS.has(key) && typeof rawVal === 'number'
                    ? formatNumber(rawVal)
                    : String(rawVal);
                return (
                  <div key={key} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-500 block">{label}</span>
                    <span className="font-semibold text-slate-900 break-words">{valStr}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
