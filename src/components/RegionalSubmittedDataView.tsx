import React, { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { DspWorkflowRecord, EpssSubTab, RegionBreakdownColumn, RegionBreakdownRow } from '../types';
import { formatNumber } from '../utils/formatters';
import {
  AlertCircle,
  Eye,
  Download,
  Search,
  FileText,
  ArrowRight,
  Mail,
  MessageCircle,
  Maximize2,
  Minimize2
} from 'lucide-react';
import {
  isRhbSubmittedToMohRecord,
  aggregateRhbSubmissionsToMoh,
  resolveSubmissionRegions
} from '../utils/rhbAggregation';
import { UserAccessScope, matchesRegionText } from '../utils/accessScope';

interface Props {
  records: DspWorkflowRecord[];
  onSelectSubTab?: (tab: EpssSubTab) => void;
  checkedDossierIds?: string[];
  onChangeCheckedDossierIds?: React.Dispatch<React.SetStateAction<string[]>>;
  accessScope?: UserAccessScope;
}

export const RegionalSubmittedDataView: React.FC<Props> = ({
  records,
  onSelectSubTab,
  checkedDossierIds: controlledCheckedIds,
  onChangeCheckedDossierIds,
  accessScope
}) => {
  const isRhbScopedUser = Boolean(
    accessScope &&
    !accessScope.isNational &&
    accessScope.scopeType === 'region' &&
    accessScope.regions.length > 0
  );

  const regionalRecords = useMemo(
    () =>
      records
        .filter(r => {
          if (!isRhbSubmittedToMohRecord(r)) return false;
          if (isRhbScopedUser && accessScope) {
            const rowMatch = (r.facilityMatrixData?.rows || []).some(row => matchesRegionText(row.region, accessScope));
            const targetMatch = (r.targetedRegions || []).some(reg => matchesRegionText(reg, accessScope));
            const orgMatch = matchesRegionText(r.senderOrg, accessScope);
            return rowMatch || targetMatch || orgMatch;
          }
          return true;
        })
        .sort((a, b) => new Date(b.dateSubmitted).getTime() - new Date(a.dateSubmitted).getTime()),
    [records, isRhbScopedUser, accessScope]
  );

  const [selectedDossierId, setSelectedDossierId] = useState<string>(() => regionalRecords[0]?.id || '');
  const [internalCheckedIds, setInternalCheckedIds] = useState<string[]>([]);
  const checkedDossierIds = controlledCheckedIds !== undefined ? controlledCheckedIds : internalCheckedIds;
  const setCheckedDossierIds = onChangeCheckedDossierIds || setInternalCheckedIds;

  const [viewMode, setViewMode] = useState<'single' | 'consolidated'>('single');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFullScreen, setIsFullScreen] = useState(false);

  const handleResendEmail = () => {
    if (!selectedDossier) return;
    const subject = encodeURIComponent(`[RESEND] Official RHB Breakdown Dossier #${selectedDossier.dspRefNumber} - MOH Logistics Desk`);
    const body = encodeURIComponent(`Dear MOH Logistics Desk,\n\nResending official Regional Health Bureau Health Facility Breakdown Dossier:\n- Ref No: ${selectedDossier.dspRefNumber}\n- Subject: ${selectedDossier.dspName || selectedDossier.subject}\n- Sender: ${selectedDossier.senderOrg}\n- Signatory: ${selectedDossier.signatory} (${selectedDossier.signatoryRole})\n- Total Facilities: ${filteredSelectedRows.length}\n- Total Units: ${selectedGrandTotal}\n- Date Submitted: ${selectedDossier.dateSubmitted}\n\nBest regards,\n${selectedDossier.senderOrg}`);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const handleResendWhatsApp = () => {
    if (!selectedDossier) return;
    const text = encodeURIComponent(`*🏥 MINISTRY OF HEALTH - LOGISTICS DESK*\n*RESEND OFFICIAL RHB BREAKDOWN DOSSIER*\n*Ref No:* ${selectedDossier.dspRefNumber}\n*Region / Sender:* ${selectedDossier.senderOrg}\n*Facilities:* ${filteredSelectedRows.length} | *Units:* ${selectedGrandTotal}\n*Status:* Verified & Resent`);
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  useEffect(() => {
    const validIds = new Set(regionalRecords.map(r => r.id));
    setCheckedDossierIds(prev => {
      const pruned = prev.filter(id => validIds.has(id));
      return pruned.length === prev.length ? prev : pruned;
    });
  }, [regionalRecords]);

  useEffect(() => {
    if (regionalRecords.length > 0 && !regionalRecords.some(r => r.id === selectedDossierId)) {
      setSelectedDossierId(regionalRecords[0].id);
    } else if (regionalRecords.length === 0 && selectedDossierId !== '') {
      setSelectedDossierId('');
    }
  }, [regionalRecords, selectedDossierId]);

  const selectedDossier = useMemo(() => {
    return regionalRecords.find(r => r.id === selectedDossierId) || regionalRecords[0] || null;
  }, [regionalRecords, selectedDossierId]);

  // Exact columns & rows for the selected 1-to-1 RHB dossier
  const { selectedColumns, selectedRows } = useMemo(() => {
    if (!selectedDossier) {
      return { selectedColumns: [] as RegionBreakdownColumn[], selectedRows: [] as RegionBreakdownRow[] };
    }
    const cols: RegionBreakdownColumn[] =
      selectedDossier.facilityMatrixData?.columns && selectedDossier.facilityMatrixData.columns.length > 0
        ? selectedDossier.facilityMatrixData.columns
        : (selectedDossier.itemsIncluded || []).map((it, idx) => ({
            id: `rhb-col-${idx}-${it.material}`,
            name: it.description,
            code: it.material
          }));

    let rows: RegionBreakdownRow[] = [];
    if (selectedDossier.facilityMatrixData?.rows && selectedDossier.facilityMatrixData.rows.length > 0) {
      rows = selectedDossier.facilityMatrixData.rows;
    } else if (selectedDossier.itemsIncluded && selectedDossier.itemsIncluded.length > 0) {
      const qObj: Record<string, number> = {};
      cols.forEach((c, idx) => {
        qObj[c.id] = Number(selectedDossier.itemsIncluded[idx]?.quantity) || 0;
      });
      rows = [
        {
          id: `${selectedDossier.id}-summary`,
          date: selectedDossier.dateSubmitted,
          region: selectedDossier.targetedRegions?.[0] || '',
          zone: '',
          woreda: '',
          hub: '',
          healthFacility: '',
          packages: selectedDossier.itemsIncluded[0]?.budgetSource || '',
          quantities: qObj
        }
      ];
    }
    if (isRhbScopedUser && accessScope) {
      rows = rows.filter(row => !row.region || matchesRegionText(row.region, accessScope));
    }
    return { selectedColumns: cols, selectedRows: rows };
  }, [selectedDossier, isRhbScopedUser, accessScope]);

  const filteredSelectedRows = useMemo(() => {
    if (!searchQuery.trim()) return selectedRows;
    const q = searchQuery.toLowerCase();
    return selectedRows.filter(
      row =>
        row.region?.toLowerCase().includes(q) ||
        row.zone?.toLowerCase().includes(q) ||
        row.woreda?.toLowerCase().includes(q) ||
        row.healthFacility?.toLowerCase().includes(q) ||
        row.packages?.toLowerCase().includes(q)
    );
  }, [selectedRows, searchQuery]);

  const selectedColumnTotals = useMemo(() => {
    const sums: Record<string, number> = {};
    selectedColumns.forEach(c => {
      sums[c.id] = filteredSelectedRows.reduce((acc, r) => acc + (Number(r.quantities?.[c.id]) || 0), 0);
    });
    return sums;
  }, [selectedColumns, filteredSelectedRows]);

  const selectedGrandTotal = useMemo(
    () => Object.values(selectedColumnTotals).reduce((a, b) => a + b, 0),
    [selectedColumnTotals]
  );

  // Consolidated across ONLY checked RHB dossiers
  const consolidated = useMemo(() => {
    return aggregateRhbSubmissionsToMoh(records, checkedDossierIds);
  }, [records, checkedDossierIds]);

  const handleExportSelectedExcel = () => {
    if (!selectedDossier) return;
    const header1 = [
      'S/N',
      'Date',
      'Region',
      'Zone',
      'Woreda',
      'Name of health facility',
      'List of Packages',
      ...selectedColumns.map(c => c.name),
      'Total'
    ];
    const header2 = ['', '', '', '', '', '', 'Packages', ...selectedColumns.map(c => c.code), 'Units'];
    const dataRows = filteredSelectedRows.map((row, idx) => {
      const rTotal = selectedColumns.reduce((s, c) => s + (Number(row.quantities?.[c.id]) || 0), 0);
      return [
        idx + 1,
        row.date || selectedDossier.facilityMatrixData?.date || selectedDossier.dateSubmitted,
        row.region,
        row.zone,
        row.woreda,
        row.healthFacility,
        row.packages || '',
        ...selectedColumns.map(c => Number(row.quantities?.[c.id]) || 0),
        rTotal
      ];
    });
    const footerRow = [
      'TOTAL',
      '',
      '',
      '',
      '',
      `${filteredSelectedRows.length} Facilities`,
      '',
      ...selectedColumns.map(c => selectedColumnTotals[c.id] || 0),
      selectedGrandTotal
    ];

    const ws = XLSX.utils.aoa_to_sheet([header1, header2, ...dataRows, footerRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'RHB_Submitted_Matrix');
    XLSX.writeFile(wb, `RHB_to_MOH_Dossier_${selectedDossier.dspRefNumber.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`);
  };

  return (
    <div className={`space-y-5 ${isFullScreen ? 'fixed inset-0 z-[60] w-screen h-screen bg-slate-50 p-4 md:p-6 overflow-y-auto' : ''}`}>
      {/* RHB Submissions Table & View Controls */}
      <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-sm">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                RHB Breakdown Dossiers
              </h3>
              <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono text-[11px] font-bold">
                {regionalRecords.length}
              </span>
            </div>

            <div className="bg-slate-200/70 p-0.5 rounded-lg flex items-center gap-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('single')}
                className={`px-3 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                  viewMode === 'single' ? 'bg-[#0f172a] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Single View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('consolidated')}
                className={`px-3 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                  viewMode === 'consolidated' ? 'bg-[#0f172a] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Combined ({checkedDossierIds.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onSelectSubTab && !isRhbScopedUser && (
              <button
                type="button"
                onClick={() => onSelectSubTab('dsp-moh-2-4')}
                className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-xs transition"
              >
                <span>Proceed to 2.4 Aggregation ({checkedDossierIds.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsFullScreen(prev => !prev)}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
              title={isFullScreen ? 'Exit full screen' : 'Expand full screen'}
            >
              {isFullScreen ? <Minimize2 className="w-4 h-4 text-amber-600" /> : <Maximize2 className="w-4 h-4 text-slate-600" />}
              <span>{isFullScreen ? 'Exit Full' : 'Expand'}</span>
            </button>
          </div>
        </div>

        {regionalRecords.length === 0 ? (
          <div className="text-center py-12 bg-slate-50/50 space-y-2">
            <AlertCircle className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-semibold text-slate-500">No RHB breakdown dossiers submitted to MOH yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0f172a] text-white text-[11px] font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-2.5 border-r border-slate-700 text-center w-12 text-slate-300">S/N</th>
                  <th className="py-2.5 px-3 border-r border-slate-700 min-w-[105px]">Date</th>
                  <th className="py-2.5 px-3 border-r border-slate-700 min-w-[155px]">Region</th>
                  <th className="py-2.5 px-3 border-r border-slate-700 min-w-[180px]">DSP Name</th>
                  <th className="py-2.5 px-3 border-r border-slate-700 min-w-[165px]">Authorized Person</th>
                  <th className="py-2.5 px-3 border-r border-slate-700 text-center w-24">Action</th>
                  <th className="py-2.5 px-3 text-center w-24">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={regionalRecords.length > 0 && checkedDossierIds.length === regionalRecords.length}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setCheckedDossierIds(regionalRecords.map(r => r.id));
                          } else {
                            setCheckedDossierIds([]);
                          }
                        }}
                        className="w-3.5 h-3.5 accent-amber-400 rounded cursor-pointer"
                        title="Select or deselect all dossiers"
                      />
                      <span>Select</span>
                    </label>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
                {regionalRecords.map((record, idx) => {
                  const isSelected = selectedDossier?.id === record.id && viewMode === 'single';
                  const isChecked = checkedDossierIds.includes(record.id);
                  const regionName = resolveSubmissionRegions(record).join(', ') || record.senderOrg || '';
                  return (
                    <tr
                      key={record.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-amber-50/80'
                          : 'even:bg-slate-50/70 hover:bg-amber-50/50'
                      }`}
                    >
                      <td className="py-2.5 px-2.5 border-r border-slate-200 text-center font-mono tabular-nums font-medium text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {record.dateSubmitted}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-900">
                        {regionName}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-800">
                        {record.dspName || record.subject || record.dspRefNumber}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-200 text-slate-600">
                        {record.signatory || record.senderOrg || '—'}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-200 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDossierId(record.id);
                            setViewMode('single');
                          }}
                          className={`px-2.5 py-1 rounded-md font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer transition ${
                            isSelected
                              ? 'bg-amber-500 text-slate-950 shadow-2xs'
                              : 'bg-[#0f172a] hover:bg-slate-800 text-amber-300'
                          }`}
                        >
                          <Eye className="w-3 h-3" />
                          <span>{isSelected ? 'Viewing' : 'View'}</span>
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setCheckedDossierIds(prev => (prev.includes(record.id) ? prev : [...prev, record.id]));
                            } else {
                              setCheckedDossierIds(prev => prev.filter(id => id !== record.id));
                            }
                            setViewMode('consolidated');
                          }}
                          className="w-4 h-4 accent-amber-500 rounded border-slate-300 cursor-pointer"
                          title="Select to aggregate across regions"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Selected RHB Dossier 1-to-1 Matrix Inspector */}
      {regionalRecords.length > 0 && viewMode === 'single' && selectedDossier && (
        <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-sm">
          <div className="bg-[#0f172a] text-white px-4 py-3 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 bg-amber-400 text-slate-950 rounded-lg shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-bold text-white truncate">
                    {selectedDossier.dspName || selectedDossier.subject}
                  </h4>
                  <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[10px] text-amber-300 shrink-0">
                    {selectedDossier.dspRefNumber}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-300 mt-0.5">
                  <span>{resolveSubmissionRegions(selectedDossier).join(', ') || selectedDossier.senderOrg}</span>
                  <span className="text-slate-500">•</span>
                  <span className="font-mono">{selectedDossier.dateSubmitted}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResendEmail}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                title="Resend official dossier via Email"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email</span>
              </button>

              <button
                type="button"
                onClick={handleResendWhatsApp}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                title="Resend official dossier via WhatsApp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={handleExportSelectedExcel}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition border border-slate-700"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>Export (.xlsx)</span>
              </button>
            </div>
          </div>

          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <div className="relative w-full sm:w-80">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search facility, zone, woreda, package..."
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-700">
              <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200">
                {filteredSelectedRows.length} Facilities
              </span>
              <span className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800">
                {formatNumber(selectedGrandTotal)} Units
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs select-text">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#0f172a] text-white text-[11px] font-bold uppercase tracking-wider">
                  <th className="bg-[#0f172a] text-slate-300 border border-slate-700 py-2.5 px-2.5 text-center w-12 align-middle">
                    S/N
                  </th>
                  <th className="bg-[#0f172a] text-slate-200 border border-slate-700 py-2.5 px-3 min-w-[95px] align-middle">
                    Date
                  </th>
                  <th className="bg-[#0f172a] text-slate-200 border border-slate-700 py-2.5 px-3 min-w-[115px] align-middle">
                    Region
                  </th>
                  <th className="bg-[#0f172a] text-slate-200 border border-slate-700 py-2.5 px-3 min-w-[120px] align-middle">
                    Zone
                  </th>
                  <th className="bg-[#0f172a] text-slate-200 border border-slate-700 py-2.5 px-3 min-w-[110px] align-middle">
                    Woreda
                  </th>
                  <th className="bg-[#0f172a] text-white border border-slate-700 py-2.5 px-3 min-w-[210px] align-middle">
                    Health Facility
                  </th>
                  <th className="bg-[#1e3a8a] text-blue-100 border border-slate-700 py-2.5 px-3 min-w-[110px] text-center align-middle">
                    Packages
                  </th>
                  {selectedColumns.map(col => (
                    <th
                      key={col.id}
                      className="bg-[#1e293b] text-slate-100 font-semibold normal-case tracking-normal border border-slate-700 py-2.5 px-3 text-left min-w-[145px] leading-snug align-middle"
                    >
                      {col.name}
                    </th>
                  ))}
                  <th className="bg-[#1e293b] text-amber-300 font-bold border border-slate-700 py-2.5 px-3 text-right min-w-[85px] align-middle">
                    Total
                  </th>
                </tr>
                <tr className="bg-slate-100 text-slate-600 text-[10px] font-mono">
                  <th className="bg-slate-100 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-2 text-center text-slate-400">
                    #
                  </th>
                  <th colSpan={5} className="bg-slate-100 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3"></th>
                  <th className="bg-blue-50/70 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3"></th>
                  {selectedColumns.map(col => (
                    <th
                      key={`code-${col.id}`}
                      className="bg-slate-100 text-indigo-700 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3 text-left font-bold tracking-tight"
                    >
                      {col.code}
                    </th>
                  ))}
                  <th className="bg-amber-50 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3 text-right font-sans text-[10px] font-bold uppercase text-amber-900">
                    Units
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white text-slate-800">
                {filteredSelectedRows.map((fac, idx) => {
                  const rowTotal = selectedColumns.reduce(
                    (s, c) => s + (Number(fac.quantities?.[c.id]) || 0),
                    0
                  );
                  return (
                    <tr
                      key={`${selectedDossier.id}-${fac.id}-${idx}`}
                      className="even:bg-slate-50/70 hover:bg-amber-50/50 transition-colors"
                    >
                      <td className="py-2.5 px-2.5 border border-slate-200 text-center font-mono tabular-nums font-medium text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {fac.date || selectedDossier.facilityMatrixData?.date || selectedDossier.dateSubmitted}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 font-semibold text-slate-900">{fac.region}</td>
                      <td className="py-2.5 px-3 border border-slate-200 text-slate-600">{fac.zone || ''}</td>
                      <td className="py-2.5 px-3 border border-slate-200 text-slate-600">{fac.woreda || ''}</td>
                      <td className="py-2.5 px-3 border border-slate-200 font-semibold text-slate-900">{fac.healthFacility}</td>
                      <td className="py-2.5 px-3 border border-slate-200 text-center">
                        {fac.packages ? (
                          <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 font-semibold text-[10px]">
                            {fac.packages}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      {selectedColumns.map(col => {
                        const qty = Number(fac.quantities?.[col.id]) || 0;
                        return (
                          <td
                            key={col.id}
                            className={`py-2.5 px-3 border border-slate-200 text-right font-mono tabular-nums ${
                              qty > 0 ? 'font-semibold text-slate-900' : 'text-slate-300'
                            }`}
                          >
                            {formatNumber(qty)}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 border border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900 bg-amber-50/60">
                        {formatNumber(rowTotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="sticky bottom-0 z-10">
                <tr className="bg-[#0f172a] text-white font-bold border-t-2 border-slate-700 text-xs">
                  <td colSpan={7} className="py-2.5 px-3 border border-slate-700 text-right uppercase tracking-wider text-[11px] text-amber-300">
                    TOTAL ({filteredSelectedRows.length} Facilities)
                  </td>
                  {selectedColumns.map(col => {
                    const colSum = selectedColumnTotals[col.id] || 0;
                    return (
                      <td
                        key={`sum-${col.id}`}
                        className={`py-2.5 px-3 border border-slate-700 text-right font-mono tabular-nums ${
                          colSum > 0 ? 'text-amber-300' : 'text-slate-400'
                        }`}
                      >
                        {formatNumber(colSum)}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-3 border border-slate-700 text-right font-mono tabular-nums text-emerald-400 bg-[#020617]">
                    {formatNumber(selectedGrandTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Optional Consolidated View Across Checked RHB Dossiers */}
      {regionalRecords.length > 0 && viewMode === 'consolidated' && (
        <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-sm">
          <div className="bg-[#0f172a] text-white px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                Selected RHBs Combined
              </h4>
              <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[10px] font-bold text-amber-300">
                {checkedDossierIds.length} Selected • {consolidated.facilityRows.length} Facilities • {consolidated.regionSummaries.length} Regions
              </span>
              {consolidated.regionSummaries.length > 0 && (
                <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-[10px] font-bold text-amber-200">
                  {consolidated.regionSummaries.map(rs => rs.region || 'Unlabeled').join(', ')}
                </span>
              )}
            </div>
            <span className="px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-400/30 text-xs font-mono font-bold text-emerald-300 tabular-nums">
              Total: {formatNumber(consolidated.grandTotalUnits)} Units
            </span>
          </div>
          {checkedDossierIds.length === 0 ? (
            <div className="p-8 text-center bg-slate-50/70 text-xs text-slate-600 font-semibold">
              Select one or more rows in the table above to view aggregated data.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1100px] text-xs select-text">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-[#0f172a] text-white text-[11px] font-bold uppercase tracking-wider">
                    <th className="bg-[#0f172a] text-slate-300 border border-slate-700 py-2.5 px-2.5 text-center w-12 align-middle">
                      S/N
                    </th>
                    <th className="bg-[#0f172a] text-slate-200 border border-slate-700 py-2.5 px-3 min-w-[125px] align-middle">
                      DSP Ref
                    </th>
                    <th className="bg-[#0f172a] text-slate-200 border border-slate-700 py-2.5 px-3 min-w-[95px] align-middle">
                      Date
                    </th>
                    <th className="bg-[#0f172a] text-slate-200 border border-slate-700 py-2.5 px-3 min-w-[115px] align-middle">
                      Region
                    </th>
                    <th className="bg-[#0f172a] text-slate-200 border border-slate-700 py-2.5 px-3 min-w-[120px] align-middle">
                      Zone
                    </th>
                    <th className="bg-[#0f172a] text-slate-200 border border-slate-700 py-2.5 px-3 min-w-[110px] align-middle">
                      Woreda
                    </th>
                    <th className="bg-[#0f172a] text-white border border-slate-700 py-2.5 px-3 min-w-[200px] align-middle">
                      Health Facility
                    </th>
                    <th className="bg-[#1e3a8a] text-blue-100 border border-slate-700 py-2.5 px-3 min-w-[100px] text-center align-middle">
                      Packages
                    </th>
                    {consolidated.unifiedColumns.map(col => (
                      <th
                        key={col.id}
                        className="bg-[#1e293b] text-slate-100 font-semibold normal-case tracking-normal border border-slate-700 py-2.5 px-3 text-left min-w-[145px] leading-snug align-middle"
                      >
                        {col.name}
                      </th>
                    ))}
                    <th className="bg-[#1e293b] text-amber-300 font-bold border border-slate-700 py-2.5 px-3 text-right min-w-[85px] align-middle">
                      Total
                    </th>
                  </tr>
                  <tr className="bg-slate-100 text-slate-600 text-[10px] font-mono">
                    <th className="bg-slate-100 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-2 text-center text-slate-400">
                      #
                    </th>
                    <th colSpan={6} className="bg-slate-100 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3"></th>
                    <th className="bg-blue-50/70 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3"></th>
                    {consolidated.unifiedColumns.map(col => (
                      <th
                        key={`c-code-${col.id}`}
                        className="bg-slate-100 text-indigo-700 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3 text-left font-bold tracking-tight"
                      >
                        {col.code}
                      </th>
                    ))}
                    <th className="bg-amber-50 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3 text-right font-sans text-[10px] font-bold uppercase text-amber-900">
                      Units
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white text-slate-800">
                  {consolidated.facilityRows.map((fac, idx) => (
                    <tr
                      key={`${fac.dspRefNumber}-${fac.id}-${idx}`}
                      className="even:bg-slate-50/70 hover:bg-amber-50/50 transition-colors"
                    >
                      <td className="py-2.5 px-2.5 border border-slate-200 text-center font-mono tabular-nums font-medium text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 font-mono text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                        {fac.dspRefNumber}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {fac.submissionDate}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 font-semibold text-slate-900">{fac.region}</td>
                      <td className="py-2.5 px-3 border border-slate-200 text-slate-600">{fac.zone}</td>
                      <td className="py-2.5 px-3 border border-slate-200 text-slate-600">{fac.woreda}</td>
                      <td className="py-2.5 px-3 border border-slate-200 font-semibold text-slate-900">{fac.healthFacility}</td>
                      <td className="py-2.5 px-3 border border-slate-200 text-center">
                        {fac.packages ? (
                          <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 font-semibold text-[10px]">
                            {fac.packages}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      {consolidated.unifiedColumns.map(col => {
                        const qty = Number(fac.quantities[col.id]) || 0;
                        return (
                          <td
                            key={col.id}
                            className={`py-2.5 px-3 border border-slate-200 text-right font-mono tabular-nums ${
                              qty > 0 ? 'font-semibold text-slate-900' : 'text-slate-300'
                            }`}
                          >
                            {formatNumber(qty)}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 border border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900 bg-amber-50/60">
                        {formatNumber(fac.rowTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="sticky bottom-0 z-10">
                  <tr className="bg-[#0f172a] font-bold text-white border-t-2 border-slate-700 text-xs">
                    <td colSpan={8} className="py-2.5 px-3 border border-slate-700 text-right uppercase tracking-wider text-[11px] text-amber-300">
                      TOTAL ({consolidated.facilityRows.length} Facilities)
                    </td>
                    {consolidated.unifiedColumns.map(col => {
                      const colSum = consolidated.columnTotals[col.id] || 0;
                      return (
                        <td
                          key={col.id}
                          className={`py-2.5 px-3 border border-slate-700 text-right font-mono tabular-nums ${
                            colSum > 0 ? 'text-amber-300' : 'text-slate-400'
                          }`}
                        >
                          {formatNumber(colSum)}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 border border-slate-700 text-right font-mono tabular-nums text-emerald-400 bg-[#020617]">
                      {formatNumber(consolidated.grandTotalUnits)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
