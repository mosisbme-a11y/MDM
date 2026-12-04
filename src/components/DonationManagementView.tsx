import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Package,
  Users,
  BarChart2,
  PackageCheck,
  Search,
  Filter,
  Download,
  Upload,
  Plus,
  Edit3,
  Trash2,
  Eye,
  X,
  Building2,
  Globe,
  FileSpreadsheet,
  RotateCcw
} from 'lucide-react';
import { MedicalDeviceItem, DonationReceivingRecord } from '../types';
import { formatCurrency, formatNumber, downloadCSV } from '../utils/formatters';
import { DonationReceivingUploadModal } from './DonationReceivingUploadModal';

interface DonationManagementViewProps {
  currentSubTab?: string;
  onSelectSubTab?: (subTab: any) => void;
  items?: MedicalDeviceItem[];
  onSelectItem?: (item: MedicalDeviceItem) => void;
  records?: DonationReceivingRecord[];
  onUploadRecords?: (records: DonationReceivingRecord[], mode: 'append' | 'replace', fileName?: string) => void;
  onClearRecords?: () => void;
  onAddRecord?: (record: DonationReceivingRecord) => void;
  onUpdateRecord?: (record: DonationReceivingRecord) => void;
  onDeleteRecord?: (id: string) => void;
  isAdmin?: boolean;
}

const HEADER_EXPORT = [
  'S/N',
  'Date Received',
  'Item Description',
  'Manufacturer',
  'Quantity',
  'Unit Price',
  'Total Price',
  'Receiving Organization',
  'Donor Organization',
  'Accessories / Manual Included?'
];

interface DonationFormState {
  sn: string;
  dateReceived: string;
  itemDescription: string;
  manufacturer: string;
  quantity: string;
  unitPrice: string;
  totalPrice: string;
  receivingOrganization: string;
  donorOrganization: string;
  accessoriesManualIncluded: string;
}

const EMPTY_FORM: DonationFormState = {
  sn: '',
  dateReceived: '',
  itemDescription: '',
  manufacturer: '',
  quantity: '1',
  unitPrice: '0',
  totalPrice: '0',
  receivingOrganization: '',
  donorOrganization: '',
  accessoriesManualIncluded: 'Yes'
};

