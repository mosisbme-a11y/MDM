import React, { useState, useMemo, useEffect, useRef } from 'react';
import { getDspStatusDefinition, DSP_STATUS_DEFINITIONS, DSP_STATUS_ORDER, normalizeDspStatus } from '../utils/dspStatusDefinitions';
import { 
  FileSpreadsheet, 
  Download, 
  Send, 
  CheckCircle2, 
  Search, 
  Filter, 
  Plus, 
  Trash2, 
  Edit3,
  X,
  Check,
  Building2,
  Calendar,
  Layers,
  ArrowRight,
  Share2,
  Mail,
  MessageCircle,
  ShieldCheck,
  Paperclip,
  Package,
  PackagePlus,
  Globe,
  Lock,
  Eye,
  CheckSquare,
  Square,
  RefreshCw,
  AlertTriangle,
  FileText,
  Copy,
  ChevronDown,
  Maximize2,
  Minimize2,
  ArrowLeft,
  UserCheck,
  Archive,
  FolderArchive,
  Printer,
  Volume2,
  VolumeX,
  Sparkles
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { DspWorkflowRecord, EpssSubTab, HealthFacilityRecord, MultipleStockRecord } from '../types';
import { pushCentralMasterData } from '../utils/centralSyncService';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { canonicalizeSubStage, isDossierInTier } from '../data/defaultDspWorkflows';
import { getAccessToken, encodeMimeToBase64Url, encodeMimeSubject } from '../utils/googleWorkspace';
import { getDossierDisplayInfo, resolveCanonicalEpssDspName } from '../utils/dspDisplayUtils';
import { extractHfRegions, regionNamesMatch } from '../utils/hfRegions';

const TODAY_ISO_DATE = new Date().toISOString().split('T')[0];

interface MatrixRow {
  id: string;
  sn: number;
  date: string;
  region: string;
  budgetSource: string;
  quantities: Record<string, number>; // colId -> quantity
}

interface MatrixColumn {
  id: string;
  materialCode: string;
  description: string;
  receivedQty?: number;
}

interface Props {
  records: DspWorkflowRecord[];
  setRecords: React.Dispatch<React.SetStateAction<DspWorkflowRecord[]>>;
  multipleStockItems?: MultipleStockRecord[];
  hfListItems?: HealthFacilityRecord[];
  onSelectSubTab?: (tab: EpssSubTab) => void;
  isMohScoped?: boolean;
  initialColumns?: any[];
  initialRows?: any[];
  dspReceivedEpssRows?: any[];
  dspReceivedMohRows?: any[];
  onTriggerCloudSync?: (
    successMsg: string,
    mutation: {
      type: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE' | 'DELIVERY_UPDATE' | 'DELETE' | 'MAINTENANCE_LOG';
      title: string;
      payload?: any;
    }
  ) => void;
  onOpenSavedDrafts?: () => void;
  savedDraftsCount?: number;
  preferredDossierId?: string;
  proceedNonce?: number;
  onSelectRecordForBreakdown?: (record: DspWorkflowRecord) => void;
}

const buildColumnsFromDossier = (dossier: DspWorkflowRecord): MatrixColumn[] => {
  const cols: MatrixColumn[] = [];
  const rawItems = Array.isArray(dossier.itemsIncluded) ? dossier.itemsIncluded : [];
  if (rawItems.length > 0) {
    rawItems.forEach((it: any, idx: number) => {
      const code = String(it.material || it.materialCode || '').trim();
      const desc = String(it.description || it.materialDescription || '').trim();
      const qty = Number(it.quantity ?? it.qty ?? it.rawRowData?.['Qty'] ?? 0) || 0;
      if (!code && !desc) return;
      const existing = cols.find(
        c =>
          (code && c.materialCode.toLowerCase() === code.toLowerCase()) ||
          (!code && desc && c.description.toLowerCase() === desc.toLowerCase())
      );
      if (existing) {
        existing.receivedQty = (existing.receivedQty || 0) + qty;
      } else {
        cols.push({
          id: `mat-req-${dossier.id}-${idx}-${code || 'item'}`,
          materialCode: code,
          description: desc,
          receivedQty: qty > 0 ? qty : undefined
        });
      }
    });
    return cols;
  }

  const exactRows = Array.isArray((dossier as any).exactRows) ? (dossier as any).exactRows : [];
  exactRows.forEach((er: any, idx: number) => {
    const code = String(er['Material'] || er.material || er.materialCode || '').trim();
    const desc = String(er['Material Description'] || er.materialDescription || er.description || '').trim();
    const qty = Number(er['Qty'] ?? er.qty ?? er.quantity ?? 0) || 0;
    if (!code && !desc) return;
    const existing = cols.find(
      c =>
        (code && c.materialCode.toLowerCase() === code.toLowerCase()) ||
        (!code && desc && c.description.toLowerCase() === desc.toLowerCase())
    );
    if (existing) {
      existing.receivedQty = (existing.receivedQty || 0) + qty;
    } else {
      cols.push({
        id: `mat-req-${dossier.id}-${idx}-${code || 'item'}`,
        materialCode: code,
        description: desc,
        receivedQty: qty > 0 ? qty : undefined
      });
    }
  });
  return cols;
};

export const DspBreakdownMohToRhbView: React.FC<Props> = ({
  records,
  setRecords,
  hfListItems = [],
  onSelectSubTab,
  isMohScoped = false,
  initialColumns = [],
  initialRows = [],
  dspReceivedEpssRows,
  dspReceivedMohRows,
  onTriggerCloudSync,
  onOpenSavedDrafts,
  savedDraftsCount = 0,
  preferredDossierId,
  proceedNonce = 0,
  onSelectRecordForBreakdown
}) => {
  const availableHfRegions = useMemo(() => extractHfRegions(hfListItems), [hfListItems]);
  const preferredDossier = useMemo(() => {
    if (!preferredDossierId) return null;
    return (records || []).find(r => r.id === preferredDossierId) || null;
  }, [records, preferredDossierId]);

  // 1. Columns (Materials) - STRICTLY scoped to the proceeded 2.1 dossier when navigated via Proceed to 2.2
  const [columns, setColumns] = useState<MatrixColumn[]>(() => {
    if (preferredDossier) {
      const exactCols = buildColumnsFromDossier(preferredDossier);
      if (exactCols.length > 0) return exactCols;
    }

    // If initialColumns passed and NOT using dummy mock items
    if (initialColumns && initialColumns.length > 0) {
      const isDummy = initialColumns.some(c => c.id === 'mat-1' || c.description?.includes('Anesthesia machine'));
      if (!isDummy) return initialColumns;
    }

    // Try localStorage for user-applied/saved columns
    try {
      const savedCols = localStorage.getItem('epss_dsp_received_epss_cols');
      if (savedCols) {
        const parsed = JSON.parse(savedCols);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const isDummy = parsed.some((c: any) => c.id === 'mat-1' || c.description?.includes('Anesthesia machine'));
          if (!isDummy) return parsed;
        }
      }
    } catch {}

    // Initially start empty so user selects and imports exact items from modal
    return [];
  });

  // 2. Rows (Regions)
  const [rows, setRows] = useState<MatrixRow[]>(() => {
    if (preferredDossierId) {
      try {
        const savedSourceId = localStorage.getItem('epss_dsp_22_active_source_id');
        if (savedSourceId !== preferredDossierId) {
          return [];
        }
      } catch {
        return [];
      }
    }

    if (initialRows && initialRows.length > 0) {
      const hasDummyKey = initialRows.some(r => r.quantities && ('mat-1' in r.quantities));
      if (!hasDummyKey) return initialRows;
    }

    try {
      const savedRows = localStorage.getItem('epss_dsp_received_epss_matrix_rows');
      if (savedRows) {
        const parsed = JSON.parse(savedRows);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}

    return [];
  });

  // Search & Modals State
  const [searchQuery, setSearchQuery] = useState('');
  const [isTransmitModalOpen, setIsTransmitModalOpen] = useState(false);
  const [isImportItemsModalOpen, setIsImportItemsModalOpen] = useState(false);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [isEpssDossierModalOpen, setIsEpssDossierModalOpen] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  
  const [selectedNewRegion, setSelectedNewRegion] = useState<string>('');
  const [newRowBudgetSource, setNewRowBudgetSource] = useState<string>('');

  // Letter Upload State
  const letterInputRef = useRef<HTMLInputElement>(null);
  const [uploadedLetter, setUploadedLetter] = useState<File | null>(null);

  // Email State
  const [emailTo, setEmailTo] = useState('');
  const [emailCc, setEmailCc] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  // WhatsApp State
  const [waPhone, setWaPhone] = useState('');
  const [waCopied, setWaCopied] = useState(false);

  // Security Verification State for Submission
  const [approvedRegions, setApprovedRegions] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setApprovedRegions(prev => {
      const next: Record<string, boolean> = {};
      availableHfRegions.forEach(r => {
        next[r] = prev[r] !== undefined ? prev[r] : true;
      });
      return next;
    });
  }, [availableHfRegions]);
  const [securitySealConfirmed, setSecuritySealConfirmed] = useState(true);
  const [auditClearancePassed, setAuditClearancePassed] = useState(true);

  // Import Items Selection State - STRICTLY Transmitted DSP Payload from EPSS
  const [selectedImportItemIds, setSelectedImportItemIds] = useState<string[]>([]);
  const [importSearchQuery, setImportSearchQuery] = useState('');

  // Track items manually deleted from the import list (persisted in localStorage)
  const [deletedItemIds, setDeletedItemIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('epss_dsp_breakdown_deleted_import_items');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  // Breakdown Request Source Data Selector State
  const [selectedBreakdownRequestId, setSelectedBreakdownRequestId] = useState<string>(
    preferredDossierId || ''
  );

  // Sync RHB Matrix strictly to the exact dossier proceeded from 2.1 DSP Received from EPSS
  const lastProceedAppliedKeyRef = useRef<string>('');
  useEffect(() => {
    if (!preferredDossierId) return;
    const applyKey = `${preferredDossierId}:${proceedNonce}`;
    if (lastProceedAppliedKeyRef.current === applyKey) return;
    const req = (records || []).find(r => r.id === preferredDossierId);
    if (!req) return;
    lastProceedAppliedKeyRef.current = applyKey;

    const exactCols = buildColumnsFromDossier(req);
    setSelectedBreakdownRequestId(req.id);
    setColumns(exactCols);

    let shouldResetRows = true;
    try {
      const savedSourceId = localStorage.getItem('epss_dsp_22_active_source_id');
      if (savedSourceId === req.id) shouldResetRows = false;
      localStorage.setItem('epss_dsp_22_active_source_id', req.id);
      localStorage.setItem('epss_dsp_received_epss_cols', JSON.stringify(exactCols));
      if (shouldResetRows) {
        localStorage.setItem('epss_dsp_received_epss_matrix_rows', JSON.stringify([]));
      }
    } catch {}
    if (shouldResetRows) {
      setRows([]);
    }

    const dspInfo = getDossierDisplayInfo(req);
    const canonicalName = resolveCanonicalEpssDspName(records, req);
    if (canonicalName || dspInfo.dspName) setManualDspName(canonicalName || dspInfo.dspName);
    if (dspInfo.authorizedPerson) setManualSignatoryName(dspInfo.authorizedPerson);
    if (dspInfo.role) setManualSignatoryRole(dspInfo.role);
    setManualOrganization('MOH');
  }, [preferredDossierId, proceedNonce, records]);

  const handleSelectBreakdownRequestSource = (reqId: string) => {
    setSelectedBreakdownRequestId(reqId);
    if (!reqId) return;
    const req = mohBreakdownToRhbDossiers.find(r => r.id === reqId) || (records || []).find(r => r.id === reqId);
    if (req) {
      const dspInfo = getDossierDisplayInfo(req);
      const canonicalName = resolveCanonicalEpssDspName(records, req);
      if (canonicalName || dspInfo.dspName) setManualDspName(canonicalName || dspInfo.dspName);
      if (dspInfo.authorizedPerson) setManualSignatoryName(dspInfo.authorizedPerson);
      if (dspInfo.role) setManualSignatoryRole(dspInfo.role);
      setManualOrganization('MOH');

      const newCols = buildColumnsFromDossier(req);
      if (newCols.length > 0) {
        setColumns(newCols);
        setRows([]);
        try {
          localStorage.setItem('epss_dsp_22_active_source_id', req.id);
          localStorage.setItem('epss_dsp_received_epss_cols', JSON.stringify(newCols));
          localStorage.setItem('epss_dsp_received_epss_matrix_rows', JSON.stringify([]));
        } catch {}
        showToast(`✓ Loaded ${newCols.length} equipment items from selected request [${dspInfo.dspName || req.dspRefNumber}] into matrix columns!`);
      }
    }
  };

  const [isSelectRequestModalOpen, setIsSelectRequestModalOpen] = useState(false);
  const [isSelectModalFullScreen, setIsSelectModalFullScreen] = useState(false);

  // Manual Signatory & Institutional Profile State (Directly saved and displayed per user request)
  const [manualSignatoryName, setManualSignatoryName] = useState('');
  const [manualSignatoryRole, setManualSignatoryRole] = useState('');
  const [manualOrganization, setManualOrganization] = useState('');
  const [manualDspName, setManualDspName] = useState('');
  const [isTransmitModalFullScreen, setIsTransmitModalFullScreen] = useState(false);


  // Toast State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Audio Alarm & Active Cell Focus State for EPSS Received Quota Guard
  const [audioAlarmEnabled, setAudioAlarmEnabled] = useState<boolean>(true);
  const [focusedCell, setFocusedCell] = useState<{ rowId: string; colId: string } | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 4000);
  };

  const triggerOverAllocationAlarmSound = () => {
    if (!audioAlarmEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'sine';

      osc1.frequency.setValueAtTime(880, ctx.currentTime);
      osc1.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.16);

      osc2.frequency.setValueAtTime(440, ctx.currentTime);
      osc2.frequency.exponentialRampToValueAtTime(587.33, ctx.currentTime + 0.16);

      gain.gain.setValueAtTime(0.22, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.38);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + 0.38);
      osc2.stop(ctx.currentTime + 0.38);
    } catch {
      // Ignore audio context restriction errors
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('epss_dsp_received_epss_cols', JSON.stringify(columns));
      localStorage.setItem('epss_dsp_received_epss_matrix_rows', JSON.stringify(rows));
    } catch {}
    const timer = setTimeout(() => {
      pushCentralMasterData({
        dsp22Columns: columns,
        dsp22Rows: rows,
        updatedBy: 'RHB Regional Breakdown Manager',
        updateKind: `Update Regional Matrix (${rows.length} Regions, ${columns.length} Items)`
      });
    }, 1000);
    return () => clearTimeout(timer);
  }, [columns, rows]);

  // Strictly isolated to MOH DSP Management (Sub-step 2.1: DSP Received from EPSS) — never mix EPSS 1.x, RHB 3.x, or Branch 4.x dossiers
  const mohReceivedEpssDossiers = useMemo(() => {
    return (records || [])
      .filter(r => {
        const sub = canonicalizeSubStage(r.subStage, r.stage);
        return (
          isDossierInTier(r, 'moh-osp-management') &&
          sub === '2.1' &&
          Array.isArray(r.itemsIncluded) &&
          r.itemsIncluded.length > 0
        );
      })
      .sort((a, b) => new Date(b.dateSubmitted).getTime() - new Date(a.dateSubmitted).getTime());
  }, [records]);

  // Strictly isolated to MOH DSP Management (Sub-step 2.2: Breakdown Request to RHB)
  const mohBreakdownToRhbDossiers = useMemo(() => {
    return (records || [])
      .filter(r => {
        const sub = canonicalizeSubStage(r.subStage, r.stage);
        return isDossierInTier(r, 'moh-osp-management') && sub === '2.2';
      })
      .sort((a, b) => {
        const ta = new Date(a.createdAt || a.dateSubmitted || 0).getTime() || 0;
        const tb = new Date(b.createdAt || b.dateSubmitted || 0).getTime() || 0;
        return tb - ta;
      });
  }, [records]);

  // Sent Dossiers (2.2 MOH -> RHB) Archive & Detail Viewer State
  const [showSentDossiersSection, setShowSentDossiersSection] = useState<boolean>(true);
  const [selectedSentDossierId, setSelectedSentDossierId] = useState<string>('');
  const [sentDossierSearchQuery, setSentDossierSearchQuery] = useState<string>('');
  const [confirmDeleteSentId, setConfirmDeleteSentId] = useState<string | null>(null);

  const sentRhbDossiers = useMemo(() => {
    return mohBreakdownToRhbDossiers.filter(
      (r) => (r.status as string) !== 'Draft' && (r.status as string) !== 'Saved Draft'
    );
  }, [mohBreakdownToRhbDossiers]);

  const activeSentDossier = useMemo(() => {
    if (sentRhbDossiers.length === 0) return null;
    return sentRhbDossiers.find((d) => d.id === selectedSentDossierId) || sentRhbDossiers[0];
  }, [sentRhbDossiers, selectedSentDossierId]);

  const buildSentRhbMatrix = (dossier: DspWorkflowRecord) => {
    const rawCols = dossier.facilityMatrixData?.columns || [];
    const cols: MatrixColumn[] =
      rawCols.length > 0
        ? rawCols.map((c: any, idx: number) => ({
            id: String(c.id || `col-${idx}`),
            materialCode: String(c.code || c.materialCode || ''),
            description: String(c.name || c.description || ''),
          }))
        : (dossier.itemsIncluded || []).map((it: any, idx: number) => ({
            id: `item-${idx}-${it.material || ''}`,
            materialCode: String(it.material || ''),
            description: String(it.description || it.materialDescription || ''),
          }));

    const rawRows = dossier.facilityMatrixData?.rows || [];
    const matrixRows = rawRows.map((r: any, idx: number) => ({
      id: String(r.id || `row-${dossier.id}-${idx}`),
      sn: idx + 1,
      date: String(r.date || dossier.dateSubmitted || TODAY_ISO_DATE),
      region: String(r.region || ''),
      budgetSource: String(r.packages || r.budgetSource || ''),
      quantities: (r.quantities || {}) as Record<string, number>,
    }));

    return { columns: cols, rows: matrixRows };
  };

  const activeSentMatrix = useMemo(() => {
    if (!activeSentDossier) return { columns: [] as MatrixColumn[], rows: [] as MatrixRow[] };
    return buildSentRhbMatrix(activeSentDossier);
  }, [activeSentDossier]);

  const filteredActiveSentMatrixRows = useMemo(() => {
    const q = sentDossierSearchQuery.trim().toLowerCase();
    if (!q) return activeSentMatrix.rows;
    return activeSentMatrix.rows.filter(
      (r) =>
        r.region.toLowerCase().includes(q) ||
        r.budgetSource.toLowerCase().includes(q) ||
        r.date.toLowerCase().includes(q)
    );
  }, [activeSentMatrix.rows, sentDossierSearchQuery]);

  const activeSentStats = useMemo(() => {
    if (!activeSentDossier) {
      return { regionsCount: 0, materialsCount: 0, totalUnits: 0, valuation: 0, colTotals: {} as Record<string, number> };
    }
    const colTotals: Record<string, number> = {};
    activeSentMatrix.columns.forEach((col) => {
      colTotals[col.id] = filteredActiveSentMatrixRows.reduce(
        (sum, r) => sum + (Number(r.quantities[col.id] ?? r.quantities[col.materialCode]) || 0),
        0
      );
    });
    const matrixUnits = Object.values(colTotals).reduce((s, v) => s + v, 0);
    const itemsUnits = (activeSentDossier.itemsIncluded || []).reduce(
      (s: number, it: any) => s + (Number(it.quantity ?? it.qty) || 0),
      0
    );
    const totalUnits =
      filteredActiveSentMatrixRows.length > 0
        ? matrixUnits
        : activeSentDossier.totalQuantity || itemsUnits;
    const regionsCount =
      filteredActiveSentMatrixRows.length > 0
        ? filteredActiveSentMatrixRows.length
        : activeSentDossier.targetedRegions?.length || 0;
    const materialsCount =
      activeSentMatrix.columns.length > 0
        ? activeSentMatrix.columns.length
        : activeSentDossier.totalDevices || activeSentDossier.itemsIncluded?.length || 0;
    const valuation =
      activeSentDossier.totalValuationETB ||
      (activeSentDossier.itemsIncluded || []).reduce((s: number, it: any) => s + (Number(it.totalAmount) || 0), 0);

    return { regionsCount, materialsCount, totalUnits, valuation, colTotals };
  }, [activeSentDossier, activeSentMatrix, filteredActiveSentMatrixRows]);

  const handleDownloadSentDossierExcel = (dossier: DspWorkflowRecord) => {
    const matrix = buildSentRhbMatrix(dossier);
    if (matrix.rows.length > 0 && matrix.columns.length > 0) {
      const header1 = ['S/N', 'Date', 'Region', 'Budget Source', ...matrix.columns.map((c) => c.description), 'Row Total'];
      const header2 = ['', '', '', '', ...matrix.columns.map((c) => c.materialCode), 'Units'];
      const data = matrix.rows.map((r, idx) => {
        const rowSum = matrix.columns.reduce((s, c) => s + (Number(r.quantities[c.id] ?? r.quantities[c.materialCode]) || 0), 0);
        return [
          idx + 1,
          r.date,
          r.region,
          r.budgetSource,
          ...matrix.columns.map((c) => Number(r.quantities[c.id] ?? r.quantities[c.materialCode]) || 0),
          rowSum,
        ];
      });
      const colSums = matrix.columns.map((c) =>
        matrix.rows.reduce((s, r) => s + (Number(r.quantities[c.id] ?? r.quantities[c.materialCode]) || 0), 0)
      );
      const grandTotal = colSums.reduce((a, b) => a + b, 0);
      const totalRow = ['', '', 'TOTAL REGIONAL QUOTA', '', ...colSums, grandTotal];
      const worksheet = XLSX.utils.aoa_to_sheet([header1, header2, ...data, totalRow]);
      worksheet['!cols'] = [
        { wch: 6 },
        { wch: 13 },
        { wch: 22 },
        { wch: 16 },
        ...matrix.columns.map(() => ({ wch: 24 })),
        { wch: 12 },
      ];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'MOH_to_RHB_Sent_Dossier');
      XLSX.writeFile(workbook, `DSP_Sent_RHB_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.xlsx`);
      showToast(`✓ Downloaded Excel for sent dossier ${dossier.dspRefNumber}`);
      return;
    }

    const items = dossier.itemsIncluded || [];
    if (items.length === 0) {
      showToast('No regional matrix or line items found in this sent dossier.');
      return;
    }
    const header = ['S/N', 'Material', 'Description', 'Qty', 'Budget Source', 'Total Amount (ETB)'];
    const data = items.map((it: any, idx: number) => [
      idx + 1,
      it.material || '',
      it.description || it.materialDescription || '',
      Number(it.quantity ?? it.qty) || 0,
      it.budgetSource || '',
      Number(it.totalAmount) || 0,
    ]);
    const worksheet = XLSX.utils.aoa_to_sheet([header, ...data]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sent_Items');
    XLSX.writeFile(workbook, `DSP_Sent_RHB_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.xlsx`);
    showToast(`✓ Downloaded Excel for sent dossier ${dossier.dspRefNumber}`);
  };

  const handleDownloadSentDossierCSV = (dossier: DspWorkflowRecord) => {
    const matrix = buildSentRhbMatrix(dossier);
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csvLines: string[] = [];
    if (matrix.rows.length > 0 && matrix.columns.length > 0) {
      csvLines.push(
        ['S/N', 'Date', 'Region', 'Budget Source', ...matrix.columns.map((c) => `${c.description} [${c.materialCode}]`), 'Row Total']
          .map(escapeCsv)
          .join(',')
      );
      matrix.rows.forEach((r, idx) => {
        const rowSum = matrix.columns.reduce((s, c) => s + (Number(r.quantities[c.id] ?? r.quantities[c.materialCode]) || 0), 0);
        csvLines.push(
          [idx + 1, r.date, r.region, r.budgetSource, ...matrix.columns.map((c) => Number(r.quantities[c.id] ?? r.quantities[c.materialCode]) || 0), rowSum]
            .map(escapeCsv)
            .join(',')
        );
      });
    } else {
      csvLines.push(['S/N', 'Material', 'Description', 'Qty', 'Budget Source'].map(escapeCsv).join(','));
      (dossier.itemsIncluded || []).forEach((it: any, idx: number) => {
        csvLines.push(
          [idx + 1, it.material || '', it.description || it.materialDescription || '', Number(it.quantity ?? it.qty) || 0, it.budgetSource || '']
            .map(escapeCsv)
            .join(',')
        );
      });
    }
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DSP_Sent_RHB_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded CSV for ${dossier.dspRefNumber}`);
  };

  const handleDownloadSentDossierSummaryOrLetter = (dossier: DspWorkflowRecord) => {
    if (dossier.pdfFile?.blob instanceof Blob) {
      const url = URL.createObjectURL(dossier.pdfFile.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = dossier.pdfFile.name || `MOH_RHB_Letter_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`✓ Downloaded attached letter ${dossier.pdfFile.name}`);
      return;
    }

    const matrix = buildSentRhbMatrix(dossier);
    const matrixSummary = matrix.rows
      .map((r, i) => {
        const parts = matrix.columns
          .map((c) => `${c.description} (${c.materialCode}): ${Number(r.quantities[c.id] ?? r.quantities[c.materialCode]) || 0}`)
          .join(' | ');
        return `${i + 1}. ${r.region} (${r.date}, Budget: ${r.budgetSource || '-'}) => ${parts}`;
      })
      .join('\n');

    const itemsSummary = (dossier.itemsIncluded || [])
      .map(
        (it: any, i: number) =>
          `${i + 1}. [${it.material}] ${it.description || it.materialDescription || ''} — Qty: ${Number(it.quantity ?? it.qty) || 0}`
      )
      .join('\n');

    const content = `MINISTRY OF HEALTH (MOH) — PMD DIRECTORATE
OFFICIAL SENT DSP BREAKDOWN DOSSIER TO RHBs (DSP Request to RHB)
================================================================================
DSP Reference Number: ${dossier.dspRefNumber}
DSP Name: ${dossier.dspName || dossier.subject}
Official Letter Ref: ${dossier.officialLetterRef || '-'}
Submission Date: ${dossier.dateSubmitted || TODAY_ISO_DATE}
Sender Organization: ${dossier.senderOrg}
Recipient Organization: ${dossier.recipientOrg}
Authorized Person: ${dossier.authorizedPerson || dossier.signatory || '-'} (${dossier.role || dossier.signatoryRole || '-'})
Organization: ${dossier.organization || 'MOH'}
Attached Letter: ${dossier.pdfFile?.name || 'None'}
Status: ${dossier.status}

SUMMARY:
- Targeted Regions: ${dossier.targetedRegions?.join(', ') || `${matrix.rows.length} Regions`}
- Materials Count: ${matrix.columns.length || dossier.totalDevices || 0}
- Total Units Sent: ${formatNumber(dossier.totalQuantity || 0)} Units
- Total Valuation: ${formatCurrency(dossier.totalValuationETB || 0)}

REGIONAL BREAKDOWN MATRIX:
${matrixSummary || 'No regional matrix rows recorded.'}

MATERIALS SUMMARY:
${itemsSummary || 'No line items recorded.'}

Notes: ${dossier.notes || ''}`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DSP_Sent_RHB_Summary_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded Sent Dossier Summary (${dossier.dspRefNumber})`);
  };

  const handleDeleteSentDossier = (dossier: DspWorkflowRecord) => {
    const nextRecords = (records || []).filter((r) => r.id !== dossier.id);
    setRecords(nextRecords);
    if (selectedSentDossierId === dossier.id) {
      setSelectedSentDossierId('');
    }
    setConfirmDeleteSentId(null);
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
        updateKind: `Remove Sent 2.2 DSP Dossier (${dossier.dspRefNumber})`,
      });
    } catch {}
    showToast(`✓ Removed sent dossier ${dossier.dspRefNumber}`);
  };

  // Always auto-display the canonical DSP Name created by the EPSS team during 1.1 DSP Request to MOH
  useEffect(() => {
    const selectedRec = selectedBreakdownRequestId
      ? records.find(r => r.id === selectedBreakdownRequestId)
      : undefined;
    const targetRec = selectedRec || mohReceivedEpssDossiers[0] || mohBreakdownToRhbDossiers[0] || null;
    const canonicalName = resolveCanonicalEpssDspName(records, targetRec);
    if (canonicalName) {
      setManualDspName(canonicalName);
    }
  }, [records, selectedBreakdownRequestId, mohReceivedEpssDossiers, mohBreakdownToRhbDossiers]);

  // Extract EXACT items transmitted from EPSS to MOH (strictly MOH Stage 2.1)
  const exactTransmittedItems = useMemo(() => {
    const list: Array<{ 
      id: string; 
      materialCode: string; 
      description: string; 
      qty: number; 
      source: string;
      valuationTypeDesc?: string;
      wbsElement?: string;
      budgetSource?: string;
      totalAmount?: number;
    }> = [];
    
    const targetRecord =
      (selectedBreakdownRequestId
        ? mohReceivedEpssDossiers.find(r => r.id === selectedBreakdownRequestId)
        : undefined) || mohReceivedEpssDossiers[0];

    const sourceRef = targetRecord?.dspRefNumber || '';

    // 1. Extract from the single target transmitted record (NOT looping over all historical records)
    if (targetRecord && Array.isArray(targetRecord.itemsIncluded) && targetRecord.itemsIncluded.length > 0) {
      const raw = targetRecord.itemsIncluded;
      const targetItems = raw;

      targetItems.forEach((it: any, idx: number) => {
        const code = (it.material || it.materialCode || '').trim();
        const desc = (it.description || it.materialDescription || '').trim();
        const itemQty = Number(it.quantity ?? it.qty ?? it.rawRowData?.['Qty'] ?? 0) || 0;
        if (code || desc) {
          const existing = list.find(
            l =>
              (code && l.materialCode.toLowerCase() === code.toLowerCase()) ||
              (!code && desc && l.description.toLowerCase() === desc.toLowerCase())
          );
          if (existing) {
            existing.qty += itemQty;
            existing.totalAmount = (existing.totalAmount || 0) + (Number(it.totalAmount) || 0);
          } else {
            list.push({
              id: `dsp-rec-${targetRecord.id}-${idx}`,
              materialCode: code,
              description: desc,
              qty: itemQty,
              source: targetRecord.dspRefNumber || sourceRef,
              valuationTypeDesc: it.valuationTypeDesc ?? '',
              wbsElement: it.wbsElement ?? '',
              budgetSource: it.budgetSource ?? '',
              totalAmount: Number(it.totalAmount) || 0
            });
          }
        }
      });
      if (list.length > 0) return list;
    }

    // 2. Extract from dspReceivedEpssRows prop if passed
    if (dspReceivedEpssRows && Array.isArray(dspReceivedEpssRows) && dspReceivedEpssRows.length > 0) {
      dspReceivedEpssRows.forEach((item: any, idx: number) => {
        const code = (item.material || item.materialCode || '').trim();
        const desc = (item.materialDescription || item.description || '').trim();
        const itemQty = Number(item.qty ?? item.quantity ?? 0) || 0;
        if (code || desc) {
          const existing = list.find(
            l =>
              (code && l.materialCode.toLowerCase() === code.toLowerCase()) ||
              (!code && desc && l.description.toLowerCase() === desc.toLowerCase())
          );
          if (existing) {
            existing.qty += itemQty;
            existing.totalAmount = (existing.totalAmount || 0) + (Number(item.totalAmount) || 0);
          } else {
            list.push({
              id: `rec-prop-${idx}-${code}`,
              materialCode: code,
              description: desc,
              qty: itemQty,
              source: sourceRef,
              valuationTypeDesc: item.valuationTypeDesc ?? '',
              wbsElement: item.wbsElement ?? '',
              budgetSource: item.budgetSource ?? '',
              totalAmount: Number(item.totalAmount) || 0
            });
          }
        }
      });
      if (list.length > 0) return list;
    }

    // Return empty array if no 2.1 EPSS-to-MOH dossier has been received yet (no hardcoded mock data)
    return [];
  }, [records, mohReceivedEpssDossiers, selectedBreakdownRequestId, dspReceivedEpssRows]);

  // Exact EPSS Received Quantity Lookup across all 2.1 dossiers, dspReceivedEpssRows, and 1.1/1.2 fallback
  const epssReceivedLookup = useMemo(() => {
    const byCode: Record<string, number> = {};
    const byDesc: Record<string, number> = {};

    const addMapEntries = (entries: Array<{ code: string; desc: string; qty: number }>) => {
      const batchCodeTotals: Record<string, number> = {};
      const batchDescTotals: Record<string, number> = {};
      entries.forEach(({ code, desc, qty }) => {
        if (!Number.isFinite(qty) || qty < 0) return;
        const nc = code.trim().toLowerCase();
        const nd = desc.trim().toLowerCase();
        if (nc) batchCodeTotals[nc] = (batchCodeTotals[nc] || 0) + qty;
        if (nd) batchDescTotals[nd] = (batchDescTotals[nd] || 0) + qty;
      });
      Object.entries(batchCodeTotals).forEach(([k, v]) => {
        if (byCode[k] === undefined) byCode[k] = v;
      });
      Object.entries(batchDescTotals).forEach(([k, v]) => {
        if (byDesc[k] === undefined) byDesc[k] = v;
      });
    };

    // Priority 1: Active exactTransmittedItems (selected 2.1 request or latest 2.1 dossier)
    if (exactTransmittedItems.length > 0) {
      addMapEntries(
        exactTransmittedItems.map(it => ({
          code: it.materialCode || '',
          desc: it.description || '',
          qty: Number(it.qty) || 0
        }))
      );
    }

    // Priority 2: Other 2.1 dossiers (MOH Received from EPSS) if a column belongs to an earlier dossier
    mohReceivedEpssDossiers.forEach(dos => {
      const entries: Array<{ code: string; desc: string; qty: number }> = [];
      (dos.itemsIncluded || []).forEach((it: any) => {
        entries.push({
          code: String(it.material || it.materialCode || ''),
          desc: String(it.description || it.materialDescription || ''),
          qty: Number(it.quantity ?? it.qty ?? it.rawRowData?.['Qty'] ?? 0) || 0
        });
      });
      if (entries.length === 0 && Array.isArray((dos as any).exactRows)) {
        ((dos as any).exactRows || []).forEach((er: any) => {
          entries.push({
            code: String(er['Material'] || er.material || er.materialCode || ''),
            desc: String(er['Material Description'] || er.materialDescription || er.description || ''),
            qty: Number(er['Qty'] ?? er.qty ?? er.quantity ?? 0) || 0
          });
        });
      }
      addMapEntries(entries);
    });

    // Priority 3: dspReceivedEpssRows prop + localStorage snapshot
    if (Array.isArray(dspReceivedEpssRows) && dspReceivedEpssRows.length > 0) {
      addMapEntries(
        dspReceivedEpssRows.map((it: any) => ({
          code: String(it.material || it.materialCode || it['Material'] || ''),
          desc: String(it.materialDescription || it.description || it['Material Description'] || ''),
          qty: Number(it.qty ?? it.quantity ?? it['Qty'] ?? 0) || 0
        }))
      );
    }
    try {
      const cached = localStorage.getItem('epss_dsp_received_epss_rows');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          addMapEntries(
            parsed.map((it: any) => ({
              code: String(it.material || it.materialCode || it['Material'] || ''),
              desc: String(it.materialDescription || it.description || it['Material Description'] || ''),
              qty: Number(it.qty ?? it.quantity ?? it['Qty'] ?? 0) || 0
            }))
          );
        }
      }
    } catch {}

    // Priority 4: 1.1 / 1.2 EPSS dossiers or dspReceivedMohRows as final fallback
    (records || [])
      .filter(r => {
        const sub = canonicalizeSubStage(r.subStage, r.stage);
        return isDossierInTier(r, 'head-office-dsp') && (sub === '1.1' || sub === '1.2');
      })
      .forEach(dos => {
        const entries: Array<{ code: string; desc: string; qty: number }> = (dos.itemsIncluded || []).map((it: any) => ({
          code: String(it.material || it.materialCode || ''),
          desc: String(it.description || it.materialDescription || ''),
          qty: Number(it.quantity ?? it.qty ?? it.rawRowData?.['Qty'] ?? 0) || 0
        }));
        addMapEntries(entries);
      });

    if (Array.isArray(dspReceivedMohRows) && dspReceivedMohRows.length > 0) {
      addMapEntries(
        dspReceivedMohRows.map((it: any) => ({
          code: String(it.material || it.materialCode || it['Material'] || ''),
          desc: String(it.materialDescription || it.description || it['Material Description'] || ''),
          qty: Number(it.qty ?? it.quantity ?? it['Qty'] ?? 0) || 0
        }))
      );
    }

    return { byCode, byDesc };
  }, [exactTransmittedItems, mohReceivedEpssDossiers, dspReceivedEpssRows, dspReceivedMohRows, records]);

  const getEpssReceivedQty = (col: MatrixColumn): number | null => {
    const nc = (col.materialCode || '').trim().toLowerCase();
    const nd = (col.description || '').trim().toLowerCase();
    if (nc && epssReceivedLookup.byCode[nc] !== undefined) {
      return epssReceivedLookup.byCode[nc];
    }
    if (nd && epssReceivedLookup.byDesc[nd] !== undefined) {
      return epssReceivedLookup.byDesc[nd];
    }
    if (col.receivedQty !== undefined && Number.isFinite(Number(col.receivedQty))) {
      return Number(col.receivedQty);
    }
    return null;
  };

  // Set of material codes already imported into matrix columns
  const importedMaterialCodes = useMemo(() => {
    return new Set(columns.map(c => c.materialCode.trim().toLowerCase()));
  }, [columns]);

  // Available items to import: ONLY transmitted items that have NOT yet been imported and NOT deleted
  // When an item is imported into columns, it is automatically DELETED from this list!
  const availableReceivedItems = useMemo(() => {
    return exactTransmittedItems.filter(item => {
      // If already imported as a matrix column, delete from the list!
      if (importedMaterialCodes.has(item.materialCode.trim().toLowerCase())) return false;
      // If manually deleted by user, delete from the list!
      if (deletedItemIds.includes(item.id)) return false;
      return true;
    });
  }, [exactTransmittedItems, importedMaterialCodes, deletedItemIds]);

  // Filtered Transmitted DSP Items for search
  const filteredAvailableReceivedItems = useMemo(() => {
    if (!importSearchQuery.trim()) return availableReceivedItems;
    const q = importSearchQuery.toLowerCase();
    return availableReceivedItems.filter(item =>
      item.materialCode.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.source.toLowerCase().includes(q)
    );
  }, [availableReceivedItems, importSearchQuery]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return rows.filter(r => 
      r.region.toLowerCase().includes(q) || 
      r.budgetSource.toLowerCase().includes(q)
    );
  }, [rows, searchQuery]);

  const totals = useMemo(() => {
    const colTotals: Record<string, number> = {};
    columns.forEach(c => {
      colTotals[c.id] = rows.reduce((sum, r) => sum + (r.quantities[c.id] || 0), 0);
    });
    return colTotals;
  }, [columns, rows]);

  const totalUnitsAll = useMemo(() => {
    return Object.values(totals).reduce((a, b) => a + b, 0);
  }, [totals]);

  // Evaluate columns whose filled regional totals exceed exact EPSS received quantities
  const overAllocatedColumns = useMemo(() => {
    const exceeded: Array<{ col: MatrixColumn; total: number; receivedQty: number; excess: number }> = [];
    columns.forEach(col => {
      const receivedQty = getEpssReceivedQty(col);
      const total = totals[col.id] || 0;
      if (receivedQty !== null && total > receivedQty) {
        exceeded.push({ col, total, receivedQty, excess: total - receivedQty });
      }
    });
    return exceeded;
  }, [columns, totals, epssReceivedLookup]);

  const handleAutoTrimToEpssReceived = () => {
    const updatedRows = rows.map(r => {
      const newQ = { ...r.quantities };
      columns.forEach(col => {
        const receivedQty = getEpssReceivedQty(col);
        const total = totals[col.id] || 0;
        if (receivedQty !== null && total > receivedQty) {
          const curr = Number(newQ[col.id]) || 0;
          if (curr > 0) {
            newQ[col.id] = Math.max(0, Math.floor((curr * receivedQty) / total));
          }
        }
      });
      return { ...r, quantities: newQ };
    });
    setRows(updatedRows);
    showToast('✓ Auto-rebalanced regional quantities within exact EPSS Received limits!');
  };

  // Confirmation Modal State (Full Columns Data Verification)
  const [confirmTableFilter, setConfirmTableFilter] = useState<'approved' | 'all'>('approved');
  const [confirmSearchQuery, setConfirmSearchQuery] = useState('');
  const [confirmTabMode, setConfirmTabMode] = useState<'matrix' | 'schema'>('matrix');

  const confirmApprovedRows = useMemo(() => {
    return rows.filter(r => approvedRegions[r.region] !== false);
  }, [rows, approvedRegions]);

  const confirmFilteredRows = useMemo(() => {
    const base = confirmTableFilter === 'approved' ? confirmApprovedRows : rows;
    if (!confirmSearchQuery.trim()) return base;
    const q = confirmSearchQuery.toLowerCase();
    return base.filter(r =>
      r.region.toLowerCase().includes(q) ||
      (r.budgetSource && r.budgetSource.toLowerCase().includes(q)) ||
      (r.date && r.date.toLowerCase().includes(q))
    );
  }, [confirmTableFilter, confirmApprovedRows, rows, confirmSearchQuery]);

  const confirmApprovedUnits = useMemo(() => {
    return columns.reduce((acc, c) => {
      return acc + confirmApprovedRows.reduce((sum, r) => sum + (Number(r.quantities[c.id]) || 0), 0);
    }, 0);
  }, [columns, confirmApprovedRows]);

  const confirmApprovedValuation = useMemo(() => {
    return columns.reduce((sum, c) => {
      const colQty = confirmApprovedRows.reduce((accR, r) => accR + (Number(r.quantities[c.id]) || 0), 0);
      const srcItem = exactTransmittedItems.find(
        it => it.materialCode.trim().toLowerCase() === c.materialCode.trim().toLowerCase()
      );
      if (srcItem && srcItem.totalAmount && srcItem.qty > 0) {
        return sum + (srcItem.totalAmount / srcItem.qty) * colQty;
      }
      return sum;
    }, 0);
  }, [columns, confirmApprovedRows, exactTransmittedItems]);

  const handleUpdateQuantity = (rowId: string, colId: string, val: number) => {
    const cleanVal = Math.max(0, Number.isFinite(val) ? val : 0);
    const updatedRows = rows.map(r =>
      r.id === rowId ? { ...r, quantities: { ...r.quantities, [colId]: cleanVal } } : r
    );
    setRows(updatedRows);

    const targetCol = columns.find(c => c.id === colId);
    if (targetCol) {
      const receivedQty = getEpssReceivedQty(targetCol);
      if (receivedQty !== null) {
        const newTotal = updatedRows.reduce((sum, r) => sum + (Number(r.quantities[colId]) || 0), 0);
        if (newTotal > receivedQty) {
          triggerOverAllocationAlarmSound();
          showToast(
            `🚨 ALARM: "${targetCol.description}" filled total (${formatNumber(newTotal)}) EXCEEDS EPSS Received Qty (${formatNumber(receivedQty)}) by +${formatNumber(newTotal - receivedQty)} units!`
          );
        }
      }
    }
  };

  // Add specific region row
  const handleAddSelectedRegionRow = (regionName: string) => {
    if (!regionName.trim()) {
      showToast('Please select a region first.');
      return;
    }
    if (rows.some(r => r.region.toLowerCase() === regionName.toLowerCase())) {
      showToast(`⚠️ ${regionName} is already added in the table.`);
      return;
    }

    const defaultQty: Record<string, number> = {};
    columns.forEach(c => { defaultQty[c.id] = 0; });

    const newRow: MatrixRow = {
      id: `row-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      sn: rows.length + 1,
      date: TODAY_ISO_DATE,
      region: regionName,
      budgetSource: newRowBudgetSource || '',
      quantities: defaultQty
    };

    setRows(prev => [...prev, newRow]);
    showToast(`✓ Added ${regionName} row to breakdown matrix.`);
  };

  // One-click Add ALL Health Facility Regions
  const handleAddAll15EthiopianRegions = () => {
    if (availableHfRegions.length === 0) {
      showToast('No Health Facility regions are loaded yet. Please load HF Master Data first.');
      return;
    }
    const existingRegions = new Set(rows.map(r => r.region.toLowerCase()));
    const missing = availableHfRegions.filter(
      r => !Array.from(existingRegions).some(ex => regionNamesMatch(ex, r))
    );

    if (missing.length === 0) {
      showToast(`All ${availableHfRegions.length} Health Facility Regions are already present in the matrix table.`);
      return;
    }

    const defaultQty: Record<string, number> = {};
    columns.forEach(c => { defaultQty[c.id] = 0; });

    const newRows: MatrixRow[] = missing.map((reg, idx) => ({
      id: `row-all-${idx}-${Date.now()}`,
      sn: rows.length + idx + 1,
      date: TODAY_ISO_DATE,
      region: reg,
      budgetSource: newRowBudgetSource || '',
      quantities: { ...defaultQty }
    }));

    setRows(prev => [...prev, ...newRows]);
    showToast(`✓ Populated all ${missing.length} missing HF Regions!`);
  };

  const handleRemoveRow = (id: string) => {
    setRows(prev => prev.filter(r => r.id !== id).map((r, i) => ({ ...r, sn: i + 1 })));
    showToast('Region row removed.');
  };

  const handleRemoveColumn = (colId: string) => {
    setColumns(prev => {
      const next = prev.filter(c => c.id !== colId);
      try {
        localStorage.setItem('epss_dsp_received_epss_cols', JSON.stringify(next));
      } catch {}
      return next;
    });
    showToast('Equipment column removed. Returned to available import list.');
  };

  // Import Selected Items into Columns - STRICTLY from EPSS to MOH transmittal
  // Imported items are added as columns and automatically DELETED from available list
  const handleApplyImportedItems = () => {
    const itemsToApply = selectedImportItemIds.length > 0
      ? availableReceivedItems.filter(s => selectedImportItemIds.includes(s.id))
      : availableReceivedItems;

    if (itemsToApply.length === 0) {
      alert('Please select at least one transmitted equipment item to import.');
      return;
    }

    const existingCodes = new Set(columns.map(c => c.materialCode.trim().toLowerCase()));
    const newCols: MatrixColumn[] = [];

    itemsToApply.forEach((item, idx) => {
      if (!existingCodes.has(item.materialCode.trim().toLowerCase())) {
        newCols.push({
          id: `mat-col-${Date.now()}-${idx}-${item.materialCode}`,
          materialCode: item.materialCode,
          description: item.description,
          receivedQty: Number(item.qty) || 0
        });
      }
    });

    if (newCols.length === 0) {
      showToast('Selected items are already present in matrix columns.');
      setIsImportItemsModalOpen(false);
      setSelectedImportItemIds([]);
      return;
    }

    const updatedCols = [...columns, ...newCols];
    setColumns(updatedCols);

    setRows(prevRows => {
      return prevRows.map(row => {
        const updatedQty = { ...row.quantities };
        newCols.forEach(col => {
          updatedQty[col.id] = row.quantities[col.id] ?? 0;
        });
        return { ...row, quantities: updatedQty };
      });
    });

    try {
      localStorage.setItem('epss_dsp_received_epss_cols', JSON.stringify(updatedCols));
    } catch {}

    setIsImportItemsModalOpen(false);
    setSelectedImportItemIds([]);
    showToast(`✓ Imported ${newCols.length} equipment item${newCols.length === 1 ? '' : 's'} into Regional Breakdown Matrix and deleted from available list!`);
  };

  // Delete item directly from modal list
  const handleDeleteItemFromModalList = (itemId: string, materialCode: string) => {
    setDeletedItemIds(prev => {
      const next = [...prev, itemId];
      try {
        localStorage.setItem('epss_dsp_breakdown_deleted_import_items', JSON.stringify(next));
      } catch {}
      return next;
    });
    setSelectedImportItemIds(prev => prev.filter(id => id !== itemId));
    showToast(`✓ Deleted [${materialCode}] from available transmitted list.`);
  };

  // Restore deleted items
  const handleRestoreDeletedItems = () => {
    setDeletedItemIds([]);
    try {
      localStorage.removeItem('epss_dsp_breakdown_deleted_import_items');
    } catch {}
    showToast('✓ Restored all manually deleted items to transmitted list.');
  };

  const handleDownloadExcel = () => {
    const header1 = ['S/N', 'Date', 'Region', 'Budget Source', ...columns.map(c => c.description)];
    const header2 = ['', '', '', '', ...columns.map(c => c.materialCode)];
    const data = filteredRows.map(r => [
      r.sn,
      r.date,
      r.region,
      r.budgetSource,
      ...columns.map(c => r.quantities[c.id] || 0)
    ]);

    const worksheet = XLSX.utils.aoa_to_sheet([header1, header2, ...data]);
    worksheet['!cols'] = [
      { wch: 5 }, { wch: 12 }, { wch: 18 }, { wch: 15 }, 
      ...columns.map(() => ({ wch: 25 }))
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'DSP_Breakdown_Template');
    XLSX.writeFile(workbook, `DSP_Breakdown_Request_MOH_to_RHB_${TODAY_ISO_DATE}.xlsx`);
    showToast('✓ Excel Breakdown Matrix downloaded!');
  };

  // EMAIL & WHATSAPP TEXT GENERATION
  const emailBodyText = useMemo(() => {
    const regionSummary = rows.map((r, i) => `${i + 1}. ${r.region} | Budget: ${r.budgetSource} | Date: ${r.date}`).join('\n');
    const itemSummary = columns.map((c, i) => `${i + 1}. [${c.materialCode}] ${c.description} — Total Quota: ${formatNumber(totals[c.id] || 0)} Units`).join('\n');

    return `Dear Regional Health Bureau Leadership & Health Program Directors,

Please find attached the official Regional Medical Equipment Quota Allocation Breakdown Request from Ministry of Health (MOH) PMD Directorate.

Targeted Regions (${rows.length}):
${regionSummary}

Allocated Medical Equipment Items (${columns.length}):
${itemSummary}

SUMMARY:
• Total Targeted Regions: ${rows.length} RHBs
• Total Equipment Groups: ${columns.length} Items
• Total Allocated Units: ${formatNumber(totalUnitsAll)} Units
• Issuance Date: ${TODAY_ISO_DATE}
• Protocol: Official MOH Regional Breakdown Quota Matrix (DSP Request to RHB)

${uploadedLetter ? `Attached Official Covering Letter: ${uploadedLetter.name}\n` : ''}Attached: Official Regional Quota Breakdown Excel Dossier.

Issued by:
Ministry of Health (PMD Directorate)
Authorized Directorate Desk`;
  }, [rows, columns, totals, totalUnitsAll, uploadedLetter]);

  const handleSendViaEmail = async () => {
    setIsSendingEmail(true);
    try {
      handleDownloadExcel();
      const token = await getAccessToken();
      if (token && emailTo.trim().includes('@')) {
        const mimeLines = [
          `To: ${emailTo.trim()}`,
          emailCc.trim().includes('@') ? `Cc: ${emailCc.trim()}` : null,
          `Subject: ${encodeMimeSubject(emailSubject)}`,
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset="UTF-8"',
          'Content-Transfer-Encoding: 8bit',
          '',
          emailBodyText
        ].filter((line): line is string => line !== null).join('\r\n');

        const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            raw: encodeMimeToBase64Url(mimeLines)
          })
        });
        if (res.ok) {
          showToast(`✓ Official Breakdown Request sent via Gmail to ${emailTo}!`);
          setIsEmailModalOpen(false);
          return;
        }
      }

      const mailtoUrl = `mailto:${encodeURIComponent(emailTo)}?cc=${encodeURIComponent(emailCc)}&subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBodyText)}`;
      window.location.href = mailtoUrl;
      showToast(`✓ Excel downloaded & mail client launched for ${emailTo}`);
      setIsEmailModalOpen(false);
    } catch (err) {
      console.error('Email send error:', err);
      window.location.href = `mailto:${encodeURIComponent(emailTo)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBodyText)}`;
      showToast(`Excel downloaded. Opened default email client.`);
      setIsEmailModalOpen(false);
    } finally {
      setIsSendingEmail(false);
    }
  };

  const whatsAppMessage = useMemo(() => {
    const regionSummary = rows.map((r, i) => `• *${r.region}* (Budget: ${r.budgetSource})`).join('\n');
    const itemSummary = columns.map((c, i) => `• *${c.description}* (${c.materialCode}): *${formatNumber(totals[c.id] || 0)} Units*`).join('\n');

    return `*🏥 MINISTRY OF HEALTH (MOH) — ETHIOPIA*
*OFFICIAL REGIONAL BREAKDOWN REQUEST TO RHBs*
*Issuance Date:* ${TODAY_ISO_DATE}
*Issuing Body:* MOH PMD Directorate

*TARGETED REGIONAL HEALTH BUREAUS (${rows.length}):*
${regionSummary}

*ALLOCATED MEDICAL DEVICES (${columns.length}):*
${itemSummary}

*TOTAL ALLOCATION:* 
• Total Units: *${formatNumber(totalUnitsAll)} Units*
• Protocol: Standard MOH Regional Quota Matrix (DSP Request to RHB)
${uploadedLetter ? `• Attached Covering Letter: *${uploadedLetter.name}*\n` : ''}`;
  }, [rows, columns, totals, totalUnitsAll, uploadedLetter]);

  const handleCopyWhatsAppText = () => {
    navigator.clipboard.writeText(whatsAppMessage);
    setWaCopied(true);
    setTimeout(() => setWaCopied(false), 3000);
    showToast('✓ WhatsApp message copied to clipboard');
  };

  const handleOpenWhatsAppWeb = () => {
    handleDownloadExcel();
    const cleanPhone = waPhone.replace(/\D/g, '');
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(whatsAppMessage)}`;
    window.open(url, '_blank');
    showToast(`✓ Opened WhatsApp Web with Breakdown Request payload & downloaded Excel`);
    setIsWhatsAppModalOpen(false);
  };

  // Submit to RHBs with Regional Security Authorization
  const handleTransmit = () => {
    const approvedRows = rows.filter(r => approvedRegions[r.region] !== false);
    const targetedActiveRegions = approvedRows.map(r => r.region);

    if (targetedActiveRegions.length === 0) {
      alert('Security Verification Error: At least one region must be authorized and approved for submission.');
      return;
    }

    if (columns.length === 0) {
      alert('No equipment columns are loaded in the matrix. Please import or select equipment items first.');
      return;
    }

    if (!securitySealConfirmed) {
      alert('Security Verification Required: Please confirm official ministerial stamp & signatory verification before submitting.');
      return;
    }

    const year = new Date().getFullYear();
    const randNum = Math.floor(100 + Math.random() * 900);
    const refNum = `MOH/PMD-BRK/${year}/${randNum}`;
    const officialLetterRef = `MOH/LET/${year}/${Math.floor(1000 + Math.random() * 9000)}`;

    const approvedColTotals: Record<string, number> = {};
    columns.forEach(c => {
      approvedColTotals[c.id] = approvedRows.reduce((sum, r) => sum + (Number(r.quantities[c.id]) || 0), 0);
    });
    const totalQty = Object.values(approvedColTotals).reduce((sum, v) => sum + v, 0);

    // Derive valuation proportionally from matched EPSS-to-MOH items if present
    const totalValuationETB = columns.reduce((sum, c) => {
      const colQty = approvedColTotals[c.id] || 0;
      const srcItem = exactTransmittedItems.find(
        it => it.materialCode.trim().toLowerCase() === c.materialCode.trim().toLowerCase()
      );
      if (srcItem && srcItem.totalAmount && srcItem.qty > 0) {
        return sum + (srcItem.totalAmount / srcItem.qty) * colQty;
      }
      return sum;
    }, 0);

    const finalSignatory = manualSignatoryName.trim();
    const finalRole = manualSignatoryRole.trim();
    const finalOrg = manualOrganization.trim();
    if (!finalSignatory || !finalRole) {
      alert('Please enter Authorized Person and Role / Title before submitting.');
      return;
    }
    const sourceRecord = selectedBreakdownRequestId ? records.find(r => r.id === selectedBreakdownRequestId) : undefined;
    const finalDspName = resolveCanonicalEpssDspName(records, sourceRecord) || manualDspName.trim();

    const exactMatrixData = {
      date: approvedRows[0]?.date || TODAY_ISO_DATE,
      region: targetedActiveRegions.length === 1 ? targetedActiveRegions[0] : 'Multi-Region',
      columns: columns.map(c => ({
        id: c.id,
        name: c.description,
        code: c.materialCode
      })),
      rows: approvedRows.map(r => ({
        id: r.id,
        date: r.date || TODAY_ISO_DATE,
        region: r.region,
        zone: '',
        woreda: '',
        hub: '',
        healthFacility: r.region ? `${r.region} Regional Health Bureau` : '',
        packages: r.budgetSource || '',
        quantities: { ...r.quantities }
      }))
    };

    const itemsPayload = columns.map(c => {
      const srcItem = exactTransmittedItems.find(
        it => it.materialCode.trim().toLowerCase() === c.materialCode.trim().toLowerCase()
      );
      const colQty = approvedColTotals[c.id] || 0;
      const unitAmt = srcItem && srcItem.totalAmount && srcItem.qty > 0 ? srcItem.totalAmount / srcItem.qty : 0;
      return {
        material: c.materialCode,
        description: c.description,
        quantity: colQty,
        plant: '',
        budgetSource: srcItem?.budgetSource || approvedRows[0]?.budgetSource || '',
        wbsElement: srcItem?.wbsElement,
        valuationTypeDesc: srcItem?.valuationTypeDesc,
        totalAmount: unitAmt > 0 ? Math.round(unitAmt * colQty) : undefined
      };
    });

    const newRecord: DspWorkflowRecord = {
      id: `dsp-brk-tx-${Date.now()}`,
      dspRefNumber: refNum,
      stage: 'moh-osp-management',
      subStage: '2.2',
      stageTitle: 'MOH OSP Management',
      senderOrg: finalOrg === 'MOH' ? 'Ministry of Health (PMD Directorate)' : finalOrg === 'EPSS' ? 'EPSS Head Office' : finalOrg,
      recipientOrg: targetedActiveRegions.join(', ') + ' Regional Health Bureaus',
      dspName: finalDspName,
      subject: `DSP [${finalDspName}]: Authorized DSP Request to RHB (${columns.length} Materials, ${approvedRows.length} Regions)`,
      status: 'Sent to RHB',
      dateSubmitted: TODAY_ISO_DATE,
      createdAt: new Date().toISOString(),
      totalDevices: columns.length,
      totalQuantity: totalQty,
      totalValuationETB,
      targetedRegions: targetedActiveRegions,
      targetedFacilitiesCount: approvedRows.length,
      officialLetterRef: officialLetterRef,
      signatory: finalSignatory,
      authorizedPerson: finalSignatory,
      signatoryRole: finalRole,
      role: finalRole,
      organization: finalOrg,
      pdfFile: uploadedLetter ? { name: uploadedLetter.name, blob: uploadedLetter } : undefined,
      itemsIncluded: itemsPayload,
      facilityMatrixData: exactMatrixData,
      notes: `MOH-to-RHB Regional Quota Matrix transmitted by ${finalSignatory} (${finalRole}, ${finalOrg}) for ${targetedActiveRegions.length} region(s): ${targetedActiveRegions.join(', ')}.${uploadedLetter ? ` Official Letter: ${uploadedLetter.name}` : ''}`
    };

    // Exact 1-to-1 incoming dossier for RHB (Sub-step 3.1: Breakdown Received from MOH)
    const rhbIncomingRecord: DspWorkflowRecord = {
      ...newRecord,
      id: `dsp-rhb-rcv-${Date.now() + 1}`,
      stage: 'rhb-breakdown-management',
      subStage: '3.1',
      stageTitle: 'Breakdown Received from MOH',
      subject: `DSP [${finalDspName}]: Breakdown Received from MOH (${approvedRows.length} Regions, ${columns.length} Materials)`,
      status: 'Received by RHB'
    };

    setRecords(prev => [rhbIncomingRecord, newRecord, ...prev]);

    if (onTriggerCloudSync) {
      onTriggerCloudSync(`✓ Successfully Sent Breakdown Request ${refNum} to ${targetedActiveRegions.length} Ethiopian Region(s) (Breakdown Received from MOH)!`, {
        type: 'CREATE',
        title: `Breakdown Request ${refNum}`,
        payload: rhbIncomingRecord
      });
    }

    setSelectedSentDossierId(newRecord.id);
    setShowSentDossiersSection(true);
    setIsTransmitModalOpen(false);
    showToast(`✓ Successfully Sent Breakdown Request ${refNum} for ${targetedActiveRegions.length} approved region(s)! Saved in Sent Dossiers & stored in Breakdown Received from MOH.`);
  };

  return (
    <div className={`space-y-4 ${isFullScreen ? 'fixed inset-0 z-[60] w-screen h-screen bg-slate-50 p-4 md:p-6 overflow-y-auto' : ''}`}>
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 border animate-fade-in text-xs font-bold ${
            toastMessage.startsWith('🚨')
              ? 'bg-rose-950 text-rose-100 border-rose-500 ring-2 ring-rose-400/50'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          {toastMessage.startsWith('🚨') ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 animate-bounce" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Banner */}
      <div className="bg-[#0B1527] border border-[#0B1527] rounded-2xl p-4 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="hidden">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 animate-pulse shadow-[0_0_8px_rgba(251,191,36,0.6)]" />
              <span className="text-xs md:text-sm font-black text-white tracking-tight uppercase">
                DSP Request to RHB
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-black bg-amber-400 text-slate-900">
                {rows.length} Regions
              </span>
            </div>
            <div>
              <div className="hidden text-[10px] font-bold text-slate-400 uppercase tracking-widest flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-400/30 font-black">
                  MOH DSP Management • DSP Request to RHB
                </span>
                <span>MOH PMD Directorate | Regional Health Bureaus</span>
                <span className="text-emerald-400 font-mono font-bold">• All 15 Ethiopian Regions Active</span>
              </div>
              <div className="hidden text-xs font-semibold text-slate-200 mt-0.5">
                Official Quota Breakdown Matrix Template (DSP Request to RHB — Isolated MOH Tier)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Upload Official Covering Letter Button */}
            <input 
              type="file" 
              ref={letterInputRef}
              id="rhb-breakdown-letter-upload" 
              className="hidden" 
              accept=".pdf,.doc,.docx,image/*" 
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setUploadedLetter(file);
                if (file) {
                  showToast(`✓ Official Request Letter attached: ${file.name}`);
                }
              }}
            />
            <button
              type="button"
              onClick={() => letterInputRef.current?.click()}
              className="hidden"
              title="Upload signed Official Breakdown Request Letter (PDF / DOC)"
            >
              <Paperclip className="w-3.5 h-3.5 text-amber-400" />
              <span>{uploadedLetter ? 'Letter Attached' : 'Upload Letter'}</span>
            </button>

            {/* Send via Email Button */}
            <button
              type="button"
              onClick={() => setIsEmailModalOpen(true)}
              className="hidden"
              title="Send DSP Breakdown Request via email to RHBs"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Send via Email</span>
            </button>

            {/* Send via WhatsApp Button */}
            <button
              type="button"
              onClick={() => setIsWhatsAppModalOpen(true)}
              className="hidden"
              title="Send DSP Breakdown Request via WhatsApp"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Send via WhatsApp</span>
            </button>

            {/* Import Equipment Items / Columns Button */}
            <button
              type="button"
              onClick={() => setIsImportItemsModalOpen(true)}
              className="hidden"
              title="Import equipment items from received payload or stock as matrix columns"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              <span>Import Columns ({columns.length})</span>
            </button>

            {onOpenSavedDrafts && (
              <button
                type="button"
                onClick={onOpenSavedDrafts}
                className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border border-amber-200 shadow-2xs"
              >
                <Archive className="w-3.5 h-3.5 text-amber-600" />
                <span>Saved Drafts</span>
                {savedDraftsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold leading-none">
                    {savedDraftsCount}
                  </span>
                )}
              </button>
            )}

            {/* Download Excel */}
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border border-white/20"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>

            {/* View Received EPSS Dossier Reference Button */}
            <button
              type="button"
              onClick={() => setIsEpssDossierModalOpen(true)}
              className="hidden"
              title="View the original 10-column allocation dossier received from EPSS HO"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Show EPSS Dossier</span>
            </button>

            {/* View Full Columns Confirmation Preview */}
            <button
              type="button"
              onClick={() => setIsTransmitModalOpen(true)}
              className="hidden"
              title="View full columns data and regional allocations for confirmation before submitting to RHBs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Confirm What I Send</span>
            </button>

            {/* Submit to RHBs with Security Verification */}
            <button
              type="button"
              onClick={() => setIsTransmitModalOpen(true)}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black flex items-center gap-1.5 transition cursor-pointer border-b-4 border-amber-700 shadow-[0_4px_0_rgb(180,83,9)] active:border-b-0 active:translate-y-[4px]"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="uppercase">Submit to RHBs</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFullScreen(prev => !prev)}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              title={isFullScreen ? 'Exit full screen' : 'Expand full screen'}
            >
              {isFullScreen ? <Minimize2 className="w-4 h-4 text-amber-300" /> : <Maximize2 className="w-4 h-4 text-white" />}
              <span>{isFullScreen ? 'Exit Full' : 'Expand'}</span>
            </button>
          </div>
        </div>

        {/* Attached Letter Status Card */}
        {uploadedLetter && (
          <div className="flex items-center justify-between px-3.5 py-2 bg-amber-50/90 border border-amber-300 rounded-xl text-xs mt-2 shadow-2xs">
            <div className="flex items-center gap-2 text-amber-950 font-medium">
              <FileText className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Official Request Letter Attached:</span>
              <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-amber-200">{uploadedLetter.name}</span>
              <span className="text-[10px] text-amber-800 font-bold">({(uploadedLetter.size / 1024).toFixed(1)} KB)</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setUploadedLetter(null);
                if (letterInputRef.current) letterInputRef.current.value = '';
                showToast('Official Request Letter removed');
              }}
              className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2 py-1 rounded-lg font-bold flex items-center gap-1 text-[11px] transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
        )}
      </div>

      {/* SENT DOSSIERS TO RHB (2.2) ARCHIVE & DETAIL VIEWER */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => setShowSentDossiersSection((prev) => !prev)}
          className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer text-left"
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <FolderArchive className="w-4 h-4 text-cyan-600 shrink-0" />
            <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Sent Dossiers to RHB
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-cyan-100 text-cyan-900 border border-cyan-200">
              {sentRhbDossiers.length} {sentRhbDossiers.length === 1 ? 'Dossier' : 'Dossiers'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-500 shrink-0 font-bold ml-2">
            <span>{showSentDossiersSection ? 'Hide Sent Dossiers' : 'Show Sent Dossiers'}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showSentDossiersSection ? 'rotate-180' : ''}`} />
          </div>
        </button>

        {showSentDossiersSection && (
          <div className="p-4 border-t border-slate-200 space-y-4">
            {sentRhbDossiers.length === 0 ? (
              <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-1.5">
                <FileText className="w-6 h-6 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-700">No breakdown dossiers sent to RHBs yet.</p>
                <p className="text-[11px] text-slate-500">
                  Prepare your regional breakdown matrix below and click <strong className="text-slate-700">Submit to RHBs</strong> to archive what you send here.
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
                      {sentRhbDossiers.map((dossier, idx) => {
                        const isSelected = activeSentDossier?.id === dossier.id;
                        const dspInfo = getDossierDisplayInfo(dossier, idx);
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
                              {(() => {
                                const statusDef = getDspStatusDefinition(dossier.status, dossier.subStage, dossier.stage);
                                return (
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusDef.badgeClasses}`} title={statusDef.description}>
                                    {statusDef.label}
                                  </span>
                                );
                              })()}
                            </td>
                            <td className="py-2 px-3 border border-slate-900" onClick={(e) => e.stopPropagation()}>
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
                                  title="Download Dossier Excel (.xlsx)"
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadSentDossierSummaryOrLetter(dossier)}
                                  className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 cursor-pointer"
                                  title={dossier.pdfFile?.name ? `Download Letter / Summary (${dossier.pdfFile.name})` : 'Download Dossier Summary'}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteSentId === dossier.id ? (
                                  <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-300 rounded px-1 py-0.5">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteSentDossier(dossier)}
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
                                    title="Remove Sent Dossier"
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
                    {/* Active Sent Dossier Header */}
                    <div className="bg-slate-900 text-white p-4 flex flex-col lg:flex-row lg:items-center justify-end gap-3">
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {onSelectSubTab && (
                          <button
                            type="button"
                            onClick={() => {
                              if (onSelectRecordForBreakdown) {
                                onSelectRecordForBreakdown(activeSentDossier);
                              }
                              onSelectSubTab('dsp-rhb-3-1');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm transition active:scale-95"
                            title="Open this breakdown inside Breakdown Received from MOH"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                            <span>Proceed to Breakdown Received from MOH</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadSentDossierSummaryOrLetter(activeSentDossier)}
                          className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{activeSentDossier.pdfFile?.name ? 'Letter / Summary' : 'Summary'}</span>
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
                          onClick={() => window.print()}
                          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer border border-slate-700"
                          title="Print Sent Dossier"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* KPI & Search Strip */}
                    <div className="bg-slate-50 border-b border-slate-200 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-mono">
                          {activeSentStats.regionsCount} {activeSentStats.regionsCount === 1 ? 'Region' : 'Regions'}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-mono">
                          {activeSentStats.materialsCount} Materials
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-cyan-800 font-mono">
                          {formatNumber(activeSentStats.totalUnits)} Units
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-emerald-700 font-mono">
                          {formatCurrency(activeSentStats.valuation)}
                        </span>
                        {activeSentDossier.pdfFile?.name && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                            <Paperclip className="w-3.5 h-3.5 text-amber-600" />
                            <span>{activeSentDossier.pdfFile.name}</span>
                          </span>
                        )}
                      </div>

                      {activeSentMatrix.rows.length > 0 && (
                        <div className="relative w-full md:w-72">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={sentDossierSearchQuery}
                            onChange={(e) => setSentDossierSearchQuery(e.target.value)}
                            placeholder="Search regions or budget source..."
                            className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                      )}
                    </div>

                    {/* Exact Transmitted Regional Quota Matrix Table */}
                    <div className="overflow-x-auto bg-white">
                      {activeSentMatrix.rows.length > 0 && activeSentMatrix.columns.length > 0 ? (
                        <table className="w-full border-collapse text-xs select-text">
                          <thead>
                            <tr className="bg-orange-100 border-b border-slate-300 text-slate-900 font-bold">
                              <th className="py-2 px-3 text-center border-r border-slate-300 w-12">S/N</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[100px] italic">Date</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[160px]">Region</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[120px] bg-orange-400 text-white uppercase">Budget Source</th>
                              {activeSentMatrix.columns.map((col) => (
                                <th key={`sent-h1-${col.id}`} className="py-1.5 px-2 text-center border-r border-slate-300 min-w-[160px] bg-orange-100 font-bold leading-tight">
                                  {col.description}
                                </th>
                              ))}
                              <th className="py-2 px-3 text-center bg-yellow-200 text-slate-950 font-black w-24">Row Total</th>
                            </tr>
                            <tr className="bg-white border-b-2 border-slate-900 text-slate-700 font-mono text-[10px]">
                              <th className="border-r border-slate-200"></th>
                              <th className="border-r border-slate-200"></th>
                              <th className="border-r border-slate-200 font-sans text-[10px] text-slate-500 px-3 text-left font-bold uppercase">Regional Breakdown</th>
                              <th className="border-r border-slate-200 font-sans text-[10px] text-indigo-700 px-3 text-left font-bold">Funding</th>
                              {activeSentMatrix.columns.map((col) => (
                                <th key={`sent-h2-${col.id}`} className="py-1 px-2 text-center border-r border-slate-300 font-bold text-slate-900">
                                  {col.materialCode}
                                </th>
                              ))}
                              <th className="bg-yellow-100 text-center text-[10px] font-bold text-slate-800">Units</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredActiveSentMatrixRows.length === 0 ? (
                              <tr>
                                <td colSpan={activeSentMatrix.columns.length + 5} className="py-8 text-center text-slate-500 font-bold">
                                  No matching regions found inside this sent dossier.
                                </td>
                              </tr>
                            ) : (
                              filteredActiveSentMatrixRows.map((row, idx) => {
                                const rowSum = activeSentMatrix.columns.reduce(
                                  (sum, col) => sum + (Number(row.quantities[col.id] ?? row.quantities[col.materialCode]) || 0),
                                  0
                                );
                                return (
                                  <tr key={row.id || idx} className="border-b border-slate-200 hover:bg-cyan-50/40">
                                    <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-600">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-mono text-slate-700 whitespace-nowrap">
                                      {row.date}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-900">
                                      {row.region}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-bold text-indigo-700 bg-blue-50/40 uppercase">
                                      {row.budgetSource || '-'}
                                    </td>
                                    {activeSentMatrix.columns.map((col) => {
                                      const val = Number(row.quantities[col.id] ?? row.quantities[col.materialCode]) || 0;
                                      return (
                                        <td
                                          key={`sent-cell-${row.id}-${col.id}`}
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
                          {filteredActiveSentMatrixRows.length > 0 && (
                            <tfoot>
                              <tr className="bg-slate-900 text-white font-black text-xs">
                                <td colSpan={4} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-400 font-mono">
                                  Total Quota Sent ({filteredActiveSentMatrixRows.length} Regions):
                                </td>
                                {activeSentMatrix.columns.map((col) => (
                                  <td key={`sent-tot-${col.id}`} className="py-2.5 px-2 text-center border-r border-slate-700 font-mono text-cyan-300">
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
                              <th className="py-2 px-3 text-right border-r border-black">Qty</th>
                              <th className="py-2 px-3 text-center border-r border-black">Budget Source</th>
                              <th className="py-2 px-3 text-right">Total Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(activeSentDossier.itemsIncluded || []).length === 0 ? (
                              <tr>
                                <td colSpan={6} className="py-8 text-center text-slate-500 font-bold">
                                  No regional matrix rows or line items recorded inside this dossier.
                                </td>
                              </tr>
                            ) : (
                              (activeSentDossier.itemsIncluded || []).map((it: any, idx: number) => (
                                <tr key={`sent-fb-${idx}`} className="border-b border-slate-200 hover:bg-amber-50/40">
                                  <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-600">{idx + 1}</td>
                                  <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-indigo-900">{it.material}</td>
                                  <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-900">{it.description || it.materialDescription}</td>
                                  <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-cyan-800">{formatNumber(Number(it.quantity ?? it.qty) || 0)}</td>
                                  <td className="py-2 px-3 border-r border-slate-200 text-center font-bold">{it.budgetSource || '-'}</td>
                                  <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">{formatCurrency(Number(it.totalAmount) || 0)}</td>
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

      {/* Breakdown Request Source Data Selector Card */}
      <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500 text-slate-950 shrink-0 shadow-xs">
            <FileText className="w-5 h-5" />
          </div>
          <div className="hidden">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black text-slate-900 uppercase tracking-wide">
                BREAKDOWN REQUEST SOURCE DATA
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setIsImportItemsModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-amber-300 text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>Manage Equipment Columns ({columns.length})</span>
          </button>
        </div>
      </div>

      {/* Matrix Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-2.5 shadow-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Regions or Budget Sources..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-amber-500 font-medium"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Add Region Dropdown */}
          <div className="flex items-center gap-1.5">
            <select
              value={selectedNewRegion}
              onChange={(e) => setSelectedNewRegion(e.target.value)}
              className="py-1.5 px-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="">-- Select HF Region --</option>
              {availableHfRegions.map(reg => (
                <option key={reg} value={reg}>{reg}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleAddSelectedRegionRow(selectedNewRegion)}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs"
              title="Add row for selected HF region"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Region</span>
            </button>
          </div>

          {/* Add All HF Regions One-Click Button */}
          <button
            type="button"
            onClick={handleAddAll15EthiopianRegions}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            title="Populate all Health Facility Master List regions in the table automatically"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Add All HF Regions ({availableHfRegions.length})</span>
          </button>
        </div>
      </div>

      {/* EPSS Received Over-Allocation Alarm Banner */}
      {overAllocatedColumns.length > 0 && (
        <div className="bg-gradient-to-r from-rose-900 via-rose-950 to-red-900 border-2 border-rose-400 rounded-2xl p-4 text-white shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-rose-600 text-white rounded-xl shadow-lg shrink-0 border border-rose-400 animate-bounce">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-sm uppercase tracking-wider text-rose-100">
                  🚨 ALARM: Filled Quantity Exceeds EPSS Received Quantity!
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white font-mono border border-rose-300">
                  {overAllocatedColumns.length} Item(s) Over Limit
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {overAllocatedColumns.map(({ col, total, receivedQty, excess }) => (
                  <span
                    key={`alarm-${col.id}`}
                    className="px-2.5 py-1 rounded-lg bg-rose-950/90 border border-rose-400 text-[11px] font-mono text-rose-100 font-bold shadow-sm"
                  >
                    ⚠️ {col.description} ({col.materialCode}):{' '}
                    <strong className="text-white">{formatNumber(total)} filled</strong> / {formatNumber(receivedQty)} EPSS Received (
                    <span className="text-amber-300 font-black">+{formatNumber(excess)} OVER</span>)
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAutoTrimToEpssReceived}
              className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider transition cursor-pointer shadow-lg flex items-center gap-1.5 border border-amber-300"
              title="Automatically scale down regional quantities to fit exact EPSS Received limits"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-Rebalance</span>
            </button>
            <button
              type="button"
              onClick={() => setAudioAlarmEnabled(!audioAlarmEnabled)}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 border ${
                audioAlarmEnabled
                  ? 'bg-rose-800/80 hover:bg-rose-800 text-rose-100 border-rose-500'
                  : 'bg-slate-800 text-slate-300 border-slate-600'
              }`}
              title={audioAlarmEnabled ? 'Audio Alarm ON (Click to Mute)' : 'Audio Alarm Muted (Click to Enable)'}
            >
              {audioAlarmEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>{audioAlarmEnabled ? 'Alarm Sound ON' : 'Muted'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Live EPSS Received Quantity & Active Entry Reference Bar */}
      {columns.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white flex flex-wrap items-center justify-between gap-2 shadow-sm">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 font-black uppercase tracking-wider">
              EPSS Received Reference
            </span>
            {focusedCell ? (() => {
              const fRow = rows.find(r => r.id === focusedCell.rowId);
              const fCol = columns.find(c => c.id === focusedCell.colId);
              if (!fCol) return null;
              const epssQty = getEpssReceivedQty(fCol);
              const filled = totals[fCol.id] || 0;
              const isOver = epssQty !== null && filled > epssQty;
              const rem = epssQty !== null ? epssQty - filled : null;
              return (
                <div className={`flex flex-wrap items-center gap-2 px-2.5 py-1 rounded-lg border font-mono ${
                  isOver
                    ? 'bg-rose-950/90 border-rose-400 text-rose-100'
                    : 'bg-slate-800 border-cyan-500/40 text-slate-100'
                }`}>
                  <span className="font-sans font-bold text-amber-300">{fRow?.region || 'Region'}:</span>
                  <span className="font-bold">{fCol.description}</span>
                  <span>|</span>
                  <span>
                    EPSS Received:{' '}
                    <strong className="text-cyan-300">{epssQty !== null ? formatNumber(epssQty) : 'N/A'}</strong>
                  </span>
                  <span>|</span>
                  <span>
                    Total Filled:{' '}
                    <strong className={isOver ? 'text-rose-300 font-black' : 'text-white'}>{formatNumber(filled)}</strong>
                  </span>
                  {rem !== null && (
                    <>
                      <span>|</span>
                      <span className={isOver ? 'text-amber-300 font-black' : rem === 0 ? 'text-emerald-300 font-black' : 'text-emerald-300'}>
                        {isOver ? `🚨 OVER BY +${formatNumber(filled - epssQty!)}` : rem === 0 ? '✓ Exact Match (0 left)' : `Remaining: ${formatNumber(rem)}`}
                      </span>
                    </>
                  )}
                </div>
              );
            })() : (
              <div className="flex flex-wrap items-center gap-1.5">
                {columns.map(col => {
                  const epssQty = getEpssReceivedQty(col);
                  const filled = totals[col.id] || 0;
                  const isOver = epssQty !== null && filled > epssQty;
                  return (
                    <span
                      key={`bar-${col.id}`}
                      className={`px-2 py-0.5 rounded border font-mono text-[10px] ${
                        isOver
                          ? 'bg-rose-950 border-rose-400 text-rose-200 font-black'
                          : epssQty !== null && filled === epssQty && epssQty > 0
                            ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-200 font-bold'
                            : 'bg-slate-800 border-slate-700 text-slate-200'
                      }`}
                    >
                      {col.materialCode || col.description}:{' '}
                      <strong className="text-cyan-300">EPSS {epssQty !== null ? formatNumber(epssQty) : '—'}</strong>
                      {' / '}
                      <span>Filled {formatNumber(filled)}</span>
                      {isOver && epssQty !== null ? ` (🚨 +${formatNumber(filled - epssQty)})` : ''}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setAudioAlarmEnabled(!audioAlarmEnabled)}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer flex items-center gap-1 border shrink-0 ${
              audioAlarmEnabled
                ? 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-slate-700'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
            title={audioAlarmEnabled ? 'Audio Alarm Active (Click to Mute)' : 'Audio Alarm Muted (Click to Enable)'}
          >
            {audioAlarmEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{audioAlarmEnabled ? 'Alarm ON' : 'Muted'}</span>
          </button>
        </div>
      )}

      {/* The Horizontal Matrix Template Table */}
      <div className={`bg-white border-2 rounded-xl overflow-hidden shadow-md ${overAllocatedColumns.length > 0 ? 'border-rose-600' : 'border-slate-900'}`}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs select-text">
            <thead>
              {/* Header 1: Material Descriptions */}
              <tr className="bg-orange-100 border-b border-slate-300 text-slate-900 font-bold">
                <th className="py-2.5 px-3 text-left border-r border-slate-300 min-w-[50px]">S/N</th>
                <th className="py-2.5 px-3 text-left border-r border-slate-300 min-w-[100px] italic">Date</th>
                <th className="py-2.5 px-3 text-left border-r border-slate-300 min-w-[180px]">
                  Region (Ethiopian Regions List)
                </th>
                <th className="py-2.5 px-3 text-left border-r border-slate-300 min-w-[120px] bg-orange-400 text-white uppercase">
                  Budget Source
                </th>
                {columns.map(col => {
                  const epssQty = getEpssReceivedQty(col);
                  const filled = totals[col.id] || 0;
                  const isOver = epssQty !== null && filled > epssQty;
                  const isExactMatch = epssQty !== null && filled === epssQty && epssQty > 0;
                  return (
                    <th
                      key={col.id}
                      className={`py-1.5 px-2 text-left border-r border-slate-300 min-w-[195px] font-medium leading-tight align-bottom relative group transition-colors ${
                        isOver ? 'bg-rose-200 text-rose-950 border-rose-400' : 'bg-orange-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold ${
                            isOver
                              ? 'bg-rose-600 text-white font-black animate-pulse'
                              : isExactMatch
                                ? 'bg-emerald-600 text-white font-bold'
                                : epssQty !== null
                                  ? 'bg-cyan-900 text-cyan-100 font-bold'
                                  : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {isOver && epssQty !== null
                            ? `🚨 OVER (+${formatNumber(filled - epssQty)})`
                            : epssQty !== null
                              ? `EPSS Recv: ${formatNumber(epssQty)}`
                              : 'EPSS Recv: —'}
                        </span>
                        <span className={`text-[10px] font-mono font-black ${isOver ? 'text-rose-900' : 'text-slate-700'}`}>
                          {epssQty !== null ? `${formatNumber(filled)} / ${formatNumber(epssQty)}` : formatNumber(filled)}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-1">
                        <span className="font-bold">{col.description}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveColumn(col.id)}
                          className="p-0.5 rounded text-rose-600 hover:bg-rose-100 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                          title="Remove Column"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </th>
                  );
                })}
                <th className="py-2.5 px-2 text-center w-12 bg-slate-100">Action</th>
              </tr>
              {/* Header 2: Material Codes */}
              <tr className="bg-white border-b border-slate-400 text-slate-600 font-mono text-[10px]">
                <th className="border-r border-slate-200"></th>
                <th className="border-r border-slate-200"></th>
                <th className="border-r border-slate-200 font-sans text-[10px] text-slate-400 px-2 text-left font-bold uppercase">
                  {availableHfRegions.length} HF Regions
                </th>
                <th className="border-r border-slate-200 font-sans text-[10px] text-indigo-700 px-2 text-left font-bold">
                  Funding
                </th>
                {columns.map(col => {
                  const epssQty = getEpssReceivedQty(col);
                  const filled = totals[col.id] || 0;
                  const isOver = epssQty !== null && filled > epssQty;
                  const rem = epssQty !== null ? epssQty - filled : null;
                  return (
                    <th key={`${col.id}-code`} className={`py-1 px-2 text-left border-r border-slate-300 font-bold ${isOver ? 'bg-rose-50 text-rose-900' : 'text-slate-900'}`}>
                      <div className="flex items-center justify-between gap-1">
                        <span>{col.materialCode}</span>
                        {rem !== null && (
                          <span className={`text-[9px] font-mono px-1 py-0.5 rounded ${
                            isOver
                              ? 'bg-rose-100 text-rose-800 font-black'
                              : rem === 0
                                ? 'bg-emerald-100 text-emerald-800 font-bold'
                                : 'bg-slate-100 text-slate-600 font-semibold'
                          }`}>
                            {isOver ? `Over +${formatNumber(filled - epssQty!)}` : `Rem: ${formatNumber(rem)}`}
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
                <th className="bg-slate-50"></th>
              </tr>
            </thead>
            <tbody className="bg-blue-50/20">
              {columns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 text-center bg-white">
                    <div className="flex flex-col items-center gap-3 max-w-lg mx-auto">
                      <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200">
                        <Package className="w-6 h-6" />
                      </div>
                      <span className="text-sm font-black text-slate-900 uppercase tracking-wide">
                        Awaiting Transmitted Equipment Columns from EPSS
                      </span>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => onSelectSubTab?.(isMohScoped ? 'dsp-moh-2-1' : 'dsp-mgmt')}
                          className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{isMohScoped ? 'Go to DSP Received from EPSS' : 'Go to DSP Request to MOH'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsImportItemsModalOpen(true)}
                          className="px-3.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <PackagePlus className="w-3.5 h-3.5" />
                          <span>Import Equipment Columns</span>
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + 5} className="py-10 text-center font-bold text-slate-600">
                    No region rows added yet. Click &quot;Add All HF Regions&quot; or select a region above.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id} className="border-b border-slate-200 hover:bg-white transition-colors group">
                    {/* S/N */}
                    <td className="py-2 px-3 border-r border-slate-200 text-center font-mono text-slate-500 font-bold">
                      {row.sn}
                    </td>

                    {/* Date */}
                    <td className="py-2 px-3 border-r border-slate-200 font-mono text-[11px]">
                      <input 
                        type="date" 
                        value={row.date} 
                        onChange={(e) => setRows(prev => prev.map(r => r.id === row.id ? { ...r, date: e.target.value } : r))}
                        className="w-full bg-transparent border-none p-0 focus:ring-0 text-[11px]"
                      />
                    </td>

                    {/* Region Selector (Full Ethiopian Regions Dropdown) */}
                    <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-900">
                      <select
                        value={row.region}
                        onChange={(e) => setRows(prev => prev.map(r => r.id === row.id ? { ...r, region: e.target.value } : r))}
                        className="w-full bg-transparent border-none p-0 focus:ring-0 font-bold text-xs text-slate-900 cursor-pointer"
                      >
                        <option value="">-- Select HF Region --</option>
                        {availableHfRegions.map(reg => (
                          <option key={reg} value={reg}>{reg}</option>
                        ))}
                      </select>
                    </td>

                    {/* Budget Source */}
                    <td className="py-2 px-3 border-r border-slate-200 bg-blue-50/80 font-black text-indigo-700">
                      <input 
                        type="text" 
                        value={row.budgetSource} 
                        onChange={(e) => setRows(prev => prev.map(r => r.id === row.id ? { ...r, budgetSource: e.target.value } : r))}
                        className="w-full bg-transparent border-none p-0 focus:ring-0 text-xs font-black text-indigo-700 uppercase"
                      />
                    </td>

                    {/* Quantities per Material Column */}
                    {columns.map(col => {
                      const cellQty = Number(row.quantities[col.id]) || 0;
                      const epssQty = getEpssReceivedQty(col);
                      const filled = totals[col.id] || 0;
                      const isColOver = epssQty !== null && filled > epssQty;
                      const isCellFocused = focusedCell?.rowId === row.id && focusedCell?.colId === col.id;
                      const rem = epssQty !== null ? epssQty - filled : null;
                      return (
                        <td
                          key={col.id}
                          className={`py-1.5 px-2 border-r border-slate-200 text-center transition-colors ${
                            isColOver && cellQty > 0
                              ? 'bg-rose-100 border-rose-400'
                              : isColOver
                                ? 'bg-rose-50/50'
                                : isCellFocused
                                  ? 'bg-cyan-50/70'
                                  : ''
                          }`}
                          title={
                            epssQty !== null
                              ? `EPSS Received: ${formatNumber(epssQty)} | Filled Total: ${formatNumber(filled)}${
                                  isColOver ? ` | OVER BY +${formatNumber(filled - epssQty)}` : ` | Remaining: ${formatNumber(epssQty - filled)}`
                                }`
                              : undefined
                          }
                        >
                          <input
                            type="number"
                            min="0"
                            value={row.quantities[col.id] ?? 0}
                            onFocus={() => setFocusedCell({ rowId: row.id, colId: col.id })}
                            onBlur={() =>
                              setFocusedCell(prev =>
                                prev?.rowId === row.id && prev?.colId === col.id ? null : prev
                              )
                            }
                            onChange={(e) => handleUpdateQuantity(row.id, col.id, parseInt(e.target.value, 10) || 0)}
                            className={`w-full rounded border px-1.5 py-0.5 focus:outline-none text-center font-mono text-xs transition-colors ${
                              isColOver && cellQty > 0
                                ? 'bg-rose-50 border-rose-500 text-rose-950 font-black focus:ring-2 focus:ring-rose-400'
                                : isCellFocused
                                  ? 'bg-white border-cyan-500 text-slate-900 font-bold focus:ring-2 focus:ring-cyan-400/30'
                                  : 'bg-transparent border-transparent hover:border-slate-300 text-slate-900 font-bold'
                            }`}
                          />
                          {(isCellFocused || (isColOver && cellQty > 0)) && epssQty !== null && (
                            <div
                              className={`mt-0.5 text-[9px] font-mono leading-tight ${
                                isColOver ? 'text-rose-700 font-black' : 'text-cyan-800 font-bold'
                              }`}
                            >
                              {isColOver
                                ? `🚨 EPSS Recv: ${formatNumber(epssQty)} (+${formatNumber(filled - epssQty)} over)`
                                : `EPSS Recv: ${formatNumber(epssQty)} • Left: ${formatNumber(rem ?? 0)}`}
                            </div>
                          )}
                        </td>
                      );
                    })}

                    {/* Actions */}
                    <td className="py-2 px-2 text-center bg-slate-50">
                      <button 
                        type="button"
                        onClick={() => handleRemoveRow(row.id)}
                        className="p-1 text-slate-300 hover:text-rose-600 transition-colors cursor-pointer opacity-70 group-hover:opacity-100"
                        title="Remove Region Row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}

              {/* Total Row Footer */}
              <tr className="bg-slate-900 text-white font-black text-[11px]">
                <td colSpan={4} className="py-2.5 px-4 text-right uppercase tracking-widest text-amber-400 font-mono">
                  Total Regional Allocation Quota ({rows.length} Regions):
                </td>
                {columns.map(col => {
                  const epssQty = getEpssReceivedQty(col);
                  const filled = totals[col.id] || 0;
                  const isOver = epssQty !== null && filled > epssQty;
                  const isMatch = epssQty !== null && filled === epssQty && epssQty > 0;
                  return (
                    <td
                      key={`${col.id}-total`}
                      className={`py-2 px-2 text-center border-r border-slate-700 font-mono font-black ${
                        isOver ? 'bg-rose-950 text-rose-300' : 'text-cyan-300'
                      }`}
                    >
                      <div className="text-xs">{formatNumber(filled)}</div>
                      {epssQty !== null && (
                        <div
                          className={`text-[9px] mt-0.5 ${
                            isOver
                              ? 'text-amber-300 font-black animate-pulse'
                              : isMatch
                                ? 'text-emerald-400 font-bold'
                                : 'text-slate-400 font-semibold'
                          }`}
                        >
                          {isOver
                            ? `🚨 OVER +${formatNumber(filled - epssQty)} (EPSS: ${formatNumber(epssQty)})`
                            : isMatch
                              ? `✓ Matches EPSS (${formatNumber(epssQty)})`
                              : `EPSS Recv: ${formatNumber(epssQty)}`}
                        </div>
                      )}
                    </td>
                  );
                })}
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Instructions */}
      <div className="hidden">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            This breakdown template maps medical devices across all <strong className="text-slate-900">15 Ethiopian Regions</strong>. All equipment columns are strictly derived from verified DSP payload transmitted from EPSS to MOH.
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsEmailModalOpen(true)}
            className="px-2.5 py-1 bg-white hover:bg-slate-200 text-indigo-700 border border-indigo-200 rounded-lg font-bold transition cursor-pointer text-[11px] flex items-center gap-1"
          >
            <Mail className="w-3 h-3" />
            <span>Email RHBs</span>
          </button>
          <button
            type="button"
            onClick={() => setIsWhatsAppModalOpen(true)}
            className="px-2.5 py-1 bg-white hover:bg-slate-200 text-emerald-700 border border-emerald-200 rounded-lg font-bold transition cursor-pointer text-[11px] flex items-center gap-1"
          >
            <MessageCircle className="w-3 h-3" />
            <span>WhatsApp</span>
          </button>
        </div>
      </div>

      {isImportItemsModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-scale-in">
            <div className="p-6 pb-4 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-2xl bg-cyan-50 text-cyan-600 border border-cyan-100 shadow-sm">
                  <PackagePlus className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight leading-none">Import Equipment Items into Matrix Columns</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsImportItemsModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="px-6 py-4 space-y-4">
              {/* Tab & Controls - STRICTLY Transmitted DSP Payload from EPSS to MOH */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="px-6 py-2 rounded-full text-xs font-black transition-all bg-[#0096B1] text-white shadow-md shadow-cyan-500/20 cursor-default"
                  >
                    Transmitted DSP Payload ({availableReceivedItems.length})
                  </button>
                </div>

                {/* Search & Selection Helpers */}
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search material code or description..."
                      value={importSearchQuery}
                      onChange={(e) => setImportSearchQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-cyan-500 w-64 shadow-2xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedImportItemIds.length === filteredAvailableReceivedItems.length) {
                        setSelectedImportItemIds([]);
                      } else {
                        setSelectedImportItemIds(filteredAvailableReceivedItems.map(i => i.id));
                      }
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer border border-slate-200"
                  >
                    {selectedImportItemIds.length === filteredAvailableReceivedItems.length && filteredAvailableReceivedItems.length > 0
                      ? 'Deselect All'
                      : `Select All (${filteredAvailableReceivedItems.length})`}
                  </button>
                  {selectedImportItemIds.length > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-cyan-50 text-cyan-800 text-[11px] font-black border border-cyan-200">
                      {selectedImportItemIds.length} Selected
                    </span>
                  )}
                </div>
              </div>

              {/* Table of Transmitted Items */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="max-h-[380px] overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#EDF2F7] text-[11px] font-black text-slate-600 uppercase sticky top-0 z-10 border-b border-slate-200">
                      <tr>
                        <th className="py-4 px-4 w-12 text-center">
                          <input
                            type="checkbox"
                            checked={
                              filteredAvailableReceivedItems.length > 0 &&
                              selectedImportItemIds.length === filteredAvailableReceivedItems.length
                            }
                            onChange={(e) => {
                              if (e.target.checked) setSelectedImportItemIds(filteredAvailableReceivedItems.map(l => l.id));
                              else setSelectedImportItemIds([]);
                            }}
                            className="w-4 h-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 transition-all cursor-pointer"
                          />
                        </th>
                        <th className="py-4 px-4">Material Code</th>
                        <th className="py-4 px-4">Description</th>
                        <th className="py-4 px-4 text-right">Available Qty</th>
                        <th className="py-4 px-6 text-right">Source Reference</th>
                        <th className="py-4 px-4 text-center w-16">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredAvailableReceivedItems.map((item) => {
                        const isSelected = selectedImportItemIds.includes(item.id);
                        return (
                          <tr 
                            key={item.id} 
                            onClick={() => {
                              setSelectedImportItemIds(prev => 
                                prev.includes(item.id) ? prev.filter(x => x !== item.id) : [...prev, item.id]
                              );
                            }}
                            className={`hover:bg-cyan-50/30 cursor-pointer transition-all ${isSelected ? 'bg-cyan-50/60' : ''}`}
                          >
                            <td className="py-4 px-4 text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}}
                                className="w-4 h-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 transition-all cursor-pointer"
                              />
                            </td>
                            <td className="py-4 px-4 font-mono font-black text-indigo-900 tracking-tighter">{item.materialCode}</td>
                            <td className="py-4 px-4 font-bold text-slate-700 leading-tight">{item.description}</td>
                            <td className="py-4 px-4 text-right font-mono font-black text-cyan-700 text-sm">{formatNumber(item.qty)}</td>
                            <td className="py-4 px-6 text-right text-slate-400 font-mono text-[10px] leading-tight">
                              <span className="opacity-60">Ref:</span> <span className="font-bold text-slate-500">{item.source.replace('Ref: ', '')}</span>
                            </td>
                            <td className="py-4 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleDeleteItemFromModalList(item.id, item.materialCode)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                title="Delete from list"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredAvailableReceivedItems.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-12 text-center">
                            {availableReceivedItems.length === 0 && exactTransmittedItems.length > 0 ? (
                              <div className="flex flex-col items-center gap-3 py-4">
                                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shadow-sm">
                                  <CheckCircle2 className="w-6 h-6" />
                                </div>
                                <span className="text-sm font-black text-slate-900 uppercase tracking-wide">
                                  All Transmitted Items Imported ({exactTransmittedItems.length})
                                </span>
                                <div className="flex items-center gap-2 pt-2">
                                  <button
                                    type="button"
                                    onClick={() => setIsImportItemsModalOpen(false)}
                                    className="px-5 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
                                  >
                                    View Regional Matrix ({columns.length} Columns)
                                  </button>
                                  {deletedItemIds.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={handleRestoreDeletedItems}
                                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer border border-slate-200"
                                    >
                                      Restore Deleted Items ({deletedItemIds.length})
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : availableReceivedItems.length === 0 ? (
                              <div className="flex flex-col items-center gap-3">
                                <Package className="w-10 h-10 text-slate-200" />
                                <span className="text-sm font-black text-slate-400 uppercase tracking-widest">
                                  No Transmitted DSP Items Received from EPSS Yet
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center gap-3">
                                <Package className="w-10 h-10 text-slate-200" />
                                <span className="text-sm font-black text-slate-400 uppercase tracking-widest">
                                  No items match search filter
                                </span>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-8 py-5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <div className="text-xs text-slate-500 font-medium">
                {selectedImportItemIds.length > 0 ? (
                  <span>Selected <strong className="text-cyan-700 font-bold">{selectedImportItemIds.length}</strong> of {availableReceivedItems.length} un-imported transmitted items</span>
                ) : availableReceivedItems.length > 0 ? (
                  <span>Click Apply to import all <strong className="text-slate-800 font-bold">{availableReceivedItems.length}</strong> transmitted equipment items (imported items will be deleted from this list)</span>
                ) : (
                  <span className="text-emerald-700 font-bold flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> All transmitted equipment items have been imported into matrix columns</span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsImportItemsModalOpen(false)}
                  className="px-6 py-2.5 bg-white hover:bg-slate-100 text-slate-600 rounded-xl font-black transition-all cursor-pointer text-xs uppercase tracking-widest border border-slate-200 shadow-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={availableReceivedItems.length === 0}
                  onClick={handleApplyImportedItems}
                  className={`px-8 py-2.5 rounded-xl font-black transition-all text-xs flex items-center gap-2 uppercase tracking-widest ${
                    availableReceivedItems.length > 0
                      ? 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-lg shadow-cyan-200 cursor-pointer active:scale-95'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>
                    Apply Equipment Columns ({selectedImportItemIds.length > 0 ? selectedImportItemIds.length : availableReceivedItems.length})
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: SEND VIA EMAIL */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 shadow-2xl border border-slate-200 space-y-4 animate-scale-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-700">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Send DSP Breakdown Request via Email</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEmailModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">To (Official RHB Logistics Email)</label>
                  <input
                    type="email"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">CC (MOH & EPSS Directorate)</label>
                  <input
                    type="text"
                    value={emailCc}
                    onChange={(e) => setEmailCc(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Email Body Preview</label>
                <textarea
                  rows={6}
                  readOnly
                  value={emailBodyText}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] text-slate-700"
                />
              </div>

              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center justify-between text-indigo-950">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
                  <div>
                    <div className="font-bold text-xs">DSP_Breakdown_Request_MOH_to_RHB_{TODAY_ISO_DATE}.xlsx</div>
                    <div className="text-[10px] text-indigo-600">Regional Matrix Template ({rows.length} Regions, {columns.length} Items)</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadExcel}
                  className="px-2.5 py-1 bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Download
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEmailModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSendingEmail}
                  onClick={handleSendViaEmail}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 shadow-sm"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSendingEmail ? 'Sending...' : 'Send via Gmail / Mail Client'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: SEND VIA WHATSAPP */}
      {isWhatsAppModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-4 animate-scale-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Send DSP Breakdown Request via WhatsApp</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWhatsAppModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Target Phone Number (WhatsApp)</label>
                <input
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[11px] font-bold text-slate-700">Formatted Message Payload</label>
                  <button
                    type="button"
                    onClick={handleCopyWhatsAppText}
                    className="text-emerald-700 font-bold flex items-center gap-1 hover:underline cursor-pointer text-[11px]"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{waCopied ? 'Copied!' : 'Copy Text'}</span>
                  </button>
                </div>
                <textarea
                  rows={8}
                  readOnly
                  value={whatsAppMessage}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] text-slate-800 leading-relaxed"
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between text-emerald-950">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  <div>
                    <div className="font-bold text-xs">Excel Matrix Auto-Download</div>
                    <div className="text-[10px] text-emerald-700">Excel dossier will download automatically upon opening WhatsApp Web</div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsWhatsAppModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleOpenWhatsAppWeb}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 shadow-sm"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Open WhatsApp Web</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: TRANSMIT TO RHBs WITH SECURITY & ETHIOPIAN REGIONS VERIFICATION */}
      {isTransmitModalOpen && (
        <div className={`fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto transition-all duration-300 ${
          isTransmitModalFullScreen ? 'p-0' : ''
        }`}>
          <div className={`bg-white shadow-2xl border border-slate-200 animate-scale-in flex flex-col transition-all duration-300 my-auto ${
            isTransmitModalFullScreen 
              ? 'w-full h-full rounded-none max-w-none max-h-none p-6 overflow-y-auto' 
              : 'rounded-2xl max-w-5xl lg:max-w-6xl w-full p-5 space-y-4 max-h-[92vh] overflow-y-auto'
          }`}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsTransmitModalOpen(false)}
                  className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer flex items-center gap-1 text-xs font-bold"
                  title="Back"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Back</span>
                </button>
                <div className="p-2 rounded-xl bg-slate-900 text-amber-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="hidden">
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                      Confirm & Submit DSP Breakdown to RHBs
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-100 text-amber-900 border border-amber-200">
                      DSP Request to RHB ➔ Breakdown Received from MOH
                    </span>
                    <span className="hidden">
                      Full Columns Confirmation Active
                    </span>
                  </div>
                  <p className="hidden">
                    Review and confirm full equipment columns, allocated quota units, and authorized Regional Health Bureaus
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsTransmitModalFullScreen(!isTransmitModalFullScreen)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer transition flex items-center gap-1 text-xs font-bold border border-slate-200"
                  title={isTransmitModalFullScreen ? 'Exit Full Screen' : 'Full Screen View'}
                >
                  {isTransmitModalFullScreen ? (
                    <>
                      <Minimize2 className="w-4 h-4 text-amber-600" />
                      <span className="hidden md:inline text-[11px]">Exit Full</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-4 h-4 text-amber-600" />
                      <span className="hidden md:inline text-[11px]">Full Screen</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsTransmitModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
                  title="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Security Verification Protocol Banner */}
            <div className="hidden">
              <div className="flex items-center justify-between font-bold text-xs uppercase tracking-tight">
                <span className="flex items-center gap-1.5 text-indigo-900">
                  <Lock className="w-4 h-4 text-indigo-600" />
                  <span>Security Clearance Protocol (MOH PMD Directorate)</span>
                </span>
                <span className="px-2 py-0.5 rounded bg-indigo-200 text-indigo-900 font-mono text-[10px]">
                  ENCRYPTED TRANSMITTAL
                </span>
              </div>
            </div>

            {/* FULL COLUMNS DATA FOR CONFIRMATION (WHAT I SEND TO RHBs) */}
            <div className="p-4 bg-gradient-to-r from-teal-50/70 via-cyan-50/50 to-blue-50/70 border-2 border-teal-300 rounded-2xl space-y-3.5 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-teal-200/80 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-teal-600 text-white rounded-xl shadow-2xs">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="hidden">
                      <h4 className="hidden">
                        Full Columns Data for Confirmation (What I Send)
                      </h4>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-teal-600 text-white font-mono">
                        MOH ➔ RHB Transmitted Payload
                      </span>
                    </div>
                    <p className="hidden">
                      Verify complete equipment columns, regional distribution quantities, and financial allocations before official transmittal.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  {/* View Mode Toggle: Two-Tier Matrix vs 10-Column Schema */}
                  <div className="bg-white/90 p-1 rounded-xl border border-teal-200 flex items-center gap-1 shadow-3xs">
                    <button
                      type="button"
                      onClick={() => setConfirmTabMode('matrix')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition cursor-pointer flex items-center gap-1 ${
                        confirmTabMode === 'matrix'
                          ? 'bg-teal-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <FileSpreadsheet className="w-3 h-3" />
                      <span>Full Matrix View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmTabMode('schema')}
                      className="hidden"
                    >
                      <FileText className="w-3 h-3" />
                      <span>10-Column Schema</span>
                    </button>
                  </div>

                  {/* Excel Download button */}
                  <button
                    type="button"
                    onClick={handleDownloadExcel}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase transition flex items-center gap-1 shadow-2xs cursor-pointer"
                    title="Download formatted Excel (.xlsx) confirmation copy"
                  >
                    <Download className="w-3 h-3 text-amber-300" />
                    <span>Excel (.xlsx)</span>
                  </button>
                </div>
              </div>

              {/* KPI Summary Cards */}
              <div className="hidden">
                <div className="hidden">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-tight block">EQUIPMENT COLUMNS</span>
                  <span className="text-sm font-black text-slate-900">{columns.length} Materials</span>
                </div>
                <div className="hidden">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-tight block">TOTAL ALLOCATED UNITS</span>
                  <span className="text-sm font-black text-cyan-800">{formatNumber(confirmApprovedUnits)} Units</span>
                </div>
                <div className="hidden">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-tight block">TARGETED REGIONS</span>
                  <span className="text-sm font-black text-emerald-700">{confirmApprovedRows.length} of 15 Approved</span>
                </div>
                <div className="hidden">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-tight block">CUMULATIVE VALUATION</span>
                  <span className="text-sm font-black text-indigo-900">{formatCurrency(confirmApprovedValuation)}</span>
                </div>
              </div>

              {/* Search & Filter Toolbar inside Confirmation Table */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <div className="relative flex-1 max-w-xs">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search regions, budget source in payload..."
                      value={confirmSearchQuery}
                      onChange={(e) => setConfirmSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1 bg-white border border-teal-200 rounded-lg text-xs font-medium focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-teal-200 text-[10px] font-bold text-slate-600">
                    <span>Show:</span>
                    <button
                      type="button"
                      onClick={() => setConfirmTableFilter('approved')}
                      className={`px-1.5 py-0.5 rounded cursor-pointer ${
                        confirmTableFilter === 'approved' ? 'bg-teal-600 text-white font-black' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Approved ({confirmApprovedRows.length})
                    </button>
                    <span>|</span>
                    <button
                      type="button"
                      onClick={() => setConfirmTableFilter('all')}
                      className={`px-1.5 py-0.5 rounded cursor-pointer ${
                        confirmTableFilter === 'all' ? 'bg-teal-600 text-white font-black' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All ({rows.length})
                    </button>
                  </div>
                </div>

                <span className="text-[10px] font-mono font-bold text-teal-800 bg-white/80 px-2 py-0.5 rounded border border-teal-200">
                  {columns.length} Columns • {confirmFilteredRows.length} Rows Shown
                </span>
              </div>

              {/* Data Table: Mode 1: Full Two-Tier Regional Matrix Table */}
              {confirmTabMode === 'matrix' ? (
                <div className="border-2 border-slate-900 rounded-xl overflow-x-auto shadow-md bg-white w-full">
                  <table className="w-full border-collapse text-xs select-text min-w-[700px]">
                    <thead>
                      {/* Tier 1 Header: Material Descriptions */}
                      <tr className="bg-orange-100 border-b border-black text-slate-900 font-bold sticky top-0 z-20">
                        <th className="py-2 px-2.5 text-center border-r border-black w-10 text-[10px]">S/N</th>
                        <th className="py-2 px-2.5 text-left border-r border-black w-24 italic text-[10px]">Date</th>
                        <th className="py-2 px-3 text-left border-r border-black min-w-[140px] text-[11px]">Region</th>
                        <th className="py-2 px-2.5 text-center border-r border-black w-24 bg-orange-400 text-white uppercase text-[10px]">Budget</th>
                        {columns.map(col => (
                          <th key={`conf-col-${col.id}`} className="py-2 px-2.5 text-center border-r border-black min-w-[150px] bg-orange-100 font-bold text-[11px] leading-tight">
                            <div title={col.description}>{col.description}</div>
                          </th>
                        ))}
                        <th className="py-2 px-2.5 text-center bg-yellow-200 text-slate-950 font-black w-20 text-[11px]">Row Total</th>
                      </tr>
                      {/* Tier 2 Header: Material Codes */}
                      <tr className="bg-white border-b border-black font-mono text-[10px] sticky top-[33px] z-20">
                        <th className="border-r border-black bg-slate-50"></th>
                        <th className="border-r border-black bg-slate-50"></th>
                        <th className="border-r border-black bg-slate-50 font-sans text-[10px] text-slate-500 px-2 text-left font-bold uppercase">15 Regions</th>
                        <th className="border-r border-black bg-indigo-50 font-sans text-[10px] text-indigo-700 px-2 text-center font-bold">Source</th>
                        {columns.map(col => (
                          <th key={`conf-code-${col.id}`} className="py-1 px-2 text-center border-r border-black font-bold text-slate-800 bg-slate-50">
                            {col.materialCode}
                          </th>
                        ))}
                        <th className="bg-yellow-100 text-center text-[10px] font-bold text-slate-800">Units</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {confirmFilteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={columns.length + 5} className="py-8 text-center text-slate-400 font-bold">
                            No regional breakdown rows match the current filter.
                          </td>
                        </tr>
                      ) : (
                        confirmFilteredRows.map((row, idx) => {
                          const isApproved = approvedRegions[row.region] !== false;
                          const rowTotal = columns.reduce((sum, col) => sum + (Number(row.quantities[col.id]) || 0), 0);
                          return (
                            <tr
                              key={`conf-row-${row.id || idx}`}
                              className={`transition-colors ${
                                isApproved
                                  ? 'hover:bg-teal-50/50'
                                  : 'bg-slate-100/70 opacity-60 hover:opacity-100'
                              }`}
                            >
                              <td className="py-1.5 px-2 text-center border-r border-slate-200 font-mono text-slate-500 font-bold text-[10px]">
                                {idx + 1}
                              </td>
                              <td className="py-1.5 px-2 border-r border-slate-200 font-mono text-slate-600 text-[10px] whitespace-nowrap">
                                {row.date || TODAY_ISO_DATE}
                              </td>
                              <td className="py-1.5 px-3 border-r border-slate-200 font-bold text-slate-900 text-xs">
                                <div className="flex items-center gap-1.5">
                                  <span className={`w-2 h-2 rounded-full ${isApproved ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                                  <span>{row.region}</span>
                                  {!isApproved && (
                                    <span className="text-[9px] font-bold px-1 rounded bg-slate-200 text-slate-600">Excluded</span>
                                  )}
                                </div>
                              </td>
                              <td className="py-1.5 px-2 border-r border-slate-200 text-center font-mono font-bold text-indigo-700 bg-blue-50/30 text-[10px]">
                                {row.budgetSource || ''}
                              </td>
                              {columns.map(col => {
                                const val = Number(row.quantities[col.id]) || 0;
                                return (
                                  <td
                                    key={`conf-qty-${row.id}-${col.id}`}
                                    className={`py-1.5 px-2 border-r border-slate-200 text-center font-mono font-bold text-xs ${
                                      val > 0 ? 'text-slate-950 font-black' : 'text-slate-400'
                                    }`}
                                  >
                                    {val}
                                  </td>
                                );
                              })}
                              <td className="py-1.5 px-2 text-center font-mono font-black text-amber-950 bg-amber-50 text-xs">
                                {formatNumber(rowTotal)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    <tfoot>
                      {/* Column Totals Footer */}
                      <tr className="bg-slate-900 text-white font-black text-[11px] border-t-2 border-black sticky bottom-0 z-20">
                        <td colSpan={4} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-400 font-mono text-[10px]">
                          Total Quota for Approved Regions ({confirmApprovedRows.length} Regions):
                        </td>
                        {columns.map(col => {
                          const colSum = confirmApprovedRows.reduce((sum, r) => sum + (Number(r.quantities[col.id]) || 0), 0);
                          return (
                            <td key={`conf-tot-${col.id}`} className="py-2.5 px-2 text-center border-r border-slate-700 font-mono text-cyan-300 font-black text-xs">
                              {formatNumber(colSum)}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-2 text-center font-mono font-black text-emerald-300 bg-emerald-950 text-xs">
                          {formatNumber(confirmApprovedUnits)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                /* Mode 2: Standard 10-Column Schema Table */
                <div className="border-2 border-slate-900 rounded-xl overflow-x-auto shadow-md bg-white max-h-80 overflow-y-auto">
                  <table className="w-full border-collapse text-xs select-text min-w-[850px]">
                    <thead>
                      <tr className="bg-[#FFA500] text-black italic font-bold text-[11px] border-b-2 border-black sticky top-0 z-20">
                        <th className="py-2 px-2.5 text-center border-r border-black w-10">S/N</th>
                        <th className="py-2 px-3 text-left border-r border-black w-28 font-mono">Material</th>
                        <th className="py-2 px-3 text-left border-r border-black min-w-[200px]">Material Description</th>
                        <th className="py-2 px-3 text-right border-r border-black w-20">Qty</th>
                        <th className="py-2 px-3 text-right border-r border-black w-24">Unit Price</th>
                        <th className="py-2 px-3 text-right border-r border-black w-28">Total Amount</th>
                        <th className="py-2 px-3 text-left border-r border-black min-w-[120px]">Valuation Type</th>
                        <th className="py-2 px-3 text-left border-r border-black min-w-[120px] font-mono">WBS Element</th>
                        <th className="py-2 px-3 text-center border-r border-black w-20">Budget</th>
                        <th className="py-2 px-3 text-center w-28">DSP Request to</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {columns.map((col, idx) => {
                        const totalQty = confirmApprovedRows.reduce((sum, r) => sum + (Number(r.quantities[col.id]) || 0), 0);
                        const srcItem = exactTransmittedItems.find(
                          it => it.materialCode.trim().toLowerCase() === col.materialCode.trim().toLowerCase()
                        );
                        const unitPrice = srcItem && srcItem.totalAmount && srcItem.qty > 0 ? srcItem.totalAmount / srcItem.qty : 0;
                        const lineTotal = unitPrice > 0 ? unitPrice * totalQty : 0;
                        return (
                          <tr key={`conf-item-${col.id}`} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2 px-2.5 text-center border-r border-slate-200 font-mono text-slate-500 font-bold">{idx + 1}</td>
                            <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-slate-900">{col.materialCode}</td>
                            <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-800">{col.description}</td>
                            <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-black text-cyan-800">{formatNumber(totalQty)}</td>
                            <td className="py-2 px-3 border-r border-slate-200 text-right font-mono text-slate-600">{unitPrice > 0 ? formatCurrency(unitPrice) : ''}</td>
                            <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-emerald-700">{lineTotal > 0 ? formatCurrency(lineTotal) : ''}</td>
                            <td className="py-2 px-3 border-r border-slate-200 text-slate-600 text-[10px]">{srcItem?.valuationTypeDesc || ''}</td>
                            <td className="py-2 px-3 border-r border-slate-200 font-mono text-slate-600 text-[10px]">{srcItem?.wbsElement || ''}</td>
                            <td className="py-2 px-3 border-r border-slate-200 text-center font-bold text-slate-800 text-[10px]">{srcItem?.budgetSource || confirmApprovedRows[0]?.budgetSource || ''}</td>
                            <td className="py-2 px-3 text-center font-bold text-slate-900 text-[10px]">RHBs ({confirmApprovedRows.length} Regions)</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-black text-[11px] border-t-2 border-black sticky bottom-0 z-20">
                        <td colSpan={3} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-400 font-mono">Total Allocation Quota:</td>
                        <td className="py-2.5 px-3 text-right font-mono text-cyan-300 font-black">{formatNumber(confirmApprovedUnits)}</td>
                        <td className="py-2.5 px-3 border-r border-slate-700"></td>
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-400 font-black">{formatCurrency(confirmApprovedValuation)}</td>
                        <td colSpan={4} className="py-2.5 px-3 text-[10px] text-slate-300">
                          {columns.length} Materials allocated to {confirmApprovedRows.length} Regional Health Bureaus
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            {/* MANUAL AUTHORIZED SIGNATORY & INSTITUTIONAL PROFILE (USER REQUIREMENT) */}
            <div className="p-3.5 bg-amber-50/50 border border-amber-200 rounded-2xl space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-amber-500 text-slate-950 shadow-2xs">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                      Authorized Signatory & Institutional Profile
                    </h4>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md border border-amber-300">
                  Manual Entry
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* 1. Authorized Person */}
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-700 uppercase tracking-wider block">
                    Authorized Person *
                  </label>
                  <input
                    type="text"
                    value={manualSignatoryName}
                    onChange={(e) => setManualSignatoryName(e.target.value)}
                    placeholder="Enter authorized person"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 shadow-2xs"
                  />
                </div>

                {/* 2. Role */}
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-700 uppercase tracking-wider block">
                    Role / Title *
                  </label>
                  <input
                    type="text"
                    value={manualSignatoryRole}
                    onChange={(e) => setManualSignatoryRole(e.target.value)}
                    placeholder="Enter role / title"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 shadow-2xs"
                  />
                </div>

                {/* 3. Organization */}
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-700 uppercase tracking-wider block">
                    Organization *
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={manualOrganization}
                      onChange={(e) => {
                        const val = e.target.value;
                        const upper = val.trim().toUpperCase();
                        if (upper === 'EPSS' || upper === 'RHB') return;
                        setManualOrganization(val);
                      }}
                      placeholder="Enter organization"
                      className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 shadow-2xs"
                    />
                    <div className="flex gap-1 shrink-0">
                      {(['MOH', 'EPSS', 'RHB'] as const).map((org) => {
                        const isInactive = org === 'EPSS' || org === 'RHB';
                        return (
                          <button
                            key={org}
                            type="button"
                            disabled={isInactive}
                            onClick={() => {
                              if (!isInactive) setManualOrganization(org);
                            }}
                            title={isInactive ? `${org} is Inactive in MOH Section` : `Select ${org}`}
                            className={`px-1.5 py-1 text-[10px] font-black rounded-lg border transition ${
                              isInactive
                                ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-45 cursor-not-allowed line-through'
                                : manualOrganization === org
                                  ? 'bg-amber-500 text-slate-950 border-amber-600 font-extrabold cursor-pointer'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 cursor-pointer'
                            }`}
                          >
                            {org}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* DSP Name Input (Locked & Auto-Filled from EPSS) */}
              <div className="space-y-1 pt-1 border-t border-amber-200/60">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    DSP Project Name (Auto-Filled & Locked from EPSS)
                  </label>
                  <span className="text-[10px] text-emerald-700 font-bold">Non-Editable Link</span>
                </div>
                <input
                  type="text"
                  value={manualDspName}
                  disabled
                  readOnly
                  placeholder="Auto-filled from selected EPSS source dossier"
                  className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 cursor-not-allowed shadow-2xs"
                />
              </div>
            </div>

            {/* ALL 15 ETHIOPIAN REGIONS VERIFICATION GRID WITH ONE-BY-ONE SELECTED ITEMS DISPLAY */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800">
                <div className="flex items-center gap-2">
                  <span className="uppercase tracking-wider text-[11px] font-black">
                    Targeted Ethiopian Regions Authorization Grid
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                    {availableHfRegions.filter(r => approvedRegions[r] !== false).length}/{availableHfRegions.length} Selected
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px]">
                  <button
                    type="button"
                    onClick={() => {
                      const all: Record<string, boolean> = {};
                      availableHfRegions.forEach(r => { all[r] = true; });
                      setApprovedRegions(all);
                    }}
                    className="hidden"
                  >
                    Select All ({availableHfRegions.length})
                  </button>
                  <span className="hidden">•</span>
                  <button
                    type="button"
                    onClick={() => {
                      const activeInTable = new Set(rows.map(r => r.region.toLowerCase()));
                      const filtered: Record<string, boolean> = {};
                      availableHfRegions.forEach(r => {
                        filtered[r] = Array.from(activeInTable).some(ex => regionNamesMatch(ex, r));
                      });
                      setApprovedRegions(filtered);
                    }}
                    className="hidden"
                  >
                    Only Table Rows ({rows.length})
                  </button>
                  <span className="hidden">•</span>
                  <button
                    type="button"
                    onClick={() => {
                      const cleared: Record<string, boolean> = {};
                      availableHfRegions.forEach(r => { cleared[r] = false; });
                      setApprovedRegions(cleared);
                    }}
                    className="text-rose-600 font-bold hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {/* ONE-BY-ONE SELECTED REGIONS BADGES BAR */}
              <div className="hidden">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-black text-emerald-950 uppercase tracking-tight flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Selected Regions ({availableHfRegions.filter(r => approvedRegions[r] !== false).length}):</span>
                  </span>
                  <span className="text-[10px] text-emerald-700 font-medium">Click any tag to deselect one by one</span>
                </div>

                <div className="flex flex-wrap gap-1.5 min-h-[30px] items-center">
                  {availableHfRegions.filter(r => approvedRegions[r] !== false).length === 0 ? (
                    <span className="text-[11px] text-slate-400 italic font-medium px-1">
                      No regions selected yet. Check boxes below to select regions one by one.
                    </span>
                  ) : (
                    availableHfRegions.filter(r => approvedRegions[r] !== false).map((reg) => {
                      const isPresentInTable = rows.some(r => regionNamesMatch(r.region, reg));
                      return (
                        <span
                          key={`selected-badge-${reg}`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all shadow-2xs ${
                            isPresentInTable
                              ? 'bg-emerald-600 text-white border border-emerald-700'
                              : 'bg-white text-slate-800 border border-slate-300 hover:border-emerald-500'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-300"></span>
                          <span>{reg}</span>
                          {isPresentInTable && (
                            <span className="text-[9px] px-1 py-0.2 bg-emerald-800 text-emerald-100 rounded font-mono font-normal">
                              Table
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setApprovedRegions(prev => ({ ...prev, [reg]: false }));
                            }}
                            className="p-0.5 hover:bg-black/10 rounded-full cursor-pointer ml-0.5 transition"
                            title={`Deselect ${reg}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200 max-h-56 overflow-y-auto">
                {availableHfRegions.length === 0 ? (
                  <span className="text-xs text-slate-400 italic p-2">No Health Facility regions loaded yet.</span>
                ) : availableHfRegions.map((reg) => {
                  const isApproved = approvedRegions[reg] !== false;
                  const isPresentInTable = rows.some(r => regionNamesMatch(r.region, reg));

                  return (
                    <label 
                      key={reg}
                      className={`p-2 rounded-lg border text-xs font-semibold flex items-center justify-between cursor-pointer transition-all ${
                        isApproved
                          ? isPresentInTable
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-bold shadow-2xs'
                            : 'bg-white border-slate-300 text-slate-800'
                          : 'bg-slate-100 border-slate-200 text-slate-400 opacity-60 hover:opacity-100 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <input
                          type="checkbox"
                          checked={isApproved}
                          onChange={(e) => {
                            setApprovedRegions(prev => ({ ...prev, [reg]: e.target.checked }));
                          }}
                          className="rounded accent-emerald-600 cursor-pointer w-4 h-4"
                        />
                        <span className="truncate">{reg}</span>
                      </div>
                      {isPresentInTable && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-emerald-200 text-emerald-900 shrink-0">
                          Table
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Official Covering Letter Upload */}
            <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-300 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Paperclip className="w-5 h-5 text-amber-700 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-amber-950">Official Ministerial Covering Letter</div>
                  <div className="text-[10px] text-amber-800 font-medium">Attach signed breakdown authorization document (PDF/DOC)</div>
                </div>
              </div>
              <input 
                type="file" 
                id="letter-upload-security" 
                className="hidden" 
                onChange={(e) => setUploadedLetter(e.target.files?.[0] || null)}
              />
              <label 
                htmlFor="letter-upload-security"
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg text-xs font-black cursor-pointer shadow-2xs transition-colors shrink-0"
              >
                {uploadedLetter ? 'Letter Attached' : 'Attach Letter PDF'}
              </label>
            </div>

            {/* Security Sign-off Toggles */}
            <div className="space-y-2 pt-1 border-t border-slate-100 text-xs font-medium">
              <label className="flex items-center gap-2 cursor-pointer select-none text-slate-800 font-bold">
                <input
                  type="checkbox"
                  checked={securitySealConfirmed}
                  onChange={(e) => setSecuritySealConfirmed(e.target.checked)}
                  className="rounded accent-emerald-600 cursor-pointer"
                />
                <span>Confirm Official Ministerial Stamp & Signatory Verification Seal</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none text-slate-800 font-bold">
                <input
                  type="checkbox"
                  checked={auditClearancePassed}
                  onChange={(e) => setAuditClearancePassed(e.target.checked)}
                  className="rounded accent-emerald-600 cursor-pointer"
                />
                <span>Audit Clearance: Grant access only to security-approved Regional Health Bureaus</span>
              </label>
            </div>

            {/* Action Footer */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => setIsTransmitModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTransmit}
                className="px-6 py-2.5 bg-slate-900 hover:bg-black text-amber-300 rounded-xl font-black transition cursor-pointer flex items-center gap-2 shadow-md text-xs uppercase tracking-widest"
              >
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>Confirm & Submit to RHBs</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 5: EPSS DOSSIER VIEW (EXACT REPLICA OF SUB-STEP 2.1) */}
      {isEpssDossierModalOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-6xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-scale-in">
            {/* Dark Blue Header Block */}
            <div className="bg-[#0B1527] p-5 text-white">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-400 rounded-lg text-slate-900">
                    <FileText className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-black uppercase tracking-tight">
                    DSP RECEIVED FROM EPSS — STORED TRANSMITTED ALLOCATION ({availableReceivedItems.length} LINE ITEMS)
                  </h3>
                  <span className="px-3 py-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black uppercase">
                    EPSS HO Transmitted
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEpssDossierModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="text-xs font-bold text-amber-400">
                Official Letter: <span className="underline italic">{mohReceivedEpssDossiers[0]?.officialLetterRef || ''}</span>
              </div>
            </div>

            {/* Table Area */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#FFA500] text-slate-950 font-black uppercase border-b-2 border-slate-900">
                    <th className="py-3 px-3 text-left border-r border-slate-900/10">S/N</th>
                    <th className="py-3 px-3 text-left border-r border-slate-900/10">MATERIAL</th>
                    <th className="py-3 px-3 text-left border-r border-slate-900/10">MATERIAL DESCRIPTION</th>
                    <th className="py-3 px-3 text-center border-r border-slate-900/10">QTY</th>
                    <th className="py-3 px-3 text-left border-r border-slate-900/10">TOTAL AMOUNT (ETB)</th>
                    <th className="py-3 px-3 text-left border-r border-slate-900/10">VALUATION TYPE DESC</th>
                    <th className="py-3 px-3 text-left border-r border-slate-900/10">WBS ELEMENT</th>
                    <th className="py-3 px-3 text-center border-r border-slate-900/10">BUDGET SOURCE</th>
                    <th className="py-3 px-3 text-left">REQUEST DATE</th>
                  </tr>
                </thead>
                <tbody className="bg-[#FFFBEB]">
                  {availableReceivedItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 px-4 text-center text-slate-500 font-bold">
                        No transmitted items received from EPSS yet.
                      </td>
                    </tr>
                  ) : (
                    availableReceivedItems.map((row: any, idx: number) => (
                      <tr key={idx} className="border-b border-slate-200 text-slate-900 hover:bg-amber-50/50">
                        <td className="py-3 px-3 border-r border-slate-200 font-bold text-center">{idx + 1}</td>
                        <td className="py-3 px-3 border-r border-slate-200 font-mono font-bold text-indigo-800 underline">{row.materialCode}</td>
                        <td className="py-3 px-3 border-r border-slate-200 font-semibold text-slate-800">{row.description}</td>
                        <td className="py-3 px-3 border-r border-slate-200 font-black text-center text-cyan-800 text-sm">{row.qty}</td>
                        <td className="py-3 px-3 border-r border-slate-200 font-black text-emerald-800">
                          <span className="mr-3">ETB</span>
                          <span>{formatNumber(row.totalAmount || 0)}</span>
                        </td>
                        <td className="py-3 px-3 border-r border-slate-200 font-mono text-slate-600">{row.valuationTypeDesc || ''}</td>
                        <td className="py-3 px-3 border-r border-slate-200 font-mono text-slate-400">{row.wbsElement || ''}</td>
                        <td className="py-3 px-3 border-r border-slate-200 text-center">
                          <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-[9px] shadow-sm">{row.budgetSource || ''}</span>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-500 italic">{row.requestDate || ''}</td>
                      </tr>
                    ))
                  )}
                  {/* Total Summary Row */}
                  <tr className="bg-[#FFA500] text-slate-950 font-black">
                    <td colSpan={3} className="py-4 px-4 text-right uppercase text-xs tracking-tighter">
                      TOTAL ALLOCATED SUMMARY:
                    </td>
                    <td className="py-4 px-3 text-center border-l border-slate-900/20">
                      <div className="leading-tight">
                        <div className="text-sm">
                          {availableReceivedItems.reduce((sum: number, r: any) => sum + (r.qty || 0), 0)}
                        </div>
                        <div className="text-[9px] uppercase">Units</div>
                      </div>
                    </td>
                    <td className="py-4 px-3 border-l border-slate-900/20">
                      <div className="flex items-center gap-2">
                        <span className="text-xs">ETB</span>
                        <span className="text-sm">
                          {formatNumber(availableReceivedItems.reduce((sum: number, r: any) => sum + (r.totalAmount || 0), 0))}
                        </span>
                      </div>
                    </td>
                    <td colSpan={4} className="py-4 px-4 font-bold border-l border-slate-900/20 text-[10px]">
                      <div className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-slate-950" />
                        <span>Official equipment quota transmission received from EPSS HO (DSP Received from EPSS)</span>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Footer with Close */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setIsEpssDossierModalOpen(false)}
                className="px-8 py-2.5 bg-[#0B1527] hover:bg-black text-white rounded-xl font-bold transition cursor-pointer shadow-md flex items-center gap-2"
              >
                <CheckSquare className="w-4 h-4 text-amber-400" />
                <span>Close Dossier View</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Select Breakdown Request Table Modal - Exactly matches user 8-column template */}
      {isSelectRequestModalOpen && (
        <div className={`fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 transition-all duration-300 ${
          isSelectModalFullScreen ? 'p-0' : ''
        }`}>
          <div className={`bg-white shadow-2xl border border-slate-200 animate-scale-in flex flex-col transition-all duration-300 ${
            isSelectModalFullScreen 
              ? 'w-full h-full rounded-none max-w-none max-h-none p-5' 
              : 'rounded-3xl max-w-5xl w-full p-6 max-h-[90vh]'
          }`}>
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsSelectRequestModalOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer flex items-center gap-1 text-xs font-bold"
                  title="Go back / close"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Back</span>
                </button>
                <div className="p-2.5 rounded-2xl bg-amber-500 text-slate-950 shadow-sm">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-black text-slate-900">Select Breakdown Request to RHB</h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-teal-50 text-teal-800 border border-teal-200">
                      Isolated: MOH DSP Management (DSP Request to RHB Only)
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsSelectModalFullScreen(!isSelectModalFullScreen)}
                  className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer transition flex items-center gap-1.5 text-xs font-bold border border-slate-200"
                  title={isSelectModalFullScreen ? 'Exit Full Screen' : 'Full Screen View'}
                >
                  {isSelectModalFullScreen ? (
                    <>
                      <Minimize2 className="w-4 h-4 text-amber-600" />
                      <span className="hidden md:inline">Exit Full Screen</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-4 h-4 text-amber-600" />
                      <span className="hidden md:inline">Full Screen</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsSelectRequestModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition"
                  title="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto overflow-y-auto flex-1 border border-slate-900 mt-4 bg-white">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-white text-xs font-bold italic text-slate-950 select-none">
                    <th className="py-2 px-3 border border-slate-900 w-14">S/N</th>
                    <th className="py-2 px-3 border border-slate-900 w-28">Date</th>
                    <th className="py-2 px-3 border border-slate-900 min-w-[180px]">DSP Name</th>
                    <th className="py-2 px-3 border border-slate-900 w-44">Authorized person</th>
                    <th className="py-2 px-3 border border-slate-900 w-36">Role</th>
                    <th className="py-2 px-3 border border-slate-900 w-24">View</th>
                    <th className="py-2 px-3 border border-slate-900 w-28">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white text-slate-900">
                  {mohBreakdownToRhbDossiers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center border border-slate-900 text-slate-400 font-medium italic">
                        No DSP Request to RHB dossiers available yet.
                      </td>
                    </tr>
                  ) : (
                    mohBreakdownToRhbDossiers.map((rec, idx) => {
                      const dspInfo = getDossierDisplayInfo(rec, idx);
                      const isSelected = selectedBreakdownRequestId === rec.id;
                      return (
                        <tr 
                          key={rec.id} 
                          className={`transition-colors ${
                            isSelected ? 'bg-amber-50/80' : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2 px-3 border border-slate-900 font-semibold text-slate-900">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 font-mono text-slate-800 whitespace-nowrap">
                            {rec.dateSubmitted || ''}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 font-bold text-slate-950">
                            {dspInfo.dspName}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-slate-900">
                            {dspInfo.authorizedPerson}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-slate-800">
                            {dspInfo.role}
                          </td>
                          <td className="py-2 px-3 border border-slate-900">
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectBreakdownRequestSource(rec.id);
                                setIsSelectRequestModalOpen(false);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition ${
                                isSelected ? 'bg-amber-400 text-slate-950' : 'bg-slate-900 hover:bg-black text-white'
                              }`}
                              title="View this DSP Received from EPSS dossier"
                            >
                              <Eye className="w-3 h-3" />
                              <span>{isSelected ? 'Viewing' : 'View'}</span>
                            </button>
                          </td>
                          <td className="py-2 px-3 border border-slate-900">
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectBreakdownRequestSource(rec.id);
                                setIsSelectRequestModalOpen(false);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold uppercase cursor-pointer"
                            >
                              <span>{isSelected ? 'Selected' : 'Select'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 shrink-0">
              <span className="text-xs text-slate-500">
                Breakdown Request to RHB Dossiers Available: <strong className="text-slate-800">{mohBreakdownToRhbDossiers.length}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsSelectRequestModalOpen(false)}
                  className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>

  );
};
