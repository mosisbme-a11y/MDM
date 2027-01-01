import React, { useState, useMemo, useEffect } from 'react';
import {
  Warehouse,
  Search,
  Download,
  FileSpreadsheet,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Building2,
  BarChart3,
  Calendar,
  ShieldCheck,
  Truck,
  BellRing,
  Volume2,
  Maximize2,
  Minimize2
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { DspWorkflowRecord, EpssSubTab, MultipleStockRecord, DistributionDataRecord, ReceivingDataRecord } from '../types';
import { formatNumber } from '../utils/formatters';
import { canonicalizeSubStage, isDossierInTier } from '../data/defaultDspWorkflows';
import { isMovementType101, parseReceivingAmount } from '../data/defaultReceivingData';
import { EPSS_HUBS_REGISTRY, getHubByCode } from '../data/epssHubs';
import { resolveCanonicalEpssDspName } from '../utils/dspDisplayUtils';
import { playSystemAudioChime } from '../utils/systemSettings';
import {
  getDspStatusDefinition,
  DSP_STATUS_ORDER,
  normalizeDspStatus
} from '../utils/dspStatusDefinitions';

interface BranchReceivedDspViewProps {
  records: DspWorkflowRecord[];
  setRecords?: React.Dispatch<React.SetStateAction<DspWorkflowRecord[]>>;
  multipleStockItems?: MultipleStockRecord[];
  distributionRecords?: DistributionDataRecord[];
  receivingRecords?: ReceivingDataRecord[];
  mode: '4.1' | '4.2' | '4.3';
  onSelectSubTab?: (tab: EpssSubTab) => void;
  onTriggerCloudSync?: (
    successMsg: string,
    mutation: {
      type: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE' | 'DELIVERY_UPDATE' | 'DELETE' | 'MAINTENANCE_LOG';
      title: string;
      payload?: any;
    }
  ) => void;
}

interface BranchColumn {
  id: string;
  name: string;
  code: string;
}

interface BranchAllocationRow {
  id: string;
  date: string;
  region: string;
  zone: string;
  woreda: string;
  healthFacility: string;
  packages: string;
  hubCode: string;
  hubName: string;
  quantities: Record<string, number>;
  totalQty: number;
}

const formatHub = (name?: string, code?: string) => {
  const n = (name || '').trim();
  const c = (code || '').trim();
  if (!n) return c || '';
  if (!c) return n;
  if (n.toLowerCase() === c.toLowerCase() || n.includes(c) || c.includes(n)) {
    return n.length >= c.length ? n : c;
  }
  return `${n} (${c})`;
};

const normText = (v?: string): string =>
  (v || '').trim().toLowerCase().replace(/\s+/g, ' ');

const normFacilityKey = (v?: string): string =>
  (v || '').trim().toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();

const stripFacilityCore = (v?: string): string =>
  normFacilityKey(v)
    .replace(/\b(hospital|health|center|centre|clinic|hc|general|primary|specialized|comprehensive|medical|college|referral|university|teaching)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const normalizePlantToHubCode = (plant?: string): string => {
  const raw = (plant || '').trim();
  if (!raw) return '';
  const upper = raw.toUpperCase();
  const parenMatch = upper.match(/\(([A-Z0-9]{2,8})\)/);
  if (parenMatch) return parenMatch[1];

  const exactHub = EPSS_HUBS_REGISTRY.find(
    h => h.code.toUpperCase() === upper || h.name.toUpperCase() === upper
  );
  if (exactHub) return exactHub.code.toUpperCase();

  const lower = raw.toLowerCase();
  if (lower.includes('head office') || lower.includes('central')) return 'HO01';
  if (lower.includes('addis ababa') && lower.includes('2')) return 'AA02';
  if (lower.includes('addis ababa')) return 'AA01';
  if (lower.includes('adama')) return 'AD01';
  if (lower.includes('arba minch')) return 'AR01';
  if (lower.includes('assosa')) return 'AS01';
  if (lower.includes('bahir dar')) return 'BD01';
  if (lower.includes('dessie')) return 'DE01';
  if (lower.includes('dire dawa')) return 'DI01';
  if (lower.includes('gambella')) return 'GA01';
  if (lower.includes('gondar')) return 'GO01';
  if (lower.includes('hawassa')) return 'HA01';
  if (lower.includes('jimma')) return 'JI01';
  if (lower.includes('jijiga')) return 'JJ01';
  if (lower.includes('kebri')) return 'KD01';
  if (lower.includes('mekelle')) return 'MK01';
  if (lower.includes('negele')) return 'NB01';
  if (lower.includes('nekemte')) return 'NK01';
  if (lower.includes('semera')) return 'SE01';
  if (lower.includes('shire')) return 'SH01';

  return upper;
};

const doesMaterialMatch = (
  targetCode: string,
  targetDesc: string,
  candCode?: string,
  candDesc?: string
): boolean => {
  const matUpper = (targetCode || '').trim().toUpperCase();
  const descNorm = normText(targetDesc);
  const cMat = (candCode || '').trim().toUpperCase();
  const cDesc = normText(candDesc);
  return (
    (matUpper !== '' && matUpper !== '-' && cMat === matUpper) ||
    ((!cMat || matUpper === '' || matUpper === '-') && descNorm !== '' && cDesc === descNorm)
  );
};

const sortByFacilityAlpha = <T extends { healthFacility: string }>(rows: T[]): T[] =>
  [...rows].sort((a, b) =>
    (a.healthFacility || '').localeCompare(b.healthFacility || '', undefined, { sensitivity: 'base' })
  );

const extractFacilityFromReceivingRecord = (rec: ReceivingDataRecord): string => {
  const raw = rec.rawImportedRow;
  if (!raw || typeof raw !== 'object') return '';
  for (const key of Object.keys(raw)) {
    const norm = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (
      norm === 'healthfacility' ||
      norm === 'facilityname' ||
      norm === 'facility' ||
      norm === 'customername' ||
      norm === 'customer' ||
      norm === 'customerdescription' ||
      norm === 'nameofhealthfacility' ||
      norm === 'recipient' ||
      norm === 'goodsrecipient'
    ) {
      const val = String(raw[key] ?? '').trim();
      if (val && val !== '-') return val;
    }
  }
  return '';
};

const findMatchingFacilityEntry = <T extends { key: string; name: string }>(
  targetFacilityName: string,
  candidateMap: Map<string, T>,
  usedKeys: Set<string>
): { key: string; entry: T } | null => {
  const exactKey = normFacilityKey(targetFacilityName) || targetFacilityName.trim().toLowerCase();
  const exact = candidateMap.get(exactKey);
  if (exact && !usedKeys.has(exactKey)) {
    return { key: exactKey, entry: exact };
  }
  const core = stripFacilityCore(targetFacilityName);
  if (core.length >= 3) {
    const coreMatches = Array.from(candidateMap.values()).filter(
      cand => !usedKeys.has(cand.key) && stripFacilityCore(cand.name) === core
    );
    if (coreMatches.length === 1) {
      return { key: coreMatches[0].key, entry: coreMatches[0] };
    }
  }
  return null;
};

export const BranchReceivedDspView: React.FC<BranchReceivedDspViewProps> = ({
  records,
  setRecords,
  multipleStockItems = [],
  distributionRecords = [],
  receivingRecords = [],
  mode,
  onSelectSubTab,
  onTriggerCloudSync
}) => {
  const branchRecords = useMemo(() => {
    return records
      .filter(r => {
        const sub = canonicalizeSubStage(r.subStage, r.stage);
        return isDossierInTier(r, 'branches-dsp-management') && (sub === '4.1' || sub === '4.2' || sub === '4.3');
      })
      .sort((a, b) => new Date(b.dateSubmitted).getTime() - new Date(a.dateSubmitted).getTime());
  }, [records]);

  const [selectedDossierId, setSelectedDossierId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHubFilter, setSelectedHubFilter] = useState('all');
  const [distributionStatusFilter, setDistributionStatusFilter] = useState<'all' | 'Delivered' | 'Partial' | 'Pending'>('all');
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [inspectingQuantityModal, setInspectingQuantityModal] = useState<{
    type: 'dspAllocated' | 'receiving' | 'dspDistributed' | 'remain';
    title: string;
    subtitle?: string;
    hub: string;
    materialCode: string;
    materialDescription: string;
    allocatedTotal?: number;
    dspTotal?: number;
    remainTotal?: number;
    records: any[];
  } | null>(null);

  useEffect(() => {
    if (branchRecords.length > 0 && !branchRecords.some(r => r.id === selectedDossierId)) {
      setSelectedDossierId(branchRecords[0].id);
    } else if (branchRecords.length === 0 && selectedDossierId) {
      setSelectedDossierId('');
    }
  }, [branchRecords, selectedDossierId]);

  const activeDossier = useMemo(() => {
    return branchRecords.find(r => r.id === selectedDossierId) || branchRecords[0] || null;
  }, [branchRecords, selectedDossierId]);

  const canonicalDspName = useMemo(
    () => resolveCanonicalEpssDspName(records, activeDossier),
    [records, activeDossier]
  );

  // Branch Institutional Profile state
  const [branchAuthPerson, setBranchAuthPerson] = useState('');
  const [branchRole, setBranchRole] = useState('');
  const [branchOrganization, setBranchOrganization] = useState('');
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [completionNotes, setCompletionNotes] = useState('');
  const [completionDate, setCompletionDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [completionError, setCompletionError] = useState<string | null>(null);

  useEffect(() => {
    if (activeDossier) {
      setBranchAuthPerson(activeDossier.authorizedPerson || activeDossier.signatory || '');
      setBranchRole(activeDossier.role || activeDossier.signatoryRole || '');
      const rawOrg = (activeDossier.organization || activeDossier.senderOrg || '').trim();
      const upperOrg = rawOrg.toUpperCase();
      setBranchOrganization(upperOrg === 'RHB' || upperOrg === 'MOH' ? '' : rawOrg);
    }
  }, [activeDossier?.id]);

  const handleSaveBranchProfile = () => {
    if (!activeDossier || !setRecords) return;
    const cleanOrg = branchOrganization.trim();
    if (cleanOrg.toUpperCase() === 'RHB' || cleanOrg.toUpperCase() === 'MOH') {
      setProfileNotice('RHB and MOH Organizations are inactive in Branch Management.');
      setTimeout(() => setProfileNotice(null), 3000);
      return;
    }
    const cleanPerson = branchAuthPerson.trim();
    const cleanRole = branchRole.trim();
    const cleanDspName = canonicalDspName || activeDossier.dspName || activeDossier.dspRefNumber;

    const updatedRecord: DspWorkflowRecord = {
      ...activeDossier,
      dspName: cleanDspName,
      authorizedPerson: cleanPerson || activeDossier.authorizedPerson,
      signatory: cleanPerson || activeDossier.signatory,
      role: cleanRole || activeDossier.role,
      signatoryRole: cleanRole || activeDossier.signatoryRole,
      organization: cleanOrg,
      senderOrg: cleanOrg
    };

    setRecords(prev => prev.map(r => (r.id === activeDossier.id ? updatedRecord : r)));
    onTriggerCloudSync?.(`Updated Branch Institutional Profile for ${cleanDspName}`, {
      type: 'UPDATE',
      title: `Branch Profile Updated: ${cleanDspName}`,
      payload: updatedRecord
    });
    setProfileNotice(`✓ Saved Branch Institutional Profile (${cleanOrg}) for "${cleanDspName}"`);
    setTimeout(() => setProfileNotice(null), 3000);
  };

  const handleConfirmBranchCompletion = () => {
    if (!activeDossier || !setRecords) return;
    const cleanPerson = branchAuthPerson.trim();
    const cleanRole = branchRole.trim();
    const cleanOrg = branchOrganization.trim() || 'EPSS Branch';
    if (!cleanPerson) {
      setCompletionError('Please enter the Authorized person name before marking this DSP completed.');
      return;
    }

    const cleanDspName = canonicalDspName || activeDossier.dspName || activeDossier.dspRefNumber;
    const cleanNotes = completionNotes.trim();
    const deliveredLines = distributionStatusRows.filter(r => r.status === 'Delivered').length;
    const partialLines = distributionStatusRows.filter(r => r.status === 'Partial').length;
    const pendingLines = distributionStatusRows.filter(r => r.status === 'Pending').length;
    const completionStamp = `Completed by ${cleanPerson}${cleanRole ? ` (${cleanRole})` : ''} • ${cleanOrg} on ${completionDate} (${deliveredLines} Delivered, ${partialLines} Partial, ${pendingLines} Pending).${cleanNotes ? ` Notes: ${cleanNotes}` : ''}`;

    const completedRecord: DspWorkflowRecord = {
      ...activeDossier,
      dspName: cleanDspName,
      status: 'Completed',
      subStage: '4.3',
      stageTitle: 'DSP Distribution Status',
      authorizedPerson: cleanPerson,
      signatory: cleanPerson,
      role: cleanRole || activeDossier.role,
      signatoryRole: cleanRole || activeDossier.signatoryRole,
      organization: cleanOrg,
      senderOrg: cleanOrg,
      notes: activeDossier.notes ? `${activeDossier.notes}\n${completionStamp}` : completionStamp
    };

    setRecords(prev => prev.map(r => (r.id === activeDossier.id ? completedRecord : r)));
    onTriggerCloudSync?.(
      `✓ Marked "${cleanDspName}" as Completed and notified EPSS Head Office!`,
      {
        type: 'STATUS_CHANGE',
        title: `Completed DSP: ${cleanDspName}`,
        payload: completedRecord
      }
    );
    playSystemAudioChime?.('success');
    setIsCompleteModalOpen(false);
    setCompletionError(null);
    setCompletionNotes('');
    setProfileNotice(`✓ Marked "${cleanDspName}" as Completed & sent final sign-off to EPSS Head Office.`);
    setTimeout(() => setProfileNotice(null), 5000);
  };

  const columns = useMemo<BranchColumn[]>(() => {
    if (activeDossier?.hubAggregationData?.columns?.length) {
      return activeDossier.hubAggregationData.columns.map((c: any) => ({ id: c.id, name: c.name, code: c.code }));
    }
    if (activeDossier?.facilityMatrixData?.columns?.length) {
      return activeDossier.facilityMatrixData.columns.map((c: any) => ({ id: c.id, name: c.name, code: c.code }));
    }
    if (activeDossier?.stage4MatrixData?.columns?.length) {
      return activeDossier.stage4MatrixData.columns.map((c: any) => ({ id: c.id, name: c.name, code: c.code }));
    }
    return [];
  }, [activeDossier]);

  const allocations = useMemo<BranchAllocationRow[]>(() => {
    if (activeDossier?.hubAggregationData?.allocations?.length) {
      return activeDossier.hubAggregationData.allocations.map((a: any, idx: number) => ({
        id: a.id || `br-alloc-${idx}`,
        date: activeDossier.dateSubmitted || '',
        region: a.region || '',
        zone: a.zone || '',
        woreda: a.woreda || '',
        healthFacility: a.healthFacility || '',
        packages: a.packages || '',
        hubCode: a.hubCode || '',
        hubName: a.hubName || (a.hubCode ? getHubByCode(a.hubCode)?.name || a.hubCode : ''),
        quantities: a.quantities || {},
        totalQty: Number(a.totalQty) || 0
      }));
    }

    const rows =
      activeDossier?.facilityMatrixData?.rows ||
      activeDossier?.stage4MatrixData?.rows ||
      [];

    return rows.map((r: any, idx: number) => {
      const hubCode = r.hub || r.plant || '';
      const hubInfo = hubCode ? getHubByCode(hubCode) : undefined;
      const quantities: Record<string, number> = r.quantities || {};
      const totalQty = columns.reduce((s, c) => s + (Number(quantities[c.id]) || 0), 0);
      return {
        id: r.id || `br-row-${idx}`,
        date: r.date || activeDossier?.dateSubmitted || '',
        region: r.region || '',
        zone: r.zone || '',
        woreda: r.woreda || '',
        healthFacility: r.healthFacility || r.customerDescription || '',
        packages: r.packages || '',
        hubCode,
        hubName: hubInfo?.name || hubCode,
        quantities,
        totalQty
      };
    });
  }, [activeDossier, columns]);

  const uniqueHubs = useMemo(() => {
    const map = new Map<string, string>();
    allocations.forEach(a => {
      if (a.hubCode) map.set(a.hubCode, a.hubName || a.hubCode);
    });
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [allocations]);

  const filteredAllocations = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return allocations.filter(a => {
      const matchHub = selectedHubFilter === 'all' || a.hubCode === selectedHubFilter;
      const matchSearch =
        !q ||
        a.healthFacility.toLowerCase().includes(q) ||
        a.region.toLowerCase().includes(q) ||
        a.zone.toLowerCase().includes(q) ||
        a.woreda.toLowerCase().includes(q) ||
        a.hubCode.toLowerCase().includes(q) ||
        a.hubName.toLowerCase().includes(q);
      return matchHub && matchSearch;
    });
  }, [allocations, selectedHubFilter, searchQuery]);

  // 4.2 Comparison rows: DSP data by Material Code, Material Description, Quantity, Delivery Amount, WBS Element, Package, Remaining Quantity, Status
  const comparisonRows = useMemo(() => {
    if (mode !== '4.2' || !activeDossier) return [];

    // 1. Build WBS Element lookup across active dossier, upstream dossiers, distribution, receiving, and stock
    const wbsByMaterial = new Map<string, string>();
    const setWbsIfEmpty = (matRaw: string | undefined, wbsRaw: string | undefined) => {
      const m = (matRaw || '').trim().toUpperCase();
      const w = (wbsRaw || '').trim();
      if (m && w && w !== '-' && !wbsByMaterial.has(m)) {
        wbsByMaterial.set(m, w);
      }
    };

    // Priority 1: Active dossier itemsIncluded & exactRows
    activeDossier.itemsIncluded?.forEach(it => setWbsIfEmpty(it.material, it.wbsElement));
    activeDossier.exactRows?.forEach(r => setWbsIfEmpty(String(r['Material'] || r['Material Code'] || ''), String(r['WBS Element'] || '')));

    // Priority 2: Upstream dossiers (same DSP Name first, then any dossier)
    const cleanCanon = (canonicalDspName || '').trim().toLowerCase();
    const sortedUpstream = [...records].sort((a, b) => {
      const aMatch = cleanCanon && (a.dspName || '').trim().toLowerCase() === cleanCanon ? 1 : 0;
      const bMatch = cleanCanon && (b.dspName || '').trim().toLowerCase() === cleanCanon ? 1 : 0;
      return bMatch - aMatch;
    });
    sortedUpstream.forEach(rec => {
      rec.itemsIncluded?.forEach(it => setWbsIfEmpty(it.material, it.wbsElement));
      rec.exactRows?.forEach(r => setWbsIfEmpty(String(r['Material'] || r['Material Code'] || ''), String(r['WBS Element'] || '')));
    });

    // Priority 3: Distribution, Receiving, MultipleStock
    distributionRecords.forEach(d => setWbsIfEmpty(d.materialCode, d.wbsElementDescr));
    receivingRecords.forEach(r => setWbsIfEmpty(r.material, r.wbsElement));
    multipleStockItems.forEach(s => setWbsIfEmpty(s.material, s.wbsElement));

    // 2. Group DSP allocations by material (across filtered allocations respecting hub & search filters)
    const grouped = new Map<
      string,
      {
        materialCode: string;
        materialDescription: string;
        quantity: number;
        packages: Set<string>;
        hubCodes: Set<string>;
        facilityNames: Set<string>;
      }
    >();

    filteredAllocations.forEach(a => {
      columns.forEach(col => {
        const qty = Number(a.quantities[col.id]) || 0;
        if (qty <= 0) return;
        const matKey = (col.code || col.name || col.id).trim().toUpperCase();
        const existing = grouped.get(matKey);
        if (existing) {
          existing.quantity += qty;
          if (a.packages && a.packages.trim()) existing.packages.add(a.packages.trim());
          if (a.hubCode && a.hubCode.trim()) existing.hubCodes.add(a.hubCode.trim().toUpperCase());
          if (a.healthFacility && a.healthFacility.trim()) existing.facilityNames.add(a.healthFacility.trim().toLowerCase());
        } else {
          const pkgSet = new Set<string>();
          if (a.packages && a.packages.trim()) pkgSet.add(a.packages.trim());
          const hubSet = new Set<string>();
          if (a.hubCode && a.hubCode.trim()) hubSet.add(a.hubCode.trim().toUpperCase());
          const facSet = new Set<string>();
          if (a.healthFacility && a.healthFacility.trim()) facSet.add(a.healthFacility.trim().toLowerCase());
          grouped.set(matKey, {
            materialCode: col.code || '',
            materialDescription: col.name || '',
            quantity: qty,
            packages: pkgSet,
            hubCodes: hubSet,
            facilityNames: facSet
          });
        }
      });
    });

    // Derive from activeDossier.itemsIncluded if no matrix columns/allocations exist
    if (grouped.size === 0 && activeDossier.itemsIncluded?.length) {
      activeDossier.itemsIncluded.forEach((it) => {
        const matCode = (it.material || '').trim();
        const matKey = (matCode || it.description || it.materialDescription || '').toUpperCase();
        const qty = Number(it.quantity ?? it.qty) || 0;
        if (qty <= 0 && !it.description) return;
        const hubSet = new Set<string>();
        if (it.plant) {
          it.plant.split(',').map(p => p.trim().toUpperCase()).filter(Boolean).forEach(p => hubSet.add(p));
        }
        const existing = grouped.get(matKey);
        if (existing) {
          existing.quantity += qty;
          hubSet.forEach(h => existing.hubCodes.add(h));
        } else {
          grouped.set(matKey, {
            materialCode: matCode,
            materialDescription: it.description || it.materialDescription || '',
            quantity: qty,
            packages: new Set<string>(),
            hubCodes: hubSet,
            facilityNames: new Set<string>()
          });
        }
      });
    }

    // 3. Match Delivery Amount from DistributionDataRecord[] for each DSP material
    return Array.from(grouped.values()).map((row, idx) => {
      const matUpper = row.materialCode.trim().toUpperCase();
      const descLower = row.materialDescription.trim().toLowerCase();

      const matchingDeliveries = distributionRecords.filter(d => {
        const dMat = (d.materialCode || '').trim().toUpperCase();
        const dDesc = (d.materialDescr || '').trim().toLowerCase();
        const matMatch = (matUpper && dMat === matUpper) || (!dMat && descLower && dDesc === descLower);
        if (!matMatch) return false;

        if (selectedHubFilter !== 'all') {
          return (d.plant || '').trim().toUpperCase() === selectedHubFilter.trim().toUpperCase();
        }
        if (row.hubCodes.size > 0) {
          const dPlant = (d.plant || '').trim().toUpperCase();
          const dCust = (d.customerName || '').trim().toLowerCase();
          return row.hubCodes.has(dPlant) || (dCust !== '' && row.facilityNames.has(dCust));
        }
        return true;
      });

      const deliveryAmount = matchingDeliveries.reduce((sum, d) => sum + (Number(d.quantity) || 0), 0);
      const remainingQuantity = Math.max(0, row.quantity - deliveryAmount);
      const status: 'Delivered' | 'Partial' | 'Pending' =
        row.quantity > 0 && deliveryAmount >= row.quantity
          ? 'Delivered'
          : deliveryAmount > 0
            ? 'Partial'
            : 'Pending';

      const wbsElement = wbsByMaterial.get(matUpper) || '';
      const packageLabel = row.packages.size > 0 ? Array.from(row.packages).join(', ') : '';

      return {
        id: `cmp-${idx}-${row.materialCode}`,
        materialCode: row.materialCode,
        materialDescription: row.materialDescription,
        quantity: row.quantity,
        deliveryAmount,
        wbsElement,
        packageLabel,
        remainingQuantity,
        status
      };
    });
  }, [
    mode,
    activeDossier,
    filteredAllocations,
    columns,
    records,
    canonicalDspName,
    distributionRecords,
    receivingRecords,
    multipleStockItems,
    selectedHubFilter
  ]);

  // Helper: fetch Health Facility allocations for a specific (Hub, Material) from Received DSP (sorted alphabetically by Facility Name)
  const extractAllocatedFacilities = (
    hub: string,
    materialCode: string,
    materialDescription: string
  ) => {
    const hubUpper = normalizePlantToHubCode(hub);

    const collectFromSource = (
      sourceAllocations: BranchAllocationRow[],
      sourceCols: BranchColumn[],
      dossierLabel: string
    ) => {
      const matchingCols = sourceCols.filter(col =>
        doesMaterialMatch(materialCode, materialDescription, col.code, col.name)
      );
      if (matchingCols.length === 0) return [];

      const byFacility = new Map<
        string,
        {
          healthFacility: string;
          hubCode: string;
          hubName: string;
          region: string;
          zone: string;
          woreda: string;
          packages: Set<string>;
          allocatedQty: number;
          sourceDossier: string;
        }
      >();

      sourceAllocations.forEach(a => {
        if (normalizePlantToHubCode(a.hubCode || a.hubName) !== hubUpper) return;
        const qtyForMat = matchingCols.reduce((sum, col) => sum + (Number(a.quantities?.[col.id]) || 0), 0);
        if (qtyForMat <= 0) return;

        const hfName = (a.healthFacility || 'Unnamed Health Facility').trim();
        const hfKey = normFacilityKey(hfName) || hfName.toLowerCase();
        const existing = byFacility.get(hfKey);
        if (existing) {
          existing.allocatedQty += qtyForMat;
          if (a.packages?.trim()) existing.packages.add(a.packages.trim());
        } else {
          const pkgSet = new Set<string>();
          if (a.packages?.trim()) pkgSet.add(a.packages.trim());
          byFacility.set(hfKey, {
            healthFacility: hfName,
            hubCode: hubUpper,
            hubName: a.hubName || getHubByCode(hubUpper)?.name || hubUpper,
            region: a.region || '',
            zone: a.zone || '',
            woreda: a.woreda || '',
            packages: pkgSet,
            allocatedQty: qtyForMat,
            sourceDossier: dossierLabel
          });
        }
      });

      return Array.from(byFacility.values()).map(item => ({
        healthFacility: item.healthFacility,
        hubCode: item.hubCode,
        hubName: item.hubName,
        region: item.region,
        zone: item.zone,
        woreda: item.woreda,
        packages: Array.from(item.packages).join(', '),
        allocatedQty: item.allocatedQty,
        sourceDossier: item.sourceDossier
      }));
    };

    const primaryDossierLabel =
      canonicalDspName || activeDossier?.dspName || activeDossier?.dspRefNumber || 'Received DSP';
    const primary = collectFromSource(allocations, columns, primaryDossierLabel);
    if (primary.length > 0) {
      return sortByFacilityAlpha(primary);
    }

    // Fallback: check matching upstream/branch dossiers (Received DSP / HO Hubs) if active dossier lacked facility allocations
    const cleanCanon = normText(canonicalDspName || activeDossier?.dspName || '');
    const matchingRef = normText(activeDossier?.dspRefNumber || '');
    const candidateDossiers = records.filter(r => {
      const sub = canonicalizeSubStage(r.subStage, r.stage);
      const isBranchOrHoHub =
        isDossierInTier(r, 'branches-dsp-management') ||
        (isDossierInTier(r, 'head-office-dsp') && (sub === '1.3.1' || sub === '1.3.2' || sub === '1.3'));
      if (!isBranchOrHoHub) return false;
      if (cleanCanon && normText(r.dspName) === cleanCanon) return true;
      if (matchingRef && normText(r.dspRefNumber) === matchingRef) return true;
      return false;
    });

    for (const cand of candidateDossiers) {
      const candCols: BranchColumn[] = cand.hubAggregationData?.columns?.length
        ? cand.hubAggregationData.columns.map((c: any) => ({ id: c.id, name: c.name, code: c.code }))
        : cand.facilityMatrixData?.columns?.length
          ? cand.facilityMatrixData.columns.map((c: any) => ({ id: c.id, name: c.name, code: c.code }))
          : [];
      const candRawAllocs = cand.hubAggregationData?.allocations || cand.facilityMatrixData?.rows || [];
      if (!candCols.length || !candRawAllocs.length) continue;

      const candAllocs: BranchAllocationRow[] = candRawAllocs.map((a: any, idx: number) => ({
        id: a.id || `cand-alloc-${idx}`,
        date: cand.dateSubmitted || '',
        region: a.region || '',
        zone: a.zone || '',
        woreda: a.woreda || '',
        healthFacility: a.healthFacility || a.customerDescription || '',
        packages: a.packages || '',
        hubCode: a.hubCode || a.hub || a.plant || '',
        hubName: a.hubName || '',
        quantities: a.quantities || {},
        totalQty: Number(a.totalQty) || 0
      }));
      const found = collectFromSource(candAllocs, candCols, cand.dspName || cand.dspRefNumber || 'Received DSP');
      if (found.length > 0) {
        return sortByFacilityAlpha(found);
      }
    }

    return [];
  };

  // Helper: fetch Receiving Data records strictly for Movement Type 101, matched by Hub + Material Code (and Facility Name when present on receiving row)
  const extractReceiving101Records = (
    hub: string,
    materialCode: string,
    materialDescription: string,
    allocatedList?: ReturnType<typeof extractAllocatedFacilities>
  ) => {
    const hubUpper = normalizePlantToHubCode(hub);
    const allocList = allocatedList ?? extractAllocatedFacilities(hub, materialCode, materialDescription);
    const allocByKey = new Map<string, { key: string; name: string }>();
    allocList.forEach(a => {
      const key = normFacilityKey(a.healthFacility) || a.healthFacility.trim().toLowerCase();
      if (!allocByKey.has(key)) allocByKey.set(key, { key, name: a.healthFacility });
    });

    return receivingRecords
      .filter(rec => {
        if (!isMovementType101(rec.movementType)) return false;
        if (parseReceivingAmount(rec.amtInLocCur) < 0) return false;
        const q = Number(rec.quantity) || 0;
        if (q <= 0) return false;
        const rPlant = normalizePlantToHubCode(rec.plant);
        if (rPlant !== hubUpper) return false;
        if (!doesMaterialMatch(materialCode, materialDescription, rec.material, rec.materialDescription)) {
          return false;
        }
        // If receiving row includes a facility/customer name, compare against Received DSP facility names
        const recFacility = extractFacilityFromReceivingRecord(rec);
        if (recFacility && allocByKey.size > 0) {
          return findMatchingFacilityEntry(recFacility, allocByKey, new Set()) !== null;
        }
        return true;
      })
      .sort((a, b) =>
        (a.postingDate || a.entryDate || '').localeCompare(b.postingDate || b.entryDate || '')
      );
  };

  // Helper: match Distribution Data (MD Deliver to HF) against Received DSP by Material Code & Facility Name, aggregated per Facility and sorted alphabetically A–Z
  const extractDistributedFacilities = (
    hub: string,
    materialCode: string,
    materialDescription: string,
    allocatedList?: ReturnType<typeof extractAllocatedFacilities>
  ) => {
    const hubUpper = normalizePlantToHubCode(hub);
    const allocList = allocatedList ?? extractAllocatedFacilities(hub, materialCode, materialDescription);

    const matchingDistRows = distributionRecords.filter(dist => {
      const q = Number(dist.quantity) || 0;
      if (q <= 0) return false;
      if (normalizePlantToHubCode(dist.plant) !== hubUpper) return false;
      return doesMaterialMatch(materialCode, materialDescription, dist.materialCode, dist.materialDescr);
    });

    type DistAggEntry = {
      key: string;
      name: string;
      healthFacility: string;
      customerName: string;
      regionDescr: string;
      zoneDescr: string;
      deliveryDate: string;
      podNumbersSet: Set<string>;
      podStatusesSet: Set<string>;
      quantity: number;
      netValue: number;
      deliveryCount: number;
    };

    const distByFacility = new Map<string, DistAggEntry>();
    matchingDistRows.forEach(d => {
      const name = (d.customerName || 'Unnamed Health Facility').trim();
      const key = normFacilityKey(name) || name.toLowerCase();
      const qty = Number(d.quantity) || 0;
      const val = Number(d.netValue) || 0;
      const existing = distByFacility.get(key);
      if (existing) {
        existing.quantity += qty;
        existing.netValue += val;
        existing.deliveryCount += 1;
        if (d.deliveryDate && (!existing.deliveryDate || d.deliveryDate > existing.deliveryDate)) {
          existing.deliveryDate = d.deliveryDate;
        }
        if (d.podNumbers?.trim()) existing.podNumbersSet.add(d.podNumbers.trim());
        if (d.podStatus?.trim()) existing.podStatusesSet.add(d.podStatus.trim());
      } else {
        const pods = new Set<string>();
        const statuses = new Set<string>();
        if (d.podNumbers?.trim()) pods.add(d.podNumbers.trim());
        if (d.podStatus?.trim()) statuses.add(d.podStatus.trim());
        distByFacility.set(key, {
          key,
          name,
          healthFacility: name,
          customerName: name,
          regionDescr: d.regionDescr || '',
          zoneDescr: d.zoneDescr || '',
          deliveryDate: d.deliveryDate || '',
          podNumbersSet: pods,
          podStatusesSet: statuses,
          quantity: qty,
          netValue: val,
          deliveryCount: 1
        });
      }
    });

    const finalize = (entry: DistAggEntry, canonicalFacilityName?: string) => ({
      healthFacility: canonicalFacilityName || entry.healthFacility,
      customerName: canonicalFacilityName || entry.customerName,
      regionDescr: entry.regionDescr,
      zoneDescr: entry.zoneDescr,
      deliveryDate: entry.deliveryDate,
      podNumbers: Array.from(entry.podNumbersSet).join(', '),
      podStatus: Array.from(entry.podStatusesSet).join(', '),
      quantity: entry.quantity,
      netValue: entry.netValue,
      deliveryCount: entry.deliveryCount
    });

    // Strictly compare by facility name with Received DSP when facility allocations exist
    if (allocList.length > 0) {
      const usedKeys = new Set<string>();
      const matched: ReturnType<typeof finalize>[] = [];
      allocList.forEach(alloc => {
        const match = findMatchingFacilityEntry(alloc.healthFacility, distByFacility, usedKeys);
        if (match) {
          usedKeys.add(match.key);
          matched.push(finalize(match.entry, alloc.healthFacility));
        }
      });
      return sortByFacilityAlpha(matched);
    }

    // Legacy fallback when dossier has no facility-level Received DSP matrix
    return sortByFacilityAlpha(Array.from(distByFacility.values()).map(entry => finalize(entry)));
  };

  // Helper: compare Received DSP Allocated Qty vs MD Deliver to HF DSP Qty by Material Code & Facility Name (Remain = Allocated - DSP, sorted alphabetically)
  const buildRemainFacilityComparison = (
    hub: string,
    materialCode: string,
    materialDescription: string
  ) => {
    const allocatedList = extractAllocatedFacilities(hub, materialCode, materialDescription);
    const distList = extractDistributedFacilities(hub, materialCode, materialDescription, allocatedList);

    const deliveryByKey = new Map<
      string,
      {
        key: string;
        name: string;
        customerName: string;
        regionZone: string;
        dspQty: number;
        deliveryCount: number;
        latestDeliveryDate: string;
        podNumbers: string;
      }
    >();

    distList.forEach(d => {
      const name = (d.healthFacility || d.customerName || 'Unnamed Health Facility').trim();
      const key = normFacilityKey(name) || name.toLowerCase();
      deliveryByKey.set(key, {
        key,
        name,
        customerName: name,
        regionZone: [d.regionDescr, d.zoneDescr].filter(Boolean).join(' / '),
        dspQty: Number(d.quantity) || 0,
        deliveryCount: d.deliveryCount || 1,
        latestDeliveryDate: d.deliveryDate || '',
        podNumbers: d.podNumbers || ''
      });
    });

    const usedDeliveryKeys = new Set<string>();
    const comparison = allocatedList.map(alloc => {
      const match = findMatchingFacilityEntry(alloc.healthFacility, deliveryByKey, usedDeliveryKeys);
      if (match) {
        usedDeliveryKeys.add(match.key);
      }
      const matchedDel = match?.entry;
      const dspQty = matchedDel ? matchedDel.dspQty : 0;
      const remainQty = alloc.allocatedQty - dspQty;
      const status: 'Delivered' | 'Partial' | 'Unfulfilled' | 'Over-Delivered' =
        remainQty === 0
          ? 'Delivered'
          : remainQty < 0
            ? 'Over-Delivered'
            : dspQty > 0
              ? 'Partial'
              : 'Unfulfilled';

      return {
        healthFacility: alloc.healthFacility,
        regionZone: [alloc.region, alloc.zone].filter(Boolean).join(' / ') || (matchedDel?.regionZone || ''),
        packages: alloc.packages || '',
        allocatedQty: alloc.allocatedQty,
        dspQty,
        remainQty,
        deliveryCount: matchedDel?.deliveryCount || 0,
        latestDeliveryDate: matchedDel?.latestDeliveryDate || '',
        podNumbers: matchedDel?.podNumbers || '',
        status
      };
    });

    return sortByFacilityAlpha(comparison);
  };

  // 4.3 DSP Distribution Status rows: grouped by Hub & Material using exact Received DSP comparisons
  const distributionStatusRows = useMemo(() => {
    if (mode !== '4.3' || !activeDossier) return [];

    // 1. WBS Element lookup (prioritize Hub + Material match, then active dossier, upstream dossiers, and SAP tables)
    const wbsByHubAndMaterial = new Map<string, string>();
    const wbsByMaterial = new Map<string, string>();
    const setWbsIfEmpty = (
      matRaw: string | undefined,
      wbsRaw: string | undefined,
      hubRaw?: string | undefined
    ) => {
      const m = (matRaw || '').trim().toUpperCase();
      const w = (wbsRaw || '').trim();
      const h = (hubRaw || '').trim().toUpperCase();
      if (!m || !w || w === '-') return;
      if (h) {
        const hk = `${h}::${m}`;
        if (!wbsByHubAndMaterial.has(hk)) wbsByHubAndMaterial.set(hk, w);
      }
      if (!wbsByMaterial.has(m)) wbsByMaterial.set(m, w);
    };

    activeDossier.itemsIncluded?.forEach(it => setWbsIfEmpty(it.material, it.wbsElement, it.plant));
    activeDossier.exactRows?.forEach(r =>
      setWbsIfEmpty(
        String(r['Material'] || r['Material Code'] || ''),
        String(r['WBS Element'] || ''),
        String(r['Hub'] || r['Plant'] || '')
      )
    );

    const cleanCanon = (canonicalDspName || '').trim().toLowerCase();
    const sortedUpstream = [...records].sort((a, b) => {
      const aMatch = cleanCanon && (a.dspName || '').trim().toLowerCase() === cleanCanon ? 1 : 0;
      const bMatch = cleanCanon && (b.dspName || '').trim().toLowerCase() === cleanCanon ? 1 : 0;
      return bMatch - aMatch;
    });
    sortedUpstream.forEach(rec => {
      rec.itemsIncluded?.forEach(it => setWbsIfEmpty(it.material, it.wbsElement, it.plant));
      rec.exactRows?.forEach(r =>
        setWbsIfEmpty(
          String(r['Material'] || r['Material Code'] || ''),
          String(r['WBS Element'] || ''),
          String(r['Hub'] || r['Plant'] || '')
        )
      );
    });

    receivingRecords.forEach(r => setWbsIfEmpty(r.material, r.wbsElement, r.plant));
    distributionRecords.forEach(d => setWbsIfEmpty(d.materialCode, d.wbsElementDescr, d.plant));
    multipleStockItems.forEach(s => setWbsIfEmpty(s.material, s.wbsElement, s.plant));

    // 2. Group Received DSP allocations by (Hub, Material) respecting selectedHubFilter
    const hubAllocations = allocations.filter(
      a => selectedHubFilter === 'all' || a.hubCode === selectedHubFilter
    );

    const grouped = new Map<
      string,
      {
        hub: string;
        materialCode: string;
        materialDescription: string;
        dspAllocatedQuantity: number;
        packages: Set<string>;
      }
    >();

    hubAllocations.forEach(a => {
      const hubCode = normalizePlantToHubCode(a.hubCode || a.hubName);
      if (!hubCode) return;
      columns.forEach(col => {
        const qty = Number(a.quantities[col.id]) || 0;
        if (qty <= 0) return;

        const matCode = (col.code || col.name || col.id).trim();
        const matKey = matCode.toUpperCase();
        const groupKey = `${hubCode}::${matKey}`;

        const existing = grouped.get(groupKey);
        if (existing) {
          existing.dspAllocatedQuantity += qty;
          if (a.packages && a.packages.trim()) existing.packages.add(a.packages.trim());
        } else {
          const pkgSet = new Set<string>();
          if (a.packages && a.packages.trim()) pkgSet.add(a.packages.trim());
          grouped.set(groupKey, {
            hub: hubCode,
            materialCode: col.code || '',
            materialDescription: col.name || '',
            dspAllocatedQuantity: qty,
            packages: pkgSet
          });
        }
      });
    });

    // Derive when dossier has itemsIncluded without matrix allocations
    if (grouped.size === 0 && activeDossier.itemsIncluded?.length) {
      activeDossier.itemsIncluded.forEach((it) => {
        const matCode = (it.material || '').trim();
        const matKey = (matCode || it.description || it.materialDescription || '').toUpperCase();
        const qty = Number(it.quantity ?? it.qty) || 0;
        if (qty <= 0 && !it.description) return;

        const plants = it.plant
          ? it.plant.split(',').map(p => normalizePlantToHubCode(p)).filter(Boolean)
          : [];
        plants.forEach(hubCode => {
          if (selectedHubFilter !== 'all' && hubCode !== normalizePlantToHubCode(selectedHubFilter)) return;
          const groupKey = `${hubCode}::${matKey}`;
          const existing = grouped.get(groupKey);
          if (existing) {
            existing.dspAllocatedQuantity += qty;
          } else {
            grouped.set(groupKey, {
              hub: hubCode,
              materialCode: matCode,
              materialDescription: it.description || it.materialDescription || '',
              dspAllocatedQuantity: qty,
              packages: new Set<string>()
            });
          }
        });
      });
    }

    // 3. Compare Allocated Qty, Receiving Qty (101 only), DSP Qty (MD Deliver to HF by material + facility), and Remain Qty (Allocated - DSP)
    const rows = Array.from(grouped.values())
      .sort((a, b) => {
        const hubCmp = a.hub.localeCompare(b.hub);
        if (hubCmp !== 0) return hubCmp;
        return a.materialCode.localeCompare(b.materialCode);
      })
      .map((entry, idx) => {
        const hubUpper = normalizePlantToHubCode(entry.hub);
        const matUpper = entry.materialCode.trim().toUpperCase();

        const allocatedList = extractAllocatedFacilities(hubUpper, entry.materialCode, entry.materialDescription);
        const dspAllocatedQuantity =
          allocatedList.length > 0
            ? allocatedList.reduce((sum, a) => sum + a.allocatedQty, 0)
            : entry.dspAllocatedQuantity;

        // Receiving Quantity from Receiving Data (Movement Type 101 only, matched by material code & facility when present)
        const matchingReceiving = extractReceiving101Records(
          hubUpper,
          entry.materialCode,
          entry.materialDescription,
          allocatedList
        );
        const receivingQuantity = matchingReceiving.reduce((sum, rec) => sum + (Number(rec.quantity) || 0), 0);

        // DSP Quantity from Distribution Data (MD Deliver to HF) matched by material code & facility name with Received DSP
        const matchingDist = extractDistributedFacilities(
          hubUpper,
          entry.materialCode,
          entry.materialDescription,
          allocatedList
        );
        const dspQuantity = matchingDist.reduce((sum, dist) => sum + (Number(dist.quantity) || 0), 0);

        // Remain Qty = Allocated Qty - DSP Qty
        const remainQuantity = dspAllocatedQuantity - dspQuantity;
        const status: 'Delivered' | 'Partial' | 'Pending' =
          dspAllocatedQuantity > 0 && dspQuantity >= dspAllocatedQuantity
            ? 'Delivered'
            : dspQuantity > 0
              ? 'Partial'
              : 'Pending';

        const wbsElement =
          wbsByHubAndMaterial.get(`${hubUpper}::${matUpper}`) ||
          wbsByMaterial.get(matUpper) ||
          '';
        const packageLabel =
          entry.packages.size > 0 ? Array.from(entry.packages).join(', ') : '';

        return {
          id: `dist-stat-${idx}-${hubUpper}-${matUpper}`,
          hub: hubUpper,
          materialCode: entry.materialCode,
          materialDescription: entry.materialDescription,
          dspAllocatedQuantity,
          receivingQuantity,
          dspQuantity,
          remainQuantity,
          wbsElement,
          packageLabel,
          status
        };
      });

    const q = searchQuery.toLowerCase().trim();
    return rows.filter(r => {
      const matchSearch =
        !q ||
        r.hub.toLowerCase().includes(q) ||
        r.materialCode.toLowerCase().includes(q) ||
        r.materialDescription.toLowerCase().includes(q) ||
        r.wbsElement.toLowerCase().includes(q) ||
        r.packageLabel.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q);
      const matchStatus =
        distributionStatusFilter === 'all' || r.status === distributionStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [
    mode,
    activeDossier,
    allocations,
    columns,
    records,
    canonicalDspName,
    receivingRecords,
    distributionRecords,
    multipleStockItems,
    selectedHubFilter,
    searchQuery,
    distributionStatusFilter
  ]);

  const handleExportExcel = () => {
    if (!activeDossier) return;
    if (mode === '4.1') {
      const row1 = [
        'S/N',
        'Date',
        'Region',
        'Zone',
        'Woreda',
        'Name of health facility',
        'Hub',
        'List of Packages',
        ...columns.map(c => c.name),
        'Total'
      ];
      const row2 = [
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        'List of Packages',
        ...columns.map(c => c.code),
        ''
      ];
      const body = filteredAllocations.map((a, idx) => [
        idx + 1,
        a.date || activeDossier.dateSubmitted,
        a.region,
        a.zone,
        a.woreda,
        a.healthFacility,
        formatHub(a.hubName, a.hubCode),
        a.packages,
        ...columns.map(c => Number(a.quantities[c.id]) || 0),
        a.totalQty
      ]);
      const ws = XLSX.utils.aoa_to_sheet([row1, row2, ...body]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Branch_Received_DSP');
      XLSX.writeFile(wb, `Branch_4_1_Received_DSP_${new Date().toISOString().split('T')[0]}.xlsx`);
      return;
    }

    if (mode === '4.3') {
      const exportData = distributionStatusRows.map((r, idx) => ({
        'S/N': idx + 1,
        'Hub': r.hub,
        'Material Code': r.materialCode,
        'Material Description': r.materialDescription,
        'DSP Allocated Quantity': r.dspAllocatedQuantity,
        'Receiving Quantity': r.receivingQuantity,
        'DSP Quantity': r.dspQuantity,
        'Remain quantity': r.remainQuantity,
        'WBS Element': r.wbsElement,
        'Package': r.packageLabel,
        'Status': r.status
      }));
      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'DSP_Distribution_Status');
      XLSX.writeFile(wb, `Branch_4_3_DSP_Distribution_Status_${new Date().toISOString().split('T')[0]}.xlsx`);
      return;
    }

    const exportData = comparisonRows.map((r, idx) => ({
      'S/N': idx + 1,
      'Material Code': r.materialCode,
      'Material Description': r.materialDescription,
      'Quantity': r.quantity,
      'Delivery Amount': r.deliveryAmount,
      'WBS Element': r.wbsElement,
      'Package': r.packageLabel,
      'Remaining Quantity': r.remainingQuantity,
      'Status': r.status
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Analysis_Compare_With_DSP');
    XLSX.writeFile(wb, `Branch_4_2_Analysis_Compare_With_DSP_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  if (branchRecords.length === 0) {
    return (
      <div className="bg-white border-2 border-dashed border-slate-200 rounded-2xl p-12 text-center space-y-3">
        <Warehouse className="w-10 h-10 text-slate-300 mx-auto" />
        <h3 className="text-sm font-black text-slate-800 uppercase">
          {mode === '4.1'
            ? 'Received DSP — No Dispatched Archives Yet'
            : mode === '4.2'
              ? 'Analysis & Compare with DSP — No Dispatched Archives Yet'
              : 'DSP Distribution Status — No Dispatched Archives Yet'}
        </h3>
        <button
          type="button"
          onClick={() => onSelectSubTab?.('dsp-ho-1-3-2')}
          className="px-4 py-2.5 rounded-xl bg-[#0B1527] hover:bg-slate-800 text-amber-300 text-xs font-black uppercase cursor-pointer inline-flex items-center gap-2"
        >
          <span>Go to Send DSP to Hub</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${isFullScreen ? 'fixed inset-0 z-[60] w-screen h-screen bg-slate-50 p-4 md:p-6 overflow-y-auto' : ''}`}>
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-purple-600 text-white shadow-sm">
            {mode === '4.1' ? <Warehouse className="w-5 h-5" /> : mode === '4.2' ? <BarChart3 className="w-5 h-5" /> : <Truck className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-purple-50 text-purple-800 border border-purple-200">
                Branches DSP Management
              </span>
              <h3 className="text-sm md:text-base font-black text-slate-900 uppercase">
                {mode === '4.1'
                  ? 'Branch Received DSP (From EPSS Head Office)'
                  : mode === '4.2'
                    ? 'Branch SOH Analysis & Compare with DSP'
                    : 'Branch DSP Distribution Status'}
              </h3>
              {mode === '4.3' && activeDossier?.status === 'Completed' && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Completed
                </span>
              )}
            </div>
            <p className="hidden text-xs text-slate-500">
              {canonicalDspName || activeDossier?.dspName || activeDossier?.dspRefNumber} • Dispatched: {activeDossier?.dateSubmitted}
              {(activeDossier?.authorizedPerson || activeDossier?.signatory) && (
                <> • Authorized: <strong className="text-slate-700">{activeDossier?.authorizedPerson || activeDossier?.signatory}</strong></>
              )}
              {(activeDossier?.role || activeDossier?.signatoryRole) && (
                <> ({activeDossier?.role || activeDossier?.signatoryRole})</>
              )}
              {(activeDossier?.organization || activeDossier?.senderOrg) && (
                <> • Org: <strong className="text-slate-700">{activeDossier?.organization || activeDossier?.senderOrg}</strong></>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>

          {mode === '4.1' ? (
            <button
              type="button"
              onClick={() => onSelectSubTab?.('dsp-branches-4-2')}
              className="px-4 py-2 rounded-xl bg-[#0B1527] hover:bg-slate-800 text-amber-300 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <span>Proceed to Analysis &amp; Compare with DSP</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : mode === '4.2' ? (
            <button
              type="button"
              onClick={() => onSelectSubTab?.('dsp-branches-4-3')}
              className="px-4 py-2 rounded-xl bg-[#0B1527] hover:bg-slate-800 text-amber-300 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <span>Proceed to DSP Distribution Status</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onSelectSubTab?.('dsp-branches-4-2')}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-black cursor-pointer"
              >
                Back to Analysis &amp; Compare with DSP
              </button>
              <button
                type="button"
                disabled={!setRecords || !activeDossier}
                onClick={() => {
                  setCompletionError(null);
                  setIsCompleteModalOpen(true);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition disabled:opacity-50 ${
                  activeDossier?.status === 'Completed'
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {activeDossier?.status === 'Completed'
                    ? 'Update Completion Sign-Off'
                    : 'Mark Completed & Notify Head Office'}
                </span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setIsFullScreen(prev => !prev)}
            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
            title={isFullScreen ? 'Exit full screen' : 'Expand full screen'}
          >
            {isFullScreen ? <Minimize2 className="w-4 h-4 text-purple-600" /> : <Maximize2 className="w-4 h-4 text-slate-600" />}
            <span>{isFullScreen ? 'Exit Full' : 'Expand'}</span>
          </button>
        </div>
      </div>

      {/* Branch Institutional Profile & Auto-Displayed EPSS DSP Name */}
      <div className="bg-white border border-purple-200 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-purple-600" />
            <h4 className="hidden text-xs font-black text-slate-900 uppercase tracking-wider">
              Branch Institutional Profile &amp; DSP Project Name
            </h4>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Organization:</span>
            {['EPSS Branch', 'EPSS', 'RHB', 'MOH'].map(preset => {
              const isInactive = preset === 'RHB' || preset === 'MOH';
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={isInactive}
                  title={isInactive ? `${preset} Organization is inactive in Branch Management` : undefined}
                  onClick={() => !isInactive && setBranchOrganization(preset)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition ${
                    isInactive
                      ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-45 cursor-not-allowed line-through'
                      : branchOrganization === preset
                      ? 'bg-purple-700 text-white border-purple-700 cursor-pointer'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-purple-50 hover:border-purple-300 cursor-pointer'
                  }`}
                >
                  {preset}{isInactive ? ' (Inactive)' : ''}
                </button>
              );
            })}
          </div>
        </div>

        {profileNotice && (
          <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
            {profileNotice}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
              DSP Project Name (From EPSS)
            </label>
            <input
              type="text"
              readOnly
              value={canonicalDspName || activeDossier?.dspName || activeDossier?.dspRefNumber || ''}
              className="w-full bg-amber-50/70 border border-amber-200 rounded-lg px-3 py-2 text-xs font-black text-slate-900 cursor-not-allowed outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
              Authorized person
            </label>
            <input
              type="text"
              placeholder="Enter Authorized person..."
              value={branchAuthPerson}
              onChange={(e) => setBranchAuthPerson(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:border-purple-500 outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
              Role
            </label>
            <input
              type="text"
              placeholder="Enter Role..."
              value={branchRole}
              onChange={(e) => setBranchRole(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:border-purple-500 outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
              Organization
            </label>
            <input
              type="text"
              placeholder="Enter Organization..."
              value={branchOrganization}
              onChange={(e) => {
                const v = e.target.value;
                if (v.trim().toUpperCase() === 'RHB' || v.trim().toUpperCase() === 'MOH') return;
                setBranchOrganization(v);
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:border-purple-500 outline-none"
            />
          </div>
          <div>
            <button
              type="button"
              onClick={handleSaveBranchProfile}
              disabled={!setRecords || !activeDossier}
              className="w-full px-3.5 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-black transition cursor-pointer"
            >
              Save Branch Profile
            </button>
          </div>
        </div>
      </div>

      {/* Filters & Dossier Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {branchRecords.length > 1 && (
            <select
              value={activeDossier?.id || ''}
              onChange={(e) => setSelectedDossierId(e.target.value)}
              className="bg-white border border-slate-200 text-xs font-bold text-slate-700 rounded-lg px-2.5 py-1.5 cursor-pointer max-w-[240px]"
            >
              {branchRecords.map((r, idx) => (
                <option key={r.id} value={r.id}>
                  #{idx + 1} {resolveCanonicalEpssDspName(records, r) || r.dspName || r.dspRefNumber} ({r.dateSubmitted || ''})
                </option>
              ))}
            </select>
          )}

          <select
            value={selectedHubFilter}
            onChange={(e) => setSelectedHubFilter(e.target.value)}
            className="bg-white border border-slate-200 text-xs font-medium text-slate-700 rounded-lg px-2.5 py-1.5 cursor-pointer"
          >
            <option value="all">All Dispatched Hubs ({uniqueHubs.length})</option>
            {uniqueHubs.map(h => (
              <option key={h.code} value={h.code}>{h.name} ({h.code})</option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search facility, hub, region..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900"
            />
          </div>

          {mode === '4.3' && (
            <select
              value={distributionStatusFilter}
              onChange={(e) => setDistributionStatusFilter(e.target.value as 'all' | 'Delivered' | 'Partial' | 'Pending')}
              className="bg-white border border-slate-200 text-xs font-medium text-slate-700 rounded-lg px-2.5 py-1.5 cursor-pointer"
            >
              <option value="all">All Distribution Status</option>
              <option value="Delivered">Delivered</option>
              <option value="Partial">Partial</option>
              <option value="Pending">Pending</option>
            </select>
          )}
        </div>

        <div className="text-xs font-mono text-slate-600">
          {mode === '4.3'
            ? `${distributionStatusRows.length} Hub Material Lines • ${formatNumber(distributionStatusRows.reduce((s, r) => s + r.dspAllocatedQuantity, 0))} Allocated Units`
            : `${filteredAllocations.length} Facilities • ${formatNumber(filteredAllocations.reduce((s, a) => s + a.totalQty, 0))} Units`}
        </div>
      </div>

      {/* Mode 4.1: Exact Dispatched Matrix */}
      {mode === '4.1' ? (
        <div className="bg-white border border-slate-300 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="font-bold">
                  <th className="bg-[#fed7aa] text-slate-900 border border-slate-400 py-2 px-2.5 text-center w-10">S/N</th>
                  <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3">Date</th>
                  <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3">Region</th>
                  <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3">Zone</th>
                  <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3">Woreda</th>
                  <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3 min-w-[200px]">Name of health facility</th>
                  <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3 min-w-[160px]">Hub / Plant</th>
                  <th className="bg-[#dbeafe] text-slate-900 italic border border-slate-400 py-2 px-3 text-center">List of Packages</th>
                  {columns.map(col => (
                    <th key={col.id} className="bg-[#fed7aa] text-slate-900 border border-slate-400 py-2 px-2 text-center min-w-[130px] font-semibold">
                      {col.name}
                    </th>
                  ))}
                  <th className="bg-[#fde047] text-slate-900 font-black border border-slate-400 py-2 px-3 text-center">Total</th>
                </tr>
                <tr className="text-[10px]">
                  <th className="bg-[#fed7aa] border border-slate-400 py-1 px-2" colSpan={7}></th>
                  <th className="bg-[#dbeafe] text-slate-800 italic border border-slate-400 py-1 px-2 text-center font-normal">List of Packages</th>
                  {columns.map(col => (
                    <th key={`c-${col.id}`} className="bg-white text-slate-800 font-mono border border-slate-400 py-1 px-2 text-center font-bold">
                      {col.code}
                    </th>
                  ))}
                  <th className="bg-[#fde047] border border-slate-400 py-1 px-2 text-center font-mono">Units</th>
                </tr>
              </thead>
              <tbody>
                {filteredAllocations.map((row, idx) => (
                  <tr key={row.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                    <td className="py-2 px-2.5 border border-slate-300 text-center font-mono text-slate-500">{idx + 1}</td>
                    <td className="py-2 px-3 border border-slate-300 font-mono text-slate-600">{row.date}</td>
                    <td className="py-2 px-3 border border-slate-300 font-semibold text-slate-900">{row.region}</td>
                    <td className="py-2 px-3 border border-slate-300 text-slate-700">{row.zone}</td>
                    <td className="py-2 px-3 border border-slate-300 font-mono text-[11px]">{row.woreda}</td>
                    <td className="py-2 px-3 border border-slate-300 font-bold text-slate-900">{row.healthFacility}</td>
                    <td className="py-2 px-3 border border-slate-300 font-bold text-amber-900 bg-amber-50/40">
                      {formatHub(row.hubName, row.hubCode)}
                    </td>
                    <td className="py-2 px-3 border border-slate-300 text-center font-semibold bg-[#eff6ff]">{row.packages}</td>
                    {columns.map(col => (
                      <td key={`${row.id}-${col.id}`} className="py-2 px-2 border border-slate-300 text-center font-mono font-bold">
                        {Number(row.quantities[col.id]) || 0}
                      </td>
                    ))}
                    <td className="py-2 px-3 border border-slate-300 text-center font-mono font-black text-amber-900 bg-amber-100/60">
                      {formatNumber(row.totalQty)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 text-white font-black text-xs">
                  <td colSpan={8} className="py-3 px-4 text-right uppercase text-amber-400 font-mono">
                    TOTAL ({filteredAllocations.length} Facilities):
                  </td>
                  {columns.map(col => (
                    <td key={`tot-${col.id}`} className="py-3 px-2 text-center font-mono text-amber-300 border-r border-slate-700">
                      {formatNumber(filteredAllocations.reduce((s, r) => s + (Number(r.quantities[col.id]) || 0), 0))}
                    </td>
                  ))}
                  <td className="py-3 px-3 text-center font-mono text-emerald-400 bg-slate-950">
                    {formatNumber(filteredAllocations.reduce((s, r) => s + r.totalQty, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : mode === '4.2' ? (
        /* Mode 4.2: Analysis & Compare with DSP */
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 p-3.5 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase">DSP Materials</div>
                <div className="text-xl font-black text-slate-900 font-mono">{comparisonRows.length}</div>
              </div>
              <Layers className="w-5 h-5 text-indigo-600" />
            </div>
            <div className="bg-white border border-slate-200 p-3.5 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase">Total Quantity</div>
                <div className="text-xl font-black text-slate-900 font-mono">
                  {formatNumber(comparisonRows.reduce((s, r) => s + r.quantity, 0))}
                </div>
              </div>
              <Building2 className="w-5 h-5 text-cyan-600" />
            </div>
            <div className="bg-white border border-slate-200 p-3.5 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase">Delivery Amount</div>
                <div className="text-xl font-black text-emerald-600 font-mono">
                  {formatNumber(comparisonRows.reduce((s, r) => s + r.deliveryAmount, 0))}
                </div>
              </div>
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="bg-white border border-slate-200 p-3.5 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase">Remaining Quantity</div>
                <div className="text-xl font-black text-amber-600 font-mono">
                  {formatNumber(comparisonRows.reduce((s, r) => s + r.remainingQuantity, 0))}
                </div>
              </div>
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            </div>
          </div>

          <div className="bg-white border border-slate-900 overflow-hidden shadow-sm">
            <div className="overflow-x-auto bg-white">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-white text-slate-950 font-bold italic text-xs select-none">
                    <th className="py-2 px-3 border border-slate-900 w-14">S/N</th>
                    <th className="py-2 px-3 border border-slate-900 min-w-[120px]">Material Code</th>
                    <th className="py-2 px-3 border border-slate-900 min-w-[220px]">Material Description</th>
                    <th className="py-2 px-3 border border-slate-900 text-right min-w-[100px]">Quantity</th>
                    <th className="py-2 px-3 border border-slate-900 text-right min-w-[125px]">Delivery Amount</th>
                    <th className="py-2 px-3 border border-slate-900 min-w-[140px]">WBS Element</th>
                    <th className="py-2 px-3 border border-slate-900 min-w-[110px]">Package</th>
                    <th className="py-2 px-3 border border-slate-900 text-right min-w-[135px]">Remaining Quantity</th>
                    <th className="py-2 px-3 border border-slate-900 text-center min-w-[110px]">Status</th>
                  </tr>
                </thead>
                <tbody className="text-slate-900 bg-white">
                  {comparisonRows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-amber-50/40 transition-colors">
                      <td className="py-2 px-3 border border-slate-900 font-semibold text-slate-900">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-3 border border-slate-900 font-mono font-bold text-slate-900">
                        {row.materialCode}
                      </td>
                      <td className="py-2 px-3 border border-slate-900 font-medium text-slate-900">
                        {row.materialDescription}
                      </td>
                      <td className="py-2 px-3 border border-slate-900 text-right font-mono font-bold text-slate-950">
                        {formatNumber(row.quantity)}
                      </td>
                      <td className="py-2 px-3 border border-slate-900 text-right font-mono font-bold text-emerald-700">
                        {formatNumber(row.deliveryAmount)}
                      </td>
                      <td className="py-2 px-3 border border-slate-900 font-mono text-slate-800">
                        {row.wbsElement}
                      </td>
                      <td className="py-2 px-3 border border-slate-900 text-slate-900 font-medium">
                        {row.packageLabel}
                      </td>
                      <td className="py-2 px-3 border border-slate-900 text-right font-mono font-bold text-amber-800">
                        {formatNumber(row.remainingQuantity)}
                      </td>
                      <td className="py-2 px-3 border border-slate-900 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          row.status === 'Delivered'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : row.status === 'Partial'
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}>
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {comparisonRows.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-10 text-center border border-slate-900 text-slate-400">
                        <Building2 className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        No DSP material data matches the selected archive or filters.
                      </td>
                    </tr>
                  )}
                </tbody>
                {comparisonRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-900 text-white font-black text-xs">
                      <td colSpan={3} className="py-2.5 px-3 border border-slate-900 text-right uppercase text-amber-400 font-mono">
                        TOTAL ({comparisonRows.length} Materials):
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-white">
                        {formatNumber(comparisonRows.reduce((s, r) => s + r.quantity, 0))}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-emerald-400">
                        {formatNumber(comparisonRows.reduce((s, r) => s + r.deliveryAmount, 0))}
                      </td>
                      <td colSpan={2} className="py-2.5 px-3 border border-slate-900"></td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-amber-300">
                        {formatNumber(comparisonRows.reduce((s, r) => s + r.remainingQuantity, 0))}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Mode 4.3: DSP Distribution Status (Hub-by-Material Table) */
        <div className="space-y-4">
          {(() => {
            const totalAllocated = distributionStatusRows.reduce((s, r) => s + r.dspAllocatedQuantity, 0);
            const totalReceiving = distributionStatusRows.reduce((s, r) => s + r.receivingQuantity, 0);
            const totalDistributed = distributionStatusRows.reduce((s, r) => s + r.dspQuantity, 0);
            const totalRemain = distributionStatusRows.reduce((s, r) => s + r.remainQuantity, 0);
            const pendingCount = distributionStatusRows.filter(r => r.remainQuantity > 0).length;
            const fulfillmentPct = totalAllocated > 0 ? Math.min(100, Math.round((totalDistributed / totalAllocated) * 100)) : 0;

            return (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">Allocated Qty</span>
                    <Layers className="w-4 h-4 text-slate-500 shrink-0" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                    {formatNumber(totalAllocated)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    <span>Received DSP</span>
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                    <span className="tabular-nums">{distributionStatusRows.length} lines</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">Receiving Qty</span>
                    <Building2 className="w-4 h-4 text-cyan-600 shrink-0" />
                  </div>
                  <div className="text-2xl font-bold text-cyan-800 font-mono tabular-nums tracking-tight">
                    {formatNumber(totalReceiving)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    <span>Movement Type 101</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">DSP Qty</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  </div>
                  <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums tracking-tight">
                    {formatNumber(totalDistributed)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    <span>MD Deliver to HF</span>
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                    <span className="tabular-nums font-medium text-emerald-700">{fulfillmentPct}% delivered</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">Remain Qty</span>
                    <AlertTriangle className={`w-4 h-4 shrink-0 ${totalRemain > 0 ? 'text-red-600' : 'text-emerald-600'}`} />
                  </div>
                  <div className={`text-2xl font-bold font-mono tabular-nums tracking-tight ${totalRemain > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {formatNumber(totalRemain)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    <span>Allocated − DSP</span>
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                    <span className={`tabular-nums ${pendingCount > 0 ? 'text-red-700 font-medium' : 'text-emerald-700'}`}>
                      {pendingCount > 0 ? `${pendingCount} pending` : 'Balanced'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="bg-white border border-slate-300 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-100 text-slate-700 font-semibold text-[11px] select-none">
                    <th className="py-2.5 px-3 border-b border-r border-slate-300 w-12 text-center">S/N</th>
                    <th className="py-2.5 px-3 border-b border-r border-slate-300 min-w-[80px]">Hub</th>
                    <th className="py-2.5 px-3 border-b border-r border-slate-300 min-w-[115px]">Material Code</th>
                    <th className="py-2.5 px-3 border-b border-r border-slate-300 min-w-[215px]">Material Description</th>
                    <th className="py-2.5 px-3 border-b border-r border-slate-300 text-right min-w-[130px] whitespace-nowrap">Allocated Qty</th>
                    <th className="py-2.5 px-3 border-b border-r border-slate-300 text-right min-w-[135px] whitespace-nowrap">Receiving Qty (101)</th>
                    <th className="py-2.5 px-3 border-b border-r border-slate-300 text-right min-w-[125px] whitespace-nowrap">DSP Qty</th>
                    <th className="py-2.5 px-3 border-b border-r border-slate-300 text-right min-w-[125px] whitespace-nowrap">Remain Qty</th>
                    <th className="py-2.5 px-3 border-b border-r border-slate-300 min-w-[135px]">WBS Element</th>
                    <th className="py-2.5 px-3 border-b border-r border-slate-300 min-w-[100px]">Package</th>
                    <th className="py-2.5 px-3 border-b border-slate-300 text-center min-w-[105px]">Status</th>
                  </tr>
                </thead>
                <tbody className="text-slate-800 bg-white">
                  {distributionStatusRows.map((row, idx) => {
                    const rowFulfillPct =
                      row.dspAllocatedQuantity > 0
                        ? Math.min(100, Math.round((row.dspQuantity / row.dspAllocatedQuantity) * 100))
                        : 0;
                    return (
                      <tr key={row.id} className="even:bg-slate-50/45 hover:bg-slate-50 transition-colors duration-150">
                        <td className="py-2.5 px-3 border-b border-r border-slate-200 text-center font-mono tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 border-b border-r border-slate-200 font-mono tabular-nums font-bold text-slate-900">
                          {row.hub}
                        </td>
                        <td className="py-2.5 px-3 border-b border-r border-slate-200 font-mono tabular-nums font-semibold text-slate-800">
                          {row.materialCode}
                        </td>
                        <td className="py-2.5 px-3 border-b border-r border-slate-200 font-medium text-slate-900">
                          {row.materialDescription}
                        </td>
                        <td
                          onClick={() => {
                            const facilityAllocs = extractAllocatedFacilities(row.hub, row.materialCode, row.materialDescription);
                            const allocSum = facilityAllocs.reduce((s, r) => s + r.allocatedQty, 0);
                            setInspectingQuantityModal({
                              type: 'dspAllocated',
                              title: `Allocated Qty — ${row.hub} • ${row.materialDescription || row.materialCode}`,
                              subtitle: 'Compared by Material Code & Facility Name with Received DSP • Sorted A–Z by Facility Name',
                              hub: row.hub,
                              materialCode: row.materialCode,
                              materialDescription: row.materialDescription,
                              allocatedTotal: allocSum || row.dspAllocatedQuantity,
                              records: facilityAllocs
                            });
                          }}
                          className="py-2.5 px-3 border-b border-r border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900 bg-slate-50/70 hover:bg-indigo-50 cursor-pointer transition-colors duration-150"
                          title="Click to view Quantity of item and Facility name alphabetically (from Received DSP)"
                        >
                          <span className="underline decoration-dotted decoration-slate-400 underline-offset-2">
                            {formatNumber(row.dspAllocatedQuantity)}
                          </span>
                        </td>
                        <td
                          onClick={() => {
                            const matchingReceiving = extractReceiving101Records(
                              row.hub,
                              row.materialCode,
                              row.materialDescription
                            );
                            setInspectingQuantityModal({
                              type: 'receiving',
                              title: `Receiving Qty (Movement Type 101) — ${row.hub} • ${row.materialDescription || row.materialCode}`,
                              subtitle: 'Compared by Material Code & Facility Name with Received DSP • Receiving Data Movement Type 101 only',
                              hub: row.hub,
                              materialCode: row.materialCode,
                              materialDescription: row.materialDescription,
                              records: matchingReceiving
                            });
                          }}
                          className="py-2.5 px-3 border-b border-r border-slate-200 text-right font-mono tabular-nums font-bold text-cyan-800 bg-cyan-50/35 hover:bg-cyan-50 cursor-pointer transition-colors duration-150"
                          title="Click to view Receiving Quantity of item (Movement Type 101)"
                        >
                          <span className="underline decoration-dotted decoration-cyan-400 underline-offset-2">
                            {formatNumber(row.receivingQuantity)}
                          </span>
                        </td>
                        <td
                          onClick={() => {
                            const matchingDist = extractDistributedFacilities(row.hub, row.materialCode, row.materialDescription);
                            const distSum = matchingDist.reduce((s, d) => s + (Number(d.quantity) || 0), 0);
                            setInspectingQuantityModal({
                              type: 'dspDistributed',
                              title: `DSP Qty (MD Deliver to HF) — ${row.hub} • ${row.materialDescription || row.materialCode}`,
                              subtitle: 'Compared by Material Code & Facility Name with Received DSP vs Distribution Data (MD Deliver to HF) • Sorted A–Z by Facility Name',
                              hub: row.hub,
                              materialCode: row.materialCode,
                              materialDescription: row.materialDescription,
                              dspTotal: distSum,
                              records: matchingDist
                            });
                          }}
                          className="py-2 px-3 border-b border-r border-slate-200 text-right font-mono tabular-nums font-bold text-emerald-700 bg-emerald-50/35 hover:bg-emerald-50 cursor-pointer transition-colors duration-150"
                          title="Click to view Quantity of item and Facility name alphabetically (MD Deliver to HF matched with Received DSP)"
                        >
                          <div className="flex flex-col items-end gap-1">
                            <span className="underline decoration-dotted decoration-emerald-400 underline-offset-2">
                              {formatNumber(row.dspQuantity)}
                            </span>
                            <div className="w-full h-1 bg-slate-200/80 overflow-hidden" aria-hidden="true">
                              <div
                                className="h-full bg-emerald-500"
                                style={{ width: `${rowFulfillPct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td
                          onClick={() => {
                            const comparisonRowsList = buildRemainFacilityComparison(row.hub, row.materialCode, row.materialDescription);
                            const allocTot = comparisonRowsList.reduce((s, r) => s + r.allocatedQty, 0);
                            const dspTot = comparisonRowsList.reduce((s, r) => s + r.dspQty, 0);
                            const remTot = comparisonRowsList.reduce((s, r) => s + r.remainQty, 0);
                            if (remTot > 0 || row.remainQuantity > 0) {
                              playSystemAudioChime('alert', 65);
                            }
                            setInspectingQuantityModal({
                              type: 'remain',
                              title: `Remain Qty (Allocated − DSP) — ${row.hub} • ${row.materialDescription || row.materialCode}`,
                              subtitle: 'Compared by Material Code & Facility Name (Allocated Qty − DSP Qty) • Sorted A–Z by Facility Name',
                              hub: row.hub,
                              materialCode: row.materialCode,
                              materialDescription: row.materialDescription,
                              allocatedTotal: allocTot || row.dspAllocatedQuantity,
                              dspTotal: dspTot || row.dspQuantity,
                              remainTotal: comparisonRowsList.length > 0 ? remTot : row.remainQuantity,
                              records: comparisonRowsList
                            });
                          }}
                          className={`py-2.5 px-3 border-b border-r border-slate-200 text-right font-mono tabular-nums font-bold cursor-pointer transition-colors duration-150 ${
                            row.remainQuantity > 0
                              ? 'text-red-700 bg-red-50/45 hover:bg-red-100/70'
                              : row.remainQuantity < 0
                                ? 'text-amber-800 bg-amber-50/45 hover:bg-amber-100/70'
                                : 'text-emerald-700 bg-emerald-50/25 hover:bg-emerald-50'
                          }`}
                          title="Click to view Remain Qty (Allocated Qty − DSP Qty) and Facility name alphabetically"
                        >
                          <span className="inline-flex items-center justify-end gap-1 underline decoration-dotted underline-offset-2 decoration-current">
                            {row.remainQuantity > 0 && <BellRing className="w-3 h-3 text-red-600 shrink-0" />}
                            <span>{formatNumber(row.remainQuantity)}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3 border-b border-r border-slate-200 font-mono tabular-nums text-slate-700">
                          {row.wbsElement || '—'}
                        </td>
                        <td className="py-2.5 px-3 border-b border-r border-slate-200 text-slate-800">
                          {row.packageLabel || '—'}
                        </td>
                        <td className="py-2.5 px-3 border-b border-slate-200 text-center">
                          <span className={`inline-flex items-center justify-center gap-1 text-[11px] font-semibold whitespace-nowrap ${
                            row.status === 'Delivered'
                              ? 'text-emerald-700'
                              : row.status === 'Partial'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}>
                            {row.status === 'Delivered' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{row.status}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {distributionStatusRows.length === 0 && (
                    <tr>
                      <td colSpan={11} className="py-12 text-center border-b border-slate-200 text-slate-500">
                        <Truck className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                        <p className="font-semibold text-slate-700 text-xs">No Hub DSP distribution status rows match the selected filters.</p>
                        <p className="text-[11px] text-slate-400 mt-1">Adjust the hub selector, status filter, or search text to view records.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
                {distributionStatusRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-900 text-white font-bold text-xs">
                      <td colSpan={4} className="py-3 px-3 border-r border-slate-700 text-right font-mono tabular-nums text-amber-300">
                        Total ({distributionStatusRows.length} lines)
                      </td>
                      <td className="py-3 px-3 border-r border-slate-700 text-right font-mono tabular-nums text-white">
                        {formatNumber(distributionStatusRows.reduce((s, r) => s + r.dspAllocatedQuantity, 0))}
                      </td>
                      <td className="py-3 px-3 border-r border-slate-700 text-right font-mono tabular-nums text-cyan-300">
                        {formatNumber(distributionStatusRows.reduce((s, r) => s + r.receivingQuantity, 0))}
                      </td>
                      <td className="py-3 px-3 border-r border-slate-700 text-right font-mono tabular-nums text-emerald-300">
                        {formatNumber(distributionStatusRows.reduce((s, r) => s + r.dspQuantity, 0))}
                      </td>
                      <td className="py-3 px-3 border-r border-slate-700 text-right font-mono tabular-nums text-amber-300">
                        {formatNumber(distributionStatusRows.reduce((s, r) => s + r.remainQuantity, 0))}
                      </td>
                      <td colSpan={3} className="py-3 px-3"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {inspectingQuantityModal && (() => {
        const isRemainAlarm = inspectingQuantityModal.type === 'remain';
        const remainPendingCount = isRemainAlarm
          ? inspectingQuantityModal.records.filter(r => (Number(r.remainQty) || 0) > 0).length
          : 0;
        const remainTotalVal = inspectingQuantityModal.remainTotal ?? 0;

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div
              className={`rounded-2xl w-full max-w-5xl max-h-[88vh] overflow-hidden shadow-2xl flex flex-col animate-in fade-in zoom-in-95 ${
                isRemainAlarm
                  ? 'bg-red-600 border-2 border-red-800 shadow-red-950/50'
                  : 'bg-white border border-slate-300'
              }`}
            >
              {/* Modal Header */}
              <div
                className={`px-5 py-4 text-white flex items-center justify-between gap-3 ${
                  isRemainAlarm
                    ? 'bg-gradient-to-r from-red-900 via-red-700 to-rose-700 border-b-2 border-red-950'
                    : 'bg-slate-900'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {isRemainAlarm ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-red-950/90 border border-amber-300/70 text-[10px] font-black uppercase tracking-wider text-amber-300 animate-pulse">
                        <BellRing className="w-3.5 h-3.5 text-red-400" />
                        <span>ALARM • REMAINING QUANTITY COMPARISON</span>
                      </span>
                    ) : (
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                        {inspectingQuantityModal.type === 'dspAllocated'
                          ? 'DSP RECEIVED FROM HEAD OFFICE / UNDER HUBS'
                          : inspectingQuantityModal.type === 'dspDistributed'
                            ? 'MD DELIVERY TO HF (DISTRIBUTION DATA)'
                            : `SOURCE DATA INSPECTOR (${inspectingQuantityModal.type.toUpperCase()})`}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-black/25 text-[10px] font-mono font-bold text-white">
                      Hub: {inspectingQuantityModal.hub} • {inspectingQuantityModal.materialCode || 'N/A'}
                    </span>
                  </div>
                  <h3 className="text-sm md:text-base font-bold text-white mt-1 truncate">
                    {inspectingQuantityModal.title}
                  </h3>
                  {inspectingQuantityModal.subtitle && (
                    <p className={`text-[11px] mt-0.5 ${isRemainAlarm ? 'text-red-100 font-semibold' : 'text-slate-300'}`}>
                      {inspectingQuantityModal.subtitle}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isRemainAlarm && (
                    <button
                      type="button"
                      onClick={() => playSystemAudioChime('alert', 75)}
                      className="px-2.5 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-950 border border-red-300/40 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                      title="Play Remaining Quantity Alarm Sound"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Alarm</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setInspectingQuantityModal(null)}
                    className={`p-1.5 rounded-lg text-white transition cursor-pointer ${
                      isRemainAlarm ? 'bg-red-950/70 hover:bg-red-950' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                    }`}
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div
                className={`p-5 overflow-y-auto flex-1 space-y-3 ${
                  isRemainAlarm ? 'bg-red-600' : 'bg-slate-50'
                }`}
              >
                {/* Red Alarm Summary Banner for Remain Qty */}
                {isRemainAlarm && (
                  <div className="bg-red-800/95 border-2 border-red-300/60 rounded-xl p-4 text-white shadow-lg space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-red-950 border border-amber-300/60 animate-pulse">
                          <AlertTriangle className="w-5 h-5 text-amber-300" />
                        </div>
                        <div>
                          <div className="text-xs font-black uppercase tracking-wider text-amber-300">
                            {remainTotalVal > 0
                              ? `ALARM TRIGGERED: ${formatNumber(remainTotalVal)} UNITS REMAINING UNDELIVERED`
                              : remainTotalVal < 0
                                ? `DISCREPANCY ALARM: OVER-DELIVERED BY ${formatNumber(Math.abs(remainTotalVal))} UNITS`
                                : 'ALLOCATED QTY VS DSP QTY MATCHED (0 REMAINING)'}
                          </div>
                          <div className="text-[11px] text-red-100">
                            {remainPendingCount > 0
                              ? `${remainPendingCount} Health ${remainPendingCount === 1 ? 'Facility has' : 'Facilities have'} remaining pending delivery comparing DSP Allocated vs MD Delivery to HF.`
                              : 'Facility-by-facility comparison between DSP Received from HO/Hubs and MD Delivery to HF.'}
                          </div>
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-red-950 border border-red-300/50 text-[10px] font-black uppercase tracking-wider text-amber-300 animate-pulse">
                        {remainTotalVal > 0 ? 'RED ALARM ACTIVE' : 'COMPARISON CHECK'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="bg-red-950/60 border border-red-400/40 rounded-lg px-3 py-2">
                        <div className="text-[10px] font-bold uppercase text-red-200">Allocated Qty (HO / Hubs)</div>
                        <div className="text-lg font-black font-mono text-white">
                          {formatNumber(inspectingQuantityModal.allocatedTotal || 0)}
                        </div>
                      </div>
                      <div className="bg-red-950/60 border border-red-400/40 rounded-lg px-3 py-2">
                        <div className="text-[10px] font-bold uppercase text-red-200">DSP Qty (MD Delivery to HF)</div>
                        <div className="text-lg font-black font-mono text-emerald-300">
                          {formatNumber(inspectingQuantityModal.dspTotal || 0)}
                        </div>
                      </div>
                      <div className="bg-red-950 border-2 border-amber-300/70 rounded-lg px-3 py-2">
                        <div className="text-[10px] font-bold uppercase text-amber-300">Remain Qty (Alarm)</div>
                        <div className="text-lg font-black font-mono text-amber-300">
                          {formatNumber(remainTotalVal)}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {inspectingQuantityModal.records.length === 0 ? (
                  <div
                    className={`py-12 text-center font-sans text-xs rounded-xl border ${
                      isRemainAlarm
                        ? 'bg-red-700/80 border-red-300/60 text-white'
                        : 'bg-white border-slate-200 text-slate-500'
                    }`}
                  >
                    <AlertTriangle
                      className={`w-8 h-8 mx-auto mb-2 ${isRemainAlarm ? 'text-amber-300' : 'text-amber-500'}`}
                    />
                    <p className={`font-bold ${isRemainAlarm ? 'text-white' : 'text-slate-800'}`}>
                      {inspectingQuantityModal.type === 'dspAllocated'
                        ? 'No Health Facility allocations found in DSP Received from Head Office / under Hubs for this Hub & Material.'
                        : inspectingQuantityModal.type === 'dspDistributed'
                          ? 'No Health Facility delivery records found in MD Delivery to HF for this Hub & Material.'
                          : inspectingQuantityModal.type === 'remain'
                            ? 'No Health Facility records found to compare Allocated Qty vs DSP Qty.'
                            : 'No source data records found matching this Hub & Material filter.'}
                    </p>
                    <p className={`text-[11px] mt-1 ${isRemainAlarm ? 'text-red-100' : 'text-slate-400'}`}>
                      Hub: {inspectingQuantityModal.hub} • Material: {inspectingQuantityModal.materialCode || inspectingQuantityModal.materialDescription}
                    </p>
                  </div>
                ) : (
                  <div
                    className={`rounded-lg overflow-hidden ${
                      isRemainAlarm
                        ? 'bg-red-50 border border-red-900'
                        : 'bg-white border border-slate-300'
                    }`}
                  >
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse [&_th]:border-r [&_th]:border-b [&_th:last-child]:border-r-0 [&_td]:border-r [&_td]:border-b [&_td:last-child]:border-r-0 [&_th]:border-slate-300 [&_td]:border-slate-200">
                        <thead>
                          <tr
                            className={`font-semibold text-[11px] ${
                              isRemainAlarm
                                ? 'bg-red-900 text-white [&_th]:border-red-950'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            <th className="py-2.5 px-3 w-12 text-center">#</th>
                            {inspectingQuantityModal.type === 'dspAllocated' && (
                              <>
                                <th className="py-2.5 px-3">Facility Name (A–Z)</th>
                                <th className="py-2.5 px-3">Region / Zone / Woreda</th>
                                <th className="py-2.5 px-3">Package</th>
                                <th className="py-2.5 px-3 text-right">Quantity of Item (Allocated)</th>
                              </>
                            )}
                            {inspectingQuantityModal.type === 'receiving' && (
                              <>
                                <th className="py-2.5 px-3">Item / Material Code</th>
                                <th className="py-2.5 px-3 text-center">Mvt Type</th>
                                <th className="py-2.5 px-3">Purchase Order</th>
                                <th className="py-2.5 px-3">Posting Date</th>
                                <th className="py-2.5 px-3">Batch</th>
                                <th className="py-2.5 px-3 text-right">Quantity of Item (Receiving)</th>
                                <th className="py-2.5 px-3 text-right">Valuation (ETB)</th>
                              </>
                            )}
                            {inspectingQuantityModal.type === 'dspDistributed' && (
                              <>
                                <th className="py-2.5 px-3">Facility Name (A–Z)</th>
                                <th className="py-2.5 px-3">Region / Zone</th>
                                <th className="py-2.5 px-3">Delivery Date</th>
                                <th className="py-2.5 px-3">POD Number / Status</th>
                                <th className="py-2.5 px-3 text-right">Quantity of Item (DSP Qty)</th>
                                <th className="py-2.5 px-3 text-right">Net Value</th>
                              </>
                            )}
                            {inspectingQuantityModal.type === 'remain' && (
                              <>
                                <th className="py-2.5 px-3">Facility Name (A–Z)</th>
                                <th className="py-2.5 px-3">Region / Zone</th>
                                <th className="py-2.5 px-3 text-right">Allocated Qty</th>
                                <th className="py-2.5 px-3 text-right">DSP Qty</th>
                                <th className="py-2.5 px-3 text-right">Remain Qty (Alloc − DSP)</th>
                                <th className="py-2.5 px-3 text-center">Alarm Status</th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                          {inspectingQuantityModal.records.map((rec, rIdx) => {
                            const hasRemainAlarmRow = isRemainAlarm && (Number(rec.remainQty) || 0) > 0;
                            const isDiscrepancyRow = isRemainAlarm && (Number(rec.remainQty) || 0) < 0;
                            return (
                              <tr
                                key={rIdx}
                                className={
                                  isRemainAlarm
                                    ? hasRemainAlarmRow
                                      ? 'bg-red-100 hover:bg-red-200/80 text-red-950 border-b border-red-200'
                                      : isDiscrepancyRow
                                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-b border-red-200'
                                        : 'bg-white hover:bg-red-50/40 text-slate-900 border-b border-red-100'
                                    : 'hover:bg-slate-50'
                                }
                              >
                                <td className={`py-2 px-3 ${isRemainAlarm && hasRemainAlarmRow ? 'text-red-700 font-bold' : 'text-slate-400'}`}>
                                  {rIdx + 1}
                                </td>
                                {inspectingQuantityModal.type === 'dspAllocated' && (
                                  <>
                                    <td className="py-2 px-3 font-bold text-slate-900 font-sans">
                                      {rec.healthFacility}
                                    </td>
                                    <td className="py-2 px-3 text-slate-600 font-sans">
                                      {[rec.region, rec.zone, rec.woreda].filter(Boolean).join(' / ') || '—'}
                                    </td>
                                    <td className="py-2 px-3 text-slate-700 font-sans">
                                      {rec.packages || '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-black text-amber-900">
                                      {formatNumber(rec.allocatedQty)}
                                    </td>
                                  </>
                                )}
                                {inspectingQuantityModal.type === 'receiving' && (
                                  <>
                                    <td className="py-2 px-3 font-sans">
                                      <div className="font-bold text-slate-900">{rec.materialDescription || inspectingQuantityModal.materialDescription || '—'}</div>
                                      <div className="text-[10px] font-mono text-slate-500">{rec.material || inspectingQuantityModal.materialCode || '—'}</div>
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <span className="inline-block px-2 py-0.5 rounded bg-cyan-100 text-cyan-900 font-bold text-[10px]">
                                        {rec.movementType || '101'}
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 font-bold text-teal-700">{rec.purchaseOrder}</td>
                                    <td className="py-2 px-3 text-slate-700">{rec.postingDate || rec.entryDate || '—'}</td>
                                    <td className="py-2 px-3 text-slate-600">{rec.batch || '—'}</td>
                                    <td className="py-2 px-3 text-right font-black text-cyan-700">{formatNumber(rec.quantity)}</td>
                                    <td className="py-2 px-3 text-right font-bold text-emerald-600">
                                      {Number(rec.amtInLocCur || 0).toLocaleString()} ETB
                                    </td>
                                  </>
                                )}
                                {inspectingQuantityModal.type === 'dspDistributed' && (
                                  <>
                                    <td className="py-2 px-3 font-bold text-slate-900 font-sans">
                                      {rec.healthFacility || rec.customerName || '—'}
                                    </td>
                                    <td className="py-2 px-3 text-slate-600 font-sans">
                                      {[rec.regionDescr, rec.zoneDescr].filter(Boolean).join(' / ') || '—'}
                                    </td>
                                    <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                                      {rec.deliveryDate || '—'}
                                    </td>
                                    <td className="py-2 px-3 text-slate-700 font-mono">
                                      <div>{rec.podNumbers || '—'}</div>
                                      {rec.podStatus && (
                                        <div className="text-[10px] font-sans text-emerald-700 font-semibold">{rec.podStatus}</div>
                                      )}
                                    </td>
                                    <td className="py-2 px-3 text-right font-black text-emerald-700">
                                      {formatNumber(rec.quantity)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold text-slate-700">
                                      {Number(rec.netValue || 0).toLocaleString()} ETB
                                    </td>
                                  </>
                                )}
                                {inspectingQuantityModal.type === 'remain' && (
                                  <>
                                    <td className="py-2 px-3 font-bold font-sans">
                                      <div className="flex items-center gap-1.5">
                                        {hasRemainAlarmRow && (
                                          <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                        )}
                                        <span>{rec.healthFacility}</span>
                                      </div>
                                    </td>
                                    <td className="py-2 px-3 font-sans text-xs opacity-80">
                                      {rec.regionZone || '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold">
                                      {formatNumber(rec.allocatedQty)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold text-emerald-700">
                                      {formatNumber(rec.dspQty)}
                                    </td>
                                    <td
                                      className={`py-2 px-3 text-right font-black ${
                                        hasRemainAlarmRow
                                          ? 'text-red-700'
                                          : isDiscrepancyRow
                                            ? 'text-amber-700'
                                            : 'text-emerald-700'
                                      }`}
                                    >
                                      {formatNumber(rec.remainQty)}
                                    </td>
                                    <td className="py-2 px-3 text-center font-sans">
                                      {rec.status === 'Unfulfilled' ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-700 text-white text-[10px] font-black uppercase animate-pulse">
                                          <BellRing className="w-3 h-3" />
                                          <span>ALARM • UNFULFILLED</span>
                                        </span>
                                      ) : rec.status === 'Partial' ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black uppercase">
                                          <AlertTriangle className="w-3 h-3" />
                                          <span>ALARM • PARTIAL</span>
                                        </span>
                                      ) : rec.status === 'Delivered' ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black uppercase">
                                          <CheckCircle2 className="w-3 h-3" />
                                          <span>DELIVERED</span>
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase">
                                          {rec.status}
                                        </span>
                                      )}
                                    </td>
                                  </>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          {inspectingQuantityModal.type === 'dspAllocated' && (
                            <tr className="bg-slate-900 text-white font-black text-xs">
                              <td colSpan={4} className="py-2.5 px-3 text-right uppercase text-amber-300 font-mono">
                                TOTAL ({inspectingQuantityModal.records.length} Health Facilities):
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-amber-300">
                                {formatNumber(
                                  inspectingQuantityModal.records.reduce((s, r) => s + (Number(r.allocatedQty) || 0), 0)
                                )}
                              </td>
                            </tr>
                          )}
                          {inspectingQuantityModal.type === 'receiving' && (
                            <tr className="bg-slate-900 text-white font-black text-xs">
                              <td colSpan={6} className="py-2.5 px-3 text-right uppercase text-cyan-300 font-mono">
                                TOTAL ({inspectingQuantityModal.records.length} Receiving 101 Lines):
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-cyan-300">
                                {formatNumber(
                                  inspectingQuantityModal.records.reduce((s, r) => s + (Number(r.quantity) || 0), 0)
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-emerald-300">
                                {inspectingQuantityModal.records
                                  .reduce((s, r) => s + (Number(r.amtInLocCur) || 0), 0)
                                  .toLocaleString()}{' '}
                                ETB
                              </td>
                            </tr>
                          )}
                          {inspectingQuantityModal.type === 'dspDistributed' && (
                            <tr className="bg-slate-900 text-white font-black text-xs">
                              <td colSpan={5} className="py-2.5 px-3 text-right uppercase text-emerald-300 font-mono">
                                TOTAL ({inspectingQuantityModal.records.length} MD Delivery to HF Records):
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-emerald-300">
                                {formatNumber(
                                  inspectingQuantityModal.records.reduce((s, r) => s + (Number(r.quantity) || 0), 0)
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-amber-300">
                                {inspectingQuantityModal.records
                                  .reduce((s, r) => s + (Number(r.netValue) || 0), 0)
                                  .toLocaleString()}{' '}
                                ETB
                              </td>
                            </tr>
                          )}
                          {inspectingQuantityModal.type === 'remain' && (
                            <tr className="bg-red-950 text-white font-black text-xs">
                              <td colSpan={3} className="py-2.5 px-3 text-right uppercase text-amber-300 font-mono">
                                TOTAL ({inspectingQuantityModal.records.length} Health Facilities):
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-white">
                                {formatNumber(
                                  inspectingQuantityModal.records.reduce((s, r) => s + (Number(r.allocatedQty) || 0), 0)
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-emerald-300">
                                {formatNumber(
                                  inspectingQuantityModal.records.reduce((s, r) => s + (Number(r.dspQty) || 0), 0)
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-amber-300">
                                {formatNumber(
                                  inspectingQuantityModal.records.reduce((s, r) => s + (Number(r.remainQty) || 0), 0)
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono text-red-200">
                                {remainPendingCount} ALARM
                              </td>
                            </tr>
                          )}
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div
                className={`px-5 py-3 flex items-center justify-between text-xs ${
                  isRemainAlarm
                    ? 'bg-red-900 border-t-2 border-red-950 text-red-100'
                    : 'bg-white border-t border-slate-200'
                }`}
              >
                <span className={`font-mono ${isRemainAlarm ? 'text-red-100 font-bold' : 'text-slate-500'}`}>
                  {isRemainAlarm
                    ? `Comparing ${inspectingQuantityModal.records.length} Health Facilities • ${remainPendingCount} Pending Alarm`
                    : `Showing ${inspectingQuantityModal.records.length} source records`}
                </span>
                <button
                  type="button"
                  onClick={() => setInspectingQuantityModal(null)}
                  className={`px-4 py-2 font-bold rounded-xl transition cursor-pointer ${
                    isRemainAlarm
                      ? 'bg-red-950 hover:bg-black text-amber-300 border border-red-400/50'
                      : 'bg-slate-900 hover:bg-black text-white'
                  }`}
                >
                  {isRemainAlarm ? 'Acknowledge & Close Alarm' : 'Close Inspector'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Final Branch Completion Sign-Off Modal */}
      {isCompleteModalOpen && activeDossier && (
        <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-600 text-white">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 uppercase">
                    Confirm DSP Completion Sign-Off
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Closes this DSP cycle and notifies EPSS Head Office.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCompleteModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 font-bold text-sm cursor-pointer px-1"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div>
                <div className="text-[10px] font-bold text-slate-500 uppercase">Delivered</div>
                <div className="text-base font-black text-emerald-700 font-mono">
                  {distributionStatusRows.filter(r => r.status === 'Delivered').length}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-500 uppercase">Partial</div>
                <div className="text-base font-black text-amber-700 font-mono">
                  {distributionStatusRows.filter(r => r.status === 'Partial').length}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-500 uppercase">Pending</div>
                <div className="text-base font-black text-rose-700 font-mono">
                  {distributionStatusRows.filter(r => r.status === 'Pending').length}
                </div>
              </div>
            </div>

            {completionError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                {completionError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-500 uppercase">Authorized Person *</label>
                <input
                  type="text"
                  value={branchAuthPerson}
                  onChange={e => setBranchAuthPerson(e.target.value)}
                  placeholder="Enter full name..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:border-emerald-500 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-500 uppercase">Role</label>
                <input
                  type="text"
                  value={branchRole}
                  onChange={e => setBranchRole(e.target.value)}
                  placeholder="e.g. Branch Manager"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:border-emerald-500 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-500 uppercase">Organization</label>
                <input
                  type="text"
                  value={branchOrganization}
                  onChange={e => setBranchOrganization(e.target.value)}
                  placeholder="EPSS Branch"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:border-emerald-500 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-500 uppercase">Completion Date</label>
                <input
                  type="date"
                  value={completionDate}
                  onChange={e => setCompletionDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:border-emerald-500 outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-500 uppercase">Completion Notes (Optional)</label>
              <textarea
                rows={2}
                value={completionNotes}
                onChange={e => setCompletionNotes(e.target.value)}
                placeholder="Any final delivery remarks for EPSS Head Office..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-emerald-500 outline-none resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsCompleteModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBranchCompletion}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm &amp; Notify Head Office</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
