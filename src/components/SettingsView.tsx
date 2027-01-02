import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  Globe,
  Database,
  RefreshCw,
  CheckCircle2,
  Shield,
  ShieldCheck,
  Bell,
  Sliders,
  Palette,
  Volume2,
  VolumeX,
  Download,
  Upload,
  RotateCcw,
  Activity,
  AlertTriangle,
  Info,
  Layers,
  Sparkles,
  Copy,
  Check,
  Building2,
  Coins,
  Clock,
  ExternalLink,
  Type,
  ZoomIn,
  ZoomOut,
  Maximize2,
  User,
  KeyRound,
  Plus,
  Trash2,
  Lock,
  FileSpreadsheet,
  FileText,
  Archive,
  Boxes,
  PackageCheck,
  Hospital,
  Package,
  HeartPulse,
  ShoppingBag,
  Wrench,
  ClipboardList,
  Send,
  Landmark,
  ChevronDown,
  Search,
  BookOpen
} from 'lucide-react';
import { Language } from '../utils/localization';
import { UserGuideView } from './UserGuideView';
import {
  HeaderNavThemeId,
  MasterDataLog,
  DspWorkflowRecord,
  MedicalDeviceItem,
  HealthFacilityRecord,
  MaterialMasterRecord,
  MultipleStockRecord,
  ReceivingDataRecord,
  DistributionDataRecord,
  SupplyPlanRecord,
  CommittedDemandRecord,
  DonationReceivingRecord,
  InstallationWarrantyRecord,
  ContractManagementRecord,
  ProgramMdRecord,
  MohMdRecord,
  NationalSpecRecord,
  AgreementProcurementRecord,
  DeviceDocument,
  AuthUser,
  NoBkdItem
} from '../types';
import { HEADER_NAV_THEMES } from '../utils/headerNavThemes';
import { ThemeCreatorSection } from './ThemeCreatorSection';
import { MultipleStockUploadModal } from './MultipleStockUploadModal';
import { HFListUploadModal } from './HFListUploadModal';
import { MaterialMasterUploadModal } from './MaterialMasterUploadModal';
import { ReceivingDataUploadModal } from './ReceivingDataUploadModal';
import { DistributionDataUploadModal } from './DistributionDataUploadModal';
import { MultipleAgreementUploadModal } from './MultipleAgreementUploadModal';
import { HFMasterDataRegionalUploadModal } from './HFMasterDataRegionalUploadModal';
import { UploadAllVisibleSqlModal } from './UploadAllVisibleSqlModal';
import { SupplyPlanUploadModal } from './SupplyPlanUploadModal';
import { CommittedDemandUploadModal } from './CommittedDemandUploadModal';
import { DonationReceivingUploadModal } from './DonationReceivingUploadModal';
import { InstallationWarrantyUploadModal } from './InstallationWarrantyUploadModal';
import { ContractManagementUploadModal } from './ContractManagementUploadModal';
import { ProgramMdAgreementUploadModal } from './ProgramMdAgreementUploadModal';
import { MohMdUploadModal } from './MohMdUploadModal';
import { NationalSpecUploadModal } from './NationalSpecUploadModal';
import { AgreementProcurementUploadModal } from './AgreementProcurementUploadModal';
import { DocumentArchiveUploadModal } from './DocumentArchiveUploadModal';
import { DspRequestTemplateUploadModal } from './DspRequestTemplateUploadModal';
import { RhbSubmissionUploadModal } from './RhbSubmissionUploadModal';
import { Stage4MatrixUploadModal } from './Stage4MatrixUploadModal';
import { Stage4MatrixData } from './Stage4MohSubmittedMatrixTable';
import { MappingBreakdownUploadModal } from './MappingBreakdownUploadModal';
import { RegionBreakdownMatrixData } from './RegionBreakdownMatrixTable';
import { PWAInstallButton } from './PWAInstallPrompt';
import { resolveCanonicalEpssDspName } from '../utils/dspDisplayUtils';
import { getDspStatusDefinition, normalizeDspStatus } from '../utils/dspStatusDefinitions';
import {
  SystemSettingsConfig,
  loadSystemSettings,
  saveSystemSettings,
  resetSystemSettingsToDefaults,
  playSystemAudioChime,
  runLiveSystemDiagnostics,
  DiagnosticReport,
  applyFontScaleToDOM
} from '../utils/systemSettings';
import {
  fetchAuthorizedUsers,
  addAuthorizedUser,
  deleteAuthorizedUser,
  resetUserPassword,
  updateAuthorizedUser,
  AuthorizedUser
} from '../utils/userManager';
import {
  ACCESS_ROLE_PRESETS,
  ALL_SIDEBAR_ACTIVITY_IDS,
  SIDEBAR_ACTIVITY_CATALOG,
  SIDEBAR_ACTIVITY_GROUPS,
  AccessScopeType,
  UserAccessScope,
  getAssignableHubSummaries,
  getAssignableRegionSummaries,
  getDefaultActivitiesForRole,
  getPresetIdForRole,
  hasSettingsSectionAccess,
  hasUploadCenterToolAccess,
  isViewerRole,
  normalizeAllowedActivitiesList,
  resolveUserAccessScope,
  stripViewerRestrictedActivities
} from '../utils/accessScope';

interface SettingsViewProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  headerNavThemeId: HeaderNavThemeId;
  onThemeChange: (themeId: HeaderNavThemeId) => void;
  isOnline: boolean;
  onSyncNow: () => void;
  isSyncing: boolean;
  fontScale: 'normal' | 'large' | 'compact' | 'maximize';
  onFontScaleChange: (scale: 'normal' | 'large' | 'compact' | 'maximize') => void;
  userId?: string;
  currentUser?: AuthUser | null;
  accessScope?: UserAccessScope | null;
  isAdmin?: boolean;
  items?: MedicalDeviceItem[];
  hfListItems?: HealthFacilityRecord[];
  materialMasterItems?: MaterialMasterRecord[];
  multipleStockItems?: MultipleStockRecord[];
  receivingDataRecords?: ReceivingDataRecord[];
  distributionDataRecords?: DistributionDataRecord[];
  supplyPlanRecords?: SupplyPlanRecord[];
  committedDemandRecords?: CommittedDemandRecord[];
  donationReceivingRecords?: DonationReceivingRecord[];
  installationWarrantyRecords?: InstallationWarrantyRecord[];
  contractManagementRecords?: ContractManagementRecord[];
  programMdRecords?: ProgramMdRecord[];
  mohMdRecords?: MohMdRecord[];
  nationalSpecRecords?: NationalSpecRecord[];
  agreementProcurementRecords?: AgreementProcurementRecord[];
  documents?: DeviceDocument[];
  dspRecords?: DspWorkflowRecord[];
  onImportExcel?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onUploadMultipleStockData?: (records: any[], mode: 'replace' | 'append') => void;
  onUploadHealthFacilities?: (facilities: any[]) => void;
  onUploadMaterialMaster?: (items: any[]) => void;
  onUploadReceivingData?: (records: any[]) => void;
  onUploadDistributionData?: (records: any[]) => void;
  onUploadSupplyPlanData?: (records: SupplyPlanRecord[], mode: 'append' | 'replace', fileName?: string) => void;
  onUploadCommittedDemandData?: (records: CommittedDemandRecord[], mode: 'append' | 'replace', fileName?: string) => void;
  onUploadDonationReceivingData?: (records: DonationReceivingRecord[], mode: 'append' | 'replace', fileName?: string) => void;
  onUploadInstallationWarrantyData?: (records: InstallationWarrantyRecord[], mode?: 'append' | 'replace', fileName?: string) => void;
  onUploadContractManagementData?: (records: ContractManagementRecord[], mode?: 'append' | 'replace', fileName?: string) => void;
  onUploadProgramMdData?: (records: ProgramMdRecord[], mode?: 'append' | 'replace', files?: { name: string; url: string }[]) => void;
  onUploadMohMdData?: (records: MohMdRecord[], mode?: 'append' | 'replace', files?: { name: string; url: string }[]) => void;
  onUploadNationalSpecData?: (records: NationalSpecRecord[], mode: 'append' | 'replace', fileName?: string) => void;
  onUploadAgreementProcurementData?: (records: AgreementProcurementRecord[], mode?: 'append' | 'replace') => void;
  onUploadBatches?: (batches: any[], confirmedBatch?: any) => void;
  onApplyRegionalMappings?: (mappings: Record<string, string>) => void;
  onBulkUploadNoBkdItems?: (newBreakdowns: NoBkdItem[]) => void;
  onAddDocument?: (doc: DeviceDocument) => void;
  onOpenMohUploadModal?: () => void;
  onUploadRhbDspRecord?: (newRecord: DspWorkflowRecord) => void;
  onUploadStage4MatrixData?: (matrixData: Stage4MatrixData) => void;
  onUploadMappingBreakdownData?: (matrixData: RegionBreakdownMatrixData, mode?: 'replace' | 'append') => void;
  onNavigateTab?: (tab: string) => void;
  onClearAllSystemData?: () => void;
  totalSystemRecordsCount?: number;
}

type SettingsSection = 'general' | 'appearance' | 'theme-creator' | 'thresholds' | 'notifications' | 'backup' | 'logs' | 'moh-history' | 'diagnostics' | 'users' | 'upload-center' | 'user-guide';

