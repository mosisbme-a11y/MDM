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
  Minimize2,
  FolderArchive,
  ChevronDown,
  FileSpreadsheet,
  Paperclip,
  Trash2,
  Check,
  X,
  CheckCircle2,
  MapPin
} from 'lucide-react';
import {
  isRhbSubmittedToMohRecord,
  aggregateRhbSubmissionsToMoh,
  resolveSubmissionRegions
} from '../utils/rhbAggregation';
import { UserAccessScope, matchesRegionText } from '../utils/accessScope';
import { getDossierDisplayInfo } from '../utils/dspDisplayUtils';
import { getDspStatusDefinition } from '../utils/dspStatusDefinitions';

interface Props {
  records: DspWorkflowRecord[];
  onSelectSubTab?: (tab: EpssSubTab) => void;
  checkedDossierIds?: string[];
  onChangeCheckedDossierIds?: React.Dispatch<React.SetStateAction<string[]>>;
  accessScope?: UserAccessScope;
  onDeleteDossier?: (dossierId: string) => void;
}

export const RegionalSubmittedDataView: React.FC<Props> = ({
  records,
  onSelectSubTab,
  checkedDossierIds: controlledCheckedIds,
  onChangeCheckedDossierIds,
  accessScope,
  onDeleteDossier
}) => {
  const isRhbScopedUser = Boolean(
    accessScope &&
    !accessScope.isNational &&
    accessScope.scopeType === 'region' &&
    accessScope.regions.length > 0
  );

  const regionalRecords = useMemo(() => {
    const getSortTs = (r: DspWorkflowRecord): number => {
      if (r.createdAt) {
        const parsed = new Date(r.createdAt).getTime();
        if (!Number.isNaN(parsed)) return parsed;
      }
      const idMatch = String(r.id || '').match(/(\d{13})/);
      if (idMatch) {
        const idTs = Number(idMatch[1]);
        if (!Number.isNaN(idTs)) return idTs;
      }
      if (r.dateSubmitted) {
        const dateTs = new Date(r.dateSubmitted).getTime();
        if (!Number.isNaN(dateTs)) return dateTs;
      }
      return 0;
    };

    return records
      .filter(r => {
        if (!isRhbSubmittedToMohRecord(r)) return false;
        const statusLower = String(r.status || '').trim().toLowerCase();
        if (statusLower === 'draft' || statusLower === 'saved draft') return false;
        if (isRhbScopedUser && accessScope) {
          const rowMatch = (r.facilityMatrixData?.rows || []).some(row => matchesRegionText(row.region, accessScope));
          const targetMatch = (r.targetedRegions || []).some(reg => matchesRegionText(reg, accessScope));
          const orgMatch = matchesRegionText(r.senderOrg, accessScope);
          return rowMatch || targetMatch || orgMatch;
        }
        return true;
      })
      .sort((a, b) => getSortTs(b) - getSortTs(a));
  }, [records, isRhbScopedUser, accessScope]);

  const [selectedDossierId, setSelectedDossierId] = useState<string>(() => regionalRecords[0]?.id || '');
  const [internalCheckedIds, setInternalCheckedIds] = useState<string[]>([]);
  const checkedDossierIds = controlledCheckedIds !== undefined ? controlledCheckedIds : internalCheckedIds;
  const setCheckedDossierIds = onChangeCheckedDossierIds || setInternalCheckedIds;

  const [viewMode, setViewMode] = useState<'single' | 'consolidated'>('single');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [showDossiersList, setShowDossiersList] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleResendEmail = () => {
    if (!selectedDossier) return;
    const subject = encodeURIComponent(`[RESEND] Official RHB Breakdown Archive #${selectedDossier.dspRefNumber} - MOH Logistics Desk`);
    const body = encodeURIComponent(`Dear MOH Logistics Desk,\n\nResending official Regional Health Bureau Health Facility Breakdown Archive:\n- Ref No: ${selectedDossier.dspRefNumber}\n- Subject: ${selectedDossier.dspName || selectedDossier.subject}\n- Sender: ${selectedDossier.senderOrg}\n- Signatory: ${selectedDossier.signatory} (${selectedDossier.signatoryRole})\n- Total Facilities: ${filteredSelectedRows.length}\n- Total Units: ${selectedGrandTotal}\n- Date Submitted: ${selectedDossier.dateSubmitted}\n\nBest regards,\n${selectedDossier.senderOrg}`);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const handleResendWhatsApp = () => {
    if (!selectedDossier) return;
    const text = encodeURIComponent(`*🏥 MINISTRY OF HEALTH - LOGISTICS DESK*\n*RESEND OFFICIAL RHB BREAKDOWN ARCHIVE*\n*Ref No:* ${selectedDossier.dspRefNumber}\n*Region / Sender:* ${selectedDossier.senderOrg}\n*Facilities:* ${filteredSelectedRows.length} | *Units:* ${selectedGrandTotal}\n*Status:* Verified & Resent`);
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

  const exportDossierExcel = (dossier: DspWorkflowRecord | null) => {
    if (!dossier) return;
    const cols: RegionBreakdownColumn[] =
      dossier.facilityMatrixData?.columns && dossier.facilityMatrixData.columns.length > 0
        ? dossier.facilityMatrixData.columns
        : (dossier.itemsIncluded || []).map((it, idx) => ({
            id: `rhb-col-${idx}-${it.material}`,
            name: it.description,
            code: it.material
          }));

    let rows: RegionBreakdownRow[] = [];
    if (dossier.facilityMatrixData?.rows && dossier.facilityMatrixData.rows.length > 0) {
      rows = dossier.facilityMatrixData.rows;
    } else if (dossier.itemsIncluded && dossier.itemsIncluded.length > 0) {
      const qObj: Record<string, number> = {};
      cols.forEach((c, idx) => {
        qObj[c.id] = Number(dossier.itemsIncluded[idx]?.quantity) || 0;
      });
      rows = [
        {
          id: `${dossier.id}-summary`,
          date: dossier.dateSubmitted,
          region: dossier.targetedRegions?.[0] || '',
          zone: '',
          woreda: '',
          hub: '',
          healthFacility: '',
          packages: dossier.itemsIncluded[0]?.budgetSource || '',
          quantities: qObj
        }
      ];
    }
    if (isRhbScopedUser && accessScope) {
      rows = rows.filter(row => !row.region || matchesRegionText(row.region, accessScope));
    }

    const colSums: Record<string, number> = {};
    let totalUnits = 0;
    cols.forEach(c => {
      const sum = rows.reduce((acc, r) => acc + (Number(r.quantities?.[c.id]) || 0), 0);
      colSums[c.id] = sum;
      totalUnits += sum;
    });

    const header1 = [
      'S/N',
      'Date',
      'Region',
      'Zone',
      'Woreda',
      'Name of health facility',
      'List of Packages',
      ...cols.map(c => c.name),
      'Total'
    ];
    const header2 = ['', '', '', '', '', '', 'Packages', ...cols.map(c => c.code), 'Units'];
    const dataRows = rows.map((row, idx) => {
      const rTotal = cols.reduce((s, c) => s + (Number(row.quantities?.[c.id]) || 0), 0);
      return [
        idx + 1,
        row.date || dossier.facilityMatrixData?.date || dossier.dateSubmitted,
        row.region,
        row.zone,
        row.woreda,
        row.healthFacility,
        row.packages || '',
        ...cols.map(c => Number(row.quantities?.[c.id]) || 0),
        rTotal
      ];
    });
    const footerRow = [
      'TOTAL',
      '',
      '',
      '',
      '',
      `${rows.length} Facilities`,
      '',
      ...cols.map(c => colSums[c.id] || 0),
      totalUnits
    ];

    const ws = XLSX.utils.aoa_to_sheet([header1, header2, ...dataRows, footerRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'RHB_Submitted_Matrix');
    const safeRef = String(dossier.dspRefNumber || dossier.dspName || 'Archive').replace(/[^a-zA-Z0-9_-]/g, '_');
    XLSX.writeFile(wb, `RHB_to_MOH_Archive_${safeRef}.xlsx`);
    showToast(`✓ Downloaded Excel for ${dossier.dspName || dossier.dspRefNumber}`);
  };

  const handleDownloadDossierSummary = (dossier: DspWorkflowRecord) => {
    if (dossier.pdfFile && (dossier.pdfFile as any).blob) {
      const url = URL.createObjectURL((dossier.pdfFile as any).blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = dossier.pdfFile.name || 'RHB_Submitted_Archive.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(`✓ Downloaded attachment ${dossier.pdfFile.name}`);
      return;
    }

    const dspInfo = getDossierDisplayInfo(dossier);
    const regionsLabel = resolveSubmissionRegions(dossier).join(', ') || dossier.senderOrg || '-';
    const cols = dossier.facilityMatrixData?.columns || [];
    const rows = dossier.facilityMatrixData?.rows || [];
    const totalUnits = rows.length > 0
      ? rows.reduce((sum, r) => sum + cols.reduce((cs, c) => cs + (Number(r.quantities?.[c.id]) || 0), 0), 0)
      : (dossier.totalQuantity || 0);
    const statusDef = getDspStatusDefinition(dossier.status, dossier.subStage || '2.3', dossier.stage || 'rhb-to-moh');

    const content = [
      'DSP RECEIVED ARCHIVE SUMMARY (RHB -> MOH)',
      '=======================================',
      `DSP Name: ${dossier.dspName || dspInfo.dspName || '-'}`,
      `Reference Number: ${dossier.dspRefNumber || '-'}`,
      `Official Letter Ref: ${dossier.officialLetterRef || '-'}`,
      `Date Submitted: ${dossier.dateSubmitted || '-'}`,
      `Region(s): ${regionsLabel}`,
      `Sender Organization: ${dossier.senderOrg || dspInfo.organization || '-'}`,
      `Authorized Person: ${dossier.authorizedPerson || dossier.signatory || dspInfo.authorizedPerson || '-'}`,
      `Role: ${dossier.role || dossier.signatoryRole || dspInfo.role || '-'}`,
      `Status: ${statusDef.label}`,
      `Total Facilities: ${rows.length || dossier.targetedFacilitiesCount || 0}`,
      `Total Equipment Columns: ${cols.length || dossier.totalDevices || 0}`,
      `Total Units: ${totalUnits}`,
      '',
      'NOTES:',
      dossier.notes || '-'
    ].join('\n');

    const safeRef = String(dossier.dspRefNumber || dossier.dspName || 'Archive').replace(/[^a-zA-Z0-9_-]/g, '_');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `RHB_to_MOH_Summary_${safeRef}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded summary for ${dossier.dspName || dossier.dspRefNumber}`);
  };

  const handleExportSelectedExcel = () => {
    exportDossierExcel(selectedDossier);
  };

  return (
    <div className={`space-y-5 ${isFullScreen ? 'fixed inset-0 z-[60] w-screen h-screen bg-slate-50 p-4 md:p-6 overflow-y-auto' : ''}`}>
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* RECEIVED DOSSIERS FROM RHB ARCHIVE TABLE */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => setShowDossiersList(prev => !prev)}
          className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer text-left"
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <FolderArchive className="w-4 h-4 text-cyan-600 shrink-0" />
            <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Received Archives from RHB
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-cyan-100 text-cyan-900 border border-cyan-200">
              {regionalRecords.length} {regionalRecords.length === 1 ? 'Archive' : 'Archives'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-500 shrink-0 font-bold ml-2">
            <span>{showDossiersList ? 'Hide Archives' : 'Show Archives'}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showDossiersList ? 'rotate-180' : ''}`} />
          </div>
        </button>

        {showDossiersList && (
          <div className="p-4 border-t border-slate-200">
            {regionalRecords.length === 0 ? (
              <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-1.5">
                <FileText className="w-6 h-6 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-700">No RHB breakdown archives received yet.</p>
                <p className="text-[11px] text-slate-500">
                  Archives submitted by Regional Health Bureaus from <strong className="text-slate-700">Submit Breakdown to MOH</strong> will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto bg-white">
                <table className="w-full border-collapse text-left text-xs bg-white border border-slate-900">
                  <thead>
                    <tr className="bg-slate-100 text-slate-950 font-bold italic text-xs select-none">
                      <th className="py-2 px-3 w-12 border border-slate-900 text-center">S/N</th>
                      <th className="py-2 px-3 border border-slate-900 whitespace-nowrap">Date</th>
                      <th className="py-2 px-3 border border-slate-900">DSP Name</th>
                      <th className="py-2 px-3 border border-slate-900">Authorized Person</th>
                      <th className="py-2 px-3 border border-slate-900">Role</th>
                      <th className="py-2 px-3 border border-slate-900 text-center">Status</th>
                      <th className="py-2 px-3 border border-slate-900 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="font-medium text-slate-900">
                    {regionalRecords.map((dossier, idx) => {
                      const isSelected = selectedDossier?.id === dossier.id && viewMode === 'single';
                      const dspInfo = getDossierDisplayInfo(dossier, idx);
                      const regionsLabel = resolveSubmissionRegions(dossier).join(', ');
                      const statusDef = getDspStatusDefinition(
                        dossier.status,
                        dossier.subStage || '2.3',
                        dossier.stage || 'rhb-to-moh'
                      );
                      return (
                        <tr
                          key={dossier.id}
                          onClick={() => {
                            setSelectedDossierId(dossier.id);
                            setViewMode('single');
                          }}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-cyan-50/90' : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2 px-3 border border-slate-900 text-center font-mono font-bold">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 whitespace-nowrap font-mono text-slate-800">
                            {dossier.dateSubmitted || '-'}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 font-bold text-slate-950">
                            <div>{dossier.dspName || dspInfo.dspName || dossier.subject || dossier.dspRefNumber}</div>
                            {regionsLabel && (
                              <div className="inline-flex items-center gap-1 mt-0.5 mr-2 text-[10px] font-semibold text-amber-800">
                                <MapPin className="w-3 h-3" />
                                <span>{regionsLabel}</span>
                              </div>
                            )}
                            {dossier.pdfFile?.name && (
                              <div className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-medium text-amber-800">
                                <Paperclip className="w-3 h-3" />
                                <span>{dossier.pdfFile.name}</span>
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-slate-900">
                            {dossier.authorizedPerson || dossier.signatory || dspInfo.authorizedPerson || '-'}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-slate-800">
                            {dossier.role || dossier.signatoryRole || dspInfo.role || '-'}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusDef.badgeClasses}`}
                              title={statusDef.description}
                            >
                              {statusDef.label}
                            </span>
                          </td>
                          <td className="py-2 px-3 border border-slate-900" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedDossierId(dossier.id);
                                  setViewMode('single');
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition ${
                                  isSelected
                                    ? 'bg-cyan-500 text-white'
                                    : 'bg-slate-900 hover:bg-black text-white'
                                }`}
                              >
                                <Eye className="w-3 h-3" />
                                <span>{isSelected ? 'Viewing' : 'View'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => exportDossierExcel(dossier)}
                                className="p-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                                title="Download Archive Excel (.xlsx)"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadDossierSummary(dossier)}
                                className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 cursor-pointer"
                                title={dossier.pdfFile?.name ? `Download Attachment / Summary (${dossier.pdfFile.name})` : 'Download Archive Summary'}
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              {onDeleteDossier && (
                                confirmDeleteId === dossier.id ? (
                                  <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-300 rounded px-1 py-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDeleteDossier(dossier.id);
                                        if (selectedDossierId === dossier.id) setSelectedDossierId('');
                                        setConfirmDeleteId(null);
                                        showToast(`✓ Removed archive ${dossier.dspName || dossier.dspRefNumber}`);
                                      }}
                                      className="p-1 rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                                      title="Confirm Delete"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="p-1 rounded bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 cursor-pointer"
                                      title="Cancel"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(dossier.id)}
                                    className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                    title="Remove Archive"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {regionalRecords.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            {regionalRecords.length > 1 && (
              <>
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

                {viewMode === 'single' ? (
                  <select
                    value={selectedDossier?.id || ''}
                    onChange={(e) => {
                      setSelectedDossierId(e.target.value);
                      setViewMode('single');
                    }}
                    className="bg-white border border-slate-200 text-xs text-slate-700 font-bold rounded-lg px-2.5 py-1.5 cursor-pointer max-w-[260px]"
                  >
                    {regionalRecords.map((rec, idx) => (
                      <option key={rec.id} value={rec.id}>
                        #{idx + 1} {resolveSubmissionRegions(rec).join(', ') || rec.senderOrg} — {rec.dspName || rec.dspRefNumber}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {regionalRecords.map((rec) => {
                      const isChecked = checkedDossierIds.includes(rec.id);
                      const regionName = resolveSubmissionRegions(rec).join(', ') || rec.senderOrg || rec.dspRefNumber;
                      return (
                        <label
                          key={rec.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                            isChecked
                              ? 'bg-amber-50 border-amber-300 text-amber-900'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setCheckedDossierIds(prev => (prev.includes(rec.id) ? prev : [...prev, rec.id]));
                              } else {
                                setCheckedDossierIds(prev => prev.filter(id => id !== rec.id));
                              }
                            }}
                            className="w-3.5 h-3.5 accent-amber-500 rounded cursor-pointer"
                          />
                          <span>{regionName}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {onSelectSubTab && !isRhbScopedUser && (
              <button
                type="button"
                onClick={() => onSelectSubTab('dsp-moh-2-4')}
                className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-xs transition"
              >
                <span>Proceed to Breakdown Aggregation by RHB ({checkedDossierIds.length})</span>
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
      )}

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
                title="Resend official archive via Email"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email</span>
              </button>

              <button
                type="button"
                onClick={handleResendWhatsApp}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                title="Resend official archive via WhatsApp"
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
