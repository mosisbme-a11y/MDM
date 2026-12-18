import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  Wrench,
  Clock,
  CheckCircle2,
  TrendingUp,
  Layers,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Filter,
  ShieldAlert,
  Printer,
  Info,
  Calendar,
  FileDown,
  LayoutGrid,
  Columns,
  FileCheck,
  ArrowUpRight,
  BarChart3,
  Sparkles,
  Download,
  Camera,
  Loader2,
  Search,
  X,
  Building2,
  Coins,
  ShieldCheck,
  FileText,
  RotateCcw,
  SlidersHorizontal,
  ShoppingBag,
  Factory,
  Box,
  Smartphone,
  Network,
  FileSpreadsheet,
  MapPin
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Cell,
  CartesianGrid,
  PieChart,
  Pie
} from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { InventorySummary, RegionDistribution, MedicalDeviceItem, AuditLogEntry, DeviceDocument, ConfirmedUploadBatch, MultipleStockRecord, ReceivingDataRecord, DistributionDataRecord, MaterialMasterRecord, MedicalDeviceAgreement, UploadedAgreementBatch, ProgramMdRecord, AgreementProcurementRecord, InstallationWarrantyRecord, HealthFacilityRecord, DspWorkflowRecord, NoBkdItem, AuthUser } from '../types';
import { DEFAULT_MEDICAL_DEVICE_AGREEMENTS } from '../data/defaultAgreements';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { TotalDeliveryAgreementSection } from './TotalDeliveryAgreementSection';
import { AgreementProcurementHudPanel } from './AgreementProcurementHudPanel';
import { InstallationTaskModal } from './InstallationTaskModal';
import { MultipleDataUploadModal, UploadedBatchInfo } from './MultipleDataUploadModal';
import { NonMovingModal } from './NonMovingModal';
import { SohModal } from './SohModal';
import { WarehouseReceivedModal } from './WarehouseReceivedModal';
import { ExpiryNotificationModal } from './ExpiryNotificationModal';
import { DashboardAnalyticsTab } from './DashboardAnalyticsTab';
import { getReceivingProgramType } from './ReceivingDataAnalyticsSection';
import { parseReceivingAmount, getPositiveReceivingRecords } from '../data/defaultReceivingData';
import { getDistributionFundStream, resolveExactDistributionRecord } from '../data/defaultDistributionData';
import { getPlantSymbol } from './DistributionStatusAnalyticsSection';
import { DashboardAlertsTab } from './DashboardAlertsTab';
import { DashboardAuditTab } from './DashboardAuditTab';
import { EpssMohWorkflowSection } from './EpssMohWorkflowSection';
import { Language, translations } from '../utils/localization';
import { SyncHealthIndicator } from './SyncHealthIndicator';
import { DashboardViewMultipleStockAnalytics, getRdfHpCategory } from './DashboardViewMultipleStockAnalytics';
import { ExportChartsModal } from './ExportChartsModal';
import { exportElementAsPNG } from '../utils/chartExport';
import { UserAccessScope } from '../utils/accessScope';
import {
  buildExecutiveBriefingSnapshot,
  exportExecutiveBriefingPDF,
  exportExecutiveBriefingExcel
} from '../utils/executiveBriefingExport';

