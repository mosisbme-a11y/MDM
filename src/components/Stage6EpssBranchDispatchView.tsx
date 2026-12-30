import React, { useState, useMemo, useEffect } from 'react';
import {
  Download,
  Mail,
  MessageCircle,
  CheckCircle2,
  Search,
  Send,
  Warehouse,
  Table,
  ArrowRight,
  ShieldCheck,
  X,
  AlertCircle,
  FileText,
  Maximize2,
  Minimize2,
  FolderArchive,
  Eye,
  Paperclip,
  ChevronDown,
  FileSpreadsheet,
  Printer,
  Trash2,
  Check
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { DspWorkflowRecord, EpssSubTab, HealthFacilityRecord } from '../types';
import { EPSS_HUBS_REGISTRY, getHubByCode } from '../data/epssHubs';
import { canonicalizeSubStage, isDossierInTier } from '../data/defaultDspWorkflows';
import { getDossierDisplayInfo, resolveCanonicalEpssDspName } from '../utils/dspDisplayUtils';
import { getDspStatusDefinition, normalizeDspStatus } from '../utils/dspStatusDefinitions';
import { formatNumber } from '../utils/formatters';

interface Stage6EpssBranchDispatchViewProps {
  records: DspWorkflowRecord[];
  setRecords: React.Dispatch<React.SetStateAction<DspWorkflowRecord[]>>;
  hfListItems: HealthFacilityRecord[];
  onSelectSubTab?: (tab: EpssSubTab) => void;
  onTriggerCloudSync?: (
    successMsg: string,
    mutation: {
      type: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE' | 'DELIVERY_UPDATE' | 'DELETE' | 'MAINTENANCE_LOG';
      title: string;
      payload?: any;
    }
  ) => void;
  onSentSuccess?: (message: string) => void;
  onDeleteSentDossier?: (dossierId: string) => void;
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

export const Stage6EpssBranchDispatchView: React.FC<Stage6EpssBranchDispatchViewProps> = ({
  records,
  setRecords,
  onSelectSubTab,
  onTriggerCloudSync,
  onSentSuccess,
  onDeleteSentDossier
}) => {
  // Strictly isolated to Head Office DSP Management (1.3.1-1.3.4 mapped dossiers)
  const stage5Records = useMemo(() => {
    return records.filter(r => {
      if (!isDossierInTier(r, 'head-office-dsp')) return false;
      const sub = canonicalizeSubStage(r.subStage, r.stage);
      const hasHubData =
        Boolean(r.hubAggregationData?.allocations?.length) ||
        Boolean(r.stage4MatrixData?.rows?.length) ||
        Boolean(r.facilityMatrixData?.rows?.length);
      return hasHubData && (sub === '1.3.1' || sub === '1.3.3' || sub === '1.3.4');
    });
  }, [records]);

  const [selectedDossierId, setSelectedDossierId] = useState<string>('');

  useEffect(() => {
    if (stage5Records.length > 0 && !stage5Records.some(r => r.id === selectedDossierId)) {
      setSelectedDossierId(stage5Records[0].id);
    }
  }, [stage5Records, selectedDossierId]);

  const currentDossier = useMemo(() => {
    return stage5Records.find(r => r.id === selectedDossierId) || stage5Records[0] || null;
  }, [stage5Records, selectedDossierId]);

  const canonicalDspName = useMemo(
    () => resolveCanonicalEpssDspName(records, currentDossier),
    [records, currentDossier]
  );

  // Send to Branch authorization & transmittal fields
  const [isSendToBranchModalOpen, setIsSendToBranchModalOpen] = useState(false);
  const [authorizedPerson, setAuthorizedPerson] = useState('');
  const [role, setRole] = useState('');
  const [organization, setOrganization] = useState('');
  const [customDspName, setCustomDspName] = useState('');
  const [officialLetterRef, setOfficialLetterRef] = useState('');
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (canonicalDspName) {
      setCustomDspName(canonicalDspName);
    } else if (currentDossier) {
      setCustomDspName(currentDossier.dspName || currentDossier.dspRefNumber || '');
    }
    if (currentDossier?.officialLetterRef && !officialLetterRef) {
      setOfficialLetterRef(currentDossier.officialLetterRef);
    }
  }, [currentDossier?.id, canonicalDspName]);

  // Equipment columns
  const equipmentColumns = useMemo(() => {
    if (currentDossier?.hubAggregationData?.columns && currentDossier.hubAggregationData.columns.length > 0) {
      return currentDossier.hubAggregationData.columns;
    }
    if (currentDossier?.stage4MatrixData?.columns && currentDossier.stage4MatrixData.columns.length > 0) {
      return currentDossier.stage4MatrixData.columns;
    }
    if (currentDossier?.facilityMatrixData?.columns && currentDossier.facilityMatrixData.columns.length > 0) {
      return currentDossier.facilityMatrixData.columns;
    }
    return [];
  }, [currentDossier]);

  // Exact allocations list (zero hardcoded qty fallbacks)
  const allocations = useMemo(() => {
    if (currentDossier?.hubAggregationData?.allocations && currentDossier.hubAggregationData.allocations.length > 0) {
      return currentDossier.hubAggregationData.allocations;
    }
    const sourceRows =
      currentDossier?.facilityMatrixData?.rows ||
      currentDossier?.stage4MatrixData?.rows ||
      [];
    return sourceRows.map((r: any, idx: number) => {
      const code = r.hub || r.hubCode || r.plant || '';
      const match = code ? getHubByCode(code) : undefined;
      const quantities = r.quantities || {};
      const totalQty = Object.values(quantities).reduce(
        (acc: number, val: any) => acc + (Number(val) || 0),
        0
      ) as number;
      return {
        id: r.id || `alloc-s6-${idx}`,
        date: r.date || currentDossier?.dateSubmitted || '',
        healthFacility: r.healthFacility || r.customerDescription || '',
        region: r.region || '',
        zone: r.zone || '',
        woreda: r.woreda || '',
        packages: r.packages || '',
        hubCode: match?.code || code,
        hubName: match?.name || '',
        matchMethod: 'exact-master' as const,
        matchConfidence: match ? 100 : 0,
        quantities,
        totalQty
      };
    });
  }, [currentDossier]);

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHubFilter, setSelectedHubFilter] = useState('all');
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);

  const filteredAllocations = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return allocations.filter((item: any) => {
      const matchesSearch =
        !q ||
        (item.healthFacility || '').toLowerCase().includes(q) ||
        (item.zone || '').toLowerCase().includes(q) ||
        (item.woreda || '').toLowerCase().includes(q) ||
        (item.hubName || '').toLowerCase().includes(q) ||
        (item.hubCode || '').toLowerCase().includes(q) ||
        (item.region || '').toLowerCase().includes(q);
      const matchesHub = selectedHubFilter === 'all' || item.hubCode === selectedHubFilter;
      return matchesSearch && matchesHub;
    });
  }, [allocations, searchQuery, selectedHubFilter]);

  const hubsSet = useMemo(
    () => Array.from(new Set<string>(filteredAllocations.map((a: any) => String(a.hubCode || '')).filter(Boolean))),
    [filteredAllocations]
  );
  const regionsSet = useMemo(
    () => Array.from(new Set<string>(filteredAllocations.map((a: any) => String(a.region || '')).filter(Boolean))),
    [filteredAllocations]
  );
  const totalFilteredUnits = useMemo(
    () => filteredAllocations.reduce((sum: number, a: any) => sum + (Number(a.totalQty) || 0), 0),
    [filteredAllocations]
  );

  // Open Send to Branch modal
  const handleOpenSendToBranchModal = () => {
    if (!currentDossier || filteredAllocations.length === 0) {
      setNotification({ type: 'warning', message: 'No mapped facility allocations to send to branch.' });
      setTimeout(() => setNotification(null), 3500);
      return;
    }
    setFormError(null);
    setIsSendToBranchModalOpen(true);
  };

  // Dispatch exact mapped allocations to Branches (Sub-step 4.1 Received DSP)
  const handleConfirmSendToBranch = () => {
    if (!currentDossier || filteredAllocations.length === 0) {
      setFormError('No mapped facility allocations available to send to branch.');
      return;
    }

    const cleanAuthorizedPerson = authorizedPerson.trim();
    const cleanRole = role.trim();
    const cleanOrganization = organization.trim();

    if (!cleanAuthorizedPerson || !cleanRole || !cleanOrganization) {
      setFormError('Please fill in Authorized person, Role, and Organization before sending to Branch.');
      return;
    }

    if (cleanOrganization.toUpperCase() === 'MOH' || cleanOrganization.toUpperCase() === 'RHB') {
      setFormError('MOH and RHB Organizations are inactive in Branch Management / EPSS Dispatch. Use EPSS Branch or EPSS.');
      return;
    }

    const today = new Date().toISOString().split('T')[0];
    const totalUnits = totalFilteredUnits;
    const refNum = `EPSS/BR-DSP/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`;
    const baseDspName = canonicalDspName || customDspName.trim() || currentDossier.dspName || currentDossier.dspRefNumber;
    const cleanLetterRef = officialLetterRef.trim();
    const cleanNotes = dispatchNotes.trim();

    const branchRecord: DspWorkflowRecord = {
      id: `dsp-branch-4-1-${Date.now()}`,
      dspRefNumber: refNum,
      dspName: baseDspName,
      stage: 'branches-dsp-management',
      subStage: '4.1',
      stageTitle: 'Branches DSP Management',
      senderOrg: cleanOrganization,
      organization: cleanOrganization,
      recipientOrg: selectedHubFilter === 'all'
        ? `EPSS Branches (${hubsSet.join(', ')})`
        : `EPSS Branch ${selectedHubFilter}`,
      subject: `Sent DSP to Branch (${filteredAllocations.length} Facilities, ${totalUnits} Units)`,
      status: 'Sent to Branch',
      dateSubmitted: today,
      createdAt: new Date().toISOString(),
      totalDevices: equipmentColumns.length,
      totalQuantity: totalUnits,
      totalValuationETB: currentDossier.totalValuationETB || 0,
      targetedRegions: regionsSet,
      targetedFacilitiesCount: filteredAllocations.length,
      officialLetterRef: cleanLetterRef,
      signatory: cleanAuthorizedPerson,
      authorizedPerson: cleanAuthorizedPerson,
      signatoryRole: cleanRole,
      role: cleanRole,
      itemsIncluded: equipmentColumns.map((col: any) => ({
        material: col.code,
        description: col.name,
        quantity: filteredAllocations.reduce(
          (sum: number, a: any) => sum + (Number(a.quantities?.[col.id]) || 0),
          0
        ),
        plant: selectedHubFilter === 'all' ? hubsSet.join(', ') : selectedHubFilter
      })),
      facilityMatrixData: {
        date: today,
        region: regionsSet.length === 1 ? regionsSet[0] : '',
        columns: equipmentColumns.map((c: any) => ({ id: c.id, name: c.name, code: c.code })),
        rows: filteredAllocations.map((a: any, idx: number) => ({
          id: a.id || `br-row-${idx}`,
          date: a.date || today,
          region: a.region,
          zone: a.zone,
          woreda: a.woreda,
          healthFacility: a.healthFacility,
          packages: a.packages,
          hub: a.hubCode,
          quantities: { ...(a.quantities || {}) }
        }))
      },
      hubAggregationData: {
        dossierId: currentDossier.id,
        dspRefNumber: refNum,
        generatedDate: today,
        status: 'Sent to Branch',
        mappedFromMapHfToHub: true,
        columns: equipmentColumns.map((c: any) => ({ id: c.id, name: c.name, code: c.code })),
        allocations: filteredAllocations.map((a: any) => ({
          id: a.id,
          healthFacility: a.healthFacility,
          region: a.region,
          zone: a.zone,
          woreda: a.woreda,
          packages: a.packages,
          hubCode: a.hubCode,
          hubName: a.hubName,
          matchMethod: a.matchMethod || 'exact-master',
          matchConfidence: a.matchConfidence || 100,
          quantities: { ...(a.quantities || {}) },
          totalQty: Number(a.totalQty) || 0
        }))
      },
      notes: `${cleanNotes ? `${cleanNotes} — ` : ''}Sent to Branch by ${cleanAuthorizedPerson} (${cleanRole}, ${cleanOrganization}) from Send DSP to Hub to Branches (Received DSP). Source: ${currentDossier.dspRefNumber}.`
    };

    setRecords(prev => [branchRecord, ...prev]);

    const sentMessage = `✓ Successfully Sent "${baseDspName}" (${filteredAllocations.length} facilities, ${totalUnits} units) to Branch (Received DSP) — Authorized by ${cleanAuthorizedPerson} (${cleanRole}, ${cleanOrganization})!`;

    onTriggerCloudSync?.(
      sentMessage,
      {
        type: 'CREATE',
        title: `Send to Branch: ${baseDspName} (${refNum})`,
        payload: branchRecord
      }
    );

    setIsSendToBranchModalOpen(false);
    setFormError(null);
    setNotification({
      type: 'success',
      message: sentMessage
    });
    onSentSuccess?.(sentMessage);
    setTimeout(() => {
      setNotification(null);
      onSelectSubTab?.('dsp-branches-4-1');
    }, 900);
  };

  // Export Excel
  const handleExportExcel = () => {
    const row1 = [
      'Region',
      'Zone',
      'Woreda',
      'Name of health facility',
      'Hub',
      'List of Packages',
      ...equipmentColumns.map((c: any) => c.name),
      'Total'
    ];
    const row2 = [
      '',
      '',
      '',
      '',
      '',
      'List of Packages',
      ...equipmentColumns.map((c: any) => c.code),
      ''
    ];
    const dataRows = filteredAllocations.map((item: any) => [
      item.region,
      item.zone,
      item.woreda,
      item.healthFacility,
      formatHub(item.hubName, item.hubCode),
      item.packages,
      ...equipmentColumns.map((c: any) => item.quantities[c.id] || 0),
      item.totalQty
    ]);

    const ws = XLSX.utils.aoa_to_sheet([row1, row2, ...dataRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'EPSS_Branch_Dispatch');
    XLSX.writeFile(wb, `EPSS_Branch_Dispatched_Matrix_${new Date().toISOString().split('T')[0]}.xlsx`);

    setNotification({
      type: 'success',
      message: 'Exported EPSS Branch Dispatched Matrix (.xlsx) successfully!'
    });
    setTimeout(() => setNotification(null), 3500);
  };

  const handleDispatchEmail = () => {
    const dspTitle = customDspName.trim() || currentDossier?.dspName || currentDossier?.dspRefNumber || '';
    const subject = `Send to Branch: ${dspTitle} (${filteredAllocations.length} Health Facilities)`;
    const authLine = authorizedPerson.trim() ? `\nAuthorized Person: ${authorizedPerson.trim()}` : '';
    const roleLine = role.trim() ? `\nRole: ${role.trim()}` : '';
    const orgLine = organization.trim() ? `\nOrganization: ${organization.trim()}` : '';
    const letterLine = officialLetterRef.trim() ? `\nOfficial Letter Ref: ${officialLetterRef.trim()}` : '';
    const body = `Dear EPSS Regional Branch Management,\n\nPlease find the official Hub-Mapped Equipment Breakdown Matrix dispatched to Branch.\n\nDSP Name: ${dspTitle}${letterLine}\nTotal Facilities: ${filteredAllocations.length}\nTotal Units: ${totalFilteredUnits.toLocaleString()}${authLine}${roleLine}${orgLine}${organization.trim() ? `\n\n${organization.trim()}` : ''}`;
    const link = document.createElement('a');
    link.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    link.click();
    setNotification({ type: 'success', message: 'Opened email client for branch dispatch!' });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleDispatchWhatsApp = () => {
    const dspTitle = customDspName.trim() || currentDossier?.dspName || currentDossier?.dspRefNumber || '';
    const authParts = [
      authorizedPerson.trim() ? `• *Authorized Person:* ${authorizedPerson.trim()}` : '',
      role.trim() ? `• *Role:* ${role.trim()}` : '',
      organization.trim() ? `• *Organization:* ${organization.trim()}` : ''
    ].filter(Boolean).join('\n');
    const text = `*Send to Branch — ${dspTitle}*\n• *Facilities:* ${filteredAllocations.length}\n• *Total Units:* ${totalFilteredUnits.toLocaleString()}${authParts ? `\n${authParts}` : ''}`;
    const link = document.createElement('a');
    link.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    setNotification({ type: 'success', message: 'Opened WhatsApp for branch dispatch!' });
    setTimeout(() => setNotification(null), 3000);
  };

  // Sent Dossiers to Branch archive state
  const [showSentDossiersSection, setShowSentDossiersSection] = useState(false);
  const [selectedSentDossierId, setSelectedSentDossierId] = useState<string>('');
  const [sentDossierSearchQuery, setSentDossierSearchQuery] = useState<string>('');
  const [confirmDeleteSentId, setConfirmDeleteSentId] = useState<string | null>(null);

  const sentBranchDossiers = useMemo(() => {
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
      .filter(r => isDossierInTier(r, 'branches-dsp-management'))
      .sort((a, b) => getSortTs(b) - getSortTs(a));
  }, [records]);

  useEffect(() => {
    if (sentBranchDossiers.length > 0 && !sentBranchDossiers.some(r => r.id === selectedSentDossierId)) {
      setSelectedSentDossierId(sentBranchDossiers[0].id);
    } else if (sentBranchDossiers.length === 0 && selectedSentDossierId) {
      setSelectedSentDossierId('');
    }
  }, [sentBranchDossiers, selectedSentDossierId]);

  const activeSentDossier = useMemo(() => {
    return sentBranchDossiers.find(r => r.id === selectedSentDossierId) || sentBranchDossiers[0] || null;
  }, [sentBranchDossiers, selectedSentDossierId]);

  const extractSentBranchMatrix = (dossier: DspWorkflowRecord | null) => {
    if (!dossier) return { columns: [] as Array<{ id: string; name: string; code: string }>, rows: [] as any[] };
    const cols: Array<{ id: string; name: string; code: string }> =
      dossier.hubAggregationData?.columns?.length
        ? dossier.hubAggregationData.columns
        : dossier.facilityMatrixData?.columns?.length
        ? dossier.facilityMatrixData.columns
        : dossier.stage4MatrixData?.columns?.length
        ? dossier.stage4MatrixData.columns
        : [];

    if (dossier.hubAggregationData?.allocations?.length) {
      const fmRows = dossier.facilityMatrixData?.rows || [];
      const rows = dossier.hubAggregationData.allocations.map((a: any, idx: number) => {
        const match = a.hubCode ? getHubByCode(a.hubCode) : undefined;
        return {
          id: a.id || `sent-br-${idx}`,
          date: a.date || fmRows[idx]?.date || dossier.dateSubmitted || '',
          region: a.region || '',
          zone: a.zone || '',
          woreda: a.woreda || '',
          healthFacility: a.healthFacility || '',
          hub: formatHub(a.hubName || match?.name, a.hubCode || match?.code),
          packages: a.packages || '',
          quantities: a.quantities || {}
        };
      });
      return { columns: cols, rows };
    }

    const rawRows =
      dossier.facilityMatrixData?.rows?.length
        ? dossier.facilityMatrixData.rows
        : dossier.stage4MatrixData?.rows?.length
        ? dossier.stage4MatrixData.rows
        : [];
    const rows = rawRows.map((r: any, idx: number) => {
      const code = r.hub || r.hubCode || r.plant || '';
      const match = code ? getHubByCode(code) : undefined;
      return {
        id: r.id || `sent-br-fm-${idx}`,
        date: r.date || dossier.dateSubmitted || '',
        region: r.region || '',
        zone: r.zone || '',
        woreda: r.woreda || '',
        healthFacility: r.healthFacility || r.customerDescription || '',
        hub: formatHub(match?.name, match?.code || code),
        packages: r.packages || '',
        quantities: r.quantities || {}
      };
    });
    return { columns: cols, rows };
  };

  const activeSentMatrix = useMemo(() => extractSentBranchMatrix(activeSentDossier), [activeSentDossier]);

  const filteredActiveSentRows = useMemo(() => {
    const q = sentDossierSearchQuery.trim().toLowerCase();
    if (!q) return activeSentMatrix.rows;
    return activeSentMatrix.rows.filter((r: any) =>
      (r.healthFacility || '').toLowerCase().includes(q) ||
      (r.region || '').toLowerCase().includes(q) ||
      (r.zone || '').toLowerCase().includes(q) ||
      (r.woreda || '').toLowerCase().includes(q) ||
      (r.hub || '').toLowerCase().includes(q) ||
      (r.packages || '').toLowerCase().includes(q)
    );
  }, [activeSentMatrix.rows, sentDossierSearchQuery]);

  const activeSentStats = useMemo(() => {
    const colTotals: Record<string, number> = {};
    let totalUnits = 0;
    activeSentMatrix.columns.forEach(col => {
      colTotals[col.id] = 0;
    });
    filteredActiveSentRows.forEach((row: any) => {
      activeSentMatrix.columns.forEach(col => {
        const val = Number(row.quantities?.[col.id] ?? row.quantities?.[col.code]) || 0;
        colTotals[col.id] = (colTotals[col.id] || 0) + val;
        totalUnits += val;
      });
    });
    return { colTotals, totalUnits };
  }, [activeSentMatrix.columns, filteredActiveSentRows]);

  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 3500);
  };

  const handleDownloadSentDossierExcel = (dossier: DspWorkflowRecord) => {
    const matrix = extractSentBranchMatrix(dossier);
    const safeRef = String(dossier.dspRefNumber || dossier.dspName || 'Sent_Branch_Archive').replace(/[^a-zA-Z0-9_-]/g, '_');

    let aoa: any[][] = [];
    if (matrix.rows.length > 0 && matrix.columns.length > 0) {
      const h1 = ['S/N', 'Date', 'Region', 'Zone', 'Woreda', 'Name of health facility', 'Hub', 'List of Packages', ...matrix.columns.map(c => c.name), 'Row Total'];
      const h2 = ['', '', '', '', '', '', '', 'Package', ...matrix.columns.map(c => c.code), 'Units'];
      const dataRows = matrix.rows.map((r: any, idx: number) => {
        const rowSum = matrix.columns.reduce((sum, c) => sum + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0);
        return [
          idx + 1,
          r.date || dossier.dateSubmitted || '',
          r.region || '',
          r.zone || '',
          r.woreda || '',
          r.healthFacility || '',
          r.hub || '',
          r.packages || '',
          ...matrix.columns.map(c => Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0),
          rowSum
        ];
      });
      const colSums = matrix.columns.map(c =>
        matrix.rows.reduce((sum: number, r: any) => sum + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0)
      );
      const grandTotal = colSums.reduce((a, b) => a + b, 0);
      aoa = [h1, h2, ...dataRows, ['', 'TOTAL', '', '', '', `${matrix.rows.length} Facilities`, '', '', ...colSums, grandTotal]];
    } else {
      aoa = [
        ['S/N', 'Material', 'Material Description', 'Plant / Hub', 'Qty'],
        ...(dossier.itemsIncluded || []).map((it: any, idx: number) => [
          idx + 1,
          it.material || '',
          it.description || it.materialDescription || '',
          it.plant || '',
          Number(it.quantity ?? it.qty) || 0
        ])
      ];
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sent_to_Branch');
    XLSX.writeFile(wb, `EPSS_Sent_to_Branch_${safeRef}.xlsx`);
    showToast(`✓ Downloaded Excel for ${dossier.dspName || dossier.dspRefNumber}`);
  };

  const handleDownloadSentDossierCSV = (dossier: DspWorkflowRecord) => {
    const matrix = extractSentBranchMatrix(dossier);
    const safeRef = String(dossier.dspRefNumber || dossier.dspName || 'Sent_Branch_Archive').replace(/[^a-zA-Z0-9_-]/g, '_');
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    let lines: string[] = [];
    if (matrix.rows.length > 0 && matrix.columns.length > 0) {
      const h1 = ['S/N', 'Date', 'Region', 'Zone', 'Woreda', 'Name of health facility', 'Hub', 'List of Packages', ...matrix.columns.map(c => c.name), 'Row Total'];
      const h2 = ['', '', '', '', '', '', '', 'Package', ...matrix.columns.map(c => c.code), 'Units'];
      lines = [
        h1.map(esc).join(','),
        h2.map(esc).join(','),
        ...matrix.rows.map((r: any, idx: number) => {
          const rowSum = matrix.columns.reduce((sum, c) => sum + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0);
          return [
            idx + 1,
            r.date || dossier.dateSubmitted || '',
            r.region || '',
            r.zone || '',
            r.woreda || '',
            r.healthFacility || '',
            r.hub || '',
            r.packages || '',
            ...matrix.columns.map(c => Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0),
            rowSum
          ].map(esc).join(',');
        })
      ];
    } else {
      lines = [
        ['S/N', 'Material', 'Material Description', 'Plant / Hub', 'Qty'].map(esc).join(','),
        ...(dossier.itemsIncluded || []).map((it: any, idx: number) =>
          [idx + 1, it.material || '', it.description || it.materialDescription || '', it.plant || '', Number(it.quantity ?? it.qty) || 0].map(esc).join(',')
        )
      ];
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `EPSS_Sent_to_Branch_${safeRef}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded CSV for ${dossier.dspName || dossier.dspRefNumber}`);
  };

  const handleDownloadSentDossierSummary = (dossier: DspWorkflowRecord) => {
    if (dossier.pdfFile && (dossier.pdfFile as any).blob) {
      const url = URL.createObjectURL((dossier.pdfFile as any).blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = dossier.pdfFile.name || 'Sent_Branch_Archive_Letter.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(`✓ Downloaded attachment ${dossier.pdfFile.name}`);
      return;
    }

    const matrix = extractSentBranchMatrix(dossier);
    const dspInfo = getDossierDisplayInfo(dossier);
    const totalUnits = matrix.rows.length > 0
      ? matrix.rows.reduce((sum: number, r: any) => sum + matrix.columns.reduce((cs, c) => cs + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0), 0)
      : (dossier.totalQuantity || 0);
    const targetHubs = Array.from(new Set(matrix.rows.map((r: any) => r.hub).filter(Boolean))).join(', ') || dossier.recipientOrg || '-';
    const summaryText = [
      'DSP SENT ARCHIVE SUMMARY (SEND DSP TO HUB -> BRANCH RECEIVED DSP)',
      '================================================================',
      `DSP Name: ${dossier.dspName || dspInfo.dspName || '-'}`,
      `Reference Number: ${dossier.dspRefNumber || '-'}`,
      `Official Letter Ref: ${dossier.officialLetterRef || '-'}`,
      `Date Dispatched: ${dossier.dateSubmitted || '-'}`,
      `Authorized Person: ${dossier.authorizedPerson || dossier.signatory || dspInfo.authorizedPerson || '-'}`,
      `Role: ${dossier.role || dossier.signatoryRole || dspInfo.role || '-'}`,
      `Organization: ${dossier.organization || dossier.senderOrg || dspInfo.organization || '-'}`,
      `Target Hub(s): ${targetHubs}`,
      `Status: ${(() => {
        const rawNorm = normalizeDspStatus(dossier.status, dossier.subStage, dossier.stage);
        return rawNorm === 'Completed' || rawNorm === 'Revision Requested' || rawNorm === 'On Hold' || rawNorm === 'Cancelled' || rawNorm === 'Superseded'
          ? rawNorm
          : 'Sent to Branch';
      })()}`,
      `Targeted Regions: ${(dossier.targetedRegions || []).join(', ') || '-'}`,
      `Total Facilities: ${matrix.rows.length || dossier.targetedFacilitiesCount || 0}`,
      `Total Equipment Columns: ${matrix.columns.length || dossier.totalDevices || 0}`,
      `Total Units: ${totalUnits}`,
      '',
      'NOTES:',
      dossier.notes || '-'
    ].join('\n');

    const safeRef = String(dossier.dspRefNumber || dossier.dspName || 'Sent_Branch_Archive').replace(/[^a-zA-Z0-9_-]/g, '_');
    const blob = new Blob([summaryText], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `EPSS_Sent_to_Branch_Summary_${safeRef}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded summary for ${dossier.dspName || dossier.dspRefNumber}`);
  };

  const handleConfirmDeleteSentDossier = (dossier: DspWorkflowRecord) => {
    if (onDeleteSentDossier) {
      onDeleteSentDossier(dossier.id);
    } else {
      setRecords(prev => prev.filter(r => r.id !== dossier.id));
    }
    if (selectedSentDossierId === dossier.id) {
      setSelectedSentDossierId('');
    }
    setConfirmDeleteSentId(null);
    showToast(`✓ Removed sent archive ${dossier.dspName || dossier.dspRefNumber}`);
  };

  return (
    <div className={`space-y-4 ${isFullScreen ? 'fixed inset-0 z-[60] w-screen h-screen bg-slate-50 p-4 md:p-6 overflow-y-auto' : ''}`}>
      {notification && (
        <div className={`p-3 rounded-xl flex items-center justify-between shadow-sm border ${
          notification.type === 'warning'
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          <div className="flex items-center gap-2 text-xs font-bold">
            <CheckCircle2 className={`w-4 h-4 ${notification.type === 'warning' ? 'text-amber-600' : 'text-emerald-600'}`} />
            <span>{notification.message}</span>
          </div>
          <button type="button" onClick={() => setNotification(null)} className="font-bold text-xs cursor-pointer">✕</button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-rose-900 via-pink-900 to-slate-900 rounded-2xl p-5 text-white shadow-md border border-rose-800/40 space-y-3">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center">
              <Warehouse className="w-6 h-6 text-rose-300" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenSendToBranchModal}
              disabled={filteredAllocations.length === 0}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-black transition flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send to Branch</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredAllocations.length === 0}
              className="px-3.5 py-2 rounded-xl bg-white text-slate-900 hover:bg-slate-100 disabled:opacity-50 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Download className="w-3.5 h-3.5 text-rose-600" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={handleDispatchEmail}
              disabled={filteredAllocations.length === 0}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email</span>
            </button>
            <button
              type="button"
              onClick={handleDispatchWhatsApp}
              disabled={filteredAllocations.length === 0}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </button>
          </div>
        </div>
      </div>

      {/* SENT DOSSIERS TO BRANCH ARCHIVE & DETAIL VIEWER */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => setShowSentDossiersSection(prev => !prev)}
          className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer text-left"
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <FolderArchive className="w-4 h-4 text-cyan-600 shrink-0" />
            <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Sent Archives to Branch
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-cyan-100 text-cyan-900 border border-cyan-200">
              {sentBranchDossiers.length} {sentBranchDossiers.length === 1 ? 'Archive' : 'Archives'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-500 shrink-0 font-bold ml-2">
            <span>{showSentDossiersSection ? 'Hide Sent Archives' : 'Show Sent Archives'}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showSentDossiersSection ? 'rotate-180' : ''}`} />
          </div>
        </button>

        {showSentDossiersSection && (
          <div className="p-4 border-t border-slate-200 space-y-4">
            {sentBranchDossiers.length === 0 ? (
              <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-1.5">
                <FileText className="w-6 h-6 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-700">No archives sent to branch yet.</p>
                <p className="text-[11px] text-slate-500">
                  Review your hub-mapped matrix below and click <strong className="text-slate-700">Send to Branch</strong> to archive what you send here.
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
                        <th className="py-2 px-3 border border-slate-900">Authorized Person</th>
                        <th className="py-2 px-3 border border-slate-900">Role</th>
                        <th className="py-2 px-3 border border-slate-900 text-center">Status</th>
                        <th className="py-2 px-3 border border-slate-900 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="font-medium text-slate-900">
                      {sentBranchDossiers.map((dossier, idx) => {
                        const isSelected = activeSentDossier?.id === dossier.id;
                        const dspInfo = getDossierDisplayInfo(dossier, idx);
                        const rawNorm = normalizeDspStatus(dossier.status, dossier.subStage, dossier.stage);
                        const displayStatus =
                          rawNorm === 'Completed' ||
                          rawNorm === 'Revision Requested' ||
                          rawNorm === 'On Hold' ||
                          rawNorm === 'Cancelled' ||
                          rawNorm === 'Superseded'
                            ? rawNorm
                            : 'Sent to Branch';
                        const statusDef = getDspStatusDefinition(displayStatus, '1.3.2', 'epss-to-branch');
                        return (
                          <tr
                            key={dossier.id}
                            onClick={() => setSelectedSentDossierId(dossier.id)}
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
                                  onClick={() => setSelectedSentDossierId(dossier.id)}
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
                                  onClick={() => handleDownloadSentDossierExcel(dossier)}
                                  className="p-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                                  title="Download Archive Excel (.xlsx)"
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadSentDossierSummary(dossier)}
                                  className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 cursor-pointer"
                                  title="Download Archive Summary"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteSentId === dossier.id ? (
                                  <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-300 rounded px-1 py-0.5">
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmDeleteSentDossier(dossier)}
                                      className="p-1 rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                                      title="Confirm Delete"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteSentId(null)}
                                      className="p-1 rounded bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 cursor-pointer"
                                      title="Cancel"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteSentId(dossier.id)}
                                    className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                    title="Remove Sent Archive"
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

                {activeSentDossier && (
                  <div className="border-2 border-slate-900 rounded-2xl overflow-hidden bg-white shadow-sm">
                    {/* Active Sent Dossier Action Bar */}
                    <div className="bg-slate-900 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-slate-200 flex items-center gap-2 flex-wrap">
                        <span className="text-white font-black">{activeSentDossier.dspName || activeSentDossier.dspRefNumber}</span>
                        {activeSentDossier.dspRefNumber && (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-cyan-300">
                            {activeSentDossier.dspRefNumber}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadSentDossierSummary(activeSentDossier)}
                          className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Summary</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSentDossierExcel(activeSentDossier)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Excel</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSentDossierCSV(activeSentDossier)}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-slate-700"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-300" />
                          <span>CSV</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer border border-slate-700"
                          title="Print Sent Archive"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Search Strip */}
                    {activeSentMatrix.rows.length > 0 && (
                      <div className="bg-slate-50 border-b border-slate-200 p-3 flex items-center justify-end">
                        <div className="relative w-full md:w-72">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={sentDossierSearchQuery}
                            onChange={e => setSentDossierSearchQuery(e.target.value)}
                            placeholder="Search facility, hub, region, zone, woreda..."
                            className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                      </div>
                    )}

                    {/* Exact Dispatched Hub-Mapped Breakdown Matrix */}
                    <div className="overflow-x-auto bg-white">
                      {activeSentMatrix.rows.length > 0 && activeSentMatrix.columns.length > 0 ? (
                        <table className="w-full border-collapse text-xs select-text">
                          <thead>
                            <tr className="bg-[#fed7aa] border-b border-slate-300 text-slate-900 font-bold">
                              <th className="py-2 px-3 text-center border-r border-slate-300 w-12">S/N</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[100px] italic">Date</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[120px]">Region</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[120px]">Zone</th>
                              <th className="py-2 px-3 text-center border-r border-slate-300 min-w-[90px]">Woreda</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[220px]">Name of health facility</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[170px] font-bold">Hub</th>
                              <th className="py-2 px-3 text-center border-r border-slate-300 min-w-[110px] bg-[#dbeafe]">List of Packages</th>
                              {activeSentMatrix.columns.map(col => (
                                <th key={`sent-br-h1-${col.id}`} className="py-1.5 px-2 text-center border-r border-slate-300 min-w-[150px] bg-[#fed7aa] font-bold leading-tight">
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
                              <th className="bg-[#ffedd5] border-r border-slate-200 font-sans text-[10px] text-slate-500 px-3 text-left font-bold uppercase">
                                Plant / Hub
                              </th>
                              <th className="bg-[#eff6ff] border-r border-slate-200 font-sans text-[10px] text-slate-600 px-2 text-center italic">
                                Package
                              </th>
                              {activeSentMatrix.columns.map(col => (
                                <th key={`sent-br-h2-${col.id}`} className="py-1 px-2 text-center border-r border-slate-300 font-bold text-slate-900">
                                  {col.code}
                                </th>
                              ))}
                              <th className="bg-yellow-100 text-center text-[10px] font-bold text-slate-800">Units</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredActiveSentRows.length === 0 ? (
                              <tr>
                                <td colSpan={activeSentMatrix.columns.length + 9} className="py-8 text-center text-slate-500 font-bold">
                                  No matching health facilities found inside this sent archive.
                                </td>
                              </tr>
                            ) : (
                              filteredActiveSentRows.map((row: any, idx: number) => {
                                const rowSum = activeSentMatrix.columns.reduce(
                                  (sum, col) => sum + (Number(row.quantities?.[col.id] ?? row.quantities?.[col.code]) || 0),
                                  0
                                );
                                return (
                                  <tr key={row.id || idx} className="border-b border-slate-200 hover:bg-cyan-50/40">
                                    <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-600">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-mono text-slate-700 whitespace-nowrap">
                                      {row.date || activeSentDossier.dateSubmitted || '-'}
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
                                      {row.healthFacility || '-'}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-800 bg-amber-50/40">
                                      {row.hub || '-'}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-blue-900 bg-[#dbeafe]/30">
                                      {row.packages || '-'}
                                    </td>
                                    {activeSentMatrix.columns.map(col => {
                                      const val = Number(row.quantities?.[col.id] ?? row.quantities?.[col.code]) || 0;
                                      return (
                                        <td
                                          key={`sent-br-cell-${row.id || idx}-${col.id}`}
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
                          {filteredActiveSentRows.length > 0 && (
                            <tfoot>
                              <tr className="bg-slate-900 text-white font-black text-xs">
                                <td colSpan={8} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-400 font-mono">
                                  Total Units Sent to Branch ({filteredActiveSentRows.length} Facilities):
                                </td>
                                {activeSentMatrix.columns.map(col => (
                                  <td key={`sent-br-tot-${col.id}`} className="py-2.5 px-2 text-center border-r border-slate-700 font-mono text-cyan-300">
                                    {formatNumber(activeSentStats.colTotals[col.id] || 0)}
                                  </td>
                                ))}
                                <td className="py-2.5 px-3 text-center font-mono text-emerald-300 bg-emerald-950">
                                  {formatNumber(activeSentStats.totalUnits)}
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
                              <th className="py-2 px-3 text-left border-r border-black">Hub / Plant</th>
                              <th className="py-2 px-3 text-right">Qty</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(activeSentDossier.itemsIncluded || []).length === 0 ? (
                              <tr>
                                <td colSpan={5} className="py-8 text-center text-slate-500 font-bold">
                                  No facility matrix rows or line items recorded inside this archive.
                                </td>
                              </tr>
                            ) : (
                              (activeSentDossier.itemsIncluded || []).map((it: any, idx: number) => (
                                <tr key={`sent-br-fb-${idx}`} className="border-b border-slate-200 hover:bg-amber-50/40">
                                  <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-600">{idx + 1}</td>
                                  <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-indigo-900">{it.material}</td>
                                  <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-900">{it.description || it.materialDescription}</td>
                                  <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-700">{it.plant || '-'}</td>
                                  <td className="py-2 px-3 text-right font-mono font-bold text-cyan-800">{formatNumber(Number(it.quantity ?? it.qty) || 0)}</td>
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

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col md:flex-row items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          {stage5Records.length > 0 && (
            <select
              value={currentDossier?.id || ''}
              onChange={(e) => setSelectedDossierId(e.target.value)}
              className="bg-amber-50 border border-amber-300 text-xs text-amber-950 font-bold rounded-lg px-2.5 py-1.5 focus:outline-none cursor-pointer"
            >
              {stage5Records.map(d => (
                <option key={d.id} value={d.id}>
                  {resolveCanonicalEpssDspName(records, d) || d.dspName || d.dspRefNumber} ({d.dateSubmitted})
                </option>
              ))}
            </select>
          )}

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search facility, zone, woreda, hub..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-rose-500 transition-all"
            />
          </div>

          <select
            value={selectedHubFilter}
            onChange={(e) => setSelectedHubFilter(e.target.value)}
            className="bg-white border border-slate-200 text-xs text-slate-700 font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-rose-500 cursor-pointer shadow-sm"
          >
            <option value="all">All Mapped Hubs ({EPSS_HUBS_REGISTRY.length})</option>
            {EPSS_HUBS_REGISTRY.map(hub => (
              <option key={hub.code} value={hub.code}>{hub.name} ({hub.code})</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="text-xs text-slate-500 font-mono">
            Showing <strong>{filteredAllocations.length}</strong> of {allocations.length} Facilities
          </div>
          <button
            type="button"
            onClick={() => setIsFullScreen(prev => !prev)}
            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
            title={isFullScreen ? 'Exit full screen' : 'Expand full screen'}
          >
            {isFullScreen ? <Minimize2 className="w-4 h-4 text-rose-600" /> : <Maximize2 className="w-4 h-4 text-slate-600" />}
            <span>{isFullScreen ? 'Exit Full' : 'Expand'}</span>
          </button>
        </div>
      </div>

      {/* Matrix Table */}
      <div className="bg-white border-2 border-slate-400 rounded-xl shadow-md overflow-hidden">
        <div className="p-3 bg-slate-50 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-900">
            Hub-Mapped Equipment Breakdown Matrix (Ready for Branch Dispatch)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse select-text">
            <thead>
              <tr className="text-xs font-semibold">
                <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3 min-w-[110px]">Region</th>
                <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3 min-w-[120px]">Zone</th>
                <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3 min-w-[110px]">Woreda</th>
                <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3 min-w-[220px]">Name of health facility</th>
                <th className="bg-[#fed7aa] text-slate-900 italic border border-slate-400 py-2 px-3 min-w-[190px] font-bold">Hub</th>
                <th className="bg-[#dbeafe] text-slate-900 italic border border-slate-400 py-2 px-3 min-w-[120px]">List of Packages</th>

                {equipmentColumns.map((col: any) => (
                  <th key={col.id} className="bg-[#fed7aa] text-slate-900 font-normal border border-slate-400 py-2 px-2 text-center min-w-[130px] leading-tight">
                    {col.name}
                  </th>
                ))}

                <th className="bg-[#fde047]/60 text-slate-900 font-bold border border-slate-400 py-2 px-2 text-center min-w-[70px]">Total</th>
              </tr>

              <tr className="text-xs font-normal">
                <th className="bg-[#fed7aa] border border-slate-400 py-1 px-3"></th>
                <th className="bg-[#fed7aa] border border-slate-400 py-1 px-3"></th>
                <th className="bg-[#fed7aa] border border-slate-400 py-1 px-3"></th>
                <th className="bg-[#fed7aa] border border-slate-400 py-1 px-3"></th>
                <th className="bg-[#fed7aa] border border-slate-400 py-1 px-3"></th>
                <th className="bg-[#dbeafe] text-slate-900 italic border border-slate-400 py-1 px-3 text-left font-normal text-[11px]">List of Packages</th>

                {equipmentColumns.map((col: any) => (
                  <th key={`code-${col.id}`} className="bg-white text-slate-800 font-mono text-[10px] border border-slate-400 py-1 px-2 text-center font-normal">
                    {col.code}
                  </th>
                ))}

                <th className="bg-[#fde047]/60 border border-slate-400 py-1 px-2"></th>
              </tr>
            </thead>

            <tbody className="text-xs text-slate-900">
              {filteredAllocations.length > 0 ? (
                filteredAllocations.map((item: any, idx: number) => (
                  <tr key={item.id || idx} className={`transition-colors hover:bg-amber-50/50 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}`}>
                    <td className="py-2 px-3 border border-slate-300 font-medium text-slate-800">{item.region}</td>
                    <td className="py-2 px-3 border border-slate-300 text-slate-700">{item.zone}</td>
                    <td className="py-2 px-3 border border-slate-300 text-slate-700 font-mono text-[11px]">{item.woreda}</td>
                    <td className="py-2 px-3 border border-slate-300 font-semibold text-slate-900">{item.healthFacility}</td>
                    <td className="py-2 px-3 border border-slate-300 bg-amber-50/30 font-bold text-slate-800">
                      {formatHub(item.hubName, item.hubCode)}
                    </td>
                    <td className="py-2 px-3 border border-slate-300 bg-[#eff6ff] text-slate-800 font-semibold text-center">{item.packages}</td>

                    {equipmentColumns.map((col: any) => {
                      const qty = item.quantities[col.id] ?? 0;
                      return (
                        <td key={col.id} className="py-1 px-1 border border-slate-300 text-center font-mono font-bold text-slate-800">
                          {qty}
                        </td>
                      );
                    })}

                    <td className="py-2 px-2 border border-slate-300 text-center font-mono font-black text-amber-900 bg-amber-100/50">
                      {item.totalQty}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={equipmentColumns.length + 7} className="py-12 text-center text-slate-400">
                    <Table className="w-8 h-8 mx-auto mb-2 opacity-40 text-rose-500" />
                    <p className="font-semibold text-slate-600 text-sm">
                      {stage5Records.length === 0
                        ? 'No Hub-Mapped DSP Archives Found. Complete Map HF to Hub first.'
                        : 'No health facilities found matching filters.'}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>

            {filteredAllocations.length > 0 && (
              <tfoot>
                <tr className="bg-slate-900 text-white font-bold border-t-2 border-slate-500 text-xs">
                  <td className="py-3 px-3 uppercase tracking-wider font-mono text-[11px]" colSpan={4}>
                    TOTAL ({filteredAllocations.length} Facilities)
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] text-amber-300">
                    {hubsSet.length > 0 ? `${hubsSet.length} Hub${hubsSet.length === 1 ? '' : 's'}` : ''}
                  </td>
                  <td className="py-3 px-3 text-center text-slate-300 font-semibold bg-slate-800">
                    {Array.from(new Set(filteredAllocations.map((a: any) => a.packages).filter(Boolean))).join(', ')}
                  </td>

                  {equipmentColumns.map((col: any) => {
                    const colTotal = filteredAllocations.reduce((sum: number, a: any) => sum + (Number(a.quantities[col.id]) || 0), 0);
                    return (
                      <td key={`sum-${col.id}`} className="py-3 px-2 text-center font-mono font-black text-amber-300 border-r border-slate-700">
                        {colTotal}
                      </td>
                    );
                  })}

                  <td className="py-3 px-2 text-center font-mono font-black text-emerald-400 bg-slate-950 text-sm">
                    {filteredAllocations.reduce((sum: number, a: any) => sum + (Number(a.totalQty) || 0), 0)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Send to Branch Confirmation & Authorization Modal */}
      {isSendToBranchModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-rose-900 via-pink-900 to-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center">
                  <Send className="w-4 h-4 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide">Send to Branch</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSendToBranchModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs font-bold text-rose-800">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Dispatch Payload Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Target Hubs</div>
                  <div className="text-sm font-black text-slate-900 mt-0.5">
                    {selectedHubFilter === 'all' ? `${hubsSet.length} Hubs` : selectedHubFilter}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Facilities</div>
                  <div className="text-sm font-black text-slate-900 mt-0.5">{filteredAllocations.length}</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Equipment Items</div>
                  <div className="text-sm font-black text-slate-900 mt-0.5">{equipmentColumns.length}</div>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                  <div className="text-[10px] font-bold text-emerald-700 uppercase">Total Units</div>
                  <div className="text-sm font-black text-emerald-900 mt-0.5">{totalFilteredUnits.toLocaleString()}</div>
                </div>
              </div>

              {/* DSP Project Name & Official Letter Ref */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">DSP Project Name (Auto-Filled from EPSS)</label>
                  <input
                    type="text"
                    readOnly
                    placeholder="Auto-filled from EPSS..."
                    value={canonicalDspName || customDspName}
                    className="w-full bg-amber-50/70 border border-amber-200 rounded-lg px-3 py-2 text-xs font-black text-slate-900 cursor-not-allowed outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Official Letter Ref</label>
                  <input
                    type="text"
                    placeholder="e.g. EPSS/HO-BR/2026..."
                    value={officialLetterRef}
                    onChange={(e) => setOfficialLetterRef(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:border-rose-500 outline-none"
                  />
                </div>
              </div>

              {/* Authorized Person, Role & Organization */}
              <div className="p-4 bg-rose-50/50 border border-rose-200 rounded-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-rose-600" />
                    <h4 className="text-[11px] font-black text-slate-900 uppercase">
                      Authorized person, Role &amp; Organization
                    </h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {['EPSS Branch', 'EPSS Head Office', 'EPSS', 'RHB', 'MOH'].map(preset => {
                      const isInactive = preset === 'RHB' || preset === 'MOH';
                      return (
                        <button
                          key={preset}
                          type="button"
                          disabled={isInactive}
                          title={isInactive ? `${preset} Organization is inactive in Branch Management / EPSS Dispatch` : undefined}
                          onClick={() => !isInactive && setOrganization(preset)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border transition ${
                            isInactive
                              ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-45 cursor-not-allowed line-through'
                              : organization === preset
                              ? 'bg-rose-600 text-white border-rose-600 cursor-pointer'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50 cursor-pointer'
                          }`}
                        >
                          {preset}{isInactive ? ' (Inactive)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                      Authorized person *
                    </label>
                    <input
                      type="text"
                      placeholder="Full name..."
                      value={authorizedPerson}
                      onChange={(e) => {
                        setAuthorizedPerson(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:border-rose-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                      Role *
                    </label>
                    <input
                      type="text"
                      placeholder="Official role / title..."
                      value={role}
                      onChange={(e) => {
                        setRole(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:border-rose-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                      Organization *
                    </label>
                    <input
                      type="text"
                      placeholder="Organization name..."
                      value={organization}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v.trim().toUpperCase() === 'MOH' || v.trim().toUpperCase() === 'RHB') return;
                        setOrganization(v);
                        if (formError) setFormError(null);
                      }}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:border-rose-500 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  Dispatch Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional instructions for EPSS Regional Branches..."
                  value={dispatchNotes}
                  onChange={(e) => setDispatchNotes(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:border-rose-500 outline-none resize-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsSendToBranchModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSendToBranch}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-amber-400 text-xs font-black transition flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 text-amber-400" />
                <span>Send to Branch</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
