import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Search,
  Send,
  Trash2,
  UserCheck,
  AlertCircle,
  MapPin,
  Maximize2,
  Minimize2,
  Edit2,
  Check,
  X
} from 'lucide-react';
import {
  DspWorkflowRecord,
  HealthFacilityRecord
} from '../types';
import { Stage4MatrixData, Stage4Row } from './Stage4MohSubmittedMatrixTable';
import { formatNumber } from '../utils/formatters';
import {
  aggregateRhbSubmissionsToMoh,
  isRhbSubmittedToMohRecord,
  resolveSubmissionRegions
} from '../utils/rhbAggregation';
import { getDspStatusDefinition } from '../utils/dspStatusDefinitions';

interface RhbBreakdownAggregationViewProps {
  records: DspWorkflowRecord[];
  setRecords: React.Dispatch<React.SetStateAction<DspWorkflowRecord[]>>;
  hfListItems?: HealthFacilityRecord[];
  selectedSubmissionIds?: string[];
  onChangeSelectedSubmissionIds?: React.Dispatch<React.SetStateAction<string[]>>;
  onTriggerCloudSync?: (
    successMsg: string,
    mutation: {
      type: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE' | 'DELIVERY_UPDATE' | 'DELETE' | 'MAINTENANCE_LOG';
      title: string;
      payload?: any;
    }
  ) => void;
  onNavigateToSubmitToMoh?: () => void;
  onProceedToEpss: (
    matrixData: Stage4MatrixData,
    summary: {
      regions: string[];
      facilityCount: number;
      columnCount: number;
      totalUnits: number;
      latestDate: string;
    }
  ) => void;
}