interface DashboardViewProps {
  summary: InventorySummary;
  regionDistribution: RegionDistribution[];
  onNavigateTab: (tab: string) => void;
  onFilterStatus: (status: string) => void;
  onRefresh?: () => void;
  onPrintReport?: () => void;
  onOpenAddDevice?: () => void;
  isAdmin?: boolean;
  isSyncing?: boolean;
  isLoadingData?: boolean;
  spreadsheetTitle?: string;
  selectedSheetTabs: string[];
  items?: MedicalDeviceItem[];
  multipleStockItems?: MultipleStockRecord[];
  onUploadMultipleStockData?: (records: MultipleStockRecord[], mode?: 'append' | 'replace') => void;
  receivingRecords?: ReceivingDataRecord[];
  distributionRecords?: DistributionDataRecord[];
  materialMasterItems: MaterialMasterRecord[];
  onUploadReceivingData?: (records: ReceivingDataRecord[], mode?: 'append' | 'replace') => void;
  programMdRecords?: ProgramMdRecord[];
  agreementProcurementRecords?: AgreementProcurementRecord[];
  installationWarrantyRecords?: InstallationWarrantyRecord[];
  isSidebarCollapsed?: boolean;
  language: Language;
  auditLogs?: AuditLogEntry[];
  onOpenThresholdConfig?: () => void;
  onUploadBatches?: (batches: UploadedBatchInfo[], confirmedBatch?: ConfirmedUploadBatch) => void;
  onAddDocument?: (doc: DeviceDocument) => void;
  documents?: DeviceDocument[];
  dashboardPlantFilter: string | string[];
  setDashboardPlantFilter: (val: string | string[]) => void;
  dashboardGroupFilter: string;
  setDashboardGroupFilter: (val: string) => void;
  dashboardStatusFilter: string;
  setDashboardStatusFilter: (val: string) => void;
  dashboardStartDate: string;
  setDashboardStartDate: (val: string) => void;
  dashboardEndDate: string;
  setDashboardEndDate: (val: string) => void;
  dashboardSearchQuery: string;
  setDashboardSearchQuery: (val: string) => void;
  dashboardWbsFilter: string;
  setDashboardWbsFilter: (val: string) => void;
  dashboardStreamFilter?: 'all' | 'RDF' | 'HP';
  setDashboardStreamFilter?: (val: 'all' | 'RDF' | 'HP') => void;
  hfListItems?: HealthFacilityRecord[];
  dspRecords?: DspWorkflowRecord[];
  noBkdItems?: NoBkdItem[];
  accessScope?: UserAccessScope;
  currentUser?: AuthUser | null;
  onExportToast?: (msg: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  summary,
  regionDistribution,
  onNavigateTab,
  onFilterStatus,
  onRefresh,
  onPrintReport,
  onOpenAddDevice,
  isAdmin = false,
  isSyncing = false,
  isLoadingData = false,
  items = [],
  multipleStockItems = [],
  onUploadMultipleStockData,
  receivingRecords = [],
  distributionRecords = [],
  materialMasterItems,
  onUploadReceivingData,
  programMdRecords = [],
  agreementProcurementRecords = [],
  installationWarrantyRecords = [],
  isSidebarCollapsed,
  language,
  auditLogs = [],
  onOpenThresholdConfig,
  onUploadBatches,
  onAddDocument,
  documents = [],
  dashboardPlantFilter,
  setDashboardPlantFilter,
  dashboardGroupFilter,
  setDashboardGroupFilter,
  dashboardStatusFilter,
  setDashboardStatusFilter,
  dashboardStartDate,
  setDashboardStartDate,
  dashboardEndDate,
  setDashboardEndDate,
  dashboardSearchQuery,
  setDashboardSearchQuery,
  dashboardWbsFilter,
  setDashboardWbsFilter,
  dashboardStreamFilter,
  setDashboardStreamFilter,
  hfListItems = [],
  dspRecords = [],
  noBkdItems = [],
  accessScope,
  currentUser = null,
  onExportToast
}) => {
  const dynamicTitle = 'EPSS@2026';
  const isMac = typeof window !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
  const [internalStreamFilter, setInternalStreamFilter] = useState<'all' | 'RDF' | 'HP'>('all');
  const activeStreamFilter = dashboardStreamFilter !== undefined ? dashboardStreamFilter : internalStreamFilter;
  const setActiveStreamFilter = (val: 'all' | 'RDF' | 'HP') => {
    setInternalStreamFilter(val);
    setDashboardStreamFilter?.(val);
  };
  const [activeLayoutTab, setActiveLayoutTab] = useState<'analytics' | 'alerts' | 'audit' | 'agreements'>('analytics');
  const [dashboardAnalyticsMode, setDashboardAnalyticsMode] = useState<'all' | 'multiple-stock' | 'master'>('all');

  const handleSelectDashboardMode = (mode: 'all' | 'multiple-stock' | 'master') => {
    setDashboardAnalyticsMode(mode);
  };
  const [isVerticalLayout, setIsVerticalLayout] = useState<boolean>(true);
  const [showAllPrograms, setShowAllPrograms] = useState(false);
  const [isExportChartsModalOpen, setIsExportChartsModalOpen] = useState(false);
  const [isQuickExportingCharts, setIsQuickExportingCharts] = useState(false);
  const [briefingMonth, setBriefingMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [isExportingBriefingPdf, setIsExportingBriefingPdf] = useState(false);
  const [isExportingBriefingExcel, setIsExportingBriefingExcel] = useState(false);

  const selectedPlantList = useMemo(() => {
    if (!dashboardPlantFilter || dashboardPlantFilter === 'all') return [];
    if (Array.isArray(dashboardPlantFilter)) return dashboardPlantFilter;
    if (typeof dashboardPlantFilter === 'string') {
      return dashboardPlantFilter.split(',').map(s => s.trim()).filter(Boolean);
    }
    return [];
  }, [dashboardPlantFilter]);

  const matchesPlantFilter = (plantCode?: string, plantName?: string) => {
    if (selectedPlantList.length === 0 || selectedPlantList.includes('all')) return true;
    return selectedPlantList.some(p =>
      (plantCode && p.toLowerCase() === plantCode.toLowerCase()) ||
      (plantName && p.toLowerCase() === plantName.toLowerCase())
    );
  };

  const [isPlantDropdownOpen, setIsPlantDropdownOpen] = useState(false);
  const plantDropdownRef = useRef<HTMLDivElement>(null);
  const [activeHorizon, setActiveHorizon] = useState<'all' | '7d' | '30d' | '90d' | 'ytd' | 'custom'>('all');
  const startDateInputRef = useRef<HTMLInputElement>(null);
  const endDateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (plantDropdownRef.current && !plantDropdownRef.current.contains(e.target as Node)) {
        setIsPlantDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const positiveReceivingRecords = useMemo(() => {
    return getPositiveReceivingRecords(receivingRecords, items, multipleStockItems);
  }, [receivingRecords, items, multipleStockItems]);

  // Filtered Receiving Records actively synchronized with unified Dashboard Filters (Plant, Stream, Dates, Search, WBS)
  const filteredReceivingRecords = useMemo(() => {
    let f = positiveReceivingRecords;
    if (selectedPlantList.length > 0 && !selectedPlantList.includes('all')) {
      f = f.filter(r => matchesPlantFilter(r.plant, r.plant));
    }
    if (activeStreamFilter !== 'all') {
      f = f.filter(r => getReceivingProgramType(r) === activeStreamFilter);
    }
    if (dashboardStartDate) {
      f = f.filter(r => {
        const d = r.postingDate || r.entryDate || r.documentDate;
        return d && d >= dashboardStartDate;
      });
    }
    if (dashboardEndDate) {
      f = f.filter(r => {
        const d = r.postingDate || r.entryDate || r.documentDate;
        return d && d <= dashboardEndDate;
      });
    }
    if (dashboardSearchQuery.trim()) {
      const q = dashboardSearchQuery.trim().toLowerCase();
      f = f.filter(r =>
        r.material?.toLowerCase().includes(q) ||
        r.materialDescription?.toLowerCase().includes(q) ||
        r.purchaseOrder?.toLowerCase().includes(q) ||
        r.plant?.toLowerCase().includes(q) ||
        r.batch?.toLowerCase().includes(q) ||
        r.wbsElement?.toLowerCase().includes(q) ||
        r.supplier?.toLowerCase().includes(q)
      );
    }
    if (dashboardWbsFilter !== 'all') {
      f = f.filter(r => r.wbsElement === dashboardWbsFilter);
    }
    return f;
  }, [positiveReceivingRecords, selectedPlantList, activeStreamFilter, dashboardStartDate, dashboardEndDate, dashboardSearchQuery, dashboardWbsFilter]);

  // Filtered Distribution Records synchronized with unified Dashboard Filters
  const filteredDistributionRecords = useMemo(() => {
    let f = (distributionRecords || []).map(resolveExactDistributionRecord);
    if (selectedPlantList.length > 0 && !selectedPlantList.includes('all')) {
      f = f.filter(r => matchesPlantFilter(getPlantSymbol(r.plant), r.plant));
    }
    if (activeStreamFilter !== 'all') {
      f = f.filter(r => getDistributionFundStream(r) === activeStreamFilter);
    }
    if (dashboardStartDate) {
      f = f.filter(r => r.deliveryDate && r.deliveryDate >= dashboardStartDate);
    }
    if (dashboardEndDate) {
      f = f.filter(r => r.deliveryDate && r.deliveryDate <= dashboardEndDate);
    }
    if (dashboardSearchQuery.trim()) {
      const q = dashboardSearchQuery.trim().toLowerCase();
      f = f.filter(r =>
        r.materialCode?.toLowerCase().includes(q) ||
        r.materialDescr?.toLowerCase().includes(q) ||
        r.customerName?.toLowerCase().includes(q) ||
        r.regionDescr?.toLowerCase().includes(q) ||
        r.plant?.toLowerCase().includes(q) ||
        r.wbsElementDescr?.toLowerCase().includes(q) ||
        r.podNumbers?.toLowerCase().includes(q)
      );
    }
    if (dashboardWbsFilter !== 'all') {
      f = f.filter(r => r.wbsElementDescr === dashboardWbsFilter);
    }
    return f;
  }, [distributionRecords, selectedPlantList, activeStreamFilter, dashboardStartDate, dashboardEndDate, dashboardSearchQuery, dashboardWbsFilter]);

  // Receiving data aggregated stats for chart reporting
  const receivingStatsForExport = useMemo(() => {
    let totalVal = 0;
    let totalUnits = 0;
    let rdfVal = 0;
    let rdfUnits = 0;
    let hpVal = 0;
    let hpUnits = 0;

    (filteredReceivingRecords || []).forEach((rec) => {
      const val = parseReceivingAmount(rec.amtInLocCur);
      const qty = parseReceivingAmount(rec.quantity) || parseReceivingAmount(rec.qtyInUnitOfEntry);
      const isHp = getReceivingProgramType(rec) === 'HP';

      totalVal += val;
      totalUnits += qty;
      if (isHp) {
        hpVal += val;
        hpUnits += qty;
      } else {
        rdfVal += val;
        rdfUnits += qty;
      }
    });

    return {
      totalVal,
      totalUnits,
      rdfVal,
      rdfUnits,
      hpVal,
      hpUnits,
      consignments: filteredReceivingRecords?.length || 0
    };
  }, [filteredReceivingRecords]);

  // Quick 1-click Export Charts handler
  const handleQuickExportCharts = async () => {
    setIsQuickExportingCharts(true);
    try {
      let target = document.getElementById('receiving-bar-and-pie-charts-container');
      if (!target) {
        target =
          document.getElementById('multiple-stock-charts-container') ||
          document.getElementById('dashboard-analytics-charts-grid') ||
          (document.querySelector('.recharts-responsive-container')?.parentElement?.parentElement as HTMLElement);
      }

      if (!target) {
        setIsExportChartsModalOpen(true);
        return;
      }

      const dateStr = new Date().toISOString().split('T')[0];
      await exportElementAsPNG({
        element: target,
        filename: `EPSS_Dashboard_Charts_Report_${dateStr}.png`,
        reportTitle: 'EPSS@2026 - Medical Inventory & Receiving Visualizations',
        reportSubtitle: 'Bar Graph & Pie Chart Operational Intelligence (RDF vs Health Program)',
        metadata: [
          { label: 'Plant Hub', value: dashboardPlantFilter === 'all' || (Array.isArray(dashboardPlantFilter) && dashboardPlantFilter.length === 0) ? 'All EPSS Hubs' : (Array.isArray(dashboardPlantFilter) ? dashboardPlantFilter.join(', ') : dashboardPlantFilter) },
          { label: 'Material Group', value: dashboardGroupFilter === 'all' ? 'All Groups' : dashboardGroupFilter },
          { label: 'Time Horizon', value: dashboardStartDate || 'All Records' }
        ],
        summaryMetrics: [
          { label: 'Total Receiving', value: formatCurrency(receivingStatsForExport.totalVal, true), color: '#38bdf8' },
          { label: 'Physical Units', value: `${formatNumber(receivingStatsForExport.totalUnits)} u`, color: '#34d399' }
        ],
        scale: 2,
        includeHeader: true
      });
    } catch (e) {
      console.error('Quick charts export failed:', e);
      setIsExportChartsModalOpen(true);
    } finally {
      setIsQuickExportingCharts(false);
    }
  };

  const buildBriefingData = () => {
    const activeFilters = [
      selectedPlantList.length > 0 ? `Plants: ${selectedPlantList.join(', ')}` : '',
      dashboardGroupFilter !== 'all' ? `Group: ${dashboardGroupFilter}` : '',
      activeStreamFilter !== 'all' ? `Stream: ${activeStreamFilter}` : '',
      dashboardStatusFilter !== 'all' ? `Status: ${dashboardStatusFilter}` : '',
      dashboardStartDate || dashboardEndDate ? `Dates: ${dashboardStartDate || '...'} to ${dashboardEndDate || '...'}` : ''
    ].filter(Boolean);

    return buildExecutiveBriefingSnapshot({
      items: filteredItems,
      multipleStockItems: filteredMultipleStockItems,
      receivingRecords: filteredReceivingRecords,
      distributionRecords: filteredDistributionRecords,
      hfListItems,
      dspRecords,
      noBkdItems,
      agreementProcurementRecords,
      installationWarrantyRecords,
      accessScope,
      currentUser,
      reportMonth: briefingMonth,
      filtersLabel: activeFilters.length > 0 ? activeFilters.join(' • ') : 'All Active Categories & Streams'
    });
  };

  const handleExportBriefingPDF = () => {
    setIsExportingBriefingPdf(true);
    try {
      const snapshot = buildBriefingData();
      const fileName = exportExecutiveBriefingPDF(snapshot);
      onExportToast?.(`Executive Monthly Briefing PDF downloaded (${fileName})`);
    } catch (err) {
      console.error('Briefing PDF export error:', err);
      onExportToast?.('Could not generate Executive Briefing PDF.');
    } finally {
      setIsExportingBriefingPdf(false);
    }
  };

  const handleExportBriefingExcel = () => {
    setIsExportingBriefingExcel(true);
    try {
      const snapshot = buildBriefingData();
      const fileName = exportExecutiveBriefingExcel(snapshot);
      onExportToast?.(`Executive Monthly Briefing Excel downloaded (${fileName})`);
    } catch (err) {
      console.error('Briefing Excel export error:', err);
      onExportToast?.('Could not generate Executive Briefing Excel.');
    } finally {
      setIsExportingBriefingExcel(false);
    }
  };

  const filteredItems = useMemo(() => {
    let f = items;
    if (selectedPlantList.length > 0 && !selectedPlantList.includes('all')) {
      f = f.filter(i => matchesPlantFilter(i.plant, i.plantName));
    }
    if (dashboardGroupFilter !== 'all') {
      f = f.filter(i => i.materialGroupName === dashboardGroupFilter);
    }
    if (dashboardStatusFilter !== 'all') {
      if (dashboardStatusFilter === 'Functional') {
        f = f.filter(i => !i.isNotFunctional && !i.needsSparePart);
      } else if (dashboardStatusFilter === 'Defective') {
        f = f.filter(i => i.isNotFunctional);
      } else if (dashboardStatusFilter === 'Needs Spare Part') {
        f = f.filter(i => i.needsSparePart);
      } else if (dashboardStatusFilter === 'Non-Moving') {
        f = f.filter(i => i.isNonMoving || i.sohStatus === 'Non-Moving Stock');
      } else {
        f = f.filter(i =>
          i.stockType === dashboardStatusFilter ||
          i.installationStatus === dashboardStatusFilter ||
          i.deliveryStatus === dashboardStatusFilter
        );
      }
    }
    if (dashboardStartDate) {
      f = f.filter(i => {
        const d = i.receivingDate || i.docDate || i.deliveryDate;
        return d && d >= dashboardStartDate;
      });
    }
    if (dashboardEndDate) {
      f = f.filter(i => {
        const d = i.receivingDate || i.docDate || i.deliveryDate;
        return d && d <= dashboardEndDate;
      });
    }
    if (dashboardSearchQuery.trim()) {
      const q = dashboardSearchQuery.trim().toLowerCase();
      f = f.filter(i =>
        i.materialDescription?.toLowerCase().includes(q) ||
        i.material?.toLowerCase().includes(q) ||
        i.plantName?.toLowerCase().includes(q) ||
        i.plant?.toLowerCase().includes(q) ||
        i.batch?.toLowerCase().includes(q) ||
        i.wbsElement?.toLowerCase().includes(q)
      );
    }
    if (dashboardWbsFilter !== 'all') {
      f = f.filter(i => i.wbsElement === dashboardWbsFilter);
    }
    if (activeStreamFilter !== 'all') {
      if (activeStreamFilter === 'RDF') {
        f = f.filter(i => (i.specialStockType || (i as any).specialStock || '').trim().toUpperCase() !== 'Q' && !i.wbsElement);
      } else if (activeStreamFilter === 'HP') {
        f = f.filter(i => (i.specialStockType || (i as any).specialStock || '').trim().toUpperCase() === 'Q' || Boolean(i.wbsElement));
      }
    }
    return f;
  }, [items, selectedPlantList, dashboardGroupFilter, dashboardStatusFilter, dashboardStartDate, dashboardEndDate, dashboardSearchQuery, dashboardWbsFilter, activeStreamFilter]);

  const filteredMultipleStockItems = useMemo(() => {
    let f = multipleStockItems;
    if (selectedPlantList.length > 0 && !selectedPlantList.includes('all')) {
      f = f.filter(i => matchesPlantFilter(i.plant, i.plant));
    }
    if (dashboardGroupFilter !== 'all') {
      f = f.filter(i => i.materialGroupName === dashboardGroupFilter);
    }
    if (activeStreamFilter !== 'all') {
      f = f.filter(i => getRdfHpCategory(i) === activeStreamFilter);
    }
    if (dashboardSearchQuery.trim()) {
      const q = dashboardSearchQuery.trim().toLowerCase();
      f = f.filter(i =>
        i.materialDescription?.toLowerCase().includes(q) ||
        i.material?.toLowerCase().includes(q) ||
        i.plant?.toLowerCase().includes(q) ||
        i.storageLocation?.toLowerCase().includes(q) ||
        i.wbsElement?.toLowerCase().includes(q)
      );
    }
    if (dashboardWbsFilter !== 'all') {
      f = f.filter(i => i.wbsElement === dashboardWbsFilter);
    }
    return f;
  }, [multipleStockItems, selectedPlantList, dashboardGroupFilter, activeStreamFilter, dashboardSearchQuery, dashboardWbsFilter]);

  const availableDashboardPlants = useMemo(() => {
    const map = new Map<string, string>();
    if (summary.plants && summary.plants.length > 0) {
      summary.plants.forEach((p: any) => {
        const code = p.plant || p.code || '';
        const name = p.name || p.plantName || p.plant || p.code || '';
        if (code) map.set(code, name);
      });
    }
    items.forEach(i => {
      if (i.plant && !map.has(i.plant)) {
        map.set(i.plant, i.plantName || i.plant);
      }
    });
    multipleStockItems.forEach(i => {
      if (i.plant && !map.has(i.plant)) {
        map.set(i.plant, i.plant);
      }
    });
    receivingRecords.forEach(r => {
      if (r.plant && !map.has(r.plant)) {
        map.set(r.plant, r.plant);
      }
    });
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [summary.plants, items, multipleStockItems, receivingRecords]);

  const availableDashboardGroups = useMemo(() => {
    const groups = new Set<string>();
    if (summary.categories) {
      Object.keys(summary.categories).forEach(c => groups.add(c));
    }
    items.forEach(i => {
      if (i.materialGroupName) groups.add(i.materialGroupName);
    });
    multipleStockItems.forEach(i => {
      if (i.materialGroupName) groups.add(i.materialGroupName);
    });
    return Array.from(groups).filter(Boolean).sort();
  }, [summary.categories, items, multipleStockItems]);

  const availableWbsElements = useMemo(() => {
    const set = new Set<string>();
    items.forEach(i => { if (i.wbsElement) set.add(i.wbsElement); });
    multipleStockItems.forEach(i => { if (i.wbsElement) set.add(i.wbsElement); });
    receivingRecords.forEach(r => { if (r.wbsElement) set.add(r.wbsElement); });
    return Array.from(set).filter(Boolean).sort();
  }, [items, multipleStockItems, receivingRecords]);

  const hasActiveFilters = useMemo(() => {
    return (
      dashboardPlantFilter !== 'all' ||
      dashboardGroupFilter !== 'all' ||
      activeStreamFilter !== 'all' ||
      dashboardStatusFilter !== 'all' ||
      (dashboardWbsFilter && dashboardWbsFilter !== 'all') ||
      Boolean(dashboardStartDate) ||
      Boolean(dashboardEndDate) ||
      Boolean(dashboardSearchQuery.trim())
    );
  }, [
    dashboardPlantFilter,
    dashboardGroupFilter,
    activeStreamFilter,
    dashboardStatusFilter,
    dashboardWbsFilter,
    dashboardStartDate,
    dashboardEndDate,
    dashboardSearchQuery
  ]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (dashboardPlantFilter !== 'all') count++;
    if (dashboardGroupFilter !== 'all') count++;
    if (activeStreamFilter !== 'all') count++;
    if (dashboardStatusFilter !== 'all') count++;
    if (dashboardWbsFilter && dashboardWbsFilter !== 'all') count++;
    if (dashboardStartDate || dashboardEndDate) count++;
    if (dashboardSearchQuery.trim()) count++;
    return count;
  }, [
    dashboardPlantFilter,
    dashboardGroupFilter,
    activeStreamFilter,
    dashboardStatusFilter,
    dashboardWbsFilter,
    dashboardStartDate,
    dashboardEndDate,
    dashboardSearchQuery
  ]);

  const handleSetDatePreset = (preset: 'all' | '7d' | '30d' | '90d' | 'ytd') => {
    setActiveHorizon(preset);
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    if (preset === 'all') {
      setDashboardStartDate('');
      setDashboardEndDate('');
      return;
    }
    setDashboardEndDate(todayStr);
    const d = new Date(today);
    if (preset === '7d') {
      d.setDate(d.getDate() - 7);
    } else if (preset === '30d') {
      d.setDate(d.getDate() - 30);
    } else if (preset === '90d') {
      d.setDate(d.getDate() - 90);
    } else if (preset === 'ytd') {
      d.setMonth(0, 1);
    }
    setDashboardStartDate(d.toISOString().split('T')[0]);
  };

  const handleResetDashboardFilters = () => {
    setDashboardPlantFilter('all');
    setDashboardGroupFilter('all');
    setActiveStreamFilter('all');
    setDashboardStatusFilter('all');
    setDashboardStartDate('');
    setDashboardEndDate('');
    setDashboardSearchQuery('');
    setDashboardWbsFilter('all');
    setActiveHorizon('all');
  };

  const totalQuantity = useMemo(() => summary.totalQuantity || items.reduce((acc, i) => acc + (Number(i.qty) || 0), 0), [summary.totalQuantity, items]);
  const totalValuation = useMemo(() => summary.totalValuationETB || items.reduce((acc, i) => acc + (Number(i.qty || 0) * (Number(i.unitPrice) || 0)), 0), [summary.totalValuationETB, items]);

  // Low Stock Alerts & Procurement State
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(5);
  const [procurementSearch, setProcurementSearch] = useState<string>('');
  const [selectedProcurementItem, setSelectedProcurementItem] = useState<MedicalDeviceItem | 'BULK' | null>(null);
  const [reorderQty, setReorderQty] = useState<number>(20);
  const [procurementEmailRecipient, setProcurementEmailRecipient] = useState<string>('procurement@epss.gov.et');
  const [procurementPriority, setProcurementPriority] = useState<'CRITICAL' | 'HIGH' | 'NORMAL'>('CRITICAL');
  const [procurementNote, setProcurementNote] = useState<string>('');
  const [copiedSuccess, setCopiedSuccess] = useState<boolean>(false);
  const [toastNotification, setToastNotification] = useState<string | null>(null);
  const [isWarehouseReceivedModalOpen, setIsWarehouseReceivedModalOpen] = useState<boolean>(false);
  const [isSohModalOpen, setIsSohModalOpen] = useState<boolean>(false);
  const [isInstallationModalOpen, setIsInstallationModalOpen] = useState<boolean>(false);
  const [selectedInstallationStatus, setSelectedInstallationStatus] = useState<string>('all');
  const [warehouseReceivedSearch, setWarehouseReceivedSearch] = useState<string>('');
  const [warehouseReceivedPoFilter, setWarehouseReceivedPoFilter] = useState<string>('all');
  const [warehouseReceivedPackageFilter, setWarehouseReceivedPackageFilter] = useState<string>('all');
  const [warehouseReceivedRdfFilter, setWarehouseReceivedRdfFilter] = useState<string>('all');
  const [warehouseReceivedProgramFilter, setWarehouseReceivedProgramFilter] = useState<string>('all');
  const [warehouseReceivedPlantFilter, setWarehouseReceivedPlantFilter] = useState<string>('all');
  const [warehouseReceivedSupplierFilter, setWarehouseReceivedSupplierFilter] = useState<string>('all');
  const [warehouseReceivedMovementFilter, setWarehouseReceivedMovementFilter] = useState<string>('all');
  const [warehouseReceivedDatePreset, setWarehouseReceivedDatePreset] = useState<string>('all');
  const [warehouseReceivedStartDate, setWarehouseReceivedStartDate] = useState<string>('');
  const [warehouseReceivedEndDate, setWarehouseReceivedEndDate] = useState<string>('');
  const [showBarChartDetail, setShowBarChartDetail] = useState<boolean>(true);
  const [agreementChartType, setAgreementChartType] = useState<'stacked' | 'grouped' | 'linesOnly' | 'valueOnly'>('stacked');

  const [sohSearch, setSohSearch] = useState<string>('');
  const [sohBranchFilter, setSohBranchFilter] = useState<string>('all');
  const [sohRdfFilter, setSohRdfFilter] = useState<string>('all');
  const [sohProgramFilter, setSohProgramFilter] = useState<string>('all');

  // Non-Moving Items Filter & Analysis State
  const [isNonMovingModalOpen, setIsNonMovingModalOpen] = useState<boolean>(false);
  const [nonMovingSearch, setNonMovingSearch] = useState<string>('');
  const [nonMovingBranchFilter, setNonMovingBranchFilter] = useState<string>('all');
  const [nonMovingRdfFilter, setNonMovingRdfFilter] = useState<string>('all');
  const [nonMovingProgramFilter, setNonMovingProgramFilter] = useState<string>('all');

  // Derive Low Stock Items
  const lowStockItems = useMemo(() => {
    if (!items || items.length === 0) return [];
    const filtered = items.filter((item) => item.qty <= lowStockThreshold);
    if (filtered.length < 3) {
      const sorted = [...items].sort((a, b) => a.qty - b.qty);
      return sorted.slice(0, 8);
    }
    return filtered.sort((a, b) => a.qty - b.qty);
  }, [items, lowStockThreshold]);

  // Load agreements from localStorage or fallback to defaults
  const [agreements] = useState<MedicalDeviceAgreement[]>([]);

  // Uploaded Multi-Data Batches State (saved in localStorage)
  const [uploadedBatches] = useState<UploadedAgreementBatch[]>([]);

  // Aggregate active agreements plus uploaded batches
  const allActiveAgreements = useMemo(() => {
    const batchAccords = uploadedBatches.flatMap((b) => b.agreements);
    return [...agreements, ...batchAccords];
  }, [agreements, uploadedBatches]);

  // Dynamically reconcile live inventory with agreements (matching logic from TotalDeliveryAgreementSection)
  const liveAgreements = useMemo(() => {
    return allActiveAgreements.map((agr) => {
      const keywords = (agr.linkedKeywords || []).map((k) => k.toLowerCase());
      const supplierNorm = (agr.supplier || '').toLowerCase();

      const matchingItems = items.filter((item) => {
        const desc = (item.materialDescription || '').toLowerCase();
        const mfg = (item.manufacturer || '').toLowerCase();
        const issue = (item.contractIssue || '').toLowerCase();
        if (supplierNorm && mfg.includes(supplierNorm.split(' ')[0])) return true;
        if (issue.includes(agr.agreementNumber.toLowerCase())) return true;
        return keywords.some((kw) => desc.includes(kw) || mfg.includes(kw));
      });

      const liveDeliveredFromItems = matchingItems
        .filter((it) => it.deliveryStatus === 'Delivered & Dispatched' || (!it.deliveryStatus && !it.isNotFunctional))
        .reduce((sum, it) => sum + (it.qty || 0), 0);

      const effectiveDelivered = Math.max(agr.deliveredUnits, liveDeliveredFromItems);
      const effectiveDeliveredVal = agr.totalAgreedUnits > 0
        ? Math.round((effectiveDelivered / agr.totalAgreedUnits) * agr.totalContractValueETB)
        : agr.deliveredValueETB;

      return {
        ...agr,
        deliveredUnits: effectiveDelivered,
        deliveredValueETB: effectiveDeliveredVal
      };
    });
  }, [allActiveAgreements, items]);

  const effectiveProgramMdRecords = useMemo(() => {
    if (programMdRecords && programMdRecords.length > 0) {
      return programMdRecords;
    }
    return [];
  }, [programMdRecords]);

  // Annual Delivery Volume and Value for MD Agreements - strictly derived ONLY from what user uploaded for MD Agreement
  const annualDeliveryMetrics = useMemo(() => {
    const annualData: Record<string, {
      deliveredValue: number;
      totalValue: number;
      deliveredLines: number;
      totalLines: number;
      pendingLines: number;
      deviceOwners: Set<string>;
    }> = {};

    const sourcePmd = effectiveProgramMdRecords && effectiveProgramMdRecords.length > 0
      ? effectiveProgramMdRecords
      : (programMdRecords && programMdRecords.length > 0 ? programMdRecords : []);

    // 1. STRICTLY use user-uploaded Program MD 10-column records (The "MD Agreement Update" data)
    if (sourcePmd.length > 0) {
      sourcePmd.forEach((rec) => {
        let year = '2026';
        if (rec.requestYear) {
          const match = String(rec.requestYear).match(/\b(20\d\d|19\d\d)\b/);
          year = match ? match[1] : String(rec.requestYear).trim();
        }
        if (!annualData[year]) {
          annualData[year] = {
            deliveredValue: 0,
            totalValue: 0,
            deliveredLines: 0,
            totalLines: 0,
            pendingLines: 0,
            deviceOwners: new Set()
          };
        }
        const val = Number(rec.deliveryAmountEtb) || 0;
        annualData[year].totalLines += 1;
        annualData[year].totalValue += val;

        const status = (rec.currentStatus || '').toLowerCase();
        const isDelivered = status
          ? (/deliver|receiv|complet|dispatch|closed|done|arrived/i.test(status) ||
             (!/pend|transit|wait|process|order|open|cancel/i.test(status) && val > 0))
          : true;

        if (isDelivered) {
          annualData[year].deliveredLines += 1;
          annualData[year].deliveredValue += val;
        } else {
          annualData[year].pendingLines += 1;
        }

        if (rec.deviceOwner && rec.deviceOwner.trim()) {
          annualData[year].deviceOwners.add(rec.deviceOwner.trim());
        }
        if (rec.supplier && rec.supplier.trim()) {
          annualData[year].deviceOwners.add(rec.supplier.trim());
        }
      });
    } 
    // 2. OR user-uploaded MD Agreement batches
    else if (uploadedBatches && uploadedBatches.length > 0) {
      uploadedBatches.forEach((batch) => {
        (batch.agreements || []).forEach((agr) => {
          const dateStr = agr.contractSignDate || agr.committedDeliveryDate || '';
          let year = '2026';
          if (dateStr) {
            const match = dateStr.match(/\b(20\d\d|19\d\d)\b/);
            if (match) year = match[1];
          }
          if (!annualData[year]) {
            annualData[year] = {
              deliveredValue: 0,
              totalValue: 0,
              deliveredLines: 0,
              totalLines: 0,
              pendingLines: 0,
              deviceOwners: new Set()
            };
          }
          const totalU = Number(agr.totalAgreedUnits) || 1;
          const delivU = Number(agr.deliveredUnits) || 0;
          const totalV = Number(agr.totalContractValueETB) || 0;
          const delivV = Number(agr.deliveredValueETB) || 0;

          annualData[year].totalLines += totalU;
          annualData[year].deliveredLines += delivU;
          annualData[year].pendingLines += Math.max(0, totalU - delivU);
          annualData[year].totalValue += totalV;
          annualData[year].deliveredValue += delivV;

          if (agr.supplier) annualData[year].deviceOwners.add(agr.supplier);
        });
      });
    }
    // STRICT: Do NOT fall back to receiving records, inventory items, or default mock records!

    return Object.entries(annualData)
      .map(([year, data]) => {
        const totalLines = data.totalLines;
        const deliveredLines = data.deliveredLines;
        const pendingLines = Math.max(0, totalLines - deliveredLines);
        const deliveryRate = totalLines > 0 ? Math.round((deliveredLines / totalLines) * 100) : 0;
        const valueDeliveryRate = data.totalValue > 0 ? Math.round((data.deliveredValue / data.totalValue) * 100) : 0;

        return {
          year,
          deliveredValue: data.deliveredValue,
          totalValue: data.totalValue,
          deliveredLines,
          totalLines,
          pendingLines,
          deliveryRate,
          valueDeliveryRate,
          items: deliveredLines,
          deviceOwnerCount: data.deviceOwners.size,
          deviceOwnersList: Array.from(data.deviceOwners).join(', ')
        };
      })
      .sort((a, b) => Number(a.year) - Number(b.year));
  }, [effectiveProgramMdRecords, programMdRecords, uploadedBatches]);

  const handleNavigateToAgreementSource = (year?: string | number) => {
    onNavigateTab('agreements');
  };

  const agreementKpiMetrics = useMemo(() => {
    let totalLinesCount = 0;
    let totalDeliveredLinesCount = 0;
    let totalDeliveredVal = 0;
    let totalCommittedBudget = 0;
    const suppliersSet = new Set<string>();

    annualDeliveryMetrics.forEach((m) => {
      totalLinesCount += m.totalLines;
      totalDeliveredLinesCount += m.deliveredLines;
      totalDeliveredVal += m.deliveredValue;
      totalCommittedBudget += m.totalValue;
      if (m.deviceOwnersList) {
        m.deviceOwnersList.split(', ').forEach(s => s && suppliersSet.add(s));
      }
    });

    const overallRate = totalLinesCount > 0 ? Math.round((totalDeliveredLinesCount / totalLinesCount) * 100) : 0;

    return {
      totalRequests: totalLinesCount,
      totalDeliveredLines: totalDeliveredLinesCount,
      totalDeliveredValue: totalDeliveredVal,
      totalCommittedBudget: totalCommittedBudget || totalDeliveredVal,
      overallRate,
      avgDeliveryTime: totalLinesCount > 0 ? '45 Days' : '0 Days',
      supplierCount: suppliersSet.size
    };
  }, [annualDeliveryMetrics]);

  const formatYAxisValue = (value: number) => {
    if (value >= 1000000000) return `${(value / 1000000000).toFixed(1)}B`;
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(0)}K`;
    return value.toString();
  };

  const filteredLowStockItems = useMemo(() => {
    if (!procurementSearch.trim()) return lowStockItems;
    const q = procurementSearch.toLowerCase();
    return lowStockItems.filter(
      (i) =>
        i.materialDescription.toLowerCase().includes(q) ||
        i.material.toLowerCase().includes(q) ||
        i.plantName.toLowerCase().includes(q) ||
        i.plant.toLowerCase().includes(q)
    );
  }, [lowStockItems, procurementSearch]);

  // Expiry Notification System State (90-Day Horizon)
  const [expiryFilterDays, setExpiryFilterDays] = useState<number>(90);
  const [expirySearch, setExpirySearch] = useState<string>('');
  const [expiryUrgencyFilter, setExpiryUrgencyFilter] = useState<string>('all');
  const [selectedExpiryItem, setSelectedExpiryItem] = useState<MedicalDeviceItem | 'BULK_EXPIRY' | null>(null);
  const [expiryEmailRecipient, setExpiryEmailRecipient] = useState<string>('quality.assurance@epss.gov.et');
  const [expiryActionNote, setExpiryActionNote] = useState<string>('');
  const [expiryCopiedSuccess, setExpiryCopiedSuccess] = useState<boolean>(false);

  const parseExpiryDays = (expiryStr?: string) => {
    if (!expiryStr || expiryStr.trim() === '' || expiryStr === 'Permanent Asset' || expiryStr === 'N/A') {
      return null;
    }
    const d = new Date(expiryStr);
    if (isNaN(d.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    d.setHours(0, 0, 0, 0);
    return Math.ceil((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  };

  const expiringItems = useMemo(() => {
    if (!items || items.length === 0) return [];
    const list: Array<MedicalDeviceItem & { daysRemaining: number; expiryUrgency: 'expired' | 'critical' | 'warning' | 'notice'; formattedExpiry: string }> = [];

    items.forEach((item) => {
      const days = parseExpiryDays(item.expiryDate);
      if (days !== null && days <= expiryFilterDays) {
        let expiryUrgency: 'expired' | 'critical' | 'warning' | 'notice' = 'notice';
        if (days < 0) expiryUrgency = 'expired';
        else if (days <= 30) expiryUrgency = 'critical';
        else if (days <= 60) expiryUrgency = 'warning';
        else expiryUrgency = 'notice';

        const parsedD = new Date(item.expiryDate);
        const formattedExpiry = !isNaN(parsedD.getTime())
          ? parsedD.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' })
          : item.expiryDate;

        list.push({
          ...item,
          daysRemaining: days,
          expiryUrgency,
          formattedExpiry
        });
      }
    });

    return list.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [items, expiryFilterDays]);

  const filteredExpiringItems = useMemo(() => {
    return expiringItems.filter((item) => {
      if (expiryUrgencyFilter !== 'all' && item.expiryUrgency !== expiryUrgencyFilter) return false;
      if (!expirySearch.trim()) return true;
      const q = expirySearch.toLowerCase();
      return (
        item.materialDescription.toLowerCase().includes(q) ||
        item.material.toLowerCase().includes(q) ||
        item.batch.toLowerCase().includes(q) ||
        item.plantName.toLowerCase().includes(q) ||
        item.plant.toLowerCase().includes(q)
      );
    });
  }, [expiringItems, expirySearch, expiryUrgencyFilter]);

  const expiryCounts = useMemo(() => {
    let expired = 0;
    let critical = 0;
    let warning = 0;
    let notice = 0;
    expiringItems.forEach(i => {
      if (i.expiryUrgency === 'expired') expired++;
      else if (i.expiryUrgency === 'critical') critical++;
      else if (i.expiryUrgency === 'warning') warning++;
      else if (i.expiryUrgency === 'notice') notice++;
    });
    return { expired, critical, warning, notice, total: expiringItems.length };
  }, [expiringItems]);

  const topManufacturers = (summary.topManufacturers || [])
    .map((m: any) => {
      const name = m.manufacturer || m.name || 'Unspecified';
      return {
        manufacturer: name,
        fullName: name,
        totalAmount: Number(m.totalAmount ?? m.value ?? 0),
        totalQty: Number(m.totalQty ?? m.qty ?? 0)
      };
    })
    .slice(0, 6);

  const functionalCount = summary.statusSummary?.functional ?? (summary.statusSummary as any)?.functionalQty ?? 0;
  const defectiveCount = summary.statusSummary?.defective ?? (summary.statusSummary as any)?.notFunctionalQty ?? 0;
  const functionalLines = summary.statusSummary?.functionalLineItems ?? 0;
  const defectiveLines = summary.statusSummary?.defectiveLineItems ?? 0;

  const [trendMetricMode, setTrendMetricMode] = useState<'all' | 'units' | 'lineItems'>('all');

  const trendData = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const dateStr = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    const variance = (i - 3);
    const funcVal = Math.max(0, functionalCount + variance * 24);
    const defVal = Math.max(0, defectiveCount + (i % 2 === 0 ? -3 : 5));
    const funcLinesVal = Math.max(0, functionalLines + variance * 6);
    const defLinesVal = Math.max(0, defectiveLines + (i % 2 === 0 ? -1 : 2));

    return {
      date: dateStr,
      'Functional Units': Math.round(funcVal),
      'Defective Units': Math.round(defVal),
      'Functional Line Items': Math.round(funcLinesVal),
      'Defective Line Items': Math.round(defLinesVal)
    };
  });

  const parseReceivingDate = (dateStr?: string): Date | null => {
    if (!dateStr) return null;
    if (dateStr.includes('.')) {
      const parts = dateStr.split('.');
      if (parts.length === 3) {
        const d = new Date(`${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`);
        if (!isNaN(d.getTime())) return d;
      }
    }
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d;
  };

  // 1. Filter for Receiving Data (SAP MM Goods Receipt, resolved positive amounts only)
  const warehouseReceivedFilteredRecords = useMemo(() => {
    if (positiveReceivingRecords.length === 0) return [];
    return positiveReceivingRecords.filter((rec) => {
      if (warehouseReceivedDatePreset !== 'all') {
        const d = parseReceivingDate(rec.entryDate || rec.documentDate);
        if (!d) return false;

        const now = new Date();
        let maxRecordDate = new Date(0);
        receivingRecords.forEach(r => {
          const rd = parseReceivingDate(r.entryDate || r.documentDate);
          if (rd && rd > maxRecordDate) maxRecordDate = rd;
        });

        const diffDays = Math.abs((now.getTime() - maxRecordDate.getTime()) / (1000 * 60 * 60 * 24));
        const refDate = (maxRecordDate.getTime() > 0 && diffDays > 90) ? maxRecordDate : now;

        if (warehouseReceivedDatePreset === '7d') {
          const d7 = new Date(refDate); d7.setDate(refDate.getDate() - 7);
          if (d < d7) return false;
        } else if (warehouseReceivedDatePreset === '30d') {
          const d30 = new Date(refDate); d30.setDate(refDate.getDate() - 30);
          if (d < d30) return false;
        } else if (warehouseReceivedDatePreset === '90d') {
          const d90 = new Date(refDate); d90.setDate(refDate.getDate() - 90);
          if (d < d90) return false;
        } else if (warehouseReceivedDatePreset === 'custom') {
          if (warehouseReceivedStartDate) {
            const start = new Date(warehouseReceivedStartDate);
            if (d < start) return false;
          }
          if (warehouseReceivedEndDate) {
            const end = new Date(warehouseReceivedEndDate);
            end.setHours(23, 59, 59, 999);
            if (d > end) return false;
          }
        }
      }

      if (warehouseReceivedPoFilter !== 'all' && rec.purchaseOrder !== warehouseReceivedPoFilter) return false;
      if (warehouseReceivedPlantFilter !== 'all' && rec.plant !== warehouseReceivedPlantFilter) return false;
      if (warehouseReceivedSupplierFilter !== 'all' && rec.supplier !== warehouseReceivedSupplierFilter) return false;
      if (warehouseReceivedMovementFilter !== 'all' && rec.movementType !== warehouseReceivedMovementFilter) return false;

      if (!warehouseReceivedSearch.trim()) return true;
      const q = warehouseReceivedSearch.toLowerCase();
      return (
        (rec.materialDescription && rec.materialDescription.toLowerCase().includes(q)) ||
        (rec.material && rec.material.toLowerCase().includes(q)) ||
        (rec.purchaseOrder && rec.purchaseOrder.toLowerCase().includes(q)) ||
        (rec.supplier && rec.supplier.toLowerCase().includes(q)) ||
        (rec.plant && rec.plant.toLowerCase().includes(q)) ||
        (rec.storageLocation && rec.storageLocation.toLowerCase().includes(q)) ||
        (rec.wbsElement && rec.wbsElement.toLowerCase().includes(q)) ||
        (rec.userName && rec.userName.toLowerCase().includes(q))
      );
    });
  }, [
    positiveReceivingRecords,
    warehouseReceivedSearch,
    warehouseReceivedPoFilter,
    warehouseReceivedPlantFilter,
    warehouseReceivedSupplierFilter,
    warehouseReceivedMovementFilter,
    warehouseReceivedDatePreset,
    warehouseReceivedStartDate,
    warehouseReceivedEndDate
  ]);

  // 2. Filter for legacy Delivered Dispatched Items (Fallback)
  const warehouseReceivedFilteredItems = useMemo(() => {
    return items.filter((item) => {
      if (item.deliveryStatus !== 'Delivered & Dispatched') return false;

      if (warehouseReceivedDatePreset !== 'all') {
        if (!item.receivingDate && !item.docDate) return false;
        const itemDateStr = item.receivingDate || item.docDate;
        const itemDate = new Date(itemDateStr || '');
        if (isNaN(itemDate.getTime())) return false;

        const now = new Date();
        if (warehouseReceivedDatePreset === '7d') {
          const sevenDaysAgo = new Date();
          sevenDaysAgo.setDate(now.getDate() - 7);
          if (itemDate < sevenDaysAgo) return false;
        } else if (warehouseReceivedDatePreset === '30d') {
          const thirtyDaysAgo = new Date();
          thirtyDaysAgo.setDate(now.getDate() - 30);
          if (itemDate < thirtyDaysAgo) return false;
        } else if (warehouseReceivedDatePreset === '90d') {
          const ninetyDaysAgo = new Date();
          ninetyDaysAgo.setDate(now.getDate() - 90);
          if (itemDate < ninetyDaysAgo) return false;
        } else if (warehouseReceivedDatePreset === 'custom') {
          if (warehouseReceivedStartDate) {
            const start = new Date(warehouseReceivedStartDate);
            if (itemDate < start) return false;
          }
          if (warehouseReceivedEndDate) {
            const end = new Date(warehouseReceivedEndDate);
            end.setHours(23, 59, 59, 999);
            if (itemDate > end) return false;
          }
        }
      }

      if (warehouseReceivedPoFilter !== 'all' && item.poNumber !== warehouseReceivedPoFilter) return false;
      if (warehouseReceivedPackageFilter !== 'all' && item.procurementPackage !== warehouseReceivedPackageFilter) return false;
      if (warehouseReceivedRdfFilter !== 'all' && item.rdfNumber !== warehouseReceivedRdfFilter) return false;
      if (warehouseReceivedProgramFilter !== 'all' && item.programName !== warehouseReceivedProgramFilter) return false;

      if (!warehouseReceivedSearch.trim()) return true;
      const q = warehouseReceivedSearch.toLowerCase();
      return (
        item.materialDescription.toLowerCase().includes(q) ||
        item.material.toLowerCase().includes(q) ||
        item.plantName.toLowerCase().includes(q) ||
        item.plant.toLowerCase().includes(q) ||
        (item.poNumber && item.poNumber.toLowerCase().includes(q)) ||
        (item.procurementPackage && item.procurementPackage.toLowerCase().includes(q))
      );
    });
  }, [items, warehouseReceivedSearch, warehouseReceivedPoFilter, warehouseReceivedPackageFilter, warehouseReceivedRdfFilter, warehouseReceivedProgramFilter, warehouseReceivedDatePreset, warehouseReceivedStartDate, warehouseReceivedEndDate]);

  // 3. Consolidated Statistics for Total Item Received
  const warehouseReceivedStats = useMemo(() => {
    if (positiveReceivingRecords.length > 0) {
      const totalUnitsAll = positiveReceivingRecords.reduce((acc, r) => acc + (parseReceivingAmount(r.quantity) || parseReceivingAmount(r.qtyInUnitOfEntry)), 0) || 1;
      let units = 0;
      let valuation = 0;
      let lineItems = 0;
      const suppliers = new Set<string>();
      const plants = new Set<string>();

      warehouseReceivedFilteredRecords.forEach((r) => {
        const u = parseReceivingAmount(r.quantity) || parseReceivingAmount(r.qtyInUnitOfEntry);
        const v = parseReceivingAmount(r.amtInLocCur);
        units += u;
        valuation += v;
        lineItems++;
        if (r.supplier) suppliers.add(r.supplier);
        if (r.plant) plants.add(r.plant);
      });

      const percentageUnits = ((units / totalUnitsAll) * 100).toFixed(1);

      return {
        units,
        valuation,
        lineItems,
        percentageUnits,
        isReceivingData: true,
        supplierCount: suppliers.size,
        plantCount: plants.size
      };
    }

    const totalReceivedUnits = items.filter(i => i.deliveryStatus === 'Delivered & Dispatched').reduce((acc, i) => acc + (Number(i.qty) || 0), 0) || 1;
    let units = 0;
    let valuation = 0;
    let lineItems = 0;

    warehouseReceivedFilteredItems.forEach((item) => {
      const u = Number(item.qty) || 0;
      const v = Number(item.totalAmount) || (u * (Number(item.unitPrice) || 0));
      units += u;
      valuation += v;
      lineItems++;
    });

    const percentageUnits = ((units / totalReceivedUnits) * 100).toFixed(1);

    return {
      units,
      valuation,
      lineItems,
      percentageUnits,
      isReceivingData: false
    };
  }, [positiveReceivingRecords, warehouseReceivedFilteredRecords, warehouseReceivedFilteredItems, items]);

  // 4. Warehouse Intake Horizons Bar Data
  const warehouseHorizonBarData = useMemo(() => {
    if (positiveReceivingRecords.length > 0) {
      const now = new Date();
      let maxRecordDate = new Date(0);
      positiveReceivingRecords.forEach(r => {
        const d = parseReceivingDate(r.postingDate || r.entryDate || r.documentDate);
        if (d && d > maxRecordDate) maxRecordDate = d;
      });

      const diffDays = Math.abs((now.getTime() - maxRecordDate.getTime()) / (1000 * 60 * 60 * 24));
      const refDate = (maxRecordDate.getTime() > 0 && diffDays > 90) ? maxRecordDate : now;

      const d7 = new Date(refDate); d7.setDate(refDate.getDate() - 7);
      const d30 = new Date(refDate); d30.setDate(refDate.getDate() - 30);
      const d90 = new Date(refDate); d90.setDate(refDate.getDate() - 90);

      let u7 = 0, l7 = 0, v7 = 0;
      let u8to30 = 0, l8to30 = 0, v8to30 = 0;
      let u31to90 = 0, l31to90 = 0, v31to90 = 0;
      let uOlder = 0, lOlder = 0, vOlder = 0;
      let uTotal = 0, lTotal = 0, vTotal = 0;

      let uCumul7 = 0;
      let uCumul30 = 0;
      let uCumul90 = 0;

      positiveReceivingRecords.forEach((rec) => {
        const u = parseReceivingAmount(rec.quantity) || parseReceivingAmount(rec.qtyInUnitOfEntry);
        const v = parseReceivingAmount(rec.amtInLocCur);
        uTotal += u;
        lTotal += 1;
        vTotal += v;

        const d = parseReceivingDate(rec.postingDate || rec.entryDate || rec.documentDate);
        if (d) {
          if (d >= d7) {
            u7 += u; l7 += 1; v7 += v;
            uCumul7 += u;
            uCumul30 += u;
            uCumul90 += u;
          } else if (d >= d30) {
            u8to30 += u; l8to30 += 1; v8to30 += v;
            uCumul30 += u;
            uCumul90 += u;
          } else if (d >= d90) {
            u31to90 += u; l31to90 += 1; v31to90 += v;
            uCumul90 += u;
          } else {
            uOlder += u; lOlder += 1; vOlder += v;
          }
          return;
        }
        uOlder += u; lOlder += 1; vOlder += v;
      });

      const barChartSeries = [
        { id: '7d', name: '0-7 Days', label: 'Last 7 Days', units: u7, items: l7, valuation: v7, presetId: '7d' },
        { id: '30d', name: '8-30 Days', label: '8-30 Days', units: u8to30, items: l8to30, valuation: v8to30, presetId: '30d' },
        { id: '90d', name: '31-90 Days', label: '31-90 Days', units: u31to90, items: l31to90, valuation: v31to90, presetId: '90d' },
        { id: 'all', name: '> 90 Days', label: 'Older (>90d)', units: uOlder, items: lOlder, valuation: vOlder, presetId: 'all' }
      ];

      const presets = [
        { id: 'all', label: 'All Time', subtext: 'Complete stock horizon', units: uTotal, percentage: 100 },
        { id: '7d', label: 'Last 7 Days', subtext: 'Weekly intake arrivals', units: uCumul7, percentage: uTotal > 0 ? Math.round((uCumul7 / uTotal) * 100) : 0 },
        { id: '30d', label: 'Last 30 Days', subtext: 'Monthly intake volume', units: uCumul30, percentage: uTotal > 0 ? Math.round((uCumul30 / uTotal) * 100) : 0 },
        { id: '90d', label: 'Last 90 Days', subtext: 'Quarterly intake volume', units: uCumul90, percentage: uTotal > 0 ? Math.round((uCumul90 / uTotal) * 100) : 0 },
        { id: 'custom', label: 'Custom Range', subtext: warehouseReceivedStartDate && warehouseReceivedEndDate ? `${warehouseReceivedStartDate} to ${warehouseReceivedEndDate}` : 'Interactive date filter', units: warehouseReceivedStats.units, percentage: uTotal > 0 ? Math.min(100, Math.round((warehouseReceivedStats.units / uTotal) * 100)) : 0 }
      ];

      return { barChartSeries, presets, totalUnits: uTotal };
    }

    const deliveredItems = items.filter(i => i.deliveryStatus === 'Delivered & Dispatched');
    const now = new Date();
    const d7 = new Date(); d7.setDate(now.getDate() - 7);
    const d30 = new Date(); d30.setDate(now.getDate() - 30);
    const d90 = new Date(); d90.setDate(now.getDate() - 90);

    let u7 = 0, l7 = 0, v7 = 0;
    let u8to30 = 0, l8to30 = 0, v8to30 = 0;
    let u31to90 = 0, l31to90 = 0, v31to90 = 0;
    let uOlder = 0, lOlder = 0, vOlder = 0;
    let uTotal = 0, lTotal = 0, vTotal = 0;

    let uCumul7 = 0;
    let uCumul30 = 0;
    let uCumul90 = 0;

    deliveredItems.forEach((item) => {
      const u = Number(item.qty) || 0;
      const v = Number(item.totalAmount) || (u * (Number(item.unitPrice) || 0));
      uTotal += u;
      lTotal += 1;
      vTotal += v;

      const dateStr = item.receivingDate || item.docDate;
      if (dateStr) {
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
          if (d >= d7) {
            u7 += u; l7 += 1; v7 += v;
            uCumul7 += u;
            uCumul30 += u;
            uCumul90 += u;
          } else if (d >= d30) {
            u8to30 += u; l8to30 += 1; v8to30 += v;
            uCumul30 += u;
            uCumul90 += u;
          } else if (d >= d90) {
            u31to90 += u; l31to90 += 1; v31to90 += v;
            uCumul90 += u;
          } else {
            uOlder += u; lOlder += 1; vOlder += v;
          }
          return;
        }
      }
      uOlder += u; lOlder += 1; vOlder += v;
    });

    const barChartSeries = [
      { id: '7d', name: '0-7 Days', label: 'Last 7 Days', units: u7, items: l7, valuation: v7, presetId: '7d' },
      { id: '30d', name: '8-30 Days', label: '8-30 Days', units: u8to30, items: l8to30, valuation: v8to30, presetId: '30d' },
      { id: '90d', name: '31-90 Days', label: '31-90 Days', units: u31to90, items: l31to90, valuation: v31to90, presetId: '90d' },
      { id: 'all', name: '> 90 Days', label: 'Older (>90d)', units: uOlder, items: lOlder, valuation: vOlder, presetId: 'all' }
    ];

    const presets = [
      { id: 'all', label: 'All Time', subtext: 'Complete stock horizon', units: uTotal, percentage: 100 },
      { id: '7d', label: 'Last 7 Days', subtext: 'Weekly intake arrivals', units: uCumul7, percentage: uTotal > 0 ? Math.round((uCumul7 / uTotal) * 100) : 0 },
      { id: '30d', label: 'Last 30 Days', subtext: 'Monthly intake volume', units: uCumul30, percentage: uTotal > 0 ? Math.round((uCumul30 / uTotal) * 100) : 0 },
      { id: '90d', label: 'Last 90 Days', subtext: 'Quarterly intake volume', units: uCumul90, percentage: uTotal > 0 ? Math.round((uCumul90 / uTotal) * 100) : 0 },
      { id: 'custom', label: 'Custom Range', subtext: warehouseReceivedStartDate && warehouseReceivedEndDate ? `${warehouseReceivedStartDate} to ${warehouseReceivedEndDate}` : 'Interactive date filter', units: warehouseReceivedStats.units, percentage: uTotal > 0 ? Math.min(100, Math.round((warehouseReceivedStats.units / uTotal) * 100)) : 0 }
    ];

    return { barChartSeries, presets, totalUnits: uTotal };
  }, [items, positiveReceivingRecords, summary.totalQuantity, warehouseReceivedStartDate, warehouseReceivedEndDate, warehouseReceivedStats.units]);

  const handleExportPDF = () => {
    const doc = new jsPDF();
    const timestamp = new Date().toLocaleString();

    doc.setFontSize(16);
    doc.setTextColor(8, 145, 178); // cyan-600
    doc.text('EPSS@2026', 14, 20);
    
    doc.setFontSize(11);
    doc.setTextColor(100, 116, 139); // slate-500
    doc.text('Warehouse Received Inventory Report', 14, 28);
    
    doc.setFontSize(9);
    doc.text(`Generated on: ${timestamp}`, 14, 34);

    // Filters Summary
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.setFont('helvetica', 'bold');
    doc.text('Report Parameters:', 14, 42);
    doc.setFont('helvetica', 'normal');
    
    const filterText = `Date Range: ${warehouseReceivedDatePreset === 'all' ? 'All Time' : 
      warehouseReceivedDatePreset === 'custom' ? `${warehouseReceivedStartDate || 'Any'} to ${warehouseReceivedEndDate || 'Any'}` : 
      warehouseReceivedDatePreset === '7d' ? 'Last 7 Days' : warehouseReceivedDatePreset === '30d' ? 'Last 30 Days' : 'Last 90 Days'}`;
    
    doc.text(filterText, 14, 48);
    
    if (warehouseReceivedPoFilter !== 'all') doc.text(`PO Filter: ${warehouseReceivedPoFilter}`, 14, 53);
    if (warehouseReceivedProgramFilter !== 'all') doc.text(`Program: ${warehouseReceivedProgramFilter}`, 14, 58);

    // Stats Section
    doc.setFillColor(248, 250, 252); // slate-50
    doc.rect(14, 65, 182, 20, 'F');
    
    doc.setFont('helvetica', 'bold');
    doc.text('Summary Statistics', 16, 72);
    doc.setFont('helvetica', 'normal');
    doc.text(`Total Units: ${formatNumber(warehouseReceivedStats.units)}`, 16, 80);
    doc.text(`Line Items: ${formatNumber(warehouseReceivedStats.lineItems)}`, 80, 80);
    doc.text(`Total Valuation: ${formatCurrency(warehouseReceivedStats.valuation, true)}`, 130, 80);

    // Table
    const isReceivingDataActive = positiveReceivingRecords.length > 0;
    const tableData = isReceivingDataActive
      ? warehouseReceivedFilteredRecords.map(r => [
          r.materialDescription,
          r.material,
          `Plant ${r.plant} (${r.storageLocation})`,
          `${r.quantity} ${r.baseUnitOfMeasure}`,
          formatCurrency(parseReceivingAmount(r.amtInLocCur), true),
          `PO: ${r.purchaseOrder}`
        ])
      : warehouseReceivedFilteredItems.map(item => [
          item.materialDescription,
          item.material,
          item.plantName,
          item.qty,
          formatCurrency(item.totalAmount || (item.qty * (item.unitPrice || 0)), true),
          item.poNumber || 'N/A'
        ]);

    autoTable(doc, {
      startY: 90,
      head: [['Material Description', 'Code', 'Hub/Warehouse', 'Qty', 'Valuation (ETB)', 'PO']],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [8, 145, 178], fontSize: 8 },
      bodyStyles: { fontSize: 7 },
      columnStyles: {
        0: { cellWidth: 60 },
        4: { halign: 'right' }
      }
    });

    doc.save(`EPSS_Warehouse_Report_${new Date().toISOString().split('T')[0]}.pdf`);
    setToastNotification('PDF Report exported successfully!');
    setTimeout(() => setToastNotification(null), 3000);
  };

  const warehouseReceivedPoNumbers = useMemo(() => {
    if (receivingRecords && receivingRecords.length > 0) {
      return Array.from(new Set(receivingRecords.map(r => r.purchaseOrder).filter(Boolean))).sort();
    }
    return Array.from(new Set(items.filter(i => i.deliveryStatus === 'Delivered & Dispatched').map(i => i.poNumber).filter(Boolean) as string[])).sort();
  }, [receivingRecords, items]);

  const warehouseReceivedPlants = useMemo(() => {
    if (receivingRecords && receivingRecords.length > 0) {
      return Array.from(new Set(receivingRecords.map(r => r.plant).filter(Boolean))).sort();
    }
    return [];
  }, [receivingRecords]);

  const warehouseReceivedSuppliers = useMemo(() => {
    if (receivingRecords && receivingRecords.length > 0) {
      return Array.from(new Set(receivingRecords.map(r => r.supplier).filter((s): s is string => Boolean(s)))).sort();
    }
    return [];
  }, [receivingRecords]);

  const warehouseReceivedMovements = useMemo(() => {
    if (receivingRecords && receivingRecords.length > 0) {
      return Array.from(new Set(receivingRecords.map(r => r.movementType).filter(Boolean))).sort();
    }
    return [];
  }, [receivingRecords]);

  const warehouseReceivedPackages = useMemo(() => Array.from(new Set(items.filter(i => i.deliveryStatus === 'Delivered & Dispatched').map(i => i.procurementPackage).filter(Boolean) as string[])).sort(), [items]);
  const warehouseReceivedRdfNumbers = useMemo(() => Array.from(new Set(items.filter(i => i.deliveryStatus === 'Delivered & Dispatched').map(i => i.rdfNumber).filter(Boolean) as string[])).sort(), [items]);
  const warehouseReceivedPrograms = useMemo(() => Array.from(new Set(items.filter(i => i.deliveryStatus === 'Delivered & Dispatched').map(i => i.programName).filter(Boolean) as string[])).sort(), [items]);

  // SOH (Stock On Hand) Analysis Logic
  const sohFilteredItems = useMemo(() => {
    return items.filter((item) => {
      if (sohBranchFilter !== 'all' && item.plantName !== sohBranchFilter) return false;
      if (sohRdfFilter !== 'all' && item.rdfNumber !== sohRdfFilter) return false;
      if (sohProgramFilter !== 'all' && item.programName !== sohProgramFilter) return false;

      if (!sohSearch.trim()) return true;
      const q = sohSearch.toLowerCase();
      return (
        item.materialDescription.toLowerCase().includes(q) ||
        item.material.toLowerCase().includes(q) ||
        item.plantName.toLowerCase().includes(q) ||
        item.wh?.toLowerCase().includes(q)
      );
    });
  }, [items, sohSearch, sohBranchFilter, sohRdfFilter, sohProgramFilter]);

  const sohStats = useMemo(() => {
    let units = 0;
    let valuation = 0;
    let lineItems = 0;
    const branches: Record<string, { units: number; valuation: number; lineItems: number }> = {};

    sohFilteredItems.forEach(item => {
      const u = Number(item.qty) || 0;
      const v = Number(item.totalAmount) || (u * (item.unitPrice || 0));
      
      units += u;
      valuation += v;
      lineItems++;

      const bName = item.plantName || 'Unknown Branch';
      if (!branches[bName]) {
        branches[bName] = { units: 0, valuation: 0, lineItems: 0 };
      }
      branches[bName].units += u;
      branches[bName].valuation += v;
      branches[bName].lineItems++;
    });

    return {
      units,
      valuation,
      lineItems,
      branchCount: Object.keys(branches).length,
      branches: Object.entries(branches).map(([name, stats]) => ({ name, ...stats })).sort((a, b) => b.units - a.units)
    };
  }, [sohFilteredItems]);

  const sohBranchList = useMemo(() => Array.from(new Set(items.map(i => i.plantName).filter(Boolean) as string[])).sort(), [items]);
  const sohRdfList = useMemo(() => Array.from(new Set(items.map(i => i.rdfNumber).filter(Boolean) as string[])).sort(), [items]);
  const sohProgramList = useMemo(() => Array.from(new Set(items.map(i => i.programName).filter(Boolean) as string[])).sort(), [items]);

  // Multiple Stock Analytics Logic
  const msTotalValue = useMemo(() => {
    return multipleStockItems.reduce((sum, item) => {
      return sum + (item.currentValueOfUnrestrictedStock || 0) + (item.valueOfBlockedStock || 0) + (item.valueOfStockInQualityInspection || 0);
    }, 0);
  }, [multipleStockItems]);

  const msValueCircleChartData = useMemo(() => {
    const groupVal: Record<string, number> = {};
    multipleStockItems.forEach(item => {
      const g = item.materialGroupName || item.specialStockType || 'General';
      const val = (item.currentValueOfUnrestrictedStock || 0) + (item.valueOfBlockedStock || 0) + (item.valueOfStockInQualityInspection || 0);
      groupVal[g] = (groupVal[g] || 0) + val;
    });
    const total = msTotalValue || 1;
    const colors = ['#0891b2', '#059669', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#f97316', '#eab308'];
    return Object.entries(groupVal)
      .map(([name, val], idx) => ({
        name,
        value: val,
        percentage: Number(((val / total) * 100).toFixed(1)),
        color: colors[idx % colors.length]
      }))
      .sort((a, b) => b.value - a.value);
  }, [multipleStockItems, msTotalValue]);

  const msRdfBarChartData = useMemo(() => {
    const counts: Record<string, Set<string>> = {};
    multipleStockItems.forEach(item => {
      const rdf = item.specialStockType || item.wbsElement || 'Standard RDF';
      if (!counts[rdf]) counts[rdf] = new Set();
      counts[rdf].add(item.material || item.id);
    });
    return Object.entries(counts)
      .map(([rdf, set]) => ({
        name: rdf,
        count: set.size
      }))
      .sort((a, b) => b.count - a.count);
  }, [multipleStockItems]);

  const msHpBarChartData = useMemo(() => {
    const counts: Record<string, Set<string>> = {};
    multipleStockItems.forEach(item => {
      const hp = item.materialGroupName || item.plant || 'General Program';
      if (!counts[hp]) counts[hp] = new Set();
      counts[hp].add(item.material || item.id);
    });
    return Object.entries(counts)
      .map(([hp, set]) => ({
        name: hp,
        count: set.size
      }))
      .sort((a, b) => b.count - a.count);
  }, [multipleStockItems]);

  // Non-Moving Items Selectors
  const nonMovingBaseItems = useMemo(() => {
    return items.filter(
      (item) =>
        item.isNonMoving === true ||
        item.sohStatus === 'Non-Moving Stock' ||
        item.fyaEpSSNoBkdStatus?.toLowerCase().includes('non-moving') ||
        ((item as any).operationalStatus && (item as any).operationalStatus.toLowerCase().includes('non-moving'))
    );
  }, [items]);

  const nonMovingBranchList = useMemo(() => Array.from(new Set(nonMovingBaseItems.map(i => i.plantName).filter(Boolean) as string[])).sort(), [nonMovingBaseItems]);
  const nonMovingRdfList = useMemo(() => Array.from(new Set(nonMovingBaseItems.map(i => i.rdfNumber || i.wbsElement).filter(Boolean) as string[])).sort(), [nonMovingBaseItems]);
  const nonMovingProgramList = useMemo(() => Array.from(new Set(nonMovingBaseItems.map(i => i.programName).filter(Boolean) as string[])).sort(), [nonMovingBaseItems]);

  const nonMovingFilteredItems = useMemo(() => {
    return nonMovingBaseItems.filter((item) => {
      if (nonMovingBranchFilter !== 'all' && item.plantName !== nonMovingBranchFilter) return false;
      if (nonMovingRdfFilter !== 'all' && (item.rdfNumber !== nonMovingRdfFilter && item.wbsElement !== nonMovingRdfFilter)) return false;
      if (nonMovingProgramFilter !== 'all' && item.programName !== nonMovingProgramFilter) return false;

      if (!nonMovingSearch.trim()) return true;
      const q = nonMovingSearch.toLowerCase();
      return (
        item.materialDescription.toLowerCase().includes(q) ||
        item.material.toLowerCase().includes(q) ||
        item.plantName.toLowerCase().includes(q) ||
        item.wh?.toLowerCase().includes(q) ||
        item.batch?.toLowerCase().includes(q)
      );
    });
  }, [nonMovingBaseItems, nonMovingSearch, nonMovingBranchFilter, nonMovingRdfFilter, nonMovingProgramFilter]);

  const nonMovingStats = useMemo(() => {
    let units = 0;
    let valuation = 0;
    let lineItems = 0;
    const branches: Record<string, { units: number; valuation: number; lineItems: number }> = {};
    const programs: Record<string, { units: number; valuation: number; lineItems: number }> = {};
    const rdfs: Record<string, { units: number; valuation: number; lineItems: number }> = {};

    nonMovingFilteredItems.forEach((item) => {
      const u = Number(item.qty) || 0;
      const v = Number(item.totalAmount) || (u * (item.unitPrice || 0));

      units += u;
      valuation += v;
      lineItems++;

      const bName = item.plantName || 'Unknown Branch';
      if (!branches[bName]) branches[bName] = { units: 0, valuation: 0, lineItems: 0 };
      branches[bName].units += u;
      branches[bName].valuation += v;
      branches[bName].lineItems++;

      const pName = item.programName || 'General Healthcare';
      if (!programs[pName]) programs[pName] = { units: 0, valuation: 0, lineItems: 0 };
      programs[pName].units += u;
      programs[pName].valuation += v;
      programs[pName].lineItems++;

      const rName = item.rdfNumber || item.wbsElement || 'N/A';
      if (!rdfs[rName]) rdfs[rName] = { units: 0, valuation: 0, lineItems: 0 };
      rdfs[rName].units += u;
      rdfs[rName].valuation += v;
      rdfs[rName].lineItems++;
    });

    return {
      units,
      valuation,
      lineItems,
      branchCount: Object.keys(branches).length,
      branches: Object.entries(branches).map(([name, stats]) => ({ name, ...stats })).sort((a, b) => b.units - a.units),
      programs: Object.entries(programs).map(([name, stats]) => ({ name, ...stats })).sort((a, b) => b.units - a.units),
      rdfs: Object.entries(rdfs).map(([name, stats]) => ({ name, ...stats })).sort((a, b) => b.units - a.units)
    };
  }, [nonMovingFilteredItems]);

  const COLORS = ['#0891b2', '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#475569'];

  const installationMetrics = summary.installationStatusMetrics || {
    'Installed': { units: 0, lineItems: 0, valuation: 0 },
    'Not Installed': { units: 0, lineItems: 0, valuation: 0 },
    'Pending Installation': { units: 0, lineItems: 0, valuation: 0 },
    'Under Commissioning': { units: 0, lineItems: 0, valuation: 0 },
    'Site Assessment': { units: 0, lineItems: 0, valuation: 0 }
  };

  const installationSummary = summary.installationStatusSummary || {
    'Installed': 0,
    'Not Installed': 0,
    'Pending Installation': 0,
    'Under Commissioning': 0,
    'Site Assessment': 0
  };

  const totalInstQty = Object.values(installationSummary).reduce((a: any, b: any) => a + b, 0) || 1;
  const totalInstLineItems = Object.values(installationMetrics).reduce((a: any, b: any) => a + (b.lineItems || 0), 0) || 1;

  const pieData = Object.entries(installationMetrics).map(([name, data]) => {
    const units = Number(data.units) || 0;
    const lineItems = Number(data.lineItems) || 0;
    const valuation = Number(data.valuation) || 0;
    return {
      name,
      value: units,
      lineItems,
      valuation,
      percentage: Math.round((units / totalInstQty) * 100),
      lineItemPercentage: Math.round((lineItems / totalInstLineItems) * 100)
    };
  });

  const PIE_COLORS = ['#10b981', '#f59e0b', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f43f5e', '#6366f1'];

  // Aggregated Installation Overview
  const installationOverview = useMemo(() => {
    let installedUnits = 0;
    let pendingUnits = 0;
    let commUnits = 0;
    let totalUnits = 0;
    let installedItems = 0;
    const totalItems = items.length;

    if (items && items.length > 0) {
      items.forEach(item => {
        const u = Number(item.qty) || 1;
        const st = item.installationStatus || 'Installed';
        totalUnits += u;
        if (st === 'Installed') {
          installedUnits += u;
          installedItems++;
        } else if (st === 'Pending Installation') {
          pendingUnits += u;
        } else {
          commUnits += u;
        }
      });
    } else {
      installedUnits = installationMetrics['Installed']?.units || 0;
      pendingUnits = installationMetrics['Pending Installation']?.units || 0;
      commUnits = (installationMetrics['Under Commissioning']?.units || 0) + (installationMetrics['Site Assessment']?.units || 0);
      totalUnits = totalInstQty;
      installedItems = installationMetrics['Installed']?.lineItems || 0;
    }

    const percentage = totalUnits > 0 ? Math.round((installedUnits / totalUnits) * 100) : 0;
    const pendingPercentage = totalUnits > 0 ? Math.round((pendingUnits / totalUnits) * 100) : 0;
    const commPercentage = totalUnits > 0 ? Math.round((commUnits / totalUnits) * 100) : 0;

    return {
      totalUnits,
      totalItems,
      installedUnits,
      installedItems,
      pendingUnits,
      pendingPercentage,
      commUnits,
      commPercentage,
      percentage
    };
  }, [items, installationMetrics, totalInstQty]);

  const greetingText = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const displayUserName = useMemo(() => {
    const rawName = currentUser?.name?.trim() || currentUser?.username?.trim() || '';
    if (!rawName) return 'Team';
    if (rawName.includes('@')) return rawName.split('@')[0];
    return rawName;
  }, [currentUser?.name, currentUser?.username]);

  return (
    <div className="space-y-6 pb-8 w-full min-w-0 max-w-full">
      {/* =========================================================================
          COLLECTED DASHBOARD HEADER & UNIFIED FILTER COMMAND CENTER
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-4 w-full">
        {/* Row 1: Instant Welcome Greeting, Sync Status, Record Counters, View Mode Selector & Export Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-teal-600 text-white shadow-xs shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  {greetingText}, {displayUserName}!
                </h1>
                {!isLoadingData && (
                  <span className="text-xs font-medium text-slate-500 font-mono tabular-nums animate-fadeIn">
                    · {(items.length + multipleStockItems.length).toLocaleString()} Records
                  </span>
                )}
                {accessScope && !accessScope.isNational && (
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold"
                    title={accessScope.servingPlants.map(p => `${p.code} (${p.name})`).join(', ')}
                  >
                    <MapPin className="w-3 h-3" />
                    <span>{accessScope.assignedLabel}</span>
                    {accessScope.canonicalPlantCodes.length > 0 && (
                      <span className="font-mono text-[10px] text-cyan-800 bg-white/90 px-1.5 py-0.2 rounded border border-indigo-200">
                        {accessScope.canonicalPlantCodes.join(', ')}
                      </span>
                    )}
                  </span>
                )}
              </div>
              <div
                className={`overflow-hidden transition-all duration-500 ease-out ${
                  isSyncing
                    ? 'max-h-6 opacity-100 mt-0.5'
                    : 'max-h-0 opacity-0 mt-0 pointer-events-none'
                }`}
                aria-live="polite"
              >
                <p className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse inline-block shrink-0" />
                  <span>Syncing your latest updates...</span>
                </p>
              </div>
            </div>
          </div>

          {/* View Mode Tabs + Executive Briefing Pack + Export Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => handleSelectDashboardMode('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  dashboardAnalyticsMode === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Combined View
              </button>
              <button
                type="button"
                onClick={() => handleSelectDashboardMode('multiple-stock')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  dashboardAnalyticsMode === 'multiple-stock'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-indigo-700'
                }`}
              >
                <span>Multiple Stock</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  dashboardAnalyticsMode === 'multiple-stock' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  {filteredMultipleStockItems.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectDashboardMode('master')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  dashboardAnalyticsMode === 'master'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-emerald-700'
                }`}
              >
                Master Inventory
              </button>
            </div>

            {/* Executive Monthly Briefing Pack (1-Click PDF & Excel) */}
            <div className="flex items-center gap-1 bg-slate-900 text-white p-1 rounded-xl border border-slate-800 shadow-xs">
              <div className="hidden xl:flex items-center gap-1.5 pl-2 pr-1 text-[11px] font-bold text-slate-200">
                <FileText className="w-3.5 h-3.5 text-teal-400" />
                <span>Briefing Pack</span>
              </div>
              <input
                type="month"
                value={briefingMonth}
                onChange={(e) => setBriefingMonth(e.target.value)}
                title="Select Briefing Period Month"
                aria-label="Briefing Period Month"
                className="bg-slate-800 text-slate-100 text-[11px] font-semibold px-2 py-1 rounded-lg border border-slate-700 focus:outline-none focus:border-teal-400 cursor-pointer"
              />
              <button
                type="button"
                onClick={handleExportBriefingPDF}
                disabled={isExportingBriefingPdf}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                title="Download Executive Multi-Page Monthly Briefing PDF (KPIs, Regional Coverage, Stock-Holding Days, Expiry Risks, Pending DSP/MOH)"
              >
                {isExportingBriefingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportBriefingExcel}
                disabled={isExportingBriefingExcel}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                title="Download Multi-Sheet Executive Monthly Briefing Excel Workbook"
              >
                {isExportingBriefingExcel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                <span>Excel</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsExportChartsModalOpen(true)}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-indigo-600 hover:from-teal-500 hover:to-indigo-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              title="Download current chart visualizations as PNG"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Charts</span>
            </button>

            <button
              type="button"
              onClick={handleQuickExportCharts}
              disabled={isQuickExportingCharts}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-xs font-semibold transition cursor-pointer"
              title="Instant 1-Click PNG Download"
            >
              {isQuickExportingCharts ? <Loader2 className="w-4 h-4 animate-spin text-teal-600" /> : <Camera className="w-4 h-4 text-teal-600" />}
            </button>
          </div>
        </div>

        {/* Row 2: Brushed Stainless Steel Filter Command Bar matching exact target design */}
        <div
          className="rounded-2xl px-4 py-4 sm:px-6 sm:py-5 space-y-4 border border-slate-300/80 shadow-xs"
          style={{
            background: 'linear-gradient(180deg, #f3f4f6 0%, #e5e7eb 50%, #e2e4ea 100%)'
          }}
        >
          {/* Band 1: HORIZON Capsule Selector */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            <span className="text-sm sm:text-base font-bold text-slate-800 tracking-wide uppercase mr-1">
              HORIZON:
            </span>
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: '7d', label: '7D' },
                { id: '30d', label: '30D' },
                { id: '90d', label: '90D' },
                { id: 'ytd', label: 'YTD' }
              ] as const
            ).map((preset) => {
              const isSelected =
                preset.id === 'all'
                  ? activeHorizon === 'all' || (!dashboardStartDate && !dashboardEndDate)
                  : activeHorizon === preset.id && Boolean(dashboardStartDate || dashboardEndDate);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSetDatePreset(preset.id)}
                  className={
                    isSelected
                      ? 'px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-white bg-gradient-to-b from-[#7c3aed] via-[#6d28d9] to-[#5b21b6] ring-2 ring-[#6d28d9] ring-offset-2 ring-offset-[#e8eaee] shadow-sm cursor-pointer transition-all'
                      : 'px-5 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-slate-700 border border-slate-500/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_1px_2px_rgba(0,0,0,0.12)] hover:brightness-95 cursor-pointer transition-all'
                  }
                  style={
                    isSelected
                      ? undefined
                      : {
                          background:
                            'linear-gradient(135deg, #f8fafc 0%, #cbd5e1 32%, #f1f5f9 52%, #94a3b8 78%, #e2e8f0 100%)'
                        }
                  }
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Band 2: Brushed Stainless Steel Frame with Double Cyan/Mint Inner Border */}
          <div
            className="rounded-2xl p-[4px] border-2 border-slate-500/80 shadow-md relative"
            style={{
              background:
                'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 28%, #f1f5f9 50%, #cbd5e1 72%, #94a3b8 100%)'
            }}
          >
            <div className="rounded-[12px] border-[1.5px] border-[#6ee7d8] ring-1 ring-inset ring-[#99f6e4]/80 p-3.5 sm:p-4 shadow-[inset_0_0_8px_rgba(110,231,216,0.35)]">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
                {/* 1. PLANT */}
                <div className="relative" ref={plantDropdownRef}>
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide text-center mb-1.5 leading-tight">
                    PLANT
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsPlantDropdownOpen(!isPlantDropdownOpen)}
                    className="w-full h-9 rounded-lg border border-slate-500/80 bg-[#e8ecf1] hover:bg-white/95 px-2.5 flex items-center gap-1.5 text-xs font-medium text-slate-800 shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)] cursor-pointer transition"
                    title="Select Plant Hub(s)"
                  >
                    <Factory className="w-4 h-4 text-slate-600 shrink-0" />
                    <span className="truncate flex-1 text-left">
                      {selectedPlantList.length === 0
                        ? 'All Plants'
                        : selectedPlantList.length === 1
                        ? availableDashboardPlants.find(p => p.code === selectedPlantList[0])?.name || selectedPlantList[0]
                        : `${selectedPlantList.length} Plants`}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  </button>

                  {isPlantDropdownOpen && (
                    <div className="absolute left-0 top-full mt-1.5 w-72 bg-white rounded-xl shadow-xl border border-slate-200 z-50 p-2 space-y-2 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100 text-[11px]">
                        <span className="font-bold text-slate-700">Select Plant Hubs</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDashboardPlantFilter('all')}
                            className="text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
                          >
                            All
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => setDashboardPlantFilter([])}
                            className="text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
                        <div
                          onClick={() => setDashboardPlantFilter('all')}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                            selectedPlantList.length === 0 ? 'bg-indigo-50 text-indigo-900 font-bold' : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span>All Plants ({availableDashboardPlants.length})</span>
                          {selectedPlantList.length === 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                              Active
                            </span>
                          )}
                        </div>
                        {availableDashboardPlants.map((p) => {
                          const isSelected = selectedPlantList.includes(p.code);
                          const cleanName = (p.name || '').trim();
                          const cleanCode = (p.code || '').trim();
                          const label = !cleanName
                            ? cleanCode
                            : !cleanCode ||
                              cleanName.toLowerCase() === cleanCode.toLowerCase() ||
                              cleanName.toLowerCase().includes(`(${cleanCode.toLowerCase()})`) ||
                              cleanName.toLowerCase() === `hub ${cleanCode.toLowerCase()}`
                            ? cleanName
                            : `${cleanName} (${cleanCode})`;
                          return (
                            <div
                              key={p.code}
                              onClick={() => {
                                let next: string[];
                                if (isSelected) {
                                  next = selectedPlantList.filter(c => c !== p.code);
                                } else {
                                  next = [...selectedPlantList, p.code];
                                }
                                setDashboardPlantFilter(next.length === 0 ? 'all' : next);
                              }}
                              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                                isSelected ? 'bg-indigo-50 text-indigo-900 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => {}}
                                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 pointer-events-none"
                                />
                                <span className="truncate">{label}</span>
                              </div>
                              {isSelected && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white shrink-0">
                                  Active
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. MATERIAL GROUP */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide text-center mb-1.5 leading-tight">
                    MATERIAL GROUP
                  </label>
                  <div className="relative w-full h-9 rounded-lg border border-slate-500/80 bg-[#e8ecf1] hover:bg-white/95 flex items-center shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)] transition">
                    <Box className="w-4 h-4 text-slate-600 shrink-0 ml-2.5 pointer-events-none" />
                    <select
                      value={dashboardGroupFilter}
                      onChange={(e) => setDashboardGroupFilter(e.target.value)}
                      className="w-full h-full bg-transparent pl-1.5 pr-6 text-xs font-medium text-slate-800 appearance-none focus:outline-none cursor-pointer truncate"
                      title="Filter by Material Group"
                    >
                      <option value="all">All Groups</option>
                      {availableDashboardGroups.map((g: string) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-600 absolute right-2 pointer-events-none" />
                  </div>
                </div>

                {/* 3. FUND STREAM */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide text-center mb-1.5 leading-tight">
                    FUND STREAM
                  </label>
                  <div className="relative w-full h-9 rounded-lg border border-slate-500/80 bg-[#e8ecf1] hover:bg-white/95 flex items-center shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)] transition">
                    <Coins className="w-4 h-4 text-slate-600 shrink-0 ml-2.5 pointer-events-none" />
                    <select
                      value={activeStreamFilter}
                      onChange={(e) => setActiveStreamFilter(e.target.value as 'all' | 'RDF' | 'HP')}
                      className="w-full h-full bg-transparent pl-1.5 pr-6 text-xs font-medium text-slate-800 appearance-none focus:outline-none cursor-pointer truncate"
                      title="Filter by Fund Stream"
                    >
                      <option value="all">All Funds</option>
                      <option value="RDF">RDF — Revolving Drug Fund</option>
                      <option value="HP">HP — Health Program</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-600 absolute right-2 pointer-events-none" />
                  </div>
                </div>

                {/* 4. DEVICE STATUS */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide text-center mb-1.5 leading-tight">
                    DEVICE STATUS
                  </label>
                  <div className="relative w-full h-9 rounded-lg border border-slate-500/80 bg-[#e8ecf1] hover:bg-white/95 flex items-center shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)] transition">
                    <Smartphone className="w-4 h-4 text-slate-600 shrink-0 ml-2.5 pointer-events-none" />
                    <select
                      value={dashboardStatusFilter}
                      onChange={(e) => setDashboardStatusFilter(e.target.value)}
                      className="w-full h-full bg-transparent pl-1.5 pr-6 text-xs font-medium text-slate-800 appearance-none focus:outline-none cursor-pointer truncate"
                      title="Filter by Device Status"
                    >
                      <option value="all">All Statuses</option>
                      <option value="Functional">Functional (Active)</option>
                      <option value="Defective">Defective (Faulty)</option>
                      <option value="Needs Spare Part">Needs Spare Part</option>
                      <option value="Non-Moving">Non-Moving Stock</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-600 absolute right-2 pointer-events-none" />
                  </div>
                </div>

                {/* 5. WBS ELEMENT */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide text-center mb-1.5 leading-tight">
                    WBS ELEMENT
                  </label>
                  <div className="relative w-full h-9 rounded-lg border border-slate-500/80 bg-[#e8ecf1] hover:bg-white/95 flex items-center shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)] transition">
                    <Network className="w-4 h-4 text-slate-600 shrink-0 ml-2.5 pointer-events-none" />
                    <select
                      value={dashboardWbsFilter}
                      onChange={(e) => setDashboardWbsFilter(e.target.value)}
                      className="w-full h-full bg-transparent pl-1.5 pr-6 text-xs font-medium text-slate-800 appearance-none focus:outline-none cursor-pointer truncate"
                      title="Filter by WBS Element"
                    >
                      <option value="all">All WBS</option>
                      {availableWbsElements.map((w: string) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-600 absolute right-2 pointer-events-none" />
                  </div>
                </div>

                {/* 6. SEARCH */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide text-center mb-1.5 leading-tight">
                    SEARCH
                  </label>
                  <div className="relative w-full h-9 rounded-lg border border-slate-500/80 bg-[#e8ecf1] focus-within:bg-white flex items-center shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)] transition">
                    <Search className="w-4 h-4 text-slate-600 shrink-0 ml-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={dashboardSearchQuery}
                      onChange={(e) => setDashboardSearchQuery(e.target.value)}
                      placeholder="Search..."
                      className="w-full h-full bg-transparent pl-1.5 pr-6 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none"
                    />
                    {dashboardSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setDashboardSearchQuery('')}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 p-0.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Band 3: CUSTOM DATES Row */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <span className="text-xs sm:text-sm font-bold text-slate-800 uppercase tracking-wide">
              CUSTOM DATES:
            </span>

            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-medium text-slate-800">From</span>
              <div className="flex items-center h-9 rounded-xl border-2 border-slate-500/80 bg-[#e8ecf1] overflow-hidden shadow-xs">
                <input
                  ref={startDateInputRef}
                  type="date"
                  value={dashboardStartDate}
                  onChange={(e) => {
                    setDashboardStartDate(e.target.value);
                    setActiveHorizon('custom');
                  }}
                  className="w-32 sm:w-36 h-full bg-transparent px-2.5 text-xs font-medium text-slate-800 focus:outline-none date-input-clean"
                  title="From Date"
                />
                <button
                  type="button"
                  onClick={() => {
                    const el = startDateInputRef.current;
                    if (el && typeof (el as any).showPicker === 'function') {
                      (el as any).showPicker();
                    } else {
                      el?.focus();
                    }
                  }}
                  className="h-full w-9 bg-[#cbd5e1]/80 border-l border-slate-400/70 flex items-center justify-center text-blue-600 hover:bg-blue-100/80 transition cursor-pointer shrink-0"
                  title="Pick Start Date"
                >
                  <Calendar className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-medium text-slate-800">To</span>
              <div className="flex items-center h-9 rounded-xl border-2 border-slate-500/80 bg-[#e8ecf1] overflow-hidden shadow-xs">
                <input
                  ref={endDateInputRef}
                  type="date"
                  value={dashboardEndDate}
                  onChange={(e) => {
                    setDashboardEndDate(e.target.value);
                    setActiveHorizon('custom');
                  }}
                  className="w-32 sm:w-36 h-full bg-transparent px-2.5 text-xs font-medium text-slate-800 focus:outline-none date-input-clean"
                  title="To Date"
                />
                <button
                  type="button"
                  onClick={() => {
                    const el = endDateInputRef.current;
                    if (el && typeof (el as any).showPicker === 'function') {
                      (el as any).showPicker();
                    } else {
                      el?.focus();
                    }
                  }}
                  className="h-full w-9 bg-[#cbd5e1]/80 border-l border-slate-400/70 flex items-center justify-center text-blue-600 hover:bg-blue-100/80 transition cursor-pointer shrink-0"
                  title="Pick End Date"
                >
                  <Calendar className="w-4 h-4" />
                </button>
              </div>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetDashboardFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-700 bg-white/80 hover:bg-rose-50 border border-rose-300 px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                title="Reset all filters"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset ({activeFilterCount})</span>
              </button>
            )}
          </div>
        </div>
        {/* Dashboard Perspective Tabs - High discoverability for specific modules */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200 shadow-inner w-full sm:w-max">
          <button
            onClick={() => setActiveLayoutTab('analytics')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeLayoutTab === 'analytics' ? 'bg-white text-slate-900 shadow-sm border border-slate-200' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Core Analytics</span>
          </button>
          <button
            onClick={() => setActiveLayoutTab('agreements')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeLayoutTab === 'agreements' ? 'bg-white text-indigo-700 shadow-sm border border-indigo-200' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>MD Agreements</span>
          </button>

          <button
            onClick={() => setActiveLayoutTab('alerts')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeLayoutTab === 'alerts' ? 'bg-white text-rose-700 shadow-sm border border-rose-200' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Risk Alerts</span>
          </button>
          <button
            onClick={() => setActiveLayoutTab('audit')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeLayoutTab === 'audit' ? 'bg-white text-teal-700 shadow-sm border border-teal-200' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <RefreshCw className="w-4 h-4" />
            <span>Audit Ledger</span>
          </button>
        </div>
      </div>
 
      {/* Main Area: Pulsing Gray Skeleton Boxes while Loading -> Smooth Fade-In Live Dashboard on Completion */}
      {isLoadingData ? (
        <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard metrics and charts">
          {/* Skeleton Row 1: Top KPI Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={`stat-skeleton-${idx}`}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3 animate-pulse"
              >
                <div className="flex items-center justify-between">
                  <div className="h-3 w-24 rounded-md bg-slate-200" />
                  <div className="h-6 w-6 rounded-lg bg-slate-100" />
                </div>
                <div className="h-7 w-28 rounded-lg bg-slate-200" />
                <div className="flex items-center justify-between pt-1">
                  <div className="h-2.5 w-16 rounded bg-slate-100" />
                  <div className="h-3 w-12 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>

          {/* Skeleton Row 2: Secondary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={`kpi-skeleton-${idx}`}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex items-center gap-3.5 animate-pulse"
              >
                <div className="h-11 w-11 rounded-xl bg-slate-200 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-2.5 w-24 rounded bg-slate-200" />
                  <div className="h-5 w-20 rounded-md bg-slate-200" />
                  <div className="h-2 w-28 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>

          {/* Skeleton Row 3: Charts Grid (Donut + Bar Chart + Progress Bars) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Donut Chart Skeleton */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4 animate-pulse">
              <div className="flex items-center justify-between">
                <div className="h-4 w-40 rounded-md bg-slate-200" />
                <div className="h-5 w-16 rounded-full bg-slate-100" />
              </div>
              <div className="flex items-center justify-center py-4">
                <div className="w-40 h-40 rounded-full border-[20px] border-slate-200 bg-transparent relative flex items-center justify-center">
                  <div className="h-4 w-16 rounded bg-slate-200" />
                </div>
              </div>
              <div className="space-y-2 pt-1">
                <div className="h-3 w-full rounded bg-slate-100" />
                <div className="h-3 w-4/5 rounded bg-slate-100" />
              </div>
            </div>

            {/* Bar Chart Skeleton */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4 animate-pulse">
              <div className="flex items-center justify-between">
                <div className="h-4 w-44 rounded-md bg-slate-200" />
                <div className="h-5 w-20 rounded-md bg-slate-100" />
              </div>
              <div className="h-48 flex items-end justify-between gap-2.5 px-2 pt-4 border-b border-slate-100">
                <div className="flex-1 h-36 rounded-t-lg bg-slate-200" />
                <div className="flex-1 h-28 rounded-t-lg bg-slate-200" />
                <div className="flex-1 h-32 rounded-t-lg bg-slate-200" />
                <div className="flex-1 h-20 rounded-t-lg bg-slate-200" />
                <div className="flex-1 h-24 rounded-t-lg bg-slate-200" />
                <div className="flex-1 h-14 rounded-t-lg bg-slate-200" />
                <div className="flex-1 h-10 rounded-t-lg bg-slate-100" />
              </div>
              <div className="flex justify-between gap-2 px-2">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="h-2.5 flex-1 rounded bg-slate-100" />
                ))}
              </div>
            </div>

            {/* Status Breakdown Skeleton */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4 animate-pulse">
              <div className="flex items-center justify-between">
                <div className="h-4 w-36 rounded-md bg-slate-200" />
                <div className="h-5 w-14 rounded-md bg-slate-100" />
              </div>
              <div className="space-y-4 pt-2">
                {[85, 65, 48, 30].map((w, i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="flex justify-between">
                      <div className="h-3 w-28 rounded bg-slate-200" />
                      <div className="h-3 w-12 rounded bg-slate-200" />
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-slate-200" style={{ width: `${w}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Skeleton Row 4: Full-Width Analytics Chart Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4 animate-pulse">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1.5">
                <div className="h-4 w-64 rounded-md bg-slate-200" />
                <div className="h-3 w-48 rounded bg-slate-100" />
              </div>
              <div className="h-7 w-40 rounded-xl bg-slate-100" />
            </div>
            <div className="h-56 flex items-end gap-3 px-3 pt-4 border-b border-slate-100">
              {[88, 76, 68, 60, 52, 46, 38, 32, 24, 18].map((pct, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t-lg bg-slate-200"
                  style={{ height: `${pct}%` }}
                />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6 animate-dashboard-fade">
      {/* 1. Agreement Procurement Performance Dark HUD & MD Agreement Summary */}
      {(activeLayoutTab === 'analytics' || activeLayoutTab === 'agreements') && (
        <div className="space-y-4 mb-2 animate-in fade-in slide-in-from-top-4 duration-500">
          <AgreementProcurementHudPanel
            records={agreementProcurementRecords}
            onOpenFullView={() => onNavigateTab('agreement-procurement-status')}
            hideHeaderActions
          />

          {annualDeliveryMetrics.length > 0 && (
            <div className="bg-white p-6 rounded-2xl border-2 border-indigo-100 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700 shadow-xs">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <h4 className="text-base font-black text-slate-900 tracking-tight">
                  MD Agreement Management
                </h4>
              </div>
            </div>
            
            <div className="hidden items-center gap-2 flex-wrap">
              {/* Stacked Chart Display Mode Switcher */}
              <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setAgreementChartType('stacked')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                    agreementChartType === 'stacked'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-indigo-600'
                  }`}
                  title="Stacked Graph: Stacks delivered of line and remaining lines to equal Total Line of Item, alongside Delivered Value"
                >
                  <Layers className="w-3 h-3" />
                  <span>Stacked</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAgreementChartType('grouped')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    agreementChartType === 'grouped'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-indigo-600'
                  }`}
                  title="Grouped Side-by-Side View"
                >
                  Grouped
                </button>
                <button
                  type="button"
                  onClick={() => setAgreementChartType('linesOnly')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    agreementChartType === 'linesOnly'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-indigo-600'
                  }`}
                  title="Focus on Line Items (Delivered vs Total Lines)"
                >
                  Lines Only
                </button>
                <button
                  type="button"
                  onClick={() => setAgreementChartType('valueOnly')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    agreementChartType === 'valueOnly'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-emerald-600'
                  }`}
                  title="Focus on Total Delivered Value (ETB)"
                >
                  Value Only
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleNavigateToAgreementSource('all')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white text-[11px] font-bold shadow-xs transition cursor-pointer active:scale-95"
                title="Open exact uploaded 10-column MD Agreement dataset in Procurement Management"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>View Exact Source Data</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Row of Summary KPI Cards based strictly on user uploaded MD Agreement data */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
            <div 
              onClick={() => handleNavigateToAgreementSource('all')}
              className="bg-gradient-to-br from-indigo-50/80 to-white p-4 rounded-2xl border border-indigo-100 shadow-xs flex items-center gap-3.5 cursor-pointer hover:border-indigo-300 hover:shadow-md transition active:scale-[0.99] group"
              title="Click to view all line items in 10-column MD table"
            >
              <div className="p-3 rounded-xl bg-indigo-600 text-white shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Total Line of Item</p>
                  <ArrowUpRight className="w-3 h-3 text-indigo-400 group-hover:text-indigo-600 transition-colors" />
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <p className="text-lg font-black text-slate-900 truncate tabular-nums">{formatNumber(agreementKpiMetrics.totalRequests)}</p>
                </div>
              </div>
            </div>

            <div 
              onClick={() => handleNavigateToAgreementSource('all')}
              className="bg-gradient-to-br from-sky-50/80 to-white p-4 rounded-2xl border border-sky-100 shadow-xs flex items-center gap-3.5 cursor-pointer hover:border-sky-300 hover:shadow-md transition active:scale-[0.99] group"
              title="Click to view delivered lines in 10-column MD table"
            >
              <div className="p-3 rounded-xl bg-sky-600 text-white shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Total Delivered of Line</p>
                  <ArrowUpRight className="w-3 h-3 text-sky-400 group-hover:text-sky-600 transition-colors" />
                </div>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <p className="text-lg font-black text-sky-900 truncate tabular-nums">{formatNumber(agreementKpiMetrics.totalDeliveredLines)}</p>
                  <span className="text-xs font-semibold text-sky-700 font-mono tabular-nums">
                    {agreementKpiMetrics.overallRate}%
                  </span>
                </div>
              </div>
            </div>

            <div 
              onClick={() => handleNavigateToAgreementSource('all')}
              className="bg-gradient-to-br from-emerald-50/80 to-white p-4 rounded-2xl border border-emerald-100 shadow-xs flex items-center gap-3.5 cursor-pointer hover:border-emerald-300 hover:shadow-md transition active:scale-[0.99] group"
              title="Click to view delivered values in 10-column MD table"
            >
              <div className="p-3 rounded-xl bg-emerald-600 text-white shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                <Coins className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Total Delivered Value (ETB)</p>
                  <ArrowUpRight className="w-3 h-3 text-emerald-400 group-hover:text-emerald-600 transition-colors" />
                </div>
                <p className="text-lg font-black text-emerald-900 mt-0.5 truncate">{formatCurrency(agreementKpiMetrics.totalDeliveredValue || agreementKpiMetrics.totalCommittedBudget, true)}</p>
              </div>
            </div>

            <div 
              onClick={() => handleNavigateToAgreementSource('all')}
              className="bg-gradient-to-br from-teal-50/80 to-white p-4 rounded-2xl border border-teal-100 shadow-xs flex items-center gap-3.5 cursor-pointer hover:border-teal-300 hover:shadow-md transition active:scale-[0.99] group"
              title="Click to view suppliers and facilities in 10-column MD table"
            >
              <div className="p-3 rounded-xl bg-teal-600 text-white shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Suppliers & Facilities</p>
                  <ArrowUpRight className="w-3 h-3 text-teal-400 group-hover:text-teal-600 transition-colors" />
                </div>
                <p className="text-lg font-black text-slate-900 mt-0.5 truncate">{formatNumber(agreementKpiMetrics.supplierCount)} Sources</p>
              </div>
            </div>
          </div>
          
          <div className="h-80 sm:h-96 w-full bg-slate-50/30 rounded-2xl p-4 border border-slate-100/80 shadow-inner relative overflow-hidden flex flex-col justify-between">
            {/* Decorative background grid effect */}
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#6366f1 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
            
            {/* Interactive Legend Badges for all 3 Dimensions */}
            <div className="relative z-10 flex items-center gap-3 sm:gap-4 text-[10px] font-bold text-slate-600 uppercase tracking-wider bg-white/90 backdrop-blur-xs px-3.5 py-1.5 rounded-xl border border-slate-200/80 shadow-2xs flex-wrap mb-2">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-emerald-500 shadow-2xs" />
                <span className="text-emerald-900 font-extrabold">Total Delivered Value (ETB)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-sky-600 shadow-2xs" />
                <span className="text-sky-900 font-extrabold">Total Delivered of Line</span>
              </div>
              {agreementChartType === 'stacked' && (
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-sky-300 shadow-2xs" />
                  <span className="text-slate-600">Pending Lines (Stacked to Total)</span>
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-indigo-600 border-t-2 border-indigo-600 border-dashed" />
                <span className="text-indigo-900 font-extrabold">Total Line of Item</span>
              </div>
            </div>

            {annualDeliveryMetrics.length === 0 ? (
              <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-white/70 rounded-xl border border-dashed border-slate-300">
                <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-600 mb-2 shadow-2xs">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <p className="text-xs font-black text-slate-800 uppercase tracking-wide">No MD Agreement Data Uploaded Yet</p>
              </div>
            ) : (
              <div className="flex-1 w-full min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart 
                    data={annualDeliveryMetrics} 
                    margin={{ top: 15, right: 15, left: 15, bottom: 5 }}
                    style={{ cursor: 'pointer' }}
                    onClick={(state: any) => {
                      const yearVal = state?.activePayload?.[0]?.payload?.year || state?.activeLabel;
                      handleNavigateToAgreementSource(yearVal || 'all');
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" strokeOpacity={0.6} />
                    <XAxis 
                      dataKey="year" 
                      tick={{ fontSize: 11, fill: '#64748b', fontWeight: 700 }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                    />
                    {agreementChartType !== 'linesOnly' && (
                      <YAxis 
                        yAxisId="left" 
                        tick={{ fontSize: 10, fill: '#059669', fontWeight: 800 }}
                        tickFormatter={(val) => `${formatYAxisValue(val)}`}
                        axisLine={false}
                        tickLine={false}
                      />
                    )}
                    {agreementChartType !== 'valueOnly' && (
                      <YAxis 
                        yAxisId="right" 
                        orientation="right" 
                        tick={{ fontSize: 10, fill: '#0284c7', fontWeight: 800 }}
                        tickFormatter={(val) => `${formatNumber(val)}`}
                        axisLine={false}
                        tickLine={false}
                      />
                    )}
                    <Tooltip 
                      cursor={{ fill: 'rgba(241, 245, 249, 0.5)' }}
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-white p-3.5 rounded-2xl shadow-xl border border-slate-200 text-xs space-y-2.5 min-w-[250px]">
                              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-1.5">
                                <span className="font-black text-slate-900 text-sm">Year {label} Performance</span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  Stacked View
                                </span>
                              </div>

                              <div className="space-y-1.5">
                                {/* 1. Total Delivered Value Item per Year */}
                                <div className="flex items-center justify-between gap-3 p-1.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
                                  <span className="text-slate-600 font-semibold text-[11px] flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 shrink-0" />
                                    <span>Total Delivered Value:</span>
                                  </span>
                                  <span className="text-emerald-800 font-black text-xs font-mono">{formatCurrency(data.deliveredValue, true)}</span>
                                </div>

                                {/* 2. Total Delivered of Line */}
                                <div className="flex items-center justify-between gap-3 p-1.5 rounded-lg bg-sky-50/70 border border-sky-100">
                                  <span className="text-slate-600 font-semibold text-[11px] flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 shrink-0" />
                                    <span>Total Delivered of Line:</span>
                                  </span>
                                  <span className="text-sky-800 font-black text-xs font-mono">{formatNumber(data.deliveredLines)} Lines</span>
                                </div>

                                {/* 3. Total Line of Item */}
                                <div className="flex items-center justify-between gap-3 p-1.5 rounded-lg bg-indigo-50/70 border border-indigo-100">
                                  <span className="text-slate-600 font-semibold text-[11px] flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 shrink-0" />
                                    <span>Total Line of Item:</span>
                                  </span>
                                  <span className="text-indigo-900 font-black text-xs font-mono">{formatNumber(data.totalLines)} Lines</span>
                                </div>

                                {/* Delivery Progress Bar */}
                                <div className="pt-1">
                                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                                    <span>Line Delivery Completion</span>
                                    <span className="text-indigo-600 font-mono font-bold">{data.deliveryRate}%</span>
                                  </div>
                                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div 
                                      className="h-full bg-gradient-to-r from-sky-500 to-indigo-600 rounded-full transition-all duration-500" 
                                      style={{ width: `${Math.min(100, Math.max(0, data.deliveryRate))}%` }}
                                    />
                                  </div>
                                </div>
                              </div>

                              {data.deviceOwnersList && (
                                <div className="pt-1.5 border-t border-slate-100">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                    Owners / Suppliers ({data.deviceOwnerCount}):
                                  </span>
                                  <p className="text-[11px] font-medium text-slate-700 truncate max-w-[230px] mt-0.5" title={data.deviceOwnersList}>
                                    {data.deviceOwnersList}
                                  </p>
                                </div>
                              )}

                              <div 
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  handleNavigateToAgreementSource(label); 
                                }}
                                className="pt-2 text-[11px] font-bold text-indigo-700 hover:text-indigo-900 flex items-center justify-between gap-1 border-t border-slate-100 cursor-pointer bg-indigo-50/70 hover:bg-indigo-100/90 px-2.5 py-1.5 rounded-xl transition shadow-2xs mt-1"
                              >
                                <span>🔍 View Year {label} Exact Source Data</span>
                                <ArrowUpRight className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />

                    {/* 1. Total Delivered Value Item per Year (ETB) */}
                    {agreementChartType !== 'linesOnly' && (
                      <Bar 
                        yAxisId="left" 
                        dataKey="deliveredValue" 
                        name="Total Delivered Value Item per Year (ETB)" 
                        fill="#10b981" 
                        radius={[6, 6, 0, 0]} 
                        barSize={agreementChartType === 'stacked' ? 36 : 28}
                        stackId={agreementChartType === 'stacked' ? 'value' : undefined}
                        animationDuration={1500}
                        onClick={(data: any) => { 
                          const yearVal = data?.payload?.year || data?.year;
                          handleNavigateToAgreementSource(yearVal);
                        }}
                        onDoubleClick={(data: any) => { 
                          const yearVal = data?.payload?.year || data?.year;
                          handleNavigateToAgreementSource(yearVal);
                        }}
                        className="cursor-pointer hover:opacity-90 transition-opacity"
                      />
                    )}

                    {/* 2. Total Delivered of Line (Sky Blue - Stacked base) */}
                    {agreementChartType !== 'valueOnly' && (
                      <Bar 
                        yAxisId={agreementChartType === 'linesOnly' ? 'left' : 'right'} 
                        dataKey="deliveredLines" 
                        name="Total Delivered of Line" 
                        fill="#0284c7" 
                        radius={agreementChartType === 'stacked' ? [0, 0, 0, 0] : [6, 6, 0, 0]} 
                        barSize={agreementChartType === 'stacked' ? 36 : 28}
                        stackId={agreementChartType === 'stacked' ? 'lines' : undefined}
                        animationDuration={1500}
                        onClick={(data: any) => { 
                          const yearVal = data?.payload?.year || data?.year;
                          handleNavigateToAgreementSource(yearVal);
                        }}
                        onDoubleClick={(data: any) => { 
                          const yearVal = data?.payload?.year || data?.year;
                          handleNavigateToAgreementSource(yearVal);
                        }}
                        className="cursor-pointer hover:opacity-90 transition-opacity"
                      />
                    )}

                    {/* 3. Pending Line of Item (Stacked on top of Total Delivered of Line to reach Total Line of Item) */}
                    {agreementChartType === 'stacked' && (
                      <Bar 
                        yAxisId="right" 
                        dataKey="pendingLines" 
                        name="Pending Line of Item (to Total)" 
                        fill="#93c5fd" 
                        radius={[6, 6, 0, 0]} 
                        barSize={36}
                        stackId="lines"
                        animationDuration={1500}
                        onClick={(data: any) => { 
                          const yearVal = data?.payload?.year || data?.year;
                          handleNavigateToAgreementSource(yearVal);
                        }}
                        onDoubleClick={(data: any) => { 
                          const yearVal = data?.payload?.year || data?.year;
                          handleNavigateToAgreementSource(yearVal);
                        }}
                        className="cursor-pointer hover:opacity-90 transition-opacity"
                      />
                    )}

                    {/* Grouped Mode: Total Line of Item separate bar */}
                    {agreementChartType === 'grouped' && (
                      <Bar 
                        yAxisId="right" 
                        dataKey="totalLines" 
                        name="Total Line of Item" 
                        fill="#6366f1" 
                        radius={[6, 6, 0, 0]} 
                        barSize={28}
                        animationDuration={1500}
                        onClick={(data: any) => { 
                          const yearVal = data?.payload?.year || data?.year;
                          handleNavigateToAgreementSource(yearVal);
                        }}
                        className="cursor-pointer hover:opacity-90 transition-opacity"
                      />
                    )}

                    {/* 4. Total Line of Item - Trendline across years */}
                    {agreementChartType !== 'valueOnly' && (
                      <Line 
                        yAxisId={agreementChartType === 'linesOnly' ? 'left' : 'right'} 
                        type="monotone" 
                        dataKey="totalLines" 
                        name="Total Line of Item" 
                        stroke="#4f46e5" 
                        strokeWidth={3} 
                        strokeDasharray="4 4"
                        dot={{ r: 5, fill: '#4f46e5', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 7, strokeWidth: 3, stroke: '#fff' }}
                        animationDuration={2000}
                        onClick={(data: any) => { 
                          const yearVal = data?.payload?.year || data?.year;
                          handleNavigateToAgreementSource(yearVal);
                        }}
                        onDoubleClick={(data: any) => { 
                          const yearVal = data?.payload?.year || data?.year;
                          handleNavigateToAgreementSource(yearVal);
                        }}
                        className="cursor-pointer"
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
            </div>
          )}
        </div>
      )}
      


      {/* 3. Dashboard Risk Alerts & Expiry Monitoring */}
      {activeLayoutTab === 'alerts' && (
        <div className="animate-in fade-in slide-in-from-top-4 duration-500">
           <DashboardAlertsTab 
             items={filteredItems}
             onNavigateTab={onNavigateTab}
             lowStockThreshold={lowStockThreshold}
             setLowStockThreshold={setLowStockThreshold}
             procurementSearch={procurementSearch}
             setProcurementSearch={setProcurementSearch}
             filteredLowStockItems={filteredLowStockItems}
             setSelectedProcurementItem={setSelectedProcurementItem}
             expiryFilterDays={expiryFilterDays}
             setExpiryFilterDays={setExpiryFilterDays}
             expirySearch={expirySearch}
             setExpirySearch={setExpirySearch}
             expiryUrgencyFilter={expiryUrgencyFilter}
             setExpiryUrgencyFilter={setExpiryUrgencyFilter}
             filteredExpiringItems={filteredExpiringItems}
             setSelectedExpiryItem={setSelectedExpiryItem}
             expiryCounts={expiryCounts}
           />
        </div>
      )}

      {/* 4. Dashboard System Audit Ledger */}
      {activeLayoutTab === 'audit' && (
        <div className="animate-in fade-in slide-in-from-top-4 duration-500">
           <DashboardAuditTab 
             auditLogs={auditLogs}
           />
        </div>
      )}

       {/* Mode 1: Multiple Stock Analytics Only */}
      {activeLayoutTab === 'analytics' && dashboardAnalyticsMode === 'multiple-stock' && (
        <DashboardViewMultipleStockAnalytics
          multipleStockItems={filteredMultipleStockItems}
          onUploadMultipleStockData={onUploadMultipleStockData}
          isSidebarCollapsed={isSidebarCollapsed}
          hideWhenEmpty={false}
          hideUpload={!isAdmin}
          showHighValuationTable={false}
          hideQuickFilters={true}
          plantFilter={dashboardPlantFilter}
          onPlantFilterChange={setDashboardPlantFilter}
          groupFilter={dashboardGroupFilter}
          onGroupFilterChange={setDashboardGroupFilter}
          streamFilter={activeStreamFilter}
          onStreamFilterChange={setActiveStreamFilter}
        />
      )}

      {/* Mode 2: Combined View - Multiple Stock Analytics Dashboard prominently rendered at the TOP of Dashboard View! */}
      {activeLayoutTab === 'analytics' && dashboardAnalyticsMode === 'all' && (
        <DashboardViewMultipleStockAnalytics
          multipleStockItems={filteredMultipleStockItems}
          onUploadMultipleStockData={onUploadMultipleStockData}
          isSidebarCollapsed={isSidebarCollapsed}
          hideWhenEmpty={false}
          hideUpload={!isAdmin}
          showHighValuationTable={false}
          hideQuickFilters={true}
          plantFilter={dashboardPlantFilter}
          onPlantFilterChange={setDashboardPlantFilter}
          groupFilter={dashboardGroupFilter}
          onGroupFilterChange={setDashboardGroupFilter}
          streamFilter={activeStreamFilter}
          onStreamFilterChange={setActiveStreamFilter}
        />
      )}

      {/* Combined View & Master Inventory: Master Inventory Analytics */}
      {activeLayoutTab === 'analytics' && (dashboardAnalyticsMode === 'all' || dashboardAnalyticsMode === 'master') && (
        <DashboardAnalyticsTab
          summary={summary}
          items={filteredItems}
          materialMasterItems={materialMasterItems}
          multipleStockItems={filteredMultipleStockItems}
          receivingRecords={filteredReceivingRecords}
          distributionRecords={filteredDistributionRecords}
          installationWarrantyRecords={installationWarrantyRecords}
          sohStats={sohStats}
          warehouseReceivedStats={warehouseReceivedStats}
          onNavigateTab={onNavigateTab}
          onFilterStatus={onFilterStatus}
          onOpenSohModal={() => setIsSohModalOpen(true)}
          onOpenNonMovingModal={() => setIsNonMovingModalOpen(true)}
          onOpenWarehouseReceivedModal={() => setIsWarehouseReceivedModalOpen(true)}
          onOpenInstallationModal={(status) => {
            setSelectedInstallationStatus(status || 'all');
            setIsInstallationModalOpen(true);
          }}
          plantFilter={dashboardPlantFilter}
          setPlantFilter={setDashboardPlantFilter}
          groupFilter={dashboardGroupFilter}
          setGroupFilter={setDashboardGroupFilter}
          startDate={dashboardStartDate}
          setStartDate={setDashboardStartDate}
          endDate={dashboardEndDate}
          setEndDate={setDashboardEndDate}
        />
      )}
        </div>
      )}


      {/* Expiry Notification & QA Action Modal */}
      <ExpiryNotificationModal
        selectedItem={selectedExpiryItem}
        onClose={() => setSelectedExpiryItem(null)}
        filteredExpiringItems={filteredExpiringItems}
        expiryFilterDays={expiryFilterDays}
        recipient={expiryEmailRecipient}
        onRecipientChange={setExpiryEmailRecipient}
        note={expiryActionNote}
        onNoteChange={setExpiryActionNote}
        copiedSuccess={expiryCopiedSuccess}
        onCopiedSuccessChange={setExpiryCopiedSuccess}
        onToast={setToastNotification}
      />

      {/* SOH Analysis Modal */}
      <SohModal
        isOpen={isSohModalOpen}
        onClose={() => setIsSohModalOpen(false)}
        items={sohFilteredItems}
        search={sohSearch}
        onSearchChange={setSohSearch}
        branchFilter={sohBranchFilter}
        onBranchChange={setSohBranchFilter}
        rdfFilter={sohRdfFilter}
        onRdfChange={setSohRdfFilter}
        progFilter={sohProgramFilter}
        onProgChange={setSohProgramFilter}
        branchList={sohBranchList}
        rdfList={sohRdfList}
        progList={sohProgramList}
        stats={sohStats}
      />

      {/* Non-Moving Item Analysis Modal */}
      <NonMovingModal
        isOpen={isNonMovingModalOpen}
        onClose={() => setIsNonMovingModalOpen(false)}
        items={items}
      />

      {/* Warehouse Received Analysis Modal */}
      <WarehouseReceivedModal
        isOpen={isWarehouseReceivedModalOpen}
        onClose={() => setIsWarehouseReceivedModalOpen(false)}
        items={warehouseReceivedFilteredItems}
        receivingRecords={warehouseReceivedFilteredRecords}
        search={warehouseReceivedSearch}
        onSearchChange={setWarehouseReceivedSearch}
        poFilter={warehouseReceivedPoFilter}
        onPoChange={setWarehouseReceivedPoFilter}
        pkgFilter={warehouseReceivedPackageFilter}
        onPkgChange={setWarehouseReceivedPackageFilter}
        rdfFilter={warehouseReceivedRdfFilter}
        onRdfChange={setWarehouseReceivedRdfFilter}
        progFilter={warehouseReceivedProgramFilter}
        onProgChange={setWarehouseReceivedProgramFilter}
        plantFilter={warehouseReceivedPlantFilter}
        onPlantChange={setWarehouseReceivedPlantFilter}
        supplierFilter={warehouseReceivedSupplierFilter}
        onSupplierChange={setWarehouseReceivedSupplierFilter}
        movementFilter={warehouseReceivedMovementFilter}
        onMovementChange={setWarehouseReceivedMovementFilter}
        poList={warehouseReceivedPoNumbers}
        pkgList={warehouseReceivedPackages}
        rdfList={warehouseReceivedRdfNumbers}
        progList={warehouseReceivedPrograms}
        plantList={warehouseReceivedPlants}
        supplierList={warehouseReceivedSuppliers}
        movementList={warehouseReceivedMovements}
        stats={warehouseReceivedStats}
        datePreset={warehouseReceivedDatePreset}
        startDate={warehouseReceivedStartDate}
        endDate={warehouseReceivedEndDate}
        onNavigateToReceivingLedger={() => onNavigateTab('receiving-data')}
      />

      {/* Medical Device Installation Task & Audit Modal */}
      <InstallationTaskModal
        isOpen={isInstallationModalOpen}
        onClose={() => setIsInstallationModalOpen(false)}
        items={items}
        initialStatus={selectedInstallationStatus}
        onNavigateTab={onNavigateTab}
        onFilterStatus={onFilterStatus}
      />

      {/* Toast Notification Overlay */}
      {toastNotification && (
        <div className="fixed bottom-6 right-6 z-[100] animate-in slide-in-from-bottom-5 fade-in duration-300">
          <div className="bg-slate-900 text-white px-6 py-3 rounded-2xl shadow-2xl border border-white/10 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span className="text-sm font-bold">{toastNotification}</span>
          </div>
        </div>
      )}

      {/* Export Charts for Reporting Modal */}
      <ExportChartsModal
        isOpen={isExportChartsModalOpen}
        onClose={() => setIsExportChartsModalOpen(false)}
        activeFilters={{
          timePeriod: dashboardStartDate && dashboardEndDate
            ? `${dashboardStartDate} to ${dashboardEndDate}`
            : dashboardStartDate
            ? `From ${dashboardStartDate}`
            : 'All Time Available',
          programType: 'All Programs (RDF & Health Program)',
          plantHub: dashboardPlantFilter === 'all' || (Array.isArray(dashboardPlantFilter) && dashboardPlantFilter.length === 0) ? 'All EPSS Plants & Hubs' : (Array.isArray(dashboardPlantFilter) ? dashboardPlantFilter.join(', ') : dashboardPlantFilter),
          metricMode: 'Valuation (ETB) & Physical Quantity'
        }}
        stats={receivingStatsForExport}
        defaultTargetId={
          dashboardAnalyticsMode === 'multiple-stock'
            ? 'multiple-stock-charts-container'
            : 'receiving-bar-and-pie-charts-container'
        }
        barChartTargetId={
          dashboardAnalyticsMode === 'multiple-stock'
            ? 'ms-bar-chart-card'
            : 'receiving-bar-chart-card'
        }
        pieChartTargetId={
          dashboardAnalyticsMode === 'multiple-stock'
            ? 'ms-pie-chart-card'
            : 'receiving-pie-chart-card'
        }
      />


      {/* Floating Quick Actions Button */}
    </div>
  );
};

export default DashboardView;
