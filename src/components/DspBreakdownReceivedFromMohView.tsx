import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckCircle2,
  Download,
  Search,
  ArrowRight,
  FileSpreadsheet,
  FolderArchive,
  FileText,
  ShieldCheck,
  Zap,
  Inbox,
  Eye,
  Mail,
  MessageCircle,
  Maximize2,
  Minimize2,
  ChevronDown,
  Paperclip,
  Check,
  X,
  Trash2,
  Printer
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  DspWorkflowRecord,
  EpssSubTab,
  HealthFacilityRecord,
  RegionBreakdownColumn,
  RegionBreakdownRow,
  RegionBreakdownMatrixData
} from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { canonicalizeSubStage, isDossierInTier } from '../data/defaultDspWorkflows';
import {
  getDspStatusDefinition,
  DSP_STATUS_ORDER,
  normalizeDspStatus
} from '../utils/dspStatusDefinitions';
import { getDossierDisplayInfo } from '../utils/dspDisplayUtils';
import { pushCentralMasterData } from '../utils/centralSyncService';
import { UserAccessScope, matchesRegionText, regionNamesMatch } from '../utils/accessScope';
import { extractHfRegions, isValidFacilityRegionLabel, resolveHfRegionName } from '../utils/hfRegions';

interface Props {
  records: DspWorkflowRecord[];
  setRecords: React.Dispatch<React.SetStateAction<DspWorkflowRecord[]>>;
  hfListItems?: HealthFacilityRecord[];
  onSelectSubTab?: (tab: EpssSubTab) => void;
  onSelectRecordForBreakdown?: (record: DspWorkflowRecord) => void;
  accessScope?: UserAccessScope;
  preferredDossierId?: string;
  onTriggerCloudSync?: (
    successMsg: string,
    mutation: {
      type: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE' | 'DELIVERY_UPDATE' | 'DELETE' | 'MAINTENANCE_LOG';
      title: string;
      payload?: any;
    }
  ) => void;
}

