import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Clock,
  Upload,
  Download,
  FileSpreadsheet,
  Search,
  Plus,
  Edit3,
  Trash2,
  X,
  AlertTriangle,
  Filter,
  Eye,
  Loader2,
  Paperclip
} from 'lucide-react';
import { AgreementProcurementRecord, AgreementAttachment } from '../types';
import {
  AgreementProcurementHudPanel,
  INITIAL_SOURCE_DATA_MODAL_STATE,
  SourceDataModalState,
  extractRecordYear,
  formatAmountCell,
  getCalculatedDeliveredAmount,
  getCalculatedRemainingAmount,
  isRecordDelivered
} from './AgreementProcurementHudPanel';
import { uploadAgreementDocument, downloadAgreementFile } from '../utils/agreementFileHelper';
import { AgreementPreviewModal } from './AgreementPreviewModal';

interface AgreementProcurementStatusViewProps {
  records: AgreementProcurementRecord[];
  onUploadData?: (records: AgreementProcurementRecord[], mode?: 'append' | 'replace') => void;
  onClearData?: () => void;
  onAddRecord?: (record: AgreementProcurementRecord) => void;
  onUpdateRecord?: (record: AgreementProcurementRecord) => void;
  onDeleteRecord?: (id: string) => void;
  isAdmin?: boolean;
}

const parseNullableNumber = (raw: unknown): number | null => {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const str = String(raw).replace(/,/g, '').replace(/ETB/gi, '').trim();
  if (!str || str === '-') return null;
  const parsed = Number(str);
  return Number.isFinite(parsed) ? parsed : null;
};