export const DonationManagementView: React.FC<DonationManagementViewProps> = ({
  currentSubTab = 'donation-receiving-status',
  onSelectSubTab,
  records = [],
  onUploadRecords,
  onClearRecords,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  isAdmin = true
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [donorFilter, setDonorFilter] = useState('all');
  const [receivingOrgFilter, setReceivingOrgFilter] = useState('all');
  const [accessoriesFilter, setAccessoriesFilter] = useState('all');

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DonationReceivingRecord | null>(null);
  const [formState, setFormState] = useState<DonationFormState>(EMPTY_FORM);
  const [inspectRecord, setInspectRecord] = useState<DonationReceivingRecord | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const activeTab = currentSubTab || 'donation-receiving-status';

  const uniqueDonors = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => {
      if (r.donorOrganization?.trim()) s.add(r.donorOrganization.trim());
    });
    return Array.from(s).sort();
  }, [records]);

  const uniqueReceivingOrgs = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => {
      if (r.receivingOrganization?.trim()) s.add(r.receivingOrganization.trim());
    });
    return Array.from(s).sort();
  }, [records]);

  const uniqueAccessoriesOptions = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => {
      if (r.accessoriesManualIncluded?.trim()) s.add(r.accessoriesManualIncluded.trim());
    });
    return Array.from(s).sort();
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records.filter(rec => {
      if (donorFilter !== 'all' && (rec.donorOrganization || '').trim() !== donorFilter) {
        return false;
      }
      if (receivingOrgFilter !== 'all' && (rec.receivingOrganization || '').trim() !== receivingOrgFilter) {
        return false;
      }
      if (accessoriesFilter !== 'all' && (rec.accessoriesManualIncluded || '').trim() !== accessoriesFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(rec.sn ?? '').toLowerCase().includes(q) ||
        (rec.dateReceived || '').toLowerCase().includes(q) ||
        (rec.itemDescription || '').toLowerCase().includes(q) ||
        (rec.manufacturer || '').toLowerCase().includes(q) ||
        (rec.receivingOrganization || '').toLowerCase().includes(q) ||
        (rec.donorOrganization || '').toLowerCase().includes(q) ||
        (rec.accessoriesManualIncluded || '').toLowerCase().includes(q)
      );
    });
  }, [records, searchTerm, donorFilter, receivingOrgFilter, accessoriesFilter]);

  const totals = useMemo(() => {
    let quantity = 0;
    let totalValuation = 0;
    let accessoriesYesCount = 0;
    filteredRecords.forEach(r => {
      quantity += Number(r.quantity) || 0;
      totalValuation += Number(r.totalPrice) || ((Number(r.quantity) || 0) * (Number(r.unitPrice) || 0));
      if (/^yes\b/i.test((r.accessoriesManualIncluded || '').trim())) {
        accessoriesYesCount += 1;
      }
    });
    return {
      quantity,
      totalValuation,
      accessoriesYesCount,
      compliancePct: filteredRecords.length > 0 ? Math.round((accessoriesYesCount / filteredRecords.length) * 100) : 0
    };
  }, [filteredRecords]);

  // Derived Donor & Receiving Body summaries strictly from real uploaded records
  const donorBodySummary = useMemo(() => {
    const map = new Map<string, {
      key: string;
      donorOrganization: string;
      receivingOrganizations: Set<string>;
      itemLines: number;
      totalQuantity: number;
      totalValuation: number;
      latestDate: string;
    }>();

    records.forEach(r => {
      const donor = (r.donorOrganization || '').trim() || 'Unspecified Donor';
      const recv = (r.receivingOrganization || '').trim() || 'Unspecified Organization';
      const existing = map.get(donor) || {
        key: donor,
        donorOrganization: donor,
        receivingOrganizations: new Set<string>(),
        itemLines: 0,
        totalQuantity: 0,
        totalValuation: 0,
        latestDate: r.dateReceived || ''
      };
      existing.receivingOrganizations.add(recv);
      existing.itemLines += 1;
      existing.totalQuantity += Number(r.quantity) || 0;
      existing.totalValuation += Number(r.totalPrice) || ((Number(r.quantity) || 0) * (Number(r.unitPrice) || 0));
      if (r.dateReceived && r.dateReceived > existing.latestDate) {
        existing.latestDate = r.dateReceived;
      }
      map.set(donor, existing);
    });

    return Array.from(map.values()).sort((a, b) => b.totalValuation - a.totalValuation || b.totalQuantity - a.totalQuantity);
  }, [records]);

  const totalAllValuation = useMemo(
    () => records.reduce((s, r) => s + (Number(r.totalPrice) || ((Number(r.quantity) || 0) * (Number(r.unitPrice) || 0))), 0),
    [records]
  );

  const totalAllQty = useMemo(
    () => records.reduce((s, r) => s + (Number(r.quantity) || 0), 0),
    [records]
  );

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    donorFilter !== 'all' ||
    receivingOrgFilter !== 'all' ||
    accessoriesFilter !== 'all';

  const resetFilters = () => {
    setSearchTerm('');
    setDonorFilter('all');
    setReceivingOrgFilter('all');
    setAccessoriesFilter('all');
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      [1, '2026-03-15', 'Patient Monitor, Multi-Parameter', 'Mindray', 10, 125000, 1250000, 'Federal Ministry of Health / EPSS', 'WHO Ethiopia', 'Yes'],
      [2, '2026-03-22', 'Ultrasound System, Portable', 'GE Healthcare', 4, 480000, 1920000, 'St. Peter Specialized Hospital', 'UNICEF', 'Yes']
    ];
    const ws = XLSX.utils.aoa_to_sheet([HEADER_EXPORT, ...sampleRows]);
    ws['!cols'] = [
      { wch: 7 }, { wch: 15 }, { wch: 32 }, { wch: 18 }, { wch: 11 },
      { wch: 14 }, { wch: 16 }, { wch: 28 }, { wch: 24 }, { wch: 26 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Donation Receiving');
    XLSX.writeFile(wb, 'EPSS_Donation_Receiving_Template.xlsx');
  };

  const handleExportExcel = () => {
    const dataRows = filteredRecords.map((r, idx) => [
      r.sn !== '' && r.sn !== undefined ? r.sn : idx + 1,
      r.dateReceived,
      r.itemDescription,
      r.manufacturer,
      r.quantity,
      r.unitPrice,
      r.totalPrice,
      r.receivingOrganization,
      r.donorOrganization,
      r.accessoriesManualIncluded
    ]);
    const ws = XLSX.utils.aoa_to_sheet([HEADER_EXPORT, ...dataRows]);
    ws['!cols'] = [
      { wch: 7 }, { wch: 15 }, { wch: 32 }, { wch: 18 }, { wch: 11 },
      { wch: 14 }, { wch: 16 }, { wch: 28 }, { wch: 24 }, { wch: 26 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Donation Receiving');
    XLSX.writeFile(wb, `EPSS_Donation_Receiving_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleExportCSV = () => {
    const csvRows = filteredRecords.map((r, idx) => ({
      'S/N': r.sn !== '' && r.sn !== undefined ? r.sn : idx + 1,
      'Date Received': r.dateReceived,
      'Item Description': r.itemDescription,
      'Manufacturer': r.manufacturer,
      'Quantity': r.quantity,
      'Unit Price': r.unitPrice,
      'Total Price': r.totalPrice,
      'Receiving Organization': r.receivingOrganization,
      'Donor Organization': r.donorOrganization,
      'Accessories / Manual Included?': r.accessoriesManualIncluded
    }));
    downloadCSV(`EPSS_Donation_Receiving_${new Date().toISOString().split('T')[0]}.csv`, csvRows);
  };

  const openAddModal = () => {
    setEditingRecord(null);
    setFormState({
      ...EMPTY_FORM,
      sn: String(records.length + 1),
      dateReceived: new Date().toISOString().split('T')[0]
    });
    setIsAddEditOpen(true);
  };

  const openEditModal = (rec: DonationReceivingRecord) => {
    setEditingRecord(rec);
    setFormState({
      sn: String(rec.sn ?? ''),
      dateReceived: rec.dateReceived || '',
      itemDescription: rec.itemDescription || '',
      manufacturer: rec.manufacturer || '',
      quantity: String(rec.quantity ?? 0),
      unitPrice: String(rec.unitPrice ?? 0),
      totalPrice: String(rec.totalPrice ?? 0),
      receivingOrganization: rec.receivingOrganization || '',
      donorOrganization: rec.donorOrganization || '',
      accessoriesManualIncluded: rec.accessoriesManualIncluded || 'Yes'
    });
    setIsAddEditOpen(true);
  };

  const updateQtyOrPrice = (field: 'quantity' | 'unitPrice', value: string) => {
    setFormState(prev => {
      const nextQty = field === 'quantity' ? Number(value) || 0 : Number(prev.quantity) || 0;
      const nextUnit = field === 'unitPrice' ? Number(value) || 0 : Number(prev.unitPrice) || 0;
      return {
        ...prev,
        [field]: value,
        totalPrice: String(nextQty * nextUnit)
      };
    });
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const quantity = Number(formState.quantity) || 0;
    const unitPrice = Number(formState.unitPrice) || 0;
    const parsedTotal = Number(formState.totalPrice);
    const totalPrice = Number.isFinite(parsedTotal) && formState.totalPrice.trim() !== '' ? parsedTotal : quantity * unitPrice;

    if (editingRecord) {
      onUpdateRecord?.({
        ...editingRecord,
        sn: formState.sn.trim() || editingRecord.sn,
        dateReceived: formState.dateReceived.trim(),
        itemDescription: formState.itemDescription.trim(),
        manufacturer: formState.manufacturer.trim(),
        quantity,
        unitPrice,
        totalPrice,
        receivingOrganization: formState.receivingOrganization.trim(),
        donorOrganization: formState.donorOrganization.trim(),
        accessoriesManualIncluded: formState.accessoriesManualIncluded.trim()
      });
    } else {
      onAddRecord?.({
        id: `don-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sn: formState.sn.trim() || records.length + 1,
        dateReceived: formState.dateReceived.trim(),
        itemDescription: formState.itemDescription.trim(),
        manufacturer: formState.manufacturer.trim(),
        quantity,
        unitPrice,
        totalPrice,
        receivingOrganization: formState.receivingOrganization.trim(),
        donorOrganization: formState.donorOrganization.trim(),
        accessoriesManualIncluded: formState.accessoriesManualIncluded.trim(),
        uploadedAt: new Date().toISOString(),
        sourceFile: 'Manual Entry'
      });
    }
    setIsAddEditOpen(false);
    setEditingRecord(null);
  };

  return (
    <div className="space-y-4 pb-12">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl p-5 text-slate-900 shadow-xs border border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 shrink-0">
              <Package className="w-7 h-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[11px] font-bold border border-emerald-200">
                  Donation MD Management
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-200 font-mono">
                  {formatNumber(records.length)} {records.length === 1 ? 'Record' : 'Records'}
                </span>
              </div>
              <h2 className="text-xl font-black tracking-tight text-slate-900">
                Donated Medical Devices &amp; Consumables Operations
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 shrink-0">
            <div className="bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200 text-left">
              <span className="text-[10px] text-slate-500 block font-bold uppercase tracking-wider">Total Valuation</span>
              <span className="text-base font-black text-emerald-700 font-mono tabular-nums">
                {formatCurrency(totalAllValuation)}
              </span>
            </div>
            <div className="bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200 text-left">
              <span className="text-[10px] text-slate-500 block font-bold uppercase tracking-wider">Total Units</span>
              <span className="text-base font-black text-slate-900 font-mono tabular-nums">
                {formatNumber(totalAllQty)}
              </span>
            </div>
            <div className="bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200 text-left">
              <span className="text-[10px] text-slate-500 block font-bold uppercase tracking-wider">Donor Partners</span>
              <span className="text-base font-black text-sky-700 font-mono tabular-nums">
                {formatNumber(donorBodySummary.length)}
              </span>
            </div>
          </div>
        </div>

        {/* Sub-Tabs Switcher Bar */}
        <div className="flex flex-wrap items-center gap-2 mt-4 pt-3.5 border-t border-slate-200">
          <button
            type="button"
            onClick={() => onSelectSubTab?.('donation-receiving-status')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'donation-receiving-status'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200/80'
            }`}
          >
            <PackageCheck className={`w-4 h-4 ${activeTab === 'donation-receiving-status' ? 'text-white' : 'text-emerald-600'}`} />
            <span>Receiving Status</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSubTab?.('donation-donor-body')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'donation-donor-body'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200/80'
            }`}
          >
            <Users className={`w-4 h-4 ${activeTab === 'donation-donor-body' ? 'text-white' : 'text-blue-600'}`} />
            <span>Donor and received body</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSubTab?.('donation-analysis')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'donation-analysis'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200/80'
            }`}
          >
            <BarChart2 className={`w-4 h-4 ${activeTab === 'donation-analysis' ? 'text-white' : 'text-purple-600'}`} />
            <span>Donation Analysis</span>
          </button>
        </div>
      </div>

      {/* TAB 1: RECEIVING STATUS (Exact 10-Column Square Format + Actions) */}
      {activeTab === 'donation-receiving-status' && (
        <div className="space-y-3">
          {/* Toolbar: Search, Dropdown Filters & Data Actions */}
          <div className="bg-white border border-slate-300 p-3 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[210px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search item, manufacturer, donor, receiving org, date..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-hidden focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold whitespace-nowrap shrink-0">
                <Filter className="w-3.5 h-3.5" />
                <span>Filters:</span>
              </div>

              <select
                aria-label="Filter by Receiving Organization"
                value={receivingOrgFilter}
                onChange={(e) => setReceivingOrgFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-emerald-600 max-w-[200px]"
              >
                <option value="all">Receiving Org: All</option>
                {uniqueReceivingOrgs.map(org => (
                  <option key={org} value={org}>{org}</option>
                ))}
              </select>

              <select
                aria-label="Filter by Donor Organization"
                value={donorFilter}
                onChange={(e) => setDonorFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-emerald-600 max-w-[200px]"
              >
                <option value="all">Donor Org: All</option>
                {uniqueDonors.map(donor => (
                  <option key={donor} value={donor}>{donor}</option>
                ))}
              </select>

              <select
                aria-label="Filter by Accessories or Manual Included"
                value={accessoriesFilter}
                onChange={(e) => setAccessoriesFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-emerald-600 max-w-[190px]"
              >
                <option value="all">Accessories / Manual: All</option>
                {uniqueAccessoriesOptions.map(val => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Record</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsUploadModalOpen(true)}
                    className="px-3 py-1.5 bg-[#0b6fb8] hover:bg-[#095d9b] text-white border border-[#08538a] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Excel / CSV</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-amber-700" />
                <span>Template</span>
              </button>

              {records.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600" />
                    <span>CSV</span>
                  </button>
                </>
              )}

              {isAdmin && records.length > 0 && onClearRecords && (
                confirmClearAll ? (
                  <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-300 px-2 py-1">
                    <span className="text-[11px] font-bold text-rose-800 whitespace-nowrap">Clear {records.length}?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onClearRecords();
                        setConfirmClearAll(false);
                      }}
                      className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="px-2 py-0.5 bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-xs font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* Exact 10-Column Square Grid Table */}
          <div className="bg-white border border-slate-300 rounded-none overflow-hidden shadow-sm">
            <div className="overflow-x-auto max-h-[680px] bg-white">
              <table className="w-full text-left text-xs text-slate-800 border-collapse border border-slate-300">
                <thead className="bg-slate-100 text-slate-900 border-b-2 border-slate-300 text-[11px] font-extrabold tracking-wide sticky top-0 z-10 select-none">
                  <tr>
                    <th className="py-2.5 px-3 text-center w-14 border-r border-slate-300 whitespace-nowrap">S/N</th>
                    <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Date Received</th>
                    <th className="py-2.5 px-3 border-r border-slate-300 min-w-[220px]">Item Description</th>
                    <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Manufacturer</th>
                    <th className="py-2.5 px-3 text-right border-r border-slate-300 whitespace-nowrap">Quantity</th>
                    <th className="py-2.5 px-3 text-right border-r border-slate-300 whitespace-nowrap">Unit Price</th>
                    <th className="py-2.5 px-3 text-right border-r border-slate-300 whitespace-nowrap">Total Price</th>
                    <th className="py-2.5 px-3 border-r border-slate-300 min-w-[180px]">Receiving Organization</th>
                    <th className="py-2.5 px-3 border-r border-slate-300 min-w-[170px]">Donor Organization</th>
                    <th className="py-2.5 px-3 text-center border-r border-slate-300 min-w-[180px]">Accessories / Manual Included?</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap bg-slate-100">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-800 text-[11px]">
                  {records.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 px-6 text-center bg-slate-50/70 border-b border-slate-200">
                        <div className="max-w-md mx-auto space-y-3">
                          <div className="w-11 h-11 bg-emerald-100 border border-emerald-300 text-emerald-800 flex items-center justify-center mx-auto">
                            <FileSpreadsheet className="w-5 h-5" />
                          </div>
                          <h3 className="text-sm font-extrabold text-slate-900">
                            No Donation Receiving Records Yet
                          </h3>
                          <p className="text-xs text-slate-500 leading-relaxed">
                            Upload your 10-column Donation Receiving spreadsheet (S/N, Date Received, Item Description, Manufacturer, Quantity, Unit Price, Total Price, Receiving Organization, Donor Organization, Accessories / Manual Included?) or add records directly.
                          </p>
                          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setIsUploadModalOpen(true)}
                                  className="px-3.5 py-2 bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>Upload Excel / CSV</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={openAddModal}
                                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add First Record</span>
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={handleDownloadTemplate}
                              className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
                      <td colSpan={11} className="py-10 text-center text-slate-500 border-b border-slate-200">
                        No donation receiving records match the active search or filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((rec, idx) => {
                      const rowTotal = Number(rec.totalPrice) || ((Number(rec.quantity) || 0) * (Number(rec.unitPrice) || 0));
                      const accVal = (rec.accessoriesManualIncluded || '').trim();
                      const isAccYes = /^yes\b/i.test(accVal);
                      const isAccNo = /^no\b/i.test(accVal);

                      return (
                        <tr key={rec.id} className="even:bg-slate-50/70 hover:bg-emerald-50/40 transition-colors">
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-700 border-r border-b border-slate-200 bg-slate-50/60 font-semibold">
                            {rec.sn !== '' && rec.sn !== undefined ? rec.sn : idx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-800 border-r border-b border-slate-200 whitespace-nowrap">
                            {rec.dateReceived || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900 border-r border-b border-slate-200">
                            {rec.itemDescription || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-800 border-r border-b border-slate-200 whitespace-nowrap">
                            {rec.manufacturer || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 border-r border-b border-slate-200 whitespace-nowrap">
                            {formatNumber(rec.quantity)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 border-r border-b border-slate-200 whitespace-nowrap">
                            {rec.unitPrice ? formatCurrency(rec.unitPrice) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 border-r border-b border-slate-200 whitespace-nowrap">
                            {rowTotal ? formatCurrency(rowTotal) : '—'}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-800 border-r border-b border-slate-200">
                            {rec.receivingOrganization || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#0b6fb8] border-r border-b border-slate-200">
                            {rec.donorOrganization || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-center border-r border-b border-slate-200 whitespace-nowrap">
                            {accVal ? (
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold border inline-block ${
                                  isAccYes
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : isAccNo
                                    ? 'bg-rose-50 text-rose-800 border-rose-300'
                                    : 'bg-amber-50 text-amber-800 border-amber-300'
                                }`}
                              >
                                {accVal}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-2 px-2.5 text-center border-b border-slate-200 whitespace-nowrap">
                            <div className="inline-flex items-center justify-center gap-1">
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(rec)}
                                    title="Edit Row"
                                    className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={openAddModal}
                                    title="Add New Row"
                                    className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Add</span>
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => setInspectRecord(rec)}
                                title="View Details"
                                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                              </button>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteRecord?.(rec.id)}
                                  title="Delete Row"
                                  className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredRecords.length > 0 && (
                  <tfoot className="bg-slate-100 text-slate-900 font-bold text-[11px] border-t-2 border-slate-300 sticky bottom-0 z-10">
                    <tr>
                      <td className="py-2.5 px-3 text-center border-r border-slate-300 font-mono text-slate-600">&Sigma;</td>
                      <td colSpan={3} className="py-2.5 px-3 border-r border-slate-300 uppercase tracking-wide text-slate-800">
                        Totals ({formatNumber(filteredRecords.length)} {filteredRecords.length === 1 ? 'Item' : 'Items'})
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums border-r border-slate-300 text-slate-900 whitespace-nowrap">
                        {formatNumber(totals.quantity)}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-300" />
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums border-r border-slate-300 text-emerald-700 whitespace-nowrap">
                        {totals.totalValuation ? formatCurrency(totals.totalValuation) : '—'}
                      </td>
                      <td colSpan={2} className="py-2.5 px-3 border-r border-slate-300 text-slate-600">
                        {uniqueDonors.length} Donor(s) · {uniqueReceivingOrgs.length} Receiving Org(s)
                      </td>
                      <td className="py-2.5 px-3 text-center border-r border-slate-300 font-mono text-emerald-700 whitespace-nowrap">
                        {totals.compliancePct}% Complete
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={openAddModal}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Row</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DONOR AND RECEIVED BODY (Derived from real uploaded records) */}
      {activeTab === 'donation-donor-body' && (
        <div className="space-y-4">
          {donorBodySummary.length === 0 ? (
            <div className="bg-white border border-slate-300 p-10 text-center text-slate-500 text-xs">
              Upload or add Donation Receiving records under the Receiving Status tab to view donor and receiving organization summaries.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {donorBodySummary.map((org) => (
                <div key={org.key} className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="p-2 bg-blue-50 border border-blue-200 rounded-lg text-blue-700">
                        <Globe className="w-4 h-4" />
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono">
                        {formatNumber(org.itemLines)} {org.itemLines === 1 ? 'Item' : 'Items'}
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 mb-1">{org.donorOrganization}</h3>
                    <p className="text-xs text-slate-600 mb-3 flex items-start gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>
                        Received by:{' '}
                        <strong className="text-slate-800">
                          {Array.from(org.receivingOrganizations).join(', ')}
                        </strong>
                      </span>
                    </p>
                    <div className="text-xs text-slate-600 space-y-1.5 py-2 border-t border-slate-100">
                      <div className="flex justify-between">
                        <span>Total Units Received:</span>
                        <span className="font-mono font-bold text-slate-900">{formatNumber(org.totalQuantity)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Latest Receipt Date:</span>
                        <span className="font-mono font-semibold text-slate-800">{org.latestDate || '—'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500 font-semibold">Total Valuation:</span>
                    <span className="text-sm font-black font-mono text-emerald-700">{formatCurrency(org.totalValuation)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DONATION ANALYSIS (Derived from real uploaded records) */}
      {activeTab === 'donation-analysis' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-purple-600" />
              <span>Donation Valuation Share by Donor Organization</span>
            </h3>
            {donorBodySummary.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No donation data loaded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {donorBodySummary.map((org) => {
                  const percentage = totalAllValuation > 0 ? Math.round((org.totalValuation / totalAllValuation) * 100) : 0;
                  return (
                    <div key={org.key} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-slate-800">{org.donorOrganization}</span>
                        <span className="font-mono font-semibold text-emerald-700">
                          {formatCurrency(org.totalValuation)} ({percentage}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200">
                        <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${percentage}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-emerald-600" />
              <span>Donation Receiving Performance Summary</span>
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Total Donors</span>
                <span className="text-xl font-black font-mono text-slate-900 mt-1 block">
                  {formatNumber(donorBodySummary.length)}
                </span>
              </div>
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Receiving Organizations</span>
                <span className="text-xl font-black font-mono text-[#0b6fb8] mt-1 block">
                  {formatNumber(uniqueReceivingOrgs.length)}
                </span>
              </div>
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Accessories &amp; Manual Yes</span>
                <span className="text-xl font-black font-mono text-emerald-700 mt-1 block">
                  {totals.compliancePct}%
                </span>
              </div>
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Total Units Donated</span>
                <span className="text-xl font-black font-mono text-amber-700 mt-1 block">
                  {formatNumber(totalAllQty)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {isUploadModalOpen && onUploadRecords && (
        <DonationReceivingUploadModal
          isOpen={isUploadModalOpen}
          onClose={() => setIsUploadModalOpen(false)}
          onUploadRecords={onUploadRecords}
        />
      )}

      {/* Add / Edit Donation Receiving Row Modal */}
      {isAddEditOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveForm}
            className="bg-white border border-slate-300 max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                {editingRecord ? `Edit Donation Receiving Record (#${editingRecord.sn})` : 'Add Donation Receiving Record'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddEditOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">S/N</label>
                <input
                  type="text"
                  value={formState.sn}
                  onChange={e => setFormState({ ...formState, sn: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Date Received</label>
                <input
                  type="date"
                  value={formState.dateReceived}
                  onChange={e => setFormState({ ...formState, dateReceived: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Item Description</label>
                <input
                  type="text"
                  required
                  value={formState.itemDescription}
                  onChange={e => setFormState({ ...formState, itemDescription: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Manufacturer</label>
                <input
                  type="text"
                  value={formState.manufacturer}
                  onChange={e => setFormState({ ...formState, manufacturer: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Accessories / Manual Included?</label>
                <input
                  type="text"
                  list="accessories-manual-options"
                  value={formState.accessoriesManualIncluded}
                  onChange={e => setFormState({ ...formState, accessoriesManualIncluded: e.target.value })}
                  placeholder="Yes / No / Partial"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300"
                />
                <datalist id="accessories-manual-options">
                  <option value="Yes" />
                  <option value="No" />
                  <option value="Partial" />
                </datalist>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Quantity</label>
                <input
                  type="number"
                  step="any"
                  value={formState.quantity}
                  onChange={e => updateQtyOrPrice('quantity', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Unit Price</label>
                <input
                  type="number"
                  step="any"
                  value={formState.unitPrice}
                  onChange={e => updateQtyOrPrice('unitPrice', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Total Price</label>
                <input
                  type="number"
                  step="any"
                  value={formState.totalPrice}
                  onChange={e => setFormState({ ...formState, totalPrice: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-mono font-bold text-emerald-700"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Receiving Organization</label>
                <input
                  type="text"
                  value={formState.receivingOrganization}
                  onChange={e => setFormState({ ...formState, receivingOrganization: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Donor Organization</label>
                <input
                  type="text"
                  value={formState.donorOrganization}
                  onChange={e => setFormState({ ...formState, donorOrganization: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddEditOpen(false)}
                className="px-4 py-2 bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                {editingRecord ? 'Save Changes' : 'Add Record'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Details Modal */}
      {inspectRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 max-w-xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">
                Donation Receiving Dossier (S/N: {inspectRecord.sn})
              </h3>
              <button
                type="button"
                onClick={() => setInspectRecord(null)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 p-3.5 text-xs">
              <div><span className="text-[10px] font-bold text-slate-500 block">DATE RECEIVED</span><span className="font-mono font-bold">{inspectRecord.dateReceived || '—'}</span></div>
              <div><span className="text-[10px] font-bold text-slate-500 block">MANUFACTURER</span><span className="font-semibold">{inspectRecord.manufacturer || '—'}</span></div>
              <div className="col-span-2"><span className="text-[10px] font-bold text-slate-500 block">ITEM DESCRIPTION</span><span className="font-bold text-slate-900">{inspectRecord.itemDescription || '—'}</span></div>
              <div><span className="text-[10px] font-bold text-slate-500 block">QUANTITY</span><span className="font-mono font-bold">{formatNumber(inspectRecord.quantity)}</span></div>
              <div><span className="text-[10px] font-bold text-slate-500 block">UNIT PRICE</span><span className="font-mono">{inspectRecord.unitPrice ? formatCurrency(inspectRecord.unitPrice) : '—'}</span></div>
              <div><span className="text-[10px] font-bold text-slate-500 block">TOTAL PRICE</span><span className="font-mono font-bold text-emerald-700">{inspectRecord.totalPrice ? formatCurrency(inspectRecord.totalPrice) : '—'}</span></div>
              <div><span className="text-[10px] font-bold text-slate-500 block">ACCESSORIES / MANUAL INCLUDED?</span><span className="font-bold">{inspectRecord.accessoriesManualIncluded || '—'}</span></div>
              <div><span className="text-[10px] font-bold text-slate-500 block">RECEIVING ORGANIZATION</span><span className="font-semibold">{inspectRecord.receivingOrganization || '—'}</span></div>
              <div><span className="text-[10px] font-bold text-slate-500 block">DONOR ORGANIZATION</span><span className="font-semibold text-[#0b6fb8]">{inspectRecord.donorOrganization || '—'}</span></div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectRecord;
                    setInspectRecord(null);
                    openEditModal(target);
                  }}
                  className="px-3.5 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
                >
                  Edit Row
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectRecord(null)}
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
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
