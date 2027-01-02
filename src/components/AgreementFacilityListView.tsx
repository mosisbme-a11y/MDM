import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Building2,
  Search,
  Filter,
  Download,
  FileSpreadsheet,
  Eye,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Paperclip,
  ArrowUpRight
} from 'lucide-react';
import { AgreementProcurementRecord, AgreementAttachment } from '../types';
import {
  extractRecordYear,
  formatAmountCell,
  getCalculatedDeliveredAmount,
  getCalculatedRemainingAmount,
  isRecordDelivered
} from './AgreementProcurementHudPanel';
import { downloadAgreementFile } from '../utils/agreementFileHelper';
import { AgreementPreviewModal } from './AgreementPreviewModal';
import { formatNumber } from '../utils/formatters';

interface AgreementFacilityListViewProps {
  records: AgreementProcurementRecord[];
  onOpenProcurementStatus?: () => void;
}

export const AgreementFacilityListView: React.FC<AgreementFacilityListViewProps> = ({
  records,
  onOpenProcurementStatus
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [facilityFilter, setFacilityFilter] = useState('all');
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
      if (r.fulfillmentStatus && r.fulfillmentStatus.trim()) {
        set.add(r.fulfillmentStatus.trim());
      }
    });
    return Array.from(set).sort();
  }, [records]);

  const uniqueFacilities = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      const name = (r.facilityName || '').trim();
      if (name) set.add(name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return records.filter((rec) => {
      if (yearFilter !== 'all' && extractRecordYear(rec) !== yearFilter) return false;
      if (statusFilter !== 'all' && (rec.fulfillmentStatus || '').trim() !== statusFilter) return false;
      if (facilityFilter !== 'all' && (rec.facilityName || '').trim() !== facilityFilter) return false;
      if (q) {
        const hay = [
          rec.facilityName,
          rec.agreementYear,
          rec.executionDate,
          rec.deliveryDate,
          rec.fulfillmentStatus
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, yearFilter, statusFilter, facilityFilter, searchQuery]);

  const summary = useMemo(() => {
    let totalContract = 0;
    let totalAdvance = 0;
    let totalAmount = 0;
    let totalAdditionalPayment = 0;
    let totalRemainingAmount = 0;
    let deliveredCount = 0;
    let notDeliveredCount = 0;
    let attachmentCount = 0;
    const facilities = new Set<string>();

    filteredRecords.forEach((r) => {
      totalContract += Number(r.totalContractValue) || 0;
      totalAdvance += Number(r.advancePayment) || 0;
      totalAmount += getCalculatedDeliveredAmount(r) ?? 0;
      totalAdditionalPayment += Number(r.additionalPayment) || 0;
      totalRemainingAmount += getCalculatedRemainingAmount(r) ?? 0;
      if (r.facilityName?.trim()) facilities.add(r.facilityName.trim());
      if (isRecordDelivered(r.fulfillmentStatus)) {
        deliveredCount += 1;
      } else {
        notDeliveredCount += 1;
      }
      if (r.agreementFiles && r.agreementFiles.length > 0) {
        attachmentCount += r.agreementFiles.length;
      }
    });

    return {
      facilityCount: facilities.size,
      totalContract,
      totalAdvance,
      totalAmount,
      totalAdditionalPayment,
      totalRemainingAmount,
      deliveredCount,
      notDeliveredCount,
      attachmentCount
    };
  }, [filteredRecords]);

  const handleExportExcel = () => {
    if (filteredRecords.length === 0) return;
    const rows = filteredRecords.map((r, idx) => ({
      'S/N': idx + 1,
      'Facility Name': r.facilityName,
      'Agreement Year': r.agreementYear,
      'Execution Date': r.executionDate,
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
    XLSX.utils.book_append_sheet(wb, ws, 'List_of_Agreement_Facility');
    XLSX.writeFile(wb, `List_of_Agreement_Facility_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleExportCSV = () => {
    if (filteredRecords.length === 0) return;
    const headers = [
      'S/N',
      'Facility Name',
      'Agreement Year',
      'Execution Date',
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
        `"${(r.facilityName || '').replace(/"/g, '""')}"`,
        `"${(r.agreementYear || '').replace(/"/g, '""')}"`,
        `"${(r.executionDate || '').replace(/"/g, '""')}"`,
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
    a.download = `List_of_Agreement_Facility_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Header Strip showing source linkage to Agreement Procurement Status */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-xs shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-bold text-slate-900">List of Agreement Facility</h4>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-100 text-blue-800 border border-blue-200">
              {formatNumber(filteredRecords.length)} Agreements • {formatNumber(summary.facilityCount)} Facilities
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredRecords.length === 0}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-40 transition flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredRecords.length === 0}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-40 transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-cyan-600" />
            <span>CSV</span>
          </button>
          {onOpenProcurementStatus && (
            <button
              type="button"
              onClick={onOpenProcurementStatus}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition flex items-center gap-1.5 cursor-pointer"
              title="Manage or upload rows in Agreement Financial Management"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Manage Source</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Agreement Facilities</div>
          <div className="text-lg font-extrabold text-slate-900 font-mono mt-0.5">
            {formatNumber(summary.facilityCount)}
          </div>
          <div className="text-[10px] text-slate-500 font-mono">
            {formatNumber(filteredRecords.length)} total agreement rows
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Total Contract Value</div>
          <div className="text-base font-extrabold text-blue-700 font-mono mt-0.5 truncate" title={formatAmountCell(summary.totalContract)}>
            {formatAmountCell(summary.totalContract)}
          </div>
          <div className="text-[10px] text-slate-500">ETB</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Advance Payment</div>
          <div className="text-base font-extrabold text-cyan-700 font-mono mt-0.5 truncate" title={formatAmountCell(summary.totalAdvance)}>
            {formatAmountCell(summary.totalAdvance)}
          </div>
          <div className="text-[10px] text-slate-500">Disbursed advance</div>
        </div>

        <div className="bg-white border border-emerald-200 rounded-xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Delivered</span>
          </div>
          <div className="text-lg font-extrabold text-emerald-700 font-mono mt-0.5">
            {formatNumber(summary.deliveredCount)}
          </div>
          <div className="text-[10px] text-slate-500">
            {filteredRecords.length > 0 ? Math.round((summary.deliveredCount / filteredRecords.length) * 100) : 0}% of agreements
          </div>
        </div>

        <div className="bg-white border border-rose-200 rounded-xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-rose-700 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Not Delivered</span>
          </div>
          <div className="text-lg font-extrabold text-rose-700 font-mono mt-0.5">
            {formatNumber(summary.notDeliveredCount)}
          </div>
          <div className="text-[10px] text-slate-500 flex items-center gap-1">
            <Paperclip className="w-3 h-3 text-slate-400" />
            <span>{formatNumber(summary.attachmentCount)} attached file(s)</span>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search facility name, agreement year, execution date, status..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span className="font-semibold">Filter:</span>
          </div>

          <select
            value={facilityFilter}
            onChange={(e) => setFacilityFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 cursor-pointer focus:outline-none focus:border-blue-500 max-w-[210px]"
          >
            <option value="all">All Facilities ({uniqueFacilities.length})</option>
            {uniqueFacilities.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 cursor-pointer focus:outline-none focus:border-blue-500"
          >
            <option value="all">All Agreement Years</option>
            {uniqueYears.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 cursor-pointer focus:outline-none focus:border-blue-500"
          >
            <option value="all">All Fulfillment Statuses</option>
            {uniqueStatuses.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Facility Agreement Table */}
      <div className="bg-white border border-slate-300 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300">
                <th className="py-3 px-3 border-r border-slate-300 text-center w-14">S/N</th>
                <th className="py-3 px-3 border-r border-slate-300 min-w-[220px]">Facility Name</th>
                <th className="py-3 px-3 border-r border-slate-300 whitespace-nowrap">Agreement Year</th>
                <th className="py-3 px-3 border-r border-slate-300 whitespace-nowrap">Execution Date</th>
                <th className="py-3 px-3 border-r border-slate-300 text-right whitespace-nowrap">Total Contract Value</th>
                <th className="py-3 px-3 border-r border-slate-300 text-right whitespace-nowrap">Advance Payment</th>
                <th className="py-3 px-3 border-r border-slate-300 text-right whitespace-nowrap">Delivered Amount</th>
                <th className="py-3 px-3 border-r border-slate-300 text-right whitespace-nowrap">Additional Payment</th>
                <th className="py-3 px-3 border-r border-slate-300 text-right whitespace-nowrap">Remaining Amount</th>
                <th className="py-3 px-3 border-r border-slate-300 whitespace-nowrap">Delivery Date</th>
                <th className="py-3 px-3 border-r border-slate-300 whitespace-nowrap">Fulfillment Status</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Agreement File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRecords.map((rec, idx) => {
                const statusLower = (rec.fulfillmentStatus || '').trim().toLowerCase();
                const isDelivered = statusLower === 'delivered';
                const isNotDelivered = statusLower.includes('not delivered');
                const attachments = rec.agreementFiles || [];

                return (
                  <tr key={rec.id} className="hover:bg-blue-50/40 transition">
                    <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono text-slate-600">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>{rec.facilityName || 'Unspecified Facility'}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-slate-900 whitespace-nowrap">
                      {rec.agreementYear || ''}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-slate-800 whitespace-nowrap">
                      {rec.executionDate || ''}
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
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {attachments.length > 0 ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewContext({
                                file: attachments[0],
                                facilityName: rec.facilityName,
                                agreementYear: rec.agreementYear
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-bold text-[11px] cursor-pointer transition"
                            title={`View agreement (${attachments[0].fileName})`}
                          >
                            <Eye className="w-3 h-3" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => attachments.forEach((f) => downloadAgreementFile(f))}
                            className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 cursor-pointer transition"
                            title={`Download (${attachments.map((f) => f.fileName).join(', ')})`}
                          >
                            <Download className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">No file</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {filteredRecords.length > 0 && (
              <tfoot>
                <tr className="bg-slate-900 text-white font-bold text-xs">
                  <td colSpan={4} className="py-2.5 px-3 text-right uppercase tracking-wider text-blue-300 font-mono border-r border-slate-700">
                    TOTAL ({filteredRecords.length} Facility Agreements):
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-amber-300 border-r border-slate-700 whitespace-nowrap">
                    {formatAmountCell(summary.totalContract)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-cyan-300 border-r border-slate-700 whitespace-nowrap">
                    {formatAmountCell(summary.totalAdvance)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-emerald-300 border-r border-slate-700 whitespace-nowrap">
                    {formatAmountCell(summary.totalAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-violet-300 border-r border-slate-700 whitespace-nowrap">
                    {formatAmountCell(summary.totalAdditionalPayment)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-amber-300 border-r border-slate-700 whitespace-nowrap">
                    {formatAmountCell(summary.totalRemainingAmount)}
                  </td>
                  <td colSpan={3} className="py-2.5 px-3 text-left text-[11px] text-slate-300 font-mono">
                    {summary.deliveredCount} Delivered • {summary.notDeliveredCount} Not Delivered
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Empty State */}
        {filteredRecords.length === 0 && (
          <div className="py-16 text-center space-y-3 bg-slate-50/60">
            <Building2 className="w-10 h-10 text-blue-500/70 mx-auto" />
            <div className="text-sm font-bold text-slate-800">
              {records.length === 0
                ? 'No Facility Agreements Available Yet'
                : 'No Facility Agreements Match Your Filters'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {records.length === 0
                ? 'This list automatically displays all records from Agreement Financial Management. Upload or add records in Agreement Financial Management to populate this table.'
                : 'Try adjusting your search query, facility, agreement year, or fulfillment status filter.'}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {records.length === 0 && onOpenProcurementStatus ? (
                <button
                  type="button"
                  onClick={onOpenProcurementStatus}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Open Agreement Financial Management</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setYearFilter('all');
                    setStatusFilter('all');
                    setFacilityFilter('all');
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

      {/* Agreement File Preview Modal */}
      <AgreementPreviewModal
        file={previewContext?.file || null}
        facilityName={previewContext?.facilityName}
        agreementYear={previewContext?.agreementYear}
        onClose={() => setPreviewContext(null)}
      />
    </div>
  );
};