export const AgreementProcurementStatusView: React.FC<AgreementProcurementStatusViewProps> = ({
  records,
  onClearData,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  isAdmin = true
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceDataModal, setSourceDataModal] = useState<SourceDataModalState>(
    INITIAL_SOURCE_DATA_MODAL_STATE
  );

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AgreementProcurementRecord | null>(null);
  const [formState, setFormState] = useState({
    agreementYear: '',
    executionDate: '',
    facilityName: '',
    totalContractValue: '',
    advancePayment: '',
    amount: '',
    additionalPayment: '',
    deliveredAmountOverridden: false,
    deliveryDate: '',
    fulfillmentStatus: 'Not Delivered',
    agreementFiles: [] as AgreementAttachment[]
  });
  const [isModalFileUploading, setIsModalFileUploading] = useState(false);
  const [modalUploadError, setModalUploadError] = useState<string | null>(null);
  const [previewContext, setPreviewContext] = useState<{
    file: AgreementAttachment;
    facilityName?: string;
    agreementYear?: string;
  } | null>(null);

  const uniqueYears = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      const y = extractRecordYear(r);
      if (y && y !== 'Unspecified') set.add(y);
    });
    return Array.from(set).sort((a, b) => Number(a) - Number(b));
  }, [records]);

  const uniqueStatuses = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.fulfillmentStatus) set.add(r.fulfillmentStatus.trim());
    });
    return Array.from(set).sort();
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return records.filter((rec) => {
      if (yearFilter !== 'all' && extractRecordYear(rec) !== yearFilter) return false;
      if (statusFilter !== 'all' && rec.fulfillmentStatus.trim() !== statusFilter) return false;
      if (q) {
        const hay = [
          rec.agreementYear,
          rec.executionDate,
          rec.facilityName,
          rec.deliveryDate,
          rec.fulfillmentStatus
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, yearFilter, statusFilter, searchQuery]);

  const totals = useMemo(() => {
    let totalContract = 0;
    let totalAdvance = 0;
    let totalAmount = 0;
    let totalAdditionalPayment = 0;
    let totalRemainingAmount = 0;
    let deliveredCount = 0;
    let notDeliveredCount = 0;

    filteredRecords.forEach((r) => {
      totalContract += Number(r.totalContractValue) || 0;
      totalAdvance += Number(r.advancePayment) || 0;
      totalAmount += getCalculatedDeliveredAmount(r) ?? 0;
      totalAdditionalPayment += Number(r.additionalPayment) || 0;
      totalRemainingAmount += getCalculatedRemainingAmount(r) ?? 0;
      if (isRecordDelivered(r.fulfillmentStatus)) {
        deliveredCount += 1;
      } else {
        notDeliveredCount += 1;
      }
    });

    return {
      totalContract,
      totalAdvance,
      totalAmount,
      totalAdditionalPayment,
      totalRemainingAmount,
      deliveredCount,
      notDeliveredCount
    };
  }, [filteredRecords]);

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        'S/N': 1,
        'Agreement Year': '2012',
        'Execution Date': '2012',
        'Facility Name': 'BGRHB',
        'Total Contract Value': '',
        'Advance Payment': 3580000,
        'Delivered Amount': 3580000,
        'Additional Payment': '',
        'Remaining Amount': 0,
        'Delivery Date': '',
        'Fulfillment Status': 'Not Delivered'
      },
      {
        'S/N': 2,
        'Agreement Year': '2012',
        'Execution Date': '29/10/2012',
        'Facility Name': 'Ambo University',
        'Total Contract Value': 65000000,
        'Advance Payment': 82354461.96,
        'Delivered Amount': 82354461.96,
        'Additional Payment': 0,
        'Remaining Amount': 0,
        'Delivery Date': '',
        'Fulfillment Status': 'Delivered'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Agreement_Financial_Management');
    XLSX.writeFile(wb, 'Agreement_Financial_Management_Template.xlsx');
  };

  const handleExportExcel = () => {
    if (filteredRecords.length === 0) return;
    const rows = filteredRecords.map((r, idx) => ({
      'S/N': idx + 1,
      'Agreement Year': r.agreementYear,
      'Execution Date': r.executionDate,
      'Facility Name': r.facilityName,
      'Total Contract Value': r.totalContractValue ?? '',
      'Advance Payment': r.advancePayment ?? '',
      'Delivered Amount': getCalculatedDeliveredAmount(r) ?? '',
      'Additional Payment': r.additionalPayment ?? '',
      'Remaining Amount': getCalculatedRemainingAmount(r) ?? '',
      'Delivery Date': r.deliveryDate,
      'Fulfillment Status': r.fulfillmentStatus
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Agreement_Financial_Management');
    XLSX.writeFile(wb, `Agreement_Financial_Management_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleExportCSV = () => {
    if (filteredRecords.length === 0) return;
    const headers = [
      'S/N',
      'Agreement Year',
      'Execution Date',
      'Facility Name',
      'Total Contract Value',
      'Advance Payment',
      'Delivered Amount',
      'Additional Payment',
      'Remaining Amount',
      'Delivery Date',
      'Fulfillment Status'
    ];
    const lines = filteredRecords.map((r, idx) =>
      [
        idx + 1,
        `"${(r.agreementYear || '').replace(/"/g, '""')}"`,
        `"${(r.executionDate || '').replace(/"/g, '""')}"`,
        `"${(r.facilityName || '').replace(/"/g, '""')}"`,
        r.totalContractValue ?? '',
        r.advancePayment ?? '',
        getCalculatedDeliveredAmount(r) ?? '',
        r.additionalPayment ?? '',
        getCalculatedRemainingAmount(r) ?? '',
        `"${(r.deliveryDate || '').replace(/"/g, '""')}"`,
        `"${(r.fulfillmentStatus || '').replace(/"/g, '""')}"`
      ].join(',')
    );
    const csv = [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Agreement_Financial_Management_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const computeAutoDeliveredString = (advStr: string, addStr: string): string => {
    const adv = parseNullableNumber(advStr);
    const add = parseNullableNumber(addStr);
    if (adv === null && add === null) return '';
    const sum = Math.round(((adv ?? 0) + (add ?? 0)) * 100) / 100;
    return String(sum);
  };

  const openAddModal = () => {
    setEditingRecord(null);
    setModalUploadError(null);
    setFormState({
      agreementYear: new Date().getFullYear().toString(),
      executionDate: '',
      facilityName: '',
      totalContractValue: '',
      advancePayment: '',
      amount: '',
      additionalPayment: '',
      deliveredAmountOverridden: false,
      deliveryDate: '',
      fulfillmentStatus: 'Not Delivered',
      agreementFiles: []
    });
    setIsFormModalOpen(true);
  };

  const openEditModal = (rec: AgreementProcurementRecord) => {
    setEditingRecord(rec);
    setModalUploadError(null);
    const calculatedDelivered = getCalculatedDeliveredAmount(rec);
    setFormState({
      agreementYear: rec.agreementYear || '',
      executionDate: rec.executionDate || '',
      facilityName: rec.facilityName || '',
      totalContractValue: rec.totalContractValue !== null && rec.totalContractValue !== undefined ? String(rec.totalContractValue) : '',
      advancePayment: rec.advancePayment !== null && rec.advancePayment !== undefined ? String(rec.advancePayment) : '',
      amount: calculatedDelivered !== null && calculatedDelivered !== undefined ? String(calculatedDelivered) : '',
      additionalPayment: rec.additionalPayment !== null && rec.additionalPayment !== undefined ? String(rec.additionalPayment) : '',
      deliveredAmountOverridden: Boolean(rec.deliveredAmountOverridden),
      deliveryDate: rec.deliveryDate || '',
      fulfillmentStatus: rec.fulfillmentStatus || 'Not Delivered',
      agreementFiles: rec.agreementFiles ? [...rec.agreementFiles] : []
    });
    setIsFormModalOpen(true);
  };

  const handleModalAgreementUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setModalUploadError(null);
    setIsModalFileUploading(true);
    try {
      const uploaded: AgreementAttachment[] = [];
      for (const file of fileList) {
        const attachment = await uploadAgreementDocument(file, formState.facilityName.trim() || undefined);
        uploaded.push(attachment);
      }
      setFormState((s) => ({
        ...s,
        agreementFiles: [...s.agreementFiles, ...uploaded]
      }));
    } catch (err) {
      setModalUploadError(err instanceof Error ? err.message : 'Failed to upload agreement document.');
    } finally {
      setIsModalFileUploading(false);
    }
  };

  const handleRemoveModalAttachment = (attachmentId: string) => {
    setFormState((s) => ({
      ...s,
      agreementFiles: s.agreementFiles.filter((f) => f.id !== attachmentId)
    }));
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.facilityName.trim()) return;

    const advancePayment = parseNullableNumber(formState.advancePayment);
    const additionalPayment = parseNullableNumber(formState.additionalPayment);
    const manualAmount = parseNullableNumber(formState.amount);
    const autoDelivered =
      advancePayment !== null || additionalPayment !== null
        ? Math.round(((advancePayment ?? 0) + (additionalPayment ?? 0)) * 100) / 100
        : null;
    const isOverridden =
      formState.deliveredAmountOverridden &&
      manualAmount !== null &&
      (autoDelivered === null || Math.abs(manualAmount - autoDelivered) > 0.001);

    const payload: AgreementProcurementRecord = {
      id: editingRecord?.id || `apr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      agreementYear: formState.agreementYear.trim(),
      executionDate: formState.executionDate.trim(),
      facilityName: formState.facilityName.trim(),
      totalContractValue: parseNullableNumber(formState.totalContractValue),
      advancePayment,
      amount: isOverridden ? manualAmount : autoDelivered ?? manualAmount,
      additionalPayment,
      deliveredAmountOverridden: isOverridden,
      deliveryDate: formState.deliveryDate.trim(),
      fulfillmentStatus: formState.fulfillmentStatus.trim(),
      agreementFiles: formState.agreementFiles,
      uploadedAt: editingRecord?.uploadedAt || new Date().toISOString(),
      sourceFile: editingRecord?.sourceFile || 'Manual Entry'
    };

    if (editingRecord) {
      onUpdateRecord?.(payload);
    } else {
      onAddRecord?.(payload);
    }
    setIsFormModalOpen(false);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-200 text-amber-600 shadow-2xs">
            <Clock className="w-5 h-5" />
          </span>
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span>Agreement Financial Management</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                {records.length} {records.length === 1 ? 'Record' : 'Records'}
              </span>
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Template (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredRecords.length === 0}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-40 transition flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredRecords.length === 0}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-40 transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-cyan-600" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Row</span>
          </button>
          {isAdmin && records.length > 0 && onClearData && (
            <button
              type="button"
              onClick={onClearData}
              className="px-2.5 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition flex items-center gap-1 cursor-pointer"
              title="Clear uploaded records"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Dark HUD KPI Cards & Dual-Axis Annual Stacked Performance Chart */}
      <AgreementProcurementHudPanel
        records={records}
        yearFilter={yearFilter}
        onYearFilterChange={setYearFilter}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        searchQuery={searchQuery}
        sourceDataModal={sourceDataModal}
        setSourceDataModal={setSourceDataModal}
      />

      {/* Filters */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search facility name, year, execution date, status..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span className="font-semibold">Filter:</span>
          </div>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 cursor-pointer focus:outline-none focus:border-amber-500"
          >
            <option value="all">All Agreement Years</option>
            {uniqueYears.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 cursor-pointer focus:outline-none focus:border-amber-500"
          >
            <option value="all">All Fulfillment Statuses</option>
            {uniqueStatuses.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Main 11-Column Table matching exact uploaded schema */}
      <div className="bg-white border border-slate-300 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300">
                <th className="py-3 px-3 border-r border-slate-300 text-center w-14">S/N</th>
                <th className="py-3 px-3 border-r border-slate-300 whitespace-nowrap">Agreement Year</th>
                <th className="py-3 px-3 border-r border-slate-300 whitespace-nowrap">Execution Date</th>
                <th className="py-3 px-3 border-r border-slate-300 min-w-[220px]">Facility Name</th>
                <th className="py-3 px-3 border-r border-slate-300 text-right whitespace-nowrap">Total Contract Value</th>
                <th className="py-3 px-3 border-r border-slate-300 text-right whitespace-nowrap">Advance Payment</th>
                <th className="py-3 px-3 border-r border-slate-300 text-right whitespace-nowrap">Delivered Amount</th>
                <th className="py-3 px-3 border-r border-slate-300 text-right whitespace-nowrap">Additional Payment</th>
                <th className="py-3 px-3 border-r border-slate-300 text-right whitespace-nowrap">Remaining Amount</th>
                <th className="py-3 px-3 border-r border-slate-300 whitespace-nowrap">Delivery Date</th>
                <th className="py-3 px-3 border-r border-slate-300 whitespace-nowrap">Fulfillment Status</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRecords.map((rec, idx) => {
                const statusLower = (rec.fulfillmentStatus || '').trim().toLowerCase();
                const isDelivered = statusLower === 'delivered';
                const isNotDelivered = statusLower.includes('not delivered');
                const attachments = rec.agreementFiles || [];

                return (
                  <tr
                    key={rec.id}
                    onDoubleClick={() => {
                      const recYear = extractRecordYear(rec);
                      setSourceDataModal({
                        isOpen: true,
                        title: `Source Data: ${rec.facilityName || 'Procurement Record'}`,
                        subtitle: 'Exact source row metadata and matching Agreement Year records.',
                        yearFilter: recYear === 'Unspecified' ? 'all' : recYear,
                        statusScope: 'all',
                        focusMetric: 'record',
                        searchQuery: '',
                        selectedRecord: rec
                      });
                    }}
                    title="Double-click row to show source data"
                    className="hover:bg-amber-50/40 transition cursor-pointer"
                  >
                    <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono text-slate-600">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-slate-900 whitespace-nowrap">
                      {rec.agreementYear || ''}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-slate-800 whitespace-nowrap">
                      {rec.executionDate || ''}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-900">
                      {rec.facilityName}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono text-slate-900 whitespace-nowrap">
                      {formatAmountCell(rec.totalContractValue)}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono text-slate-900 whitespace-nowrap">
                      {formatAmountCell(rec.advancePayment)}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono text-slate-900 whitespace-nowrap">
                      {formatAmountCell(getCalculatedDeliveredAmount(rec))}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono text-slate-900 whitespace-nowrap">
                      {formatAmountCell(rec.additionalPayment)}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono text-amber-800 font-semibold whitespace-nowrap">
                      {formatAmountCell(getCalculatedRemainingAmount(rec))}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-slate-700 whitespace-nowrap">
                      {rec.deliveryDate || ''}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">
                      {rec.fulfillmentStatus ? (
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            isDelivered
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : isNotDelivered
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {rec.fulfillmentStatus}
                        </span>
                      ) : (
                        ''
                      )}
                    </td>
                    <td
                      className="py-2.5 px-3 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        {attachments.length > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewContext({
                                  file: attachments[0],
                                  facilityName: rec.facilityName,
                                  agreementYear: rec.agreementYear
                                })
                              }
                              className="p-1 rounded hover:bg-sky-50 text-sky-600 hover:text-sky-800 cursor-pointer transition"
                              title={`View agreement (${attachments[0].fileName})`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => attachments.forEach((f) => downloadAgreementFile(f))}
                              className="p-1 rounded hover:bg-amber-50 text-amber-600 hover:text-amber-800 cursor-pointer transition"
                              title={`Download agreement (${attachments.map((f) => f.fileName).join(', ')})`}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(rec)}
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer transition"
                          title="Edit row"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRecord?.(rec.id)}
                          className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer transition"
                          title="Delete row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {filteredRecords.length > 0 && (
              <tfoot>
                <tr className="bg-slate-900 text-white font-bold text-xs">
                  <td colSpan={4} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-300 font-mono border-r border-slate-700">
                    TOTAL ({filteredRecords.length} Records):
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-amber-300 border-r border-slate-700 whitespace-nowrap">
                    {formatAmountCell(totals.totalContract)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-cyan-300 border-r border-slate-700 whitespace-nowrap">
                    {formatAmountCell(totals.totalAdvance)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-emerald-300 border-r border-slate-700 whitespace-nowrap">
                    {formatAmountCell(totals.totalAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-violet-300 border-r border-slate-700 whitespace-nowrap">
                    {formatAmountCell(totals.totalAdditionalPayment)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-amber-300 border-r border-slate-700 whitespace-nowrap">
                    {formatAmountCell(totals.totalRemainingAmount)}
                  </td>
                  <td colSpan={3} className="py-2.5 px-3 text-left text-[11px] text-slate-300 font-mono">
                    {totals.deliveredCount} Delivered • {totals.notDeliveredCount} Not Delivered
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Empty State */}
        {filteredRecords.length === 0 && (
          <div className="py-16 text-center space-y-3 bg-slate-50/50">
            <FileSpreadsheet className="w-10 h-10 text-amber-500/70 mx-auto" />
            <div className="text-sm font-bold text-slate-800">
              {records.length === 0
                ? 'No Agreement Financial Management Data Uploaded Yet'
                : 'No Records Match Your Filters'}
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {records.length === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 transition cursor-pointer flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    <span>Download Template</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setYearFilter('all');
                    setStatusFilter('all');
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 transition cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Row Modal */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {editingRecord ? 'Edit Agreement Financial Row' : 'Add Agreement Financial Row'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Agreement Year</label>
                  <input
                    type="text"
                    value={formState.agreementYear}
                    onChange={(e) => setFormState((s) => ({ ...s, agreementYear: e.target.value }))}
                    placeholder="e.g. 2014"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Execution Date</label>
                  <input
                    type="text"
                    value={formState.executionDate}
                    onChange={(e) => setFormState((s) => ({ ...s, executionDate: e.target.value }))}
                    placeholder="e.g. 29/10/2012"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Facility Name *</label>
                <input
                  type="text"
                  required
                  value={formState.facilityName}
                  onChange={(e) => setFormState((s) => ({ ...s, facilityName: e.target.value }))}
                  placeholder="e.g. Ambo University"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Total Contract Value</label>
                  <input
                    type="text"
                    value={formState.totalContractValue}
                    onChange={(e) => setFormState((s) => ({ ...s, totalContractValue: e.target.value }))}
                    placeholder="e.g. 65000000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Advance Payment</label>
                  <input
                    type="text"
                    value={formState.advancePayment}
                    onChange={(e) => {
                      const nextAdv = e.target.value;
                      setFormState((s) => ({
                        ...s,
                        advancePayment: nextAdv,
                        amount: s.deliveredAmountOverridden
                          ? s.amount
                          : computeAutoDeliveredString(nextAdv, s.additionalPayment)
                      }));
                    }}
                    placeholder="e.g. 3580000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Additional Payment</label>
                  <input
                    type="text"
                    value={formState.additionalPayment}
                    onChange={(e) => {
                      const nextAdd = e.target.value;
                      setFormState((s) => ({
                        ...s,
                        additionalPayment: nextAdd,
                        amount: s.deliveredAmountOverridden
                          ? s.amount
                          : computeAutoDeliveredString(s.advancePayment, nextAdd)
                      }));
                    }}
                    placeholder="e.g. 0.00"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold text-slate-700">Delivered Amount</label>
                    {formState.deliveredAmountOverridden && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormState((s) => ({
                            ...s,
                            deliveredAmountOverridden: false,
                            amount: computeAutoDeliveredString(s.advancePayment, s.additionalPayment)
                          }))
                        }
                        className="text-[10px] font-bold text-amber-700 hover:underline cursor-pointer"
                      >
                        Auto (Adv + Add)
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formState.amount}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        amount: e.target.value,
                        deliveredAmountOverridden: true
                      }))
                    }
                    placeholder="Auto: Advance + Additional"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    Remaining Amount (Advance Payment + Additional Payment - Delivered Amount)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={(() => {
                      const adv = parseNullableNumber(formState.advancePayment);
                      const add = parseNullableNumber(formState.additionalPayment);
                      const deliv = parseNullableNumber(formState.amount);
                      if (adv === null && add === null && deliv === null) return '';
                      const rem = Math.round((((adv ?? 0) + (add ?? 0)) - (deliv ?? 0)) * 100) / 100;
                      return formatAmountCell(rem);
                    })()}
                    placeholder="0.00"
                    className="w-full px-3 py-2 bg-amber-50/70 border border-amber-200 rounded-xl font-mono font-bold text-amber-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Delivery Date</label>
                  <input
                    type="text"
                    value={formState.deliveryDate}
                    onChange={(e) => setFormState((s) => ({ ...s, deliveryDate: e.target.value }))}
                    placeholder="Optional"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fulfillment Status</label>
                  <input
                    type="text"
                    value={formState.fulfillmentStatus}
                    onChange={(e) => setFormState((s) => ({ ...s, fulfillmentStatus: e.target.value }))}
                    placeholder="Delivered or Not Delivered"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Agreement Upload Section */}
              <div className="pt-1">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-amber-600" />
                    <span>Agreement Upload</span>
                  </label>
                  {formState.agreementFiles.length > 0 && (
                    <span className="text-[11px] font-semibold text-slate-500">
                      {formState.agreementFiles.length} {formState.agreementFiles.length === 1 ? 'file' : 'files'} attached
                    </span>
                  )}
                </div>

                <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 hover:border-amber-500 bg-slate-50 hover:bg-amber-50/40 cursor-pointer transition">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="p-1.5 rounded-lg bg-white border border-slate-200 text-amber-600 shrink-0">
                      {isModalFileUploading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 block truncate">
                        {isModalFileUploading ? 'Uploading agreement file...' : 'Click to upload signed agreement file(s)'}
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        PDF, Word (.doc/.docx), Excel, or Scanned Image
                      </span>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 shrink-0">
                    Browse
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.txt"
                    onChange={handleModalAgreementUpload}
                    className="hidden"
                    disabled={isModalFileUploading}
                  />
                </label>

                {modalUploadError && (
                  <div className="mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{modalUploadError}</span>
                  </div>
                )}

                {formState.agreementFiles.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {formState.agreementFiles.map((file) => (
                      <div
                        key={file.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-mono font-bold text-[10px] shrink-0">
                            {file.fileType || 'FILE'}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate" title={file.fileName}>
                              {file.fileName}
                            </div>
                            <div className="text-[10px] text-slate-500">{file.fileSize}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewContext({
                                file,
                                facilityName: formState.facilityName,
                                agreementYear: formState.agreementYear
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-bold text-[11px] cursor-pointer transition"
                            title="View agreement document"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadAgreementFile(file)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[11px] cursor-pointer transition"
                            title="Download agreement document"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveModalAttachment(file.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition"
                            title="Remove file"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isModalFileUploading}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-bold cursor-pointer"
                >
                  {editingRecord ? 'Save Changes' : 'Add Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Agreement See / Preview Modal */}
      <AgreementPreviewModal
        file={previewContext?.file || null}
        facilityName={previewContext?.facilityName}
        agreementYear={previewContext?.agreementYear}
        onClose={() => setPreviewContext(null)}
      />
    </div>
  );
};
