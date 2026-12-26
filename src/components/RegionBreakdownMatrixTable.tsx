import React, { useState, useMemo, useEffect, useRef } from 'react';
import { getDspStatusDefinition } from '../utils/dspStatusDefinitions';
import { 
  Download, 
  FileSpreadsheet, 
  Search, 
  Filter, 
  Plus, 
  Trash2, 
  Check, 
  Edit3, 
  Copy, 
  ArrowUpDown,
  Building2,
  Calendar,
  Layers,
  Sparkles,
  Maximize2,
  Minimize2,
  CheckCircle2,
  FileText,
  X,
  Send,
  Mail,
  MessageCircle,
  ShieldCheck,
  Paperclip,
  ExternalLink,
  Eye,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Link2,
  AlertTriangle,
  Bell,
  Volume2,
  VolumeX,
  Map as MapIcon,
  RefreshCw,
  Printer,
  Archive,
  FolderArchive,
  Save,
  Upload,
  WifiOff,
  Clock,
  Users
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { formatNumber, formatCurrency } from '../utils/formatters';
import { HealthFacilityRecord, DspWorkflowRecord } from '../types';
import {
  pushCentralMasterData,
  SUPABASE_SYNC_EVENT,
  SupabaseSyncEventDetail,
  getCentralSyncSnapshot,
  flushQueuedPushes
} from '../utils/centralSyncService';
import { getDossierDisplayInfo, resolveCanonicalEpssDspName } from '../utils/dspDisplayUtils';
import {
  DspHierarchyTierId,
  canonicalizeSubStage,
  getDspHierarchyInfo,
  isDossierInTier
} from '../data/defaultDspWorkflows';
import { EPSS_HUBS_REGISTRY, mapFacilityToHub } from '../data/epssHubs';
import { UserAccessScope, matchesRegionText, regionNamesMatch } from '../utils/accessScope';
import { resolveSubmissionRegions } from '../utils/rhbAggregation';
import { extractHfRegions, resolveHfRegionName } from '../utils/hfRegions';

export interface RegionBreakdownColumn {
  id: string;
  name: string; // e.g. "Anesthesia machine - with Patient mon"
  code: string; // e.g. "403-XRRD-0101"
}

export interface RegionBreakdownRow {
  id: string;
  date?: string;
  region: string;
  zone: string;
  woreda: string;
  hub: string;
  healthFacility: string;
  customerDescription?: string;
  customerId?: string;
  packages: string;
  quantities: Record<string, number>;
}

export interface RegionBreakdownMatrixData {
  date: string;
  region: string;
  columns: RegionBreakdownColumn[];
  rows: RegionBreakdownRow[];
  lastEditedBy?: string;
  lastEditedByEmail?: string;
  lastEditedAt?: string;
  draftRevision?: number;
}

const stripFacilityIdSuffix = (val?: string): string => {
  if (!val) return '';
  return val
    .replace(/\s*\[ID:\s*[^\]]*\]/gi, '')
    .replace(/\s*\(ID:\s*[^)]*\)/gi, '')
    .replace(/\s+#\d+\b/g, '')
    .trim();
};

const resolveFacilityNameOnly = (
  primary?: string,
  secondary?: string,
  fallbackName?: string
): string => {
  const c1 = stripFacilityIdSuffix(primary);
  const c2 = stripFacilityIdSuffix(secondary);
  const c3 = stripFacilityIdSuffix(fallbackName);
  const isIdOnly = (s: string) => !s || /^\d+$/.test(s) || /^HF-\d+$/i.test(s);
  if (!isIdOnly(c1)) return c1;
  if (!isIdOnly(c2)) return c2;
  if (!isIdOnly(c3)) return c3;
  return c1 || c2 || c3 || '';
};