export const SettingsView: React.FC<SettingsViewProps> = ({
  language,
  onLanguageChange,
  headerNavThemeId,
  onThemeChange,
  isOnline,
  onSyncNow,
  isSyncing,
  fontScale,
  onFontScaleChange,
  userId,
  currentUser = null,
  accessScope = null,
  isAdmin = false,
  items = [],
  hfListItems = [],
  materialMasterItems = [],
  multipleStockItems = [],
  receivingDataRecords = [],
  distributionDataRecords = [],
  supplyPlanRecords = [],
  committedDemandRecords = [],
  donationReceivingRecords = [],
  installationWarrantyRecords = [],
  contractManagementRecords = [],
  programMdRecords = [],
  mohMdRecords = [],
  nationalSpecRecords = [],
  agreementProcurementRecords = [],
  documents = [],
  dspRecords = [],
  onImportExcel,
  onUploadMultipleStockData,
  onUploadHealthFacilities,
  onUploadMaterialMaster,
  onUploadReceivingData,
  onUploadDistributionData,
  onUploadSupplyPlanData,
  onUploadCommittedDemandData,
  onUploadDonationReceivingData,
  onUploadInstallationWarrantyData,
  onUploadContractManagementData,
  onUploadProgramMdData,
  onUploadMohMdData,
  onUploadNationalSpecData,
  onUploadAgreementProcurementData,
  onUploadBatches,
  onApplyRegionalMappings,
  onBulkUploadNoBkdItems,
  onAddDocument,
  onOpenMohUploadModal,
  onUploadRhbDspRecord,
  onUploadStage4MatrixData,
  onUploadMappingBreakdownData,
  onNavigateTab,
  onClearAllSystemData,
  totalSystemRecordsCount = 0
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSection>('general');
  const [settings, setSettings] = useState<SystemSettingsConfig>(() => ({
    ...loadSystemSettings(),
    fontScale
  }));

  // Upload modal visibility states for centralized Data Upload Center
  const [isMultipleStockUploadOpen, setIsMultipleStockUploadOpen] = useState(false);
  const [isHfListUploadOpen, setIsHfListUploadOpen] = useState(false);
  const [isMaterialMasterUploadOpen, setIsMaterialMasterUploadOpen] = useState(false);
  const [isReceivingUploadOpen, setIsReceivingUploadOpen] = useState(false);
  const [isDistributionUploadOpen, setIsDistributionUploadOpen] = useState(false);
  const [isAgreementUploadOpen, setIsAgreementUploadOpen] = useState(false);
  const [isRegionalHfUploadOpen, setIsRegionalHfUploadOpen] = useState(false);
  const [isSqlUploadOpen, setIsSqlUploadOpen] = useState(false);
  const [isSupplyPlanUploadOpen, setIsSupplyPlanUploadOpen] = useState(false);
  const [isCommittedDemandUploadOpen, setIsCommittedDemandUploadOpen] = useState(false);
  const [isDonationReceivingUploadOpen, setIsDonationReceivingUploadOpen] = useState(false);
  const [isInstallationUploadOpen, setIsInstallationUploadOpen] = useState(false);
  const [isContractMgmtUploadOpen, setIsContractMgmtUploadOpen] = useState(false);
  const [isProgramMdUploadOpen, setIsProgramMdUploadOpen] = useState(false);
  const [isMohMdUploadOpen, setIsMohMdUploadOpen] = useState(false);
  const [isNationalSpecUploadOpen, setIsNationalSpecUploadOpen] = useState(false);
  const [isAgreementProcurementUploadOpen, setIsAgreementProcurementUploadOpen] = useState(false);
  const [isDocumentArchiveUploadOpen, setIsDocumentArchiveUploadOpen] = useState(false);
  const [docArchiveDefaultCategory, setDocArchiveDefaultCategory] = useState<'Official MoH Letters' | 'Breakdown Reports'>('Official MoH Letters');
  const [isDspRequestUploadOpen, setIsDspRequestUploadOpen] = useState(false);
  const [isRhbUploadOpen, setIsRhbUploadOpen] = useState(false);
  const [isStage4MatrixUploadOpen, setIsStage4MatrixUploadOpen] = useState(false);
  const [isMappingBreakdownUploadOpen, setIsMappingBreakdownUploadOpen] = useState(false);
  const masterInventoryInputRef = useRef<HTMLInputElement>(null);
  const [uploadCenterSearch, setUploadCenterSearch] = useState('');

  const hasAdminAccess = Boolean(
    isAdmin ||
      currentUser?.isAdmin ||
      currentUser?.role?.toLowerCase().trim() === 'admin' ||
      currentUser?.role?.toLowerCase().includes('system admin')
  );

  const effectiveScope = React.useMemo(
    () => accessScope || resolveUserAccessScope(currentUser, hfListItems),
    [accessScope, currentUser, hfListItems]
  );

  const canAccessSection = React.useCallback(
    (sectionId: SettingsSection): boolean =>
      sectionId === 'user-guide' || hasAdminAccess || hasSettingsSectionAccess(effectiveScope, sectionId),
    [hasAdminAccess, effectiveScope]
  );

  const canManageUsers = !effectiveScope.isReadOnly && canAccessSection('users');
  const canUseUploadCenter = !effectiveScope.isReadOnly && canAccessSection('upload-center');

  useEffect(() => {
    const handleOpenUploadCenter = () => {
      if (canUseUploadCenter) {
        setActiveSection('upload-center');
      }
    };
    window.addEventListener('epss:open-upload-center', handleOpenUploadCenter);
    return () => window.removeEventListener('epss:open-upload-center', handleOpenUploadCenter);
  }, [canUseUploadCenter]);

  useEffect(() => {
    setSettings(prev => (prev.fontScale === fontScale ? prev : { ...prev, fontScale }));
  }, [fontScale]);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);
  const [diagnosticReport, setDiagnosticReport] = useState<DiagnosticReport | null>(null);
  const [isRunningDiag, setIsRunningDiag] = useState(false);
  const [isMigratingCloud2, setIsMigratingCloud2] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // User Access & Credential Management State
  const [usersList, setUsersList] = useState<AuthorizedUser[]>([]);
  const [usersError, setUsersError] = useState<string | null>(null);
  const reloadUsers = async () => {
    if (!canManageUsers) return;
    try {
      setUsersList(await fetchAuthorizedUsers());
      setUsersError(null);
    } catch (err: any) {
      setUsersError(err?.message || 'Could not load users');
    }
  };
  useEffect(() => {
    if (canManageUsers) {
      reloadUsers();
    }
  }, [canManageUsers]);
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('Branch Level');
  const [newUserHub, setNewUserHub] = useState('Hawassa Hub (Sidama)');
  const [isNewUserAdmin, setIsNewUserAdmin] = useState(false);
  const [newUserActivities, setNewUserActivities] = useState<string[]>(() => getDefaultActivitiesForRole('hub', false));

  const [editingUser, setEditingUser] = useState<AuthorizedUser | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserRole, setEditUserRole] = useState('');
  const [editUserHub, setEditUserHub] = useState('All Hubs & Warehouses (National)');
  const [editUserIsAdmin, setEditUserIsAdmin] = useState(false);
  const [editUserIsActive, setEditUserIsActive] = useState(true);
  const [editUserActivities, setEditUserActivities] = useState<string[]>([]);
  const [isSavingUserEdit, setIsSavingUserEdit] = useState(false);

  const [resetModalUserId, setResetModalUserId] = useState<string | null>(null);
  const [assignedPasswordInput, setAssignedPasswordInput] = useState('');
  const [userReferenceView, setUserReferenceView] = useState<'none' | 'activities' | 'regions' | 'hubs'>('none');
  const [activityMatrixRoleFilter, setActivityMatrixRoleFilter] = useState<'all' | 'moh' | 'region' | 'hub' | 'national'>('moh');
  const [userScopeFilter, setUserScopeFilter] = useState<'all' | 'admin' | 'national' | 'region' | 'branch' | 'viewer'>('all');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [isActivityDropdownOpen, setIsActivityDropdownOpen] = useState(false);
  const [activitySearchQuery, setActivitySearchQuery] = useState('');
  const [isHubDropdownOpen, setIsHubDropdownOpen] = useState(false);
  const [hubSearchQuery, setHubSearchQuery] = useState('');

  const regionScopeSummaries = React.useMemo(
    () => getAssignableRegionSummaries(hfListItems),
    [hfListItems]
  );
  const hubScopeSummaries = React.useMemo(
    () => getAssignableHubSummaries(hfListItems),
    [hfListItems]
  );

  // Master Data Upload Logs State
  const [uploadLogs, setUploadLogs] = useState<MasterDataLog[]>([]);

  useEffect(() => {
    fetch('/api/master-data-logs')
      .then(res => res.json())
      .then(data => {
        if (data.logs) setUploadLogs(data.logs);
      })
      .catch(err => console.warn('Failed to fetch logs from Supabase:', err));
  }, []);

  useEffect(() => {
    setSettings(prev => ({
      ...prev,
      language,
      headerNavThemeId
    }));
  }, [language, headerNavThemeId]);

  // Listen to sidebar sub-nav clicks & pending navigation state
  useEffect(() => {
    try {
      const pending = window.sessionStorage.getItem('epss_pending_settings_section') as SettingsSection | null;
      if (pending) {
        window.sessionStorage.removeItem('epss_pending_settings_section');
        if (canAccessSection(pending)) {
          setActiveSection(pending);
        }
      }
    } catch {
      // ignore storage errors
    }

    const handleSectionSelect = (e: Event) => {
      const customEvent = e as CustomEvent<SettingsSection>;
      if (customEvent.detail && canAccessSection(customEvent.detail)) {
        setActiveSection(customEvent.detail);
      }
    };
    window.addEventListener('epss_select_settings_section', handleSectionSelect);
    return () => window.removeEventListener('epss_select_settings_section', handleSectionSelect);
  }, [canAccessSection]);

  useEffect(() => {
    if (!canAccessSection(activeSection)) {
      const allOrder: SettingsSection[] = [
        'general',
        'appearance',
        'theme-creator',
        'thresholds',
        'notifications',
        'backup',
        'diagnostics',
        'logs',
        'moh-history',
        'users',
        'upload-center',
        'user-guide'
      ];
      const firstAllowed = allOrder.find(sec => canAccessSection(sec));
      if (firstAllowed && firstAllowed !== activeSection) {
        setActiveSection(firstAllowed);
      }
    }
  }, [canAccessSection, activeSection]);

  const triggerSuccess = (msg: string) => {
    setSuccessMessage(msg);
    if (settings.audioFeedbackEnabled) {
      playSystemAudioChime('chime', settings.soundVolume);
    }
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const updateSetting = <K extends keyof SystemSettingsConfig>(key: K, value: SystemSettingsConfig[K]) => {
    const updated = { ...settings, [key]: value };
    setSettings(updated);
    saveSystemSettings(updated);
    if (key === 'fontScale') {
      onFontScaleChange?.(value as any);
      applyFontScaleToDOM(value as any);
    }
  };

  const handleTestAudio = () => {
    playSystemAudioChime('success', settings.soundVolume);
    triggerSuccess(language === 'am' ? 'የድምፅ ፍተሻ ተሳክቷል' : 'Audio chime tested successfully');
  };

  const handleRunDiagnostics = async () => {
    setIsRunningDiag(true);
    if (settings.audioFeedbackEnabled) {
      playSystemAudioChime('click', settings.soundVolume);
    }
    try {
      const report = await runLiveSystemDiagnostics();
      setDiagnosticReport(report);
      triggerSuccess(language === 'am' ? 'የስርዓት ምርመራ ተጠናቋል' : 'System diagnostics completed');
    } catch {
      // fallback
    } finally {
      setIsRunningDiag(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'diagnostics' && !diagnosticReport && !isRunningDiag) {
      void handleRunDiagnostics();
    }
  }, [activeSection]);

  const handleMigrateToCloud2 = async () => {
    if (!isAdmin || isMigratingCloud2) return;
    setIsMigratingCloud2(true);
    try {
      const res = await fetch('/api/admin/migrate-secondary-cloud', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        triggerSuccess(data?.error || (language === 'am' ? 'ወደ Cloud 2 ማዛወር አልተቻለም' : 'Cloud 2 migration could not complete'));
        return;
      }
      triggerSuccess(
        language === 'am'
          ? 'የክላውድ 2 ማስተላለፍ በተሳካ ሁኔታ ተጠናቋል'
          : 'Cloud 2 migration completed successfully.'
      );
      const report = await runLiveSystemDiagnostics();
      setDiagnosticReport(report);
    } catch {
      triggerSuccess(language === 'am' ? 'ከCloud 2 ጋር መገናኘት አልተቻለም' : 'Could not reach server for Cloud 2 migration');
    } finally {
      setIsMigratingCloud2(false);
    }
  };

  const handleCopyDiagnosticReport = () => {
    if (!diagnosticReport) return;
    const text = [
      `EPSS MEDICAL DEVICE SYSTEM DIAGNOSTIC REPORT`,
      `Generated: ${new Date(diagnosticReport.timestamp).toLocaleString()}`,
      `Health Status: ${diagnosticReport.overallHealth.toUpperCase()}`,
      `----------------------------------------`,
      ...diagnosticReport.items.map(i => `[${i.status.toUpperCase()}] ${i.name}: ${i.value} (${i.details})`)
    ].join('\n');

    navigator.clipboard.writeText(text);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2500);
    triggerSuccess(language === 'am' ? 'ሪፖርቱ ወደ ቅንጥብ ሰሌዳ ተቀድቷል' : 'Diagnostic report copied to clipboard');
  };

  const handleExportBackup = () => {
    const backupData = {
      system: 'EPSS Medical Device Management System',
      exportDate: new Date().toISOString(),
      version: '2.6.4 Production',
      settings,
      storedKeysCount: 0
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `epss-system-settings-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    if (settings.audioFeedbackEnabled) {
      playSystemAudioChime('success', settings.soundVolume);
    }
    triggerSuccess(language === 'am' ? 'የስርዓት ቅንብሮች መጠባበቂያ ፋይል ወርዷል' : 'System settings backup downloaded');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed && parsed.settings) {
          saveSystemSettings(parsed.settings);
          setSettings(parsed.settings);
          if (parsed.settings.language) {
            onLanguageChange(parsed.settings.language);
          }
          if (parsed.settings.headerNavThemeId) {
            onThemeChange(parsed.settings.headerNavThemeId);
          }
          triggerSuccess(language === 'am' ? 'ቅንብሮች በተሳካ ሁኔታ ተመልሰዋል' : 'Configuration restored successfully');
        } else {
          alert('Invalid configuration file structure.');
        }
      } catch (err) {
        alert('Could not parse JSON configuration file.');
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClearCache = () => {
    // We are cloud-native, so "clearing cache" just means we will re-sync from Supabase on next load.
    triggerSuccess(
      language === 'am'
        ? `መሸጎጫ በተሳካ ሁኔታ ተጠርጓል`
        : `System cache cleared. Data will re-sync from cloud.`
    );
  };

  const handleConfirmReset = () => {
    const defaults = resetSystemSettingsToDefaults();
    setSettings(defaults);
    onLanguageChange(defaults.language);
    onThemeChange(defaults.headerNavThemeId as HeaderNavThemeId);
    setIsResetConfirmOpen(false);
    triggerSuccess(language === 'am' ? 'ቅንብሮች ወደ ነባሪ ተመልሰዋል' : 'Settings restored to factory defaults');
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim() || !newUserPassword) {
      alert('Please fill in name, email, and password.');
      return;
    }
    if (!newUserHub.trim()) {
      setIsHubDropdownOpen(true);
      return;
    }
    if (newUserPassword.length < 6) {
      alert('Password must be at least 6 characters.');
      return;
    }
    try {
      const targetIsViewer = isViewerRole(newUserRole, isNewUserAdmin);
      const finalActivities = isNewUserAdmin
        ? undefined
        : targetIsViewer
        ? stripViewerRestrictedActivities(newUserActivities)
        : newUserActivities;
      await addAuthorizedUser({
        email: newUserEmail.trim(),
        password: newUserPassword,
        name: newUserName.trim(),
        role: newUserRole.trim(),
        hub: newUserHub.trim(),
        isAdmin: isNewUserAdmin,
        allowedActivities: finalActivities
      });
      await reloadUsers();
      setIsAddUserModalOpen(false);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserActivities(getDefaultActivitiesForRole('hub', false));
      triggerSuccess('User account created with assigned sidebar activities');
    } catch (err: any) {
      alert(err?.message || 'Could not create user.');
    }
  };

  const handleDeleteUser = async (id: string, _username: string) => {
    if (id === userId) {
      alert('You cannot delete your own account.');
      return;
    }
    if (confirm('Are you sure you want to revoke access for this user?')) {
      try {
        await deleteAuthorizedUser(id);
        await reloadUsers();
        triggerSuccess('User access revoked');
      } catch (err: any) {
        alert(err?.message || 'Could not delete user.');
      }
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalUserId || !assignedPasswordInput) return;
    if (assignedPasswordInput.length < 6) {
      alert('Password must be at least 6 characters.');
      return;
    }
    try {
      await resetUserPassword(resetModalUserId, assignedPasswordInput);
      setResetModalUserId(null);
      setAssignedPasswordInput('');
      triggerSuccess('User password successfully updated');
    } catch (err: any) {
      alert(err?.message || 'Could not update password.');
    }
  };

  const handleOpenEditUser = (u: AuthorizedUser) => {
    const resolved = resolveUserAccessScope(u, hfListItems);
    setEditingUser(u);
    setEditUserName(u.name || '');
    setEditUserRole(u.role || 'Viewer');
    setEditUserHub(u.hub || 'All Hubs & Warehouses (National)');
    setEditUserIsAdmin(Boolean(u.isAdmin));
    setEditUserIsActive(u.isActive !== false);
    setEditUserActivities(
      normalizeAllowedActivitiesList(u.allowedActivities) ??
        getDefaultActivitiesForRole(resolved.scopeType, Boolean(u.isAdmin))
    );
    setIsActivityDropdownOpen(false);
    setActivitySearchQuery('');
    setIsHubDropdownOpen(false);
    setHubSearchQuery('');
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editUserHub.trim()) {
      setIsHubDropdownOpen(true);
      return;
    }
    setIsSavingUserEdit(true);
    try {
      const targetIsViewer = isViewerRole(editUserRole, editUserIsAdmin);
      const finalActivities = editUserIsAdmin
        ? null
        : targetIsViewer
        ? stripViewerRestrictedActivities(editUserActivities)
        : editUserActivities;
      await updateAuthorizedUser(editingUser.id, {
        name: editUserName.trim(),
        role: editUserRole.trim(),
        hub: editUserHub.trim(),
        isAdmin: editUserIsAdmin,
        isActive: editUserIsActive,
        allowedActivities: finalActivities
      });
      await reloadUsers();
      setEditingUser(null);
      triggerSuccess('User role, scope & sidebar activities updated');
    } catch (err: any) {
      alert(err?.message || 'Could not update user access.');
    } finally {
      setIsSavingUserEdit(false);
    }
  };

  const renderSidebarActivitySelector = (
    selectedIds: string[],
    setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>,
    isUserAdmin: boolean,
    resolvedScopeType: AccessScopeType,
    isTargetViewer = false
  ) => {
    const isRestrictedForViewer = (id: string) =>
      isTargetViewer &&
      (id === 'settings:users' ||
        id === 'settings:upload-center' ||
        id.startsWith('upload-center:'));

    const toggleId = (id: string) => {
      if (isRestrictedForViewer(id)) return;
      setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    };

    const toggleGroup = (groupIds: string[]) => {
      const allowedGroupIds = groupIds.filter(id => !isRestrictedForViewer(id));
      if (allowedGroupIds.length === 0) return;
      const allSelected = allowedGroupIds.every(id => selectedIds.includes(id));
      setSelectedIds(prev => {
        if (allSelected) {
          return prev.filter(id => !allowedGroupIds.includes(id));
        }
        return Array.from(new Set([...prev, ...allowedGroupIds]));
      });
    };

    const searchLower = activitySearchQuery.trim().toLowerCase();
    const effectiveSelectedIds = isTargetViewer
      ? stripViewerRestrictedActivities(selectedIds)
      : selectedIds;
    const selectedDefs = SIDEBAR_ACTIVITY_CATALOG.filter(a => effectiveSelectedIds.includes(a.id));

    return (
      <div className="border border-slate-200 rounded-xl bg-white p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
            <ClipboardList className="w-3.5 h-3.5 text-cyan-700" />
            <span>Sidebar Activities</span>
          </span>
          {!isUserAdmin && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const defaults = getDefaultActivitiesForRole(resolvedScopeType, false);
                  setSelectedIds(isTargetViewer ? stripViewerRestrictedActivities(defaults) : defaults);
                }}
                className="px-2 py-0.5 rounded bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 text-[10px] font-bold cursor-pointer"
              >
                Role Default
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    isTargetViewer
                      ? stripViewerRestrictedActivities([...ALL_SIDEBAR_ACTIVITY_IDS])
                      : [...ALL_SIDEBAR_ACTIVITY_IDS]
                  )
                }
                className="px-2 py-0.5 rounded bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold cursor-pointer"
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2 py-0.5 rounded bg-slate-50 hover:bg-rose-50 text-rose-700 border border-slate-200 text-[10px] font-semibold cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>
        {isTargetViewer && !isUserAdmin && (
          <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
            Viewer is strictly read-only — Data Upload Center and User Management are automatically disabled and blocked on the server.
          </div>
        )}

        {isUserAdmin ? (
          <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
            All Sidebar Activities ({SIDEBAR_ACTIVITY_CATALOG.length}/{SIDEBAR_ACTIVITY_CATALOG.length})
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setIsActivityDropdownOpen(prev => !prev)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-800 cursor-pointer transition"
            >
              <span className="truncate">
                {selectedDefs.length === 0
                  ? 'Select Sidebar Activities...'
                  : `${selectedDefs.length} / ${SIDEBAR_ACTIVITY_CATALOG.length} Activities Selected`}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                  isActivityDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isActivityDropdownOpen && (
              <div className="border border-slate-200 rounded-xl bg-slate-50/70 p-2 space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={activitySearchQuery}
                    onChange={(e) => setActivitySearchQuery(e.target.value)}
                    placeholder="Filter sidebar activity..."
                    className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-2.5 py-1.5 text-[11px] text-slate-800 focus:outline-none focus:border-cyan-600"
                  />
                </div>

                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {SIDEBAR_ACTIVITY_GROUPS.map(groupName => {
                    const groupItems = SIDEBAR_ACTIVITY_CATALOG.filter(
                      a =>
                        a.group === groupName &&
                        (!searchLower ||
                          a.label.toLowerCase().includes(searchLower) ||
                          a.section.toLowerCase().includes(searchLower))
                    );
                    if (groupItems.length === 0) return null;
                    const groupIds = groupItems.map(a => a.id);
                    const selectedInGroup = groupItems.filter(a => selectedIds.includes(a.id)).length;
                    const allGroupSelected = selectedInGroup === groupItems.length;
                    const distinctSections = Array.from(new Set(groupItems.map(a => a.section)));
                    const showSectionHeaders =
                      groupName === 'Standalone & Settings' ||
                      groupName === 'Data Upload Center' ||
                      distinctSections.length > 1;

                    return (
                      <div key={groupName} className="bg-white border border-slate-200 rounded-lg p-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
                          <span className="text-[10px] font-extrabold text-slate-800 uppercase tracking-wide">
                            {groupName} ({selectedInGroup}/{groupItems.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleGroup(groupIds)}
                            className="text-[10px] font-bold text-cyan-700 hover:text-cyan-900 cursor-pointer"
                          >
                            {allGroupSelected ? 'Uncheck' : 'Check All'}
                          </button>
                        </div>

                        {showSectionHeaders ? (
                          <div className="space-y-2">
                            {distinctSections.map(sectionName => {
                              const secItems = groupItems.filter(a => a.section === sectionName);
                              const secIds = secItems.map(a => a.id);
                              const secSelected = secItems.filter(a => selectedIds.includes(a.id)).length;
                              const allSecSelected = secSelected === secItems.length;
                              return (
                                <div key={sectionName} className="space-y-1">
                                  <div className="flex items-center justify-between px-1">
                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                      {sectionName} ({secSelected}/{secItems.length})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleGroup(secIds)}
                                      className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                                    >
                                      {allSecSelected ? 'Uncheck' : 'Check All'}
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                                    {secItems.map(activity => {
                                      const restricted = isRestrictedForViewer(activity.id);
                                      const checked = !restricted && effectiveSelectedIds.includes(activity.id);
                                      return (
                                        <label
                                          key={activity.id}
                                          title={restricted ? 'Disabled for read-only Viewer role' : activity.viewDescription}
                                          className={`flex items-center gap-2 px-2 py-1 rounded-md border text-[11px] transition ${
                                            restricted
                                              ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-70'
                                              : checked
                                              ? 'bg-cyan-50 border-cyan-200 text-slate-900 font-semibold cursor-pointer'
                                              : 'bg-slate-50/50 border-transparent hover:bg-slate-100 text-slate-600 cursor-pointer'
                                          }`}
                                        >
                                          <input
                                            type="checkbox"
                                            disabled={restricted}
                                            checked={checked}
                                            onChange={() => toggleId(activity.id)}
                                            className="w-3.5 h-3.5 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 shrink-0 disabled:cursor-not-allowed"
                                          />
                                          <span className="truncate">{activity.label}</span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                            {groupItems.map(activity => {
                              const restricted = isRestrictedForViewer(activity.id);
                              const checked = !restricted && effectiveSelectedIds.includes(activity.id);
                              return (
                                <label
                                  key={activity.id}
                                  title={restricted ? 'Disabled for read-only Viewer role' : activity.viewDescription}
                                  className={`flex items-center gap-2 px-2 py-1 rounded-md border text-[11px] transition ${
                                    restricted
                                      ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-70'
                                      : checked
                                      ? 'bg-cyan-50 border-cyan-200 text-slate-900 font-semibold cursor-pointer'
                                      : 'bg-slate-50/50 border-transparent hover:bg-slate-100 text-slate-600 cursor-pointer'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    disabled={restricted}
                                    checked={checked}
                                    onChange={() => toggleId(activity.id)}
                                    className="w-3.5 h-3.5 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 shrink-0 disabled:cursor-not-allowed"
                                  />
                                  <span className="truncate">{activity.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderHubRegionPlantSelector = (
    hubValue: string,
    setHubValue: (value: string) => void
  ) => {
    const NATIONAL_VALUE = 'All Hubs & Warehouses (National)';
    const MOH_VALUE = 'Ministry of Health (MOH Federal)';
    const tokens = hubValue
      .split(/[,;|]+/)
      .map(t => t.trim())
      .filter(Boolean);
    const isNationalMode = tokens.some(t => /all hubs|national/i.test(t));
    const isMohMode = !isNationalMode && tokens.some(t => /\bmoh\b|ministry of health/i.test(t));
    const customSelected = isNationalMode || isMohMode ? [] : tokens;
    const query = hubSearchQuery.trim().toLowerCase();

    const filteredRegions = regionScopeSummaries.filter(
      reg =>
        !query ||
        reg.region.toLowerCase().includes(query) ||
        reg.value.toLowerCase().includes(query) ||
        reg.servingPlants.some(
          p => p.code.toLowerCase().includes(query) || p.name.toLowerCase().includes(query)
        )
    );

    const filteredHubs = hubScopeSummaries.filter(
      hub =>
        !query ||
        hub.label.toLowerCase().includes(query) ||
        hub.plantCodes.some(c => c.toLowerCase().includes(query)) ||
        hub.servedRegions.some(r => r.toLowerCase().includes(query))
    );

    const toggleSelectionItem = (itemValue: string) => {
      const exists = customSelected.some(v => v.toLowerCase() === itemValue.toLowerCase());
      const next = exists
        ? customSelected.filter(v => v.toLowerCase() !== itemValue.toLowerCase())
        : [...customSelected, itemValue];
      setHubValue(next.join(', '));
    };

    const summaryText = isNationalMode
      ? 'All Hubs & Warehouses (National — All 20 Serving Plants)'
      : isMohMode
      ? 'Ministry of Health (MOH Federal — All 20 Plants)'
      : customSelected.length === 0
      ? 'Select Hub, Region, or Serving Plant...'
      : customSelected.length === 1
      ? customSelected[0]
      : `${customSelected.length} Assigned (${customSelected.join(', ')})`;

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-semibold text-slate-700">
            Assigned Hub / Region (Serving Plants)
          </label>
          {customSelected.length > 0 && (
            <span className="text-[10px] font-bold text-cyan-800 bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded-md">
              {customSelected.length} selected
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsHubDropdownOpen(prev => !prev)}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${
            tokens.length === 0
              ? 'bg-rose-50/70 border-rose-300 text-rose-700'
              : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-900'
          }`}
        >
          <span className="truncate text-left">{summaryText}</span>
          <ChevronDown
            className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
              isHubDropdownOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {customSelected.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {customSelected.map(item => (
              <span
                key={item}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-50 border border-cyan-200 text-[11px] font-semibold text-cyan-900"
              >
                <span>{item}</span>
                <button
                  type="button"
                  onClick={() => toggleSelectionItem(item)}
                  className="text-cyan-700 hover:text-rose-600 font-bold cursor-pointer leading-none ml-0.5"
                  title={`Remove ${item}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        {isHubDropdownOpen && (
          <div className="border border-slate-200 rounded-xl bg-slate-50/80 p-2.5 space-y-2 shadow-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={hubSearchQuery}
                  onChange={(e) => setHubSearchQuery(e.target.value)}
                  placeholder="Search hub, plant code (HA01), or region..."
                  className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-2.5 py-1.5 text-[11px] text-slate-800 focus:outline-none focus:border-cyan-600"
                />
              </div>
              <button
                type="button"
                onClick={() => setHubValue('')}
                className="px-2 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-slate-200 text-[10px] font-semibold cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setIsHubDropdownOpen(false)}
                className="px-2.5 py-1.5 rounded-lg bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-[10px] font-bold cursor-pointer"
              >
                Done
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
              {/* Federal & National Presets */}
              <div className="bg-white border border-slate-200 rounded-lg p-2 space-y-1">
                <div className="text-[10px] font-extrabold text-slate-700 uppercase tracking-wide pb-1 border-b border-slate-100">
                  National / Federal Scope
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  <label
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-md border text-[11px] cursor-pointer transition ${
                      isNationalMode
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                        : 'bg-slate-50/60 border-transparent hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      checked={isNationalMode}
                      onChange={() => setHubValue(NATIONAL_VALUE)}
                      className="w-3.5 h-3.5 text-emerald-600 focus:ring-emerald-500 shrink-0"
                    />
                    <span className="truncate">National (All 20 Plants)</span>
                  </label>
                  <label
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-md border text-[11px] cursor-pointer transition ${
                      isMohMode
                        ? 'bg-cyan-50 border-cyan-300 text-cyan-900 font-bold'
                        : 'bg-slate-50/60 border-transparent hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      checked={isMohMode}
                      onChange={() => setHubValue(MOH_VALUE)}
                      className="w-3.5 h-3.5 text-cyan-600 focus:ring-cyan-500 shrink-0"
                    />
                    <span className="truncate">MOH Federal (DSP 2.1–2.5)</span>
                  </label>
                </div>
              </div>

              {/* Regional Health Bureaus */}
              {filteredRegions.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg p-2 space-y-1">
                  <div className="text-[10px] font-extrabold text-slate-700 uppercase tracking-wide pb-1 border-b border-slate-100">
                    Regional Health Bureaus — RHB ({filteredRegions.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {filteredRegions.map(reg => {
                      const checked = customSelected.some(
                        v => v.toLowerCase() === reg.value.toLowerCase()
                      );
                      return (
                        <label
                          key={reg.value}
                          className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-md border text-[11px] cursor-pointer transition ${
                            checked
                              ? 'bg-indigo-50 border-indigo-200 text-indigo-950 font-semibold'
                              : 'bg-slate-50/60 border-transparent hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSelectionItem(reg.value)}
                              className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                            />
                            <span className="truncate">{reg.region} RHB</span>
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 shrink-0">
                            {reg.servingPlants.map(p => p.code).join(',')}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* EPSS Branch Hubs / Serving Plants */}
              {filteredHubs.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg p-2 space-y-1">
                  <div className="text-[10px] font-extrabold text-slate-700 uppercase tracking-wide pb-1 border-b border-slate-100">
                    EPSS Branch Hubs / Serving Plants ({filteredHubs.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {filteredHubs.map(hub => {
                      const checked = customSelected.some(
                        v => v.toLowerCase() === hub.label.toLowerCase()
                      );
                      return (
                        <label
                          key={hub.label}
                          className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-md border text-[11px] cursor-pointer transition ${
                            checked
                              ? 'bg-amber-50 border-amber-200 text-amber-950 font-semibold'
                              : 'bg-slate-50/60 border-transparent hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSelectionItem(hub.label)}
                              className="w-3.5 h-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 shrink-0"
                            />
                            <span className="truncate">{hub.label}</span>
                          </span>
                          <span className="text-[10px] font-mono font-bold text-slate-500 shrink-0">
                            {hub.plantCodes.join('/')}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredRegions.length === 0 && filteredHubs.length === 0 && (
                <div className="text-center py-3 text-[11px] text-slate-500">
                  No hubs or regions match &ldquo;{hubSearchQuery}&rdquo;.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Section tabs configuration (filtered by assigned Settings activities)
  const sections = [
    {
      id: 'general',
      label: language === 'am' ? 'አጠቃላይ እና ክልላዊ' : 'General & Regional',
      icon: Globe,
      desc: language === 'am' ? 'ቋንቋ፣ ቅርንጫፍ ማዕከል እና ገንዘብ' : 'Language, primary hub & currency'
    },
    {
      id: 'appearance',
      label: language === 'am' ? 'ገጽታ እና ማሳያ' : 'Appearance & Themes',
      icon: Palette,
      desc: language === 'am' ? 'ቀለሞች፣ የሰንጠረዥ ጥግግት' : 'Themes, row density & contrast'
    },
    {
      id: 'theme-creator',
      label: language === 'am' ? 'ብጁ የገጽታ ፈጣሪ' : 'Theme Creator',
      icon: Sparkles,
      desc: language === 'am' ? 'ብጁ የቀለም ገጽታዎችን ይፍጠሩ' : 'Build and save custom UI color themes'
    },
    {
      id: 'thresholds',
      label: language === 'am' ? 'የክምችት ወሰኖች' : 'Inventory Thresholds',
      icon: Sliders,
      desc: language === 'am' ? 'ዝቅተኛ ክምችት እና የጥገና ክፍተት' : 'Stock alerts, near-expiry & service intervals'
    },
    {
      id: 'notifications',
      label: language === 'am' ? 'ድምፅ እና ማሳወቂያዎች' : 'Sound & Notifications',
      icon: Bell,
      desc: language === 'am' ? 'የድምፅ ግብረ-መልስ፣ አውቶ-ማመሳሰል' : 'Audio chime, alerts & auto-sync'
    },
    {
      id: 'backup',
      label: language === 'am' ? 'መጠባበቂያ እና መሸጎጫ' : 'Backup & Cache',
      icon: Database,
      desc: language === 'am' ? 'መጠባበቂያ፣ መልሶ ማግኘት እና ዳግም ማስጀመር' : 'Backup export/restore, cache & factory reset'
    },
    {
      id: 'diagnostics',
      label: language === 'am' ? 'የስርዓት ምርመራ' : 'System Diagnostics',
      icon: Activity,
      desc: language === 'am' ? 'የቀጥታ የስርዓት ጤና ፍተሻ' : 'Live health & latency diagnostics'
    },
    {
      id: 'logs',
      label: language === 'am' ? 'የመረጃ መዝገቦች' : 'Upload Logs',
      icon: Clock,
      desc: language === 'am' ? 'የተጫኑ የፋይሎች ታሪክ' : 'Master data spreadsheet upload history'
    },
    {
      id: 'moh-history',
      label: language === 'am' ? 'የMOH ኤክስፖርት ታሪክ' : 'MOH Export History',
      icon: ExternalLink,
      desc: language === 'am' ? 'የMOH የDSP መላኪያ ታሪክ' : 'MOH submission & transmission history'
    },
    {
      id: 'users',
      label: language === 'am' ? 'የተጠቃሚዎች እና የይለፍ ቃል አስተዳደር' : 'User & Access Management',
      icon: User,
      desc: language === 'am' ? 'የግል ኢሜይል እና የአስተዳዳሪ የይለፍ ቃሎች' : 'Manage users, individual email login & passwords'
    },
    {
      id: 'upload-center',
      label: language === 'am' ? 'የመረጃ ጭነት ማዕከል' : 'Data Upload Center',
      icon: Upload,
      desc: language === 'am' ? 'ሁሉም የፋይል ጭነት አዝራሮች እና መሳሪያዎች' : 'Centralized master data, stock & distribution file upload center'
    },
    {
      id: 'user-guide',
      label: language === 'am' ? 'የተጠቃሚ መመሪያ' : 'User Guide',
      icon: BookOpen,
      desc: language === 'am' ? 'ለተጠቃሚዎች የተዘጋጀ መመሪያ (Excel / Word / PDF)' : 'End-user guide & activity directory (Excel / Word / PDF)'
    }
  ].filter(sec => canAccessSection(sec.id as SettingsSection));

  return (
    <div className="space-y-6 max-w-6xl mx-auto p-4 sm:p-6 pb-16 bg-[#eef2f6] border border-slate-300/80 rounded-3xl shadow-sm">
      {/* Toast Notification */}
      {successMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-800 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{successMessage}</span>
        </div>
      )}

      {/* Top Banner */}
      <div className="hidden">
        <div className="flex items-center gap-4">
          <div className="p-3.5 bg-white/15 border border-white/25 rounded-2xl text-cyan-200 shrink-0">
            <Settings className="w-8 h-8 animate-spin-slow" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md bg-white/15 text-cyan-100 text-xs font-bold border border-white/20">
                {language === 'am' ? 'የስርዓት ውቅር' : 'System Configuration'}
              </span>
              <span className="text-xs text-slate-200">
                {language === 'am' ? 'የኢትዮጵያ መድኃኒት አቅራቢ አገልግሎት (EPSS)' : 'Ethiopian Pharmaceuticals Supply Service (EPSS)'}
              </span>
              <span className="text-slate-300 text-xs">·</span>
              <span className="text-slate-200 text-xs font-mono">v2.6.4 Production</span>
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white">
              {language === 'am' ? 'የስርዓት ቅንብሮች እና ምርጫዎች' : 'System Settings & Operational Preferences'}
            </h2>
          </div>
        </div>

        {/* Network & Quick Actions */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-slate-800/60 px-3.5 py-2 rounded-xl border border-white/15 text-left">
            <span className="text-[10px] text-slate-300 block font-semibold uppercase">
              {language === 'am' ? 'የኔትወርክ ሁኔታ' : 'Network Link'}
            </span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
              <span className="text-xs font-bold text-white">
                {isOnline ? (language === 'am' ? 'የተገናኘ' : 'Online Connected') : (language === 'am' ? 'ከመስመር ውጭ' : 'Offline Mode')}
              </span>
            </div>
          </div>

          <button
            onClick={() => setIsResetConfirmOpen(true)}
            className="px-3.5 py-2.5 rounded-xl border border-rose-300/40 bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 hover:text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            title={language === 'am' ? 'ቅንብሮችን ወደ ነባሪ መልስ' : 'Reset to default configuration'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{language === 'am' ? 'ወደ ነባሪ መልስ' : 'Reset Defaults'}</span>
          </button>
        </div>
      </div>

      {/* Segmented Section Navigation Tabs */}
      <div className="flex items-center gap-2 p-1.5 bg-slate-200/80 rounded-2xl border border-slate-300/90 overflow-x-auto scrollbar-none shadow-xs">
        {sections.map(sec => {
          const Icon = sec.icon;
          const isActive = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              onClick={() => {
                setActiveSection(sec.id as SettingsSection);
                if (settings.audioFeedbackEnabled) {
                  playSystemAudioChime('click', settings.soundVolume);
                }
              }}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-[#0b6fb8] text-white shadow-sm border border-[#095d9b]'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/80'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT: 1. GENERAL & REGIONAL */}
      {activeSection === 'general' && canAccessSection('general') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Language Selection */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-blue-700">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'የማሳያ ቋንቋ ምርጫ' : 'Display Language'}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => {
                  onLanguageChange('en');
                  updateSetting('language', 'en');
                  triggerSuccess('Language switched to English');
                }}
                className={`p-4 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                  language === 'en'
                    ? 'bg-blue-50 border-blue-500 text-blue-950 shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">English</span>
                  {language === 'en' && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
                </div>
                <span className="text-[10px] text-slate-500 mt-2">
                  Standard Federal Health Terminology
                </span>
              </button>

              <button
                onClick={() => {
                  onLanguageChange('am');
                  updateSetting('language', 'am');
                  triggerSuccess('ቋንቋ ወደ አማርኛ ተቀይሯል (Amharic)');
                }}
                className={`p-4 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                  language === 'am'
                    ? 'bg-cyan-50 border-cyan-500 text-cyan-950 shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">አማርኛ (Amharic)</span>
                  {language === 'am' && <CheckCircle2 className="w-4 h-4 text-cyan-600" />}
                </div>
                <span className="text-[10px] text-slate-500 mt-2">
                  የኢትዮጵያ ፌዴራላዊ ዲሞክራሲያዊ ሪፐብሊክ
                </span>
              </button>
            </div>
          </div>

          {/* Currency Preference */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-700">
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'የንብረት ግምት የገንዘብ አይነት' : 'Asset Valuation Currency'}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => {
                  updateSetting('currency', 'ETB');
                  triggerSuccess('Currency set to Ethiopian Birr (ETB)');
                }}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  settings.currency === 'ETB'
                    ? 'bg-amber-50 border-amber-500 text-amber-950 font-bold shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs">ETB (Ethiopian Birr)</span>
                  {settings.currency === 'ETB' && <CheckCircle2 className="w-4 h-4 text-amber-600" />}
                </div>
                <span className="text-[10px] text-slate-500 block mt-1">የኢትዮጵያ ብር (ብሔራዊ ባንክ)</span>
              </button>

              <button
                onClick={() => {
                  updateSetting('currency', 'USD');
                  triggerSuccess('Currency set to US Dollars (USD)');
                }}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  settings.currency === 'USD'
                    ? 'bg-amber-50 border-amber-500 text-amber-950 font-bold shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs">USD ($ Dollars)</span>
                  {settings.currency === 'USD' && <CheckCircle2 className="w-4 h-4 text-amber-600" />}
                </div>
                <span className="text-[10px] text-slate-500 block mt-1">Donor & International Procurement</span>
              </button>
            </div>
          </div>

          {/* Install Application (PWA) Card */}
          <div className="md:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <img
                src="/pwa-192x192.png"
                alt="EPSS MDM Icon"
                className="w-11 h-11 rounded-xl border border-slate-200 shadow-xs shrink-0"
              />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'መተግበሪያውን በመሣሪያዎ ላይ ይጫኑ' : 'Install Application on Device'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {language === 'am'
                    ? 'በቀጥታ ከመነሻ ማያ ገጽ ለመክፈት እና ከመስመር ውጭ መዳረሻ ለማግኘት ይጫኑ።'
                    : 'Install EPSS MDM on your desktop or phone home screen for standalone launch and offline support.'}
                </p>
              </div>
            </div>
            <div className="shrink-0">
              <PWAInstallButton variant="settings" />
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: 2. APPEARANCE & THEMES */}
      {activeSection === 'appearance' && canAccessSection('appearance') && (
        <div className="space-y-6">
          {/* Font Size Selection */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-cyan-50 border border-cyan-200 rounded-xl text-cyan-700">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {language === 'am' ? 'የቅርጸ-ቁምፊ መጠን' : 'Font Size'}
                    </h3>
                    {settings.fontScale === 'maximize' && (
                      <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200 rounded-md animate-pulse">
                        MAXIMIZED
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Quick Stepper & Scale Indicator */}
              <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
                <button
                  type="button"
                  title="Decrease font size"
                  onClick={() => {
                    const order: Array<SystemSettingsConfig['fontScale']> = ['compact', 'normal', 'large', 'maximize'];
                    const currentIndex = order.indexOf(settings.fontScale);
                    if (currentIndex > 0) {
                      const prevScale = order[currentIndex - 1];
                      updateSetting('fontScale', prevScale);
                      triggerSuccess(language === 'am' ? `መጠን ወደ ${prevScale} ዝቅ ተደርጓል` : `Font scale decreased to ${prevScale}`);
                    }
                  }}
                  disabled={settings.fontScale === 'compact'}
                  className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <div className="px-3 text-center min-w-[90px]">
                  <span className="text-xs font-mono font-bold text-cyan-700 block">
                    {settings.fontScale === 'compact' ? '85%' : settings.fontScale === 'normal' ? '100%' : settings.fontScale === 'large' ? '115%' : '138%'}
                  </span>
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 block font-semibold">
                    {settings.fontScale === 'maximize' ? '22px Base' : settings.fontScale === 'large' ? '18.5px Base' : settings.fontScale === 'compact' ? '14px Base' : '16px Base'}
                  </span>
                </div>
                <button
                  type="button"
                  title="Increase font size"
                  onClick={() => {
                    const order: Array<SystemSettingsConfig['fontScale']> = ['compact', 'normal', 'large', 'maximize'];
                    const currentIndex = order.indexOf(settings.fontScale);
                    if (currentIndex < order.length - 1) {
                      const nextScale = order[currentIndex + 1];
                      updateSetting('fontScale', nextScale);
                      triggerSuccess(language === 'am' ? `መጠን ወደ ${nextScale} ከፍ ተደርጓል` : `Font scale increased to ${nextScale}`);
                    }
                  }}
                  disabled={settings.fontScale === 'maximize'}
                  className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 4 Scale Selection Buttons */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
              {[
                {
                  id: 'compact',
                  label: language === 'am' ? 'ትንሽ' : 'Small',
                  sub: '85% / 14px',
                  desc: language === 'am' ? 'የታመቀ እይታ' : 'Compact view',
                  badge: null
                },
                {
                  id: 'normal',
                  label: language === 'am' ? 'መካከለኛ' : 'Medium',
                  sub: '100% / 16px',
                  desc: language === 'am' ? 'መደበኛ እይታ' : 'Standard view',
                  badge: null
                },
                {
                  id: 'large',
                  label: language === 'am' ? 'ትልቅ' : 'Large',
                  sub: '115% / 18.5px',
                  desc: language === 'am' ? 'ትልቅ እይታ' : 'Large view',
                  badge: null
                },
                {
                  id: 'maximize',
                  label: language === 'am' ? 'ከፍተኛ መጠን (Maximize)' : 'Maximize',
                  sub: '138% / 22px',
                  desc: language === 'am' ? 'ለቀላል ንባብ እጅግ የጎላ' : 'Maximum enlarged view',
                  badge: 'MAX'
                }
              ].map(option => {
                const isSelected = settings.fontScale === option.id;
                const isMaximize = option.id === 'maximize';
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      updateSetting('fontScale', option.id as any);
                      triggerSuccess(language === 'am' ? `የጽሁፍ መጠን ወደ ${option.label} ተቀይሯል` : `Font scale set to ${option.label}`);
                    }}
                    className={`relative p-3.5 rounded-xl border text-center transition cursor-pointer flex flex-col items-center justify-between min-h-[92px] ${
                      isSelected
                        ? isMaximize
                          ? 'bg-gradient-to-b from-amber-50 to-cyan-50 border-amber-500 text-slate-900 shadow-sm ring-2 ring-amber-400/30'
                          : 'bg-cyan-50 border-cyan-500 text-cyan-950 font-bold shadow-sm'
                        : isMaximize
                          ? 'bg-amber-50/40 border-amber-300 text-amber-900 hover:border-amber-400 hover:bg-amber-50'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:text-slate-900 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    {option.badge && (
                      <span className="absolute -top-2.5 right-2 px-1.5 py-0.5 text-[9px] font-black bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded uppercase shadow">
                        {option.badge}
                      </span>
                    )}
                    <div className="w-full">
                      <div className="flex items-center justify-center gap-1.5">
                        {isMaximize && <Maximize2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                        <span className={`text-xs font-bold block ${isSelected ? 'text-slate-900' : ''}`}>
                          {option.label}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-cyan-700 font-semibold block mt-0.5">
                        {option.sub}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 block mt-1.5 leading-tight">
                      {option.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Header Navigation Theme Selector */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="p-2.5 bg-purple-50 border border-purple-200 rounded-xl text-purple-700">
                <Palette className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'የራስጌ እና የዳሰሳ ገጽታ' : 'Header & Navigation Theme'}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
              {HEADER_NAV_THEMES.map((theme) => {
                const isSelected = headerNavThemeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    onClick={() => {
                      onThemeChange(theme.id);
                      updateSetting('headerNavThemeId', theme.id);
                      triggerSuccess(`Theme applied: ${theme.name}`);
                    }}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-purple-50 border-purple-500 text-purple-950 shadow-sm ring-1 ring-purple-400/40'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:text-slate-900 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold truncate text-slate-900">{theme.name}</span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0 ml-2" />}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">{theme.description}</p>
                    <div className={`mt-3 h-2 rounded-full w-full bg-gradient-to-r ${theme.previewGradient} border border-slate-300/60`} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}



      {/* TAB CONTENT: 2B. THEME CREATOR (CUSTOM) */}
      {activeSection === 'theme-creator' && canAccessSection('theme-creator') && (
        <ThemeCreatorSection
          language={language}
          onThemeChange={onThemeChange}
          onTriggerToast={triggerSuccess}
        />
      )}

      {/* TAB CONTENT: 3. INVENTORY & THRESHOLDS */}
      {activeSection === 'thresholds' && canAccessSection('thresholds') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Critical Low Stock Threshold */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'አስቸኳይ ዝቅተኛ ክምችት ወሰን (Critical ≤ N)' : 'Critical Stock Threshold (≤ N)'}
                </h3>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-700 font-semibold">
                  {language === 'am' ? 'የተመረጠ ወሰን:' : 'Current Threshold:'}
                </span>
                <span className="text-sm font-mono font-bold text-rose-700 bg-rose-50 px-3 py-1 rounded-lg border border-rose-200">
                  ≤ {settings.criticalStockThreshold} {language === 'am' ? 'ንጥሎች' : 'Units'}
                </span>
              </div>

              <input
                type="range"
                min="1"
                max="25"
                value={settings.criticalStockThreshold}
                onChange={(e) => updateSetting('criticalStockThreshold', parseInt(e.target.value, 10))}
                className="w-full accent-rose-600 cursor-pointer"
              />

              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>1 Unit (Urgent)</span>
                <span>Default: 5 Units</span>
                <span>25 Units (Buffer)</span>
              </div>
            </div>
          </div>

          {/* Reorder Warning Level */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-600">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'የድጋሚ ትዕዛዝ ደረጃ (Reorder Level)' : 'Reorder Warning Level'}
                </h3>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-700 font-semibold">
                  {language === 'am' ? 'የድጋሚ ትዕዛዝ ወሰን:' : 'Reorder Ceiling:'}
                </span>
                <span className="text-sm font-mono font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded-lg border border-amber-200">
                  ≤ {settings.reorderStockThreshold} {language === 'am' ? 'ንጥሎች' : 'Units'}
                </span>
              </div>

              <input
                type="range"
                min="6"
                max="50"
                value={settings.reorderStockThreshold}
                onChange={(e) => updateSetting('reorderStockThreshold', parseInt(e.target.value, 10))}
                className="w-full accent-amber-600 cursor-pointer"
              />

              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>6 Units</span>
                <span>Default: 15 Units</span>
                <span>50 Units</span>
              </div>
            </div>
          </div>

          {/* Near-Expiry Warning Window */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-blue-700">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'የመጨረሻ ቀን ማስጠንቀቂያ መስኮት' : 'Near-Expiry Notice Window'}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2">
              {[30, 60, 90, 180].map(days => (
                <button
                  key={days}
                  onClick={() => {
                    updateSetting('nearExpiryDays', days);
                    triggerSuccess(`Expiry alert set to ${days} days`);
                  }}
                  className={`py-2.5 px-2 rounded-xl border text-center transition cursor-pointer text-xs font-bold ${
                    settings.nearExpiryDays === days
                      ? 'bg-blue-50 border-blue-500 text-blue-950 shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-white'
                  }`}
                >
                  <span>{days} {language === 'am' ? 'ቀን' : 'Days'}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Biomedical Equipment Maintenance Interval */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'የባዮሜዲካል ጥገና ምርመራ ክፍተት' : 'Biomedical Service Interval'}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2">
              {[
                { months: 3, label: '3 Months (Quarterly)' },
                { months: 6, label: '6 Months (Bi-Annual)' },
                { months: 12, label: '12 Months (Annual)' }
              ].map(item => (
                <button
                  key={item.months}
                  onClick={() => {
                    updateSetting('biomedicalServiceIntervalMonths', item.months);
                    triggerSuccess(`Maintenance interval set to ${item.label}`);
                  }}
                  className={`py-2.5 px-2 rounded-xl border text-center transition cursor-pointer text-xs font-bold ${
                    settings.biomedicalServiceIntervalMonths === item.months
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-white'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: 4. SOUND & NOTIFICATIONS */}
      {activeSection === 'notifications' && canAccessSection('notifications') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Audio Chime Feedback */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="p-2.5 bg-cyan-50 border border-cyan-200 rounded-xl text-cyan-700">
                {settings.audioFeedbackEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'የድምፅ ግብረ-መልስ (Audio Chime)' : 'Operational Audio Chimes'}
                </h3>
              </div>
            </div>

            <div className="space-y-4 pt-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-900 block">
                    {settings.audioFeedbackEnabled
                      ? (language === 'am' ? 'በርቷል (ንቁ)' : 'Enabled')
                      : (language === 'am' ? 'ጠፍቷል' : 'Muted')}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {language === 'am' ? 'የድር አውዲዮ ሲንተሳይዘር ቴክኖሎጂ' : 'Synthesized Web Audio tones'}
                  </span>
                </div>
                <button
                  onClick={() => {
                    const next = !settings.audioFeedbackEnabled;
                    updateSetting('audioFeedbackEnabled', next);
                    if (next) playSystemAudioChime('chime', settings.soundVolume);
                    triggerSuccess(next ? 'Sound feedback enabled' : 'Sound feedback muted');
                  }}
                  className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${
                    settings.audioFeedbackEnabled ? 'bg-cyan-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      settings.audioFeedbackEnabled ? 'translate-x-6' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {settings.audioFeedbackEnabled && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between text-xs text-slate-700">
                    <span>{language === 'am' ? 'የድምፅ መጠን:' : 'Chime Volume:'}</span>
                    <span className="font-mono font-bold text-cyan-700">{settings.soundVolume}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={settings.soundVolume}
                    onChange={(e) => updateSetting('soundVolume', parseInt(e.target.value, 10))}
                    className="w-full accent-cyan-600 cursor-pointer"
                  />
                  <button
                    onClick={handleTestAudio}
                    className="w-full py-2 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer border border-cyan-200"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{language === 'am' ? 'የድምፅ ፍተሻ አድርግ' : 'Test Audio Chime Now'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Auto-Sync Polling Interval */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'ራስ-ሰር የማመሳሰል ድግግሞሽ' : 'Auto-Sync Polling Frequency'}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              {[
                { minutes: 0, label: 'Manual Only', desc: 'Sync on button click' },
                { minutes: 5, label: 'Every 5 Minutes', desc: 'High frequency' },
                { minutes: 15, label: 'Every 15 Minutes', desc: 'Recommended default' },
                { minutes: 30, label: 'Every 30 Minutes', desc: 'Low bandwidth mode' }
              ].map(item => (
                <button
                  key={item.minutes}
                  onClick={() => {
                    updateSetting('autoSyncIntervalMinutes', item.minutes);
                    triggerSuccess(`Auto-sync frequency set to ${item.label}`);
                  }}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    settings.autoSyncIntervalMinutes === item.minutes
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-white'
                  }`}
                >
                  <span className="text-xs font-bold block">{item.label}</span>
                  <span className="text-[10px] text-slate-500 block mt-0.5">{item.desc}</span>
                </button>
              ))}
            </div>

            <button
              onClick={() => {
                onSyncNow();
                triggerSuccess('Instant sync initiated');
              }}
              disabled={isSyncing}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Synchronizing Live Data...' : 'Synchronize Live Data Now'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB CONTENT: 5. BACKUP, RESTORE & DATA STORAGE */}
      {activeSection === 'backup' && canAccessSection('backup') && (
        <div className="space-y-6">
          {/* Supabase Hub Banner */}
          <div className="bg-gradient-to-r from-[#334155] via-[#475569] to-[#1e3a5f] rounded-2xl p-6 border border-slate-500/40 shadow-md space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/15 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-white/10 border border-white/20 rounded-xl text-cyan-200">
                  <Database className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    Supabase Cloud Database Hub
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 font-mono">
                      13 Tables Configured
                    </span>
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.dispatchEvent(new CustomEvent('epss:open_upload_all_sql'))}
                  className="px-4 py-2.5 bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Open Unified Supabase Upload Hub</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Export Settings & Local Cache Backup */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
                <div className="p-2.5 bg-cyan-50 border border-cyan-200 rounded-xl text-cyan-700">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {language === 'am' ? 'የስርዓት ውቅር መጠባበቂያ ፋይል አውርድ' : 'Export System Configuration Backup'}
                  </h3>
                </div>
              </div>

              <button
                onClick={handleExportBackup}
                className="w-full py-3 bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{language === 'am' ? 'መጠባበቂያ ፋይል አውርድ (JSON)' : 'Download Backup File (.json)'}</span>
              </button>
            </div>

            {/* Import / Restore Settings */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
                <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-xl text-indigo-700">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {language === 'am' ? 'ቅንብሮችን ከመጠባበቂያ ፋይል መልስ' : 'Restore Configuration from JSON'}
                  </h3>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleImportBackup}
                className="hidden"
              />

              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{language === 'am' ? 'ፋይል ምረጥ እና አስገባ' : 'Upload Backup File (.json)'}</span>
              </button>
            </div>
          </div>

          {/* Cache Maintenance & Reset */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'የአካባቢ ማህደረ ትውስታ እና መሸጎጫ አስተዳደር' : 'LocalStorage & Cache Maintenance'}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <span className="text-xs font-bold text-slate-900 block">
                  {language === 'am' ? 'ጊዜያዊ መሸጎጫ አጽዳ' : 'Purge Temporary Local Cache'}
                </span>
                <button
                  onClick={handleClearCache}
                  className="px-3.5 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition cursor-pointer border border-slate-300 mt-1"
                >
                  {language === 'am' ? 'ጊዜያዊ መሸጎጫ አጽዳ' : 'Clear Temporary Cache'}
                </button>
              </div>

              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                <span className="text-xs font-bold text-rose-900 block">
                  {language === 'am' ? 'ሁሉንም ቅንብሮች ወደ ፋብሪካ ነባሪ መልስ' : 'Factory Reset All Settings'}
                </span>
                <button
                  onClick={() => setIsResetConfirmOpen(true)}
                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer shadow-sm mt-1"
                >
                  {language === 'am' ? 'ወደ ነባሪ መልስ' : 'Reset to Defaults'}
                </button>
              </div>

              {isAdmin && onClearAllSystemData && (
                <div className="p-4 rounded-xl bg-rose-50/90 border border-rose-300 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-rose-950 block">
                      {language === 'am' ? 'ሁሉንም የስርዓት መረጃዎች አጽዳ' : 'Clear All System Data'}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-rose-700 bg-white border border-rose-200 px-2 py-0.5 rounded-md">
                      {totalSystemRecordsCount.toLocaleString()} rows
                    </span>
                  </div>
                  <p className="text-[11px] text-rose-800/80 leading-snug">
                    {language === 'am'
                      ? 'ሁሉንም የተጫኑ የስርዓት መረጃዎች በተጠቃሚ የይለፍ ቃል ማረጋገጫ አንድ ጊዜ ያጸዳል።'
                      : 'Clears all uploaded operational datasets in one action. Requires user password verification.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onClearAllSystemData()}
                    className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition cursor-pointer shadow-sm flex items-center gap-1.5 mt-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{language === 'am' ? 'ሁሉንም መረጃ አጽዳ' : 'Clear All System Data'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: 6. SYSTEM DIAGNOSTICS & HEALTH */}
      {activeSection === 'diagnostics' && canAccessSection('diagnostics') && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-cyan-50 border border-cyan-200 rounded-xl text-cyan-700">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'የቀጥታ የስርዓት ጤና እና ምርመራ' : 'Live System Health & Diagnostic Suite'}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isAdmin && diagnosticReport?.items.some((i) => i.id === 'cloud2') && (() => {
                const cloud2Item = diagnosticReport.items.find((i) => i.id === 'cloud2');
                const cloud2Ready = cloud2Item?.status === 'optimal';
                return (
                  <button
                    onClick={handleMigrateToCloud2}
                    disabled={!cloud2Ready || isMigratingCloud2}
                    title={!cloud2Ready ? (cloud2Item?.details || 'Connect & verify Cloud 2 before migrating') : 'Migrate existing secondary records from Cloud 1 to Cloud 2'}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border ${
                      cloud2Ready
                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200 cursor-pointer'
                        : 'bg-amber-50 text-amber-700 border-amber-200 opacity-75 cursor-not-allowed'
                    } disabled:opacity-60`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isMigratingCloud2 ? 'animate-spin' : ''}`} />
                    <span>
                      {isMigratingCloud2
                        ? (language === 'am' ? 'ወደ Cloud 2 በማዛወር ላይ...' : 'Migrating to Cloud 2...')
                        : !cloud2Ready
                        ? (language === 'am' ? 'Cloud 2 ዝግጁ አይደለም' : 'Migrate to Cloud 2 (Cloud 2 Not Ready)')
                        : (language === 'am' ? 'ውሂብ ወደ Cloud 2 አዛውር' : 'Migrate Data to Cloud 2')}
                    </span>
                  </button>
                );
              })()}

              {diagnosticReport && (
                <button
                  onClick={handleCopyDiagnosticReport}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-slate-300"
                >
                  {copiedReport ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedReport ? (language === 'am' ? 'ተቀድቷል' : 'Copied!') : (language === 'am' ? 'ቅጂ አድርግ' : 'Copy Report')}</span>
                </button>
              )}

              <button
                onClick={handleRunDiagnostics}
                disabled={isRunningDiag}
                className="px-4 py-2 bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Activity className={`w-3.5 h-3.5 ${isRunningDiag ? 'animate-spin' : ''}`} />
                <span>{isRunningDiag ? (language === 'am' ? 'በመመርመር ላይ...' : 'Running Diagnostics...') : (language === 'am' ? 'ምርመራ ጀምር' : 'Run Diagnostics Now')}</span>
              </button>
            </div>
          </div>

          {!diagnosticReport && !isRunningDiag ? (
            <div className="text-center py-12 px-4 border border-dashed border-slate-300 bg-slate-50/60 rounded-xl">
              <Activity className="w-12 h-12 text-slate-400 mx-auto mb-3" />
              <h4 className="text-sm font-bold text-slate-900 mb-3">
                {language === 'am' ? 'ምንም የምርመራ ሪፖርት አልተሰራም' : 'No Diagnostic Run Yet'}
              </h4>
              <button
                onClick={handleRunDiagnostics}
                className="px-4 py-2.5 bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-sm"
              >
                {language === 'am' ? 'የስርዓት ምርመራ ጀምር' : 'Execute Diagnostic Check'}
              </button>
            </div>
          ) : isRunningDiag ? (
            <div className="text-center py-12 space-y-3">
              <RefreshCw className="w-8 h-8 text-cyan-600 animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-700">
                {language === 'am' ? 'የስርዓት ፍተሻዎች እየተካሄዱ ነው...' : 'Testing network round-trip, storage quota, and browser engines...'}
              </p>
            </div>
          ) : (
            diagnosticReport && (
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-600 font-medium">{language === 'am' ? 'የጤና ሁኔታ:' : 'Overall System Status:'}</span>
                    <span className={`font-bold ${diagnosticReport.overallHealth === 'optimal' ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {diagnosticReport.overallHealth === 'optimal' ? '● OPTIMAL & HEALTHY' : '▲ ATTENTION ADVISED'}
                    </span>
                  </div>
                  <span className="text-slate-500 font-mono text-[11px]">
                    {new Date(diagnosticReport.timestamp).toLocaleTimeString()}
                  </span>
                </div>

                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                  {diagnosticReport.items.map((item) => (
                    <div key={item.id} className="p-3.5 flex items-center justify-between gap-4 bg-white/80">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{item.name}</span>
                          <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold ${
                            item.status === 'optimal'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : item.status === 'warning'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}>
                            {item.status.toUpperCase()}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 block">{item.details}</span>
                      </div>
                      <span className="text-xs font-mono font-bold text-cyan-700 shrink-0">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* TAB CONTENT: 7. MASTER DATA UPLOAD LOGS */}
      {activeSection === 'logs' && canAccessSection('logs') && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
            <div className="p-3 bg-cyan-50 border border-cyan-200 rounded-xl text-cyan-700">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {language === 'am' ? 'የመረጃ መዝገቦች' : 'Master Data Upload Logs'}
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-100 text-slate-600 border-b border-slate-200 uppercase font-bold text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Upload Date</th>
                  <th className="py-3 px-4">Data Type</th>
                  <th className="py-3 px-4">File Name</th>
                  <th className="py-3 px-4 text-center">Records</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {uploadLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500 italic">
                      No upload logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  uploadLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-4 px-4 whitespace-nowrap font-mono text-slate-500">
                        {new Date(log.uploadedAt).toLocaleString()}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className={`px-2 py-1 rounded text-[10px] font-bold border ${
                          log.type === 'HF Master' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                          log.type === 'Material Master' ? 'bg-cyan-50 text-cyan-700 border-cyan-200' :
                          'bg-indigo-50 text-indigo-700 border-indigo-200'
                        }`}>
                          {log.type}
                        </span>
                      </td>
                      <td className="py-4 px-4 font-medium text-slate-900">
                        {log.fileName}
                      </td>
                      <td className="py-4 px-4 text-center font-mono font-bold text-cyan-700">
                        {log.rowCount.toLocaleString()}
                      </td>
                      <td className="py-4 px-4 text-center">
                        <span className="flex items-center justify-center gap-1.5 text-emerald-700 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{log.status}</span>
                        </span>
                      </td>
                      <td className="py-4 px-4 text-right">
                        {log.fileUrl ? (
                          <a
                            href={log.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#0b6fb8] hover:text-[#095d9b] font-bold flex items-center justify-end gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download Source</span>
                          </a>
                        ) : (
                          <span className="text-slate-400 text-[10px] italic">No File Stored</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: MOH EXPORT HISTORY */}
      {activeSection === 'moh-history' && canAccessSection('moh-history') && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-700">
              <ExternalLink className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {language === 'am' ? 'የMOH ኤክስፖርት ታሪክ' : 'MOH Submission & Export History'}
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-100 text-slate-600 border-b border-slate-200 uppercase font-bold text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Transmission Date</th>
                  <th className="py-3 px-4">DSP Reference</th>
                  <th className="py-3 px-4">Workflow Stage</th>
                  <th className="py-3 px-4 text-right">Devices</th>
                  <th className="py-3 px-4 text-right">Total Qty</th>
                  <th className="py-3 px-4">Binary Files</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {dspRecords.filter(r => normalizeDspStatus(r.status, r.subStage, r.stage) !== 'Draft').length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-16 text-center text-slate-500 italic">
                      <div className="flex flex-col items-center gap-2">
                        <Activity className="w-8 h-8 opacity-30" />
                        <span>No successful transmissions to MOH found in the audit history.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  dspRecords
                    .filter(r => normalizeDspStatus(r.status, r.subStage, r.stage) !== 'Draft')
                    .sort((a, b) => new Date(b.dateSubmitted).getTime() - new Date(a.dateSubmitted).getTime())
                    .map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-4 px-4 whitespace-nowrap font-mono text-slate-500">
                          {rec.dateSubmitted}
                        </td>
                        <td className="py-4 px-4 font-bold text-slate-900">
                          {rec.dspRefNumber}
                        </td>
                        <td className="py-4 px-4">
                          <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-300 uppercase">
                            {rec.stageTitle || rec.stage}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-right font-mono font-bold text-cyan-700">
                          {rec.totalDevices}
                        </td>
                        <td className="py-4 px-4 text-right font-mono font-bold text-emerald-700">
                          {rec.totalQuantity.toLocaleString()}
                        </td>
                        <td className="py-4 px-4">
                          <div className="flex flex-col gap-1 max-w-[200px]">
                            {rec.excelFile && (
                              <div className="flex items-center gap-1.5 text-[10px] text-emerald-700 font-bold truncate" title={rec.excelFile.name}>
                                <FileSpreadsheet className="w-3 h-3 shrink-0" />
                                <span className="truncate">{rec.excelFile.name}</span>
                              </div>
                            )}
                            {rec.pdfFile && (
                              <div className="flex items-center gap-1.5 text-[10px] text-rose-700 font-bold truncate" title={rec.pdfFile.name}>
                                <FileText className="w-3 h-3 shrink-0" />
                                <span className="truncate">{rec.pdfFile.name}</span>
                              </div>
                            )}
                            {rec.zipFile && (
                              <div className="flex items-center gap-1.5 text-[10px] text-indigo-700 font-bold truncate" title={rec.zipFile.name}>
                                <Archive className="w-3 h-3 shrink-0" />
                                <span className="truncate">{rec.zipFile.name}</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-center">
                          {(() => {
                            const statusDef = getDspStatusDefinition(rec.status, rec.subStage, rec.stage);
                            return (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${statusDef.badgeClasses}`}
                                title={statusDef.description}
                              >
                                {statusDef.label}
                              </span>
                            );
                          })()}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
          
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
              <Shield className="w-4 h-4 text-emerald-600" />
              <span>All transmissions verified with immutable binary payload hashing.</span>
            </div>
            <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">
              Audit System v2.6
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: 8. USER & ACCESS MANAGEMENT */}
      {activeSection === 'users' && canManageUsers && (() => {
        const resolvedUsers = usersList.map(u => ({
          user: u,
          scope: resolveUserAccessScope(
            {
              id: u.id,
              username: u.username,
              name: u.name,
              email: u.email,
              role: u.role,
              hub: u.hub,
              isAdmin: u.isAdmin,
              allowedActivities: u.allowedActivities
            },
            hfListItems
          )
        }));
        const adminCount = resolvedUsers.filter(r => r.scope.roleLevel === 'admin').length;
        const nationalCount = resolvedUsers.filter(r => r.scope.roleLevel === 'national').length;
        const regionCount = resolvedUsers.filter(r => r.scope.roleLevel === 'region').length;
        const branchCount = resolvedUsers.filter(r => r.scope.roleLevel === 'branch').length;
        const viewerCount = resolvedUsers.filter(r => r.scope.roleLevel === 'viewer').length;
        const userQuery = userSearchQuery.trim().toLowerCase();
        const filteredUsers = resolvedUsers.filter(r => {
          const matchesScope =
            userScopeFilter === 'all' ? true : r.scope.roleLevel === userScopeFilter;
          if (!matchesScope) return false;
          if (!userQuery) return true;
          return (
            r.user.name.toLowerCase().includes(userQuery) ||
            r.user.email.toLowerCase().includes(userQuery) ||
            r.user.role.toLowerCase().includes(userQuery) ||
            (r.user.hub || '').toLowerCase().includes(userQuery)
          );
        });
        const hasLiveHfData = hfListItems.some(h => Boolean(h.deliveringPlant || h.plant || h.hub));

        return (
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-cyan-50 border border-cyan-200 rounded-xl text-cyan-700">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {language === 'am' ? 'የተጠቃሚዎች እና የይለፍ ቃል አስተዳደር' : 'User Access & Role-Based Scoping'}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <select
                value={userReferenceView}
                onChange={(e) => setUserReferenceView(e.target.value as 'none' | 'activities' | 'regions' | 'hubs')}
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-cyan-600 cursor-pointer"
                aria-label="Reference Matrix View"
              >
                <option value="none">Reference View: Hidden</option>
                <option value="activities">Sidebar Activities ({SIDEBAR_ACTIVITY_CATALOG.length})</option>
                <option value="regions">RHB Serving Plants ({regionScopeSummaries.length})</option>
                <option value="hubs">Branch Serving Plants ({hubScopeSummaries.length})</option>
              </select>

              <button
                onClick={() => {
                  setIsActivityDropdownOpen(false);
                  setActivitySearchQuery('');
                  setIsHubDropdownOpen(false);
                  setHubSearchQuery('');
                  setIsAddUserModalOpen(true);
                }}
                className="px-4 py-2 bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold rounded-xl transition flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'am' ? 'አዲስ ተጠቃሚ ጨምር' : 'Add Authorized User'}</span>
              </button>
            </div>
          </div>

          {/* 5-Role Permission Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {ACCESS_ROLE_PRESETS.map(preset => {
              const count =
                preset.id === 'admin'
                  ? adminCount
                  : preset.id === 'national'
                  ? nationalCount
                  : preset.id === 'region'
                  ? regionCount
                  : preset.id === 'branch'
                  ? branchCount
                  : viewerCount;
              const isSelected = userScopeFilter === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setUserScopeFilter(isSelected ? 'all' : preset.id)}
                  className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-50 border-cyan-400 shadow-xs'
                      : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] font-bold text-slate-900 truncate">{preset.label}</span>
                    <span className="text-[10px] font-extrabold text-slate-700 bg-white border border-slate-200 rounded px-1.5 py-0.5">
                      {count}
                    </span>
                  </div>
                  <div className="mt-1">
                    <span
                      className={`inline-block text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                        preset.id === 'admin'
                          ? 'bg-cyan-100/80 text-cyan-800 border-cyan-200'
                          : preset.id === 'viewer'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      {preset.permissionBadge}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Smart Filter Dropdown & Search Strip */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/90 border border-slate-200 rounded-xl px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <select
                value={userScopeFilter}
                onChange={(e) => setUserScopeFilter(e.target.value as 'all' | 'admin' | 'national' | 'region' | 'branch' | 'viewer')}
                className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-cyan-600 cursor-pointer"
                aria-label="Filter users by role"
              >
                <option value="all">All Roles ({resolvedUsers.length})</option>
                <option value="admin">System Admin ({adminCount})</option>
                <option value="national">National Level ({nationalCount})</option>
                <option value="region">Regional Level ({regionCount})</option>
                <option value="branch">Branch Level ({branchCount})</option>
                <option value="viewer">Viewer ({viewerCount})</option>
              </select>

              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  placeholder="Search user, role or branch..."
                  className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-cyan-600"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <span className={`px-2.5 py-1 rounded-lg font-semibold border ${
                hasLiveHfData
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}>
                {hasLiveHfData
                  ? `HF Master (${hfListItems.length.toLocaleString()} HFs)`
                  : 'EPSS 20-Plant Registry'}
              </span>
            </div>
          </div>

          {/* Reference View Panel (controlled by dropdown) */}
          {(userReferenceView === 'regions' || userReferenceView === 'hubs') && (
            <div className="border border-indigo-200 bg-indigo-50/30 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-indigo-200/70">
                <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-tight">
                  {userReferenceView === 'regions'
                    ? `RHB MD Coordinator Serving Plants (${regionScopeSummaries.length})`
                    : `Branch MD Focal Serving Plants (${hubScopeSummaries.length})`}
                </h4>
              </div>

              {userReferenceView === 'regions' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {regionScopeSummaries.map(reg => (
                    <div key={reg.value} className="bg-white border border-slate-200 rounded-lg p-3 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{reg.region} RHB</span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {reg.source === 'master-hf'
                            ? `${reg.facilityCount.toLocaleString()} HFs`
                            : 'Registry'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {reg.servingPlants.map(p => (
                          <span
                            key={p.code}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200 text-[10px] font-mono font-bold"
                          >
                            <span>{p.code}</span>
                            <span className="font-sans font-normal text-cyan-700">
                              {p.name}{p.facilityCount > 0 ? ` (${p.facilityCount})` : ''}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {hubScopeSummaries.map(hub => (
                    <div key={hub.label} className="bg-white border border-slate-200 rounded-lg p-3 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{hub.label}</span>
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          {hub.plantCodes.join(' / ')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-600">
                        <span><strong className="text-slate-800">{hub.servedRegions.join(', ')}</strong></span>
                        <span className="font-semibold text-slate-500 shrink-0">
                          {hub.facilityCount > 0 ? `${hub.facilityCount.toLocaleString()} HFs` : 'Registry'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {userReferenceView === 'activities' && (
            <div className="border border-cyan-200 bg-cyan-50/30 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-cyan-200/70">
                <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-tight">
                  Sidebar Activity Matrix ({SIDEBAR_ACTIVITY_CATALOG.length})
                </h4>
                <select
                  value={activityMatrixRoleFilter}
                  onChange={(e) => setActivityMatrixRoleFilter(e.target.value as 'all' | 'moh' | 'region' | 'hub' | 'national')}
                  className="bg-white border border-cyan-200 rounded-lg px-2.5 py-1 text-[11px] font-bold text-slate-800 focus:outline-none focus:border-cyan-600 cursor-pointer"
                  aria-label="Filter Sidebar Matrix by Role"
                >
                  <option value="all">All Roles ({SIDEBAR_ACTIVITY_CATALOG.length})</option>
                  <option value="moh">MOH Scope ({getDefaultActivitiesForRole('moh', false).length})</option>
                  <option value="region">RHB MD Coordinator ({getDefaultActivitiesForRole('region', false).length})</option>
                  <option value="hub">Branch MD Focal ({getDefaultActivitiesForRole('hub', false).length})</option>
                  <option value="national">National ({getDefaultActivitiesForRole('national', false).length})</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-2.5 max-h-80 overflow-y-auto pr-1">
                {SIDEBAR_ACTIVITY_GROUPS.map(groupName => {
                  const groupActivities = SIDEBAR_ACTIVITY_CATALOG.filter(
                    a =>
                      a.group === groupName &&
                      (activityMatrixRoleFilter === 'all' || a.recommendedRoles.includes(activityMatrixRoleFilter))
                  );
                  if (groupActivities.length === 0) return null;
                  return (
                    <div key={groupName} className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-1.5">
                      <div className="text-[11px] font-extrabold text-slate-900 border-b border-slate-100 pb-1">
                        {groupName} ({groupActivities.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                        {groupActivities.map(act => (
                          <div
                            key={act.id}
                            title={act.viewDescription}
                            className="p-2 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
                          >
                            <span className="text-[11px] font-bold text-slate-900 truncate">{act.label}</span>
                            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 shrink-0">
                              {act.section}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {usersError && (
            <div className="mb-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {usersError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3">
            {filteredUsers.map(({ user: u, scope: userScope }) => {
              return (
              <div key={u.id} className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${u.isAdmin ? 'bg-[#0b6fb8] text-white' : 'bg-white text-cyan-700 border border-slate-300'}`}>
                    {u.name.charAt(0)}
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900">{u.name}</span>
                      {userScope.roleLevel === 'admin' ? (
                        <span className="px-2 py-0.5 rounded bg-cyan-50 text-cyan-800 text-[10px] font-bold border border-cyan-200">
                          System Admin
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 text-[10px] font-medium border border-slate-300">
                          {u.role}
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        userScope.roleLevel === 'admin'
                          ? 'bg-cyan-100/70 text-cyan-900 border-cyan-300'
                          : userScope.isReadOnly
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}>
                        {userScope.roleLevel === 'admin'
                          ? 'Full Control'
                          : userScope.isReadOnly
                          ? 'View Only'
                          : 'Edit & Upload'}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        userScope.scopeType === 'moh'
                          ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                          : userScope.isNational
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : userScope.scopeType === 'region'
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}>
                        {userScope.scopeType === 'moh'
                          ? 'National Scope (MOH DSP 2.1–2.5)'
                          : userScope.isNational
                          ? 'National Scope (All 20 Serving Plants)'
                          : userScope.scopeType === 'region'
                          ? `Regional Scope: ${userScope.regions.join(', ') || userScope.assignedLabel}`
                          : `Branch Scope: ${userScope.assignedLabel}`}
                      </span>
                      {!u.isActive && (
                        <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                          Deactivated
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                      <span>Email: <strong className="text-slate-800">{u.email}</strong></span>
                      <span>•</span>
                      <span>Assignment: <strong className="text-slate-800">{u.hub || 'All Hubs & Warehouses (National)'}</strong></span>
                      {!userScope.isNational && userScope.regions.length > 0 && (
                        <>
                          <span>•</span>
                          <span>
                            Served Region(s): <strong className="text-slate-700">{userScope.regions.join(', ')}</strong>
                          </span>
                        </>
                      )}
                    </div>

                    {/* Serving Plants Badge Row */}
                    {!userScope.isNational && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Serving Plants ({userScope.servingPlants.length}):
                        </span>
                        {userScope.servingPlants.length > 0 ? (
                          <>
                            {userScope.servingPlants.map(plant => {
                              const extraAliases = plant.aliases.filter(a => a !== plant.code);
                              return (
                                <span
                                  key={plant.code}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-cyan-200 text-[10px] font-medium text-slate-700 shadow-2xs"
                                  title={`Plant ${plant.code}${extraAliases.length ? ` (aliases: ${extraAliases.join(', ')})` : ''} • Serves: ${plant.servedRegions.join(', ')}`}
                                >
                                  <span className="font-mono font-bold text-cyan-800">
                                    {plant.code}
                                    {extraAliases.length > 0 ? `/${extraAliases.join('/')}` : ''}
                                  </span>
                                  <span className="text-slate-500">· {plant.name}</span>
                                  {plant.facilityCount > 0 && (
                                    <span className="text-emerald-700 font-semibold">
                                      ({plant.facilityCount} HFs)
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border ${
                              userScope.hasMasterHfPlantData
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}>
                              {userScope.hasMasterHfPlantData ? 'From HF Master' : 'EPSS Registry'}
                            </span>
                          </>
                        ) : (
                          <span className="text-[11px] font-semibold text-amber-700">
                            No matching serving plants found
                          </span>
                        )}
                      </div>
                    )}
                    {/* Assigned Sidebar Activities Row */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Sidebar Views:
                      </span>
                      {userScope.isAdmin || userScope.allowedActivities === null ? (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-800">
                          {userScope.isAdmin
                            ? `All Sidebar Activities (${SIDEBAR_ACTIVITY_CATALOG.length}/${SIDEBAR_ACTIVITY_CATALOG.length})`
                            : 'Unrestricted by Role Scope'}
                        </span>
                      ) : (
                        <>
                          <span className="px-2 py-0.5 rounded-md bg-cyan-50 border border-cyan-200 text-[10px] font-bold text-cyan-800">
                            {userScope.allowedActivities.length}/{SIDEBAR_ACTIVITY_CATALOG.length} Assigned
                          </span>
                          {SIDEBAR_ACTIVITY_CATALOG.filter(a => userScope.allowedActivities!.includes(a.id))
                            .slice(0, 4)
                            .map(act => (
                              <span
                                key={act.id}
                                className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-700"
                              >
                                {act.label}
                              </span>
                            ))}
                          {userScope.allowedActivities.length > 4 && (
                            <span className="text-[10px] font-semibold text-slate-500">
                              +{userScope.allowedActivities.length - 4} more
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-center flex-wrap shrink-0">
                  <button
                    onClick={() => handleOpenEditUser(u)}
                    className="px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 cursor-pointer border border-indigo-200 shadow-xs"
                    title="Edit role, hub or regional scope"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Edit Scope / Role</span>
                  </button>

                  <button
                    onClick={() => {
                      setResetModalUserId(u.id);
                      setAssignedPasswordInput('');
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 cursor-pointer border border-slate-300 shadow-xs"
                    title="Change or reset user password"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-cyan-700" />
                    <span>{language === 'am' ? 'የይለፍ ቃል ቀይር' : 'Assign Password'}</span>
                  </button>

                  {u.id !== userId && (
                    <button
                      onClick={() => handleDeleteUser(u.id, u.username)}
                      className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition cursor-pointer border border-rose-200"
                      title="Revoke user access"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              );
            })}
            {filteredUsers.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl">
                No users match this scope filter.
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* Add User Modal */}
      {isAddUserModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl w-full shadow-2xl space-y-4 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <User className="w-5 h-5 text-cyan-700" />
                <span>{language === 'am' ? 'አዲስ የተፈቀደ ተጠቃሚ ጨምር' : 'Add Authorized System User'}</span>
              </h3>
              <button
                onClick={() => setIsAddUserModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quick Role Preset</label>
                <select
                  value={getPresetIdForRole(newUserRole, isNewUserAdmin)}
                  onChange={(e) => {
                    const preset = ACCESS_ROLE_PRESETS.find(p => p.id === e.target.value);
                    if (!preset) return;
                    setNewUserRole(preset.roleValue);
                    setIsNewUserAdmin(preset.defaultIsAdmin);
                    setNewUserHub(preset.defaultHub);
                    const scopeKey: AccessScopeType =
                      preset.id === 'region'
                        ? 'region'
                        : preset.id === 'branch'
                        ? 'hub'
                        : 'national';
                    const defaults = getDefaultActivitiesForRole(scopeKey, preset.defaultIsAdmin);
                    setNewUserActivities(
                      preset.id === 'viewer' ? stripViewerRestrictedActivities(defaults) : defaults
                    );
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-cyan-600 cursor-pointer"
                >
                  <option value="" disabled>Select role level...</option>
                  {ACCESS_ROLE_PRESETS.map(preset => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label} — {preset.permissionBadge}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="e.g. Dr. Abebe Kebede"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-cyan-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Username</label>
                  <input
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="e.g. abebe@epss.gov.et"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-cyan-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Password (min. 6 characters)</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-cyan-600 font-mono"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Role / Designation</label>
                  <input
                    type="text"
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value)}
                    placeholder="e.g. RHB MD Coordinator"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-cyan-600"
                  />
                </div>

                {renderHubRegionPlantSelector(newUserHub, setNewUserHub)}
              </div>

              {(() => {
                const previewScope = resolveUserAccessScope(
                  {
                    id: 'preview',
                    username: 'preview',
                    name: newUserName || 'Preview',
                    email: newUserEmail || 'user@epss.gov.et',
                    role: newUserRole,
                    hub: newUserHub,
                    isAdmin: isNewUserAdmin
                  },
                  hfListItems
                );
                return (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        Effective Access Scope:{' '}
                        {previewScope.scopeType === 'moh'
                          ? 'MOH Federal (DSP Stages 2.1–2.5 · All 20 Plants)'
                          : previewScope.isNational
                          ? 'National (All 20 Plants)'
                          : previewScope.assignedLabel}
                      </span>
                      {!previewScope.isNational && (
                        <span className="text-[10px] font-semibold text-slate-500">
                          {previewScope.hasMasterHfPlantData ? 'From Live HF Master' : 'EPSS Registry'}
                        </span>
                      )}
                    </div>
                    {!previewScope.isNational && (
                      <div className="flex flex-wrap gap-1">
                        {previewScope.servingPlants.map(p => (
                          <span
                            key={p.code}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-cyan-200 text-[10px] font-mono font-bold text-cyan-800"
                          >
                            {p.aliases.join('/')} · {p.name}
                            {p.facilityCount > 0 ? ` (${p.facilityCount} HFs)` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                    {!previewScope.isNational && previewScope.regions.length > 0 && (
                      <div className="text-[10px] text-slate-500">
                        Covered Region(s): <strong className="text-slate-700">{previewScope.regions.join(', ')}</strong>
                        {previewScope.servedFacilityCount > 0 ? ` • ${previewScope.servedFacilityCount.toLocaleString()} Served Facilities` : ''}
                      </div>
                    )}
                    {renderSidebarActivitySelector(
                      newUserActivities,
                      setNewUserActivities,
                      isNewUserAdmin,
                      previewScope.scopeType,
                      previewScope.isReadOnly
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isAdminCheckbox"
                  checked={isNewUserAdmin}
                  onChange={(e) => setIsNewUserAdmin(e.target.checked)}
                  className="w-4 h-4 rounded bg-slate-50 border-slate-300 text-cyan-600 focus:ring-cyan-500"
                />
                <label htmlFor="isAdminCheckbox" className="text-xs text-slate-700 cursor-pointer">
                  Grant System Admin privileges (overrides hub/regional restriction)
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddUserModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#0b6fb8] hover:bg-[#095d9b] transition cursor-pointer shadow-sm"
                >
                  Create & Assign Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Role & Access Scope Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl w-full shadow-2xl space-y-4 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Sliders className="w-5 h-5 text-indigo-600" />
                <span>Edit Access Scope &amp; Role</span>
              </h3>
              <button
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveUserEdit} className="space-y-3.5">
              <div className="text-xs text-slate-500">
                Account: <strong className="text-slate-800">{editingUser.email}</strong>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-cyan-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quick Role Preset</label>
                <select
                  value={getPresetIdForRole(editUserRole, editUserIsAdmin)}
                  onChange={(e) => {
                    const preset = ACCESS_ROLE_PRESETS.find(p => p.id === e.target.value);
                    if (!preset) return;
                    setEditUserRole(preset.roleValue);
                    setEditUserIsAdmin(preset.defaultIsAdmin);
                    if (preset.defaultIsAdmin || preset.id === 'national') {
                      setEditUserHub('All Hubs & Warehouses (National)');
                    } else if (preset.id === 'region' && !editUserHub.startsWith('Region:')) {
                      setEditUserHub(preset.defaultHub);
                    } else if (preset.id === 'branch' && (editUserHub.includes('All Hubs') || editUserHub.includes('Ministry of Health') || editUserHub.startsWith('Region:'))) {
                      setEditUserHub(preset.defaultHub);
                    }
                    const scopeKey: AccessScopeType =
                      preset.id === 'region'
                        ? 'region'
                        : preset.id === 'branch'
                        ? 'hub'
                        : 'national';
                    const defaults = getDefaultActivitiesForRole(scopeKey, preset.defaultIsAdmin);
                    setEditUserActivities(
                      preset.id === 'viewer' ? stripViewerRestrictedActivities(defaults) : defaults
                    );
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-cyan-600 cursor-pointer"
                >
                  <option value="" disabled>Select role level...</option>
                  {ACCESS_ROLE_PRESETS.map(preset => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label} — {preset.permissionBadge}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Role / Designation</label>
                  <input
                    type="text"
                    required
                    value={editUserRole}
                    onChange={(e) => setEditUserRole(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-cyan-600"
                  />
                </div>

                {renderHubRegionPlantSelector(editUserHub, setEditUserHub)}
              </div>

              {(() => {
                const previewScope = resolveUserAccessScope(
                  {
                    id: editingUser.id,
                    username: editingUser.username,
                    name: editUserName || editingUser.name,
                    email: editingUser.email,
                    role: editUserRole,
                    hub: editUserHub,
                    isAdmin: editUserIsAdmin
                  },
                  hfListItems
                );
                return (
                  <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-[11px] text-indigo-950 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">
                        Effective Access Scope:{' '}
                        {previewScope.scopeType === 'moh'
                          ? 'MOH Federal (DSP Stages 2.1–2.5 · All 20 Plants)'
                          : previewScope.isNational
                          ? 'National (All 20 Plants)'
                          : previewScope.assignedLabel}
                      </span>
                      {!previewScope.isNational && (
                        <span className="text-[10px] font-semibold text-indigo-700">
                          {previewScope.hasMasterHfPlantData ? 'From Live HF Master' : 'EPSS Registry'}
                        </span>
                      )}
                    </div>
                    {!previewScope.isNational && (
                      <div className="flex flex-wrap gap-1">
                        {previewScope.servingPlants.map(p => (
                          <span
                            key={p.code}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-indigo-200 text-[10px] font-mono font-bold text-indigo-800"
                          >
                            {p.aliases.join('/')} · {p.name}
                            {p.facilityCount > 0 ? ` (${p.facilityCount} HFs)` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                    {!previewScope.isNational && previewScope.regions.length > 0 && (
                      <div className="text-[10px] text-indigo-800">
                        Covered Region(s): <strong>{previewScope.regions.join(', ')}</strong>
                        {previewScope.servedFacilityCount > 0 ? ` • ${previewScope.servedFacilityCount.toLocaleString()} Served Facilities` : ''}
                      </div>
                    )}
                    {renderSidebarActivitySelector(
                      editUserActivities,
                      setEditUserActivities,
                      editUserIsAdmin,
                      previewScope.scopeType,
                      previewScope.isReadOnly
                    )}
                  </div>
                );
              })()}

              <div className="flex flex-col gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editUserIsAdmin}
                    disabled={editingUser.id === userId}
                    onChange={(e) => setEditUserIsAdmin(e.target.checked)}
                    className="w-4 h-4 rounded bg-slate-50 border-slate-300 text-cyan-600 focus:ring-cyan-500"
                  />
                  <span>Grant System Admin privileges</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editUserIsActive}
                    disabled={editingUser.id === userId}
                    onChange={(e) => setEditUserIsActive(e.target.checked)}
                    className="w-4 h-4 rounded bg-slate-50 border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Account Active (user can sign in)</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingUserEdit}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 transition cursor-pointer shadow-sm"
                >
                  {isSavingUserEdit ? 'Saving...' : 'Save Access Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetModalUserId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-cyan-700" />
                <span>Assign New Password</span>
              </h3>
              <button
                onClick={() => setResetModalUserId(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (min. 6 characters)</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={assignedPasswordInput}
                  onChange={(e) => setAssignedPasswordInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-cyan-600 font-mono"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Give this password to the user to securely log in with their email address.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setResetModalUserId(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#0b6fb8] hover:bg-[#095d9b] transition cursor-pointer shadow-sm"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET CONFIRMATION MODAL */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-600">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {language === 'am' ? 'ቅንብሮችን ወደ ነባሪ መመለስ እርግጠኛ ነዎት?' : 'Confirm Factory Settings Reset'}
                </h3>
                <p className="text-xs text-slate-500">
                  {language === 'am' ? 'ይህ እርምጃ ሊቀለበስ አይችልም' : 'This action cannot be undone'}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {language === 'am'
                ? 'ይህ የተመረጡትን የማዕከል ምርጫዎች፣ የክምችት ዝቅተኛ ማስጠንቀቂያ ወሰኖች እና የገጽታ ቀለሞችን ወደ መጀመሪያው ሁኔታ ይመልሳል።'
                : 'This will reset all your custom thresholds, assigned regional hubs, sound volume preferences, and visual themes back to factory defaults.'}
            </p>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
              <button
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer"
              >
                {language === 'am' ? 'ተወው' : 'Cancel'}
              </button>
              <button
                onClick={handleConfirmReset}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer shadow-sm"
              >
                {language === 'am' ? 'አዎ፣ ወደ ነባሪ መልስ' : 'Yes, Reset Defaults'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: DATA UPLOAD CENTER */}
      {activeSection === 'upload-center' && canUseUploadCenter && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-cyan-50 border border-cyan-200 rounded-xl text-cyan-700">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {language === 'am' ? 'የመረጃ ጭነት ማዕከል (Data Upload Center)' : 'Centralized Data Upload Center'}
                  </h3>
                </div>
              </div>
              <input
                type="text"
                value={uploadCenterSearch}
                onChange={(e) => setUploadCenterSearch(e.target.value)}
                placeholder="Filter upload tools by name..."
                className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-600 w-full md:w-64"
              />
            </div>

            <input
              ref={masterInventoryInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.ods"
              onChange={(e) => {
                onImportExcel?.(e);
                triggerSuccess('Master Medical Device Inventory spreadsheet processed');
              }}
              className="hidden"
            />

            {[
              {
                groupTitle: 'Core Master Data & Inventory',
                groupBadge: '5 Upload Tools',
                cards: [
                  {
                    id: 'master-inventory',
                    title: 'Master Medical Device Inventory (Excel / CSV)',
                    targetView: 'Master Inventory & Analytics',
                    countLabel: `${items.length.toLocaleString()} items loaded`,
                    desc: 'Upload primary Master Medical Device Inventory spreadsheet to populate master inventory tables and system analytics.',
                    buttonLabel: 'Upload Master Inventory',
                    icon: FileSpreadsheet,
                    color: 'text-sky-700 bg-sky-50 border-sky-200',
                    action: () => masterInventoryInputRef.current?.click()
                  },
                  {
                    id: 'multiple-stock',
                    title: 'Multiple Stock Data Upload',
                    targetView: 'Inventory -> Multiple Stock',
                    countLabel: `${multipleStockItems.length.toLocaleString()} rows loaded`,
                    desc: 'Upload multi-hub stock records, batch numbers, quantities, plant codes, storage locations, and WBS elements.',
                    buttonLabel: 'Upload Multiple Stock',
                    icon: Boxes,
                    color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
                    action: () => setIsMultipleStockUploadOpen(true)
                  },
                  {
                    id: 'hf-list',
                    title: 'Health Facility Master List Upload',
                    targetView: 'Inventory -> Health Facility List',
                    countLabel: `${hfListItems.length.toLocaleString()} facilities`,
                    desc: 'Upload Ethiopian health facilities, hospitals, health centers, regions, zones, and delivering hubs.',
                    buttonLabel: 'Upload Health Facility List',
                    icon: Hospital,
                    color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
                    action: () => setIsHfListUploadOpen(true)
                  },
                  {
                    id: 'material-master',
                    title: 'Material Master Catalog Upload',
                    targetView: 'Inventory -> Material Master',
                    countLabel: `${materialMasterItems.length.toLocaleString()} materials`,
                    desc: 'Upload medical device material master catalog items, product codes, descriptions, and equipment classifications.',
                    buttonLabel: 'Upload Material Master',
                    icon: Package,
                    color: 'text-cyan-700 bg-cyan-50 border-cyan-200',
                    action: () => setIsMaterialMasterUploadOpen(true)
                  },
                  {
                    id: 'regional-hf',
                    title: 'HF Master Data Regional Mappings Upload',
                    targetView: 'Regional Mapping & Breakdowns',
                    countLabel: 'Facility -> Region Map',
                    desc: 'Upload regional health facility hierarchical mappings to update facility regions and institutional rosters.',
                    buttonLabel: 'Upload Regional HF Map',
                    icon: Building2,
                    color: 'text-purple-700 bg-purple-50 border-purple-200',
                    action: () => setIsRegionalHfUploadOpen(true)
                  }
                ]
              },
              {
                groupTitle: 'Inbound & Outbound Warehouse Logistics',
                groupBadge: '2 Upload Tools',
                cards: [
                  {
                    id: 'receiving-data',
                    title: 'Receiving Data Upload (GRN / Movement 641)',
                    targetView: 'Receiving Data Ledger',
                    countLabel: `${receivingDataRecords.length.toLocaleString()} records`,
                    desc: 'Upload warehouse receiving records, movement types (e.g. 641), GRN references, and incoming stock logs.',
                    buttonLabel: 'Upload Receiving Data',
                    icon: PackageCheck,
                    color: 'text-teal-700 bg-teal-50 border-teal-200',
                    action: () => setIsReceivingUploadOpen(true)
                  },
                  {
                    id: 'distribution-data',
                    title: 'Distribution Data Upload',
                    targetView: 'Distribution Data Ledger',
                    countLabel: `${distributionDataRecords.length.toLocaleString()} records`,
                    desc: 'Upload health facility distribution ledgers, issue quantities, regional allocations, and SOH consumption logs.',
                    buttonLabel: 'Upload Distribution Data',
                    icon: HeartPulse,
                    color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
                    action: () => setIsDistributionUploadOpen(true)
                  }
                ]
              },
              {
                groupTitle: 'Supply Plan, Agreements, Contracts & Installation',
                groupBadge: '10 Upload Tools',
                cards: [
                  {
                    id: 'supply-plan',
                    title: 'Supply Plan Upload (21-Column Matrix)',
                    targetView: 'Supply Plan Management',
                    countLabel: `${supplyPlanRecords.length.toLocaleString()} rows loaded`,
                    desc: 'Upload two-tier MD CDSS Supply Plan Excel/CSV covering Demand Status, Tender Status, Contract Status & Action Plan.',
                    buttonLabel: 'Upload Supply Plan',
                    icon: ClipboardList,
                    color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
                    action: () => setIsSupplyPlanUploadOpen(true)
                  },
                  {
                    id: 'committed-demand',
                    title: 'Committed Demand Management Upload (10-Column)',
                    targetView: 'CDSS -> Committed Demand Management',
                    countLabel: `${committedDemandRecords.length.toLocaleString()} records`,
                    desc: 'Upload 10-column Committed Demand spreadsheet (S/N, Plant, Material Code, Item Description, Unit Price, Committed Qty, Delivered Qty, Remain Qty, Delivery Amount, Status).',
                    buttonLabel: 'Upload Committed Demand',
                    icon: ShoppingBag,
                    color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
                    action: () => setIsCommittedDemandUploadOpen(true)
                  },
                  {
                    id: 'donation-receiving',
                    title: 'Donation Receiving Status Upload (10-Column)',
                    targetView: 'Donation -> Receiving Status',
                    countLabel: `${donationReceivingRecords.length.toLocaleString()} records`,
                    desc: 'Upload 10-column Donation Receiving spreadsheet (S/N, Date Received, Item Description, Manufacturer, Quantity, Unit Price, Total Price, Receiving Organization, Donor Organization, Accessories / Manual Included?).',
                    buttonLabel: 'Upload Donation Receiving',
                    icon: Package,
                    color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
                    action: () => setIsDonationReceivingUploadOpen(true)
                  },
                  {
                    id: 'installation-warranty',
                    title: 'Installation & Warranty Management Upload (52-Column)',
                    targetView: 'Installation & Warranty',
                    countLabel: `${installationWarrantyRecords.length.toLocaleString()} records`,
                    desc: 'Upload 52-column installation readiness, commissioning dates, standard/extended warranties & payable tracking.',
                    buttonLabel: 'Upload Installation & Warranty',
                    icon: Wrench,
                    color: 'text-teal-700 bg-teal-50 border-teal-200',
                    action: () => setIsInstallationUploadOpen(true)
                  },
                  {
                    id: 'program-md-agreement',
                    title: 'Agreement File & MD Agreement Upload (10-Column)',
                    targetView: 'MD Agreement Management',
                    countLabel: `${programMdRecords.length.toLocaleString()} records`,
                    desc: 'Upload 10-column MD Agreement spreadsheet (SAP PO, Item Description, Unit, Qty, Delivery ETB, Supplier, Device Owner).',
                    buttonLabel: 'Upload MD Agreement',
                    icon: Package,
                    color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
                    action: () => setIsProgramMdUploadOpen(true)
                  },
                  {
                    id: 'moh-md-upload',
                    title: 'MOH MD Procurement Upload (12-Column)',
                    targetView: 'Procurement Management -> MOH MD',
                    countLabel: `${mohMdRecords.length.toLocaleString()} records`,
                    desc: 'Upload 12-column MOH MD spreadsheet (S/N, PO, Item Description, Unit, Unit FOB Price, Quantity, Total Price, Currency, Bidder, Budget Source, Current Status, Year).',
                    buttonLabel: 'Upload MOH MD',
                    icon: Landmark,
                    color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
                    action: () => setIsMohMdUploadOpen(true)
                  },
                  {
                    id: 'national-spec',
                    title: 'National Spec Upload (Item List & Specifications)',
                    targetView: 'Procurement Management -> National Spec',
                    countLabel: `${nationalSpecRecords.length.toLocaleString()} items`,
                    desc: 'Upload National Specification spreadsheets containing item lists and full item specifications.',
                    buttonLabel: 'Upload National Spec',
                    icon: ShieldCheck,
                    color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
                    action: () => setIsNationalSpecUploadOpen(true)
                  },
                  {
                    id: 'agreement-procurement-status',
                    title: 'Agreement Financial Management Upload (11-Column)',
                    targetView: 'Agreement Financial Management',
                    countLabel: `${agreementProcurementRecords.length.toLocaleString()} records`,
                    desc: 'Upload facility procurement agreements (Agreement Year, Execution Date, Facility, Total Contract Value, Advance Payment, Delivered Amount, Additional Payment, Remaining Amount, Fulfillment Status).',
                    buttonLabel: 'Upload Financial Management',
                    icon: FileText,
                    color: 'text-amber-700 bg-amber-50 border-amber-200',
                    action: () => setIsAgreementProcurementUploadOpen(true)
                  },
                  {
                    id: 'contract-mgmt',
                    title: 'Contract Management Upload (14-Column, 12-Stage)',
                    targetView: 'Contract Management Pipeline',
                    countLabel: `${contractManagementRecords.length.toLocaleString()} contracts`,
                    desc: 'Upload 14-column contract tracking sheet across all 12 logistics & LC clearance stages (Production to Deliver To WOS).',
                    buttonLabel: 'Upload Contract Tracking',
                    icon: FileText,
                    color: 'text-orange-700 bg-orange-50 border-orange-200',
                    action: () => setIsContractMgmtUploadOpen(true)
                  },
                  {
                    id: 'agreement-batches',
                    title: 'Multiple Agreement & Batch Dataset Upload',
                    targetView: 'Master Batches & Agreements',
                    countLabel: 'Multi-sheet Batch',
                    desc: 'Upload multi-sheet procurement agreement batch files with linked award/agreement letters into master inventory.',
                    buttonLabel: 'Upload Agreement Batches',
                    icon: Layers,
                    color: 'text-amber-700 bg-amber-50 border-amber-200',
                    action: () => setIsAgreementUploadOpen(true)
                  }
                ]
              },
              {
                groupTitle: 'MOH, DSP Workflows, Letters & Supabase',
                groupBadge: '7 Upload Tools',
                cards: [
                  {
                    id: 'moh-interlocked',
                    title: 'MOH Interlocked Dual Dataset & Letter Upload',
                    targetView: 'MOH Breakdown & Stock Sync',
                    countLabel: 'Dual MOH + Stock',
                    desc: 'Upload interlocked MoH breakdown datasets paired with official Stock-on-Hand records and Ministerial Directive letters.',
                    buttonLabel: 'Upload MOH Dual Dataset',
                    icon: Sparkles,
                    color: 'text-rose-700 bg-rose-50 border-rose-200',
                    action: () => {
                      if (onOpenMohUploadModal) {
                        onOpenMohUploadModal();
                      } else {
                        triggerSuccess('MOH Dual Upload modal handler is not connected');
                      }
                    }
                  },
                  {
                    id: 'mapping-breakdown-system',
                    title: 'Mapping Breakdown System Upload (Facility Matrix / Hub Allocation)',
                    targetView: 'Mapping Breakdown System',
                    countLabel: 'Breakdown Matrix',
                    desc: 'Upload health facility breakdown allocation spreadsheets (.xlsx, .csv) with equipment quantities for automatic Hub mapping and branch transmittal.',
                    buttonLabel: 'Upload Mapping Breakdown',
                    icon: Layers,
                    color: 'text-cyan-700 bg-cyan-50 border-cyan-200',
                    action: () => setIsMappingBreakdownUploadOpen(true)
                  },
                  {
                    id: 'dsp-request-template',
                    title: 'DSP Request to MOH Template Upload (10-Column)',
                    targetView: 'DSP Stage 1.1 Request Table',
                    countLabel: 'Stage 1.1 Template',
                    desc: 'Upload Excel/CSV containing Material, Description, Qty, Amount, Valuation Type, WBS Element & Budget Source.',
                    buttonLabel: 'Upload DSP Request Sheet',
                    icon: Send,
                    color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
                    action: () => setIsDspRequestUploadOpen(true)
                  },
                  {
                    id: 'rhb-individual-breakdown',
                    title: 'Individual RHB Breakdown Upload (.xlsx)',
                    targetView: 'DSP Stage 2.4 & 3.2',
                    countLabel: `${dspRecords.filter(r => r.subStage === '3.2').length} RHB submissions`,
                    desc: 'Upload an individual Regional Health Bureau facility breakdown Excel file into MOH Regional Aggregation.',
                    buttonLabel: 'Upload RHB Breakdown',
                    icon: Building2,
                    color: 'text-teal-700 bg-teal-50 border-teal-200',
                    action: () => setIsRhbUploadOpen(true)
                  },
                  {
                    id: 'stage4-moh-matrix',
                    title: 'MOH-to-EPSS Breakdown Matrix Upload (DSP Aggr. Submitted to EPSS)',
                    targetView: 'DSP Aggr. Submitted to EPSS Matrix',
                    countLabel: 'Two-Tier Matrix',
                    desc: 'Upload two-tier consolidated MOH-to-EPSS facility equipment allocation matrix directly into DSP Aggr. Submitted to EPSS.',
                    buttonLabel: 'Upload Matrix',
                    icon: FileSpreadsheet,
                    color: 'text-purple-700 bg-purple-50 border-purple-200',
                    action: () => setIsStage4MatrixUploadOpen(true)
                  },
                  {
                    id: 'documents-archive',
                    title: 'Official MoH Letters & Breakdown Reports Upload',
                    targetView: 'Uploaded Documents Archive',
                    countLabel: `${documents.length.toLocaleString()} archived docs`,
                    desc: 'Upload official Ministry of Health directives, ministerial allocation letters, and regional hospital breakdown reports.',
                    buttonLabel: 'Upload Official Letter / Report',
                    icon: Archive,
                    color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
                    action: () => {
                      setDocArchiveDefaultCategory('Official MoH Letters');
                      setIsDocumentArchiveUploadOpen(true);
                    }
                  },
                  {
                    id: 'sql-sync',
                    title: 'Unified All-Visible Supabase Sync Upload',
                    targetView: 'Supabase Cloud Database',
                    countLabel: 'All Tables Sync',
                    desc: 'Push all active tables, inventory items, facilities, receiving, distribution, and DSP records to Supabase Cloud.',
                    buttonLabel: 'Sync All Visible to Supabase',
                    icon: Database,
                    color: 'text-violet-700 bg-violet-50 border-violet-200',
                    action: () => setIsSqlUploadOpen(true)
                  }
                ]
              }
            ].map((group) => {
              const q = uploadCenterSearch.trim().toLowerCase();
              const permittedCards = hasAdminAccess
                ? group.cards
                : group.cards.filter((c) => hasUploadCenterToolAccess(effectiveScope, c.id));
              const visibleCards = q
                ? permittedCards.filter(
                    (c) =>
                      c.title.toLowerCase().includes(q) ||
                      c.desc.toLowerCase().includes(q) ||
                      c.targetView.toLowerCase().includes(q) ||
                      c.buttonLabel.toLowerCase().includes(q)
                  )
                : permittedCards;

              if (visibleCards.length === 0) return null;

              return (
                <div key={group.groupTitle} className="space-y-3 pt-2">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#0b132b]">
                      {group.groupTitle}
                    </h4>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300">
                      {visibleCards.length} {visibleCards.length === 1 ? 'Tool' : 'Tools'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {visibleCards.map((card) => {
                      const CardIcon = card.icon;
                      return (
                        <div
                          key={card.id}
                          className="bg-slate-50/90 hover:bg-white p-4 rounded-xl border border-slate-200 flex flex-col justify-between hover:border-cyan-500/60 hover:shadow-md transition"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className={`p-2 rounded-xl border ${card.color}`}>
                                <CardIcon className="w-4 h-4" />
                              </div>
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-300">
                                {card.countLabel}
                              </span>
                            </div>
                            <h5 className="text-xs font-bold text-slate-900 leading-snug pt-1">{card.title}</h5>
                            <div className="text-[10px] font-semibold text-cyan-700">Target: {card.targetView}</div>
                          </div>
                          <div className="pt-3 mt-3 border-t border-slate-200 flex justify-end">
                            <button
                              type="button"
                              onClick={card.action}
                              className="w-full justify-center px-3 py-2 rounded-xl text-xs font-bold text-white bg-[#0b6fb8] hover:bg-[#095d9b] transition cursor-pointer flex items-center gap-1.5 shadow-sm"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>{card.buttonLabel}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB CONTENT: USER GUIDE */}
      {activeSection === 'user-guide' && (
        <UserGuideView
          currentUser={currentUser}
          accessScope={effectiveScope}
          hfListItems={hfListItems}
        />
      )}

      {/* Upload Modals Triggered from Data Upload Center */}
      {isMultipleStockUploadOpen && (
        <MultipleStockUploadModal
          isOpen={isMultipleStockUploadOpen}
          onClose={() => setIsMultipleStockUploadOpen(false)}
          onUploadMultipleStockData={(uploaded, mode) => {
            onUploadMultipleStockData?.(uploaded, mode);
            setIsMultipleStockUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${uploaded.length} multiple stock records`);
          }}
        />
      )}

      {isHfListUploadOpen && (
        <HFListUploadModal
          isOpen={isHfListUploadOpen}
          onClose={() => setIsHfListUploadOpen(false)}
          onUploadHFData={(facilities: any) => {
            onUploadHealthFacilities?.(facilities);
            setIsHfListUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${facilities.length} health facilities`);
          }}
        />
      )}

      {isMaterialMasterUploadOpen && (
        <MaterialMasterUploadModal
          isOpen={isMaterialMasterUploadOpen}
          onClose={() => setIsMaterialMasterUploadOpen(false)}
          onUploadMaterialMasterData={(uploaded: any) => {
            onUploadMaterialMaster?.(uploaded);
            setIsMaterialMasterUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${uploaded.length} material master items`);
          }}
        />
      )}

      {isReceivingUploadOpen && (
        <ReceivingDataUploadModal
          isOpen={isReceivingUploadOpen}
          onClose={() => setIsReceivingUploadOpen(false)}
          onUploadReceivingData={(records: any) => {
            onUploadReceivingData?.(records);
            setIsReceivingUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} receiving records`);
          }}
        />
      )}

      {isDistributionUploadOpen && (
        <DistributionDataUploadModal
          isOpen={isDistributionUploadOpen}
          onClose={() => setIsDistributionUploadOpen(false)}
          onUploadDistributionData={(records: any) => {
            onUploadDistributionData?.(records);
            setIsDistributionUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} distribution records`);
          }}
        />
      )}

      {isSupplyPlanUploadOpen && (
        <SupplyPlanUploadModal
          isOpen={isSupplyPlanUploadOpen}
          onClose={() => setIsSupplyPlanUploadOpen(false)}
          onUploadRecords={(records, mode, fileName) => {
            onUploadSupplyPlanData?.(records, mode, fileName);
            setIsSupplyPlanUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} Supply Plan rows`);
          }}
        />
      )}

      {isCommittedDemandUploadOpen && (
        <CommittedDemandUploadModal
          isOpen={isCommittedDemandUploadOpen}
          onClose={() => setIsCommittedDemandUploadOpen(false)}
          onUploadRecords={(records, mode, fileName) => {
            onUploadCommittedDemandData?.(records, mode, fileName);
            setIsCommittedDemandUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} Committed Demand records`);
          }}
        />
      )}

      {isDonationReceivingUploadOpen && (
        <DonationReceivingUploadModal
          isOpen={isDonationReceivingUploadOpen}
          onClose={() => setIsDonationReceivingUploadOpen(false)}
          onUploadRecords={(records, mode, fileName) => {
            onUploadDonationReceivingData?.(records, mode, fileName);
            setIsDonationReceivingUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} Donation Receiving records`);
          }}
        />
      )}

      {isInstallationUploadOpen && (
        <InstallationWarrantyUploadModal
          isOpen={isInstallationUploadOpen}
          onClose={() => setIsInstallationUploadOpen(false)}
          onUploadRecords={(records, mode, fileName) => {
            onUploadInstallationWarrantyData?.(records, mode, fileName);
            setIsInstallationUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} Installation & Warranty rows`);
          }}
        />
      )}

      {isContractMgmtUploadOpen && (
        <ContractManagementUploadModal
          isOpen={isContractMgmtUploadOpen}
          onClose={() => setIsContractMgmtUploadOpen(false)}
          onUploadRecords={(records, mode, fileName) => {
            onUploadContractManagementData?.(records, mode, fileName);
            setIsContractMgmtUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} Contract Management records`);
          }}
        />
      )}

      {isProgramMdUploadOpen && (
        <ProgramMdAgreementUploadModal
          isOpen={isProgramMdUploadOpen}
          onClose={() => setIsProgramMdUploadOpen(false)}
          onUploadProgramMdData={(records, mode, files) => {
            onUploadProgramMdData?.(records, mode, files);
            setIsProgramMdUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} MD Agreement records`);
          }}
        />
      )}

      {isMohMdUploadOpen && (
        <MohMdUploadModal
          isOpen={isMohMdUploadOpen}
          onClose={() => setIsMohMdUploadOpen(false)}
          onUploadMohMdData={(records, mode, files) => {
            onUploadMohMdData?.(records, mode, files);
            setIsMohMdUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} MOH MD records`);
          }}
        />
      )}

      {isNationalSpecUploadOpen && (
        <NationalSpecUploadModal
          isOpen={isNationalSpecUploadOpen}
          onClose={() => setIsNationalSpecUploadOpen(false)}
          onUploadRecords={(records, mode, fileName) => {
            onUploadNationalSpecData?.(records, mode, fileName);
            setIsNationalSpecUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} National Spec items`);
          }}
        />
      )}

      {isAgreementProcurementUploadOpen && (
        <AgreementProcurementUploadModal
          isOpen={isAgreementProcurementUploadOpen}
          onClose={() => setIsAgreementProcurementUploadOpen(false)}
          onUploadData={(records, mode) => {
            onUploadAgreementProcurementData?.(records, mode);
            setIsAgreementProcurementUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${records.length} Agreement Financial Management rows`);
          }}
        />
      )}

      {isAgreementUploadOpen && (
        <MultipleAgreementUploadModal
          isOpen={isAgreementUploadOpen}
          onClose={() => setIsAgreementUploadOpen(false)}
          onUploadBatches={(batches) => {
            onUploadBatches?.(batches);
            setIsAgreementUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${batches.length} agreement batch(es)`);
          }}
        />
      )}

      {isRegionalHfUploadOpen && (
        <HFMasterDataRegionalUploadModal
          isOpen={isRegionalHfUploadOpen}
          onClose={() => setIsRegionalHfUploadOpen(false)}
          items={items}
          hfListItems={hfListItems}
          onApplyMappings={(mappings) => {
            onApplyRegionalMappings?.(mappings);
            setIsRegionalHfUploadOpen(false);
            triggerSuccess(`Successfully applied regional mappings (${Object.keys(mappings).length} facilities)`);
          }}
          onBulkUploadBreakdowns={(newBreakdowns) => {
            onBulkUploadNoBkdItems?.(newBreakdowns);
          }}
        />
      )}

      {isDocumentArchiveUploadOpen && (
        <DocumentArchiveUploadModal
          isOpen={isDocumentArchiveUploadOpen}
          onClose={() => setIsDocumentArchiveUploadOpen(false)}
          defaultCategory={docArchiveDefaultCategory}
          onAddDocument={(doc) => {
            onAddDocument?.(doc);
            setIsDocumentArchiveUploadOpen(false);
            triggerSuccess(`Archived document "${doc.title}"`);
          }}
        />
      )}

      {isDspRequestUploadOpen && (
        <DspRequestTemplateUploadModal
          isOpen={isDspRequestUploadOpen}
          onClose={() => setIsDspRequestUploadOpen(false)}
          onSuccess={(count) => {
            setIsDspRequestUploadOpen(false);
            triggerSuccess(`Loaded ${count} rows into DSP Request to MOH Template`);
          }}
        />
      )}

      {isRhbUploadOpen && (
        <RhbSubmissionUploadModal
          isOpen={isRhbUploadOpen}
          onClose={() => setIsRhbUploadOpen(false)}
          existingRecords={dspRecords}
          onUploadRecord={(rec) => {
            onUploadRhbDspRecord?.(rec);
            setIsRhbUploadOpen(false);
            triggerSuccess(`Added ${rec.facilityMatrixData?.region || 'RHB'} breakdown (${rec.targetedFacilitiesCount} facilities)`);
          }}
        />
      )}

      {isStage4MatrixUploadOpen && (
        <Stage4MatrixUploadModal
          isOpen={isStage4MatrixUploadOpen}
          onClose={() => setIsStage4MatrixUploadOpen(false)}
          onUploadMatrix={(matrixData) => {
            if (onUploadStage4MatrixData) {
              onUploadStage4MatrixData(matrixData);
            } else {
              const totalQty = matrixData.rows.reduce(
                (sum, r) => sum + matrixData.columns.reduce((csum, c) => csum + (Number(r.quantities[c.id]) || 0), 0),
                0
              );
              const newRec: DspWorkflowRecord = {
                id: 'dsp-moh-aggr-2-5',
                dspRefNumber: `MOH/EPSS-AGGR/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`,
                dspName: resolveCanonicalEpssDspName(dspRecords) || undefined,
                stage: 'moh-osp-management',
                subStage: '2.5',
                stageTitle: 'DSP Aggr. Submitted to EPSS',
                senderOrg: 'Ministry of Health (PMD Directorate)',
                recipientOrg: 'EPSS Head Office',
                subject: `DSP Aggregated RHB Breakdown (${matrixData.rows.length} Facilities)`,
                status: 'Sent to EPSS HO',
                dateSubmitted: matrixData.date || new Date().toISOString().split('T')[0],
                totalDevices: matrixData.columns.length,
                totalQuantity: totalQty,
                totalValuationETB: totalQty * 250000,
                targetedRegions: Array.from(new Set(matrixData.rows.map(r => r.region).filter(Boolean))),
                targetedFacilitiesCount: matrixData.rows.length,
                officialLetterRef: `MOH/PMD/AGGR/${new Date().getFullYear()}`,
                signatory: 'MOH PMD Directorate',
                signatoryRole: 'PMD Coordinator',
                itemsIncluded: matrixData.columns.map(c => ({
                  material: c.code,
                  description: c.name,
                  quantity: matrixData.rows.reduce((sum, r) => sum + (Number(r.quantities[c.id]) || 0), 0),
                  plant: 'HO01 Central'
                })),
                stage4MatrixData: matrixData
              };
              onUploadRhbDspRecord?.(newRec);
            }
            setIsStage4MatrixUploadOpen(false);
            triggerSuccess(`Imported Stage 2.5 matrix (${matrixData.rows.length} facilities)`);
          }}
        />
      )}

      {isSqlUploadOpen && (
        <UploadAllVisibleSqlModal
          isOpen={isSqlUploadOpen}
          onClose={() => setIsSqlUploadOpen(false)}
          items={items}
          healthFacilities={hfListItems}
          materialMasterItems={materialMasterItems}
          multipleStockItems={multipleStockItems}
          receivingDataRecords={receivingDataRecords}
          distributionDataRecords={distributionDataRecords}
          dspRecords={dspRecords}
          currentUser={currentUser}
          onUploadAllSuccess={() => {
            setIsSqlUploadOpen(false);
            triggerSuccess('Successfully synced all visible SQL data to Supabase');
          }}
        />
      )}

      {isMappingBreakdownUploadOpen && (
        <MappingBreakdownUploadModal
          isOpen={isMappingBreakdownUploadOpen}
          onClose={() => setIsMappingBreakdownUploadOpen(false)}
          hfMasterData={hfListItems}
          onUploadMatrixData={(uploadedMatrix, mode) => {
            onUploadMappingBreakdownData?.(uploadedMatrix, mode);
            setIsMappingBreakdownUploadOpen(false);
            triggerSuccess(`Successfully uploaded ${uploadedMatrix.rows.length} facilities across ${uploadedMatrix.columns.length} equipment items to Mapping Breakdown System`);
          }}
          onNavigateToSystem={() => {
            setIsMappingBreakdownUploadOpen(false);
            onNavigateTab?.('mapping-breakdown');
          }}
        />
      )}
    </div>
  );
};