export const RhbBreakdownAggregationView: React.FC<RhbBreakdownAggregationViewProps> = ({
  records,
  setRecords,
  selectedSubmissionIds: controlledSelectedIds,
  onChangeSelectedSubmissionIds,
  onTriggerCloudSync,
  onNavigateToSubmitToMoh,
  onProceedToEpss
}) => {
  const [viewMode, setViewMode] = useState<'region-summary' | 'facility-matrix' | 'dossiers'>('region-summary');
  const [selectedFilterRegions, setSelectedFilterRegions] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [internalSelectedIds, setInternalSelectedIds] = useState<string[]>([]);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [editingRegionId, setEditingRegionId] = useState<string | null>(null);
  const [editingRegionValue, setEditingRegionValue] = useState<string>('');

  const selectedIds = controlledSelectedIds !== undefined ? controlledSelectedIds : internalSelectedIds;
  const setSelectedIds = onChangeSelectedSubmissionIds || setInternalSelectedIds;

  const allSubmissions = useMemo(
    () =>
      (records || [])
        .filter(isRhbSubmittedToMohRecord)
        .sort((a, b) => new Date(b.dateSubmitted).getTime() - new Date(a.dateSubmitted).getTime()),
    [records]
  );

  React.useEffect(() => {
    const validIds = new Set(allSubmissions.map((r) => r.id));
    setSelectedIds((prev) => {
      const pruned = prev.filter((id) => validIds.has(id));
      return pruned.length === prev.length ? prev : pruned;
    });
  }, [allSubmissions]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Aggregate strictly the RHB submissions checked/selected by the user (and never include Hub in MOH DSP Management)
  const aggregation = useMemo(
    () => aggregateRhbSubmissionsToMoh(records, selectedIds),
    [records, selectedIds]
  );
  const {
    submissions,
    unifiedColumns,
    facilityRows,
    regionSummaries,
    latestDate
  } = aggregation;

  const activeRegionNames = useMemo(
    () => regionSummaries.map((rs) => rs.region).filter(Boolean),
    [regionSummaries]
  );

  // Always show ALL selected regions immediately whenever the user checks/unchecks submissions
  const selectedIdsKey = useMemo(() => [...selectedIds].sort().join('|'), [selectedIds]);
  React.useEffect(() => {
    setSelectedFilterRegions([]);
  }, [selectedIdsKey]);

  // Prune any filter region that is no longer present after an inline region rename
  React.useEffect(() => {
    setSelectedFilterRegions((prev) => {
      if (prev.length === 0) return prev;
      const activeLower = new Set(activeRegionNames.map((r) => r.toLowerCase()));
      const next = prev.filter((r) => activeLower.has(r.toLowerCase()));
      return next.length === prev.length ? prev : next;
    });
  }, [activeRegionNames]);

  const toggleFilterRegion = (regionName: string) => {
    setSelectedFilterRegions((prev) => {
      const lower = regionName.toLowerCase();
      if (prev.some((r) => r.toLowerCase() === lower)) {
        return prev.filter((r) => r.toLowerCase() !== lower);
      }
      return [...prev, regionName];
    });
  };

  const handleSaveSubmissionRegion = (recId: string) => {
    const trimmed = editingRegionValue.trim();
    if (!trimmed) {
      showToast('Region name cannot be empty.');
      return;
    }
    setRecords((prev) =>
      prev.map((rec) => {
        if (rec.id !== recId) return rec;
        const nextMatrix = rec.facilityMatrixData
          ? {
              ...rec.facilityMatrixData,
              region: trimmed,
              rows: (rec.facilityMatrixData.rows || []).map((row) => ({
                ...row,
                region: trimmed
              }))
            }
          : undefined;
        return {
          ...rec,
          targetedRegions: [trimmed],
          facilityMatrixData: nextMatrix
        };
      })
    );
    setEditingRegionId(null);
    setEditingRegionValue('');
    onTriggerCloudSync?.(`Updated region name to "${trimmed}" during aggregation`, {
      type: 'UPDATE',
      title: `Updated Region Name: ${trimmed}`
    });
    showToast(`✓ Updated region name to "${trimmed}" for aggregation.`);
  };

  const selectedFilterRegionSet = useMemo(
    () => new Set(selectedFilterRegions.map((r) => r.toLowerCase())),
    [selectedFilterRegions]
  );

  const filteredRegionSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return regionSummaries.filter((rs) => {
      if (
        selectedFilterRegionSet.size > 0 &&
        !selectedFilterRegionSet.has((rs.region || '').toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        rs.region.toLowerCase().includes(q) ||
        rs.dspRefs.some((d) => d.toLowerCase().includes(q)) ||
        rs.dspNames.some((d) => d.toLowerCase().includes(q)) ||
        rs.officialLetterRefs.some((d) => d.toLowerCase().includes(q)) ||
        rs.senderOrgs.some((d) => d.toLowerCase().includes(q)) ||
        rs.signatories.some((d) => d.toLowerCase().includes(q)) ||
        rs.zones.some((d) => d.toLowerCase().includes(q)) ||
        rs.woredas.some((d) => d.toLowerCase().includes(q)) ||
        rs.packages.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [regionSummaries, selectedFilterRegionSet, searchQuery]);

  const filteredFacilityRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return facilityRows.filter((row) => {
      if (
        selectedFilterRegionSet.size > 0 &&
        !selectedFilterRegionSet.has((row.region || '').toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        row.region.toLowerCase().includes(q) ||
        row.zone.toLowerCase().includes(q) ||
        row.woreda.toLowerCase().includes(q) ||
        row.healthFacility.toLowerCase().includes(q) ||
        (row.customerDescription || '').toLowerCase().includes(q) ||
        (row.customerId || '').toLowerCase().includes(q) ||
        row.packages.toLowerCase().includes(q) ||
        row.dspRefNumber.toLowerCase().includes(q) ||
        row.dspName.toLowerCase().includes(q) ||
        row.officialLetterRef.toLowerCase().includes(q) ||
        row.senderOrg.toLowerCase().includes(q) ||
        row.signatory.toLowerCase().includes(q)
      );
    });
  }, [facilityRows, selectedFilterRegionSet, searchQuery]);

  const filteredColumnTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    unifiedColumns.forEach((col) => {
      totals[col.id] = filteredFacilityRows.reduce((sum, r) => sum + (Number(r.quantities[col.id]) || 0), 0);
    });
    return totals;
  }, [unifiedColumns, filteredFacilityRows]);

  const filteredGrandTotal = useMemo(() => {
    return Object.values(filteredColumnTotals).reduce((sum, v) => sum + v, 0);
  }, [filteredColumnTotals]);

  const handleInspectRegion = (regionName: string) => {
    setSelectedFilterRegions(regionName ? [regionName] : []);
    setViewMode('facility-matrix');
  };

  const handleProceed = () => {
    if (filteredFacilityRows.length === 0 || unifiedColumns.length === 0) {
      showToast('Select at least one RHB submission with facilities to forward to 2.5.');
      return;
    }

    const stage4Rows: Stage4Row[] = filteredFacilityRows.map((r, idx) => ({
      id: `s4-aggr-${idx}-${Date.now()}`,
      date: r.submissionDate !== '-' ? r.submissionDate : latestDate,
      region: r.region,
      zone: r.zone,
      woreda: r.woreda,
      healthFacility: r.healthFacility || r.customerDescription || '',
      packages: r.packages || '',
      quantities: { ...r.quantities }
    }));

    const selectedRegionsList = Array.from(new Set(filteredFacilityRows.map((r) => r.region).filter(Boolean)));
    const stage4Matrix: Stage4MatrixData = {
      date: latestDate,
      region: selectedRegionsList.join(', '),
      columns: unifiedColumns.map((c) => ({ id: c.id, name: c.name, code: c.code })),
      rows: stage4Rows
    };

    onProceedToEpss(stage4Matrix, {
      regions: selectedRegionsList,
      facilityCount: stage4Rows.length,
      columnCount: unifiedColumns.length,
      totalUnits: filteredGrandTotal,
      latestDate
    });
  };

  const handleExportExcel = () => {
    if (filteredFacilityRows.length === 0) {
      showToast('Nothing to export — select at least one RHB submission first.');
      return;
    }

    const wb = XLSX.utils.book_new();

    // Sheet 1: Selected Regions Summary Table (No Hub column in MOH DSP Management)
    const sumHeader1 = [
      'S/N',
      'Region',
      'Submission Date',
      'DSP Ref Number',
      'DSP Name / Subject',
      'Official Letter Ref',
      'Sender Organization',
      'Authorized Signatory',
      'Zones Covered',
      'Woredas Covered',
      'Health Facilities Count',
      'List of Packages',
      ...unifiedColumns.map((c) => c.name),
      'Region Total Units',
      'Status'
    ];
    const sumHeader2 = [
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      ...unifiedColumns.map((c) => c.code),
      '',
      ''
    ];
    const sumRows = filteredRegionSummaries.map((rs, i) => [
      i + 1,
      rs.region,
      rs.latestDate,
      rs.dspRefs.join('; ') || '',
      rs.dspNames.join('; ') || '',
      rs.officialLetterRefs.join('; ') || '',
      rs.senderOrgs.join('; ') || '',
      rs.signatories.join('; ') || '',
      `${rs.zones.length} (${rs.zones.join(', ')})`,
      `${rs.woredas.length} (${rs.woredas.join(', ')})`,
      rs.facilityCount,
      rs.packages.join(', ') || '',
      ...unifiedColumns.map((c) => rs.columnTotals[c.id] || 0),
      rs.totalUnits,
      rs.statuses.join('; ') || ''
    ]);
    const sumTotalRow = [
      '',
      `NATIONAL TOTAL (${filteredRegionSummaries.length} Regions)`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      filteredFacilityRows.length,
      '',
      ...unifiedColumns.map((c) => filteredColumnTotals[c.id] || 0),
      filteredGrandTotal,
      ''
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet([sumHeader1, sumHeader2, ...sumRows, sumTotalRow]);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Selected_Region_Summary');

    // Sheet 2: Consolidated Facility Matrix (No Hub column in MOH DSP Management)
    const facHeader1 = [
      'S/N',
      'Date',
      'DSP Ref Number',
      'DSP Name',
      'Official Letter Ref',
      'Sender Org',
      'Authorized Signatory',
      'Region',
      'Zone',
      'Woreda',
      'Name of health facility',
      'Customer ID',
      'List of Packages',
      ...unifiedColumns.map((c) => c.name),
      'Row Total',
      'Status'
    ];
    const facHeader2 = [
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'List of Packages',
      ...unifiedColumns.map((c) => c.code),
      '',
      ''
    ];
    const facRows = filteredFacilityRows.map((row, idx) => [
      idx + 1,
      row.submissionDate,
      row.dspRefNumber,
      row.dspName,
      row.officialLetterRef,
      row.senderOrg,
      row.signatoryRole && row.signatoryRole !== '-' ? `${row.signatory} (${row.signatoryRole})` : row.signatory,
      row.region,
      row.zone,
      row.woreda,
      row.healthFacility,
      row.customerId || '',
      row.packages,
      ...unifiedColumns.map((c) => row.quantities[c.id] || 0),
      row.rowTotal,
      row.status
    ]);
    const facTotalRow = [
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'GRAND TOTAL',
      '',
      '',
      `${filteredFacilityRows.length} Facilities`,
      '',
      '',
      ...unifiedColumns.map((c) => filteredColumnTotals[c.id] || 0),
      filteredGrandTotal,
      ''
    ];
    const wsFacilities = XLSX.utils.aoa_to_sheet([facHeader1, facHeader2, ...facRows, facTotalRow]);
    XLSX.utils.book_append_sheet(wb, wsFacilities, 'Selected_Facilities_Matrix');

    XLSX.writeFile(wb, `MOH_RHB_Breakdown_Aggregation_${new Date().toISOString().split('T')[0]}.xlsx`);
    showToast('✓ Exported Selected RHB Aggregation Workbook (.xlsx)');
  };

  const handleRemoveDossier = (id: string) => {
    setRecords((prev) => prev.filter((r) => r.id !== id));
    setSelectedIds((prev) => prev.filter((sid) => sid !== id));
    showToast('Removed RHB dossier from aggregation.');
  };

  return (
    <div className={`space-y-5 ${isFullScreen ? 'fixed inset-0 z-[60] w-screen h-screen bg-slate-50 p-4 md:p-6 overflow-y-auto' : ''}`}>
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl border border-slate-700 flex items-center gap-2 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Dark Navy Hero Header matching Workflow UI */}
      <div className="bg-[#0B1527] text-white rounded-2xl p-5 shadow-lg border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]" />
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
              Sub-step 2.4 • Ministry of Health Aggregation
            </span>
            <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[10px] font-bold text-amber-200">
              {selectedIds.length} / {allSubmissions.length} RHB Selected
            </span>
            {activeRegionNames.length > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-[10px] font-black text-amber-200">
                Regions: {activeRegionNames.join(', ')}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredFacilityRows.length === 0}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-sm"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Selected Excel</span>
          </button>

          <button
            type="button"
            onClick={handleProceed}
            disabled={filteredFacilityRows.length === 0}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-md border-b-4 border-amber-700 active:border-b-0 active:translate-y-[2px] transition"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              Proceed to 2.5 ({filteredRegionSummaries.length} Region{filteredRegionSummaries.length !== 1 ? 's' : ''} • {filteredFacilityRows.length} HFs)
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Explicit RHB Dossier Selection Panel (Only Checked Items Are Aggregated) */}
      {allSubmissions.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-amber-600" />
              <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                Select RHB Submissions to Aggregate ({selectedIds.length} of {allSubmissions.length} Selected)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(allSubmissions.map((r) => r.id))}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer transition"
              >
                Select All ({allSubmissions.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-bold cursor-pointer transition"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {allSubmissions.map((rec) => {
              const isChecked = selectedIds.includes(rec.id);
              const resolvedRegions = resolveSubmissionRegions(rec);
              const regionLabel = resolvedRegions.join(', ') || 'RHB';
              const facCount = rec.facilityMatrixData?.rows?.length || rec.targetedFacilitiesCount || 0;
              const isEditingThis = editingRegionId === rec.id;
              return (
                <div
                  key={rec.id}
                  onClick={() => {
                    if (isEditingThis) return;
                    if (isChecked) {
                      setSelectedIds((prev) => prev.filter((id) => id !== rec.id));
                    } else {
                      setSelectedIds((prev) => (prev.includes(rec.id) ? prev : [...prev, rec.id]));
                    }
                  }}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition cursor-pointer select-none ${
                    isChecked
                      ? 'bg-amber-50/70 border-amber-400 shadow-2xs'
                      : 'bg-slate-50/60 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds((prev) => (prev.includes(rec.id) ? prev : [...prev, rec.id]));
                      } else {
                        setSelectedIds((prev) => prev.filter((id) => id !== rec.id));
                      }
                    }}
                    className="mt-0.5 w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      {isEditingThis ? (
                        <div
                          className="flex items-center gap-1 flex-1 min-w-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={editingRegionValue}
                            onChange={(e) => setEditingRegionValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveSubmissionRegion(rec.id);
                              if (e.key === 'Escape') {
                                setEditingRegionId(null);
                                setEditingRegionValue('');
                              }
                            }}
                            placeholder="Region name..."
                            autoFocus
                            className="w-full min-w-0 bg-white border border-amber-400 rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveSubmissionRegion(rec.id)}
                            className="p-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shrink-0"
                            title="Save region name"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRegionId(null);
                              setEditingRegionValue('');
                            }}
                            className="p-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer shrink-0"
                            title="Cancel"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="font-black text-slate-900 truncate">{regionLabel}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingRegionId(rec.id);
                              setEditingRegionValue(regionLabel === 'RHB' ? '' : regionLabel);
                            }}
                            className="p-0.5 rounded text-slate-400 hover:text-amber-700 hover:bg-amber-100 cursor-pointer shrink-0 transition"
                            title="Update region name for aggregation"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">{rec.dateSubmitted}</span>
                    </div>
                    <div className="text-[11px] font-semibold text-amber-900 truncate">
                      {rec.dspName || rec.subject || rec.dspRefNumber}
                    </div>
                    <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                      {rec.dspRefNumber} • {facCount} HFs • {formatNumber(rec.totalQuantity)} Units
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Controls & View Switcher */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setViewMode('region-summary')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'region-summary'
                ? 'bg-[#0B1527] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Selected Regions Summary ({filteredRegionSummaries.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('facility-matrix')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'facility-matrix'
                ? 'bg-[#0B1527] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-400" />
            <span>Selected Facilities Matrix ({filteredFacilityRows.length})</span>
          </button>

        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search region, facility, zone, letter ref..."
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsFullScreen((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
            title={isFullScreen ? 'Exit full screen' : 'Expand full screen'}
          >
            {isFullScreen ? <Minimize2 className="w-4 h-4 text-amber-600" /> : <Maximize2 className="w-4 h-4 text-slate-600" />}
            <span>{isFullScreen ? 'Exit Full' : 'Expand'}</span>
          </button>
        </div>

        {/* Multi-Select Region Filter Strip (Shows every selected region even when DSP Name is identical) */}
        {regionSummaries.length > 0 && (
          <div className="w-full pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 mr-1">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span>Regions:</span>
            </span>
            <button
              type="button"
              onClick={() => setSelectedFilterRegions([])}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                selectedFilterRegions.length === 0
                  ? 'bg-[#0B1527] text-amber-300 border-[#0B1527] shadow-2xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              All Selected ({regionSummaries.length})
            </button>
            {regionSummaries.map((rs, idx) => {
              const displayReg = rs.region || 'Unlabeled';
              const isActive = selectedFilterRegionSet.has((rs.region || '').toLowerCase());
              return (
                <button
                  key={`${rs.region || 'unlabeled'}-${rs.sourceRecordIds.join('-')}-${idx}`}
                  type="button"
                  onClick={() => toggleFilterRegion(rs.region)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-amber-100 text-amber-950 border-amber-400 shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-amber-300 hover:bg-amber-50/60'
                  }`}
                  title={`Toggle ${displayReg} (${rs.facilityCount} Facilities • ${formatNumber(rs.totalUnits)} Units)`}
                >
                  <MapPin className={`w-3 h-3 ${isActive ? 'text-amber-700' : 'text-slate-400'}`} />
                  <span>{displayReg}</span>
                  <span className="font-mono text-[10px] text-slate-500">({rs.facilityCount})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Empty State vs Data Tables */}
      {allSubmissions.length === 0 ? (
        <div className="bg-white border-2 border-dashed border-slate-200 rounded-2xl p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6 text-amber-600" />
          </div>
          <div className="space-y-1 max-w-lg mx-auto">
            <h3 className="text-base font-black text-slate-900">
              No Individual RHB Submissions Found for MOH Yet
            </h3>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {onNavigateToSubmitToMoh && (
              <button
                type="button"
                onClick={onNavigateToSubmitToMoh}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Send className="w-4 h-4" />
                <span>Go to 3.2 Submit Breakdown to MOH</span>
              </button>
            )}
          </div>
        </div>
      ) : submissions.length === 0 ? (
        <div className="bg-white border-2 border-dashed border-amber-200 rounded-2xl p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-5 h-5 text-amber-600" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-sm font-black text-slate-900">
              No RHB Submissions Selected Yet
            </h3>
            <p className="text-xs text-slate-500">
              Check one or more RHB dossiers above (or in 2.3 Breakdown Received from RHB) to aggregate only what you select.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={() => setSelectedIds(allSubmissions.map((r) => r.id))}
              className="px-4 py-2 rounded-xl bg-[#0B1527] hover:bg-black text-amber-400 text-xs font-black cursor-pointer transition shadow-sm"
            >
              Select All ({allSubmissions.length} Submissions)
            </button>
          </div>
        </div>
      ) : viewMode === 'region-summary' ? (
        /* MODE 1: SMART ALL-REGION SUMMARY TABLE WITH EVERY COLUMN */
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0B1527]" />
              <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                All-Region Aggregated Summary (RHB → MOH)
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                {filteredRegionSummaries.length} Regions • {unifiedColumns.length} Equipment Columns
              </span>
            </div>
            <span className="text-[11px] text-slate-500 font-medium">
              Click <strong>Inspect Facilities</strong> on any region to view every individual health facility row
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                {/* Tier 1 Header: Metadata + Equipment Names */}
                <tr className="border-b border-slate-300 bg-[#0B1527] text-white">
                  <th className="p-2.5 border-r border-slate-700 text-center w-10 font-mono">S/N</th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[130px]">Region</th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[100px]">Date</th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[150px]">DSP Ref / Name</th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[120px]">Official Letter Ref</th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[170px]">Sender Org & Signatory</th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[130px]">Zones</th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[130px]">Woredas</th>
                  <th className="p-2.5 border-r border-slate-700 text-center min-w-[85px]">Facilities</th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[110px]">List of Packages</th>
                  {unifiedColumns.map((col) => (
                    <th
                      key={col.id}
                      className="p-2.5 border-r border-slate-700 bg-[#16233B] text-amber-100 min-w-[160px] font-semibold leading-tight"
                    >
                      <div title={col.name}>
                        {col.name}
                      </div>
                    </th>
                  ))}
                  <th className="p-2.5 border-r border-slate-700 text-right min-w-[100px] bg-amber-500 text-slate-950 font-black">
                    Region Total
                  </th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[120px]">Status</th>
                  <th className="p-2.5 text-center min-w-[110px]">Action</th>
                </tr>

                {/* Tier 2 Header: SAP Material Codes */}
                <tr className="border-b-2 border-slate-300 bg-slate-100 text-[10px] font-mono text-slate-600">
                  <th className="p-1.5 border-r border-slate-300"></th>
                  <th className="p-1.5 border-r border-slate-300 text-slate-500 font-sans">Submitted RHB</th>
                  <th className="p-1.5 border-r border-slate-300">YYYY-MM-DD</th>
                  <th className="p-1.5 border-r border-slate-300">Ref / Dossier</th>
                  <th className="p-1.5 border-r border-slate-300">Letter No.</th>
                  <th className="p-1.5 border-r border-slate-300">Signatory & Role</th>
                  <th className="p-1.5 border-r border-slate-300">Zone(s)</th>
                  <th className="p-1.5 border-r border-slate-300">Woreda(s)</th>
                  <th className="p-1.5 border-r border-slate-300 text-center">HF Count</th>
                  <th className="p-1.5 border-r border-slate-300 text-center bg-blue-50 text-blue-800">Packages</th>
                  {unifiedColumns.map((col) => (
                    <th
                      key={`code-${col.id}`}
                      className="p-1.5 border-r border-slate-300 bg-white text-indigo-700 font-bold text-left"
                    >
                      {col.code}
                    </th>
                  ))}
                  <th className="p-1.5 border-r border-slate-300 text-right bg-amber-50 text-amber-900 font-black">
                    Units
                  </th>
                  <th className="p-1.5 border-r border-slate-300">MOH Review</th>
                  <th className="p-1.5 text-center">Drill-down</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredRegionSummaries.map((rs, idx) => (
                  <tr key={`${rs.region || 'unlabeled'}-${rs.sourceRecordIds.join('-')}-${idx}`} className="hover:bg-amber-50/40 transition-colors">
                    <td className="p-2.5 border-r border-slate-200 text-center font-mono font-bold text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 font-black text-slate-900">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>{rs.region}</span>
                      </div>
                      <div className="text-[10px] font-mono font-semibold text-slate-400 mt-0.5">
                        {rs.dossierCount} dossier{rs.dossierCount !== 1 ? 's' : ''}
                      </div>
                    </td>
                    <td className="p-2.5 border-r border-slate-200 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                      {rs.latestDate}
                    </td>
                    <td className="p-2.5 border-r border-slate-200">
                      <div className="font-mono font-bold text-[11px] text-indigo-700">
                        {rs.dspRefs.join(', ') || ''}
                      </div>
                      <div className="text-[10px] text-slate-500 line-clamp-1" title={rs.dspNames.join(', ')}>
                        {rs.dspNames.join(', ') || ''}
                      </div>
                    </td>
                    <td className="p-2.5 border-r border-slate-200 font-mono text-[11px] text-slate-700">
                      {rs.officialLetterRefs.join(', ') || ''}
                    </td>
                    <td className="p-2.5 border-r border-slate-200">
                      <div className="font-bold text-slate-800 text-[11px]">{rs.senderOrgs.join(', ') || ''}</div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <UserCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span className="truncate max-w-[160px]" title={rs.signatories.join(', ')}>
                          {rs.signatories.join(', ') || ''}
                        </span>
                      </div>
                    </td>
                    <td className="p-2.5 border-r border-slate-200">
                      <span className="font-bold text-slate-800">{rs.zones.length}</span>{' '}
                      <span className="text-[10px] text-slate-500">
                        ({rs.zones.slice(0, 2).join(', ')}
                        {rs.zones.length > 2 ? ` +${rs.zones.length - 2}` : ''})
                      </span>
                    </td>
                    <td className="p-2.5 border-r border-slate-200">
                      <span className="font-bold text-slate-800">{rs.woredas.length}</span>{' '}
                      <span className="text-[10px] text-slate-500">
                        ({rs.woredas.slice(0, 2).join(', ')}
                        {rs.woredas.length > 2 ? ` +${rs.woredas.length - 2}` : ''})
                      </span>
                    </td>
                    <td className="p-2.5 border-r border-slate-200 text-center">
                      <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 font-mono font-black">
                        {rs.facilityCount}
                      </span>
                    </td>
                    <td className="p-2.5 border-r border-slate-200 bg-blue-50/40">
                      <div className="flex flex-wrap gap-1">
                        {rs.packages.map((pkg) => (
                          <span
                            key={pkg}
                            className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 font-bold text-[10px]"
                          >
                            {pkg}
                          </span>
                        ))}
                      </div>
                    </td>
                    {unifiedColumns.map((col) => {
                      const val = rs.columnTotals[col.id] || 0;
                      return (
                        <td
                          key={`${rs.region}-${col.id}`}
                          className={`p-2.5 border-r border-slate-200 text-right font-mono ${
                            val > 0 ? 'font-black text-slate-900' : 'text-slate-300'
                          }`}
                        >
                          {val > 0 ? formatNumber(val) : '0'}
                        </td>
                      );
                    })}
                    <td className="p-2.5 border-r border-slate-200 text-right font-mono font-black text-emerald-800 bg-emerald-50/40">
                      {formatNumber(rs.totalUnits)}
                    </td>
                    <td className="p-2.5 border-r border-slate-200">
                      {(() => {
                        const statusDef = getDspStatusDefinition(rs.statuses[0] || 'Returned to MOH', '3.2', 'rhb-to-moh');
                        return (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${statusDef.badgeClasses}`}
                            title={statusDef.description}
                          >
                            {statusDef.label}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="p-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleInspectRegion(rs.region)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#0B1527] hover:text-white text-slate-700 font-bold text-[11px] transition cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                  <td colSpan={8} className="p-3 border-r border-slate-300 text-right uppercase tracking-wider text-[11px]">
                    National Aggregated Total ({filteredRegionSummaries.length} Regions)
                  </td>
                  <td className="p-3 border-r border-slate-300 text-center font-mono text-purple-900">
                    {formatNumber(filteredFacilityRows.length)} HFs
                  </td>
                  <td className="p-3 border-r border-slate-300"></td>
                  {unifiedColumns.map((col) => (
                    <td
                      key={`sum-tot-${col.id}`}
                      className="p-3 border-r border-slate-300 text-right font-mono text-indigo-900 bg-amber-50/70"
                    >
                      {formatNumber(
                        filteredRegionSummaries.reduce((s, r) => s + (r.columnTotals[col.id] || 0), 0)
                      )}
                    </td>
                  ))}
                  <td className="p-3 border-r border-slate-300 text-right font-mono text-emerald-900 bg-emerald-100">
                    {formatNumber(
                      filteredRegionSummaries.reduce((s, r) => s + r.totalUnits, 0)
                    )}
                  </td>
                  <td colSpan={2} className="p-3 bg-slate-100"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : viewMode === 'facility-matrix' ? (
        /* MODE 2: CONSOLIDATED ALL-FACILITY MATRIX (ZERO COLUMNS OMITTED) */
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-indigo-700" />
              <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                Consolidated Health Facility Breakdown Matrix (Every Column Sent by RHBs)
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200">
                {filteredFacilityRows.length} Facilities • {unifiedColumns.length} Equipment Columns
              </span>
            </div>
            {selectedFilterRegions.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedFilterRegions([])}
                className="text-xs font-bold text-amber-700 hover:text-amber-900 underline cursor-pointer"
              >
                Show All Selected Regions ({regionSummaries.length})
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-[#0B1527] text-white">
                  <th className="p-2.5 border-r border-slate-700 text-center w-10 font-mono">S/N</th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[95px]">Date</th>
                  <th className="p-2.5 border-r border-slate-700 bg-[#fed7aa] text-slate-900 font-bold min-w-[115px]">Region</th>
                  <th className="p-2.5 border-r border-slate-700 bg-[#fed7aa] text-slate-900 font-bold min-w-[120px]">Zone</th>
                  <th className="p-2.5 border-r border-slate-700 bg-[#fef08a] text-slate-900 font-bold min-w-[90px]">Woreda</th>
                  <th className="p-2.5 border-r border-slate-700 bg-[#fed7aa] text-slate-900 font-bold min-w-[210px]">
                    Name of health facility
                  </th>
                  <th className="p-2.5 border-r border-slate-700 bg-[#dbeafe] text-slate-900 font-bold min-w-[110px] text-center">
                    List of Packages
                  </th>
                  {unifiedColumns.map((col) => (
                    <th
                      key={`fac-h-${col.id}`}
                      className="p-2.5 border-r border-slate-700 bg-[#fed7aa] text-slate-900 font-semibold min-w-[160px] leading-tight"
                    >
                      <div title={col.name}>
                        {col.name}
                      </div>
                    </th>
                  ))}
                  <th className="p-2.5 border-r border-slate-700 bg-amber-500 text-slate-950 font-black text-right min-w-[90px]">
                    Row Total
                  </th>
                  <th className="p-2.5 min-w-[115px]">Status</th>
                </tr>

                <tr className="border-b-2 border-slate-300 bg-slate-50 text-[10px] font-mono">
                  <th className="p-1.5 border-r border-slate-300"></th>
                  <th className="p-1.5 border-r border-slate-300"></th>
                  <th className="p-1.5 border-r border-slate-300 bg-[#ffedd5]"></th>
                  <th className="p-1.5 border-r border-slate-300 bg-[#ffedd5]"></th>
                  <th className="p-1.5 border-r border-slate-300 bg-[#fef9c3]"></th>
                  <th className="p-1.5 border-r border-slate-300 bg-[#ffedd5] text-slate-500">Customer Description / ID</th>
                  <th className="p-1.5 border-r border-slate-300 bg-[#dbeafe] text-blue-900 text-center">List of Packages</th>
                  {unifiedColumns.map((col) => (
                    <th
                      key={`fac-c-${col.id}`}
                      className="p-1.5 border-r border-slate-300 bg-white text-indigo-700 font-bold text-left"
                    >
                      {col.code}
                    </th>
                  ))}
                  <th className="p-1.5 border-r border-slate-300 bg-amber-50 text-right text-amber-900 font-bold">Units</th>
                  <th className="p-1.5"></th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredFacilityRows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-2 border-r border-slate-200 text-center font-mono text-slate-400 font-bold">
                      {idx + 1}
                    </td>
                    <td className="p-2 border-r border-slate-200 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {row.submissionDate}
                    </td>
                    <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{row.region}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">{row.zone}</td>
                    <td className="p-2 border-r border-slate-200 text-center font-mono text-slate-700">{row.woreda}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">
                      <div>{(row.healthFacility || '').replace(/\s*\[ID:\s*[^\]]*\]/gi, '').replace(/\s+#\d+\b/g, '').trim()}</div>
                    </td>
                    <td className="p-2 border-r border-slate-200 text-center bg-[#eff6ff] font-bold text-blue-900">
                      {row.packages}
                    </td>
                    {unifiedColumns.map((col) => {
                      const q = Number(row.quantities[col.id]) || 0;
                      return (
                        <td
                          key={`${row.id}-${col.id}`}
                          className={`p-2 border-r border-slate-200 text-right font-mono ${
                            q > 0 ? 'font-bold text-slate-900' : 'text-slate-300'
                          }`}
                        >
                          {q}
                        </td>
                      );
                    })}
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-black text-emerald-800 bg-emerald-50/40">
                      {formatNumber(row.rowTotal)}
                    </td>
                    <td className="p-2">
                      {(() => {
                        const statusDef = getDspStatusDefinition(row.status, '3.2', 'rhb-to-moh');
                        return (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${statusDef.badgeClasses}`}
                            title={statusDef.description}
                          >
                            {statusDef.label}
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                  <td colSpan={7} className="p-3 border-r border-slate-300 text-right uppercase tracking-wider text-[11px]">
                    Consolidated Total ({filteredFacilityRows.length} Health Facilities)
                  </td>
                  {unifiedColumns.map((col) => (
                    <td
                      key={`fac-tot-${col.id}`}
                      className="p-3 border-r border-slate-300 text-right font-mono text-indigo-900 bg-amber-50/70"
                    >
                      {formatNumber(filteredColumnTotals[col.id] || 0)}
                    </td>
                  ))}
                  <td className="p-3 border-r border-slate-300 text-right font-mono text-emerald-900 bg-emerald-100">
                    {formatNumber(filteredGrandTotal)}
                  </td>
                  <td className="p-3 bg-slate-100"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        /* MODE 3: INDIVIDUAL RHB DOSSIERS INCLUDED IN AGGREGATION */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {submissions.map((rec) => {
            const facCount = rec.facilityMatrixData?.rows?.length || rec.targetedFacilitiesCount || 0;
            const colCount = rec.facilityMatrixData?.columns?.length || rec.itemsIncluded?.length || 0;
            return (
              <div
                key={rec.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm hover:border-amber-400 transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-black text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      {rec.dspRefNumber}
                    </span>
                    {(() => {
                      const statusDef = getDspStatusDefinition(rec.status, rec.subStage, rec.stage);
                      return (
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${statusDef.badgeClasses}`}
                          title={statusDef.description}
                        >
                          {statusDef.label}
                        </span>
                      );
                    })()}
                  </div>
                  <h4 className="text-xs font-black text-slate-900 leading-snug">{rec.subject}</h4>
                  <div className="text-[11px] text-slate-600 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-bold">{rec.senderOrg}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Submitted: <strong>{rec.dateSubmitted}</strong> • Letter: <strong>{rec.officialLetterRef || ''}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {rec.signatory} ({rec.signatoryRole})
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-3 font-mono font-bold text-slate-700">
                    <span>{facCount} HFs</span>
                    <span>{colCount} Cols</span>
                    <span className="text-emerald-700">{formatNumber(rec.totalQuantity)} Units</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(() => {
                      const recRegs = resolveSubmissionRegions(rec);
                      if (recRegs.length === 0) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFilterRegions(recRegs);
                            setViewMode('facility-matrix');
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-[#0B1527] hover:text-white text-slate-700 font-bold text-[10px] cursor-pointer transition"
                        >
                          Inspect
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => handleRemoveDossier(rec.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer transition"
                      title="Remove dossier"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Next Step Guidance Bar */}
      {filteredFacilityRows.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-end gap-3 shadow-2xs">
          <button
            type="button"
            onClick={handleProceed}
            className="px-5 py-2.5 rounded-xl bg-[#0B1527] hover:bg-black text-amber-400 font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shrink-0 shadow-md transition"
          >
            <span>Proceed to 2.5 DSP Aggr. Submitted to EPSS</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