const normalizeRegionName = (r?: string) => (r || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

const isRegionNameMatch = (regA?: string, regB?: string) => {
  if (!regA || !regB) return false;
  const cleanA = normalizeRegionName(regA);
  const cleanB = normalizeRegionName(regB);
  if (!cleanA || !cleanB) return false;
  if (cleanA === cleanB) return true;
  if (cleanA.includes(cleanB) || cleanB.includes(cleanA)) return true;
  return false;
};

export const ALL_ETHIOPIAN_REGIONS = [
  'Addis Ababa',
  'Afar',
  'Amhara',
  'Benishangul-Gumuz',
  'Central Ethiopia',
  'Dire Dawa',
  'Gambella',
  'Gambela',
  'Harari',
  'Oromia',
  'Sidama',
  'Somali',
  'South Ethiopia',
  'Southern Ethiopia',
  'South West Ethiopia',
  'SNNPR',
  'Tigray'
];

export const DEFAULT_STAGE_3_COLUMNS: RegionBreakdownColumn[] = [];

export const DEFAULT_STAGE_3_ROWS: RegionBreakdownRow[] = [];

export const MASTER_EQUIPMENT_CATALOG = [
  { name: 'Anesthesia machine - with Patient mon', code: '403-XRRD-0101' },
  { name: 'Bed - Patient, Fowler, Adult', code: '403-XRRD-0101' },
  { name: 'Bowel - With Stand, Stainless Steel.', code: '403-XRRB-0101N' },
  { name: 'Cold box', code: '403-XRRD-0101-001' },
  { name: 'Couch - Delivery', code: '401-WICU-0101N' },
  { name: 'Couch - Examination', code: '401-WICU-0101N' },
  { name: 'Oxygen Concentrator 10L', code: '401-OXY-0101' },
  { name: 'Patient Monitor Multi-parameter', code: '401-MON-0102' },
  { name: 'Infusion Pump Volumetric', code: '402-PUMP-0103' },
  { name: 'Syringe Pump Micro-infusion', code: '402-PUMP-0104' },
  { name: 'Ultrasound Scanner Digital Color Doppler', code: '403-US-0104' },
  { name: 'X-Ray Mobile Digital System 300mA', code: '403-XRAY-0105' },
  { name: 'Defibrillator Biphasic with Monitor', code: '401-DEF-0106' },
  { name: 'ECG Machine 12-Channel Automatic', code: '401-ECG-0107' },
  { name: 'Phototherapy Unit Neonatal Overhead', code: '401-PHOTO-0108' },
  { name: 'Infant Incubator Intensive Care', code: '401-INC-0109' },
  { name: 'Suction Machine Electric Dual Bottle', code: '402-SUC-0110' },
  { name: 'Autoclave Steam Sterilizer 50L', code: '404-AUTO-0111' },
  { name: 'Operating Table Hydraulic Universal', code: '403-OT-0112' },
  { name: 'Surgical Shadowless Light Ceiling', code: '403-LIGHT-0113' },
  { name: 'Pulse Oximeter Fingertip/Handheld', code: '401-OX-0114' },
  { name: 'Centrifuge Benchtop Clinical 24-Tube', code: '405-CENT-0115' },
  { name: 'Microscope Binocular Laboratory', code: '405-MIC-0116' }
];



interface RegionBreakdownMatrixTableProps {
  data?: RegionBreakdownMatrixData;
  onUpdateData?: (updated: RegionBreakdownMatrixData) => void;
  isEditable?: boolean;
  title?: string;
  subtitle?: string;
  hfListItems?: HealthFacilityRecord[];
  breakdownRequests?: any[];
  dspSourceRecords?: DspWorkflowRecord[];
  dsp22Rows?: any[];
  selectedBreakdownRequestId?: string;
  onSelectBreakdownRequest?: (requestId: string, requestRecord?: any) => void;
  disableBreakdownLink?: boolean;
  showHubColumn?: boolean;
  isHubMappedInitially?: boolean;
  enableRhbMultiAutoPopulate?: boolean;
  onProceedToAggregation?: () => void;
  onTransmitRecord?: (record: DspWorkflowRecord) => void;
  allowedTier?: DspHierarchyTierId;
  allowedSubStages?: string[];
  hierarchyScopeTitle?: string;
  onOpenSavedDrafts?: () => void;
  savedDraftsCount?: number;
  hideEquipmentConfigurator?: boolean;
  onDeleteRecord?: (recordId: string) => void;
  onVisibleMatrixChange?: (visibleMatrix: RegionBreakdownMatrixData) => void;
  accessScope?: UserAccessScope;
  currentUserName?: string;
  currentUserEmail?: string;
  currentUserRole?: string;
  onSaveDraft?: (draftMatrix: RegionBreakdownMatrixData) => void;
  activeDraftRecord?: DspWorkflowRecord | null;
  proceedNonce?: number;
}

export const RegionBreakdownMatrixTable: React.FC<RegionBreakdownMatrixTableProps> = ({
  data,
  onUpdateData,
  isEditable = false,
  title = 'Regional Health Facility Allocation Matrix',
  hfListItems = [],
  breakdownRequests = [],
  dspSourceRecords = [],
  dsp22Rows = [],
  selectedBreakdownRequestId = '',
  onSelectBreakdownRequest,
  disableBreakdownLink = false,
  showHubColumn = false,
  isHubMappedInitially = false,
  enableRhbMultiAutoPopulate = false,
  onProceedToAggregation,
  onTransmitRecord,
  allowedTier,
  allowedSubStages,
  hierarchyScopeTitle,
  onOpenSavedDrafts,
  savedDraftsCount = 0,
  hideEquipmentConfigurator = false,
  onDeleteRecord,
  onVisibleMatrixChange,
  accessScope,
  currentUserName = '',
  currentUserEmail = '',
  currentUserRole = '',
  onSaveDraft,
  activeDraftRecord = null,
  proceedNonce = 0
}) => {
  const isRhbScopedUser = Boolean(
    accessScope &&
    !accessScope.isNational &&
    accessScope.scopeType === 'region' &&
    accessScope.regions.length > 0
  );
  const lockedRhbRegion = isRhbScopedUser ? accessScope!.regions[0] : '';

  const scopedBreakdownRequests = useMemo(() => {
    return (breakdownRequests || []).filter((r: DspWorkflowRecord) => {
      if (allowedTier && !isDossierInTier(r, allowedTier)) return false;
      if (allowedSubStages && allowedSubStages.length > 0) {
        const sub = canonicalizeSubStage(r.subStage, r.stage);
        if (!allowedSubStages.includes(sub)) return false;
      }
      if (isRhbScopedUser && accessScope) {
        const rowMatch = (r.facilityMatrixData?.rows || []).some(row => matchesRegionText(row.region, accessScope));
        const targetMatch = (r.targetedRegions || []).some(reg => matchesRegionText(reg, accessScope));
        const orgMatch =
          matchesRegionText(r.senderOrg, accessScope) ||
          matchesRegionText(r.recipientOrg, accessScope);
        return rowMatch || targetMatch || orgMatch;
      }
      return true;
    });
  }, [breakdownRequests, allowedTier, allowedSubStages, isRhbScopedUser, accessScope]);
  const [internalDate, setInternalDate] = useState<string>(data?.date || new Date().toISOString().split('T')[0]);
  const [columns, setColumns] = useState<RegionBreakdownColumn[]>(data?.columns || DEFAULT_STAGE_3_COLUMNS);
  const [rows, setRows] = useState<RegionBreakdownRow[]>(data?.rows || DEFAULT_STAGE_3_ROWS);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRegionFilter, setSelectedRegionFilter] = useState<string>(() => {
    if (lockedRhbRegion) return lockedRhbRegion;
    const initReg = (data?.region || '').trim();
    if (initReg && initReg.toLowerCase() !== 'all' && !initReg.includes(',')) {
      return initReg;
    }
    return 'all';
  });
  useEffect(() => {
    if (lockedRhbRegion && selectedRegionFilter !== lockedRhbRegion) {
      setSelectedRegionFilter(lockedRhbRegion);
    }
  }, [lockedRhbRegion, selectedRegionFilter]);
  const [selectedZone, setSelectedZone] = useState('all');
  const [selectedPackage, setSelectedPackage] = useState('all');
  const [selectedHubFilter, setSelectedHubFilter] = useState('all');
  const [isAutoPopulateOpen, setIsAutoPopulateOpen] = useState(false);
  const [selectedAutoRegions, setSelectedAutoRegions] = useState<string[]>([]);
  const [selectedAutoFacilityIds, setSelectedAutoFacilityIds] = useState<string[]>([]);
  const [autoPopulateFacilitySearch, setAutoPopulateFacilitySearch] = useState('');
  const [isAutoFacilityDropdownOpen, setIsAutoFacilityDropdownOpen] = useState(false);
  const [autoFacilityDropdownTab, setAutoFacilityDropdownTab] = useState<'all' | 'selected'>('all');
  const autoFacilityDropdownRef = useRef<HTMLDivElement | null>(null);
  const isHeadOfficeHubMapMode = allowedTier === 'head-office-dsp';
  const effectiveEditable = isEditable && !isHeadOfficeHubMapMode;
  const [isEditingMode, setIsEditingMode] = useState(effectiveEditable);
  useEffect(() => {
    setIsEditingMode(effectiveEditable);
  }, [effectiveEditable]);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const isAllowedHubContext = allowedTier !== 'moh-osp-management' && allowedTier !== 'rhb-breakdown-management';
  const effectiveShowHubColumn = isAllowedHubContext ? (showHubColumn || isHeadOfficeHubMapMode) : false;
  const [isHubMapped, setIsHubMapped] = useState(effectiveShowHubColumn);
  useEffect(() => {
    setIsHubMapped(effectiveShowHubColumn);
  }, [effectiveShowHubColumn]);
  const activeHubMapped = isAllowedHubContext && isHubMapped;
  const [matrixTemplateFormat, setMatrixTemplateFormat] = useState<'item' | 'epss' | 'dsp-received-from-moh' | 'moh-to-epss' | 'submit-breakdown-to-moh' | 'dsp-aggr-submitted-to-epss'>('dsp-aggr-submitted-to-epss');

  const handleSelectAllCatalogItems = () => {
    const newCols: RegionBreakdownColumn[] = MASTER_EQUIPMENT_CATALOG.map((item, idx) => ({
      id: `col-cat-${item.code}-${idx}`,
      name: item.name,
      code: item.code
    }));
    setColumns(newCols);

    const updatedRows = rows.map(r => {
      const q: Record<string, number> = {};
      newCols.forEach(col => {
        q[col.id] = r.quantities[col.id] ?? 0;
      });
      return { ...r, quantities: q };
    });
    setRows(updatedRows);
    notifyChange(internalDate, newCols, updatedRows);
    showToast(`✓ Selected All ${newCols.length} Master Catalog Equipment Items!`);
  };

  const handleDeselectAllCatalogItems = () => {
    setColumns([]);
    const updatedRows = rows.map(r => ({ ...r, quantities: {} }));
    setRows(updatedRows);
    notifyChange(internalDate, [], updatedRows);
    showToast(`Cleared all equipment columns.`);
  };
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [recentlyLoadedToken, setRecentlyLoadedToken] = useState<number>(0);

  // Sync Status, Offline Guard, Collaboration & Conflict Protection State
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [syncIndicatorState, setSyncIndicatorState] = useState<
    'up_to_date' | 'saving' | 'unsaved' | 'unsaved_offline' | 'error'
  >(() => (typeof navigator !== 'undefined' && !navigator.onLine ? 'unsaved_offline' : 'up_to_date'));
  const [lastSyncedAtIso, setLastSyncedAtIso] = useState<string | null>(() => {
    const snap = getCentralSyncSnapshot();
    return activeDraftRecord?.lastEditedAt || data?.lastEditedAt || snap.lastSyncedAt || null;
  });
  const [draftConflict, setDraftConflict] = useState<{
    localRecord: DspWorkflowRecord;
    remoteRecord: DspWorkflowRecord;
  } | null>(null);
  const excelImportInputRef = useRef<HTMLInputElement | null>(null);
  const [excelImportPreview, setExcelImportPreview] = useState<{
    fileName: string;
    date: string;
    columns: RegionBreakdownColumn[];
    rows: RegionBreakdownRow[];
    matchedFacilityCount: number;
    unmatchedRegionRows: { rowIdx: number; rawRegion: string; facility: string }[];
    unmatchedFacilityRows: { rowIdx: number; region: string; rawFacility: string }[];
  } | null>(null);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (isDirty) {
        setSyncIndicatorState('saving');
        void flushQueuedPushes();
      } else {
        setSyncIndicatorState('up_to_date');
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncIndicatorState((prev) => (isDirty || prev === 'saving' ? 'unsaved_offline' : 'unsaved_offline'));
    };
    const handleSyncEvent = (e: Event) => {
      const detail = (e as CustomEvent<SupabaseSyncEventDetail>).detail;
      if (!detail) return;
      if (detail.state === 'syncing') {
        setSyncIndicatorState('saving');
      } else if (detail.state === 'synced') {
        setIsDirty(false);
        setSyncIndicatorState('up_to_date');
        setLastSyncedAtIso(detail.timestamp || new Date().toISOString());
      } else if (detail.state === 'offline_queued') {
        setSyncIndicatorState('unsaved_offline');
      } else if (detail.state === 'error') {
        setSyncIndicatorState(navigator.onLine ? 'error' : 'unsaved_offline');
      }
    };
    const handleConflictEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ localRecord: DspWorkflowRecord; remoteRecord: DspWorkflowRecord }>).detail;
      if (detail?.remoteRecord) {
        setDraftConflict(detail);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(SUPABASE_SYNC_EVENT, handleSyncEvent);
    window.addEventListener('epss:dsp_draft_conflict', handleConflictEvent);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(SUPABASE_SYNC_EVENT, handleSyncEvent);
      window.removeEventListener('epss:dsp_draft_conflict', handleConflictEvent);
    };
  }, [isDirty]);

  useEffect(() => {
    if (!effectiveEditable || !isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'You have unsaved facility breakdown changes.';
      return e.returnValue;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [effectiveEditable, isDirty]);

  // Action Modals State: Send TO MOH, Via Email, WhatsApp
  const [isTransmitModalOpen, setIsTransmitModalOpen] = useState(false);
  const [isTransmitModalFullView, setIsTransmitModalFullView] = useState(true);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [isSubmitDropdownOpen, setIsSubmitDropdownOpen] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const handleMapHfToHub = () => {
    if (rows.length === 0) {
      showToast('⚠️ No health facility rows to map.');
      return;
    }
    setIsAnalyzing(true);
    const updatedRows = rows.map(row => {
      const mapping = mapFacilityToHub(
        row.healthFacility || row.customerDescription || '',
        row.region || '',
        row.zone || '',
        row.woreda || '',
        hfListItems
      );
      const hubSymbol = (mapping.hubCode && mapping.hubCode !== 'HO01' && !mapping.hubCode.includes('HEAD'))
        ? mapping.hubCode
        : (row.hub && row.hub !== 'HO01' ? row.hub : '');
      const cleanFacilityName = resolveFacilityNameOnly(
        row.healthFacility,
        row.customerDescription,
        mapping.masterFacilityName
      );
      return {
        ...row,
        healthFacility: cleanFacilityName,
        customerDescription: cleanFacilityName,
        hub: hubSymbol
      };
    });
    const mappedCount = updatedRows.filter(r => Boolean(r.hub && r.hub.trim())).length;
    const hubsCount = new Set(updatedRows.map(r => r.hub).filter(Boolean)).size;
    setRows(updatedRows);
    setIsHubMapped(true);
    notifyChange(internalDate, columns, updatedRows);
    showToast(`✓ Mapped ${mappedCount} of ${updatedRows.length} entries across ${hubsCount} EPSS Hub(s).`);
    setIsAnalyzing(false);
  };

  const [dspProjectName, setDspProjectName] = useState<string>(() =>
    resolveCanonicalEpssDspName(breakdownRequests || [])
  );
  const [emailTo, setEmailTo] = useState('');
  const [emailCc, setEmailCc] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [waPhone, setWaPhone] = useState('');
  const [waCopied, setWaCopied] = useState(false);
  const [manualSignatoryName, setManualSignatoryName] = useState('');
  const [manualSignatoryRole, setManualSignatoryRole] = useState('');
  const [manualSignatoryOrg, setManualSignatoryOrg] = useState(() => (lockedRhbRegion ? `${lockedRhbRegion} RHB` : ''));
  useEffect(() => {
    if (lockedRhbRegion && !manualSignatoryOrg) {
      setManualSignatoryOrg(`${lockedRhbRegion} RHB`);
    }
  }, [lockedRhbRegion, manualSignatoryOrg]);
  const [transmittalDestination, setTransmittalDestination] = useState<'EPSS' | 'MOH'>('EPSS');

  const [selectedRequestId, setSelectedRequestId] = useState<string>(selectedBreakdownRequestId || '');


  const [isRequestModalOpen, setIsRequestModalOpen] = useState<boolean>(false);
  const [isRequestModalFullScreen, setIsRequestModalFullScreen] = useState<boolean>(false);
  const [isColumnPickerOpen, setIsColumnPickerOpen] = useState<boolean>(false);
  const [isChecklistOpen, setIsChecklistOpen] = useState<boolean>(false);
  const [newColumnName, setNewColumnName] = useState<string>('');
  const [newColumnCode, setNewColumnCode] = useState<string>('');
  const [batchQtyInputs, setBatchQtyInputs] = useState<Record<string, string>>({});

  // Sent Dossiers to MOH (3.2 RHB -> MOH) Archive & Detail Viewer State
  const isStep32Context =
    allowedTier === 'rhb-breakdown-management' ||
    (allowedSubStages || []).includes('3.2');
  const [showSentDossiersSection, setShowSentDossiersSection] = useState<boolean>(true);
  const [selectedSentDossierId, setSelectedSentDossierId] = useState<string>('');
  const [sentDossierSearchQuery, setSentDossierSearchQuery] = useState<string>('');
  const [confirmDeleteSentId, setConfirmDeleteSentId] = useState<string | null>(null);

  const sentMohDossiers = useMemo(() => {
    if (!isStep32Context) return [];
    const seen = new Set<string>();
    const combined: DspWorkflowRecord[] = [];
    [...(dspSourceRecords || []), ...(scopedBreakdownRequests || []), ...(breakdownRequests || [])].forEach((r) => {
      if (!r || !r.id || seen.has(r.id)) return;
      seen.add(r.id);
      if (
        isDossierInTier(r, 'rhb-breakdown-management') &&
        canonicalizeSubStage(r.subStage, r.stage) === '3.2' &&
        (r.status as string) !== 'Draft' &&
        (r.status as string) !== 'Saved Draft'
      ) {
        if (isRhbScopedUser && accessScope) {
          const rowMatch = (r.facilityMatrixData?.rows || []).some((row: any) => matchesRegionText(row.region, accessScope));
          const targetMatch = (r.targetedRegions || []).some((reg: string) => matchesRegionText(reg, accessScope));
          const orgMatch = matchesRegionText(r.senderOrg, accessScope);
          if (!rowMatch && !targetMatch && !orgMatch) return;
        }
        combined.push(r);
      }
    });
    return combined.sort((a, b) => {
      const ta = new Date(a.createdAt || a.dateSubmitted || 0).getTime() || 0;
      const tb = new Date(b.createdAt || b.dateSubmitted || 0).getTime() || 0;
      return tb - ta;
    });
  }, [isStep32Context, dspSourceRecords, scopedBreakdownRequests, breakdownRequests, isRhbScopedUser, accessScope]);

  const activeSentDossier = useMemo(() => {
    if (sentMohDossiers.length === 0) return null;
    return sentMohDossiers.find((d) => d.id === selectedSentDossierId) || sentMohDossiers[0];
  }, [sentMohDossiers, selectedSentDossierId]);

  const buildSentMohMatrix = (dossier: DspWorkflowRecord) => {
    const rawCols = dossier.facilityMatrixData?.columns || [];
    const cols: RegionBreakdownColumn[] =
      rawCols.length > 0
        ? rawCols.map((c: any, idx: number) => ({
            id: String(c.id || `col-${idx}`),
            name: String(c.name || c.description || ''),
            code: String(c.code || c.materialCode || ''),
          }))
        : (dossier.itemsIncluded || []).map((it: any, idx: number) => ({
            id: `item-${idx}-${it.material || ''}`,
            name: String(it.description || it.materialDescription || ''),
            code: String(it.material || ''),
          }));

    const rawRows = dossier.facilityMatrixData?.rows || [];
    const mappedRows: RegionBreakdownRow[] = rawRows.map((r: any, idx: number) => ({
      id: String(r.id || `sent-32-row-${dossier.id}-${idx}`),
      date: String(r.date || dossier.facilityMatrixData?.date || dossier.dateSubmitted || ''),
      region: String(r.region || ''),
      zone: String(r.zone || ''),
      woreda: String(r.woreda || ''),
      hub: String(r.hub || ''),
      healthFacility: resolveFacilityNameOnly(r.healthFacility, r.customerDescription),
      customerDescription: resolveFacilityNameOnly(r.customerDescription, r.healthFacility),
      packages: String(r.packages || ''),
      quantities: (r.quantities || {}) as Record<string, number>,
    }));
    const matrixRows =
      isRhbScopedUser && accessScope
        ? mappedRows.filter((r) => !r.region || matchesRegionText(r.region, accessScope))
        : mappedRows;

    return { columns: cols, rows: matrixRows };
  };

  const activeSentMatrix = useMemo(() => {
    if (!activeSentDossier) return { columns: [] as RegionBreakdownColumn[], rows: [] as RegionBreakdownRow[] };
    return buildSentMohMatrix(activeSentDossier);
  }, [activeSentDossier, isRhbScopedUser, accessScope]);

  const filteredActiveSentMatrixRows = useMemo(() => {
    const q = sentDossierSearchQuery.trim().toLowerCase();
    if (!q) return activeSentMatrix.rows;
    return activeSentMatrix.rows.filter(
      (r) =>
        (r.healthFacility || '').toLowerCase().includes(q) ||
        (r.region || '').toLowerCase().includes(q) ||
        (r.zone || '').toLowerCase().includes(q) ||
        (r.woreda || '').toLowerCase().includes(q) ||
        (r.packages || '').toLowerCase().includes(q) ||
        (r.date || '').toLowerCase().includes(q)
    );
  }, [activeSentMatrix.rows, sentDossierSearchQuery]);

  const activeSentStats = useMemo(() => {
    if (!activeSentDossier) {
      return { regionsCount: 0, facilitiesCount: 0, materialsCount: 0, totalUnits: 0, colTotals: {} as Record<string, number> };
    }
    const colTotals: Record<string, number> = {};
    activeSentMatrix.columns.forEach((col) => {
      colTotals[col.id] = filteredActiveSentMatrixRows.reduce(
        (sum, r) => sum + (Number(r.quantities[col.id] ?? r.quantities[col.code]) || 0),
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
        ? new Set(filteredActiveSentMatrixRows.map((r) => r.region).filter(Boolean)).size
        : activeSentDossier.targetedRegions?.length || 0;
    const facilitiesCount =
      filteredActiveSentMatrixRows.length > 0
        ? filteredActiveSentMatrixRows.length
        : activeSentDossier.targetedFacilitiesCount || 0;
    const materialsCount =
      activeSentMatrix.columns.length > 0
        ? activeSentMatrix.columns.length
        : activeSentDossier.totalDevices || activeSentDossier.itemsIncluded?.length || 0;

    return { regionsCount, facilitiesCount, materialsCount, totalUnits, colTotals };
  }, [activeSentDossier, activeSentMatrix, filteredActiveSentMatrixRows]);

  const handleDownloadSentDossierExcel = (dossier: DspWorkflowRecord) => {
    const matrix = buildSentMohMatrix(dossier);
    if (matrix.rows.length > 0 && matrix.columns.length > 0) {
      const header1 = ['S/N', 'Date', 'Region', 'Zone', 'Woreda', 'Name of health facility', 'List of Packages', ...matrix.columns.map((c) => c.name), 'Row Total'];
      const header2 = ['', '', '', '', '', '', 'List of Packages', ...matrix.columns.map((c) => c.code), 'Units'];
      const data = matrix.rows.map((r, idx) => {
        const rowSum = matrix.columns.reduce((s, c) => s + (Number(r.quantities[c.id] ?? r.quantities[c.code]) || 0), 0);
        return [
          idx + 1,
          r.date || dossier.dateSubmitted || '',
          r.region,
          r.zone,
          r.woreda,
          r.healthFacility,
          r.packages || '',
          ...matrix.columns.map((c) => Number(r.quantities[c.id] ?? r.quantities[c.code]) || 0),
          rowSum,
        ];
      });
      const colSums = matrix.columns.map((c) =>
        matrix.rows.reduce((s, r) => s + (Number(r.quantities[c.id] ?? r.quantities[c.code]) || 0), 0)
      );
      const grandTotal = colSums.reduce((a, b) => a + b, 0);
      const totalRow = ['TOTAL', '', '', '', '', `${matrix.rows.length} Facilities`, '', ...colSums, grandTotal];
      const worksheet = XLSX.utils.aoa_to_sheet([header1, header2, ...data, totalRow]);
      worksheet['!cols'] = [
        { wch: 6 },
        { wch: 12 },
        { wch: 16 },
        { wch: 16 },
        { wch: 14 },
        { wch: 30 },
        { wch: 16 },
        ...matrix.columns.map(() => ({ wch: 22 })),
        { wch: 12 },
      ];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'RHB_to_MOH_Sent_Dossier');
      XLSX.writeFile(workbook, `DSP_Sent_MOH_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.xlsx`);
      showToast(`✓ Downloaded Excel for sent dossier ${dossier.dspRefNumber}`);
      return;
    }

    const items = dossier.itemsIncluded || [];
    if (items.length === 0) {
      showToast('No facility matrix or line items found in this sent dossier.');
      return;
    }
    const header = ['S/N', 'Material', 'Description', 'Qty', 'Plant'];
    const data = items.map((it: any, idx: number) => [
      idx + 1,
      it.material || '',
      it.description || it.materialDescription || '',
      Number(it.quantity ?? it.qty) || 0,
      it.plant || '',
    ]);
    const worksheet = XLSX.utils.aoa_to_sheet([header, ...data]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sent_Items');
    XLSX.writeFile(workbook, `DSP_Sent_MOH_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.xlsx`);
    showToast(`✓ Downloaded Excel for sent dossier ${dossier.dspRefNumber}`);
  };

  const handleDownloadSentDossierCSV = (dossier: DspWorkflowRecord) => {
    const matrix = buildSentMohMatrix(dossier);
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csvLines: string[] = [];
    if (matrix.rows.length > 0 && matrix.columns.length > 0) {
      csvLines.push(
        ['S/N', 'Date', 'Region', 'Zone', 'Woreda', 'Name of health facility', 'List of Packages', ...matrix.columns.map((c) => `${c.name} [${c.code}]`), 'Row Total']
          .map(escapeCsv)
          .join(',')
      );
      matrix.rows.forEach((r, idx) => {
        const rowSum = matrix.columns.reduce((s, c) => s + (Number(r.quantities[c.id] ?? r.quantities[c.code]) || 0), 0);
        csvLines.push(
          [
            idx + 1,
            r.date || dossier.dateSubmitted || '',
            r.region,
            r.zone,
            r.woreda,
            r.healthFacility,
            r.packages || '',
            ...matrix.columns.map((c) => Number(r.quantities[c.id] ?? r.quantities[c.code]) || 0),
            rowSum,
          ]
            .map(escapeCsv)
            .join(',')
        );
      });
    } else {
      csvLines.push(['S/N', 'Material', 'Description', 'Qty'].map(escapeCsv).join(','));
      (dossier.itemsIncluded || []).forEach((it: any, idx: number) => {
        csvLines.push(
          [idx + 1, it.material || '', it.description || it.materialDescription || '', Number(it.quantity ?? it.qty) || 0]
            .map(escapeCsv)
            .join(',')
        );
      });
    }
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DSP_Sent_MOH_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded CSV for ${dossier.dspRefNumber}`);
  };

  const handleDownloadSentDossierSummary = (dossier: DspWorkflowRecord) => {
    if (dossier.pdfFile?.blob instanceof Blob) {
      const url = URL.createObjectURL(dossier.pdfFile.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = dossier.pdfFile.name || `RHB_MOH_Letter_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`✓ Downloaded attached letter ${dossier.pdfFile.name}`);
      return;
    }

    const matrix = buildSentMohMatrix(dossier);
    const facilitySummary = matrix.rows
      .map((r, i) => {
        const parts = matrix.columns
          .map((c) => `${c.name} (${c.code}): ${Number(r.quantities[c.id] ?? r.quantities[c.code]) || 0}`)
          .join(' | ');
        return `${i + 1}. ${r.healthFacility} [${r.region}${r.zone ? ` / ${r.zone}` : ''}${r.woreda ? ` / ${r.woreda}` : ''}] (${r.date || dossier.dateSubmitted || ''}) => ${parts}`;
      })
      .join('\n');

    const itemsSummary = (dossier.itemsIncluded || [])
      .map(
        (it: any, i: number) =>
          `${i + 1}. [${it.material}] ${it.description || it.materialDescription || ''} — Qty: ${Number(it.quantity ?? it.qty) || 0}`
      )
      .join('\n');

    const content = `REGIONAL HEALTH BUREAU (RHB)
OFFICIAL SENT FACILITY BREAKDOWN DOSSIER TO MOH (Submit Breakdown to MOH)
================================================================================
DSP Reference Number: ${dossier.dspRefNumber}
DSP Name: ${dossier.dspName || dossier.subject}
Official Letter Ref: ${dossier.officialLetterRef || '-'}
Submission Date: ${dossier.dateSubmitted || ''}
Sender Organization: ${dossier.senderOrg}
Recipient Organization: ${dossier.recipientOrg}
Authorized Person: ${dossier.authorizedPerson || dossier.signatory || '-'} (${dossier.role || dossier.signatoryRole || '-'})
Organization: ${dossier.organization || dossier.senderOrg || 'RHB'}
Status: ${dossier.status}

SUMMARY:
- Targeted Regions: ${dossier.targetedRegions?.join(', ') || '-'}
- Health Facilities: ${matrix.rows.length || dossier.targetedFacilitiesCount || 0}
- Materials Count: ${matrix.columns.length || dossier.totalDevices || 0}
- Total Units Sent: ${formatNumber(dossier.totalQuantity || 0)} Units

HEALTH FACILITY BREAKDOWN MATRIX:
${facilitySummary || 'No facility breakdown rows recorded.'}

MATERIALS SUMMARY:
${itemsSummary || 'No line items recorded.'}

Notes: ${dossier.notes || ''}`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DSP_Sent_MOH_Summary_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded Sent Dossier Summary (${dossier.dspRefNumber})`);
  };

  // EPSS Base Benchmark & Alarm State (populated dynamically from DSP quantities, never constant)
  const [itemBenchmarks, setItemBenchmarks] = useState<Record<string, number>>({});
  const [audioAlarmEnabled, setAudioAlarmEnabled] = useState<boolean>(true);
  const [showBenchmarkPanel, setShowBenchmarkPanel] = useState<boolean>(false);

  // Audio Alarm Sound Synthesizer (dual alert chime)
  const triggerBenchmarkAlarmSound = () => {
    if (!audioAlarmEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'sine';

      osc1.frequency.setValueAtTime(880, ctx.currentTime);
      osc1.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.15);

      osc2.frequency.setValueAtTime(440, ctx.currentTime);
      osc2.frequency.exponentialRampToValueAtTime(587.33, ctx.currentTime + 0.15);

      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + 0.35);
      osc2.stop(ctx.currentTime + 0.35);
    } catch (e) {
      // Audio synth fallback
    }
  };

  // Dynamically derive Base Quantity directly from MOH Send to RHB (2.2 / 3.1) exact regional quantities,
  // falling back to EPSS DSP items only when no MOH-to-RHB quota dossiers exist.
  const derivedDspBenchmarks = useMemo(() => {
    const byId: Record<string, number> = {};
    const byCode: Record<string, number> = {};
    const byName: Record<string, number> = {};

    const registerQty = (id?: string, code?: string, name?: string, qty?: number, allowZero = false) => {
      const nQty = Number(qty);
      if (!Number.isFinite(nQty) || (allowZero ? nQty < 0 : nQty <= 0)) return;
      const normId = (id || '').trim();
      const normCode = (code || '').trim().toLowerCase();
      const normName = (name || '').trim().toLowerCase();
      if (normId && byId[normId] === undefined) byId[normId] = nQty;
      if (normCode && byCode[normCode] === undefined) byCode[normCode] = nQty;
      if (normName && byName[normName] === undefined) byName[normName] = nQty;
    };

    const dedupMap = new Map<string, DspWorkflowRecord>();
    [
      ...(dspSourceRecords || []),
      ...(scopedBreakdownRequests || []),
      ...(breakdownRequests || []),
    ].forEach((r) => {
      if (r && r.id && !dedupMap.has(r.id)) {
        dedupMap.set(r.id, r);
      }
    });
    const allCandidateRecords = Array.from(dedupMap.values());

    const activeReqId = selectedRequestId || selectedBreakdownRequestId;
    const activeDossier = activeReqId
      ? allCandidateRecords.find(r => r.id === activeReqId)
      : undefined;

    // 1. Authoritative MOH-to-RHB sources (Sub-step 3.1 Breakdown Received from MOH & 2.2 DSP Request to RHB)
    const mohToRhbDossiers = allCandidateRecords
      .filter((r) => {
        const sub = canonicalizeSubStage(r.subStage, r.stage);
        return sub === '3.1' || sub === '2.2';
      })
      .sort((a, b) => {
        // Prefer active dossier's linked 3.1/2.2 sourceDossierId / ref / name first, then 3.1 before 2.2, then newest
        const aMatchesActive =
          activeDossier &&
          ((activeDossier.sourceDossierId && a.id === activeDossier.sourceDossierId) ||
            (activeDossier.sourceDspRefNumber && a.dspRefNumber === activeDossier.sourceDspRefNumber) ||
            (activeDossier.dspRefNumber && a.dspRefNumber === activeDossier.dspRefNumber) ||
            (activeDossier.dspName && a.dspName === activeDossier.dspName) ||
            a.id === activeDossier.id ||
            (activeDossier.id && activeDossier.id.includes(a.id)));
        const bMatchesActive =
          activeDossier &&
          ((activeDossier.sourceDossierId && b.id === activeDossier.sourceDossierId) ||
            (activeDossier.sourceDspRefNumber && b.dspRefNumber === activeDossier.sourceDspRefNumber) ||
            (activeDossier.dspRefNumber && b.dspRefNumber === activeDossier.dspRefNumber) ||
            (activeDossier.dspName && b.dspName === activeDossier.dspName) ||
            b.id === activeDossier.id ||
            (activeDossier.id && activeDossier.id.includes(b.id)));
        if (aMatchesActive && !bMatchesActive) return -1;
        if (bMatchesActive && !aMatchesActive) return 1;

        const sa = canonicalizeSubStage(a.subStage, a.stage);
        const sb = canonicalizeSubStage(b.subStage, b.stage);
        if (sa !== sb) return sa === '3.1' ? -1 : 1;

        const ta = new Date(a.createdAt || a.dateSubmitted || 0).getTime() || 0;
        const tb = new Date(b.createdAt || b.dateSubmitted || 0).getTime() || 0;
        return tb - ta;
      });

    // Determine which region(s) are currently active in this table
    const activeTableRegions: string[] = [];
    if (selectedRegionFilter && selectedRegionFilter !== 'all') {
      activeTableRegions.push(selectedRegionFilter);
    } else {
      const seen = new Set<string>();
      rows.forEach((rw) => {
        const reg = (rw.region || '').trim();
        const key = normalizeRegionName(reg);
        if (reg && key && !seen.has(key)) {
          seen.add(key);
          activeTableRegions.push(reg);
        }
      });
      if (
        activeTableRegions.length === 0 &&
        data?.region &&
        data.region.trim() &&
        data.region.trim().toLowerCase() !== 'all' &&
        data.region.trim().toLowerCase() !== 'multi-region'
      ) {
        activeTableRegions.push(data.region.trim());
      }
      if (activeTableRegions.length === 0 && activeDossier?.targetedRegions?.length) {
        activeDossier.targetedRegions.forEach((reg) => {
          const cleaned = (reg || '').trim();
          const key = normalizeRegionName(cleaned);
          if (cleaned && cleaned.toLowerCase() !== 'all' && key && !seen.has(key)) {
            seen.add(key);
            activeTableRegions.push(cleaned);
          }
        });
      }
    }

    let resolvedFromMohToRhb = false;

    for (const src of mohToRhbDossiers) {
      const fCols = src.facilityMatrixData?.columns || [];
      const fRows = src.facilityMatrixData?.rows || [];

      if (fCols.length > 0 && fRows.length > 0) {
        let matchedRows =
          activeTableRegions.length > 0
            ? fRows.filter((rw: any) =>
                activeTableRegions.some((targetReg) => isRegionNameMatch(rw.region, targetReg))
              )
            : fRows;

        // If user selected a specific region that has NO row in MOH->RHB dossier, do not sum other regions
        if (selectedRegionFilter && selectedRegionFilter !== 'all' && matchedRows.length === 0) {
          fCols.forEach((fc: any) => {
            registerQty(fc.id, fc.code, fc.name, 0, true);
          });
          resolvedFromMohToRhb = true;
          break;
        }

        // If selectedRegionFilter === 'all' and current table rows don't match any MOH->RHB region yet, use all MOH->RHB rows
        if (matchedRows.length === 0 && (!selectedRegionFilter || selectedRegionFilter === 'all')) {
          matchedRows = fRows;
        }

        if (matchedRows.length > 0) {
          fCols.forEach((fc: any) => {
            const sumVal = matchedRows.reduce((acc: number, rw: any) => {
              const v = Number(rw.quantities?.[fc.id]);
              return acc + (Number.isFinite(v) ? v : 0);
            }, 0);
            registerQty(fc.id, fc.code, fc.name, sumVal, true);
          });
          resolvedFromMohToRhb = true;
          break;
        }
      }

      if (Array.isArray(src.itemsIncluded) && src.itemsIncluded.length > 0) {
        src.itemsIncluded.forEach((it: any) => {
          registerQty(
            undefined,
            it.material || it.materialCode,
            it.description || it.materialDescription,
            it.quantity ?? it.qty,
            true
          );
        });
        resolvedFromMohToRhb = true;
        break;
      }
    }

    // For RHB Breakdown (3.2), if MOH-to-RHB (2.2/3.1) quotas were resolved, NEVER override or mix with 1.1/2.1 totals
    if (resolvedFromMohToRhb) {
      return { byId, byCode, byName };
    }

    // 2. Active DSP dossier itemsIncluded / exactRows (used for 1.3.1 / non-RHB contexts when no 2.2/3.1 exists)
    if (activeDossier) {
      (activeDossier.itemsIncluded || []).forEach((it: any) => {
        registerQty(undefined, it.material || it.materialCode, it.description || it.materialDescription, it.quantity ?? it.qty);
      });
      ((activeDossier as any).exactRows || []).forEach((er: any) => {
        registerQty(undefined, er.material || er.materialCode, er.materialDescription || er.description, er.qty ?? er.quantity);
      });
    }

    // 3. Fallback across DSP workflow records (preferring 1.2, 2.1, 1.1, 1.3.1)
    const stagePriority = ['1.2', '2.1', '1.1', '1.3.1', '3.2'];
    const sortedRecords = [...allCandidateRecords].sort((a, b) => {
      const sa = canonicalizeSubStage(a.subStage, a.stage);
      const sb = canonicalizeSubStage(b.subStage, b.stage);
      const ia = stagePriority.indexOf(sa);
      const ib = stagePriority.indexOf(sb);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    sortedRecords.forEach(rec => {
      (rec.itemsIncluded || []).forEach((it: any) => {
        registerQty(undefined, it.material || it.materialCode, it.description || it.materialDescription, it.quantity ?? it.qty);
      });
      ((rec as any).exactRows || []).forEach((er: any) => {
        registerQty(undefined, er.material || er.materialCode, er.materialDescription || er.description, er.qty ?? er.quantity);
      });
    });

    // 4. Fallback to dsp22Rows / transmitted EPSS rows
    (dsp22Rows || []).forEach((er: any) => {
      registerQty(undefined, er.material || er.materialCode, er.materialDescription || er.description, er.qty ?? er.quantity);
    });

    try {
      const rawEpssRows = localStorage.getItem('epss_dsp_received_epss_rows');
      if (rawEpssRows) {
        const parsed = JSON.parse(rawEpssRows);
        if (Array.isArray(parsed)) {
          parsed.forEach((er: any) => {
            registerQty(undefined, er.material || er.materialCode, er.materialDescription || er.description, er.qty ?? er.quantity);
          });
        }
      }
    } catch {}

    return { byId, byCode, byName };
  }, [
    scopedBreakdownRequests,
    breakdownRequests,
    dspSourceRecords,
    dsp22Rows,
    selectedRequestId,
    selectedBreakdownRequestId,
    selectedRegionFilter,
    rows,
    data?.region
  ]);

  // Helper to get Base Quantity limit for a column — always prioritize live MOH-to-RHB / DSP derived quota
  const getItemBenchmarkLimit = (col: RegionBreakdownColumn): number | null => {
    const normCode = (col.code || '').trim().toLowerCase();
    const normName = (col.name || '').trim().toLowerCase();
    if (col.id && derivedDspBenchmarks.byId[col.id] !== undefined) {
      return derivedDspBenchmarks.byId[col.id];
    }
    if (normCode && derivedDspBenchmarks.byCode[normCode] !== undefined) {
      return derivedDspBenchmarks.byCode[normCode];
    }
    if (normName && derivedDspBenchmarks.byName[normName] !== undefined) {
      return derivedDspBenchmarks.byName[normName];
    }
    if (itemBenchmarks[col.id] !== undefined) return itemBenchmarks[col.id];
    if (itemBenchmarks[col.code] !== undefined) return itemBenchmarks[col.code];
    return null;
  };

  const handleBatchApplyQtyToAllRows = (colId: string, customQty?: number) => {
    const valToApply = customQty !== undefined ? customQty : (Number(batchQtyInputs[colId]) || 0);
    const updated = rows.map(row => ({
      ...row,
      quantities: {
        ...row.quantities,
        [colId]: valToApply
      }
    }));
    setRows(updated);
    notifyChange(internalDate, columns, updated);

    // Evaluate benchmark over-allocation scoped to active region filter
    const targetCol = columns.find(c => c.id === colId);
    if (targetCol) {
      const colBase = getItemBenchmarkLimit(targetCol);
      const scopedRows = selectedRegionFilter === 'all'
        ? updated
        : updated.filter(r => isRegionNameMatch(r.region, selectedRegionFilter));
      const newTotal = scopedRows.reduce((sum, r) => sum + (Number(r.quantities[colId]) || 0), 0);
      if (colBase !== null && newTotal > colBase) {
        triggerBenchmarkAlarmSound();
        showToast(`🚨 ALARM: "${targetCol.name}" total (${newTotal}) EXCEEDS MOH-to-RHB Base (${colBase}) by +${newTotal - colBase} units!`);
      } else {
        showToast(`✓ Applied ${valToApply} units of "${targetCol.name}" across all ${rows.length} rows!`);
      }
    }
  };


  const handleSelectItemOneByOne = (val: string) => {
    if (!val) return;
    const [code, name] = val.split(':::');
    const itemCode = code || '';
    const itemName = name || '';
    if (!itemCode && !itemName) return;

    const exists = columns.some(c => c.code === itemCode || c.name.toLowerCase() === itemName.toLowerCase());
    if (exists) {
      showToast(`⚠️ "${itemName}" is already in selectable equipment columns.`);
      return;
    }

    const newCol: RegionBreakdownColumn = {
      id: `col-item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: itemName,
      code: itemCode
    };

    const updatedCols = [...columns, newCol];
    setColumns(updatedCols);

    const updatedRows = rows.map(r => ({
      ...r,
      quantities: { ...r.quantities, [newCol.id]: 0 }
    }));
    setRows(updatedRows);
    notifyChange(internalDate, updatedCols, updatedRows);
    showToast(`✓ Selected "${itemName} (${itemCode})" & added as column!`);
  };



  const toggleItemOneByOne = (item: { name: string; code: string }) => {
    const existingCol = columns.find(c => c.code === item.code || c.name.toLowerCase() === item.name.toLowerCase());
    if (existingCol) {
      handleRemoveEquipmentColumn(existingCol.id);
    } else {
      handleSelectItemOneByOne(`${item.code}:::${item.name}`);
    }
  };

  useEffect(() => {
    const allReqs = breakdownRequests || scopedBreakdownRequests || [];
    const matched = selectedRequestId
      ? allReqs.find(r => r.id === selectedRequestId)
      : selectedBreakdownRequestId
        ? allReqs.find(r => r.id === selectedBreakdownRequestId)
        : undefined;
    const resolved = resolveCanonicalEpssDspName(allReqs, matched || null);
    if (resolved) {
      setDspProjectName(resolved);
    }
  }, [breakdownRequests, scopedBreakdownRequests, selectedRequestId, selectedBreakdownRequestId]);

  const lastProceedKeyRef = useRef<string>('');
  useEffect(() => {
    const syncKey = `${selectedBreakdownRequestId || ''}:${proceedNonce}`;
    const isProceedTriggered = proceedNonce > 0 && lastProceedKeyRef.current !== syncKey;
    if (selectedBreakdownRequestId || isProceedTriggered) {
      if (lastProceedKeyRef.current === syncKey) return;
      lastProceedKeyRef.current = syncKey;
      if (selectedBreakdownRequestId) {
        setSelectedRequestId(selectedBreakdownRequestId);
        handleSelectBreakdownRequest(selectedBreakdownRequestId, isProceedTriggered);
      } else if (isProceedTriggered && data) {
        setIsDirty(false);
        setSyncIndicatorState(typeof navigator !== 'undefined' && !navigator.onLine ? 'unsaved_offline' : 'up_to_date');
        setInternalDate(data.date || internalDate);
        setColumns(Array.isArray(data.columns) ? data.columns : []);
        setRows(Array.isArray(data.rows) ? data.rows : []);
        if (!lockedRhbRegion) {
          const nextReg = (data.region || '').trim();
          setSelectedRegionFilter(nextReg && nextReg.toLowerCase() !== 'all' && !nextReg.includes(',') ? nextReg : 'all');
        }
      }
    }
  }, [selectedBreakdownRequestId, proceedNonce]);

  const handleSelectBreakdownRequest = (reqId: string, resetDirtyAndFilters = false) => {
    setSelectedRequestId(reqId);
    const candidatePools = [
      ...(scopedBreakdownRequests || []),
      ...(breakdownRequests || []),
      ...(dspSourceRecords || [])
    ];
    const matched = candidatePools.find(r => r.id === reqId);
    if (!matched) {
      if (resetDirtyAndFilters && data) {
        setIsDirty(false);
        setSyncIndicatorState(typeof navigator !== 'undefined' && !navigator.onLine ? 'unsaved_offline' : 'up_to_date');
        setInternalDate(data.date || internalDate);
        setColumns(Array.isArray(data.columns) ? data.columns : []);
        setRows(Array.isArray(data.rows) ? data.rows : []);
      }
      return;
    }

    const resolvedName = resolveCanonicalEpssDspName(breakdownRequests || scopedBreakdownRequests || dspSourceRecords, matched);
    if (resolvedName) {
      setDspProjectName(resolvedName);
    }

    if (onSelectBreakdownRequest) {
      onSelectBreakdownRequest(reqId, matched);
    }

    if (resetDirtyAndFilters) {
      setIsDirty(false);
      setSyncIndicatorState(typeof navigator !== 'undefined' && !navigator.onLine ? 'unsaved_offline' : 'up_to_date');
      setSearchQuery('');
      setSelectedZone('all');
      setSelectedPackage('all');
      setSelectedHubFilter('all');
      setSelectedAutoRegions([]);
      setSelectedAutoFacilityIds([]);
    }

    if (matched.facilityMatrixData) {
      setInternalDate(matched.facilityMatrixData.date || internalDate);
      setColumns(Array.isArray(matched.facilityMatrixData.columns) ? matched.facilityMatrixData.columns : []);
      setRows(Array.isArray(matched.facilityMatrixData.rows) ? matched.facilityMatrixData.rows : []);
      if (!lockedRhbRegion) {
        const nextReg = (matched.facilityMatrixData.region || '').trim();
        if (nextReg && nextReg.toLowerCase() !== 'all' && !nextReg.includes(',')) {
          setSelectedRegionFilter(nextReg);
        } else {
          setSelectedRegionFilter('all');
        }
      }
      // Update Base Benchmarks dynamically from matched DSP dossier itemsIncluded
      if (matched.itemsIncluded && matched.itemsIncluded.length > 0) {
        const newBenchmarks: Record<string, number> = {};
        const colsToUse = matched.facilityMatrixData.columns || [];
        colsToUse.forEach((col: RegionBreakdownColumn) => {
          const item = matched.itemsIncluded.find(
            (i: any) =>
              (i.material || '').trim().toLowerCase() === (col.code || '').trim().toLowerCase() ||
              (i.description || '').trim().toLowerCase() === (col.name || '').trim().toLowerCase()
          );
          if (item && Number(item.quantity) > 0) {
            newBenchmarks[col.id] = Number(item.quantity);
            if (col.code) newBenchmarks[col.code] = Number(item.quantity);
          }
        });
        setItemBenchmarks(newBenchmarks);
      } else {
        setItemBenchmarks({});
      }
      setRecentlyLoadedToken(Date.now());
      showToast(`✨ Loaded exact source data from Request: ${matched.dspRefNumber || matched.subject}`);
      return;
    }

    if (matched.stage4MatrixData) {
      const s4 = matched.stage4MatrixData;
      const convertedCols: RegionBreakdownColumn[] = (s4.columns || []).map((c: any) => ({
        id: c.id,
        name: c.name,
        code: c.code
      }));
      const convertedRows: RegionBreakdownRow[] = (s4.rows || []).map((r: any, idx: number) => ({
        id: r.id || `mhf-s4-${idx}`,
        date: r.date || s4.date || internalDate,
        region: r.region || '',
        zone: r.zone || '',
        woreda: r.woreda || '',
        healthFacility: r.healthFacility || '',
        packages: r.packages || '',
        hub: r.plant || '',
        quantities: { ...(r.quantities || {}) }
      }));
      setInternalDate(s4.date || internalDate);
      if (convertedCols.length > 0) setColumns(convertedCols);
      setRows(convertedRows);
      setItemBenchmarks({});
      setRecentlyLoadedToken(Date.now());
      showToast(`✨ Loaded exact facility matrix from Request: ${matched.dspRefNumber || matched.subject}`);
      return;
    }

    if (matched.itemsIncluded && matched.itemsIncluded.length > 0) {
      const newCols: RegionBreakdownColumn[] = matched.itemsIncluded.map((item: any, idx: number) => ({
        id: `col-req-${idx}-${item.material}`,
        name: item.description,
        code: item.material
      }));
      setColumns(newCols);

      // SECURITY & BENCHMARK: Set EPSS Base Benchmark to EXACTLY the DSP quantity for each item
      const newBenchmarks: Record<string, number> = {};
      newCols.forEach(col => {
        const item = matched.itemsIncluded.find((i: any) => i.material === col.code);
        if (item && Number(item.quantity) > 0) {
          newBenchmarks[col.id] = Number(item.quantity);
          newBenchmarks[col.code] = Number(item.quantity);
        }
      });
      setItemBenchmarks(newBenchmarks);

      const reg = matched.targetedRegions?.[0] || matched.senderOrg || '';
      const initialRows: RegionBreakdownRow[] = matched.itemsIncluded.map((item: any, idx: number) => {
        const qtyObj: Record<string, number> = {};
        newCols.forEach((c) => {
          qtyObj[c.id] = 0;
        });

        return {
          id: `row-req-${idx}-${Date.now()}`,
          region: reg,
          zone: item.plant || '',
          woreda: '',
          hub: '',
          healthFacility: item.allocatedFacility || '',
          customerDescription: item.allocatedFacility || '',
          packages: '',
          quantities: qtyObj
        };
      });

      setRows(initialRows);
      setRecentlyLoadedToken(Date.now());
      notifyChange(internalDate, newCols, initialRows);
      showToast(`✨ Loaded exact source data from Request: ${matched.dspRefNumber}`);
    }
  };

  const handleAddEquipmentColumn = () => {
    if (!newColumnName.trim()) return;
    const colCode = newColumnCode.trim();
    const newCol: RegionBreakdownColumn = {
      id: `col-custom-${Date.now()}`,
      name: newColumnName.trim(),
      code: colCode
    };
    const updatedCols = [...columns, newCol];
    setColumns(updatedCols);
    
    const updatedRows = rows.map(r => ({
      ...r,
      quantities: { ...r.quantities, [newCol.id]: 0 }
    }));
    setRows(updatedRows);
    notifyChange(internalDate, updatedCols, updatedRows);
    setNewColumnName('');
    setNewColumnCode('');
    setIsColumnPickerOpen(false);
    showToast(`✓ Added equipment column "${newCol.name}"`);
  };

  const handleRemoveEquipmentColumn = (colId: string) => {
    if (columns.length <= 1) {
      alert('Must keep at least 1 equipment column.');
      return;
    }
    const updatedCols = columns.filter(c => c.id !== colId);
    setColumns(updatedCols);
    
    const updatedRows = rows.map(r => {
      const copy = { ...r.quantities };
      delete copy[colId];
      return { ...r, quantities: copy };
    });
    setRows(updatedRows);
    notifyChange(internalDate, updatedCols, updatedRows);
    showToast('✓ Removed equipment column');
  };

  const handleUpdateColumn = (colId: string, newName: string, newCode: string) => {
    const updated = columns.map(c => c.id === colId ? { ...c, name: newName, code: newCode } : c);
    setColumns(updated);
    notifyChange(internalDate, updated, rows);
  };

  // Sync external data changes (respecting dirty local edits unless user explicitly switches or remote isn't mid-edit)
  React.useEffect(() => {
    if (data && !isDirty) {
      if (data.date) setInternalDate(data.date);
      if (Array.isArray(data.columns)) setColumns(data.columns);
      if (Array.isArray(data.rows)) setRows(data.rows);
      if (data.lastEditedAt) setLastSyncedAtIso(data.lastEditedAt);
    }
  }, [data, isDirty]);

  const buildMatrixPayload = (newDate: string, newCols: RegionBreakdownColumn[], newRows: RegionBreakdownRow[]): RegionBreakdownMatrixData => {
    const baseRev = activeDraftRecord?.draftRevision || data?.draftRevision || 0;
    return {
      date: newDate,
      region: selectedRegionFilter !== 'all' ? selectedRegionFilter : (newRows[0]?.region || ''),
      columns: newCols,
      rows: newRows,
      lastEditedBy: currentUserName || activeDraftRecord?.lastEditedBy || data?.lastEditedBy || undefined,
      lastEditedByEmail: currentUserEmail || activeDraftRecord?.lastEditedByEmail || data?.lastEditedByEmail || undefined,
      lastEditedAt: new Date().toISOString(),
      draftRevision: baseRev + 1
    };
  };

  const notifyChange = (newDate: string, newCols: RegionBreakdownColumn[], newRows: RegionBreakdownRow[]) => {
    setIsDirty(true);
    setSyncIndicatorState(typeof navigator !== 'undefined' && !navigator.onLine ? 'unsaved_offline' : 'unsaved');
    if (onUpdateData) {
      onUpdateData(buildMatrixPayload(newDate, newCols, newRows));
    }
  };

  const handleManualSaveDraft = () => {
    const payload = buildMatrixPayload(internalDate, columns, rows);
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    setSyncIndicatorState(offline ? 'unsaved_offline' : 'saving');
    if (onSaveDraft) {
      onSaveDraft(payload);
    } else if (onUpdateData) {
      onUpdateData(payload);
      try {
        window.dispatchEvent(new CustomEvent('epss:force_save_dsp_now', { detail: { reason: 'Explicit Save Draft' } }));
      } catch {}
    }
    if (offline) {
      setIsDirty(true);
      showToast('⚠️ Saved locally (Offline). Changes are queued and will sync automatically when reconnected.');
    } else {
      setIsDirty(false);
      setLastSyncedAtIso(new Date().toISOString());
      showToast('✓ Draft saved & syncing to cloud!');
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Filtered rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter(r => {
      const matchSearch =
        !q ||
        r.healthFacility.toLowerCase().includes(q) ||
        r.zone.toLowerCase().includes(q) ||
        r.woreda.toLowerCase().includes(q) ||
        r.region.toLowerCase().includes(q) ||
        (r.hub || '').toLowerCase().includes(q);
      
      const matchScopeRegion =
        !isRhbScopedUser || !accessScope || !r.region || matchesRegionText(r.region, accessScope);
      const matchRegion =
        selectedRegionFilter === 'all' || regionNamesMatch(r.region, selectedRegionFilter);
      const matchZone = selectedZone === 'all' || r.zone.toLowerCase() === selectedZone.toLowerCase();
      const matchPkg = selectedPackage === 'all' || r.packages.toLowerCase() === selectedPackage.toLowerCase();
      const matchHub =
        selectedHubFilter === 'all' ||
        (selectedHubFilter === '__unmapped__'
          ? !r.hub || !r.hub.trim()
          : (r.hub || '').trim().toUpperCase() === selectedHubFilter.trim().toUpperCase());

      return matchSearch && matchScopeRegion && matchRegion && matchZone && matchPkg && matchHub;
    });
  }, [rows, searchQuery, selectedRegionFilter, selectedZone, selectedPackage, selectedHubFilter, isRhbScopedUser, accessScope]);

  useEffect(() => {
    if (onVisibleMatrixChange) {
      onVisibleMatrixChange({
        date: internalDate,
        region: selectedRegionFilter !== 'all' ? selectedRegionFilter : (filteredRows[0]?.region || ''),
        columns,
        rows: filteredRows
      });
    }
  }, [onVisibleMatrixChange, internalDate, selectedRegionFilter, columns, filteredRows]);

  const uniqueHubsInRows = useMemo(() => {
    return Array.from(new Set(rows.map(r => (r.hub || '').trim().toUpperCase()).filter(Boolean))).sort();
  }, [rows]);

  const tableRegionsOnly = useMemo(() => {
    const rawRegions = Array.from(new Set(rows.map(r => (r.region || '').trim()).filter(Boolean)));
    const hfRegions = extractHfRegions(hfListItems || []);
    if (hfRegions.length === 0) return rawRegions.sort();
    const mapped = new Set<string>();
    rawRegions.forEach(reg => {
      const resolved = resolveHfRegionName(reg, hfRegions);
      if (resolved) mapped.add(resolved);
    });
    return Array.from(mapped).sort();
  }, [rows, hfListItems]);

  // Effective Master HF list items (prop -> empty list)
  const masterHfItems = useMemo<HealthFacilityRecord[]>(() => {
    const base = hfListItems && hfListItems.length > 0 ? hfListItems : [];
    if (isRhbScopedUser && accessScope) {
      return base.filter(h => matchesRegionText(h.region, accessScope));
    }
    return base;
  }, [hfListItems, isRhbScopedUser, accessScope]);

  // Robust region normalization and matcher
  const isRegionMatch = (regA?: string, regB?: string) => regionNamesMatch(regA, regB);

  // Unique Regions derived strictly from HF Master Data List (removing out-of-facility regions)
  const uniqueRegions = useMemo(() => {
    if (isRhbScopedUser && lockedRhbRegion) {
      return [lockedRhbRegion];
    }
    const hfRegions = extractHfRegions(masterHfItems);
    if (hfRegions.length > 0) {
      return hfRegions;
    }
    // Fallback only to valid non-empty regions in current table rows if HF Master Data is not yet loaded
    return Array.from(
      new Set(rows.map(r => (r.region || '').trim()).filter(Boolean))
    ).sort();
  }, [rows, masterHfItems, isRhbScopedUser, lockedRhbRegion]);

  const uniqueZones = useMemo(() => {
    const set = new Set<string>();
    rows.forEach(r => {
      if (selectedRegionFilter === 'all' || isRegionMatch(r.region, selectedRegionFilter)) {
        if (r.zone) set.add(r.zone);
      }
    });
    masterHfItems.forEach(h => {
      if (selectedRegionFilter === 'all' || isRegionMatch(h.region, selectedRegionFilter)) {
        if (h.zoneDescription) set.add(h.zoneDescription);
      }
    });
    return Array.from(set);
  }, [rows, masterHfItems, selectedRegionFilter]);

  const uniquePackages = useMemo(() => Array.from(new Set(rows.map(r => r.packages).filter(Boolean))), [rows]);

  // Facilities from HF Master List matching selected region
  const availableMasterFacilities = useMemo(() => {
    if (!masterHfItems || masterHfItems.length === 0) return [];
    if (selectedRegionFilter === 'all') return masterHfItems;
    return masterHfItems.filter(h => isRegionMatch(h.region, selectedRegionFilter));
  }, [masterHfItems, selectedRegionFilter]);

  const getMasterFacilityKey = (hf: HealthFacilityRecord) => {
    if (hf.id) return hf.id;
    return `${(hf.region || '').trim()}::${(hf.zoneCode || hf.zoneDescription || '').trim()}::${(hf.woreda || hf.woredaDescription || '').trim()}::${(hf.customer || '').trim()}::${(hf.customerDescription || '').trim()}`;
  };

  const regionFacilityCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    uniqueRegions.forEach(reg => {
      counts[reg] = masterHfItems.filter(h => isRegionMatch(h.region, reg)).length;
    });
    return counts;
  }, [uniqueRegions, masterHfItems]);

  const autoPopulateCandidateFacilities = useMemo(() => {
    if (selectedAutoRegions.length > 0) {
      return masterHfItems.filter(h =>
        selectedAutoRegions.some(reg => isRegionMatch(h.region, reg))
      );
    }
    if (selectedRegionFilter !== 'all') {
      return masterHfItems.filter(h => isRegionMatch(h.region, selectedRegionFilter));
    }
    return masterHfItems;
  }, [masterHfItems, selectedAutoRegions, selectedRegionFilter]);

  const filteredAutoPopulateFacilities = useMemo(() => {
    const q = autoPopulateFacilitySearch.trim().toLowerCase();
    if (!q) return autoPopulateCandidateFacilities;
    return autoPopulateCandidateFacilities.filter(h =>
      (h.customerDescription || '').toLowerCase().includes(q) ||
      (h.customer || '').toLowerCase().includes(q) ||
      (h.region || '').toLowerCase().includes(q) ||
      (h.zoneDescription || h.zoneCode || '').toLowerCase().includes(q) ||
      (h.woredaDescription || h.woreda || '').toLowerCase().includes(q)
    );
  }, [autoPopulateCandidateFacilities, autoPopulateFacilitySearch]);

  const masterFacilityByKey = useMemo(() => {
    const map = new Map<string, HealthFacilityRecord>();
    masterHfItems.forEach(hf => {
      map.set(getMasterFacilityKey(hf), hf);
    });
    return map;
  }, [masterHfItems]);

  const selectedAutoFacilitiesList = useMemo(() => {
    return selectedAutoFacilityIds
      .map(id => masterFacilityByKey.get(id))
      .filter((hf): hf is HealthFacilityRecord => Boolean(hf));
  }, [selectedAutoFacilityIds, masterFacilityByKey]);

  const displayedDropdownFacilities = useMemo(() => {
    if (autoFacilityDropdownTab === 'selected') {
      const q = autoPopulateFacilitySearch.trim().toLowerCase();
      if (!q) return selectedAutoFacilitiesList;
      return selectedAutoFacilitiesList.filter(h =>
        (h.customerDescription || '').toLowerCase().includes(q) ||
        (h.customer || '').toLowerCase().includes(q) ||
        (h.region || '').toLowerCase().includes(q) ||
        (h.zoneDescription || h.zoneCode || '').toLowerCase().includes(q) ||
        (h.woredaDescription || h.woreda || '').toLowerCase().includes(q)
      );
    }
    return filteredAutoPopulateFacilities;
  }, [autoFacilityDropdownTab, autoPopulateFacilitySearch, selectedAutoFacilitiesList, filteredAutoPopulateFacilities]);

  useEffect(() => {
    if (!isAutoFacilityDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (autoFacilityDropdownRef.current && !autoFacilityDropdownRef.current.contains(e.target as Node)) {
        setIsAutoFacilityDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isAutoFacilityDropdownOpen]);

  // Column totals
  const columnTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    columns.forEach(col => {
      totals[col.id] = filteredRows.reduce((acc, row) => acc + (Number(row.quantities[col.id]) || 0), 0);
    });
    return totals;
  }, [columns, filteredRows]);

  const grandTotalUnits = useMemo(() => {
    return Object.values(columnTotals).reduce((sum, v) => sum + v, 0);
  }, [columnTotals]);

  // Evaluate over-allocation against EPSS Base Benchmark limits
  const overAllocatedColumns = useMemo(() => {
    const list: { col: RegionBreakdownColumn; total: number; base: number; excess: number }[] = [];
    columns.forEach(col => {
      const total = columnTotals[col.id] || 0;
      const base = getItemBenchmarkLimit(col);
      if (base !== null && total > base) {
        list.push({ col, total, base, excess: total - base });
      }
    });
    return list;
  }, [columns, columnTotals, itemBenchmarks, derivedDspBenchmarks]);

  const quotaReconciliation = useMemo(() => {
    return columns.map(col => {
      const assigned = columnTotals[col.id] || 0;
      const quota = getItemBenchmarkLimit(col);
      const remaining = quota !== null ? quota - assigned : null;
      const status: 'over' | 'exact' | 'under' | 'uncapped' =
        quota === null
          ? 'uncapped'
          : assigned > quota
            ? 'over'
            : assigned === quota
              ? 'exact'
              : 'under';
      return { col, assigned, quota, remaining, status };
    });
  }, [columns, columnTotals, itemBenchmarks, derivedDspBenchmarks]);

  const facilityValidation = useMemo(() => {
    const hfRegions = extractHfRegions(hfListItems || []);
    const invalidRegionRowIds = new Set<string>();
    const unmatchedFacilityRowIds = new Set<string>();
    const invalidRegionRows: { rowId: string; rowIdx: number; region: string; facility: string }[] = [];
    const unmatchedFacilityRows: { rowId: string; rowIdx: number; region: string; facility: string }[] = [];

    filteredRows.forEach((r, idx) => {
      const reg = (r.region || '').trim();
      const fac = (r.healthFacility || r.customerDescription || '').trim();
      if (hfRegions.length > 0 && reg) {
        const matchedReg = resolveHfRegionName(reg, hfRegions);
        if (!matchedReg) {
          invalidRegionRowIds.add(r.id);
          invalidRegionRows.push({ rowId: r.id, rowIdx: idx + 1, region: reg, facility: fac });
        }
      }
      if (masterHfItems.length > 0 && fac) {
        const normFac = fac.toLowerCase();
        const foundHf = masterHfItems.find(h => {
          const desc = (h.customerDescription || '').trim().toLowerCase();
          const cust = (h.customer || '').trim().toLowerCase();
          const regOk = !reg || isRegionMatch(h.region, reg);
          return regOk && (desc === normFac || cust === normFac || desc.includes(normFac) || normFac.includes(desc));
        });
        if (!foundHf) {
          unmatchedFacilityRowIds.add(r.id);
          unmatchedFacilityRows.push({ rowId: r.id, rowIdx: idx + 1, region: reg, facility: fac });
        }
      }
    });

    return {
      invalidRegionRowIds,
      unmatchedFacilityRowIds,
      invalidRegionRows,
      unmatchedFacilityRows
    };
  }, [filteredRows, hfListItems, masterHfItems]);

  // Auto Rebalance / Trim handler to meet EPSS Base Benchmarks
  const handleAutoTrimToBaseBenchmark = () => {
    const updatedRows = rows.map(r => {
      const newQ = { ...r.quantities };
      columns.forEach(col => {
        const base = getItemBenchmarkLimit(col);
        const total = columnTotals[col.id] || 0;
        if (base !== null && total > base && rows.length > 0) {
          const currentVal = newQ[col.id] || 0;
          if (currentVal > 0) {
            const ratio = base / total;
            newQ[col.id] = Math.max(0, Math.floor(currentVal * ratio));
          }
        }
      });
      return { ...r, quantities: newQ };
    });
    setRows(updatedRows);
    notifyChange(internalDate, columns, updatedRows);
    showToast('⚡ Auto-rebalanced breakdown quantities to match EPSS Base Benchmarks!');
  };

  // Cell change handler with MOH-to-RHB Benchmark alarm check
  const handleCellChange = (rowId: string, colId: string, value: string) => {
    const num = value === '' ? 0 : Math.max(0, Number(value));
    const updatedRows = rows.map(r => {
      if (r.id === rowId) {
        return {
          ...r,
          quantities: {
            ...r.quantities,
            [colId]: isNaN(num) ? 0 : num
          }
        };
      }
      return r;
    });

    // Check if cell edit causes or maintains over-allocation (scoped to selected region filter)
    const targetCol = columns.find(c => c.id === colId);
    if (targetCol) {
      const colBase = getItemBenchmarkLimit(targetCol);
      const scopedRows = selectedRegionFilter === 'all'
        ? updatedRows
        : updatedRows.filter(r => isRegionNameMatch(r.region, selectedRegionFilter));
      const newTotal = scopedRows.reduce((sum, r) => sum + (Number(r.quantities[colId]) || 0), 0);
      if (colBase !== null && newTotal > colBase) {
        triggerBenchmarkAlarmSound();
        showToast(`🚨 ALARM: Total for "${targetCol.name}" (${newTotal}) EXCEEDS Base Quantity (${colBase}) by +${newTotal - colBase} units!`);
      }
    }

    setRows(updatedRows);
    notifyChange(internalDate, columns, updatedRows);
  };

  // Automatically fill table rows with health facilities matching the chosen Region from HF Master Data List
  const handleAutoPopulateRegionFacilities = (targetRegion: string) => {
    if (!targetRegion || targetRegion === 'all') {
      alert('Please select a specific region (e.g. Oromia, Amhara, Tigray, etc.) first from the Region dropdown.');
      return;
    }

    const matchedFacilities = masterHfItems.filter(h => isRegionMatch(h.region, targetRegion));
    if (matchedFacilities.length === 0) {
      showToast(`⚠️ No health facilities found for ${targetRegion} in HF Master Data list.`);
      return;
    }

    setIsEditingMode(true);
    const newRows: RegionBreakdownRow[] = matchedFacilities.map((hf, idx) => {
      const rowQuantities: Record<string, number> = {};
      columns.forEach(col => {
        rowQuantities[col.id] = 0;
      });

      const facilityNameOnly = resolveFacilityNameOnly(hf.customerDescription, undefined, '');
      return {
        id: `row-auto-${targetRegion.toLowerCase().replace(/\s+/g, '-')}-${idx}-${Date.now()}`,
        region: hf.region || targetRegion,
        zone: hf.zoneDescription || hf.zoneCode || '',
        woreda: hf.woredaDescription || hf.woreda || '',
        hub: hf.deliveringPlant || '',
        healthFacility: facilityNameOnly,
        customerDescription: facilityNameOnly,
        packages: '',
        quantities: rowQuantities
      };
    });

    setRows(newRows);
    notifyChange(internalDate, columns, newRows);
    showToast(`✓ Auto-filled ${newRows.length} facilities & customer descriptions for ${targetRegion} from HF Master List!`);
  };

  // Clear all populated facility rows from matrix table (RHB Clear All feature)
  const handleClearAllFacilities = () => {
    setRows([]);
    setSelectedAutoRegions([]);
    setSelectedAutoFacilityIds([]);
    setAutoPopulateFacilitySearch('');
    setSelectedRegionFilter(lockedRhbRegion || 'all');
    setSelectedZone('all');
    setSearchQuery('');
    notifyChange(internalDate, columns, []);
    showToast('✓ Cleared all facility rows from the matrix table.');
  };

  const handleToggleAutoRegion = (regionName: string) => {
    setSelectedAutoRegions(prev => {
      const exists = prev.some(r => r.toLowerCase() === regionName.toLowerCase());
      if (exists) {
        return prev.filter(r => r.toLowerCase() !== regionName.toLowerCase());
      }
      return [...prev, regionName];
    });
  };

  const handleSelectAllAutoRegions = () => {
    const withFacilities = uniqueRegions.filter(r => (regionFacilityCounts[r] || 0) > 0);
    setSelectedAutoRegions(withFacilities.length > 0 ? withFacilities : [...uniqueRegions]);
  };

  const handleClearAutoSelectionOnly = () => {
    setSelectedAutoRegions([]);
    setSelectedAutoFacilityIds([]);
    setAutoPopulateFacilitySearch('');
  };

  const handleToggleAutoFacility = (facKey: string) => {
    setSelectedAutoFacilityIds(prev =>
      prev.includes(facKey) ? prev.filter(id => id !== facKey) : [...prev, facKey]
    );
  };

  const handleSelectAllMatchingAutoFacilities = () => {
    const allKeys = filteredAutoPopulateFacilities.map(hf => getMasterFacilityKey(hf));
    setSelectedAutoFacilityIds(prev => Array.from(new Set([...prev, ...allKeys])));
  };

  const handleDeselectAllMatchingAutoFacilities = () => {
    const matchingKeySet = new Set(
      filteredAutoPopulateFacilities.map(hf => getMasterFacilityKey(hf))
    );
    setSelectedAutoFacilityIds(prev => prev.filter(id => !matchingKeySet.has(id)));
  };

  // Multi-select Auto-Populate (supports 2+ regions or 2+ facilities in one go)
  const handleAutoPopulateMultiFacilities = (mode: 'replace' | 'append' = 'replace') => {
    let targetFacilities: HealthFacilityRecord[] = [];

    if (selectedAutoFacilityIds.length > 0) {
      const selectedKeySet = new Set(selectedAutoFacilityIds);
      targetFacilities = masterHfItems.filter(hf =>
        selectedKeySet.has(getMasterFacilityKey(hf))
      );
    } else if (selectedAutoRegions.length > 0) {
      targetFacilities = masterHfItems.filter(h =>
        selectedAutoRegions.some(reg => isRegionMatch(h.region, reg))
      );
    } else if (selectedRegionFilter !== 'all') {
      targetFacilities = masterHfItems.filter(h => isRegionMatch(h.region, selectedRegionFilter));
    }

    if (targetFacilities.length === 0) {
      showToast('⚠️ Please select at least 1 region or 2+ facilities from the HF Master List first.');
      return;
    }

    setIsEditingMode(true);
    const stamp = Date.now();
    const mappedNewRows: RegionBreakdownRow[] = targetFacilities.map((hf, idx) => {
      const existingMatch = rows.find(
        r =>
          (hf.customer && r.healthFacility === hf.customer) ||
          (hf.customerDescription &&
            (r.customerDescription || r.healthFacility || '').trim().toLowerCase() ===
              hf.customerDescription.trim().toLowerCase())
      );

      const rowQuantities: Record<string, number> = {};
      columns.forEach(col => {
        rowQuantities[col.id] = existingMatch?.quantities?.[col.id] ?? 0;
      });

      const regionLabel = hf.region || selectedAutoRegions[0] || '';
      const facilityNameOnly = resolveFacilityNameOnly(hf.customerDescription, undefined, '');
      return {
        id: `row-auto-multi-${regionLabel.toLowerCase().replace(/\s+/g, '-')}-${idx}-${stamp}`,
        region: regionLabel,
        zone: hf.zoneDescription || hf.zoneCode || '',
        woreda: hf.woredaDescription || hf.woreda || '',
        hub: hf.deliveringPlant || '',
        healthFacility: facilityNameOnly,
        customerDescription: facilityNameOnly,
        packages: existingMatch?.packages || '',
        quantities: rowQuantities
      };
    });

    let finalRows: RegionBreakdownRow[];
    if (mode === 'append') {
      const existingSignatures = new Set(
        rows.map(r => `${(r.region || '').toLowerCase()}::${(r.customerDescription || r.healthFacility || '').trim().toLowerCase()}`)
      );
      const uniqueAdditions = mappedNewRows.filter(nr => {
        const sig = `${(nr.region || '').toLowerCase()}::${(nr.customerDescription || nr.healthFacility || '').trim().toLowerCase()}`;
        return !existingSignatures.has(sig);
      });
      finalRows = [...rows, ...uniqueAdditions];
    } else {
      finalRows = mappedNewRows;
    }

    const distinctRegionsCount = new Set(finalRows.map(r => r.region).filter(Boolean)).size;
    setSelectedRegionFilter(lockedRhbRegion || 'all');
    setRows(finalRows);
    notifyChange(internalDate, columns, finalRows);
    showToast(
      `✓ ${mode === 'append' ? 'Appended' : 'Auto-populated'} ${mappedNewRows.length} facilities across ${distinctRegionsCount} region(s)!`
    );
  };

  // Row field change
  const handleRowFieldChange = (rowId: string, field: keyof Omit<RegionBreakdownRow, 'quantities'>, value: string) => {
    const updatedRows = rows.map(r => {
      if (r.id === rowId) {
        const updatedRow = { ...r, [field]: value };

        // 1. When Region is selected:
        // Automatically filter and assign Customer Description, Facility Name, Zone, & Woreda strictly from HF Master data list for selected region
        if (field === 'region') {
          const regionFacilities = masterHfItems.filter(h => isRegionMatch(h.region, value));
          if (regionFacilities.length > 0) {
            const firstHf = regionFacilities[0];
            if (firstHf.region) {
              updatedRow.region = firstHf.region;
            }
            const facilityNameOnly = resolveFacilityNameOnly(firstHf.customerDescription, undefined, '');
            updatedRow.customerDescription = facilityNameOnly;
            updatedRow.healthFacility = facilityNameOnly;
            updatedRow.zone = firstHf.zoneDescription || firstHf.zoneCode || '';
            updatedRow.woreda = firstHf.woredaDescription || firstHf.woreda || '';
            updatedRow.hub = (firstHf.deliveringPlant && firstHf.deliveringPlant !== 'HO01') ? firstHf.deliveringPlant : '';
          } else {
            updatedRow.customerDescription = '';
            updatedRow.healthFacility = '';
            updatedRow.zone = '';
            updatedRow.woreda = '';
            updatedRow.hub = '';
          }
        }

        // 2. When Customer Description is selected:
        // Automatically populate Zone, Woreda, and Name of health facility strictly from matching HF in selected region
        if (field === 'customerDescription' && masterHfItems.length > 0) {
          const regionFacilities = masterHfItems.filter(h => isRegionMatch(h.region, r.region));
          const matchedHf = regionFacilities.find(
            h => (h.customerDescription && h.customerDescription.trim().toLowerCase() === value.trim().toLowerCase()) ||
                 (h.customer && h.customer === value)
          ) || masterHfItems.find(
            h => (h.customerDescription && h.customerDescription.trim().toLowerCase() === value.trim().toLowerCase()) ||
                 (h.customer && h.customer === value)
          );

          if (matchedHf) {
            const facilityNameOnly = resolveFacilityNameOnly(matchedHf.customerDescription, value);
            updatedRow.customerDescription = facilityNameOnly;
            updatedRow.healthFacility = facilityNameOnly;
            if (matchedHf.region) {
              updatedRow.region = matchedHf.region;
            }
            updatedRow.zone = matchedHf.zoneDescription || matchedHf.zoneCode || r.zone;
            updatedRow.woreda = matchedHf.woredaDescription || matchedHf.woreda || r.woreda;
            const dp = matchedHf.deliveringPlant;
            updatedRow.hub = (dp && dp !== 'HO01') ? dp : (r.hub && r.hub !== 'HO01' ? r.hub : '');
          } else {
            const cleanValue = stripFacilityIdSuffix(value);
            updatedRow.customerDescription = cleanValue;
            updatedRow.healthFacility = cleanValue;
          }
        }

        // 3. When Name of health facility is selected:
        if (field === 'healthFacility' && masterHfItems.length > 0) {
          const regionFacilities = masterHfItems.filter(h => isRegionMatch(h.region, r.region));
          const matchedHf = regionFacilities.find(
            h => h.customer === value ||
                 (h.customerDescription && h.customerDescription.trim().toLowerCase() === value.trim().toLowerCase())
          ) || masterHfItems.find(
            h => h.customer === value ||
                 (h.customerDescription && h.customerDescription.trim().toLowerCase() === value.trim().toLowerCase())
          );

          if (matchedHf) {
            const facilityNameOnly = resolveFacilityNameOnly(matchedHf.customerDescription, value);
            updatedRow.customerDescription = facilityNameOnly;
            updatedRow.healthFacility = facilityNameOnly;
            if (matchedHf.region) {
              updatedRow.region = matchedHf.region;
            }
            updatedRow.zone = matchedHf.zoneDescription || matchedHf.zoneCode || r.zone;
            updatedRow.woreda = matchedHf.woredaDescription || matchedHf.woreda || r.woreda;
            const dp = matchedHf.deliveringPlant;
            updatedRow.hub = (dp && dp !== 'HO01') ? dp : (r.hub && r.hub !== 'HO01' ? r.hub : '');
          } else {
            const cleanValue = stripFacilityIdSuffix(value);
            updatedRow.healthFacility = cleanValue;
          }
        }

        return updatedRow;
      }
      return r;
    });
    setRows(updatedRows);
    notifyChange(internalDate, columns, updatedRows);
  };

  // Add new row
  const handleAddRow = () => {
    setIsEditingMode(true);
    const defaultReg = selectedRegionFilter !== 'all' ? selectedRegionFilter : '';
    const facilitiesInReg = defaultReg ? masterHfItems.filter(h => isRegionMatch(h.region, defaultReg)) : [];
    const firstFacility = facilitiesInReg[0];

    const newRow: RegionBreakdownRow = {
      id: `row-${Date.now()}`,
      region: defaultReg,
      zone: firstFacility?.zoneDescription || firstFacility?.zoneCode || '',
      woreda: firstFacility?.woredaDescription || firstFacility?.woreda || '',
      hub: firstFacility?.deliveringPlant || '',
      healthFacility: resolveFacilityNameOnly(firstFacility?.customerDescription, undefined, ''),
      packages: '',
      quantities: {}
    };
    columns.forEach(col => {
      newRow.quantities[col.id] = 0;
    });
    const updated = [...rows, newRow];
    setRows(updated);
    notifyChange(internalDate, columns, updated);
    showToast('✓ Added blank facility row');
  };

  // Quick Add Equipment Column
  const handleQuickAddColumn = (colName?: string, colCode?: string) => {
    setIsEditingMode(true);
    let name = colName;
    let code = colCode;
    if (!name) {
      const input = window.prompt('Enter new Equipment / Facility Column Name (e.g. Oxygen Concentrator, Patient Monitor):');
      if (!input || !input.trim()) return;
      name = input.trim();
    }
    if (!code) {
      code = '';
    }

    const newCol: RegionBreakdownColumn = {
      id: `col-custom-${Date.now()}`,
      name: name,
      code: code
    };
    const updatedCols = [...columns, newCol];
    setColumns(updatedCols);
    
    const updatedRows = rows.map(r => ({
      ...r,
      quantities: { ...r.quantities, [newCol.id]: 0 }
    }));
    setRows(updatedRows);
    notifyChange(internalDate, updatedCols, updatedRows);
    showToast(`✓ Added new column "${newCol.name}" to table matrix`);
  };

  // Remove row
  const handleRemoveRow = (rowId: string) => {
    if (rows.length <= 1) {
      alert('Cannot remove the last remaining row.');
      return;
    }
    const updated = rows.filter(r => r.id !== rowId);
    setRows(updated);
    notifyChange(internalDate, columns, updated);
  };

  // Export to Excel in exact format matching active template (Item Aggregation by Hub, EPSS, or RHB)
  const handleExportExcel = () => {
    const aoa: any[][] = [];
    const fmt = matrixTemplateFormat;

    // Row 1: Date
    aoa.push(['Date', internalDate]);

    // Row 2: Top Tier Headers
    if (fmt === 'item') {
      aoa.push(['⬡', ...columns.map(c => c.name)]);
      aoa.push(['⬡', ...columns.map(c => c.code)]);
      
      // Calculate Hub Aggregations
      const hubAgg: Record<string, Record<string, number>> = {};
      filteredRows.forEach(r => {
        const hubCode = (r.hub && r.hub !== 'HO01') ? r.hub : '-';
        if (!hubAgg[hubCode]) hubAgg[hubCode] = {};
        columns.forEach(c => {
          hubAgg[hubCode][c.id] = (hubAgg[hubCode][c.id] || 0) + (Number(r.quantities[c.id]) || 0);
        });
      });

      Object.keys(hubAgg).forEach(hCode => {
        aoa.push([
          hCode,
          ...columns.map(c => hubAgg[hCode][c.id] || 0)
        ]);
      });

      aoa.push([
        'TOTAL',
        ...columns.map(c => columnTotals[c.id] || 0)
      ]);
    } else if (fmt === 'epss' || fmt === 'submit-breakdown-to-moh') {
      aoa.push([
        'Region',
        'Zone',
        'Woreda',
        'Name of health facility',
        'List of Packages',
        ...(activeHubMapped ? ['HUB'] : []),
        ...columns.map(c => c.name)
      ]);
      aoa.push([
        '',
        '',
        '',
        '',
        'List of Packages',
        ...(activeHubMapped ? [''] : []),
        ...columns.map(c => c.code)
      ]);
      filteredRows.forEach(r => {
        aoa.push([
          r.region,
          r.zone,
          r.woreda,
          resolveFacilityNameOnly(r.healthFacility, r.customerDescription),
          r.packages || '',
          ...(activeHubMapped ? [r.hub || ''] : []),
          ...columns.map(c => {
            const val = r.quantities[c.id];
            return val === 0 ? '' : (val ?? '');
          })
        ]);
      });
      aoa.push([
        'TOTAL',
        '',
        '',
        `${filteredRows.length} Facilities`,
        '',
        ...columns.map(c => columnTotals[c.id] || 0)
      ]);
    } else {
      aoa.push([
        'Region',
        'Zone',
        'Woreda',
        'Customer Description',
        'List of Packeges',
        ...columns.map(c => c.name)
      ]);
      aoa.push([
        '',
        '',
        '',
        '',
        'List of Packeges',
        ...columns.map(c => c.code)
      ]);
      filteredRows.forEach(r => {
        aoa.push([
          r.region,
          r.zone,
          r.woreda,
          resolveFacilityNameOnly(r.customerDescription, r.healthFacility),
          r.packages || '',
          ...columns.map(c => {
            const val = r.quantities[c.id];
            return val === 0 ? '' : (val ?? '');
          })
        ]);
      });
      aoa.push([
        'TOTAL',
        '',
        '',
        `${filteredRows.length} Facilities`,
        '',
        ...columns.map(c => columnTotals[c.id] || 0)
      ]);
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    ws['!cols'] = fmt === 'item' ? [
      { wch: 14 },
      ...columns.map(() => ({ wch: 24 }))
    ] : (fmt === 'epss' || fmt === 'submit-breakdown-to-moh') ? [
      { wch: 14 },
      { wch: 16 },
      { wch: 10 },
      { wch: 32 },
      { wch: 18 },
      ...columns.map(() => ({ wch: 22 }))
    ] : [
      { wch: 14 },
      { wch: 16 },
      { wch: 10 },
      { wch: 32 },
      { wch: 18 },
      { wch: 14 },
      ...columns.map(() => ({ wch: 22 }))
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Facility Breakdown');
    const filenameLabel = fmt === 'item' ? 'Item_Aggregation' : fmt === 'submit-breakdown-to-moh' ? 'Submit_Breakdown_To_MOH' : fmt === 'epss' ? 'EPSS_Submission' : fmt === 'dsp-received-from-moh' ? 'DSP_Received_From_MOH' : 'RHB_Breakdown';
    const filename = `DSP_${filenameLabel}_${selectedRegionFilter !== 'all' ? selectedRegionFilter : 'All_Regions'}_${internalDate}.xlsx`;
    XLSX.writeFile(wb, filename);
    showToast(`✓ Exported ${filename}`);
  };

  // Offline Excel Round-Trip ("Resume from Excel"): parse uploaded workbook & validate against HF Master
  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        showToast('⚠️ Empty workbook — no sheets found.');
        return;
      }
      const aoa: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { header: 1, defval: '' }) as any[][];
      if (!aoa || aoa.length < 2) {
        showToast('⚠️ Could not read header rows from Excel file.');
        return;
      }

      // Extract optional Date row on row 0
      let parsedDate = internalDate;
      let headerRowIdx = 0;
      const r0First = String(aoa[0]?.[0] || '').trim().toLowerCase();
      if (r0First === 'date' && aoa[0]?.[1]) {
        const rawDate = String(aoa[0][1]).trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(rawDate)) parsedDate = rawDate.slice(0, 10);
        headerRowIdx = 1;
      }
      // Scan up to row 4 for header row containing "Region" or "Name of health facility" / "Customer Description"
      for (let i = headerRowIdx; i < Math.min(aoa.length, 5); i++) {
        const cells = (aoa[i] || []).map((c: any) => String(c || '').trim().toLowerCase());
        if (cells.includes('region') || cells.some(c => c.includes('health facility') || c.includes('customer description'))) {
          headerRowIdx = i;
          break;
        }
      }

      const headerRow = (aoa[headerRowIdx] || []).map((c: any) => String(c || '').trim());
      const nextRow = (aoa[headerRowIdx + 1] || []).map((c: any) => String(c || '').trim());
      const hasSecondCodeRow =
        nextRow.length > 0 &&
        !nextRow[0] &&
        !nextRow[1] &&
        nextRow.some((cell, cIdx) => cIdx >= 4 && Boolean(cell) && !/^\d+(\.\d+)?$/.test(cell));

      const codeRow = hasSecondCodeRow ? nextRow : [];
      const dataStartIdx = headerRowIdx + (hasSecondCodeRow ? 2 : 1);

      const findColIdx = (preds: ((s: string) => boolean)[]) =>
        headerRow.findIndex(h => {
          const low = h.toLowerCase();
          return preds.some(p => p(low));
        });

      const idxRegion = findColIdx([s => s === 'region']);
      const idxZone = findColIdx([s => s === 'zone']);
      const idxWoreda = findColIdx([s => s === 'woreda']);
      const idxFacility = findColIdx([s => s.includes('health facility'), s => s.includes('customer description'), s => s === 'facility']);
      const idxPackages = findColIdx([s => s.includes('pack')]);
      const idxHub = findColIdx([s => s === 'hub' || s === 'epss hub']);
      const idxDateCol = findColIdx([s => s === 'date']);
      const idxSn = findColIdx([s => s === 's/n' || s === 'sn' || s === '#']);

      const metaIndices = new Set([idxRegion, idxZone, idxWoreda, idxFacility, idxPackages, idxHub, idxDateCol, idxSn].filter(i => i >= 0));
      const equipColMappings: { excelIdx: number; col: RegionBreakdownColumn }[] = [];
      const resolvedColumns: RegionBreakdownColumn[] = [...columns];

      headerRow.forEach((hName, cIdx) => {
        if (metaIndices.has(cIdx)) return;
        const cleanName = hName.trim();
        const cleanCode = (codeRow[cIdx] || '').trim();
        if (!cleanName || cleanName.toLowerCase() === 'row total' || cleanName.toLowerCase() === 'total') return;

        let matchedCol = resolvedColumns.find(
          c =>
            (cleanCode && c.code && c.code.trim().toLowerCase() === cleanCode.toLowerCase()) ||
            c.name.trim().toLowerCase() === cleanName.toLowerCase()
        );
        if (!matchedCol) {
          matchedCol = {
            id: `col-xls-${Date.now()}-${cIdx}`,
            name: cleanName,
            code: cleanCode
          };
          resolvedColumns.push(matchedCol);
        }
        equipColMappings.push({ excelIdx: cIdx, col: matchedCol });
      });

      if (equipColMappings.length === 0) {
        showToast('⚠️ No equipment quantity columns detected in the uploaded spreadsheet.');
        return;
      }

      const hfRegions = extractHfRegions(hfListItems || []);
      const parsedRows: RegionBreakdownRow[] = [];
      const unmatchedRegionRows: { rowIdx: number; rawRegion: string; facility: string }[] = [];
      const unmatchedFacilityRows: { rowIdx: number; region: string; rawFacility: string }[] = [];
      let matchedFacilityCount = 0;

      for (let rIdx = dataStartIdx; rIdx < aoa.length; rIdx++) {
        const rawRow = aoa[rIdx] || [];
        const firstNonEmpty = rawRow.find(c => String(c || '').trim() !== '');
        if (!firstNonEmpty) continue;
        const firstStr = String(rawRow[0] || '').trim().toUpperCase();
        if (firstStr === 'TOTAL' || firstStr.startsWith('GRAND TOTAL')) break;

        const rawRegion = idxRegion >= 0 ? String(rawRow[idxRegion] || '').trim() : '';
        const rawZone = idxZone >= 0 ? String(rawRow[idxZone] || '').trim() : '';
        const rawWoreda = idxWoreda >= 0 ? String(rawRow[idxWoreda] || '').trim() : '';
        const rawFacility = idxFacility >= 0 ? String(rawRow[idxFacility] || '').trim() : '';
        const rawPkg = idxPackages >= 0 ? String(rawRow[idxPackages] || '').trim() : '';
        const rawHub = idxHub >= 0 ? String(rawRow[idxHub] || '').trim() : '';

        if (!rawRegion && !rawFacility) continue;

        let canonicalRegion = rawRegion;
        if (hfRegions.length > 0 && rawRegion) {
          const hit = resolveHfRegionName(rawRegion, hfRegions);
          if (hit) canonicalRegion = hit;
          else unmatchedRegionRows.push({ rowIdx: rIdx + 1, rawRegion, facility: rawFacility });
        }

        const normFac = rawFacility.toLowerCase();
        const matchedHf = masterHfItems.find(h => {
          const desc = (h.customerDescription || '').trim().toLowerCase();
          const cust = (h.customer || '').trim().toLowerCase();
          const regOk = !canonicalRegion || isRegionMatch(h.region, canonicalRegion);
          return regOk && normFac && (desc === normFac || cust === normFac);
        });

        if (matchedHf) {
          matchedFacilityCount += 1;
        } else if (masterHfItems.length > 0 && rawFacility) {
          unmatchedFacilityRows.push({ rowIdx: rIdx + 1, region: canonicalRegion || rawRegion, rawFacility });
        }

        const quantities: Record<string, number> = {};
        resolvedColumns.forEach(c => { quantities[c.id] = 0; });
        equipColMappings.forEach(({ excelIdx, col }) => {
          const num = Number(rawRow[excelIdx]);
          quantities[col.id] = !isNaN(num) && num > 0 ? num : 0;
        });

        const cleanFac = resolveFacilityNameOnly(matchedHf?.customerDescription, rawFacility, rawFacility);
        parsedRows.push({
          id: `row-xls-${Date.now()}-${rIdx}`,
          date: parsedDate,
          region: canonicalRegion || matchedHf?.region || '',
          zone: matchedHf?.zoneDescription || matchedHf?.zoneCode || rawZone,
          woreda: matchedHf?.woredaDescription || matchedHf?.woreda || rawWoreda,
          hub: (matchedHf?.deliveringPlant && matchedHf.deliveringPlant !== 'HO01' ? matchedHf.deliveringPlant : rawHub) || '',
          healthFacility: cleanFac,
          customerDescription: cleanFac,
          packages: rawPkg,
          quantities
        });
      }

      if (parsedRows.length === 0) {
        showToast('⚠️ No valid facility rows found in uploaded Excel sheet.');
        return;
      }

      setExcelImportPreview({
        fileName: file.name,
        date: parsedDate,
        columns: resolvedColumns,
        rows: parsedRows,
        matchedFacilityCount,
        unmatchedRegionRows,
        unmatchedFacilityRows
      });
    } catch (err) {
      console.error('Excel import parse error:', err);
      showToast('❌ Could not parse Excel file. Please upload a valid .xlsx, .xls, or .csv breakdown sheet.');
    }
  };

  const applyExcelImportPreview = (mode: 'replace' | 'merge') => {
    if (!excelImportPreview) return;
    setIsEditingMode(true);
    let nextRows: RegionBreakdownRow[] = [];
    if (mode === 'replace') {
      nextRows = excelImportPreview.rows;
    } else {
      const existingByKey = new Map(
        rows.map(r => [`${(r.region || '').trim().toLowerCase()}::${(r.healthFacility || r.customerDescription || '').trim().toLowerCase()}`, r])
      );
      const mergedMap = new Map<string, RegionBreakdownRow>();
      rows.forEach(r => {
        mergedMap.set(`${(r.region || '').trim().toLowerCase()}::${(r.healthFacility || r.customerDescription || '').trim().toLowerCase()}`, r);
      });
      excelImportPreview.rows.forEach(imp => {
        const key = `${(imp.region || '').trim().toLowerCase()}::${(imp.healthFacility || imp.customerDescription || '').trim().toLowerCase()}`;
        const prevRow = existingByKey.get(key);
        mergedMap.set(key, prevRow ? { ...prevRow, packages: imp.packages || prevRow.packages, quantities: { ...prevRow.quantities, ...imp.quantities } } : imp);
      });
      nextRows = Array.from(mergedMap.values());
    }
    setInternalDate(excelImportPreview.date);
    setColumns(excelImportPreview.columns);
    setRows(nextRows);
    notifyChange(excelImportPreview.date, excelImportPreview.columns, nextRows);
    showToast(`✓ Resumed draft from Excel (${excelImportPreview.rows.length} facility rows ${mode === 'replace' ? 'loaded' : 'merged'})!`);
    setExcelImportPreview(null);
  };

  // Export to CSV matching the full matrix columns
  const handleExportCSV = () => {
    const esc = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headerRow1 = [
      'S/N',
      'Date',
      'Region',
      'Zone',
      'Woreda',
      'Name of health facility',
      'List of Packages',
      ...(effectiveShowHubColumn && isHubMapped ? ['HUB'] : []),
      ...columns.map(c => c.name)
    ];
    const headerRow2 = [
      '',
      '',
      '',
      '',
      '',
      '',
      'List of Packages',
      ...(effectiveShowHubColumn && isHubMapped ? ['HUB'] : []),
      ...columns.map(c => c.code)
    ];
    const bodyRows = filteredRows.map((r, idx) => [
      idx + 1,
      esc(r.date || internalDate),
      esc(r.region),
      esc(r.zone),
      esc(r.woreda),
      esc(resolveFacilityNameOnly(r.healthFacility, r.customerDescription)),
      esc(r.packages || ''),
      ...(effectiveShowHubColumn && isHubMapped ? [esc(r.hub || '')] : []),
      ...columns.map(c => Number(r.quantities[c.id]) || 0)
    ].join(','));

    const csvContent = [
      headerRow1.map(esc).join(','),
      headerRow2.map(esc).join(','),
      ...bodyRows
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Facility_Breakdown_Matrix_${selectedRegionFilter !== 'all' ? selectedRegionFilter : 'All_Regions'}_${internalDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('✓ Exported CSV matrix');
  };

  // Download official blank template
  const handleDownloadTemplate = () => {
    const fmt = matrixTemplateFormat;
    const aoa: any[][] = fmt === 'item' ? [
      ['Hub', ...columns.map(c => c.name)],
      ['', ...columns.map(c => c.code)]
    ] : fmt === 'submit-breakdown-to-moh' ? [
      [
        'Region', 'Zone', 'Woreda', 'Name of health facility', 'List of Packages',
        ...columns.map(c => c.name)
      ],
      [
        '', '', '', '', 'List of Packages',
        ...columns.map(c => c.code)
      ]
    ] : [
      [
        'Region', 'Zone', 'Woreda', 'Name of health facility', 'List of Packages', 'HUB',
        ...columns.map(c => c.name)
      ],
      [
        '', '', '', '', 'List of Packages', '',
        ...columns.map(c => c.code)
      ]
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = fmt === 'item' ? [
      { wch: 14 }, ...columns.map(() => ({ wch: 22 }))
    ] : [
      { wch: 14 }, { wch: 16 }, { wch: 10 }, { wch: 32 }, { wch: 18 }, { wch: 14 }, ...columns.map(() => ({ wch: 22 }))
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    const templateName = `EPSS_DSP_${fmt === 'item' ? 'Item_Aggregation' : fmt === 'epss' ? 'Submitted_To_EPSS' : fmt === 'dsp-received-from-moh' ? 'Received_From_MOH' : 'Breakdown_Aggregation'}_Template.xlsx`;
    XLSX.writeFile(wb, templateName);
    showToast(`✓ Downloaded ${templateName}`);
  };

  // Auto map facilities to hub using mapFacilityToHub algorithm


  return (
    <div className={`space-y-4 ${isFullScreen ? 'fixed inset-0 z-[60] w-screen h-screen bg-slate-100 p-4 md:p-6 overflow-y-auto' : ''}`}>
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-xl flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 🚨 BENCHMARK OVER-ALLOCATION ALARM BANNER */}
      {effectiveEditable && overAllocatedColumns.length > 0 && (
        <div className="bg-gradient-to-r from-rose-900 via-rose-950 to-red-900 border-2 border-rose-400 rounded-2xl p-4 text-white shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in slide-in-from-top-3">
          <div className="flex items-start gap-3">
            <div className="p-3 bg-rose-600 text-white rounded-2xl shadow-lg shrink-0 border border-rose-400 animate-bounce">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-sm uppercase tracking-wider text-rose-200">
                  🚨 BENCHMARK OVER-ALLOCATION ALARM TRIGGERED!
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white font-mono border border-rose-300">
                  {overAllocatedColumns.length} Item(s) Exceeded
                </span>
              </div>
              <p className="text-xs text-rose-100/90 leading-relaxed font-medium">
                {allowedTier === 'rhb-breakdown-management' ? (
                  <>Current breakdown quantities exceed the exact <strong>MOH Send to RHB Base Quantity</strong>:</>
                ) : (
                  <>Current breakdown quantities filled manually or automatically exceed the official <strong>EPSS Base Quantity Benchmark to send for MOH</strong>:</>
                )}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {overAllocatedColumns.map(({ col, total, base, excess }) => (
                  <span key={col.id} className="px-2.5 py-1 rounded-lg bg-rose-950/90 border border-rose-400 text-[11px] font-mono text-rose-200 font-bold shadow-sm">
                    ⚠️ {col.name}: <strong className="text-white">{total} allocated</strong> / {base} {allowedTier === 'rhb-breakdown-management' ? 'MOH-to-RHB Base' : 'EPSS Base'} (<span className="text-amber-300 font-black">+{excess} OVER LIMIT</span>)
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAutoTrimToBaseBenchmark}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider transition cursor-pointer shadow-lg active:scale-95 flex items-center gap-1.5 border border-amber-300"
              title="Automatically scale down allocated quantities to meet EPSS Base Benchmarks"
            >
              <Sparkles size={15} className="text-slate-950" />
              <span>⚡ Auto-Rebalance to Base Benchmark</span>
            </button>

            <button
              type="button"
              onClick={() => setAudioAlarmEnabled(!audioAlarmEnabled)}
              className={`p-2.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 border ${
                audioAlarmEnabled 
                  ? 'bg-rose-800/80 hover:bg-rose-800 text-rose-100 border-rose-500' 
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
              title={audioAlarmEnabled ? 'Audio Alarm ON (Click to Mute)' : 'Audio Alarm Muted (Click to Enable)'}
            >
              {audioAlarmEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              <span className="hidden sm:inline">{audioAlarmEnabled ? 'Audio ON' : 'Muted'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Header Bar */}
      {isHeadOfficeHubMapMode ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">Dossier:</span>
              <button
                type="button"
                onClick={() => setIsRequestModalOpen(true)}
                className="bg-white hover:bg-amber-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-900 font-bold cursor-pointer transition flex items-center gap-1.5 max-w-xs truncate"
                title="Select DSP Received from MOH / Map HF to Hub Dossier"
              >
                <FileText className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate">
                  {selectedRequestId
                    ? (() => {
                        const sel = scopedBreakdownRequests.find(r => r.id === selectedRequestId);
                        if (!sel) return '-- Select 1.2 / 1.3.1 Dossier --';
                        const info = getDossierDisplayInfo(sel);
                        return `[${info.subStep}] ${info.dspName || sel.dspName || sel.dspRefNumber}`;
                      })()
                    : '-- Select 1.2 / 1.3.1 Dossier --'}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
              </button>
            </div>

          </div>

          <div className="flex flex-wrap items-center gap-2 justify-end">
            <button
              type="button"
              onClick={handleMapHfToHub}
              disabled={isAnalyzing || rows.length === 0}
              className={`px-5 py-2 rounded-xl font-black text-xs shadow-sm transition-all active:scale-95 cursor-pointer tracking-wider uppercase flex items-center gap-2 disabled:opacity-50 ${
                rows.some(r => Boolean(r.hub && r.hub.trim()))
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }`}
            >
              {isAnalyzing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <MapIcon className="w-4 h-4" />}
              <span>{rows.some(r => Boolean(r.hub && r.hub.trim())) ? 'Re-Map HF to HUB' : 'Map HF to HUB'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title="Export mapped Hub matrix to Excel (.xlsx)"
            >
              <FileSpreadsheet size={14} />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Download CSV"
            >
              <Download size={14} className="text-amber-400" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer transition"
              title="Print matrix"
            >
              <Printer size={15} />
            </button>
            <button
              type="button"
              onClick={() => setIsFullScreen(!isFullScreen)}
              className="p-2 rounded-xl bg-white hover:bg-slate-50 text-slate-500 border border-slate-200 cursor-pointer transition"
              title={isFullScreen ? 'Exit full screen' : 'Expand full screen'}
            >
              {isFullScreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>
        </div>
      ) : (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl border border-amber-200 shadow-2xs">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="hidden">
              <h3 className="hidden">
                {title}
              </h3>
              <span className="hidden">
                All Regions & HF Master Linked
              </span>
            </div>
          </div>
        </div>

        {/* Actions Bar */}
        {effectiveEditable ? (
          <div className="relative flex flex-wrap items-center gap-2">
            {effectiveShowHubColumn && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleMapHfToHub}
                  disabled={isAnalyzing}
                  className={`px-6 py-2.5 rounded-full font-black text-xs sm:text-sm shadow-xl transition-all transform active:scale-95 border cursor-pointer tracking-wider uppercase flex items-center gap-2 ${
                    activeHubMapped 
                      ? 'bg-emerald-600 border-emerald-400 text-white' 
                      : 'bg-indigo-600 hover:bg-indigo-700 border-indigo-400 text-white'
                  }`}
                >
                  {isAnalyzing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <MapIcon className="w-4 h-4" />}
                  <span>{activeHubMapped ? 'Re-Map HF to HUB' : 'Map HF to HUB'}</span>
                </button>

                {onProceedToAggregation && (
                  <button
                    type="button"
                    onClick={() => {
                      notifyChange(internalDate, columns, rows);
                      onProceedToAggregation();
                    }}
                    className="px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm shadow-xl transition-all active:scale-95 cursor-pointer tracking-wider uppercase flex items-center gap-2 border border-amber-300"
                  >
                    <span>Save &amp; Aggregate by Plant (Item Aggregation)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* Collaboration Metadata + Sync Status + Explicit Save Draft Button */}
            <div className="flex flex-wrap items-center gap-2 mr-1">
              {(activeDraftRecord?.lastEditedBy || data?.lastEditedBy || lastSyncedAtIso) && (
                <span
                  className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-mono tabular-nums"
                  title="Draft collaboration edit history"
                >
                  <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>
                    Last edited by{' '}
                    <strong className="text-slate-800 font-sans">
                      {activeDraftRecord?.lastEditedBy || data?.lastEditedBy || currentUserName || 'Team'}
                    </strong>
                    {lastSyncedAtIso
                      ? ` at ${new Date(lastSyncedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : ''}
                    {(activeDraftRecord?.draftRevision || data?.draftRevision)
                      ? ` · Rev #${activeDraftRecord?.draftRevision || data?.draftRevision}`
                      : ''}
                  </span>
                </span>
              )}

              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-mono tabular-nums font-semibold ${
                  syncIndicatorState === 'unsaved_offline' || !isOnline
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : syncIndicatorState === 'saving'
                      ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                      : syncIndicatorState === 'error'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : syncIndicatorState === 'unsaved' || isDirty
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {syncIndicatorState === 'unsaved_offline' || !isOnline ? (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>Unsaved — Offline (Queued)</span>
                  </>
                ) : syncIndicatorState === 'saving' ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
                    <span>Saving changes...</span>
                  </>
                ) : syncIndicatorState === 'error' ? (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Sync Retry Pending</span>
                  </>
                ) : syncIndicatorState === 'unsaved' || isDirty ? (
                  <>
                    <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Unsaved edits</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Up to date
                      {lastSyncedAtIso
                        ? ` at ${new Date(lastSyncedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : ''}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleManualSaveDraft}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
                title="Save current breakdown progress immediately as an editable draft"
              >
                <Save className="w-3.5 h-3.5 text-amber-400" />
                <span>Save Draft</span>
              </button>
            </div>

            {onOpenSavedDrafts && (
              <button
                type="button"
                onClick={onOpenSavedDrafts}
                className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-amber-200 shadow-2xs"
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

            <div className="relative">
              <button
                type="button"
                onClick={() => setIsSubmitDropdownOpen(!isSubmitDropdownOpen)}
                className="flex items-center gap-3 px-6 py-2.5 bg-[#0a0f1d] hover:bg-black text-white rounded-full font-black text-xs sm:text-sm shadow-xl hover:shadow-emerald-900/40 transition-all transform active:scale-95 border border-slate-700/80 cursor-pointer tracking-wider uppercase group"
                title={activeHubMapped ? "Submit official breakdown matrix to EPSS Hubs and Branches for distribution execution" : "Submit official breakdown matrix to MOH via System Transmittal, Email, or WhatsApp"}
              >
                <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${activeHubMapped ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                <span className={`tracking-widest font-black text-white transition-colors ${activeHubMapped ? 'group-hover:text-emerald-300' : 'group-hover:text-amber-300'}`}>
                  {activeHubMapped ? 'SUBMIT BREAKDOWN FOR HUB/BRANCHES' : 'SUBMIT BREAKDOWN TO MOH'}
                </span>
                <span className={`w-6 h-6 rounded-full text-slate-950 flex items-center justify-center font-black text-xs shadow-inner shrink-0 ml-1 ${activeHubMapped ? 'bg-emerald-400' : 'bg-amber-400'}`}>
                  3
                </span>
                <ChevronDown className={`w-4 h-4 transition-transform ${activeHubMapped ? 'text-emerald-400' : 'text-amber-400'} ${isSubmitDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Submission Channels Dropdown Popover */}
              {isSubmitDropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg py-2.5 px-2 z-50 animate-in fade-in slide-in-from-top-2">
                  <div className="px-2.5 pb-2 mb-1 border-b border-slate-100">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700 block">
                      {activeHubMapped ? 'SUBMIT TO HUBS & BRANCHES' : 'SUBMIT TO PMD MOH'}
                    </span>
                  </div>

                  <div className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSubmitDropdownOpen(false);
                        setTransmittalDestination(activeHubMapped ? 'EPSS' : 'MOH');
                        setIsTransmitModalFullView(true);
                        setIsTransmitModalOpen(true);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 text-left transition cursor-pointer text-sm font-semibold text-slate-900"
                    >
                      Submit Now
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsSubmitDropdownOpen(false);
                        setIsEmailModalOpen(true);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 text-left transition cursor-pointer text-sm font-semibold text-slate-900"
                    >
                      Submit via Email
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsSubmitDropdownOpen(false);
                        setIsWhatsAppModalOpen(true);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 text-left transition cursor-pointer text-sm font-semibold text-slate-900"
                    >
                      Submit via WhatsApp
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
              title="Download complete two-tier breakdown matrix in Excel (.xlsx)"
            >
              <FileSpreadsheet size={14} />
              <span>Export Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-black transition flex items-center gap-1.5 cursor-pointer border border-slate-700 shadow-sm active:scale-95"
              title="Download CSV"
            >
              <Download size={14} className="text-amber-400" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer transition shadow-2xs"
              title="Print dossier matrix"
            >
              <Printer size={15} />
            </button>
            <button
              type="button"
              onClick={() => setIsFullScreen(!isFullScreen)}
              className="p-2 rounded-xl bg-white hover:bg-slate-50 text-slate-500 border border-slate-200 cursor-pointer transition"
              title={isFullScreen ? 'Exit full screen' : 'Expand full screen'}
            >
              {isFullScreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>
        )}
      </div>
      )}

      {/* SENT DOSSIERS TO MOH (3.2) ARCHIVE & DETAIL VIEWER */}
      {isStep32Context && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <button
            type="button"
            onClick={() => setShowSentDossiersSection((prev) => !prev)}
            className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer text-left"
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <FolderArchive className="w-4 h-4 text-cyan-600 shrink-0" />
              <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                Sent Dossiers to MOH
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-cyan-100 text-cyan-900 border border-cyan-200">
                {sentMohDossiers.length} {sentMohDossiers.length === 1 ? 'Dossier' : 'Dossiers'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-500 shrink-0 font-bold ml-2">
              <span>{showSentDossiersSection ? 'Hide Sent Dossiers' : 'Show Sent Dossiers'}</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${showSentDossiersSection ? 'rotate-180' : ''}`} />
            </div>
          </button>

          {showSentDossiersSection && (
            <div className="p-4 border-t border-slate-200 space-y-4">
              {sentMohDossiers.length === 0 ? (
                <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-1.5">
                  <FileText className="w-6 h-6 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">No facility breakdown dossiers sent to MOH yet.</p>
                  <p className="text-[11px] text-slate-500">
                    Prepare your facility breakdown matrix below and click <strong className="text-slate-700">SUBMIT BREAKDOWN TO MOH</strong> to archive what you send here.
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
                          <th className="py-2 px-3 border border-slate-900">Region</th>
                          <th className="py-2 px-3 border border-slate-900">Authorized Person</th>
                          <th className="py-2 px-3 border border-slate-900">Role</th>
                          <th className="py-2 px-3 border border-slate-900 text-center">Status</th>
                          <th className="py-2 px-3 border border-slate-900 text-center">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="font-medium text-slate-900">
                        {sentMohDossiers.map((dossier, idx) => {
                          const isSelected = activeSentDossier?.id === dossier.id;
                          const dspInfo = getDossierDisplayInfo(dossier, idx);
                          const dossierRegions = resolveSubmissionRegions(dossier).join(', ');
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
                              <td className="py-2 px-3 border border-slate-900 font-semibold text-amber-900">
                                {dossierRegions || '-'}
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
                                    onClick={() => handleDownloadSentDossierSummary(dossier)}
                                    className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 cursor-pointer"
                                    title="Download Dossier Summary"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                  {onDeleteRecord && (
                                    confirmDeleteSentId === dossier.id ? (
                                      <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-300 rounded px-1 py-0.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            onDeleteRecord(dossier.id);
                                            if (selectedSentDossierId === dossier.id) setSelectedSentDossierId('');
                                            setConfirmDeleteSentId(null);
                                            showToast(`✓ Removed sent dossier ${dossier.dspRefNumber}`);
                                          }}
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

                  {activeSentDossier && (
                    <div className="border-2 border-slate-900 rounded-2xl overflow-hidden bg-white shadow-sm">
                      {/* Active Sent Dossier Action Bar */}
                      <div className="bg-slate-900 text-white px-4 py-3 flex flex-wrap items-center justify-end gap-2">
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
                          title="Print Sent Dossier"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Search Strip */}
                      {activeSentMatrix.rows.length > 0 && (
                        <div className="bg-slate-50 border-b border-slate-200 p-3 flex items-center justify-end">
                          <div className="relative w-full md:w-72">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={sentDossierSearchQuery}
                              onChange={(e) => setSentDossierSearchQuery(e.target.value)}
                              placeholder="Search facility, region, zone, woreda..."
                              className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
                            />
                          </div>
                        </div>
                      )}

                      {/* Exact Transmitted Health Facility Breakdown Matrix Table */}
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
                                <th className="py-2 px-3 text-center border-r border-slate-300 min-w-[110px] bg-[#dbeafe]">List of Packages</th>
                                {activeSentMatrix.columns.map((col) => (
                                  <th key={`sent-32-h1-${col.id}`} className="py-1.5 px-2 text-center border-r border-slate-300 min-w-[150px] bg-[#fed7aa] font-bold leading-tight">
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
                                {activeSentMatrix.columns.map((col) => (
                                  <th key={`sent-32-h2-${col.id}`} className="py-1 px-2 text-center border-r border-slate-300 font-bold text-slate-900">
                                    {col.code}
                                  </th>
                                ))}
                                <th className="bg-yellow-100 text-center text-[10px] font-bold text-slate-800">Units</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredActiveSentMatrixRows.length === 0 ? (
                                <tr>
                                  <td colSpan={activeSentMatrix.columns.length + 8} className="py-8 text-center text-slate-500 font-bold">
                                    No matching health facilities found inside this sent dossier.
                                  </td>
                                </tr>
                              ) : (
                                filteredActiveSentMatrixRows.map((row, idx) => {
                                  const rowSum = activeSentMatrix.columns.reduce(
                                    (sum, col) => sum + (Number(row.quantities[col.id] ?? row.quantities[col.code]) || 0),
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
                                        {row.healthFacility || row.customerDescription || '-'}
                                      </td>
                                      <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-blue-900 bg-[#dbeafe]/30">
                                        {row.packages || '-'}
                                      </td>
                                      {activeSentMatrix.columns.map((col) => {
                                        const val = Number(row.quantities[col.id] ?? row.quantities[col.code]) || 0;
                                        return (
                                          <td
                                            key={`sent-32-cell-${row.id}-${col.id}`}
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
                                  <td colSpan={7} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-400 font-mono">
                                    Total Earmarked Units Sent ({filteredActiveSentMatrixRows.length} Facilities):
                                  </td>
                                  {activeSentMatrix.columns.map((col) => (
                                    <td key={`sent-32-tot-${col.id}`} className="py-2.5 px-2 text-center border-r border-slate-700 font-mono text-cyan-300">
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
                                <th className="py-2 px-3 text-right">Qty</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(activeSentDossier.itemsIncluded || []).length === 0 ? (
                                <tr>
                                  <td colSpan={4} className="py-8 text-center text-slate-500 font-bold">
                                    No facility matrix rows or line items recorded inside this dossier.
                                  </td>
                                </tr>
                              ) : (
                                (activeSentDossier.itemsIncluded || []).map((it: any, idx: number) => (
                                  <tr key={`sent-32-fb-${idx}`} className="border-b border-slate-200 hover:bg-amber-50/40">
                                    <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-600">{idx + 1}</td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-indigo-900">{it.material}</td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-900">{it.description || it.materialDescription}</td>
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
      )}





      {/* Equipment Column Configurator */}
      {effectiveEditable && !hideEquipmentConfigurator && (
        <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50/60 border border-amber-200 rounded-2xl p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-600 text-white shadow-2xs">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                {disableBreakdownLink ? 'Equipment & Facility Mapping Matrix' : 'Equipment Column Configurator'}
              </h4>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Breakdown Request Selector */}
            {!disableBreakdownLink && (scopedBreakdownRequests.length > 0 || hierarchyScopeTitle) && (
              <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-amber-300 shadow-2xs">
                <span className="text-xs font-bold text-slate-700 pl-1">Request:</span>
                <button
                  type="button"
                  onClick={() => setIsRequestModalOpen(true)}
                  className="bg-amber-50 hover:bg-amber-100/80 border border-amber-200 rounded-lg px-2.5 py-1 text-xs text-amber-950 font-bold cursor-pointer transition flex items-center gap-1.5 max-w-sm truncate shadow-2xs"
                  title="Open Isolated DSP Management Request Selection Table"
                >
                  <FileText className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">
                    {selectedRequestId
                      ? (() => {
                          const sel = scopedBreakdownRequests.find(r => r.id === selectedRequestId);
                          if (!sel) return hierarchyScopeTitle ? `Select (${hierarchyScopeTitle})` : '-- Select Request --';
                          const info = getDossierDisplayInfo(sel);
                          return `[${info.subStep}] ${info.dspName || sel.dspName || sel.dspRefNumber}`;
                        })()
                      : hierarchyScopeTitle
                        ? `-- Select (${hierarchyScopeTitle}) --`
                        : '-- Select Breakdown Request --'}
                  </span>
                  <ChevronDown className="w-3 h-3 text-amber-700 shrink-0" />
                </button>
                {dspProjectName && (
                  <div className="hidden sm:flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 text-xs">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="text-[10px] font-bold text-emerald-800 uppercase">DSP Project Name:</span>
                    <span className="font-black text-slate-900 truncate max-w-[200px]">{dspProjectName}</span>
                  </div>
                )}
              </div>
            )}

          </div>
        </div>

        </div>
        )}
      
      {/* Filter Bar */}
      {isHeadOfficeHubMapMode ? (
        <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-700">Region:</span>
              <select
                value={selectedRegionFilter}
                onChange={(e) => setSelectedRegionFilter(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-semibold cursor-pointer focus:outline-none focus:border-slate-500"
              >
                <option value="all">All Regions ({tableRegionsOnly.length})</option>
                {tableRegionsOnly.map(reg => (
                  <option key={reg} value={reg}>{reg}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-700">HUB:</span>
              <select
                value={selectedHubFilter}
                onChange={(e) => setSelectedHubFilter(e.target.value)}
                className="bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs text-amber-950 font-bold cursor-pointer focus:outline-none focus:border-amber-500"
              >
                <option value="all">All Hubs ({uniqueHubsInRows.length})</option>
                <option value="__unmapped__">Unmapped Only</option>
                {uniqueHubsInRows.map(h => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search size={14} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search facility, region, zone, hub..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-500"
              />
            </div>
          </div>

        </div>
      ) : (
      <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[300px]">
            {/* Region Quick Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-700">Region:</span>
              {isRhbScopedUser ? (
                <span className="inline-flex items-center gap-1.5 bg-indigo-50 border border-indigo-300 rounded-lg px-3 py-1.5 text-xs text-indigo-900 font-bold shadow-2xs">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{lockedRhbRegion} (RHB Scoped)</span>
                </span>
              ) : (
                <select
                  value={selectedRegionFilter}
                  onChange={(e) => setSelectedRegionFilter(e.target.value)}
                  className="bg-amber-50 border border-amber-300 rounded-lg px-3 py-1.5 text-xs text-amber-900 font-bold cursor-pointer focus:outline-none focus:border-amber-500 shadow-2xs"
                >
                  <option value="all">🌍 All HF Regions ({uniqueRegions.length})</option>
                  {uniqueRegions.map(reg => (
                    <option key={reg} value={reg}>{reg}</option>
                  ))}
                </select>
              )}
            </div>

            {effectiveEditable && selectedRegionFilter !== 'all' && (
              <button
                type="button"
                onClick={() => handleAutoPopulateRegionFacilities(selectedRegionFilter)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
                title={`Automatically fill table rows with all facilities for ${selectedRegionFilter} from HF Master List`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>⚡ Auto-Fill {selectedRegionFilter} Facilities</span>
              </button>
            )}

            {effectiveEditable && enableRhbMultiAutoPopulate && (
              <>
                <button
                  type="button"
                  onClick={() => setIsAutoPopulateOpen(prev => !prev)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs border ${
                    isAutoPopulateOpen || selectedAutoRegions.length > 0 || selectedAutoFacilityIds.length > 0
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-600'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300'
                  }`}
                  title="Select 2 or more regions or multiple facilities in one go to auto-populate"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    Multi-Select Auto-Populate
                    {(selectedAutoRegions.length > 0 || selectedAutoFacilityIds.length > 0) && (
                      ` (${selectedAutoFacilityIds.length > 0 ? `${selectedAutoFacilityIds.length} HF` : `${selectedAutoRegions.length} Regions`})`
                    )}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isAutoPopulateOpen ? 'rotate-180' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={handleClearAllFacilities}
                  disabled={rows.length === 0 && selectedAutoRegions.length === 0 && selectedAutoFacilityIds.length === 0}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-700 border border-rose-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
                  title="Clear all auto-populated and listed health facility rows from the matrix"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All</span>
                </button>
              </>
            )}

            <div className="relative w-full sm:w-56">
              <Search size={14} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search facility, zone, woreda..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {effectiveEditable && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={excelImportInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelFileSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="Download working breakdown as Excel (.xlsx) for offline editing"
              >
                <FileSpreadsheet size={14} />
                <span>Export Excel</span>
              </button>
              <button
                type="button"
                onClick={() => excelImportInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="Import an edited Excel breakdown back into this active draft with Health Facility validation"
              >
                <Upload size={14} className="text-slate-700" />
                <span>Resume from Excel</span>
              </button>
              <button
                type="button"
                onClick={handleAddRow}
                className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
                title="Add a new health facility row to matrix table"
              >
                <Plus size={15} />
                <span>+ Add Facility Row</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickAddColumn()}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
                title="Add a new equipment / facility column to matrix table"
              >
                <Plus size={15} />
                <span>+ Add Column</span>
              </button>
            </div>
          )}
        </div>

        {/* RHB Multi-Select Auto-Populate Facility Drawer (Select 2+ Regions or Facilities in One + Clear All) */}
        {enableRhbMultiAutoPopulate && isAutoPopulateOpen && (
          <div className="p-3.5 bg-emerald-50/50 border border-emerald-200 rounded-xl space-y-3 animate-in fade-in">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-emerald-200">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-700" />
                <span className="text-xs font-black text-emerald-950 uppercase tracking-wider">
                  Auto-Populate Facilities — Select 2+ Regions or Multiple Facilities in One
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-200 text-emerald-900">
                  {selectedAutoRegions.length} Region(s) • {selectedAutoFacilityIds.length > 0 ? `${selectedAutoFacilityIds.length} Specific HF` : `${autoPopulateCandidateFacilities.length} Matching HF`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSelectAllAutoRegions}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase transition cursor-pointer"
                >
                  ✓ Select All Regions
                </button>
                <button
                  type="button"
                  onClick={handleClearAutoSelectionOnly}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-[10px] uppercase transition cursor-pointer"
                >
                  Clear Selection
                </button>
                <button
                  type="button"
                  onClick={handleClearAllFacilities}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] uppercase transition cursor-pointer flex items-center gap-1"
                  title="Clear all populated facility rows in the table and reset selections"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear All Facilities</span>
                </button>
              </div>
            </div>

            {/* Step 1: Dropdown Filter for Regions */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">
                  1. Pick Regions (Select one or more regions from drop-down):
                </span>
                {selectedAutoRegions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedAutoRegions([])}
                    className="text-[10px] font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
                  >
                    Clear Regions
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  onChange={(e) => {
                    const reg = e.target.value;
                    if (reg && !selectedAutoRegions.includes(reg)) {
                      setSelectedAutoRegions([...selectedAutoRegions, reg]);
                    }
                    e.target.value = '';
                  }}
                  defaultValue=""
                  className="bg-white border border-emerald-300 rounded-lg px-3 py-1.5 text-xs font-bold text-emerald-900 focus:outline-none focus:border-emerald-500 shadow-2xs cursor-pointer"
                >
                  <option value="" disabled>+ Add Region Drop-Down Filter...</option>
                  {uniqueRegions.map(reg => {
                    const isSelected = selectedAutoRegions.some(r => r.toLowerCase() === reg.toLowerCase());
                    if (isSelected) return null;
                    const count = regionFacilityCounts[reg] || 0;
                    return (
                      <option key={`drop-reg-${reg}`} value={reg}>
                        {reg} ({count} facilities)
                      </option>
                    );
                  })}
                </select>

                <button
                  type="button"
                  onClick={handleSelectAllAutoRegions}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] uppercase transition cursor-pointer shadow-2xs"
                >
                  ✓ Select All Regions
                </button>
              </div>

              {/* Selected Region Tags / Pills */}
              {selectedAutoRegions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {selectedAutoRegions.map(reg => (
                    <span
                      key={`selected-pill-${reg}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-950 border border-emerald-300 shadow-2xs"
                    >
                      <span>{reg}</span>
                      <span className="text-[10px] font-mono bg-white px-1.5 py-0.2 rounded-full text-emerald-800">
                        {regionFacilityCounts[reg] || 0}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleAutoRegion(reg)}
                        className="text-emerald-700 hover:text-rose-600 font-black cursor-pointer ml-0.5"
                        title="Remove region"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Step 2: Specific Facilities Dropdown Filter */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700">
                  2. Pick Specific Facilities ({filteredAutoPopulateFacilities.length} available — optional, or populate all from selected regions):
                </span>
                {selectedAutoFacilityIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedAutoFacilityIds([])}
                    className="text-[10px] font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
                  >
                    Clear Specific Facilities ({selectedAutoFacilityIds.length})
                  </button>
                )}
              </div>

              <div ref={autoFacilityDropdownRef} className="relative space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAutoFacilityDropdownOpen(prev => !prev)}
                    className="bg-white border border-emerald-300 hover:border-emerald-400 rounded-lg px-3 py-1.5 text-xs font-bold text-emerald-900 focus:outline-none focus:border-emerald-500 shadow-2xs cursor-pointer flex items-center justify-between gap-3 min-w-[280px] sm:min-w-[340px]"
                  >
                    <span className="truncate">
                      {selectedAutoFacilityIds.length > 0
                        ? `✓ ${selectedAutoFacilityIds.length} Specific Facilit${selectedAutoFacilityIds.length === 1 ? 'y' : 'ies'} Selected`
                        : '+ Select Specific Facilities Drop-Down Filter...'}
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded">
                        {selectedAutoFacilityIds.length > 0 ? `${selectedAutoFacilityIds.length} sel` : `${filteredAutoPopulateFacilities.length} avail`}
                      </span>
                      <ChevronDown className={`w-3.5 h-3.5 text-emerald-700 transition-transform ${isAutoFacilityDropdownOpen ? 'rotate-180' : ''}`} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSelectAllMatchingAutoFacilities}
                    disabled={filteredAutoPopulateFacilities.length === 0}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-[11px] uppercase transition cursor-pointer shadow-2xs"
                  >
                    ✓ Select All ({filteredAutoPopulateFacilities.length})
                  </button>

                  {selectedAutoFacilityIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAutoFacilityDropdownTab('selected');
                        setIsAutoFacilityDropdownOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 font-bold text-[11px] transition cursor-pointer shadow-2xs"
                    >
                      View Selected ({selectedAutoFacilityIds.length})
                    </button>
                  )}
                </div>

                {isAutoFacilityDropdownOpen && (
                  <div className="bg-white border border-emerald-300 rounded-xl shadow-lg p-2.5 space-y-2 z-30">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div className="relative flex-1 min-w-[200px]">
                        <Search size={13} className="text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={autoPopulateFacilitySearch}
                          onChange={(e) => setAutoPopulateFacilitySearch(e.target.value)}
                          placeholder="Filter facilities by name, region, zone, ID..."
                          className="w-full bg-slate-50 border border-emerald-200 rounded-lg pl-8 pr-3 py-1 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => setAutoFacilityDropdownTab('all')}
                          className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                            autoFacilityDropdownTab === 'all'
                              ? 'bg-white text-emerald-900 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          All ({filteredAutoPopulateFacilities.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setAutoFacilityDropdownTab('selected')}
                          className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                            autoFacilityDropdownTab === 'selected'
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Selected ({selectedAutoFacilityIds.length})
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleDeselectAllMatchingAutoFacilities}
                          disabled={selectedAutoFacilityIds.length === 0}
                          className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-bold text-[10px] uppercase transition cursor-pointer"
                        >
                          Uncheck Matching
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsAutoFacilityDropdownOpen(false)}
                          className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase transition cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    </div>

                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {displayedDropdownFacilities.length === 0 ? (
                        <div className="py-5 text-center text-xs text-slate-400 italic">
                          {autoFacilityDropdownTab === 'selected'
                            ? 'No specific facilities selected yet.'
                            : 'No facilities found in HF Master List for the current filter.'}
                        </div>
                      ) : (
                        <>
                          {displayedDropdownFacilities.slice(0, 200).map((hf, idx) => {
                            const facKey = getMasterFacilityKey(hf);
                            const isChecked = selectedAutoFacilityIds.includes(facKey);
                            return (
                              <label
                                key={`${facKey}-${idx}`}
                                className={`flex items-center gap-2.5 px-2.5 py-1.5 text-xs cursor-pointer transition rounded-md ${
                                  isChecked
                                    ? 'bg-emerald-50 text-emerald-950 font-bold'
                                    : 'text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleToggleAutoFacility(facKey)}
                                  className="w-3.5 h-3.5 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer shrink-0"
                                />
                                <span className="truncate flex-1">
                                  {hf.customerDescription || hf.customer || ''}
                                </span>
                                <span className="text-[10px] font-mono text-slate-500 shrink-0">
                                  {[hf.region, hf.zoneDescription || hf.zoneCode, hf.customer].filter(Boolean).join(' • ')}
                                </span>
                              </label>
                            );
                          })}
                          {displayedDropdownFacilities.length > 200 && (
                            <div className="px-2.5 py-2 text-[10px] text-center text-slate-500 bg-slate-50">
                              Showing first 200 of {displayedDropdownFacilities.length} facilities — use search above to narrow results.
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Selected Facility Tags / Pills */}
                {selectedAutoFacilitiesList.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 max-h-24 overflow-y-auto pt-0.5">
                    {selectedAutoFacilitiesList.slice(0, 40).map(hf => {
                      const facKey = getMasterFacilityKey(hf);
                      return (
                        <span
                          key={`selected-fac-pill-${facKey}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-950 border border-emerald-300 shadow-2xs"
                        >
                          <span className="truncate max-w-[220px]">
                            {hf.customerDescription || hf.customer || ''}
                          </span>
                          <span className="text-[10px] font-mono bg-white px-1.5 rounded-full text-emerald-800">
                            {hf.region}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleAutoFacility(facKey)}
                            className="text-emerald-700 hover:text-rose-600 font-black cursor-pointer ml-0.5"
                            title="Remove facility"
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                    {selectedAutoFacilitiesList.length > 40 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAutoFacilityDropdownTab('selected');
                          setIsAutoFacilityDropdownOpen(true);
                        }}
                        className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        +{selectedAutoFacilitiesList.length - 40} more selected
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-emerald-200">
              <span className="text-[11px] text-emerald-900 font-medium">
                {selectedAutoFacilityIds.length > 0
                  ? `Ready to populate ${selectedAutoFacilityIds.length} checked facilities.`
                  : selectedAutoRegions.length > 0
                    ? `Ready to populate all ${autoPopulateCandidateFacilities.length} facilities from ${selectedAutoRegions.length} selected region(s).`
                    : 'Check 2+ regions or specific facilities above, then auto-populate.'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAutoPopulateMultiFacilities('append')}
                  disabled={selectedAutoFacilityIds.length === 0 && selectedAutoRegions.length === 0 && selectedRegionFilter === 'all'}
                  className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-emerald-50 disabled:opacity-40 text-emerald-800 border border-emerald-400 text-xs font-bold transition cursor-pointer"
                >
                  + Append Selected to Table
                </button>
                <button
                  type="button"
                  onClick={() => handleAutoPopulateMultiFacilities('replace')}
                  disabled={selectedAutoFacilityIds.length === 0 && selectedAutoRegions.length === 0 && selectedRegionFilter === 'all'}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-black transition cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    ⚡ Auto-Populate Selected ({selectedAutoFacilityIds.length > 0 ? selectedAutoFacilityIds.length : autoPopulateCandidateFacilities.length})
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      )}


      {/* SPREADSHEET TABLE */}
      {isHeadOfficeHubMapMode ? (
        <div className="bg-white border border-slate-300 rounded-none shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse select-text">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#0f172a] text-white text-[11px] font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-3 border border-slate-700 w-12 text-center bg-[#0f172a] text-slate-300">S/N</th>
                  <th className="py-2.5 px-3 border border-slate-700 min-w-[100px] bg-[#0f172a] text-slate-200">Date</th>
                  <th className="py-2.5 px-3 border border-slate-700 min-w-[110px] bg-[#0f172a] text-slate-200">Region</th>
                  <th className="py-2.5 px-3 border border-slate-700 min-w-[120px] bg-[#0f172a] text-slate-200">Zone</th>
                  <th className="py-2.5 px-3 border border-slate-700 min-w-[90px] text-center bg-[#0f172a] text-slate-200">Woreda</th>
                  <th className="py-2.5 px-3 border border-slate-700 min-w-[230px] bg-[#0f172a] text-slate-100">Name of health facility</th>
                  <th className="py-2.5 px-3 border border-slate-700 min-w-[115px] text-center bg-[#1e3a8a]/80 text-blue-100">List of Packages</th>
                  <th className="py-2.5 px-3 border border-slate-700 min-w-[115px] text-center bg-[#1e293b] text-amber-300">HUB</th>
                  {columns.map(col => (
                    <th
                      key={col.id}
                      className="py-2.5 px-3 border border-slate-700 min-w-[160px] bg-[#0f172a] text-slate-100 font-semibold normal-case leading-snug align-middle"
                    >
                      <div title={col.name}>{col.name}</div>
                    </th>
                  ))}
                  <th className="py-2.5 px-3 border border-slate-700 min-w-[85px] text-right bg-[#1e293b] text-emerald-300">Total</th>
                </tr>

                <tr className="bg-slate-100 text-slate-700">
                  <th className="py-1.5 px-3 border border-slate-300 border-b-2 border-b-slate-300 text-center text-[10px] font-semibold uppercase text-slate-400">#</th>
                  <th className="py-1.5 px-3 border border-slate-300 border-b-2 border-b-slate-300 text-[10px] font-semibold uppercase text-slate-500">Date</th>
                  <th className="py-1.5 px-3 border border-slate-300 border-b-2 border-b-slate-300 text-[10px] font-semibold uppercase text-slate-500">Region</th>
                  <th className="py-1.5 px-3 border border-slate-300 border-b-2 border-b-slate-300 text-[10px] font-semibold uppercase text-slate-500">Zone</th>
                  <th className="py-1.5 px-3 border border-slate-300 border-b-2 border-b-slate-300 text-center text-[10px] font-semibold uppercase text-slate-500">Woreda</th>
                  <th className="py-1.5 px-3 border border-slate-300 border-b-2 border-b-slate-300 text-[10px] font-semibold uppercase text-slate-500">Health Facility</th>
                  <th className="py-1.5 px-3 border border-slate-300 border-b-2 border-b-slate-300 text-center text-[10px] font-semibold uppercase text-blue-800 bg-blue-50">Package</th>
                  <th className="py-1.5 px-3 border border-slate-300 border-b-2 border-b-slate-300 text-center text-[10px] font-black uppercase text-amber-900 bg-amber-50">Plant</th>
                  {columns.map(col => (
                    <th
                      key={`ho-code-${col.id}`}
                      className="py-1.5 px-3 border border-slate-300 border-b-2 border-b-slate-300 font-mono text-[11px] font-semibold text-slate-700 text-left tracking-tight bg-slate-100"
                    >
                      {col.code}
                    </th>
                  ))}
                  <th className="py-1.5 px-3 border border-slate-300 border-b-2 border-b-slate-300 text-right text-[10px] font-bold uppercase text-emerald-800 bg-emerald-50">Units</th>
                </tr>
              </thead>

              <tbody className="text-xs text-slate-900 bg-white">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length + 9} className="py-12 text-center text-slate-400 border border-slate-200">
                      No rows match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, rowIdx) => {
                    const matchedHf = masterHfItems.find(
                      h => (h.customerDescription && h.customerDescription.trim().toLowerCase() === (row.customerDescription || row.healthFacility || '').trim().toLowerCase()) ||
                           (h.customer && h.customer === row.healthFacility)
                    );
                    const activeCustDesc = resolveFacilityNameOnly(
                      row.healthFacility,
                      row.customerDescription,
                      matchedHf?.customerDescription || ''
                    );
                    const rowTotal = columns.reduce((sum, col) => sum + (Number(row.quantities[col.id]) || 0), 0);

                    return (
                      <tr key={row.id} className="even:bg-slate-50/70 hover:bg-sky-50/70 transition-colors">
                        <td className="py-2 px-3 border border-slate-200 text-center font-mono tabular-nums text-slate-500 font-medium">
                          {rowIdx + 1}
                        </td>
                        <td className="py-2 px-3 border border-slate-200 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {row.date || internalDate || '—'}
                        </td>
                        <td className="py-2 px-3 border border-slate-200 font-semibold text-slate-900">
                          {row.region || '—'}
                        </td>
                        <td className="py-2 px-3 border border-slate-200 text-slate-700">
                          {row.zone || '—'}
                        </td>
                        <td className="py-2 px-3 border border-slate-200 text-center font-mono text-slate-700">
                          {row.woreda || '—'}
                        </td>
                        <td className="py-2 px-3 border border-slate-200 font-semibold text-slate-900">
                          {activeCustDesc || '—'}
                        </td>
                        <td className="py-2 px-3 border border-slate-200 text-center font-mono font-bold text-blue-900 bg-blue-50/40">
                          {row.packages || '—'}
                        </td>
                        <td className="py-2 px-3 border border-slate-200 text-center bg-amber-50/40">
                          {row.hub && row.hub.trim() ? (
                            <span className="inline-block px-2 py-0.5 bg-amber-100 text-amber-950 border border-amber-300 font-mono font-black text-[11px] tracking-wide">
                              {row.hub}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px] font-medium">—</span>
                          )}
                        </td>
                        {columns.map(col => {
                          const qty = Number(row.quantities[col.id]) || 0;
                          return (
                            <td
                              key={`${row.id}-${col.id}`}
                              className={`py-2 px-3 border border-slate-200 text-right font-mono tabular-nums ${
                                qty > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'
                              }`}
                            >
                              {formatNumber(qty)}
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 border border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900 bg-slate-50/80">
                          {formatNumber(rowTotal)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>

              <tfoot className="sticky bottom-0 z-10">
                <tr className="bg-[#0f172a] text-white font-bold border-t-2 border-slate-700">
                  <td className="py-2.5 px-3 border border-slate-700 text-center font-mono text-slate-400">
                    &Sigma;
                  </td>
                  <td colSpan={6} className="py-2.5 px-3 border border-slate-700 uppercase tracking-wider text-[11px] text-amber-300">
                    TOTAL ({filteredRows.length} Facilities)
                  </td>
                  <td className="py-2.5 px-3 border border-slate-700 text-center font-mono text-[11px] text-amber-200 bg-[#1e293b]">
                    {new Set(filteredRows.map(r => r.hub).filter(Boolean)).size} Hubs
                  </td>
                  {columns.map(col => {
                    const total = columnTotals[col.id] || 0;
                    return (
                      <td
                        key={`ho-tot-${col.id}`}
                        className={`py-2.5 px-3 border border-slate-700 text-right font-mono tabular-nums font-bold ${
                          total > 0 ? 'text-white' : 'text-slate-400'
                        }`}
                      >
                        {formatNumber(total)}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-3 border border-slate-700 text-right font-mono tabular-nums font-black text-emerald-300 bg-[#1e293b]">
                    {formatNumber(grandTotalUnits)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Collaboration Conflict Protection Banner */}
          {draftConflict && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Collaboration Conflict: Newer team draft detected on server</span>
                </div>
                <p className="text-[11px] text-amber-900 font-mono">
                  Remote edited by <strong className="font-sans">{draftConflict.remoteRecord.lastEditedBy || 'Team Member'}</strong>
                  {draftConflict.remoteRecord.lastEditedAt
                    ? ` at ${new Date(draftConflict.remoteRecord.lastEditedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : ''}
                  {` (Rev #${draftConflict.remoteRecord.draftRevision || 1}) · Your unsaved local changes have been protected.`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const remoteMatrix = draftConflict.remoteRecord.facilityMatrixData;
                    if (remoteMatrix) {
                      setInternalDate(remoteMatrix.date || internalDate);
                      setColumns(remoteMatrix.columns || []);
                      setRows(remoteMatrix.rows || []);
                      setIsDirty(false);
                      setLastSyncedAtIso(draftConflict.remoteRecord.lastEditedAt || new Date().toISOString());
                      onUpdateData?.(remoteMatrix);
                    }
                    setDraftConflict(null);
                    showToast('✓ Loaded newer team draft version.');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-amber-300 text-amber-950 text-xs font-bold cursor-pointer transition"
                >
                  Load Newer Team Draft
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const bumpedRev = Math.max(
                      (draftConflict.remoteRecord.draftRevision || 0) + 1,
                      (draftConflict.localRecord.draftRevision || 0) + 1
                    );
                    const payload = { ...buildMatrixPayload(internalDate, columns, rows), draftRevision: bumpedRev };
                    onSaveDraft?.(payload);
                    setDraftConflict(null);
                    showToast('✓ Kept your local edits and pushed overwrite revision.');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-bold cursor-pointer transition"
                >
                  Keep &amp; Overwrite with Mine
                </button>
              </div>
            </div>
          )}

          {/* Live Quota Reconciliation & HF Validation Strip */}
          {effectiveEditable && matrixTemplateFormat !== 'item' && columns.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <CheckCircle2 className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>Live Quota Reconciliation &amp; Health Facility Verification</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600">
                  <span>
                    Assigned: <strong className="text-slate-900">{formatNumber(grandTotalUnits)}</strong>
                  </span>
                  <span>·</span>
                  <span>
                    HF Matched:{' '}
                    <strong className={facilityValidation.invalidRegionRows.length > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                      {filteredRows.length - facilityValidation.unmatchedFacilityRows.length}/{filteredRows.length}
                    </strong>
                  </span>
                  {facilityValidation.invalidRegionRows.length > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-rose-700 font-bold">
                        {facilityValidation.invalidRegionRows.length} Invalid Region{facilityValidation.invalidRegionRows.length === 1 ? '' : 's'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {quotaReconciliation.map(({ col, assigned, quota, remaining, status }) => (
                  <div
                    key={`quota-${col.id}`}
                    className={`px-2.5 py-2 rounded-lg border text-xs ${
                      status === 'over'
                        ? 'bg-rose-50 border-rose-300 text-rose-950'
                        : status === 'exact'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  >
                    <div className="font-semibold text-[11px] truncate" title={col.name}>
                      {col.name}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1 font-mono tabular-nums text-[11px]">
                      <span>
                        Assigned <strong>{formatNumber(assigned)}</strong>
                        {quota !== null ? ` / ${formatNumber(quota)}` : ''}
                      </span>
                      <span
                        className={`font-bold ${
                          status === 'over'
                            ? 'text-rose-700'
                            : status === 'exact'
                              ? 'text-emerald-700'
                              : status === 'under'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                        }`}
                      >
                        {remaining === null
                          ? 'No Cap'
                          : remaining < 0
                            ? `Over +${formatNumber(Math.abs(remaining))}`
                            : remaining === 0
                              ? 'Exact Quota'
                              : `${formatNumber(remaining)} left`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {(facilityValidation.invalidRegionRows.length > 0 || facilityValidation.unmatchedFacilityRows.length > 0) && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      {facilityValidation.invalidRegionRows.length > 0 && (
                        <>
                          <strong>{facilityValidation.invalidRegionRows.length} row(s)</strong> use regions outside the Health Facility Master List ({facilityValidation.invalidRegionRows.slice(0, 3).map(r => r.region || `Row ${r.rowIdx}`).join(', ')}).{' '}
                        </>
                      )}
                      {facilityValidation.unmatchedFacilityRows.length > 0 && (
                        <>
                          <strong>{facilityValidation.unmatchedFacilityRows.length} facility name(s)</strong> did not match HF Master records.
                        </>
                      )}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

        <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse font-sans">
              <thead>
              {/* Date Header Top Left Row */}
              <tr className="border-b border-slate-300 bg-white">
                <th 
                  colSpan={1} 
                  className="p-2.5 font-bold text-slate-800 text-xs border-r border-slate-300 bg-white tracking-wide"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">Date</span>
                    {isEditingMode ? (
                      <input
                        type="date"
                        value={internalDate}
                        onChange={(e) => {
                          setInternalDate(e.target.value);
                          notifyChange(e.target.value, columns, rows);
                        }}
                        className="p-1 border border-slate-300 rounded text-xs font-mono font-bold"
                      />
                    ) : (
                      <span className="font-mono text-slate-700 font-medium text-[11px]">{internalDate}</span>
                    )}
                  </div>
                </th>
                <th 
                  colSpan={columns.length + 7} 
                  className="p-2.5 bg-slate-50 text-right text-[11px] font-mono text-slate-400 font-normal pr-4"
                >
                  Regional Health Bureau | MOH PMD Medical Device Distribution Matrix ({selectedRegionFilter === 'all' ? 'All Regions' : selectedRegionFilter})
                </th>
              </tr>



              {/* Header Row 1: Matching exact attachment structure */}
              <tr className="border-b border-slate-300 text-xs font-medium">
                <th className="p-2.5 font-bold bg-[#fed7aa] text-slate-900 border-r border-slate-300 w-12 text-center shrink-0">
                  S/N
                </th>
                <th className="p-2.5 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold min-w-[105px]">
                  Date
                </th>
                <th className="p-2.5 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold min-w-[110px]">
                  Region
                </th>
                <th className="p-2.5 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold min-w-[120px]">
                  Zone
                </th>
                <th className="p-2.5 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold min-w-[70px] text-center">
                  Woreda
                </th>
                <th className="p-2.5 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold min-w-[240px]">
                  Name of health facility
                </th>
                 <th className="p-2.5 italic bg-[#dbeafe] text-slate-900 border-r border-slate-300 font-semibold min-w-[120px] text-center">
                   List of Packages
                 </th>
                 {effectiveShowHubColumn && isHubMapped && (
                   <th className="p-2.5 bg-[#fef08a] text-amber-950 font-black border-r border-slate-300 min-w-[90px] text-center uppercase tracking-wider">
                     HUB
                   </th>
                 )}
                {matrixTemplateFormat !== 'item' && columns.map(col => {
                  const total = columnTotals[col.id] || 0;
                  const base = getItemBenchmarkLimit(col);
                  const isOver = base !== null && total > base;
                  return (
                    <th 
                      key={col.id} 
                      className={`p-2.5 border-r border-slate-300 font-semibold text-left min-w-[160px] leading-tight transition-colors ${
                        isOver 
                          ? 'bg-rose-200 text-rose-950 border-rose-400 font-black shadow-inner' 
                          : 'bg-[#fed7aa] text-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold ${
                          isOver ? 'bg-rose-600 text-white font-black animate-pulse' : base !== null ? 'bg-amber-200/80 text-amber-900' : 'text-transparent'
                        }`}>
                          {isOver && base !== null ? `🚨 OVER (+${total - base})` : base !== null ? `Base: ${base}` : ''}
                        </span>
                        <span className="text-[10px] font-mono text-slate-700 font-bold">{total}</span>
                      </div>
                      <div title={col.name}>{col.name}</div>
                    </th>
                  );
                })}
                {effectiveEditable && matrixTemplateFormat !== 'item' && (
                  <th className="p-2 bg-indigo-50/80 border-r border-slate-300 text-center min-w-[120px]">
                    <button
                      type="button"
                      onClick={() => handleQuickAddColumn()}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer mx-auto shadow-2xs"
                      title="Add new equipment / facility column"
                    >
                      <Plus size={13} />
                      <span>+ Add Column</span>
                    </button>
                  </th>
                )}
                {isEditingMode && (
                  <th className="p-2 bg-slate-100 text-center text-slate-500 font-bold min-w-[60px]">
                    Action
                  </th>
                )}
              </tr>

              {/* Header Row 2: Equipment Codes */}
              <tr className="border-b border-slate-300 bg-white text-[11px] font-mono">
                <th className="p-2 bg-[#ffedd5] border-r border-slate-300"></th>
                <th className="p-2 bg-[#ffedd5] border-r border-slate-300"></th>
                <th className="p-2 bg-[#ffedd5] border-r border-slate-300"></th>
                <th className="p-2 bg-[#ffedd5] border-r border-slate-300"></th>
                <th className="p-2 bg-[#ffedd5] border-r border-slate-300"></th>
                <th className="p-2 bg-[#ffedd5] border-r border-slate-300"></th>
                <th className="p-2 bg-[#eff6ff] italic text-slate-600 text-[10px] text-center border-r border-slate-300">List of Packages</th>
                {effectiveShowHubColumn && isHubMapped && (
                  <th className="p-2 bg-[#fef9c3] border-r border-slate-300 text-center font-bold text-amber-900 text-[10px]">HUB</th>
                )}
                {matrixTemplateFormat !== 'item' && columns.map(col => (
                  <th 
                    key={col.id} 
                    className="p-2 bg-white text-slate-700 border-r border-slate-300 font-mono text-[11px] font-bold text-left tracking-tight"
                  >
                    {col.code}
                  </th>
                ))}
                {effectiveEditable && matrixTemplateFormat !== 'item' && (
                  <th className="p-2 bg-indigo-50/40 border-r border-slate-300 font-mono text-[10px] text-indigo-700 font-bold text-center">
                    New Column
                  </th>
                )}
                {isEditingMode && <th className="p-2 bg-slate-100"></th>}
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-slate-200">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={(matrixTemplateFormat === 'item' ? 5 : columns.length + 7 + (effectiveEditable ? 1 : 0)) + (isEditingMode ? 1 : 0)} className="p-8 text-center text-slate-400">
                    No facility rows matching the selected region or filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, rowIdx) => {
                  const facilitiesInRegion = masterHfItems.filter(hf => isRegionMatch(hf.region, row.region));
                  const regionZones = Array.from(
                    new Set(
                      facilitiesInRegion
                        .map(h => h.zoneDescription || h.zoneCode)
                        .filter(Boolean)
                    )
                  ).sort();
                  const regionWoredas = Array.from(
                    new Set(
                      facilitiesInRegion
                        .map(h => h.woredaDescription || h.woreda)
                        .filter(Boolean)
                    )
                  ).sort();
                  const matchedHf = masterHfItems.find(
                    h => (h.customerDescription && h.customerDescription.trim().toLowerCase() === (row.customerDescription || row.healthFacility || '').trim().toLowerCase()) ||
                         (h.customer && h.customer === row.healthFacility)
                  );
                  const activeCustDesc = resolveFacilityNameOnly(
                    row.healthFacility,
                    row.customerDescription,
                    matchedHf?.customerDescription || ''
                  );
                  const isRecentlyLoaded = recentlyLoadedToken && Date.now() - recentlyLoadedToken < 30000;

                  return (
                    <tr key={row.id} className={`transition-all duration-700 ${isRecentlyLoaded ? 'bg-amber-50/90 border-l-4 border-amber-500 shadow-2xs' : 'hover:bg-slate-50/70'}`}>
                      <td className="p-2.5 text-center font-mono font-bold text-slate-500 border-r border-slate-200">
                        {rowIdx + 1}
                      </td>
                      <td className="p-2 text-slate-700 font-mono text-[11px] border-r border-slate-200 whitespace-nowrap">
                        {isEditingMode ? (
                          <input
                            type="date"
                            value={row.date || internalDate}
                            onChange={(e) => handleRowFieldChange(row.id, 'date', e.target.value)}
                            className="p-1 border border-slate-200 rounded text-[11px] font-mono bg-white text-slate-800 focus:outline-none focus:border-amber-500"
                          />
                        ) : (
                          row.date || internalDate
                        )}
                      </td>
                      <td className="p-2.5 text-slate-800 border-r border-slate-200 font-bold min-w-[110px]">
                        {isRecentlyLoaded && (
                          <div className="mb-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-200 text-amber-900 font-mono animate-pulse">
                            ✨ NEW DATA
                          </div>
                        )}
                        {isEditingMode ? (
                          <select
                            value={row.region}
                            onChange={(e) => handleRowFieldChange(row.id, 'region', e.target.value)}
                            className="w-full p-1.5 border border-amber-300 rounded-lg text-xs font-bold bg-amber-50 text-amber-950 cursor-pointer shadow-2xs focus:ring-1 focus:ring-amber-400"
                            title="Selecting a region automatically populates Customer Description & Facility Name from HF Master List"
                          >
                            <option value="">-- Select Region --</option>
                            {uniqueRegions.map(reg => (
                              <option key={reg} value={reg}>{reg}</option>
                            ))}
                          </select>
                        ) : (
                          <div className="flex items-center justify-between group">
                            <span className="font-bold text-slate-900">{row.region}</span>
                            {effectiveEditable && (
                              <button
                                type="button"
                                onClick={() => setIsEditingMode(true)}
                                className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-amber-700 transition"
                                title="Edit region"
                              >
                                <Edit3 size={11} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="p-2.5 text-slate-700 border-r border-slate-200 min-w-[120px]">
                        {isEditingMode ? (
                          regionZones.length > 0 ? (
                            <select
                              value={row.zone}
                              onChange={(e) => handleRowFieldChange(row.id, 'zone', e.target.value)}
                              className="w-full p-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-900 font-medium cursor-pointer"
                              title={`Select Zone strictly within ${row.region}`}
                            >
                              <option value="">-- Select Zone --</option>
                              {row.zone && !regionZones.includes(row.zone) && (
                                <option value={row.zone}>{row.zone}</option>
                              )}
                              {regionZones.map((z, zIdx) => (
                                <option key={zIdx} value={z}>{z}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={row.zone}
                              onChange={(e) => handleRowFieldChange(row.id, 'zone', e.target.value)}
                              className="w-full p-1.5 border border-slate-200 rounded-lg text-xs"
                              placeholder={`Zone for ${row.region}...`}
                            />
                          )
                        ) : (
                          <span className="text-slate-600 font-normal">{row.zone}</span>
                        )}
                      </td>
                      <td className="p-2.5 text-slate-700 border-r border-slate-200 font-mono min-w-[80px]">
                        {isEditingMode ? (
                          regionWoredas.length > 0 ? (
                            <select
                              value={row.woreda}
                              onChange={(e) => handleRowFieldChange(row.id, 'woreda', e.target.value)}
                              className="w-full p-1.5 border border-slate-200 rounded-lg text-xs font-mono text-center bg-white text-slate-900 cursor-pointer"
                              title={`Select Woreda strictly within ${row.region}`}
                            >
                              <option value="">-- Select Woreda --</option>
                              {row.woreda && !regionWoredas.includes(row.woreda) && (
                                <option value={row.woreda}>{row.woreda}</option>
                              )}
                              {regionWoredas.map((w, wIdx) => (
                                <option key={wIdx} value={w}>{w}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={row.woreda}
                              onChange={(e) => handleRowFieldChange(row.id, 'woreda', e.target.value)}
                              className="w-full p-1.5 border border-slate-200 rounded-lg text-xs text-center font-mono"
                              placeholder="Woreda"
                            />
                          )
                        ) : (
                          <span className="text-slate-600 font-mono">{row.woreda}</span>
                        )}
                      </td>
                      <td className="p-2.5 text-slate-900 border-r border-slate-200 min-w-[250px] bg-white">
                        {isEditingMode ? (
                          facilitiesInRegion.length > 0 ? (
                            <div className="space-y-1">
                              <select
                                value={activeCustDesc}
                                onChange={(e) => handleRowFieldChange(row.id, 'customerDescription', e.target.value)}
                                className="w-full p-1.5 border border-amber-300 rounded-lg text-xs font-bold bg-white focus:border-amber-500 text-slate-900 cursor-pointer shadow-2xs transition"
                                title={`Select Health Facility Name strictly for ${row.region} from HF Master List`}
                              >
                                <option value="">-- Select Health Facility --</option>
                                {activeCustDesc && !facilitiesInRegion.some(h => resolveFacilityNameOnly(h.customerDescription, h.customer) === activeCustDesc) && (
                                  <option value={activeCustDesc}>{activeCustDesc}</option>
                                )}
                                <optgroup label={`Facilities strictly in ${row.region} (${facilitiesInRegion.length} in HF Master List)`}>
                                  {facilitiesInRegion.map((hf, hfIdx) => {
                                    const desc = resolveFacilityNameOnly(hf.customerDescription, hf.customer);
                                    return (
                                      <option key={hf.id || hfIdx} value={desc}>
                                        {desc}
                                      </option>
                                    );
                                  })}
                                </optgroup>
                              </select>
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={activeCustDesc}
                              onChange={(e) => handleRowFieldChange(row.id, 'customerDescription', e.target.value)}
                              className="w-full p-1.5 border border-amber-300 rounded-lg text-xs font-bold bg-white focus:border-amber-500 text-slate-900"
                              placeholder="Enter Health Facility Name..."
                            />
                          )
                        ) : (
                          <div className="space-y-0.5">
                            <div className="font-bold text-slate-900 flex items-center justify-between group">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-900">{activeCustDesc}</span>
                              </div>
                              {effectiveEditable && (
                                <button
                                  type="button"
                                  onClick={() => setIsEditingMode(true)}
                                  className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-amber-700 transition"
                                  title="Edit facility name"
                                >
                                  <Edit3 size={11} />
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 font-mono font-bold text-center bg-[#dbeafe]/30 text-blue-900">
                        {isEditingMode ? (
                          <select
                            value={row.packages}
                            onChange={(e) => handleRowFieldChange(row.id, 'packages', e.target.value)}
                            className="p-1 border border-slate-200 rounded text-xs font-mono font-bold"
                          >
                            <option value="">-- Select --</option>
                            <option value="MCH">MCH</option>
                            <option value="OR">OR</option>
                            <option value="ICU">ICU</option>
                            <option value="OPD">OPD</option>
                            <option value="NICU">NICU</option>
                            <option value="Emergency">Emergency</option>
                          </select>
                        ) : (
                          row.packages
                        )}
                      </td>
                      {effectiveShowHubColumn && isHubMapped && (
                        <td className="p-2.5 text-center font-mono font-black border-r border-slate-200 bg-amber-100/70 text-amber-950 min-w-[90px]">
                          {row.hub || ''}
                        </td>
                      )}
                      {matrixTemplateFormat !== 'item' && columns.map(col => {
                        const qty = row.quantities[col.id];
                        const colTotal = columnTotals[col.id] || 0;
                        const colBase = getItemBenchmarkLimit(col);
                        const isColOver = colBase !== null && colTotal > colBase;
                        const hasQty = qty !== undefined && qty > 0;

                        return (
                          <td 
                            key={col.id} 
                            className={`p-1.5 border-r border-slate-200 text-right font-mono font-bold transition-colors ${
                              isColOver && hasQty
                                ? 'bg-rose-100/90 text-rose-950 border-rose-300 font-black'
                                : 'text-slate-800'
                            }`}
                          >
                            {isEditingMode ? (
                              <input
                                type="number"
                                min={0}
                                value={qty === undefined || qty === 0 ? '' : qty}
                                placeholder="0"
                                onChange={(e) => handleCellChange(row.id, col.id, e.target.value)}
                                className={`w-20 ml-auto block px-2 py-1 text-right font-mono font-bold text-xs rounded-md border focus:outline-none focus:ring-2 transition-colors ${
                                  isColOver && hasQty
                                    ? 'bg-rose-50 border-rose-400 text-rose-950 focus:ring-rose-500/20 focus:border-rose-600'
                                    : 'bg-amber-50/50 border-slate-300 text-slate-900 focus:bg-white focus:border-amber-500 focus:ring-amber-500/20'
                                }`}
                              />
                            ) : qty && qty > 0 ? (
                              <span className={isColOver ? 'text-rose-900 font-black' : ''}>{qty}</span>
                            ) : (
                              <span className="text-slate-300 font-normal">-</span>
                            )}
                          </td>
                        );
                      })}
                      {effectiveEditable && matrixTemplateFormat !== 'item' && (
                        <td className="p-2 border-r border-slate-200 text-center bg-slate-50/20 text-slate-300 font-mono text-[10px]">
                          -
                        </td>
                      )}
                      {isEditingMode && (
                        <td className="p-2 text-center">
                          <button
                            onClick={() => handleRemoveRow(row.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                            title="Remove row"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}

              {effectiveEditable && (
                <tr className="bg-amber-50/20 hover:bg-amber-50/40 transition-colors">
                  <td colSpan={(matrixTemplateFormat === 'item' ? 5 : columns.length + 9) + (isEditingMode ? 1 : 0)} className="p-2.5 text-center">
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                      title="Click to append a new health facility row to matrix table"
                    >
                      <Plus size={14} />
                      <span>+ Add Facility Row</span>
                    </button>
                  </td>
                </tr>
              )}
            </tbody>

            {/* Total Footer Row */}
            <tfoot>
              <tr className="bg-slate-100/90 font-bold border-t-2 border-slate-300 text-slate-900 text-xs">
                <td className="p-2.5 border-r border-slate-300 uppercase tracking-wider text-[11px] font-black">
                  Total
                </td>
                <td className="p-2.5 border-r border-slate-300 text-slate-500 text-[11px] text-center">
                  -
                </td>
                <td className="p-2.5 border-r border-slate-300 text-slate-500 text-[11px] text-center">
                  -
                </td>
                <td className="p-2.5 border-r border-slate-300 text-slate-500 text-[11px] text-center">
                  -
                </td>
                <td className="p-2.5 border-r border-slate-300 text-slate-500 text-[11px] text-center">
                  -
                </td>
                <td className="p-2.5 border-r border-slate-300 font-black text-slate-900">
                  {filteredRows.length} Health Facilities
                </td>
                <td className="p-2.5 border-r border-slate-300 text-slate-500 text-[11px] text-center font-mono font-bold bg-[#eff6ff]/30 text-blue-800">
                  -
                </td>
                {effectiveShowHubColumn && isHubMapped && (
                  <td className="p-2.5 border-r border-slate-300 text-center font-mono font-black text-amber-900 bg-amber-100/60 text-[11px]">
                    -
                  </td>
                )}
                {matrixTemplateFormat !== 'item' && columns.map(col => (
                  <td 
                    key={col.id} 
                    className="p-2.5 border-r border-slate-300 text-right font-mono font-black text-amber-700 bg-amber-50/50"
                  >
                    {columnTotals[col.id] || 0}
                  </td>
                ))}
                {effectiveEditable && matrixTemplateFormat !== 'item' && (
                  <td className="p-2.5 border-r border-slate-300 text-center font-mono text-indigo-700 font-bold text-[11px] bg-indigo-50/30">
                    -
                  </td>
                )}
                {isEditingMode && <td className="p-2"></td>}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      </div>
      )}


      {/* MODAL 1: SEND TO MOH (DIRECT INSTITUTIONAL TRANSMITTAL & FULL MATRIX CONFIRMATION) */}
      {isTransmitModalOpen && (
        <div className={`fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center overflow-hidden ${isTransmitModalFullView ? 'p-0' : 'p-3 md:p-5'}`}>
          <div className={`bg-white shadow-2xl border border-slate-200 flex flex-col transition-all duration-200 overflow-hidden ${
            isTransmitModalFullView
              ? 'fixed inset-0 w-screen h-screen rounded-none z-50 p-4 md:p-6'
              : 'rounded-2xl max-w-6xl w-full p-5 md:p-6 animate-scale-in max-h-[92vh]'
          }`}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsTransmitModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                  title="Back to Matrix"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <div className="p-2 rounded-xl bg-slate-900 text-amber-400">
                  <Send className="w-5 h-5" />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm md:text-base font-black text-slate-900 uppercase tracking-tight">
                    Send Region Breakdown Matrix to MOH
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-amber-100 text-amber-900 border border-amber-200">
                    {filteredRows.length} Facilities • {columns.length} Equipment • {formatNumber(grandTotalUnits)} Units
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsTransmitModalFullView(prev => !prev)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-black flex items-center gap-1.5 cursor-pointer transition border border-indigo-200"
                  title={isTransmitModalFullView ? 'Restore normal dialog window' : 'Maximize to full screen'}
                >
                  {isTransmitModalFullView ? (
                    <>
                      <Minimize2 className="w-4 h-4 text-indigo-600" />
                      <span className="uppercase text-[11px]">Normal View</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-4 h-4 text-indigo-600" />
                      <span className="uppercase text-[11px]">Full Screen</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsTransmitModalOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1 my-3">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-5 p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2 flex flex-col justify-between">
                  <label className="flex items-center gap-1.5 text-[11px] font-black text-amber-900 uppercase flex-wrap">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>DSP Project Name</span>
                    <span className="text-[9px] text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded font-mono">Auto-Filled &amp; Locked from EPSS</span>
                  </label>
                  <input 
                    type="text"
                    value={dspProjectName}
                    readOnly
                    disabled
                    placeholder="Auto-filled from EPSS DSP Request to MOH"
                    className="w-full px-3 py-2 border rounded-lg text-xs font-bold bg-slate-100 border-slate-300 text-slate-800 cursor-not-allowed"
                  />
                </div>

                <div className="lg:col-span-7 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 flex flex-col justify-between">
                  <div className="flex justify-between items-center text-slate-500 font-bold uppercase text-[10px]">
                    <span>Matrix Transmittal Payload Summary</span>
                    <span className="text-amber-600 font-mono font-bold">{selectedRegionFilter === 'all' ? 'All Regions' : selectedRegionFilter}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10px]">HEALTH FACILITIES</span>
                      <span className="font-bold text-slate-900">{filteredRows.length} Facilities</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">SELECTED ITEMS</span>
                      <span className="font-bold text-indigo-800">{columns.length} Equipment Types</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">TOTAL EARMARKED UNITS</span>
                      <span className="font-black text-emerald-700">{formatNumber(grandTotalUnits)} Units</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">TRANSMITTAL DATE</span>
                      <span className="font-bold text-slate-900 font-mono">{internalDate}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4 text-xs">
                {/* SELECTED EQUIPMENT ITEM CONFIRMATION TABLE */}
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                  <div className="px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span className="text-xs font-black uppercase tracking-wide">Selected Items Equipment Confirmation ({columns.length})</span>
                    </div>
                    <span className="text-[10px] font-mono font-bold bg-amber-400/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-400/30">
                      {formatNumber(grandTotalUnits)} Total Units
                    </span>
                  </div>

                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-100 text-slate-700 font-bold text-[11px] sticky top-0 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3 w-10 text-center">#</th>
                          <th className="py-2 px-3">Equipment Item Description</th>
                          <th className="py-2 px-3">SAP Material Code</th>
                          <th className="py-2 px-3 text-center">Assigned Facilities</th>
                          <th className="py-2 px-3 text-right">Earmarked Quantity</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                        {columns.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-4 text-center text-slate-400 font-sans italic">
                              No equipment items selected in table.
                            </td>
                          </tr>
                        ) : (
                          columns.map((col, idx) => {
                            const totalQty = filteredRows.reduce((sum, r) => sum + (Number(r.quantities[col.id]) || 0), 0);
                            const facCount = filteredRows.filter(r => (Number(r.quantities[col.id]) || 0) > 0).length;
                            return (
                              <tr key={col.id} className="hover:bg-amber-50/40 transition-colors">
                                <td className="py-2 px-3 text-center text-slate-400 font-sans text-xs">{idx + 1}</td>
                                <td className="py-2 px-3 font-sans font-bold text-slate-900">
                                  {col.name}
                                </td>
                                <td className="py-2 px-3 text-amber-800 font-bold">
                                  {col.code || ''}
                                </td>
                                <td className="py-2 px-3 text-center font-sans">
                                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px] border border-indigo-200">
                                    {facCount} Facilities
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right font-black text-emerald-700">
                                  {formatNumber(totalQty)} units
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-xs">
                        <tr>
                          <td colSpan={3} className="py-2 px-3 text-right font-sans font-black text-slate-700 uppercase text-[10px]">
                            Grand Total Transmittal Quantity:
                          </td>
                          <td className="py-2 px-3 text-center font-sans text-indigo-900">
                            {filteredRows.length} Facilities
                          </td>
                          <td className="py-2 px-3 text-right font-black text-emerald-800 text-sm">
                            {formatNumber(grandTotalUnits)} units
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* FULL REGIONAL HEALTH FACILITY BREAKDOWN MATRIX TABLE */}
                <div className="border border-slate-900 rounded-xl overflow-hidden bg-white shadow-2xs">
                  <div className="px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs font-black uppercase tracking-wide">
                        Full Health Facility Breakdown Matrix Table ({filteredRows.length} Facilities)
                      </span>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-slate-300">
                      Complete Column &amp; Facility View
                    </span>
                  </div>

                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-amber-400 text-slate-950 font-black uppercase text-[10px] border-b-2 border-slate-900">
                          <th className="py-2 px-2.5 border-r border-slate-900 text-center w-10">S/N</th>
                          <th className="py-2 px-3 border-r border-slate-900 whitespace-nowrap">Region</th>
                          <th className="py-2 px-3 border-r border-slate-900 whitespace-nowrap">Zone</th>
                          <th className="py-2 px-3 border-r border-slate-900 whitespace-nowrap">Woreda</th>
                          <th className="py-2 px-3 border-r border-slate-900 min-w-[200px]">Name of Health Facility</th>
                          {activeHubMapped && (
                            <th className="py-2 px-3 border-r border-slate-900 whitespace-nowrap">EPSS Hub</th>
                          )}
                          {columns.map((col) => (
                            <th key={col.id} className="py-2 px-2.5 border-r border-slate-900 text-center min-w-[115px]">
                              <div className="leading-tight">{col.name}</div>
                              {col.code && (
                                <div className="text-[9px] font-mono font-bold text-slate-800 mt-0.5">{col.code}</div>
                              )}
                            </th>
                          ))}
                          <th className="py-2 px-3 text-right whitespace-nowrap bg-amber-300">Row Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-[11px]">
                        {filteredRows.length === 0 ? (
                          <tr>
                            <td colSpan={(activeHubMapped ? 7 : 6) + columns.length} className="py-6 text-center text-slate-400 italic">
                              No health facility rows in this breakdown matrix.
                            </td>
                          </tr>
                        ) : (
                          filteredRows.map((row, rIdx) => {
                            const rowSum = columns.reduce((s, c) => s + (Number(row.quantities[c.id]) || 0), 0);
                            return (
                              <tr key={row.id} className="hover:bg-amber-50/40 transition-colors">
                                <td className="py-2 px-2.5 border-r border-slate-200 text-center font-mono font-bold text-slate-500">
                                  {rIdx + 1}
                                </td>
                                <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">
                                  {row.region || '-'}
                                </td>
                                <td className="py-2 px-3 border-r border-slate-200 text-slate-700 whitespace-nowrap">
                                  {row.zone || '-'}
                                </td>
                                <td className="py-2 px-3 border-r border-slate-200 text-slate-700 whitespace-nowrap">
                                  {row.woreda || '-'}
                                </td>
                                <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-900">
                                  {row.healthFacility || row.customerDescription || '-'}
                                </td>
                                {activeHubMapped && (
                                  <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-indigo-800 whitespace-nowrap">
                                    {row.hub || '-'}
                                  </td>
                                )}
                                {columns.map((col) => {
                                  const qty = Number(row.quantities[col.id]) || 0;
                                  return (
                                    <td
                                      key={`${row.id}-${col.id}`}
                                      className={`py-2 px-2.5 border-r border-slate-200 text-center font-mono ${
                                        qty > 0 ? 'font-black text-emerald-800 bg-emerald-50/40' : 'text-slate-300'
                                      }`}
                                    >
                                      {formatNumber(qty)}
                                    </td>
                                  );
                                })}
                                <td className="py-2 px-3 text-right font-mono font-black text-slate-900 bg-slate-50">
                                  {formatNumber(rowSum)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      {filteredRows.length > 0 && (
                        <tfoot>
                          <tr className="bg-slate-900 text-white font-black text-xs border-t-2 border-slate-900">
                            <td colSpan={activeHubMapped ? 6 : 5} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-400">
                              Grand Total ({filteredRows.length} Facilities):
                            </td>
                            {columns.map((col) => {
                              const colSum = filteredRows.reduce((s, r) => s + (Number(r.quantities[col.id]) || 0), 0);
                              return (
                                <td key={`tot-${col.id}`} className="py-2.5 px-2.5 text-center font-mono text-cyan-300 border-l border-slate-700">
                                  {formatNumber(colSum)}
                                </td>
                              );
                            })}
                            <td className="py-2.5 px-3 text-right font-mono text-emerald-400 border-l border-slate-700">
                              {formatNumber(grandTotalUnits)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>

                {/* Transmittal Destination Notice */}
                <div className="p-3 bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Send className="w-4 h-4 text-amber-400" />
                    <span>Transmittal Destination: Ministry of Health (PMD Directorate)</span>
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-amber-400 text-slate-950 font-mono font-black uppercase">
                    RHB → MOH Submission
                  </span>
                </div>

                <div className="p-3.5 bg-indigo-50/50 border border-indigo-100 rounded-2xl space-y-3">
                  <div className="flex items-center gap-2 mb-1">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    <h4 className="text-[11px] font-black text-slate-900 uppercase">Authorized Person, Role & Organization</h4>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider ml-1">Authorized Person *</label>
                      <input 
                        type="text"
                        placeholder="e.g. Dr. Abebe Bikila"
                        value={manualSignatoryName}
                        onChange={(e) => setManualSignatoryName(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none transition"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider ml-1">Official Role *</label>
                      <input 
                        type="text"
                        placeholder="e.g. Director / Regional Coordinator"
                        value={manualSignatoryRole}
                        onChange={(e) => setManualSignatoryRole(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none transition"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider ml-1">Organization *</label>
                      <div className="flex items-center gap-1.5">
                        <input 
                          type="text"
                          placeholder={allowedTier === 'head-office-dsp' ? 'e.g. EPSS' : 'e.g. RHB'}
                          value={manualSignatoryOrg}
                          onChange={(e) => {
                            const val = e.target.value;
                            const upper = val.trim().toUpperCase();
                            if (allowedTier === 'head-office-dsp') {
                              if (upper === 'MOH' || upper === 'RHB') return;
                            } else {
                              if (upper === 'EPSS' || upper === 'MOH') return;
                            }
                            setManualSignatoryOrg(val);
                          }}
                          className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none transition"
                        />
                        <div className="flex gap-1 shrink-0">
                          {(allowedTier === 'head-office-dsp'
                            ? (['EPSS', 'MOH', 'RHB'] as const)
                            : (['RHB', 'EPSS', 'MOH'] as const)
                          ).map((org) => {
                            const isInactive =
                              allowedTier === 'head-office-dsp'
                                ? org === 'MOH' || org === 'RHB'
                                : org === 'EPSS' || org === 'MOH';
                            const activeScopeLabel = allowedTier === 'head-office-dsp' ? 'EPSS' : 'RHB';
                            return (
                              <button
                                key={org}
                                type="button"
                                disabled={isInactive}
                                onClick={() => {
                                  if (!isInactive) setManualSignatoryOrg(org);
                                }}
                                title={isInactive ? `${org} is Inactive in ${activeScopeLabel} Section` : `Select ${org}`}
                                className={`px-1.5 py-1 text-[10px] font-black rounded-lg border transition ${
                                  isInactive
                                    ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-45 cursor-not-allowed line-through'
                                    : manualSignatoryOrg === org
                                      ? 'bg-indigo-600 text-white border-indigo-700 cursor-pointer'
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
                </div>
              </div>
            </div>

            {(overAllocatedColumns.length > 0 || facilityValidation.invalidRegionRows.length > 0) && (
              <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-950 space-y-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                    <span>Pre-Submission Validation Warnings</span>
                  </span>
                  {overAllocatedColumns.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAutoTrimToBaseBenchmark}
                      className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold cursor-pointer"
                    >
                      Auto-Rebalance Over-Allocations
                    </button>
                  )}
                </div>
                {overAllocatedColumns.length > 0 && (
                  <p className="text-[11px] font-mono">
                    Over-allocated: {overAllocatedColumns.map(o => `${o.col.name} (+${o.excess} over ${o.base})`).join('; ')}
                  </p>
                )}
                {facilityValidation.invalidRegionRows.length > 0 && (
                  <p className="text-[11px]">
                    {facilityValidation.invalidRegionRows.length} row(s) contain regions not present in the Health Facility Master List.
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => setIsTransmitModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={overAllocatedColumns.length > 0}
                onClick={() => {
                  if (overAllocatedColumns.length > 0) {
                    alert('Please rebalance over-allocated equipment quantities to match the quota before transmitting.');
                    return;
                  }
                  if (!manualSignatoryName.trim() || !manualSignatoryRole.trim()) {
                    alert('Please fill in Authorized Person and Role before transmitting.');
                    return;
                  }
                  const matchedSourceRec =
                    activeDraftRecord ||
                    [...(scopedBreakdownRequests || []), ...(breakdownRequests || []), ...(dspSourceRecords || [])].find(
                      r => r.id === selectedRequestId
                    );
                  const cleanDspName = resolveCanonicalEpssDspName(breakdownRequests || scopedBreakdownRequests, matchedSourceRec) || dspProjectName || '';
                  const year = new Date().getFullYear();
                  const randNum = Math.floor(100 + Math.random() * 900);
                  const brkRef = `RHB/MOH-BRK/${year}/${randNum}`;
                  const targetOrg = 'Ministry of Health (PMD Directorate)';
                  const cleanOrg = manualSignatoryOrg.trim();

                  const resolvedTargetedRegions: string[] = isRhbScopedUser && lockedRhbRegion
                    ? [lockedRhbRegion]
                    : selectedRegionFilter !== 'all'
                      ? [selectedRegionFilter]
                      : (() => {
                          const fromRows = Array.from(
                            new Set(
                              filteredRows
                                .map(r => (r.region || '').trim())
                                .filter(reg => reg && reg.toLowerCase() !== 'all')
                            )
                          );
                          if (fromRows.length > 0) return fromRows;
                          const strippedOrg = cleanOrg
                            .replace(/\bregional health bureau\b/gi, '')
                            .replace(/\bhealth bureau\b/gi, '')
                            .trim();
                          return strippedOrg && strippedOrg.toUpperCase() !== 'RHB' && strippedOrg.toUpperCase() !== 'MOH'
                            ? [strippedOrg]
                            : [];
                        })();
                  const resolvedRegionLabel = resolvedTargetedRegions.join(', ');

                  const rhbRecord: DspWorkflowRecord = {
                    id: `dsp-rhb-moh-${Date.now()}`,
                    dspRefNumber: brkRef,
                    sourceDossierId: matchedSourceRec?.sourceDossierId || matchedSourceRec?.id,
                    sourceDspRefNumber: matchedSourceRec?.sourceDspRefNumber || matchedSourceRec?.dspRefNumber,
                    stage: 'rhb-to-moh',
                    subStage: '3.2',
                    stageTitle: 'Submit Breakdown to MOH',
                    senderOrg: cleanOrg,
                    organization: cleanOrg,
                    recipientOrg: targetOrg,
                    dspName: cleanDspName,
                    subject: cleanDspName
                      ? `DSP [${cleanDspName}]: Regional Health Facility Breakdown Transmitted to MOH (${filteredRows.length} Facilities)`
                      : `Regional Health Facility Breakdown Transmitted to MOH (${filteredRows.length} Facilities)`,
                    status: 'Returned to MOH',
                    dateSubmitted: internalDate || new Date().toISOString().split('T')[0],
                    createdAt: new Date().toISOString(),
                    approvedDate: internalDate || new Date().toISOString().split('T')[0],
                    totalDevices: columns.length,
                    totalQuantity: grandTotalUnits,
                    totalValuationETB: 0,
                    targetedRegions: resolvedTargetedRegions,
                    targetedFacilitiesCount: filteredRows.length,
                    officialLetterRef: `RHB/LET/${year}/${Math.floor(1000 + Math.random() * 9000)}`,
                    signatory: manualSignatoryName,
                    authorizedPerson: manualSignatoryName,
                    signatoryRole: manualSignatoryRole,
                    role: manualSignatoryRole,
                    facilityMatrixData: {
                      date: internalDate,
                      region: resolvedRegionLabel,
                      columns,
                      rows: filteredRows.map(r => ({
                        ...r,
                        region: (r.region || '').trim() || (resolvedTargetedRegions.length === 1 ? resolvedTargetedRegions[0] : '')
                      }))
                    },
                    itemsIncluded: columns.map(c => ({
                      material: c.code,
                      description: c.name,
                      quantity: filteredRows.reduce((sum, r) => sum + (Number(r.quantities[c.id]) || 0), 0),
                      plant: filteredRows[0]?.hub || ''
                    })),
                    notes: `Official Health Facility Breakdown Matrix submitted by ${manualSignatoryName} (${manualSignatoryRole}${cleanOrg ? `, ${cleanOrg}` : ''}) to Ministry of Health (PMD Directorate). Stored in Breakdown Received from RHB & Breakdown Aggregation by RHB.`
                  };

                  onTransmitRecord?.(rhbRecord);
                  setSelectedSentDossierId(rhbRecord.id);
                  setShowSentDossiersSection(true);

                  try {
                    pushCentralMasterData({
                      dspReceivedMohRows: filteredRows,
                      updatedBy: cleanOrg ? `${cleanOrg} - ${manualSignatoryName}` : manualSignatoryName,
                      updateKind: `Transmit Region Breakdown Matrix to MOH (${filteredRows.length} Facilities, ${grandTotalUnits} Units)`
                    });
                  } catch (e) {
                    console.warn(e);
                  }
                  setIsTransmitModalOpen(false);
                  showToast(`✓ Successfully Sent Regional Breakdown Matrix (${filteredRows.length} Facilities) to Ministry of Health! Archived in Sent Dossiers & stored in Breakdown Received from RHB / Breakdown Aggregation by RHB.`);
                }}
                className="px-5 py-2.5 rounded-xl font-black transition cursor-pointer flex items-center gap-1.5 shadow-md active:scale-95 text-xs bg-slate-900 hover:bg-black text-amber-400"
              >
                <Send className="w-3.5 h-3.5 text-amber-400" />
                <span>Submit Breakdown to Ministry of Health (MOH)</span>
              </button>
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
                  <h3 className="text-sm font-black text-slate-900">Send Region Breakdown Matrix via Email</h3>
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
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">To (MOH Email)</label>
                  <input
                    type="email"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">CC (EPSS Email)</label>
                  <input
                    type="email"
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
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-indigo-500 font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Payload Summary Preview</label>
                <textarea
                  rows={5}
                  readOnly
                  value={`Region Breakdown Matrix (${selectedRegionFilter === 'all' ? 'All Regions' : selectedRegionFilter})\nTotal Health Facilities: ${filteredRows.length}\nTotal Equipment Units: ${grandTotalUnits} Units\nDate: ${internalDate}`}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] text-slate-700"
                />
              </div>

              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center justify-between text-indigo-950">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
                  <div>
                    <div className="font-bold text-xs">DSP_Region_To_MOH_Breakdown_{selectedRegionFilter !== 'all' ? selectedRegionFilter : 'All_Regions'}_${internalDate}.xlsx</div>
                    <div className="text-[10px] text-indigo-600">Official Two-Tier Excel Attachment ({filteredRows.length} Facilities)</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportExcel}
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
                  onClick={() => {
                    handleExportExcel();
                    const mailtoUrl = `mailto:${encodeURIComponent(emailTo)}?cc=${encodeURIComponent(emailCc)}&subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent('Please find attached the official Region Breakdown Matrix Excel file.')}`;
                    window.location.href = mailtoUrl;
                    setIsEmailModalOpen(false);
                    showToast(`✓ Excel downloaded & mail client launched for ${emailTo}`);
                  }}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Dispatch Email to MOH</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: SEND VIA WHATSAPP */}
      {isWhatsAppModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 shadow-2xl border border-slate-200 space-y-4 animate-scale-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Send Region Breakdown Matrix via WhatsApp</h3>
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
                <label className="block text-[11px] font-bold text-slate-700 mb-1">MOH WhatsApp Contact / Phone Number</label>
                <input
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="Enter WhatsApp phone number"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold focus:outline-none focus:border-emerald-500 text-slate-900"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700">WhatsApp Payload Summary</label>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = `*EPSS REGIONAL BREAKDOWN MATRIX TO MOH*\nDate: ${internalDate}\nRegion: ${selectedRegionFilter}\nFacilities: ${filteredRows.length}\nTotal Units: ${grandTotalUnits}`;
                      navigator.clipboard.writeText(msg);
                      setWaCopied(true);
                      setTimeout(() => setWaCopied(false), 3000);
                      showToast('✓ WhatsApp payload copied to clipboard');
                    }}
                    className="text-[11px] font-bold text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{waCopied ? 'Copied!' : 'Copy Text'}</span>
                  </button>
                </div>
                <textarea
                  rows={6}
                  readOnly
                  value={`*🏥 ETHIOPIAN PHARMACEUTICAL SUPPLY SERVICE (EPSS)*\n*OFFICIAL REGIONAL HEALTH FACILITY BREAKDOWN MATRIX*\n*Date:* ${internalDate}\n*Region:* ${selectedRegionFilter !== 'all' ? selectedRegionFilter : 'All Regions'}\n*Facilities Count:* ${filteredRows.length}\n*Total Units:* ${formatNumber(grandTotalUnits)} Units\n\nFacilities Allocated: ${filteredRows.map(r => r.customerDescription || r.healthFacility).slice(0, 10).join(', ')}${filteredRows.length > 10 ? '...' : ''}`}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] text-slate-700"
                />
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
                  onClick={() => {
                    handleExportExcel();
                    const cleanPhone = waPhone.replace(/\D/g, '');
                    const msg = `*EPSS REGIONAL BREAKDOWN MATRIX TO MOH*\nDate: ${internalDate}\nRegion: ${selectedRegionFilter}\nFacilities: ${filteredRows.length}\nTotal Units: ${grandTotalUnits}`;
                    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
                    window.open(url, '_blank');
                    setIsWhatsAppModalOpen(false);
                    showToast(`✓ Opened WhatsApp Web & downloaded Excel file`);
                  }}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Launch WhatsApp Web</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* 8-Column Institutional Request Selection Modal */}
      {isRequestModalOpen && (
        <div className={`fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 transition-all duration-300 ${
          isRequestModalFullScreen ? 'p-0' : ''
        }`}>
          <div className={`bg-white shadow-2xl border border-slate-200 animate-scale-in flex flex-col transition-all duration-300 ${
            isRequestModalFullScreen 
              ? 'w-full h-full rounded-none max-w-none max-h-none p-5' 
              : 'rounded-3xl max-w-5xl w-full p-6 max-h-[90vh]'
          }`}>
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsRequestModalOpen(false)}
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
                    <h3 className="text-base font-black text-slate-900">
                      {isHeadOfficeHubMapMode ? 'Select EPSS DSP Dossier (DSP Received from MOH / Map HF to Hub)' : 'Select Breakdown Request Source Data'}
                    </h3>
                    {hierarchyScopeTitle && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-50 text-orange-800 border border-orange-200">
                        {hierarchyScopeTitle}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsRequestModalFullScreen(!isRequestModalFullScreen)}
                  className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer transition flex items-center gap-1.5 text-xs font-bold border border-slate-200"
                  title={isRequestModalFullScreen ? 'Exit Full Screen' : 'Full Screen View'}
                >
                  {isRequestModalFullScreen ? (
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
                  onClick={() => setIsRequestModalOpen(false)}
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
                  {scopedBreakdownRequests.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center border border-slate-900 text-slate-400 font-medium italic">
                        {hierarchyScopeTitle
                          ? `No dossiers available in ${hierarchyScopeTitle}.`
                          : 'No breakdown requests available.'}
                      </td>
                    </tr>
                  ) : (
                    scopedBreakdownRequests.map((rec, idx) => {
                      const dspInfo = getDossierDisplayInfo(rec, idx);
                      const isSelected = selectedRequestId === rec.id;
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
                                handleSelectBreakdownRequest(rec.id);
                                setIsRequestModalOpen(false);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition ${
                                isSelected ? 'bg-amber-400 text-slate-950' : 'bg-slate-900 hover:bg-black text-white'
                              }`}
                              title="View this breakdown request"
                            >
                              <Eye className="w-3 h-3" />
                              <span>{isSelected ? 'Viewing' : 'View'}</span>
                            </button>
                          </td>
                          <td className="py-2 px-3 border border-slate-900">
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectBreakdownRequest(rec.id);
                                setIsRequestModalOpen(false);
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
                Isolated Dossiers Available: <strong className="text-slate-800">{scopedBreakdownRequests.length}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsRequestModalOpen(false)}
                  className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESUME FROM EXCEL VALIDATION MODAL */}
      {excelImportPreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Resume from Excel — Master List Validation</h3>
                  <p className="text-[11px] text-slate-500 font-mono">{excelImportPreview.fileName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExcelImportPreview(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] text-slate-500 font-sans">Parsed Rows</div>
                <div className="text-base font-bold text-slate-900">{excelImportPreview.rows.length}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-[10px] text-emerald-700 font-sans">HF Master Matched</div>
                <div className="text-base font-bold text-emerald-900">{excelImportPreview.matchedFacilityCount}</div>
              </div>
              <div className={`p-2.5 rounded-xl border ${excelImportPreview.unmatchedRegionRows.length > 0 ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200'}`}>
                <div className="text-[10px] text-slate-600 font-sans">Invalid Regions</div>
                <div className={`text-base font-bold ${excelImportPreview.unmatchedRegionRows.length > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                  {excelImportPreview.unmatchedRegionRows.length}
                </div>
              </div>
              <div className={`p-2.5 rounded-xl border ${excelImportPreview.unmatchedFacilityRows.length > 0 ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
                <div className="text-[10px] text-slate-600 font-sans">Unmatched Facilities</div>
                <div className={`text-base font-bold ${excelImportPreview.unmatchedFacilityRows.length > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
                  {excelImportPreview.unmatchedFacilityRows.length}
                </div>
              </div>
            </div>

            {(excelImportPreview.unmatchedRegionRows.length > 0 || excelImportPreview.unmatchedFacilityRows.length > 0) && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 space-y-1 max-h-36 overflow-y-auto">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>Master List Exceptions Detected (You can still import and fix inline):</span>
                </div>
                {excelImportPreview.unmatchedRegionRows.slice(0, 6).map((item, idx) => (
                  <div key={`ur-${idx}`} className="font-mono">
                    Row {item.rowIdx}: Region &ldquo;{item.rawRegion}&rdquo; not in HF Master ({item.facility || 'No facility'})
                  </div>
                ))}
                {excelImportPreview.unmatchedFacilityRows.slice(0, 6).map((item, idx) => (
                  <div key={`uf-${idx}`} className="font-mono">
                    Row {item.rowIdx}: Facility &ldquo;{item.rawFacility}&rdquo; not matched in {item.region || 'selected region'}
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setExcelImportPreview(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => applyExcelImportPreview('merge')}
                className="px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold cursor-pointer"
              >
                Merge Into Current Draft
              </button>
              <button
                type="button"
                onClick={() => applyExcelImportPreview('replace')}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold cursor-pointer"
              >
                Replace Active Draft ({excelImportPreview.rows.length} Rows)
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