export const DspBreakdownReceivedFromMohView: React.FC<Props> = ({
  records,
  setRecords,
  hfListItems = [],
  onSelectSubTab,
  onSelectRecordForBreakdown,
  accessScope,
  preferredDossierId,
  onTriggerCloudSync
}) => {
  const isRhbScopedUser = Boolean(
    accessScope &&
    !accessScope.isNational &&
    accessScope.scopeType === 'region' &&
    accessScope.regions.length > 0
  );
  const lockedRegion = isRhbScopedUser ? accessScope!.regions[0] : '';

  // Received MOH Dossiers: includes all breakdown dossiers officially dispatched to RHBs (Stage 3.1 & Stage 2.2 sent to RHB)
  const receivedMohDossiers = useMemo(() => {
    const rawList = records.filter(r => {
      const sub = canonicalizeSubStage(r.subStage, r.stage);
      const isExplicit31 = isDossierInTier(r, 'rhb-breakdown-management') && sub === '3.1';
      const isSentFromMoh22 =
        (isDossierInTier(r, 'moh-osp-management') || r.stage === 'moh-to-rhb') &&
        (sub === '2.2' || r.status === 'Sent to RHB') &&
        r.status !== 'Draft' &&
        r.status !== 'Saved Draft';

      if (!isExplicit31 && !isSentFromMoh22) return false;

      if (isRhbScopedUser && accessScope) {
        const rawStatus = String(r.status || '').trim();
        if (rawStatus === 'Draft' || rawStatus === 'Saved Draft') return false;
        const rowMatch = (r.facilityMatrixData?.rows || []).some(row => matchesRegionText(row.region, accessScope));
        const targetMatch = (r.targetedRegions || []).some(reg => matchesRegionText(reg, accessScope));
        const orgMatch =
          matchesRegionText(r.recipientOrg, accessScope) ||
          matchesRegionText(r.senderOrg, accessScope);
        return rowMatch || targetMatch || orgMatch;
      }
      return true;
    });

    // Deduplicate by dspRefNumber or dspName (preferring explicit 3.1 records)
    const seenRefs = new Set<string>();
    const deduplicated: DspWorkflowRecord[] = [];

    // Pass 1: explicit 3.1 records
    rawList
      .filter(r => isDossierInTier(r, 'rhb-breakdown-management') && canonicalizeSubStage(r.subStage, r.stage) === '3.1')
      .forEach(r => {
        const refKey = r.dspRefNumber || r.dspName || r.id;
        if (!seenRefs.has(refKey)) {
          seenRefs.add(refKey);
          deduplicated.push(r);
        }
      });

    // Pass 2: sent from MOH 2.2 records if not already represented
    rawList
      .filter(r => !(isDossierInTier(r, 'rhb-breakdown-management') && canonicalizeSubStage(r.subStage, r.stage) === '3.1'))
      .forEach(r => {
        const refKey = r.dspRefNumber || r.dspName || r.id;
        if (!seenRefs.has(refKey)) {
          seenRefs.add(refKey);
          deduplicated.push({
            ...r,
            stage: 'rhb-breakdown-management',
            subStage: '3.1',
            stageTitle: 'Breakdown Received from MOH',
            status: r.status === 'Draft' ? 'Draft' : 'Received by RHB'
          });
        }
      });

    return deduplicated.sort((a, b) => {
      const getSortTs = (r: DspWorkflowRecord) => {
        if (r.createdAt) {
          const ts = new Date(r.createdAt).getTime();
          if (!Number.isNaN(ts)) return ts;
        }
        const idMatch = (r.id || '').match(/(\d{10,})$/);
        if (idMatch) return Number(idMatch[1]);
        return new Date(r.dateSubmitted || 0).getTime();
      };
      const dateDiff = new Date(b.dateSubmitted || 0).getTime() - new Date(a.dateSubmitted || 0).getTime();
      if (dateDiff !== 0) return dateDiff;
      return getSortTs(b) - getSortTs(a);
    });
  }, [records, isRhbScopedUser, accessScope]);

  // Selected dossier
  const [selectedDossierId, setSelectedDossierId] = useState<string>(
    preferredDossierId || receivedMohDossiers[0]?.id || ''
  );
  const [showDossiersList, setShowDossiersList] = useState(false);
  const [confirmDeleteDossierId, setConfirmDeleteDossierId] = useState<string | null>(null);

  useEffect(() => {
    if (preferredDossierId) {
      const match = receivedMohDossiers.find(
        d =>
          d.id === preferredDossierId ||
          (d.dspRefNumber &&
            d.dspRefNumber === records.find(r => r.id === preferredDossierId)?.dspRefNumber)
      );
      if (match) {
        setSelectedDossierId(match.id);
        return;
      }
    }
    if (receivedMohDossiers.length > 0 && !receivedMohDossiers.some(d => d.id === selectedDossierId)) {
      setSelectedDossierId(receivedMohDossiers[0].id);
    } else if (receivedMohDossiers.length === 0 && selectedDossierId !== '') {
      setSelectedDossierId('');
    }
  }, [receivedMohDossiers, selectedDossierId, preferredDossierId, records]);

  // Security: Regional Access Filter & Privacy Isolation Scope
  const [selectedRegion, setSelectedRegion] = useState<string>(() => {
    if (lockedRegion) return lockedRegion;
    return localStorage.getItem('epss_regional_privacy_scope') || 'all';
  });

  useEffect(() => {
    if (lockedRegion) {
      if (selectedRegion !== lockedRegion) {
        setSelectedRegion(lockedRegion);
      }
      return;
    }
    localStorage.setItem('epss_regional_privacy_scope', selectedRegion);
  }, [selectedRegion, lockedRegion]);

  const effectiveSelectedRegion = lockedRegion || selectedRegion;
  const [searchQuery, setSearchQuery] = useState('');
  const [checkedDossierIds, setCheckedDossierIds] = useState<string[]>([]);
  const [selectedMatrixRegions, setSelectedMatrixRegions] = useState<string[]>([]);
  const [showProceededSection, setShowProceededSection] = useState(true);
  const [selectedProceededId, setSelectedProceededId] = useState<string>('');
  const [proceededSearchQuery, setProceededSearchQuery] = useState('');
  const [confirmDeleteProceededId, setConfirmDeleteProceededId] = useState<string | null>(null);
  const [scopeProceededToSelection, setScopeProceededToSelection] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);

  useEffect(() => {
    setSelectedMatrixRegions([]);
    setSelectedProceededId('');
    setProceededSearchQuery('');
  }, [selectedDossierId]);

  useEffect(() => {
    setSelectedMatrixRegions([]);
  }, [effectiveSelectedRegion]);

  const selectedDossier = useMemo(() => {
    return (
      receivedMohDossiers.find(d => d.id === selectedDossierId) ||
      receivedMohDossiers[0] ||
      null
    );
  }, [receivedMohDossiers, selectedDossierId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const filteredDossiers = useMemo(() => {
    if (!searchQuery.trim()) return receivedMohDossiers;
    const q = searchQuery.toLowerCase();
    return receivedMohDossiers.filter(d =>
      d.dspRefNumber?.toLowerCase().includes(q) ||
      d.dspName?.toLowerCase().includes(q) ||
      d.subject?.toLowerCase().includes(q) ||
      d.officialLetterRef?.toLowerCase().includes(q) ||
      d.signatory?.toLowerCase().includes(q) ||
      d.targetedRegions?.some(reg => reg.toLowerCase().includes(q)) ||
      d.itemsIncluded?.some(i =>
        i.description?.toLowerCase().includes(q) ||
        i.material?.toLowerCase().includes(q)
      )
    );
  }, [receivedMohDossiers, searchQuery]);

  // Derive the exact Regional Quota Matrix columns & rows from the selected dossier
  const { matrixColumns, matrixRows, filteredMatrixRows } = useMemo(() => {
    if (!selectedDossier) {
      return {
        matrixColumns: [] as RegionBreakdownColumn[],
        matrixRows: [] as RegionBreakdownRow[],
        filteredMatrixRows: [] as RegionBreakdownRow[]
      };
    }

    const cols: RegionBreakdownColumn[] =
      selectedDossier.facilityMatrixData?.columns && selectedDossier.facilityMatrixData.columns.length > 0
        ? selectedDossier.facilityMatrixData.columns
        : (selectedDossier.itemsIncluded || []).map((it, idx) => ({
            id: `col-${idx}-${it.material}`,
            name: it.description,
            code: it.material
          }));

    const rows: RegionBreakdownRow[] =
      selectedDossier.facilityMatrixData?.rows && selectedDossier.facilityMatrixData.rows.length > 0
        ? selectedDossier.facilityMatrixData.rows
        : [];

    const visibleRows =
      effectiveSelectedRegion === 'all'
        ? rows
        : rows.filter(r => regionNamesMatch(r.region, effectiveSelectedRegion));

    return {
      matrixColumns: cols,
      matrixRows: rows,
      filteredMatrixRows: visibleRows
    };
  }, [selectedDossier, effectiveSelectedRegion]);

  // Compute exact column totals for displayed rows
  const columnTotals = useMemo(() => {
    const sums: Record<string, number> = {};
    matrixColumns.forEach(c => {
      sums[c.id] = filteredMatrixRows.reduce((acc, row) => acc + (Number(row.quantities?.[c.id]) || 0), 0);
    });
    return sums;
  }, [matrixColumns, filteredMatrixRows]);

  const displayedTotalUnits = useMemo(() => {
    return Object.values(columnTotals).reduce((a, b) => a + b, 0);
  }, [columnTotals]);

  const hfAvailableRegions = useMemo(() => {
    const extracted = extractHfRegions(hfListItems || []);
    if (isRhbScopedUser && accessScope) {
      return extracted.filter(reg => matchesRegionText(reg, accessScope));
    }
    return extracted;
  }, [hfListItems, isRhbScopedUser, accessScope]);

  const availableRegionsInDossier = useMemo(() => {
    const hfRegions = extractHfRegions(hfListItems || []);
    const set = new Set<string>();
    const addIfValid = (raw?: string) => {
      if (!raw || !isValidFacilityRegionLabel(raw)) return;
      if (hfRegions.length > 0) {
        const resolved = resolveHfRegionName(raw, hfRegions);
        if (!resolved) return;
        if (!isRhbScopedUser || !accessScope || matchesRegionText(resolved, accessScope)) {
          set.add(resolved);
        }
      } else if (!isRhbScopedUser || !accessScope || matchesRegionText(raw, accessScope)) {
        set.add(raw.trim());
      }
    };
    matrixRows.forEach(r => addIfValid(r.region));
    selectedDossier?.targetedRegions?.forEach(reg => addIfValid(reg));
    return Array.from(set).sort();
  }, [matrixRows, selectedDossier, hfListItems, isRhbScopedUser, accessScope]);

  const activeSelectionRegions = useMemo(() => {
    if (isRhbScopedUser && lockedRegion) return [lockedRegion];
    if (selectedMatrixRegions.length > 0) return selectedMatrixRegions;
    if (effectiveSelectedRegion && effectiveSelectedRegion !== 'all') return [effectiveSelectedRegion];
    return [];
  }, [isRhbScopedUser, lockedRegion, selectedMatrixRegions, effectiveSelectedRegion]);

  const allProceededForActiveDossier = useMemo(() => {
    if (!selectedDossier) return [];
    const draftPrefix = `dsp-rhb-draft-${selectedDossier.id}-`;
    const activeRef = (selectedDossier.dspRefNumber || '').trim();
    const activeName = (selectedDossier.dspName || '').trim().toLowerCase();

    return records
      .filter((r) => {
        if (canonicalizeSubStage(r.subStage, r.stage) !== '3.2') return false;
        if (!isDossierInTier(r, 'rhb-breakdown-management')) return false;
        if (r.sourceDossierId && r.sourceDossierId === selectedDossier.id) return true;
        if (r.id && r.id.startsWith(draftPrefix)) return true;
        if (r.sourceDspRefNumber && activeRef && r.sourceDspRefNumber.trim() === activeRef) return true;
        if (r.dspRefNumber && activeRef && r.dspRefNumber.trim() === activeRef) return true;
        if (r.dspName && activeName && r.dspName.trim().toLowerCase() === activeName) return true;
        return false;
      })
      .sort((a, b) => {
        const ta = new Date(a.lastEditedAt || a.createdAt || a.dateSubmitted || 0).getTime() || 0;
        const tb = new Date(b.lastEditedAt || b.createdAt || b.dateSubmitted || 0).getTime() || 0;
        return tb - ta;
      });
  }, [records, selectedDossier]);

  const proceededForActiveDossier = useMemo(() => {
    if (!scopeProceededToSelection || activeSelectionRegions.length === 0) {
      return allProceededForActiveDossier;
    }
    return allProceededForActiveDossier.filter((r) => {
      const targetMatch = (r.targetedRegions || []).some((reg) =>
        activeSelectionRegions.some((sel) => regionNamesMatch(reg, sel))
      );
      const rowMatch = (r.facilityMatrixData?.rows || []).some((row) =>
        activeSelectionRegions.some((sel) => regionNamesMatch(row.region, sel))
      );
      const matrixReg = (r.facilityMatrixData?.region || '').trim();
      const matrixMatch =
        matrixReg &&
        matrixReg.toLowerCase() !== 'all' &&
        activeSelectionRegions.some((sel) => regionNamesMatch(matrixReg, sel));
      return targetMatch || rowMatch || matrixMatch;
    });
  }, [allProceededForActiveDossier, scopeProceededToSelection, activeSelectionRegions]);

  const activeProceededDossier = useMemo(() => {
    if (proceededForActiveDossier.length === 0) return null;
    return (
      proceededForActiveDossier.find((d) => d.id === selectedProceededId) ||
      proceededForActiveDossier[0]
    );
  }, [proceededForActiveDossier, selectedProceededId]);

  const buildProceededMatrix = (dossierRec: DspWorkflowRecord) => {
    const rawCols = dossierRec.facilityMatrixData?.columns || [];
    const cols: RegionBreakdownColumn[] =
      rawCols.length > 0
        ? rawCols.map((c, idx) => ({
            id: String(c.id || `col-${idx}`),
            name: String(c.name || ''),
            code: String(c.code || ''),
          }))
        : (dossierRec.itemsIncluded || []).map((it, idx) => ({
            id: `col-${idx}-${it.material || ''}`,
            name: String(it.description || it.materialDescription || ''),
            code: String(it.material || ''),
          }));
    const rawRows = dossierRec.facilityMatrixData?.rows || [];
    const rows: RegionBreakdownRow[] =
      isRhbScopedUser && accessScope
        ? rawRows.filter((r) => !r.region || matchesRegionText(r.region, accessScope))
        : rawRows;
    return { columns: cols, rows };
  };

  const activeProceededMatrix = useMemo(() => {
    if (!activeProceededDossier) {
      return { columns: [] as RegionBreakdownColumn[], rows: [] as RegionBreakdownRow[] };
    }
    return buildProceededMatrix(activeProceededDossier);
  }, [activeProceededDossier, isRhbScopedUser, accessScope]);

  const filteredProceededMatrixRows = useMemo(() => {
    const q = proceededSearchQuery.trim().toLowerCase();
    if (!q) return activeProceededMatrix.rows;
    return activeProceededMatrix.rows.filter(
      (r) =>
        (r.healthFacility || r.customerDescription || '').toLowerCase().includes(q) ||
        (r.region || '').toLowerCase().includes(q) ||
        (r.zone || '').toLowerCase().includes(q) ||
        (r.woreda || '').toLowerCase().includes(q) ||
        (r.packages || '').toLowerCase().includes(q) ||
        (r.date || '').toLowerCase().includes(q)
    );
  }, [activeProceededMatrix.rows, proceededSearchQuery]);

  const handleDeleteProceededDossier = (dossierRec: DspWorkflowRecord) => {
    const nextRecords = records.filter((r) => r.id !== dossierRec.id);
    setRecords((prev) => prev.filter((r) => r.id !== dossierRec.id));
    setConfirmDeleteProceededId(null);
    if (selectedProceededId === dossierRec.id) {
      setSelectedProceededId('');
    }
    try {
      const cleaned = nextRecords.map((rec) => {
        const c: any = { ...rec };
        ['excelFile', 'pdfFile', 'zipFile'].forEach((k) => {
          if (c[k]) c[k] = { name: c[k].name };
        });
        return c;
      });
      pushCentralMasterData({
        dspWorkflowRecords: cleaned,
        updateKind: `Remove Proceeded Submit Breakdown to MOH Archive (${dossierRec.dspRefNumber})`,
      });
    } catch {}
    showToast(`✓ Removed proceeded archive ${dossierRec.dspName || dossierRec.dspRefNumber}`);
  };

  const handleExportProceededExcel = (dossierRec: DspWorkflowRecord) => {
    const mat = buildProceededMatrix(dossierRec);
    const wb = XLSX.utils.book_new();
    if (mat.rows.length > 0 && mat.columns.length > 0) {
      const h1 = ['S/N', 'Date', 'Region', 'Zone', 'Woreda', 'Name of health facility', 'List of Packages', ...mat.columns.map(c => c.name), 'Row Total'];
      const h2 = ['', '', '', '', '', '', 'List of Packages', ...mat.columns.map(c => c.code), 'Units'];
      const dataRows = mat.rows.map((r, idx) => {
        const rowSum = mat.columns.reduce((s, c) => s + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0);
        return [
          idx + 1,
          r.date || dossierRec.dateSubmitted || '',
          r.region || '',
          r.zone || '',
          r.woreda || '',
          r.healthFacility || r.customerDescription || '',
          r.packages || '',
          ...mat.columns.map(c => Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0),
          rowSum
        ];
      });
      const colSums = mat.columns.map(c => mat.rows.reduce((s, r) => s + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0));
      const grandTotal = colSums.reduce((a, b) => a + b, 0);
      const totalRow = ['TOTAL', '', '', '', '', `${mat.rows.length} Facilities`, '', ...colSums, grandTotal];
      const ws = XLSX.utils.aoa_to_sheet([h1, h2, ...dataRows, totalRow]);
      XLSX.utils.book_append_sheet(wb, ws, 'Proceeded_Facility_Matrix');
    } else {
      const h = ['S/N', 'Material', 'Description', 'Quota Qty'];
      const d = (dossierRec.itemsIncluded || []).map((it, idx) => [idx + 1, it.material || '', it.description || '', Number(it.quantity) || 0]);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([h, ...d]), 'Selected_Items');
    }
    XLSX.writeFile(wb, `Proceeded_Facility_Archive_${(dossierRec.dspRefNumber || 'DSP').replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`);
    showToast(`✓ Downloaded Excel for proceeded archive ${dossierRec.dspRefNumber}`);
  };

  // Primary Action: Break Item for Facility (Stage 3.2) strictly scoped to selected dossier & selected region(s)
  const handleBreakItemForFacility = (dossier: DspWorkflowRecord) => {
    const cols: RegionBreakdownColumn[] =
      dossier.facilityMatrixData?.columns && dossier.facilityMatrixData.columns.length > 0
        ? dossier.facilityMatrixData.columns.map(c => ({ id: c.id, name: c.name, code: c.code }))
        : (dossier.itemsIncluded || []).map((item, idx) => ({
            id: `col-dossier-${idx}-${item.material.replace(/[^a-zA-Z0-9]/g, '-')}`,
            name: item.description,
            code: item.material
          }));

    const allDossierRegions = Array.from(
      new Set([
        ...((dossier.facilityMatrixData?.rows || []).map(r => (r.region || '').trim()).filter(Boolean)),
        ...((dossier.targetedRegions || []).map(reg => (reg || '').trim()).filter(Boolean))
      ])
    );

    const selectedRegionsForProceed: string[] =
      isRhbScopedUser && lockedRegion
        ? [lockedRegion]
        : selectedMatrixRegions.length > 0
          ? selectedMatrixRegions
          : effectiveSelectedRegion && effectiveSelectedRegion !== 'all'
            ? [effectiveSelectedRegion]
            : allDossierRegions;

    const isExplicitRegionScope =
      isRhbScopedUser ||
      selectedMatrixRegions.length > 0 ||
      Boolean(effectiveSelectedRegion && effectiveSelectedRegion !== 'all');

    const scopeSlug =
      isExplicitRegionScope && selectedRegionsForProceed.length > 0
        ? selectedRegionsForProceed
            .map(r => r.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'))
            .sort()
            .join('_')
        : 'all-regions';

    const matchedQuotaRows = (dossier.facilityMatrixData?.rows || []).filter(
      r =>
        selectedRegionsForProceed.length === 0 ||
        selectedRegionsForProceed.some(sel => regionNamesMatch(r.region, sel))
    );

    const getRegionalQuotaForColumn = (col: RegionBreakdownColumn, idx: number): number => {
      if (matchedQuotaRows.length > 0) {
        return matchedQuotaRows.reduce((sum, r) => sum + (Number(r.quantities?.[col.id]) || 0), 0);
      }
      const dossierItem =
        dossier.itemsIncluded?.find(i => i.material === col.code) || dossier.itemsIncluded?.[idx];
      return dossierItem ? Number(dossierItem.quantity) || 0 : 0;
    };

    const draftId = `dsp-rhb-draft-${dossier.id}-${scopeSlug}`;
    const existingDraft = records.find(r => r.id === draftId);

    const hasReusableRows =
      existingDraft?.facilityMatrixData?.rows &&
      existingDraft.facilityMatrixData.rows.length > 0 &&
      (existingDraft.facilityMatrixData.columns || []).length === cols.length;

    let facilityRows: RegionBreakdownRow[] = [];

    if (hasReusableRows && existingDraft?.facilityMatrixData?.rows) {
      facilityRows = existingDraft.facilityMatrixData.rows.map(row => {
        const syncedQuantities: Record<string, number> = {};
        cols.forEach(c => {
          syncedQuantities[c.id] = Number(row.quantities?.[c.id] ?? row.quantities?.[c.code]) || 0;
        });
        return {
          ...row,
          quantities: syncedQuantities
        };
      });
    } else if (selectedRegionsForProceed.length > 0 && hfListItems.length > 0) {
      const perRegionLimit = selectedRegionsForProceed.length === 1 ? 10 : Math.max(2, Math.floor(15 / selectedRegionsForProceed.length));
      const collectedFacilities: HealthFacilityRecord[] = [];
      selectedRegionsForProceed.forEach(regName => {
        const regFacs = hfListItems.filter(h => regionNamesMatch(h.region, regName));
        collectedFacilities.push(...regFacs.slice(0, perRegionLimit));
      });
      facilityRows = collectedFacilities.map((hf, fIdx) => {
        const qObj: Record<string, number> = {};
        cols.forEach((col) => {
          qObj[col.id] = 0;
        });
        const regRow = matchedQuotaRows.find(r => regionNamesMatch(r.region, hf.region));
        return {
          id: `row-hf-${hf.id || fIdx}-${Date.now()}-${fIdx}`,
          date: new Date().toISOString().split('T')[0],
          region: hf.region || selectedRegionsForProceed[0] || '',
          zone: hf.zoneDescription || hf.zoneCode || '',
          woreda: hf.woredaDescription || hf.woreda || '',
          healthFacility: hf.customerDescription || hf.customer || '',
          customerDescription: hf.customerDescription || hf.customer,
          customerId: hf.customer,
          hub: hf.deliveringPlant || '',
          packages: regRow?.packages || '',
          quantities: qObj
        };
      });
    }

    const regionLabel =
      selectedRegionsForProceed.length === 1
        ? selectedRegionsForProceed[0]
        : selectedRegionsForProceed.length > 1
          ? selectedRegionsForProceed.join(', ')
          : '';

    const facilityMatrixData: RegionBreakdownMatrixData = {
      date: existingDraft?.facilityMatrixData?.date || new Date().toISOString().split('T')[0],
      region: regionLabel || selectedRegionsForProceed[0] || 'all',
      columns: cols,
      rows: facilityRows.map(r => ({
        ...r,
        region: (r.region || '').trim() || selectedRegionsForProceed[0] || ''
      }))
    };

    const totalAssignedInRows = facilityRows.reduce(
      (sum, row) => sum + cols.reduce((cs, c) => cs + (Number(row.quantities?.[c.id]) || 0), 0),
      0
    );

    const updatedRecord: DspWorkflowRecord = {
      ...dossier,
      id: draftId,
      sourceDossierId: dossier.id,
      sourceDspRefNumber: dossier.dspRefNumber,
      stage: 'rhb-breakdown-management',
      subStage: '3.2',
      stageTitle: 'Submit Breakdown to MOH',
      senderOrg:
        selectedRegionsForProceed.length === 1
          ? `${selectedRegionsForProceed[0]} Regional Health Bureau`
          : regionLabel
            ? `${regionLabel} Regional Health Bureaus`
            : dossier.senderOrg,
      recipientOrg: 'Ministry of Health (PMD Directorate)',
      status: existingDraft?.status || 'Draft',
      createdAt: existingDraft?.createdAt || new Date().toISOString(),
      facilityMatrixData,
      targetedRegions: selectedRegionsForProceed,
      targetedFacilitiesCount: facilityRows.length,
      totalDevices: cols.length,
      totalQuantity: totalAssignedInRows > 0
        ? totalAssignedInRows
        : cols.reduce((s, c, cIdx) => s + getRegionalQuotaForColumn(c, cIdx), 0),
      itemsIncluded: cols.map((c, cIdx) => ({
        material: c.code,
        description: c.name,
        quantity: getRegionalQuotaForColumn(c, cIdx),
        plant: matchedQuotaRows[0]?.hub || ''
      }))
    };

    setRecords(prev => {
      const exists = prev.some(r => r.id === updatedRecord.id);
      if (exists) {
        return prev.map(r => (r.id === updatedRecord.id ? updatedRecord : r));
      }
      return [updatedRecord, ...prev];
    });
    setSelectedProceededId(updatedRecord.id);

    if (onSelectRecordForBreakdown) {
      onSelectRecordForBreakdown(updatedRecord);
    }

    if (onTriggerCloudSync) {
      onTriggerCloudSync(`✓ Successfully Sent MOH Archive ${dossier.dspRefNumber} (${regionLabel || 'All Sent Regions'}) to Submit Breakdown to MOH!`, {
        type: 'UPDATE',
        title: `Breakdown for Facilities (${dossier.dspRefNumber})`,
        payload: updatedRecord
      });
    }

    showToast(`✓ Proceeded ${cols.length} items (${regionLabel || 'All Sent Regions'}) to Submit Breakdown to MOH!`);
    if (onSelectSubTab) {
      onSelectSubTab('dsp-rhb-3-2');
    }
  };

  // Export exact MOH-to-RHB dossier to Excel
  const handleExportDossierExcel = (dossier: DspWorkflowRecord) => {
    const wb = XLSX.utils.book_new();

    const summaryData = [
      ['MINISTRY OF HEALTH (MOH) — PMD DIRECTORATE'],
      ['OFFICIAL MEDICAL EQUIPMENT REGIONAL BREAKDOWN ARCHIVE (MOH TO RHB)'],
      [''],
      ['DSP Reference Number:', dossier.dspRefNumber],
      ['DSP Name:', dossier.dspName || dossier.subject],
      ['Official Letter Ref:', dossier.officialLetterRef],
      ['Dispatch Date:', dossier.dateSubmitted],
      ['Sender:', dossier.senderOrg],
      ['Recipient:', dossier.recipientOrg],
      ['Authorized Signatory:', `${dossier.signatory || ''}${dossier.signatoryRole ? ` (${dossier.signatoryRole})` : ''}`],
      ['Targeted Regions:', dossier.targetedRegions?.join(', ') || ''],
      ['Total Equipment Columns:', matrixColumns.length],
      ['Total Units Allocated:', displayedTotalUnits],
      ['Notes:', dossier.notes || '']
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'MOH Transmittal Summary');

    // Sheet 2: Exact MOH Regional Quota Horizontal Matrix
    const matrixHeaders1 = [
      'Date',
      'Region',
      'Budget Source',
      ...matrixColumns.map(c => c.name),
      'Total'
    ];
    const matrixHeaders2 = [
      '',
      '',
      'Budget',
      ...matrixColumns.map(c => c.code),
      ''
    ];
    const matrixDataRows = filteredMatrixRows.map(row => {
      const rTotal = matrixColumns.reduce((s, c) => s + (Number(row.quantities?.[c.id]) || 0), 0);
      return [
        row.date || dossier.facilityMatrixData?.date || dossier.dateSubmitted,
        row.region,
        row.packages || '',
        ...matrixColumns.map(c => Number(row.quantities?.[c.id]) || 0),
        rTotal
      ];
    });
    const totalFooterRow = [
      'TOTAL',
      `${filteredMatrixRows.length} Regions`,
      '',
      ...matrixColumns.map(c => columnTotals[c.id] || 0),
      displayedTotalUnits
    ];

    const wsMatrix = XLSX.utils.aoa_to_sheet([
      matrixHeaders1,
      matrixHeaders2,
      ...matrixDataRows,
      totalFooterRow
    ]);
    XLSX.utils.book_append_sheet(wb, wsMatrix, 'MOH Regional Quota Matrix');

    XLSX.writeFile(wb, `MOH_to_RHB_Archive_${dossier.dspRefNumber.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`);
    showToast(`✓ Downloaded MOH-to-RHB Breakdown Archive (${dossier.dspRefNumber})!`);
  };

  const handleResendDossierEmail = (dossier: DspWorkflowRecord) => {
    handleExportDossierExcel(dossier);
    const dspTitle = dossier.dspName || dossier.subject;
    const targetScope = dossier.targetedRegions?.join(', ') || '';
    const subject = encodeURIComponent(`[RESEND ARCHIVE] MOH to RHB Regional Breakdown: ${dspTitle} [Ref: ${dossier.dspRefNumber}]`);
    const body = encodeURIComponent(
      `Dear Regional Health Bureau Logistics Leadership,\n\n` +
      `OFFICIAL MEDICAL EQUIPMENT REGIONAL BREAKDOWN ARCHIVE RESEND\n` +
      `============================================================\n` +
      `Stage: RHB Breakdown Management • Breakdown Received from MOH\n` +
      `Archive: ${dspTitle}\n` +
      `Reference: ${dossier.dspRefNumber}\n` +
      `Official Letter: ${dossier.officialLetterRef || ''}\n` +
      `Dispatch Date: ${dossier.dateSubmitted}\n` +
      `Sender: ${dossier.senderOrg || ''}\n` +
      `Target Regions: ${targetScope}\n` +
      `Total Equipment Units: ${formatNumber(displayedTotalUnits)}\n` +
      `Authorized Signatory: ${dossier.signatory || ''}${dossier.signatoryRole ? ` (${dossier.signatoryRole})` : ''}\n\n` +
      `Please proceed to complete the Health Facility Matrix allocation in Submit Breakdown to MOH.\n\n` +
      `Best regards,\nMinistry of Health (MOH) Ethiopia`
    );
    const link = document.createElement('a');
    link.href = `mailto:?subject=${subject}&body=${body}`;
    link.click();
    showToast(`✓ Opened Email Composer to Resend Archive [${dossier.dspRefNumber}]`);
  };

  const handleResendDossierWhatsApp = (dossier: DspWorkflowRecord) => {
    handleExportDossierExcel(dossier);
    const dspTitle = dossier.dspName || dossier.subject;
    const targetScope = dossier.targetedRegions?.join(', ') || '';
    const text = encodeURIComponent(
      `*FEDERAL DEMOCRATIC REPUBLIC OF ETHIOPIA*\n` +
      `*MINISTRY OF HEALTH (MOH) — PMD DIRECTORATE*\n` +
      `*OFFICIAL ARCHIVE RESEND: MOH TO RHB BREAKDOWN*\n\n` +
      `• *Archive:* ${dspTitle}\n` +
      `• *Reference:* ${dossier.dspRefNumber}\n` +
      `• *Official Letter:* ${dossier.officialLetterRef || ''}\n` +
      `• *Date:* ${dossier.dateSubmitted}\n` +
      `• *Sender:* ${dossier.senderOrg || ''}\n` +
      `• *Target Regions:* ${targetScope}\n` +
      `• *Total Units:* ${formatNumber(displayedTotalUnits)}\n` +
      `• *Signatory:* ${dossier.signatory || ''}${dossier.signatoryRole ? ` (${dossier.signatoryRole})` : ''}\n\n` +
      `_Protocol: Official Institutional Resend via WhatsApp_`
    );
    const link = document.createElement('a');
    link.href = `https://wa.me/?text=${text}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    showToast(`✓ Opened WhatsApp to Resend Archive [${dossier.dspRefNumber}]`);
  };

  const handleDownloadDossierLetter = (dossier: DspWorkflowRecord) => {
    const dspInfo = getDossierDisplayInfo(dossier);
    const dspTitle = dossier.dspName || dspInfo.dspName || dossier.subject || dossier.dspRefNumber;
    const authPerson = dossier.authorizedPerson || dossier.signatory || dspInfo.authorizedPerson || 'Authorized Official';
    const authRole = dossier.role || dossier.signatoryRole || dspInfo.role || 'Logistics Officer';
    const targetScope = dossier.targetedRegions?.join(', ') || 'All Regions';
    const totalUnits = dossier.facilityMatrixData?.rows
      ? dossier.facilityMatrixData.rows.reduce(
          (sum, r) =>
            sum +
            Object.values(r.quantities || {}).reduce((s: number, q: any) => s + (Number(q) || 0), 0),
          0
        )
      : dossier.totalQuantity || displayedTotalUnits || 0;

    const content = `FEDERAL DEMOCRATIC REPUBLIC OF ETHIOPIA
MINISTRY OF HEALTH (MOH) — PMD DIRECTORATE
OFFICIAL MEDICAL EQUIPMENT REGIONAL BREAKDOWN ARCHIVE
========================================================================

DSP Name / Subject: ${dspTitle}
DSP Reference Number: ${dossier.dspRefNumber}
Official Letter Reference: ${dossier.officialLetterRef || 'MOH/PMD/DSP/OFFICIAL'}
Date Dispatched: ${dossier.dateSubmitted}
Current Stage: RHB Breakdown Management • Breakdown Received from MOH
Status: ${dossier.status || 'Received by RHB'}

SENDER / ISSUING AUTHORITY:
Organization: ${dossier.senderOrg || 'Ministry of Health (PMD Directorate)'}
Authorized Person: ${authPerson}
Designation / Role: ${authRole}

RECIPIENT:
Recipient Organization: ${dossier.recipientOrg || 'Regional Health Bureaus (RHB)'}
Targeted Regions: ${targetScope}

ALLOCATION SUMMARY:
Total Allocated Equipment Units: ${formatNumber(totalUnits)}
Equipment Material Codes: ${(dossier.facilityMatrixData?.columns || []).map(c => c.name || c.code).join('; ') || 'See detailed breakdown matrix'}

OFFICIAL NOTES & PROTOCOL:
${dossier.notes || 'Official MOH regional breakdown transmittal. Proceed to Submit Breakdown to MOH to break quota for Health Facilities.'}
========================================================================
Generated by EPSS & MOH National Medical Equipment Distribution System
`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = dossier.pdfFile?.name || `MOH_to_RHB_Archive_Letter_${(dossier.dspRefNumber || 'Summary').replace(/[\/\s]/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded summary for ${dspTitle}`);
  };

  const handleDeleteDossier = (dossier: DspWorkflowRecord) => {
    const nextRecords = records.filter(r => r.id !== dossier.id && r.dspRefNumber !== dossier.dspRefNumber);
    setRecords(prev => prev.filter(r => r.id !== dossier.id && r.dspRefNumber !== dossier.dspRefNumber));
    setConfirmDeleteDossierId(null);
    if (selectedDossierId === dossier.id) {
      const remaining = receivedMohDossiers.filter(r => r.id !== dossier.id && r.dspRefNumber !== dossier.dspRefNumber);
      setSelectedDossierId(remaining[0]?.id || '');
    }
    try {
      const cleaned = nextRecords.map((rec) => {
        const c: any = { ...rec };
        ['excelFile', 'pdfFile', 'zipFile'].forEach((k) => {
          if (c[k]) c[k] = { name: c[k].name };
        });
        return c;
      });
      pushCentralMasterData({
        dspWorkflowRecords: cleaned,
        updateKind: `Remove Breakdown Received from MOH Archive (${dossier.dspRefNumber})`
      });
    } catch {}
    if (onTriggerCloudSync) {
      onTriggerCloudSync(`✓ Removed archive ${dossier.dspName || dossier.dspRefNumber}`, {
        type: 'DELETE',
        title: `Removed ${dossier.dspRefNumber}`,
        payload: dossier
      });
    } else {
      showToast(`✓ Removed archive ${dossier.dspName || dossier.dspRefNumber}`);
    }
  };

  const renderDossiersArchiveTable = () => (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
      <button
        type="button"
        onClick={() => setShowDossiersList(prev => !prev)}
        className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <FolderArchive className="w-4 h-4 text-cyan-600 shrink-0" />
          <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
            Received Archives from MOH
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-cyan-100 text-cyan-900 border border-cyan-200">
            {receivedMohDossiers.length} {receivedMohDossiers.length === 1 ? 'Archive' : 'Archives'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-500 shrink-0 font-bold ml-2">
          <span>{showDossiersList ? 'Hide Archives' : 'Show Archives'}</span>
          <ChevronDown className={`w-4 h-4 transition-transform ${showDossiersList ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {showDossiersList && (
        <div className="p-4 border-t border-slate-200">
          {receivedMohDossiers.length === 0 ? (
            <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-1.5">
              <FileText className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-700">
                {isRhbScopedUser
                  ? `No MOH breakdown archives sent to ${lockedRegion} RHB yet.`
                  : 'No breakdown archives received from MOH yet.'}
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
                  {receivedMohDossiers.map((dossier, idx) => {
                    const isSelected = selectedDossier?.id === dossier.id;
                    const dspInfo = getDossierDisplayInfo(dossier, idx);
                    return (
                      <tr
                        key={dossier.id}
                        onClick={() => setSelectedDossierId(dossier.id)}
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
                          {(() => {
                            const statusDef = getDspStatusDefinition(dossier.status, dossier.subStage, dossier.stage);
                            return (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusDef.badgeClasses}`}
                                title={statusDef.description}
                              >
                                {statusDef.label}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-2 px-3 border border-slate-900" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedDossierId(dossier.id)}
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
                              onClick={() => handleExportDossierExcel(dossier)}
                              className="p-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                              title="Download Archive Excel (.xlsx)"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadDossierLetter(dossier)}
                              className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 cursor-pointer"
                              title={dossier.pdfFile?.name ? `Download Letter / Summary (${dossier.pdfFile.name})` : 'Download Archive Summary'}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteDossierId === dossier.id ? (
                              <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-300 rounded px-1 py-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDossier(dossier)}
                                  className="p-1 rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                                  title="Confirm Delete"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteDossierId(null)}
                                  className="p-1 rounded bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 cursor-pointer"
                                  title="Cancel"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDossierId(dossier.id)}
                                className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                title="Remove Archive"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
  );

  return (
    <div className={`space-y-4 ${isFullScreen ? 'fixed inset-0 z-[60] w-screen h-screen bg-slate-50 p-4 md:p-6 overflow-y-auto' : ''}`}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 border border-slate-700 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Banner Header */}
      <div className="hidden bg-[#0B1527] border border-[#0B1527] rounded-2xl p-5 shadow-lg text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl shadow-md text-white">
              <FolderArchive className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="px-3 py-1 rounded-full text-[11px] font-black tracking-wider uppercase bg-orange-500/20 text-orange-300 border border-orange-400/40">
                  RHB Breakdown Management • Breakdown Received from MOH
                </span>
                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  RHB Isolated (EPSS &amp; MOH Excluded)
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  • MOH ➔ RHB Regional Quota Archives
                </span>
              </div>
              <h1 className="text-lg font-black text-white mt-1 tracking-tight">
                Breakdown Received from MOH (RHB Incoming Archives)
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => {
                if (selectedDossier) {
                  handleBreakItemForFacility(selectedDossier);
                } else if (onSelectSubTab) {
                  onSelectSubTab('dsp-rhb-3-2');
                }
              }}
              disabled={!selectedDossier}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 text-white text-xs font-black shadow-lg flex items-center gap-2 transition active:scale-95 cursor-pointer"
            >
              <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
              <span>Proceed to Submit Breakdown to MOH</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                if (selectedDossier) handleExportDossierExcel(selectedDossier);
              }}
              disabled={!selectedDossier}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white text-xs font-bold border border-white/10 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>Export Archive (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Regional Privacy Isolation Scope Card */}
        <div className="mt-4 p-4 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-md flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 rounded-xl shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-amber-300 uppercase tracking-wider text-[11px]">
                  Regional Privacy Isolation Mode
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-mono text-[10px]">
                  {selectedRegion === 'all' ? 'National View (All Regions)' : `Isolated Scope: ${selectedRegion.toUpperCase()}`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
            <span className="text-slate-300 text-[11px] font-bold uppercase tracking-wider shrink-0">
              Active Region:
            </span>
            <select
              value={selectedRegion}
              onChange={e => setSelectedRegion(e.target.value)}
              className="bg-slate-900 text-white border border-slate-700 rounded-xl px-3 py-2 text-xs font-black focus:outline-none focus:border-amber-400 cursor-pointer shadow-inner"
            >
              <option value="all">ALL HF REGIONS ({hfAvailableRegions.length > 0 ? `${hfAvailableRegions.length}` : 'NATIONAL VIEW'})</option>
              {(hfAvailableRegions.length > 0 ? hfAvailableRegions : availableRegionsInDossier).map(reg => (
                <option key={reg} value={reg}>
                  {reg.toUpperCase()} {selectedRegion === reg ? ' (🔒 Active Privacy Scope)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-white/10 text-xs">
          <div className="p-3 bg-white/5 rounded-xl border border-white/5">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
              Received MOH Archives
            </span>
            <span className="text-lg font-black text-white">
              {receivedMohDossiers.length} Official File{receivedMohDossiers.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="p-3 bg-white/5 rounded-xl border border-white/5">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
              Selected Archive Items
            </span>
            <span className="text-lg font-black text-amber-300">
              {matrixColumns.length} Material Code{matrixColumns.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="p-3 bg-white/5 rounded-xl border border-white/5">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
              Targeted Regions (Shown)
            </span>
            <span className="text-lg font-black text-cyan-300">
              {filteredMatrixRows.length} Region{filteredMatrixRows.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="p-3 bg-white/5 rounded-xl border border-white/5">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
              Allocated Quota Units
            </span>
            <span className="text-lg font-black text-emerald-400">
              {formatNumber(displayedTotalUnits)} Units
            </span>
          </div>
        </div>
      </div>

      {/* Dossiers Archive Table (Stage 3.1 Received Dossiers from MOH) */}
      {renderDossiersArchiveTable()}

      {receivedMohDossiers.length === 0 ? (
        <div className="bg-white border-2 border-dashed border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
            <Inbox className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
            {isRhbScopedUser
              ? `No MOH Breakdown Archives Sent to ${lockedRegion} RHB Yet`
              : 'No Breakdown Archives Received from MOH Yet'}
          </h3>
          {isRhbScopedUser ? (
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Only breakdown archives officially dispatched by MOH to <strong className="text-slate-800">{lockedRegion}</strong> appear here for your action.
            </p>
          ) : onSelectSubTab && (
            <button
              type="button"
              onClick={() => onSelectSubTab('dsp-moh-2-2')}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-amber-300 text-xs font-black uppercase tracking-wider cursor-pointer transition"
            >
              <span>Go to DSP Request to RHB</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Selected Dossier Exact MOH-to-RHB Matrix */}
          <div className="space-y-4">
            {selectedDossier && (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm space-y-4">
                {/* Transmittal Header Details */}
                <div className="hidden p-4 bg-slate-50 border-b border-slate-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                          MOH ➔ RHB Exact Sent Archive
                        </span>
                        <span className="text-xs font-mono font-bold text-slate-600">
                          Ref: {selectedDossier.dspRefNumber}
                        </span>
                        <span className="text-xs font-mono text-slate-400">
                          • Letter: {selectedDossier.officialLetterRef}
                        </span>
                      </div>
                      <h2 className="text-sm font-black text-slate-900 mt-1">
                        {selectedDossier.dspName || selectedDossier.subject}
                      </h2>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleResendDossierEmail(selectedDossier)}
                        className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
                        title="Resend this archive via Email"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Resend via Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResendDossierWhatsApp(selectedDossier)}
                        className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
                        title="Resend this archive via WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Resend via WhatsApp</span>
                      </button>
                      <button
                        onClick={() => handleBreakItemForFacility(selectedDossier)}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white text-xs font-black flex items-center gap-1.5 shadow-md transition active:scale-95 cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                        <span>Break Regional Quota (Submit Breakdown to MOH)</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleExportDossierExcel(selectedDossier)}
                        className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition shadow-xs cursor-pointer"
                        title="Export Excel (.xlsx)"
                      >
                        <Download className="w-4 h-4 text-amber-500" />
                      </button>
                    </div>
                  </div>

                  {/* Transmittal Metadata Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 text-xs">
                    <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
                        Sender Organization
                      </span>
                      <span className="font-bold text-slate-900 line-clamp-1">
                        {selectedDossier.senderOrg || ''}
                      </span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
                        Authorized Signatory
                      </span>
                      <span className="font-bold text-slate-900 line-clamp-1">
                        {selectedDossier.signatory || ''}{selectedDossier.signatoryRole ? ` (${selectedDossier.signatoryRole})` : ''}
                      </span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
                        Targeted Regions
                      </span>
                      <span className="font-bold text-slate-900 line-clamp-1">
                        {matrixRows.map(r => r.region).filter(Boolean).join(', ') || selectedDossier.targetedRegions?.join(', ') || ''}
                      </span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
                        Official Dispatch Date
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {selectedDossier.dateSubmitted}
                      </span>
                    </div>
                  </div>
                </div>

                {/* EXACT MOH REGIONAL QUOTA HORIZONTAL MATRIX (SENT FROM 2.2) */}
                <div className="p-4 space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                          MOH Regional Quota Matrix (From DSP Request to RHB)
                        </h4>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {receivedMohDossiers.length > 1 && (
                          <select
                            value={selectedDossier.id}
                            onChange={(e) => setSelectedDossierId(e.target.value)}
                            className="bg-white border border-slate-200 text-xs text-slate-700 font-bold rounded-xl px-2.5 py-1.5 cursor-pointer max-w-[220px]"
                          >
                            {receivedMohDossiers.map((d, idx) => (
                              <option key={d.id} value={d.id}>
                                #{idx + 1} {d.dspName || d.dspRefNumber} ({d.dateSubmitted || ''})
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200 shadow-3xs">
                          <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                          <span className="text-[10px] font-black text-slate-500 uppercase">Region View:</span>
                          {isRhbScopedUser ? (
                            <span className="text-[11px] font-black text-indigo-900 uppercase">
                              {lockedRegion} (RHB Scoped)
                            </span>
                          ) : (
                            <select
                              value={effectiveSelectedRegion}
                              onChange={e => setSelectedRegion(e.target.value)}
                              className="bg-transparent border-none text-[11px] font-black text-slate-900 focus:ring-0 cursor-pointer outline-none"
                            >
                              <option value="all">ALL SENT REGIONS ({matrixRows.length})</option>
                              {availableRegionsInDossier.map(reg => (
                                <option key={reg} value={reg}>
                                  {reg.toUpperCase()}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsFullScreen(prev => !prev)}
                          className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1 cursor-pointer shadow-xs transition"
                          title={isFullScreen ? 'Exit full screen' : 'Expand full screen'}
                        >
                          {isFullScreen ? <Minimize2 className="w-3.5 h-3.5 text-amber-600" /> : <Maximize2 className="w-3.5 h-3.5 text-slate-600" />}
                          <span>{isFullScreen ? 'Exit Full' : 'Expand'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBreakItemForFacility(selectedDossier)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition shadow-xs"
                        >
                          <Zap className="w-3 h-3 text-amber-300 fill-amber-300" />
                          <span>
                            {selectedMatrixRegions.length > 0
                              ? `Proceed to Facility (${selectedMatrixRegions.length} Selected)`
                              : 'Proceed to Facility'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="border border-slate-300 rounded-xl overflow-x-auto shadow-2xs bg-white">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-300 text-xs font-medium bg-[#ffedd5]">
                            <th className="p-2.5 border-r border-slate-300 text-center w-10">
                              <input
                                type="checkbox"
                                checked={
                                  filteredMatrixRows.length > 0 &&
                                  filteredMatrixRows.every(r =>
                                    selectedMatrixRegions.some(sel => regionNamesMatch(sel, r.region))
                                  )
                                }
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedMatrixRegions(
                                      Array.from(new Set(filteredMatrixRows.map(r => r.region).filter(Boolean)))
                                    );
                                  } else {
                                    setSelectedMatrixRegions([]);
                                  }
                                }}
                                title="Select all visible regions to proceed to facility"
                                className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                              />
                            </th>
                            <th className="p-2.5 italic text-slate-900 border-r border-slate-300 font-semibold min-w-[95px]">
                              Date
                            </th>
                            <th className="p-2.5 italic text-slate-900 border-r border-slate-300 font-semibold min-w-[130px]">
                              Region
                            </th>
                            <th className="p-2.5 font-bold bg-[#f97316] text-white border-r border-slate-300 text-center min-w-[110px]">
                              Budget Source
                            </th>
                            {matrixColumns.map(col => (
                              <th
                                key={col.id}
                                className="p-2.5 bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold min-w-[155px] leading-tight"
                              >
                                <div title={col.name}>
                                  {col.name}
                                </div>
                              </th>
                            ))}
                            <th className="p-2.5 bg-[#fde047]/70 text-slate-900 font-bold text-center min-w-[80px]">
                              Total
                            </th>
                          </tr>
                          <tr className="border-b border-slate-300 bg-white font-mono text-[11px]">
                            <th className="p-2 bg-[#fff7ed] border-r border-slate-300 text-center text-[10px] font-bold text-slate-500">Sel</th>
                            <th className="p-2 bg-[#fff7ed] border-r border-slate-300"></th>
                            <th className="p-2 bg-[#fff7ed] border-r border-slate-300"></th>
                            <th className="p-2 bg-[#eff6ff] text-blue-900 border-r border-slate-300 text-center font-bold text-[10px]">
                              Budget
                            </th>
                            {matrixColumns.map(col => (
                              <th key={`code-${col.id}`} className="p-2 border-r border-slate-300 font-bold text-slate-700">
                                {col.code}
                              </th>
                            ))}
                            <th className="p-2 bg-[#fef9c3] text-center font-bold text-slate-700">Units</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredMatrixRows.length === 0 ? (
                            <tr>
                              <td colSpan={matrixColumns.length + 5} className="p-8 text-center text-slate-400 font-semibold">
                                No rows match the selected region filter in this archive.
                              </td>
                            </tr>
                          ) : (
                            filteredMatrixRows.map((row, rIdx) => {
                              const rowTotal = matrixColumns.reduce(
                                (sum, col) => sum + (Number(row.quantities?.[col.id]) || 0),
                                0
                              );
                              const isRowChecked = selectedMatrixRegions.some(sel =>
                                regionNamesMatch(sel, row.region)
                              );
                              return (
                                <tr
                                  key={row.id || rIdx}
                                  onClick={() => {
                                    if (!row.region) return;
                                    setSelectedMatrixRegions(prev =>
                                      prev.some(sel => regionNamesMatch(sel, row.region))
                                        ? prev.filter(sel => !regionNamesMatch(sel, row.region))
                                        : [...prev, row.region]
                                    );
                                  }}
                                  className={`cursor-pointer transition-colors ${
                                    isRowChecked ? 'bg-emerald-50/80 hover:bg-emerald-100/60' : 'hover:bg-amber-50/30'
                                  }`}
                                >
                                  <td
                                    className="p-2.5 border-r border-slate-200 text-center"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isRowChecked}
                                      onChange={(e) => {
                                        if (!row.region) return;
                                        if (e.target.checked) {
                                          setSelectedMatrixRegions(prev =>
                                            prev.some(sel => regionNamesMatch(sel, row.region))
                                              ? prev
                                              : [...prev, row.region]
                                          );
                                        } else {
                                          setSelectedMatrixRegions(prev =>
                                            prev.filter(sel => !regionNamesMatch(sel, row.region))
                                          );
                                        }
                                      }}
                                      className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                    />
                                  </td>
                                  <td className="p-2.5 border-r border-slate-200 font-mono text-slate-600 whitespace-nowrap">
                                    {row.date || selectedDossier.facilityMatrixData?.date || selectedDossier.dateSubmitted}
                                  </td>
                                  <td className="p-2.5 border-r border-slate-200 font-bold text-slate-900">
                                    {row.region}
                                  </td>
                                  <td className="p-2.5 border-r border-slate-200 font-mono font-bold text-center bg-[#dbeafe]/40 text-blue-900">
                                    {row.packages || ''}
                                  </td>
                                  {matrixColumns.map(col => (
                                    <td
                                      key={col.id}
                                      className="p-2.5 border-r border-slate-200 font-mono font-black text-right text-slate-900 bg-slate-50/30"
                                    >
                                      {formatNumber(Number(row.quantities?.[col.id]) || 0)}
                                    </td>
                                  ))}
                                  <td className="p-2.5 font-mono font-black text-right text-amber-900 bg-amber-50/70">
                                    {formatNumber(rowTotal)}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-900 font-bold border-t-2 border-slate-400 text-white text-xs">
                            <td colSpan={3} className="p-2.5 border-r border-slate-700 uppercase tracking-wider font-black text-[11px]">
                              Total Regional Quota ({filteredMatrixRows.length} Region{filteredMatrixRows.length === 1 ? '' : 's'}):
                            </td>
                            <td className="p-2.5 border-r border-slate-700 text-center font-mono text-[10px] text-cyan-300">
                              {Array.from(new Set(filteredMatrixRows.map(r => r.packages).filter(Boolean))).join(', ')}
                            </td>
                            {matrixColumns.map(col => (
                              <td
                                key={`tot-${col.id}`}
                                className="p-2.5 border-r border-slate-700 text-right font-mono font-black text-amber-300"
                              >
                                {formatNumber(columnTotals[col.id] || 0)}
                              </td>
                            ))}
                            <td className="p-2.5 text-right font-mono font-black text-emerald-400 bg-slate-950">
                              {formatNumber(displayedTotalUnits)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* Proceeded to Facility Dossiers (Stage 3.2) inside Active Dossier */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                    <div className="px-4 py-3 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
                      <button
                        type="button"
                        onClick={() => setShowProceededSection(prev => !prev)}
                        className="flex items-center gap-2.5 flex-wrap cursor-pointer text-left"
                      >
                        <FolderArchive className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                          Proceeded to Facility Archives (Submit Breakdown to MOH)
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-emerald-100 text-emerald-900 border border-emerald-200">
                          {proceededForActiveDossier.length} {proceededForActiveDossier.length === 1 ? 'Archive' : 'Archives'}
                        </span>
                        {activeSelectionRegions.length > 0 && scopeProceededToSelection && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                            Selection: {activeSelectionRegions.join(', ')}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-2">
                        {activeSelectionRegions.length > 0 && allProceededForActiveDossier.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setScopeProceededToSelection(prev => !prev)}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold cursor-pointer transition"
                          >
                            {scopeProceededToSelection
                              ? `Show All in Archive (${allProceededForActiveDossier.length})`
                              : 'Filter to Selection'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowProceededSection(prev => !prev)}
                          className="flex items-center gap-1 text-slate-500 font-bold cursor-pointer"
                        >
                          <span>{showProceededSection ? 'Hide' : 'Show'}</span>
                          <ChevronDown className={`w-4 h-4 transition-transform ${showProceededSection ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {showProceededSection && (
                      <div className="p-4 border-t border-slate-200 space-y-4">
                        {proceededForActiveDossier.length === 0 ? (
                          <div className="p-5 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-1.5">
                            <FileText className="w-5 h-5 text-slate-300 mx-auto" />
                            <p className="text-xs font-bold text-slate-700">
                              {activeSelectionRegions.length > 0 && scopeProceededToSelection
                                ? `No facility breakdowns proceeded yet for ${activeSelectionRegions.join(', ')} inside this archive.`
                                : 'No facility breakdowns proceeded yet inside this active archive.'}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Select a region (or check region rows above) and click <strong className="text-emerald-700">Proceed to Facility</strong> to create and track its Submit Breakdown to MOH archive here.
                            </p>
                          </div>
                        ) : (
                          <>
                            <div className="overflow-x-auto bg-white">
                              <table className="w-full border-collapse text-left text-xs bg-white border border-slate-900">
                                <thead>
                                  <tr className="bg-slate-100 text-slate-950 font-bold italic text-xs select-none">
                                    <th className="py-2 px-3 w-12 border border-slate-900 text-center">S/N</th>
                                    <th className="py-2 px-3 border border-slate-900 whitespace-nowrap">Date</th>
                                    <th className="py-2 px-3 border border-slate-900">DSP Name</th>
                                    <th className="py-2 px-3 border border-slate-900">Selected Region(s)</th>
                                    <th className="py-2 px-3 border border-slate-900 text-center">Facilities</th>
                                    <th className="py-2 px-3 border border-slate-900 text-right">Units</th>
                                    <th className="py-2 px-3 border border-slate-900 text-center">Status</th>
                                    <th className="py-2 px-3 border border-slate-900 text-center">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="font-medium text-slate-900">
                                  {proceededForActiveDossier.map((procRec, idx) => {
                                    const isProcSelected = activeProceededDossier?.id === procRec.id;
                                    const procInfo = getDossierDisplayInfo(procRec, idx);
                                    const procRegions = (procRec.targetedRegions && procRec.targetedRegions.length > 0)
                                      ? procRec.targetedRegions.join(', ')
                                      : Array.from(new Set((procRec.facilityMatrixData?.rows || []).map(r => r.region).filter(Boolean))).join(', ');
                                    const facCount = procRec.facilityMatrixData?.rows?.length ?? procRec.targetedFacilitiesCount ?? 0;
                                    const matCols = procRec.facilityMatrixData?.columns || [];
                                    const matRows = procRec.facilityMatrixData?.rows || [];
                                    const assignedUnits = matRows.reduce(
                                      (sum, r) => sum + matCols.reduce((cs, c) => cs + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0),
                                      0
                                    );
                                    const displayUnits = assignedUnits > 0 ? assignedUnits : (procRec.totalQuantity || 0);
                                    return (
                                      <tr
                                        key={procRec.id}
                                        onClick={() => setSelectedProceededId(procRec.id)}
                                        className={`cursor-pointer transition-colors ${
                                          isProcSelected ? 'bg-emerald-50/90' : 'bg-white hover:bg-slate-50'
                                        }`}
                                      >
                                        <td className="py-2 px-3 border border-slate-900 text-center font-mono font-bold">
                                          {idx + 1}
                                        </td>
                                        <td className="py-2 px-3 border border-slate-900 whitespace-nowrap font-mono text-slate-800">
                                          {procRec.dateSubmitted || procRec.facilityMatrixData?.date || '-'}
                                        </td>
                                        <td className="py-2 px-3 border border-slate-900 font-bold text-slate-950">
                                          <div>{procRec.dspName || procInfo.dspName || procRec.subject || procRec.dspRefNumber}</div>
                                          <div className="text-[10px] font-mono text-slate-500">{procRec.dspRefNumber}</div>
                                        </td>
                                        <td className="py-2 px-3 border border-slate-900 font-semibold text-indigo-900">
                                          {procRegions || 'All Sent Regions'}
                                        </td>
                                        <td className="py-2 px-3 border border-slate-900 text-center font-mono font-bold">
                                          {facCount}
                                        </td>
                                        <td className="py-2 px-3 border border-slate-900 text-right font-mono font-black text-emerald-800">
                                          {formatNumber(displayUnits)}
                                        </td>
                                        <td className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap">
                                          {(() => {
                                            const statusDef = getDspStatusDefinition(procRec.status, procRec.subStage, procRec.stage);
                                            return (
                                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusDef.badgeClasses}`}>
                                                {statusDef.label}
                                              </span>
                                            );
                                          })()}
                                        </td>
                                        <td className="py-2 px-3 border border-slate-900" onClick={(e) => e.stopPropagation()}>
                                          <div className="flex items-center justify-center gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => setSelectedProceededId(procRec.id)}
                                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition ${
                                                isProcSelected
                                                  ? 'bg-emerald-600 text-white'
                                                  : 'bg-slate-900 hover:bg-black text-white'
                                              }`}
                                            >
                                              <Eye className="w-3 h-3" />
                                              <span>{isProcSelected ? 'Viewing' : 'View'}</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                onSelectRecordForBreakdown?.(procRec);
                                                onSelectSubTab?.('dsp-rhb-3-2');
                                              }}
                                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer transition"
                                              title="Open this proceeded breakdown in Submit Breakdown to MOH"
                                            >
                                              <ArrowRight className="w-3 h-3" />
                                              <span>Open Breakdown</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleExportProceededExcel(procRec)}
                                              className="p-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                                              title="Download Proceeded Facility Matrix (.xlsx)"
                                            >
                                              <FileSpreadsheet className="w-3.5 h-3.5" />
                                            </button>
                                            {confirmDeleteProceededId === procRec.id ? (
                                              <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-300 rounded px-1 py-0.5">
                                                <button
                                                  type="button"
                                                  onClick={() => handleDeleteProceededDossier(procRec)}
                                                  className="p-1 rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                                                  title="Confirm Delete"
                                                >
                                                  <Check className="w-3 h-3" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => setConfirmDeleteProceededId(null)}
                                                  className="p-1 rounded bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 cursor-pointer"
                                                  title="Cancel"
                                                >
                                                  <X className="w-3 h-3" />
                                                </button>
                                              </div>
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() => setConfirmDeleteProceededId(procRec.id)}
                                                className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                                title="Remove Proceeded Archive"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>

                            {activeProceededDossier && (
                              <div className="border-2 border-slate-900 rounded-2xl overflow-hidden bg-white shadow-sm">
                                <div className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                                  <div className="text-xs font-bold flex items-center gap-2 flex-wrap">
                                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-mono text-[10px] uppercase">
                                      Active Proceeded Archive
                                    </span>
                                    <span>{activeProceededDossier.dspName || activeProceededDossier.dspRefNumber}</span>
                                    <span className="text-slate-400 font-mono text-[11px]">
                                      • {(activeProceededDossier.targetedRegions || []).join(', ') || 'All Sent Regions'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onSelectRecordForBreakdown?.(activeProceededDossier);
                                        onSelectSubTab?.('dsp-rhb-3-2');
                                      }}
                                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <ArrowRight className="w-3.5 h-3.5" />
                                      <span>Open in 3.2 Matrix</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleExportProceededExcel(activeProceededDossier)}
                                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <FileSpreadsheet className="w-3.5 h-3.5" />
                                      <span>Excel</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => window.print()}
                                      className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer border border-slate-700"
                                      title="Print Proceeded Archive"
                                    >
                                      <Printer className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                {activeProceededMatrix.rows.length > 0 && (
                                  <div className="bg-slate-50 border-b border-slate-200 p-2.5 flex items-center justify-end">
                                    <div className="relative w-full md:w-72">
                                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                      <input
                                        type="text"
                                        value={proceededSearchQuery}
                                        onChange={(e) => setProceededSearchQuery(e.target.value)}
                                        placeholder="Search facility, region, zone, woreda..."
                                        className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                                      />
                                    </div>
                                  </div>
                                )}

                                <div className="overflow-x-auto bg-white">
                                  {activeProceededMatrix.rows.length > 0 && activeProceededMatrix.columns.length > 0 ? (
                                    <table className="w-full border-collapse text-xs select-text">
                                      <thead>
                                        <tr className="bg-[#fed7aa] border-b border-slate-300 text-slate-900 font-bold">
                                          <th className="py-2 px-3 text-center border-r border-slate-300 w-12">S/N</th>
                                          <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[95px] italic">Date</th>
                                          <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[120px]">Region</th>
                                          <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[120px]">Zone</th>
                                          <th className="py-2 px-3 text-center border-r border-slate-300 min-w-[90px]">Woreda</th>
                                          <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[200px]">Name of health facility</th>
                                          <th className="py-2 px-3 text-center border-r border-slate-300 min-w-[110px] bg-[#dbeafe]">List of Packages</th>
                                          {activeProceededMatrix.columns.map((col) => (
                                            <th key={`proc-h1-${col.id}`} className="py-1.5 px-2 text-center border-r border-slate-300 min-w-[150px] bg-[#fed7aa] font-bold leading-tight">
                                              {col.name}
                                            </th>
                                          ))}
                                          <th className="py-2 px-3 text-center bg-yellow-200 text-slate-950 font-black w-24">Row Total</th>
                                        </tr>
                                        <tr className="bg-white border-b-2 border-slate-900 text-slate-700 font-mono text-[10px]">
                                          <th className="bg-[#ffedd5] border-r border-slate-200"></th>
                                          <th className="bg-[#ffedd5] border-r border-slate-200"></th>
                                          <th className="bg-[#ffedd5] border-r border-slate-200"></th>
                                          <th className="bg-[#ffedd5] border-r border-slate-200"></th>
                                          <th className="bg-[#ffedd5] border-r border-slate-200"></th>
                                          <th className="bg-[#ffedd5] border-r border-slate-200 font-sans text-[10px] text-slate-500 px-3 text-left font-bold uppercase">
                                            Facility Breakdown
                                          </th>
                                          <th className="bg-[#eff6ff] border-r border-slate-200 font-sans text-[10px] text-slate-600 px-2 text-center italic">
                                            Package
                                          </th>
                                          {activeProceededMatrix.columns.map((col) => (
                                            <th key={`proc-h2-${col.id}`} className="py-1 px-2 text-center border-r border-slate-300 font-bold text-slate-900">
                                              {col.code}
                                            </th>
                                          ))}
                                          <th className="bg-yellow-100 text-center text-[10px] font-bold text-slate-800">Units</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {filteredProceededMatrixRows.length === 0 ? (
                                          <tr>
                                            <td colSpan={activeProceededMatrix.columns.length + 8} className="py-6 text-center text-slate-500 font-bold">
                                              No matching health facilities found in this proceeded archive.
                                            </td>
                                          </tr>
                                        ) : (
                                          filteredProceededMatrixRows.map((row, idx) => {
                                            const rowSum = activeProceededMatrix.columns.reduce(
                                              (sum, col) => sum + (Number(row.quantities[col.id] ?? row.quantities[col.code]) || 0),
                                              0
                                            );
                                            return (
                                              <tr key={row.id || idx} className="border-b border-slate-200 hover:bg-emerald-50/40">
                                                <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-600">
                                                  {idx + 1}
                                                </td>
                                                <td className="py-2 px-3 border-r border-slate-200 font-mono text-slate-700 whitespace-nowrap">
                                                  {row.date || activeProceededDossier.dateSubmitted || '-'}
                                                </td>
                                                <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-900">
                                                  {row.region || '-'}
                                                </td>
                                                <td className="py-2 px-3 border-r border-slate-200 text-slate-700">
                                                  {row.zone || '-'}
                                                </td>
                                                <td className="py-2 px-3 border-r border-slate-200 text-center font-mono text-slate-700">
                                                  {row.woreda || '-'}
                                                </td>
                                                <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-900">
                                                  {row.healthFacility || row.customerDescription || '-'}
                                                </td>
                                                <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-blue-900 bg-[#dbeafe]/30">
                                                  {row.packages || '-'}
                                                </td>
                                                {activeProceededMatrix.columns.map((col) => {
                                                  const val = Number(row.quantities[col.id] ?? row.quantities[col.code]) || 0;
                                                  return (
                                                    <td
                                                      key={`proc-cell-${row.id}-${col.id}`}
                                                      className={`py-2 px-2 border-r border-slate-200 text-center font-mono font-bold ${
                                                        val > 0 ? 'text-slate-950 font-black' : 'text-slate-400'
                                                      }`}
                                                    >
                                                      {formatNumber(val)}
                                                    </td>
                                                  );
                                                })}
                                                <td className="py-2 px-3 text-center font-mono font-black text-amber-950 bg-amber-50">
                                                  {formatNumber(rowSum)}
                                                </td>
                                              </tr>
                                            );
                                          })
                                        )}
                                      </tbody>
                                      {filteredProceededMatrixRows.length > 0 && (
                                        <tfoot>
                                          <tr className="bg-slate-900 text-white font-black text-xs">
                                            <td colSpan={7} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-400 font-mono">
                                              Total Assigned ({filteredProceededMatrixRows.length} Facilities):
                                            </td>
                                            {activeProceededMatrix.columns.map((col) => {
                                              const cTotal = filteredProceededMatrixRows.reduce(
                                                (sum, r) => sum + (Number(r.quantities[col.id] ?? r.quantities[col.code]) || 0),
                                                0
                                              );
                                              return (
                                                <td key={`proc-tot-${col.id}`} className="py-2.5 px-2 text-center border-r border-slate-700 font-mono text-cyan-300">
                                                  {formatNumber(cTotal)}
                                                </td>
                                              );
                                            })}
                                            <td className="py-2.5 px-3 text-center font-mono text-emerald-300 bg-emerald-950">
                                              {formatNumber(
                                                filteredProceededMatrixRows.reduce(
                                                  (sum, r) =>
                                                    sum +
                                                    activeProceededMatrix.columns.reduce(
                                                      (cs, col) => cs + (Number(r.quantities[col.id] ?? r.quantities[col.code]) || 0),
                                                      0
                                                    ),
                                                  0
                                                )
                                              )}
                                            </td>
                                          </tr>
                                        </tfoot>
                                      )}
                                    </table>
                                  ) : (
                                    <table className="w-full border-collapse text-xs select-text">
                                      <thead>
                                        <tr className="bg-[#FFA500] text-black italic font-bold text-xs border-b-2 border-black">
                                          <th className="py-2 px-3 text-center border-r border-black w-12">S/N</th>
                                          <th className="py-2 px-3 text-left border-r border-black font-mono">Material</th>
                                          <th className="py-2 px-3 text-left border-r border-black">Material Description</th>
                                          <th className="py-2 px-3 text-right">Quota Qty</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {(activeProceededDossier.itemsIncluded || []).length === 0 ? (
                                          <tr>
                                            <td colSpan={4} className="py-6 text-center text-slate-500 font-bold">
                                              No facility rows recorded yet — click Open in 3.2 Matrix to allocate facilities.
                                            </td>
                                          </tr>
                                        ) : (
                                          (activeProceededDossier.itemsIncluded || []).map((it, idx) => (
                                            <tr key={`proc-fb-${idx}`} className="border-b border-slate-200 hover:bg-amber-50/40">
                                              <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-600">{idx + 1}</td>
                                              <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-indigo-900">{it.material}</td>
                                              <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-900">{it.description || it.materialDescription}</td>
                                              <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">{formatNumber(Number(it.quantity ?? it.qty) || 0)}</td>
                                            </tr>
                                          ))
                                        )}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Equipment Allocation Summary for Selected Dossier / Region */}
                  <div className="hidden space-y-2 pt-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                          Sent Equipment Quota Summary ({matrixColumns.length} Material Codes)
                        </h4>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">
                        Total Earmarked: {formatNumber(displayedTotalUnits)} Units
                        {selectedDossier.totalValuationETB > 0 ? ` • ${formatCurrency(selectedDossier.totalValuationETB)}` : ''}
                      </span>
                    </div>

                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-100 border-b border-slate-200 text-slate-800 font-bold select-none text-[11px]">
                            <th className="py-2.5 px-3 border-r border-slate-200 w-12 text-center">S/N</th>
                            <th className="py-2.5 px-3 border-r border-slate-200 w-36">Material Code</th>
                            <th className="py-2.5 px-3 border-r border-slate-200 min-w-[200px]">Equipment Description</th>
                            <th className="py-2.5 px-3 border-r border-slate-200 w-32 text-right">Sent Quota Qty</th>
                            <th className="py-2.5 px-3 w-36 text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700">
                          {matrixColumns.map((col, idx) => (
                            <tr key={col.id} className="hover:bg-amber-50/40 transition-colors">
                              <td className="py-2.5 px-3 border-r border-slate-100 text-center font-mono font-bold text-slate-500 bg-slate-50/30">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-3 border-r border-slate-100 font-mono font-bold text-indigo-700 bg-indigo-50/10">
                                {col.code}
                              </td>
                              <td className="py-2.5 px-3 border-r border-slate-100 font-bold text-slate-900">
                                {col.name}
                              </td>
                              <td className="py-2.5 px-3 border-r border-slate-100 text-right font-black text-amber-700 font-mono">
                                {formatNumber(columnTotals[col.id] || 0)} units
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <button
                                  onClick={() => handleBreakItemForFacility(selectedDossier)}
                                  className="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 text-[10px] font-bold border border-amber-200 transition cursor-pointer"
                                >
                                  Break for Facility
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-50 border-t-2 border-slate-300 font-bold text-slate-900 text-xs">
                            <td colSpan={3} className="py-2.5 px-3 text-right uppercase tracking-wider font-black text-[11px]">
                              Total Quota Summary:
                            </td>
                            <td className="py-2.5 px-3 text-right font-black text-amber-800 font-mono">
                              {formatNumber(displayedTotalUnits)} units
                            </td>
                            <td></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                </div>

                {selectedDossier.notes && (
                  <div className="hidden mx-4 mb-4 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600">
                    <span className="font-bold text-slate-800 block text-[10px] uppercase tracking-wider mb-1">
                      Ministerial Guidelines & Transmittal Directives:
                    </span>
                    <p className="italic">{selectedDossier.notes}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
