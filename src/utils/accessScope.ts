import {
  AuthUser,
  DistributionDataRecord,
  DspWorkflowRecord,
  HealthFacilityRecord,
  InstallationWarrantyRecord,
  MedicalDeviceItem,
  MultipleStockRecord,
  NoBkdItem,
  ReceivingDataRecord,
  DeliverySubTab
} from '../types';
import { EPSS_HUBS_REGISTRY } from '../data/epssHubs';
import { canonicalizeSubStage, isDossierInTier } from '../data/defaultDspWorkflows';
import { normalizeDspStatus } from './dspStatusDefinitions';
import { isRhbSubmittedToMohRecord } from './rhbAggregation';
import { extractHfRegions, regionNamesMatch, resolveHfRegionName } from './hfRegions';

export { regionNamesMatch };

export type AccessScopeType = 'national' | 'hub' | 'region' | 'moh';
export type RoleLevel = 'admin' | 'national' | 'region' | 'branch' | 'viewer';

export interface ServingPlantInfo {
  code: string;            // Canonical EPSS SAP plant code (e.g. 'HA01')
  aliases: string[];       // Canonical + legacy alias codes (e.g. ['HA01', 'HW01'])
  name: string;            // City / plant label (e.g. 'Hawassa')
  label: string;           // Readable badge (e.g. 'Hawassa (HA01 / HW01)')
  primaryRegion: string;   // Default registry region
  servedRegions: string[]; // Regions served (from master HF list when available, else registry)
  facilityCount: number;   // Number of master health facilities served
  source: 'master-hf' | 'registry';
}

export interface UserAccessScope {
  isNational: boolean;
  scopeType: AccessScopeType;
  roleLevel: RoleLevel;
  assignedLabel: string;
  roleLabel: string;
  plantCodes: string[];          // All matching plant codes + aliases
  canonicalPlantCodes: string[]; // Canonical SAP codes only (e.g. ['HA01'])
  plantKeywords: string[];
  regions: string[];
  servingPlants: ServingPlantInfo[];
  servedFacilityCount: number;
  hasMasterHfPlantData: boolean;
  canManageUsers: boolean;
  isAdmin: boolean;
  isReadOnly: boolean;
  canEdit: boolean;
  canUpload: boolean;
  allowedActivities: string[] | null;
  hasExplicitActivityConfig: boolean;
}

export function isViewerRole(role?: string | null, isAdmin?: boolean): boolean {
  if (isAdmin) return false;
  return /\b(viewer|auditor|read[\s-]?only)\b/i.test(String(role || ''));
}

export function stripViewerRestrictedActivities(ids: string[]): string[] {
  return ids.filter(
    id =>
      id !== 'settings:users' &&
      id !== 'settings:upload-center' &&
      !id.startsWith('upload-center:')
  );
}

export type SidebarActivityGroup =
  | 'Overview'
  | 'Out Bound Operation'
  | 'Inbound Operation'
  | 'Procurement Management'
  | 'Standalone & Settings'
  | 'Data Upload Center';

export interface SidebarActivityDefinition {
  id: string;
  label: string;
  group: SidebarActivityGroup;
  section: string;
  viewDescription: string;
  activeTab: string;
  epssSubTab?: string;
  deliverySubTab?: DeliverySubTab;
  recommendedRoles: Array<'moh' | 'region' | 'hub' | 'national'>;
}

export const SIDEBAR_ACTIVITY_GROUPS: SidebarActivityGroup[] = [
  'Overview',
  'Out Bound Operation',
  'Inbound Operation',
  'Procurement Management',
  'Standalone & Settings',
  'Data Upload Center'
];

export const SIDEBAR_ACTIVITY_CATALOG: SidebarActivityDefinition[] = [
  // 1. Overview — Dashboard Tabs, Core Analytics Views & Dashboard Exports
  {
    id: 'dashboard:analytics',
    label: 'Core Analytics Tab',
    group: 'Overview',
    section: 'Dashboard Tabs',
    viewDescription: 'Main Dashboard Core Analytics workspace containing executive stock and operational analytics',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'dashboard:agreements',
    label: 'MD Agreements (HUD & Summary)',
    group: 'Overview',
    section: 'Dashboard Tabs',
    viewDescription: 'Agreement Procurement Performance HUD and annual MD Agreement Management KPIs & delivery chart',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'dashboard:alerts',
    label: 'Risk Alerts (Low Stock & Expiry)',
    group: 'Overview',
    section: 'Dashboard Tabs',
    viewDescription: 'Low Stock Alert & Procurement requests paired with Expiry Monitoring & QA action alerts',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'dashboard:audit',
    label: 'Audit Ledger',
    group: 'Overview',
    section: 'Dashboard Tabs',
    viewDescription: 'Local Inventory Audit Log tracking additions, updates, bulk actions, and reverts',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'dashboard:multiple-stock',
    label: 'Multiple Stock Analytics',
    group: 'Overview',
    section: 'Core Analytics Views',
    viewDescription: 'Multiple Stock KPIs (HP/RDF Valuation, Active SKUs, QA/Blocked lines), Circle Graph, Material Group & Serving Plant charts',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'dashboard:data-quality',
    label: 'Data Quality Insights',
    group: 'Overview',
    section: 'Core Analytics Views',
    viewDescription: 'Automated anomaly detection for missing or duplicate Material Codes across Material Master & Multiple Stock',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'dashboard:installation-overview',
    label: 'Installation & Warranty Overview',
    group: 'Overview',
    section: 'Core Analytics Views',
    viewDescription: 'Neon KPI Overview (Total PO Price, Installed Qty, LC Remaining, Payables) & Regional Performance / Installation Status charts',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'dashboard:receiving-analytics',
    label: 'Receiving Data Analytics',
    group: 'Overview',
    section: 'Core Analytics Views',
    viewDescription: 'Goods receipt valuation, RDF vs HP split, serving plant receiving comparison & timeline trends',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'dashboard:distribution-analytics',
    label: 'Distribution Status Analytics',
    group: 'Overview',
    section: 'Core Analytics Views',
    viewDescription: 'Outbound distribution status analytics broken down by Region, Hub, Year, Fund Stream & Unique Line Items',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'dashboard:briefing-pack',
    label: 'Executive Briefing Pack (PDF / Excel)',
    group: 'Overview',
    section: 'Dashboard Exports & Tools',
    viewDescription: 'Download monthly Executive Briefing Pack in PDF or multi-sheet Excel format from the Dashboard header',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'dashboard:export-charts',
    label: 'Export Charts (PNG)',
    group: 'Overview',
    section: 'Dashboard Exports & Tools',
    viewDescription: 'Export Dashboard chart visualizations as PNG images via modal or 1-click capture',
    activeTab: 'dashboard',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },

  // 2. OUT BOUND OPERATION -> MD Master Data
  {
    id: 'inventory:master:material-master',
    label: 'Material Master',
    group: 'Out Bound Operation',
    section: 'MD Master Data',
    viewDescription: 'Master catalog of all medical devices, SAP codes, categories, and unit descriptions',
    activeTab: 'inventory',
    epssSubTab: 'material-master',
    recommendedRoles: ['moh', 'hub', 'national']
  },
  {
    id: 'inventory:master:hf-list',
    label: 'HF List (Health Facilities)',
    group: 'Out Bound Operation',
    section: 'MD Master Data',
    viewDescription: 'Ethiopian health facility directory with serving plants, regions, zones, and woredas',
    activeTab: 'inventory',
    epssSubTab: 'hf-list',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },

  // 2. OUT BOUND OPERATION -> MD Inventory Management
  {
    id: 'inventory:stock:multiple-stock',
    label: 'Multiple Stock',
    group: 'Out Bound Operation',
    section: 'MD Inventory Management',
    viewDescription: 'Current warehouse stock balances, unrestricted quantities, and batch valuations by serving plant',
    activeTab: 'inventory',
    epssSubTab: 'multiple-stock',
    recommendedRoles: ['hub', 'national']
  },
  {
    id: 'inventory:stock:receiving-data',
    label: 'Receiving Data',
    group: 'Out Bound Operation',
    section: 'MD Inventory Management',
    viewDescription: 'Goods receipt records and incoming hub stock holding alerts',
    activeTab: 'inventory',
    epssSubTab: 'receiving-data',
    recommendedRoles: ['hub', 'national']
  },
  {
    id: 'inventory:stock:distribution-data',
    label: 'Distribution Data',
    group: 'Out Bound Operation',
    section: 'MD Inventory Management',
    viewDescription: 'Outbound device dispatch and issue records to health facilities',
    activeTab: 'inventory',
    epssSubTab: 'distribution-data',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },

  // 2. OUT BOUND OPERATION -> DSP Management
  {
    id: 'inventory:dsp:head-office-dsp',
    label: 'Head Office DSP Management',
    group: 'Out Bound Operation',
    section: 'DSP Management',
    viewDescription: 'EPSS HO workspace: DSP Request to MOH, DSP Received from MOH, Map HF to Hub, Item Aggregation, Order Process & Send DSP to Hub',
    activeTab: 'inventory',
    epssSubTab: 'head-office-dsp',
    recommendedRoles: ['national']
  },
  {
    id: 'inventory:dsp:moh-osp-management',
    label: 'MOH DSP Management',
    group: 'Out Bound Operation',
    section: 'DSP Management',
    viewDescription: 'MOH DSP workspace: DSP Received from EPSS, DSP Request to RHB, Breakdown Received from RHB, Breakdown Aggregation by RHB & DSP Aggr. Submitted to EPSS',
    activeTab: 'inventory',
    epssSubTab: 'dsp-moh-2-1',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'inventory:dsp:rhb-breakdown-management',
    label: 'RHB Breakdown Management',
    group: 'Out Bound Operation',
    section: 'DSP Management',
    viewDescription: 'Regional Health Bureau workspace: Breakdown Received from MOH & Submit Breakdown to MOH',
    activeTab: 'inventory',
    epssSubTab: 'dsp-rhb-3-1',
    recommendedRoles: ['region', 'national']
  },
  {
    id: 'inventory:dsp:branches-dsp-management',
    label: 'Branches DSP Management',
    group: 'Out Bound Operation',
    section: 'DSP Management',
    viewDescription: 'EPSS Branch Hub workspace: Received DSP, Analysis & Compare with DSP & DSP Distribution Status',
    activeTab: 'inventory',
    epssSubTab: 'dsp-branches-4-1',
    recommendedRoles: ['hub', 'national']
  },

  // 2. OUT BOUND OPERATION -> Distribution Performance
  {
    id: 'inventory:dist-perf:delivery-rate',
    label: 'Delivery Rate',
    group: 'Out Bound Operation',
    section: 'Distribution Performance',
    viewDescription: 'Delivery completion percentages across hubs, regions, and health facilities',
    activeTab: 'inventory',
    epssSubTab: 'distribution-delivery-rate',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'inventory:dist-perf:remain-soh',
    label: 'Remain SOH',
    group: 'Out Bound Operation',
    section: 'Distribution Performance',
    viewDescription: 'Remaining stock-on-hand balances awaiting dispatch after allocation',
    activeTab: 'inventory',
    epssSubTab: 'distribution-remain-soh',
    recommendedRoles: ['moh', 'hub', 'national']
  },

  // 2. OUT BOUND OPERATION -> Installation Management
  {
    id: 'inventory:install:performance',
    label: 'Installation Performance',
    group: 'Out Bound Operation',
    section: 'Installation Management',
    viewDescription: 'Equipment commissioning progress, site readiness, and installation completion metrics',
    activeTab: 'inventory',
    epssSubTab: 'installation-performance',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'inventory:install:status-record',
    label: 'Installation Status Record',
    group: 'Out Bound Operation',
    section: 'Installation Management',
    viewDescription: 'Facility-by-facility device installation logs, serial numbers, and warranty tracking',
    activeTab: 'inventory',
    epssSubTab: 'installation-status-record',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'inventory:install:payment-status',
    label: 'Payment Status',
    group: 'Out Bound Operation',
    section: 'Installation Management',
    viewDescription: 'Vendor milestone payments tied to verified medical device installation',
    activeTab: 'inventory',
    epssSubTab: 'installation-payment-status',
    recommendedRoles: ['moh', 'national']
  },

  // 3. INBOUND OPERATION (Delivery Status — Inbound & Delivery Stage Only)
  {
    id: 'delivery:cdss:delivery-status',
    label: 'CDSS Delivery Status',
    group: 'Inbound Operation',
    section: 'CDSS Delivery Tracking',
    viewDescription: 'Inbound CDSS shipment and port/warehouse arrival tracking',
    activeTab: 'delivery',
    deliverySubTab: 'cdss',
    epssSubTab: 'cdss-delivery-status',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'delivery:agreement:delivery-rate',
    label: 'Agreement Delivery Rate',
    group: 'Inbound Operation',
    section: 'Agreement Delivery Analytics',
    viewDescription: 'Inbound agreement delivery performance and fulfillment ratios',
    activeTab: 'delivery',
    deliverySubTab: 'agreement',
    epssSubTab: 'agreement-delivery-rate',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'delivery:donation:receiving-status',
    label: 'Donation Receiving Status',
    group: 'Inbound Operation',
    section: 'Donation MD Management',
    viewDescription: 'Donated equipment port clearance and warehouse receiving status',
    activeTab: 'delivery',
    deliverySubTab: 'donation',
    epssSubTab: 'donation-receiving-status',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'delivery:donation:donor-body',
    label: 'Donor & Received Body',
    group: 'Inbound Operation',
    section: 'Donation MD Management',
    viewDescription: 'Partner donor organizations and receiving Ethiopian health institutions',
    activeTab: 'delivery',
    deliverySubTab: 'donation',
    epssSubTab: 'donation-donor-body',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'delivery:donation:analysis',
    label: 'Donation Analysis',
    group: 'Inbound Operation',
    section: 'Donation MD Management',
    viewDescription: 'Summary analytics and visual breakdowns of donated medical devices',
    activeTab: 'delivery',
    deliverySubTab: 'donation',
    epssSubTab: 'donation-analysis',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'delivery:supply',
    label: 'Supply Plan Management',
    group: 'Inbound Operation',
    section: 'Supply Plan',
    viewDescription: 'Multi-year national supply plan schedules and forecast allocations',
    activeTab: 'delivery',
    deliverySubTab: 'supply',
    recommendedRoles: ['moh', 'national']
  },

  // 4. PROCUREMENT MANAGEMENT
  {
    id: 'procurement:md-agreement',
    label: 'Overall Procurement Status',
    group: 'Procurement Management',
    section: 'Procurement Modules',
    viewDescription: '10-column medical device overall procurement status ledger (SAP PO, item, qty, ETB, supplier, owner)',
    activeTab: 'procurement-management',
    deliverySubTab: 'hp',
    epssSubTab: 'hp-procurement-request-list',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:moh-md',
    label: 'MOH MD',
    group: 'Procurement Management',
    section: 'Procurement Modules',
    viewDescription: '12-column MOH Medical Device procurement ledger, POs, bidders, budget sources, and status',
    activeTab: 'procurement-management',
    deliverySubTab: 'moh-md',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:cdss:procurement-status',
    label: 'CDSS Procurement Status',
    group: 'Procurement Management',
    section: 'CDSS Procurement',
    viewDescription: 'Procurement CDSS tender and contract progression view',
    activeTab: 'procurement-management',
    deliverySubTab: 'cdss',
    epssSubTab: 'cdss-procurement-status',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:cdss:committed-demand',
    label: 'CDSS Committed Demand',
    group: 'Procurement Management',
    section: 'CDSS Procurement',
    viewDescription: 'Procurement CDSS committed demand quantities and breakdowns',
    activeTab: 'procurement-management',
    deliverySubTab: 'cdss',
    epssSubTab: 'cdss-committed-demand',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:agreement:list-facility',
    label: 'Agreement Facility List',
    group: 'Procurement Management',
    section: 'Agreement Contracts',
    viewDescription: 'Facility-level allocations under procurement agreements',
    activeTab: 'procurement-management',
    deliverySubTab: 'agreement',
    epssSubTab: 'agreement-list-facility',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:agreement:official-letter',
    label: 'Agreement Official Letter',
    group: 'Procurement Management',
    section: 'Agreement Contracts',
    viewDescription: 'Official agreement authorization letters and documentation',
    activeTab: 'procurement-management',
    deliverySubTab: 'agreement',
    epssSubTab: 'agreement-official-letter',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:agreement:procurement-status',
    label: 'Agreement Financial Management',
    group: 'Procurement Management',
    section: 'Agreement Contracts',
    viewDescription: 'Financial and payment management for agreement-backed medical device orders',
    activeTab: 'procurement-management',
    deliverySubTab: 'agreement',
    epssSubTab: 'agreement-procurement-status',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:national-spec',
    label: 'National Spec',
    group: 'Procurement Management',
    section: 'Procurement Modules',
    viewDescription: 'Standard Ethiopian National Medical Device Technical Specifications registry',
    activeTab: 'procurement-management',
    deliverySubTab: 'national-spec',
    epssSubTab: 'national-spec',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:received-from-dmd',
    label: 'Received from DMD',
    group: 'Procurement Management',
    section: 'Procurement Modules',
    viewDescription: 'Procurement archives received from DMD / EPSS for tendering & contracting',
    activeTab: 'procurement-management',
    deliverySubTab: 'procurement-team',
    epssSubTab: 'procurement-team',
    recommendedRoles: ['national']
  },
  {
    id: 'procurement:proc-received-from-moh',
    label: 'Proc Received From MOH',
    group: 'Procurement Management',
    section: 'Procurement Workflows',
    viewDescription: 'Procurement requests received from the Ministry of Health (MOH)',
    activeTab: 'procurement-management',
    deliverySubTab: 'proc-received-from-moh',
    epssSubTab: 'proc-received-from-moh',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:moh-proc-request-epss',
    label: 'MOH Proc Request TO EPSS',
    group: 'Procurement Management',
    section: 'Procurement Workflows',
    viewDescription: '13-column MOH procurement request table submitted to EPSS with PSM pricing',
    activeTab: 'procurement-management',
    deliverySubTab: 'moh-proc-request-epss',
    epssSubTab: 'moh-proc-request-epss',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:dmd-to-pmd',
    label: 'DMD TO PMD',
    group: 'Procurement Management',
    section: 'Procurement Workflows',
    viewDescription: 'Procurement requisitions transferred from DMD to PMD',
    activeTab: 'procurement-management',
    deliverySubTab: 'dmd-to-pmd',
    epssSubTab: 'dmd-to-pmd',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:dmd-to-mxcd',
    label: 'DMD TO MXCD',
    group: 'Procurement Management',
    section: 'Procurement Workflows',
    viewDescription: 'Procurement items transferred from DMD to MXCD',
    activeTab: 'procurement-management',
    deliverySubTab: 'dmd-to-mxcd',
    epssSubTab: 'dmd-to-mxcd',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:mxcd-to-dmd',
    label: 'MXCD TO DMD',
    group: 'Procurement Management',
    section: 'Procurement Workflows',
    viewDescription: 'Procurement feedback and requests sent from MXCD to DMD',
    activeTab: 'procurement-management',
    deliverySubTab: 'mxcd-to-dmd',
    epssSubTab: 'mxcd-to-dmd',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'procurement:facility-proc-request-epss',
    label: 'Facility Proc request to EPSS',
    group: 'Procurement Management',
    section: 'Procurement Workflows',
    viewDescription: 'Health facility procurement requests submitted to EPSS',
    activeTab: 'procurement-management',
    deliverySubTab: 'facility-proc-request-epss',
    epssSubTab: 'facility-proc-request-epss',
    recommendedRoles: ['moh', 'national']
  },

  // 5. STANDALONE & SETTINGS
  {
    id: 'installation-warranty',
    label: 'Installation & Warranty Management',
    group: 'Standalone & Settings',
    section: 'Standalone Modules',
    viewDescription: 'Dedicated installation tracking, commissioning certificates, and warranty expiry monitoring',
    activeTab: 'installation-warranty',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'contract-management',
    label: 'Contract Management',
    group: 'Standalone & Settings',
    section: 'Standalone Modules',
    viewDescription: 'Supplier contract terms, validity dates, obligations, and SLA monitoring',
    activeTab: 'contract-management',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'outbound-analysis',
    label: 'Analysis (Analytics Hub)',
    group: 'Standalone & Settings',
    section: 'Standalone Modules',
    viewDescription: 'Cross-module visual analytics, equipment distribution trends, and performance charts',
    activeTab: 'outbound-analysis',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'mapping-breakdown',
    label: 'Mapping Breakdown System',
    group: 'Standalone & Settings',
    section: 'Standalone Modules',
    viewDescription: 'Interactive regional & health-facility matrix mapping tool',
    activeTab: 'mapping-breakdown',
    recommendedRoles: ['national']
  },
  {
    id: 'settings:general',
    label: 'Setting: General & Regional',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'Display language (English / Amharic) and asset valuation currency (ETB / USD)',
    activeTab: 'defective',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'settings:appearance',
    label: 'Setting: Appearance & Themes',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'Font scaling, visual contrast presets, and header/sidebar theme selection',
    activeTab: 'defective',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'settings:theme-creator',
    label: 'Setting: Theme Creator (Custom)',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'Build, customize, import, and apply custom color palettes for the workspace',
    activeTab: 'defective',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'settings:thresholds',
    label: 'Setting: Inventory Thresholds',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'Critical low-stock ceiling, reorder warning threshold, expiry notice window & biomedical service interval',
    activeTab: 'defective',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'settings:notifications',
    label: 'Setting: Sound & Notifications',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'Operational audio chime toggles, volume controls, and live auto-sync polling frequency',
    activeTab: 'defective',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'settings:backup',
    label: 'Setting: Backup & Cache',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'Supabase Cloud sync launcher, JSON settings export/restore, cache clearing, and factory reset',
    activeTab: 'defective',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'settings:diagnostics',
    label: 'Setting: System Diagnostics',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'Live system health checks, network round-trip latency, and diagnostic report export',
    activeTab: 'defective',
    recommendedRoles: ['moh', 'region', 'hub', 'national']
  },
  {
    id: 'settings:logs',
    label: 'Setting: Upload Logs',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'Master data spreadsheet upload audit logs, record counts, and source downloads',
    activeTab: 'defective',
    recommendedRoles: ['national']
  },
  {
    id: 'settings:moh-history',
    label: 'Setting: MOH Export History',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'MOH DSP submission & transmission audit history with Excel/PDF/ZIP records',
    activeTab: 'defective',
    recommendedRoles: ['moh', 'national']
  },
  {
    id: 'settings:users',
    label: 'Setting: User & Access Management',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'Manage authorized users, email logins, passwords, branch/region scopes, and sidebar activity permissions',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'settings:upload-center',
    label: 'Setting: Data Upload Center',
    group: 'Standalone & Settings',
    section: 'System Settings',
    viewDescription: 'Centralized Excel/CSV upload hub for master inventory, multiple stock, facilities, procurement, and DSP templates',
    activeTab: 'defective',
    recommendedRoles: []
  },

  // 6. Data Upload Center — Core Master Data & Inventory (5 tools)
  {
    id: 'upload-center:master-inventory',
    label: 'Upload: Master Medical Device Inventory',
    group: 'Data Upload Center',
    section: 'Core Master Data & Inventory',
    viewDescription: 'Upload primary Master Medical Device Inventory spreadsheet (Excel / CSV) to populate master tables and analytics',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:multiple-stock',
    label: 'Upload: Multiple Stock Data',
    group: 'Data Upload Center',
    section: 'Core Master Data & Inventory',
    viewDescription: 'Upload multi-hub stock records, batch numbers, quantities, plant codes, storage locations, and WBS elements',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:hf-list',
    label: 'Upload: Health Facility Master List',
    group: 'Data Upload Center',
    section: 'Core Master Data & Inventory',
    viewDescription: 'Upload Ethiopian health facilities, hospitals, health centers, regions, zones, and delivering hubs',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:material-master',
    label: 'Upload: Material Master Catalog',
    group: 'Data Upload Center',
    section: 'Core Master Data & Inventory',
    viewDescription: 'Upload medical device material master catalog items, product codes, descriptions, and equipment classifications',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:regional-hf',
    label: 'Upload: HF Master Data Regional Mappings',
    group: 'Data Upload Center',
    section: 'Core Master Data & Inventory',
    viewDescription: 'Upload regional health facility hierarchical mappings to update facility regions and institutional rosters',
    activeTab: 'defective',
    recommendedRoles: []
  },

  // 6. Data Upload Center — Inbound & Outbound Warehouse Logistics (2 tools)
  {
    id: 'upload-center:receiving-data',
    label: 'Upload: Receiving Data (GRN / 641)',
    group: 'Data Upload Center',
    section: 'Inbound & Outbound Warehouse Logistics',
    viewDescription: 'Upload warehouse receiving records, movement types (e.g. 641), GRN references, and incoming stock logs',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:distribution-data',
    label: 'Upload: Distribution Data',
    group: 'Data Upload Center',
    section: 'Inbound & Outbound Warehouse Logistics',
    viewDescription: 'Upload health facility distribution ledgers, issue quantities, regional allocations, and SOH consumption logs',
    activeTab: 'defective',
    recommendedRoles: []
  },

  // 6. Data Upload Center — Supply Plan, Agreements, Contracts & Installation (10 tools)
  {
    id: 'upload-center:supply-plan',
    label: 'Upload: Supply Plan (21-Column Matrix)',
    group: 'Data Upload Center',
    section: 'Supply Plan, Agreements, Contracts & Installation',
    viewDescription: 'Upload two-tier MD CDSS Supply Plan covering Demand Status, Tender Status, Contract Status & Action Plan',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:committed-demand',
    label: 'Upload: Committed Demand Management',
    group: 'Data Upload Center',
    section: 'Supply Plan, Agreements, Contracts & Installation',
    viewDescription: 'Upload 10-column Committed Demand spreadsheet with plant, material code, committed/delivered/remaining quantities',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:donation-receiving',
    label: 'Upload: Donation Receiving Status',
    group: 'Data Upload Center',
    section: 'Supply Plan, Agreements, Contracts & Installation',
    viewDescription: 'Upload 10-column Donation Receiving spreadsheet including manufacturer, donor, receiving organization, and value',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:installation-warranty',
    label: 'Upload: Installation & Warranty Management',
    group: 'Data Upload Center',
    section: 'Supply Plan, Agreements, Contracts & Installation',
    viewDescription: 'Upload 52-column installation readiness, commissioning dates, standard/extended warranties & payable tracking',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:program-md-agreement',
    label: 'Upload: Agreement File & MD Agreement',
    group: 'Data Upload Center',
    section: 'Supply Plan, Agreements, Contracts & Installation',
    viewDescription: 'Upload 10-column MD Agreement spreadsheet (SAP PO, Item Description, Unit, Qty, Delivery ETB, Supplier, Device Owner)',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:moh-md-upload',
    label: 'Upload: MOH MD Procurement (12-Column)',
    group: 'Data Upload Center',
    section: 'Supply Plan, Agreements, Contracts & Installation',
    viewDescription: 'Upload 12-column MOH MD spreadsheet (PO, Item Description, FOB Price, Quantity, Bidder, Budget Source, Status)',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:national-spec',
    label: 'Upload: National Spec',
    group: 'Data Upload Center',
    section: 'Supply Plan, Agreements, Contracts & Installation',
    viewDescription: 'Upload National Specification spreadsheets containing item lists and full technical specifications',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:agreement-procurement-status',
    label: 'Upload: Agreement Financial Management',
    group: 'Data Upload Center',
    section: 'Supply Plan, Agreements, Contracts & Installation',
    viewDescription: 'Upload facility agreement financials with contract value, advance payment, additional payment, delivered amount, and remaining balance',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:contract-mgmt',
    label: 'Upload: Contract Management (14-Column)',
    group: 'Data Upload Center',
    section: 'Supply Plan, Agreements, Contracts & Installation',
    viewDescription: 'Upload 14-column contract tracking sheet across all 12 logistics & LC clearance stages',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:agreement-batches',
    label: 'Upload: Multiple Agreement & Batch Datasets',
    group: 'Data Upload Center',
    section: 'Supply Plan, Agreements, Contracts & Installation',
    viewDescription: 'Upload multi-sheet procurement agreement batch files with linked award/agreement letters',
    activeTab: 'defective',
    recommendedRoles: []
  },

  // 6. Data Upload Center — MOH, DSP Workflows, Letters & Supabase (7 tools)
  {
    id: 'upload-center:moh-interlocked',
    label: 'Upload: MOH Interlocked Dual Dataset & Letter',
    group: 'Data Upload Center',
    section: 'MOH, DSP Workflows, Letters & Supabase',
    viewDescription: 'Upload interlocked MoH breakdown datasets paired with Stock-on-Hand records and Ministerial Directive letters',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:mapping-breakdown-system',
    label: 'Upload: Mapping Breakdown System',
    group: 'Data Upload Center',
    section: 'MOH, DSP Workflows, Letters & Supabase',
    viewDescription: 'Upload health facility breakdown allocation spreadsheets for automatic Hub mapping and branch transmittal',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:dsp-request-template',
    label: 'Upload: DSP Request to MOH Template',
    group: 'Data Upload Center',
    section: 'MOH, DSP Workflows, Letters & Supabase',
    viewDescription: 'Upload 10-column DSP Request sheet (Material, Description, Qty, Amount, Valuation, WBS & Budget Source)',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:rhb-individual-breakdown',
    label: 'Upload: Individual RHB Breakdown',
    group: 'Data Upload Center',
    section: 'MOH, DSP Workflows, Letters & Supabase',
    viewDescription: 'Upload an individual Regional Health Bureau facility breakdown Excel file into MOH Regional Aggregation',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:stage4-moh-matrix',
    label: 'Upload: MOH-to-EPSS Breakdown Matrix',
    group: 'Data Upload Center',
    section: 'MOH, DSP Workflows, Letters & Supabase',
    viewDescription: 'Upload two-tier consolidated MOH-to-EPSS facility equipment allocation matrix',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:documents-archive',
    label: 'Upload: Official MoH Letters & Reports',
    group: 'Data Upload Center',
    section: 'MOH, DSP Workflows, Letters & Supabase',
    viewDescription: 'Upload official Ministry of Health directives, ministerial allocation letters, and regional hospital breakdown reports',
    activeTab: 'defective',
    recommendedRoles: []
  },
  {
    id: 'upload-center:sql-sync',
    label: 'Upload: Unified All-Visible Supabase Sync',
    group: 'Data Upload Center',
    section: 'MOH, DSP Workflows, Letters & Supabase',
    viewDescription: 'Push all active tables, inventory items, facilities, receiving, distribution, and DSP records to Supabase Cloud',
    activeTab: 'defective',
    recommendedRoles: []
  }
];

export const ALL_SIDEBAR_ACTIVITY_IDS: string[] = SIDEBAR_ACTIVITY_CATALOG.map(a => a.id);

export const DASHBOARD_ACTIVITY_IDS: string[] = SIDEBAR_ACTIVITY_CATALOG
  .filter(a => a.activeTab === 'dashboard')
  .map(a => a.id);

export const SETTINGS_ACTIVITY_IDS: string[] = SIDEBAR_ACTIVITY_CATALOG
  .filter(a => a.activeTab === 'defective')
  .map(a => a.id);

export const LEGACY_DEFAULT_SETTINGS_ACTIVITY_IDS: string[] = [
  'settings:general',
  'settings:appearance',
  'settings:theme-creator',
  'settings:thresholds',
  'settings:notifications',
  'settings:backup',
  'settings:diagnostics'
];

const LEGACY_STAGE_ACTIVITY_ALIASES: Record<string, string> = {
  'delivery:cdss:procurement-status': 'procurement:cdss:procurement-status',
  'delivery:cdss:committed-demand': 'procurement:cdss:committed-demand',
  'delivery:agreement:list-facility': 'procurement:agreement:list-facility',
  'delivery:agreement:official-letter': 'procurement:agreement:official-letter',
  'delivery:agreement:procurement-status': 'procurement:agreement:procurement-status',
  'procurement:cdss:delivery-status': 'delivery:cdss:delivery-status',
  'procurement:agreement:delivery-rate': 'delivery:agreement:delivery-rate'
};

export function normalizeAllowedActivitiesList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  const hasExplicitSettings = cleaned.some(id => id.startsWith('settings:'));
  const hasExplicitDashboard = cleaned.some(id => id.startsWith('dashboard:'));
  const expanded = new Set<string>();
  for (const id of cleaned) {
    if (id === 'dashboard') {
      if (!hasExplicitDashboard) {
        DASHBOARD_ACTIVITY_IDS.forEach(did => expanded.add(did));
      }
      continue;
    }
    if (id === 'defective') {
      if (!hasExplicitSettings) {
        LEGACY_DEFAULT_SETTINGS_ACTIVITY_IDS.forEach(sid => expanded.add(sid));
      }
      continue;
    }
    const resolvedId = LEGACY_STAGE_ACTIVITY_ALIASES[id] || id;
    if (ALL_SIDEBAR_ACTIVITY_IDS.includes(resolvedId)) {
      expanded.add(resolvedId);
    }
  }
  return Array.from(expanded);
}

export function getDefaultActivitiesForRole(scopeType: AccessScopeType, isAdmin: boolean): string[] {
  if (isAdmin) return [...ALL_SIDEBAR_ACTIVITY_IDS];
  return SIDEBAR_ACTIVITY_CATALOG
    .filter(item => item.recommendedRoles.includes(scopeType))
    .map(item => item.id);
}

export function hasSidebarActivityAccess(
  scope: UserAccessScope | null | undefined,
  activityId: string
): boolean {
  if (!scope) return true;
  if (scope.isAdmin) return true;
  if (
    scope.isReadOnly &&
    (activityId === 'settings:users' ||
      activityId === 'settings:upload-center' ||
      activityId.startsWith('upload-center:'))
  ) {
    return false;
  }
  if (scope.allowedActivities === null) return true;
  if (activityId === 'dashboard') {
    return (
      scope.allowedActivities.includes('dashboard') ||
      scope.allowedActivities.some(id => id.startsWith('dashboard:'))
    );
  }
  if (activityId.startsWith('dashboard:')) {
    if (scope.allowedActivities.includes(activityId)) return true;
    const hasExplicitDashboard = scope.allowedActivities.some(id => id.startsWith('dashboard:'));
    return !hasExplicitDashboard && scope.allowedActivities.includes('dashboard');
  }
  if (activityId === 'defective') {
    return (
      scope.allowedActivities.includes('defective') ||
      scope.allowedActivities.some(
        id => id.startsWith('settings:') || (!scope.isReadOnly && id.startsWith('upload-center:'))
      )
    );
  }
  return scope.allowedActivities.includes(activityId);
}

export function hasSettingsSectionAccess(
  scope: UserAccessScope | null | undefined,
  sectionId: string
): boolean {
  if (!scope || scope.isAdmin) return true;
  if (scope.isReadOnly && (sectionId === 'users' || sectionId === 'upload-center')) {
    return false;
  }
  if (scope.allowedActivities === null) return true;
  const targetId = `settings:${sectionId}`;
  if (scope.allowedActivities.includes(targetId)) return true;
  if (
    sectionId === 'upload-center' &&
    scope.allowedActivities.some(id => id.startsWith('upload-center:'))
  ) {
    return true;
  }
  if (
    scope.allowedActivities.includes('defective') &&
    LEGACY_DEFAULT_SETTINGS_ACTIVITY_IDS.includes(targetId)
  ) {
    return true;
  }
  return false;
}

export function hasUploadCenterToolAccess(
  scope: UserAccessScope | null | undefined,
  toolId: string
): boolean {
  if (!scope || scope.isAdmin) return true;
  if (scope.isReadOnly) return false;
  if (scope.allowedActivities === null) return true;
  if (scope.allowedActivities.includes(`upload-center:${toolId}`)) return true;
  // Backward compatibility: users with legacy blanket `settings:upload-center` and no explicit per-tool grants retain full access
  const hasExplicitUploadTools = scope.allowedActivities.some(id =>
    id.startsWith('upload-center:')
  );
  if (!hasExplicitUploadTools && scope.allowedActivities.includes('settings:upload-center')) {
    return true;
  }
  return false;
}

export function getFirstAllowedRoute(scope: UserAccessScope | null | undefined): {
  activeTab: string;
  epssSubTab?: string;
  deliverySubTab?: DeliverySubTab;
} {
  if (!scope || scope.isAdmin || scope.allowedActivities === null) {
    return { activeTab: 'dashboard' };
  }
  const firstDef = SIDEBAR_ACTIVITY_CATALOG.find(a => scope.allowedActivities!.includes(a.id));
  if (!firstDef) return { activeTab: 'dashboard' };
  return {
    activeTab: firstDef.activeTab,
    epssSubTab: firstDef.epssSubTab,
    deliverySubTab: firstDef.deliverySubTab
  };
}

export function getActivityIdForRoute(
  activeTab: string,
  epssSubTab?: string,
  deliverySubTab?: string
): string | null {
  if (activeTab === 'dashboard') return 'dashboard';
  if (activeTab === 'installation-warranty') return 'installation-warranty';
  if (activeTab === 'contract-management') return 'contract-management';
  if (activeTab === 'outbound-analysis') return 'outbound-analysis';
  if (activeTab === 'mapping-breakdown') return 'mapping-breakdown';
  if (activeTab === 'defective') return 'defective';

  if (activeTab === 'inventory') {
    const sub = String(epssSubTab || '');
    if (sub === 'material-master') return 'inventory:master:material-master';
    if (sub === 'hf-list') return 'inventory:master:hf-list';
    if (sub === 'multiple-stock' || sub === 'inventory-mgmt' || sub === 'master') return 'inventory:stock:multiple-stock';
    if (sub === 'receiving-data') return 'inventory:stock:receiving-data';
    if (sub === 'distribution-data') return 'inventory:stock:distribution-data';
    if (sub === 'head-office-dsp' || sub === 'dsp-request-moh-epss' || sub === 'dsp-aggregation-epss-ho' || sub.startsWith('dsp-ho-')) {
      return 'inventory:dsp:head-office-dsp';
    }
    if (sub === 'moh-osp-management' || sub === 'dsp-breakdown-moh-rhb' || sub === 'dsp-submitted-moh-epss-ho' || sub.startsWith('dsp-moh-')) {
      return 'inventory:dsp:moh-osp-management';
    }
    if (sub === 'rhb-breakdown-management' || sub === 'dsp-submitted-rhb-moh' || sub.startsWith('dsp-rhb-')) {
      return 'inventory:dsp:rhb-breakdown-management';
    }
    if (sub === 'branches-dsp-management' || sub === 'dsp-submitted-epss-branch' || sub.startsWith('dsp-branches-') || sub.startsWith('plant-')) {
      return 'inventory:dsp:branches-dsp-management';
    }
    if (sub === 'distribution' || sub === 'distribution-delivery-rate') return 'inventory:dist-perf:delivery-rate';
    if (sub === 'distribution-remain-soh') return 'inventory:dist-perf:remain-soh';
    if (sub === 'installation' || sub === 'installation-performance' || sub === 'outbound-installation') return 'inventory:install:performance';
    if (sub === 'installation-status-record') return 'inventory:install:status-record';
    if (sub === 'installation-payment-status') return 'inventory:install:payment-status';
    return null;
  }

  if (activeTab === 'delivery') {
    const dSub = String(deliverySubTab || 'cdss');
    const sub = String(epssSubTab || '');
    if (dSub === 'supply') return 'delivery:supply';
    if (dSub === 'cdss') return 'delivery:cdss:delivery-status';
    if (dSub === 'agreement') return 'delivery:agreement:delivery-rate';
    if (dSub === 'donation') {
      if (sub === 'donation-donor-body') return 'delivery:donation:donor-body';
      if (sub === 'donation-analysis') return 'delivery:donation:analysis';
      return 'delivery:donation:receiving-status';
    }
    return null;
  }

  if (activeTab === 'procurement-management' || activeTab === 'procurement') {
    const dSub = String(deliverySubTab || 'hp');
    const sub = String(epssSubTab || '');
    if (dSub === 'hp') return 'procurement:md-agreement';
    if (dSub === 'moh-md') return 'procurement:moh-md';
    if (dSub === 'national-spec') return 'procurement:national-spec';
    if (dSub === 'procurement-team') return 'procurement:received-from-dmd';
    if (dSub === 'proc-received-from-moh') return 'procurement:proc-received-from-moh';
    if (dSub === 'moh-proc-request-epss') return 'procurement:moh-proc-request-epss';
    if (dSub === 'dmd-to-pmd') return 'procurement:dmd-to-pmd';
    if (dSub === 'dmd-to-mxcd') return 'procurement:dmd-to-mxcd';
    if (dSub === 'mxcd-to-dmd') return 'procurement:mxcd-to-dmd';
    if (dSub === 'facility-proc-request-epss') return 'procurement:facility-proc-request-epss';
    if (dSub === 'cdss') {
      if (sub === 'cdss-committed-demand') return 'procurement:cdss:committed-demand';
      return 'procurement:cdss:procurement-status';
    }
    if (dSub === 'agreement') {
      if (sub === 'agreement-official-letter') return 'procurement:agreement:official-letter';
      if (sub === 'agreement-procurement-status') return 'procurement:agreement:procurement-status';
      return 'procurement:agreement:list-facility';
    }
    return null;
  }

  return null;
}

export function isRouteAllowedByScope(
  scope: UserAccessScope | null | undefined,
  activeTab: string,
  epssSubTab?: string,
  deliverySubTab?: string
): boolean {
  if (!scope || scope.isAdmin || scope.allowedActivities === null) return true;
  if (scope.allowedActivities.length === 0) return false;
  if (activeTab === 'dashboard') {
    return hasSidebarActivityAccess(scope, 'dashboard');
  }
  if (activeTab === 'defective') {
    return hasSidebarActivityAccess(scope, 'defective');
  }
  const activityId = getActivityIdForRoute(activeTab, epssSubTab, deliverySubTab);
  if (!activityId) {
    return SIDEBAR_ACTIVITY_CATALOG.some(
      a => a.activeTab === activeTab && scope.allowedActivities!.includes(a.id)
    );
  }
  return scope.allowedActivities.includes(activityId);
}

export const ETHIOPIAN_REGIONS = [
  'Addis Ababa',
  'Afar',
  'Amhara',
  'Benishangul-Gumuz',
  'Central Ethiopia',
  'Dire Dawa',
  'Gambella',
  'Harari',
  'Oromia',
  'Sidama',
  'Somali',
  'South Ethiopia',
  'South West Ethiopia',
  'Tigray'
] as const;

export const ACCESS_ROLE_PRESETS = [
  {
    id: 'admin',
    label: 'System Admin',
    roleValue: 'System Admin',
    defaultIsAdmin: true,
    defaultHub: 'All Hubs & Warehouses (National)',
    description: 'Controls everything across all roles, settings, users, and national data',
    permissionBadge: 'Full Control'
  },
  {
    id: 'national',
    label: 'National Level',
    roleValue: 'National Level',
    defaultIsAdmin: false,
    defaultHub: 'All Hubs & Warehouses (National)',
    description: 'Can edit and upload data for granted activities across all hubs & regions',
    permissionBadge: 'Edit & Upload'
  },
  {
    id: 'region',
    label: 'Regional Level',
    roleValue: 'Regional Level',
    defaultIsAdmin: false,
    defaultHub: 'Region: Oromia',
    description: 'Can edit and upload data for granted activities within assigned region(s)',
    permissionBadge: 'Edit & Upload'
  },
  {
    id: 'branch',
    label: 'Branch Level',
    roleValue: 'Branch Level',
    defaultIsAdmin: false,
    defaultHub: 'Hawassa Hub (Sidama)',
    description: 'Can edit and upload data for granted activities within assigned EPSS branch hub(s)',
    permissionBadge: 'Edit & Upload'
  },
  {
    id: 'viewer',
    label: 'Viewer',
    roleValue: 'Viewer',
    defaultIsAdmin: false,
    defaultHub: 'All Hubs & Warehouses (National)',
    description: 'Read-only access to view assigned data — cannot edit, upload, or delete',
    permissionBadge: 'View Only'
  }
] as const;

export function getPresetIdForRole(role?: string | null, isAdmin?: boolean): 'admin' | 'national' | 'region' | 'branch' | 'viewer' | '' {
  if (isAdmin) return 'admin';
  const r = String(role || '').trim().toLowerCase();
  if (!r) return '';
  if (r === 'admin' || r.includes('system admin') || r.includes('administrator')) return 'admin';
  if (/\b(viewer|auditor|read[\s-]?only)\b/i.test(r)) return 'viewer';
  if (/\b(national|moh|ministry of health|federal)\b/i.test(r)) return 'national';
  if (/\b(region|regional|rhb)\b/i.test(r)) return 'region';
  if (/\b(branch|hub|plant|warehouse)\b/i.test(r)) return 'branch';
  return '';
}

// Maps canonical EPSS branch codes + legacy aliases (AddStockDeviceModal / SAP extracts)
export const HUB_CODE_ALIASES: Record<string, string[]> = {
  AA01: ['AA01'],
  AA02: ['AA02'],
  AD01: ['AD01'],
  AR01: ['AR01'],
  AS01: ['AS01'],
  BD01: ['BD01'],
  DE01: ['DE01', 'DS01'],
  DI01: ['DI01', 'DD01'],
  GA01: ['GA01', 'GB01'],
  GO01: ['GO01', 'GD01'],
  HA01: ['HA01', 'HW01'],
  JI01: ['JI01', 'JM01'],
  JJ01: ['JJ01', 'JG01'],
  KD01: ['KD01', 'KB01'],
  MK01: ['MK01'],
  NB01: ['NB01', 'NG01'],
  NK01: ['NK01'],
  SE01: ['SE01', 'SM01'],
  SH01: ['SH01', 'SH02'],
  HO01: ['HO01']
};

const ALIAS_TO_CANONICAL: Record<string, string> = Object.entries(HUB_CODE_ALIASES).reduce(
  (acc, [canonical, aliases]) => {
    aliases.forEach(alias => {
      acc[alias.toUpperCase()] = canonical;
    });
    return acc;
  },
  {} as Record<string, string>
);

export function getCanonicalPlantCode(code?: string | null): string {
  const cleaned = String(code || '').trim().toUpperCase();
  if (!cleaned) return '';
  if (ALIAS_TO_CANONICAL[cleaned]) return ALIAS_TO_CANONICAL[cleaned];
  // Extract 4-char plant code if embedded inside e.g. "HA01 - Hawassa"
  const tokenMatch = cleaned.match(/\b([A-Z]{2}0[12])\b/);
  if (tokenMatch && ALIAS_TO_CANONICAL[tokenMatch[1]]) {
    return ALIAS_TO_CANONICAL[tokenMatch[1]];
  }
  return cleaned;
}

export function expandPlantAliases(code?: string | null): string[] {
  const canonical = getCanonicalPlantCode(code);
  if (!canonical) return [];
  return HUB_CODE_ALIASES[canonical] || [canonical];
}

// Default EPSS Serving Plants supplying each Ethiopian Region (fallback when Health Facility Master List is not yet loaded)
export const REGION_DEFAULT_SERVING_PLANTS: Record<string, string[]> = {
  'Addis Ababa': ['AA01', 'AA02'],
  'Afar': ['SE01'],
  'Amhara': ['BD01', 'DE01', 'GO01'],
  'Benishangul-Gumuz': ['AS01'],
  'Central Ethiopia': ['HA01', 'AD01', 'AA01', 'AR01'],
  'Dire Dawa': ['DI01'],
  'Gambella': ['GA01'],
  'Harari': ['DI01'],
  'Oromia': ['AD01', 'JI01', 'NB01', 'NK01'],
  'Sidama': ['HA01'],
  'Somali': ['JJ01', 'KD01'],
  'South Ethiopia': ['AR01', 'HA01'],
  'South West Ethiopia': ['JI01', 'AR01'],
  'Tigray': ['MK01', 'SH01']
};

interface HubDefinition {
  label: string;
  canonicalCodes: string[];
  plantCodes: string[];
  keywords: string[];
  regions: string[];
}

const HUB_DEFINITIONS: HubDefinition[] = [
  {
    label: 'EPSS Head Office (HO01)',
    canonicalCodes: ['HO01'],
    plantCodes: ['HO01'],
    keywords: ['head office', 'ho01'],
    regions: ['Addis Ababa', 'Central']
  },
  {
    label: 'Addis Ababa Hub 1 (AA01)',
    canonicalCodes: ['AA01'],
    plantCodes: ['AA01'],
    keywords: ['hub 1', 'aa01'],
    regions: ['Addis Ababa']
  },
  {
    label: 'Addis Ababa Hub 2 (AA02)',
    canonicalCodes: ['AA02'],
    plantCodes: ['AA02'],
    keywords: ['hub 2', 'aa02'],
    regions: ['Addis Ababa']
  },
  {
    label: 'Addis Ababa Central Warehouse',
    canonicalCodes: ['AA01', 'AA02', 'HO01'],
    plantCodes: ['AA01', 'AA02', 'HO01'],
    keywords: ['central warehouse', 'addis ababa'],
    regions: ['Addis Ababa']
  },
  {
    label: 'Adama Hub (Oromia)',
    canonicalCodes: ['AD01'],
    plantCodes: ['AD01'],
    keywords: ['adama', 'ad01'],
    regions: ['Oromia']
  },
  {
    label: 'Arba Minch Hub (South Ethiopia)',
    canonicalCodes: ['AR01'],
    plantCodes: ['AR01'],
    keywords: ['arba minch', 'ar01'],
    regions: ['South Ethiopia']
  },
  {
    label: 'Asosa Hub (Benishangul-Gumuz)',
    canonicalCodes: ['AS01'],
    plantCodes: ['AS01'],
    keywords: ['asosa', 'assosa', 'benishangul', 'as01'],
    regions: ['Benishangul-Gumuz']
  },
  {
    label: 'Bahir Dar Hub (Amhara)',
    canonicalCodes: ['BD01'],
    plantCodes: ['BD01'],
    keywords: ['bahir dar', 'bd01'],
    regions: ['Amhara']
  },
  {
    label: 'Dessie Hub (Amhara)',
    canonicalCodes: ['DE01'],
    plantCodes: ['DE01', 'DS01'],
    keywords: ['dessie', 'de01', 'ds01'],
    regions: ['Amhara']
  },
  {
    label: 'Dire Dawa Hub (Eastern)',
    canonicalCodes: ['DI01'],
    plantCodes: ['DI01', 'DD01'],
    keywords: ['dire dawa', 'eastern', 'di01', 'dd01'],
    regions: ['Dire Dawa', 'Harari']
  },
  {
    label: 'Gambella Hub (Gambella)',
    canonicalCodes: ['GA01'],
    plantCodes: ['GA01', 'GB01'],
    keywords: ['gambella', 'ga01', 'gb01'],
    regions: ['Gambella']
  },
  {
    label: 'Gondar Hub (Amhara)',
    canonicalCodes: ['GO01'],
    plantCodes: ['GO01', 'GD01'],
    keywords: ['gondar', 'go01', 'gd01'],
    regions: ['Amhara']
  },
  {
    label: 'Hawassa Hub (Sidama)',
    canonicalCodes: ['HA01'],
    plantCodes: ['HA01', 'HW01'],
    keywords: ['hawassa', 'sidama', 'ha01', 'hw01'],
    regions: ['Sidama']
  },
  {
    label: 'Jigjiga Hub (Somali)',
    canonicalCodes: ['JJ01'],
    plantCodes: ['JJ01', 'JG01'],
    keywords: ['jigjiga', 'jijiga', 'jj01', 'jg01'],
    regions: ['Somali']
  },
  {
    label: 'Jimma Hub (Oromia)',
    canonicalCodes: ['JI01'],
    plantCodes: ['JI01', 'JM01'],
    keywords: ['jimma', 'ji01', 'jm01'],
    regions: ['Oromia']
  },
  {
    label: 'Kebri-Dehar Hub (Somali)',
    canonicalCodes: ['KD01'],
    plantCodes: ['KD01', 'KB01'],
    keywords: ['kebri', 'kd01', 'kb01'],
    regions: ['Somali']
  },
  {
    label: 'Mekelle Hub (Tigray)',
    canonicalCodes: ['MK01'],
    plantCodes: ['MK01'],
    keywords: ['mekelle', 'mk01'],
    regions: ['Tigray']
  },
  {
    label: 'Negele Hub (Oromia)',
    canonicalCodes: ['NB01'],
    plantCodes: ['NB01', 'NG01'],
    keywords: ['negele', 'nb01', 'ng01'],
    regions: ['Oromia']
  },
  {
    label: 'Nekemte Hub (Oromia)',
    canonicalCodes: ['NK01'],
    plantCodes: ['NK01'],
    keywords: ['nekemte', 'nk01'],
    regions: ['Oromia']
  },
  {
    label: 'Semera Hub (Afar)',
    canonicalCodes: ['SE01'],
    plantCodes: ['SE01', 'SM01'],
    keywords: ['semera', 'afar', 'se01', 'sm01'],
    regions: ['Afar']
  },
  {
    label: 'Shire Hub (Tigray)',
    canonicalCodes: ['SH01'],
    plantCodes: ['SH01', 'SH02'],
    keywords: ['shire', 'sh01', 'sh02'],
    regions: ['Tigray']
  }
];

export const ASSIGNABLE_HUB_LABELS = HUB_DEFINITIONS.map(h => h.label);
export const ASSIGNABLE_REGION_LABELS = ETHIOPIAN_REGIONS.map(r => `Region: ${r}`);

function normalizeText(value?: string | null): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ServingPlantIndex {
  byCode: Record<string, ServingPlantInfo>;
  byRegion: Record<string, ServingPlantInfo[]>;
  hasMasterData: boolean;
}

function formatHubCityName(hubCode: string): string {
  const reg = EPSS_HUBS_REGISTRY.find(h => h.code === hubCode);
  if (!reg) return hubCode;
  if (hubCode === 'HO01') return 'EPSS Head Office';
  if (hubCode === 'AA01') return 'Addis Ababa Hub 1';
  if (hubCode === 'AA02') return 'Addis Ababa Hub 2';
  return reg.address || reg.name || hubCode;
}

function makeServingPlantLabel(code: string, name: string, aliases: string[]): string {
  const extraAliases = aliases.filter(a => a !== code);
  const codeText = extraAliases.length > 0 ? `${code} / ${extraAliases.join(', ')}` : code;
  return `${name} (${codeText})`;
}

export function buildServingPlantIndex(hfListItems: HealthFacilityRecord[] = []): ServingPlantIndex {
  const hfRegions = extractHfRegions(hfListItems);
  const activeRegionCatalog = hfRegions.length > 0 ? hfRegions : Array.from(ETHIOPIAN_REGIONS);
  const byCode: Record<string, ServingPlantInfo> = {};
  const regionPlantCounts: Record<string, Record<string, number>> = {};
  const plantRegionsMap: Record<string, Set<string>> = {};
  const plantFacilityCount: Record<string, number> = {};

  // 1. Seed base entries from official 20 EPSS Hubs
  EPSS_HUBS_REGISTRY.forEach(hub => {
    const aliases = HUB_CODE_ALIASES[hub.code] || [hub.code];
    const cityName = formatHubCityName(hub.code);
    const defaultRegions = (hub.code === 'DI01' ? ['Dire Dawa', 'Harari'] : [hub.region])
      .map(r => (hfRegions.length > 0 ? resolveHfRegionName(r, hfRegions) : r))
      .filter(Boolean);
    byCode[hub.code] = {
      code: hub.code,
      aliases,
      name: cityName,
      label: makeServingPlantLabel(hub.code, cityName, aliases),
      primaryRegion: defaultRegions[0] || '',
      servedRegions: defaultRegions,
      facilityCount: 0,
      source: 'registry'
    };
    plantRegionsMap[hub.code] = new Set(byCode[hub.code].servedRegions.filter(Boolean));
    plantFacilityCount[hub.code] = 0;
  });

  // 2. Enrich with live Health Facility Master List relationships (region <-> deliveringPlant)
  let validHfCount = 0;
  hfListItems.forEach(hf => {
    const rawPlant = hf.deliveringPlant || hf.plant || hf.hub || '';
    const canonicalCode = getCanonicalPlantCode(rawPlant);
    if (!canonicalCode) return;

    validHfCount += 1;
    plantFacilityCount[canonicalCode] = (plantFacilityCount[canonicalCode] || 0) + 1;

    const rawReg = (hf.region || '').trim();
    const matchedHfRegion = hfRegions.length > 0
      ? resolveHfRegionName(rawReg, hfRegions)
      : (ETHIOPIAN_REGIONS.find(er => regionNamesMatch(rawReg, er)) || rawReg);

    if (!byCode[canonicalCode]) {
      const aliases = expandPlantAliases(canonicalCode);
      const cityName = (hf.deliveringPlantDescr || '').trim() || formatHubCityName(canonicalCode);
      byCode[canonicalCode] = {
        code: canonicalCode,
        aliases,
        name: cityName,
        label: makeServingPlantLabel(canonicalCode, cityName, aliases),
        primaryRegion: matchedHfRegion || '',
        servedRegions: [],
        facilityCount: 0,
        source: 'master-hf'
      };
      plantRegionsMap[canonicalCode] = new Set();
    }

    if (matchedHfRegion) {
      if (!plantRegionsMap[canonicalCode]) plantRegionsMap[canonicalCode] = new Set();
      plantRegionsMap[canonicalCode].add(matchedHfRegion);

      if (!regionPlantCounts[matchedHfRegion]) regionPlantCounts[matchedHfRegion] = {};
      regionPlantCounts[matchedHfRegion][canonicalCode] =
        (regionPlantCounts[matchedHfRegion][canonicalCode] || 0) + 1;
    }
  });

  // Finalize per-plant metrics
  Object.keys(byCode).forEach(code => {
    const count = plantFacilityCount[code] || 0;
    const liveRegions = Array.from(plantRegionsMap[code] || []).filter(Boolean);
    byCode[code] = {
      ...byCode[code],
      facilityCount: count,
      servedRegions: liveRegions.length > 0 ? liveRegions : byCode[code].servedRegions,
      source: count > 0 ? 'master-hf' : 'registry'
    };
  });

  // 3. Build region -> serving plants index strictly organized by HF regions when Master HF data exists
  const byRegion: Record<string, ServingPlantInfo[]> = {};
  activeRegionCatalog.forEach(region => {
    const liveCounts = regionPlantCounts[region];
    if (liveCounts && Object.keys(liveCounts).length > 0) {
      byRegion[region] = Object.entries(liveCounts)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([code, regionFacilityCount]) => {
          const base = byCode[code];
          return {
            ...base,
            facilityCount: regionFacilityCount,
            source: 'master-hf' as const
          };
        });
    } else if (hfRegions.length === 0) {
      const defaults = REGION_DEFAULT_SERVING_PLANTS[region] || [];
      byRegion[region] = defaults
        .map(code => byCode[code])
        .filter(Boolean)
        .map(info => ({ ...info, source: 'registry' as const }));
    } else {
      byRegion[region] = [];
    }
  });

  return {
    byCode,
    byRegion,
    hasMasterData: validHfCount > 0
  };
}

function buildKeywordsFromPlants(plants: ServingPlantInfo[], extraRegions: string[] = []): string[] {
  const kw = new Set<string>();
  plants.forEach(p => {
    p.aliases.forEach(a => kw.add(normalizeText(a)));
    if (p.name && p.name.length >= 3) kw.add(normalizeText(p.name));
  });
  extraRegions.forEach(r => {
    if (r && r.length >= 3) kw.add(normalizeText(r));
  });
  return Array.from(kw).filter(Boolean);
}

export interface AssignableRegionSummary {
  value: string;       // e.g. 'Region: Oromia'
  region: string;      // e.g. 'Oromia'
  servingPlants: ServingPlantInfo[];
  facilityCount: number;
  source: 'master-hf' | 'registry';
}

export function getAssignableRegionSummaries(
  hfListItems: HealthFacilityRecord[] = []
): AssignableRegionSummary[] {
  const index = buildServingPlantIndex(hfListItems);
  const hfRegions = extractHfRegions(hfListItems);
  const regions = hfRegions.length > 0 ? hfRegions : Array.from(ETHIOPIAN_REGIONS);
  return regions.map(region => {
    const plants = index.byRegion[region] || [];
    const totalHfs = plants.reduce((s, p) => s + p.facilityCount, 0);
    return {
      value: `Region: ${region}`,
      region,
      servingPlants: plants,
      facilityCount: totalHfs,
      source: plants.some(p => p.source === 'master-hf') ? 'master-hf' : 'registry'
    };
  });
}

export interface AssignableHubSummary {
  label: string;
  canonicalCodes: string[];
  plantCodes: string[];
  servingPlants: ServingPlantInfo[];
  servedRegions: string[];
  facilityCount: number;
  source: 'master-hf' | 'registry';
}

export function getAssignableHubSummaries(
  hfListItems: HealthFacilityRecord[] = []
): AssignableHubSummary[] {
  const index = buildServingPlantIndex(hfListItems);
  const hfRegions = extractHfRegions(hfListItems);
  return HUB_DEFINITIONS.map(def => {
    const plants = def.canonicalCodes.map(c => index.byCode[c]).filter(Boolean);
    const regionsSet = new Set<string>(
      hfRegions.length > 0
        ? def.regions.map(r => resolveHfRegionName(r, hfRegions)).filter(Boolean)
        : def.regions
    );
    let totalHfs = 0;
    plants.forEach(p => {
      totalHfs += p.facilityCount;
      if (p.source === 'master-hf') {
        p.servedRegions.forEach(r => {
          const resolved = hfRegions.length > 0 ? resolveHfRegionName(r, hfRegions) : r;
          if (resolved) regionsSet.add(resolved);
        });
      }
    });
    return {
      label: def.label,
      canonicalCodes: def.canonicalCodes,
      plantCodes: def.plantCodes,
      servingPlants: plants,
      servedRegions: Array.from(regionsSet),
      facilityCount: totalHfs,
      source: plants.some(p => p.source === 'master-hf') ? 'master-hf' : 'registry'
    };
  });
}

export function resolveUserAccessScope(
  user: AuthUser | null | undefined,
  hfListItems: HealthFacilityRecord[] = []
): UserAccessScope {
  const index = buildServingPlantIndex(hfListItems);
  const hfRegions = extractHfRegions(hfListItems);
  const activeRegionCatalog = hfRegions.length > 0 ? hfRegions : Array.from(ETHIOPIAN_REGIONS);

  if (!user) {
    const allPlants = Object.values(index.byCode);
    return {
      isNational: true,
      scopeType: 'national',
      roleLevel: 'viewer',
      assignedLabel: 'All Hubs & Warehouses (National)',
      roleLabel: 'Guest',
      plantCodes: [],
      canonicalPlantCodes: allPlants.map(p => p.code),
      plantKeywords: [],
      regions: [],
      servingPlants: allPlants,
      servedFacilityCount: allPlants.reduce((s, p) => s + p.facilityCount, 0),
      hasMasterHfPlantData: index.hasMasterData,
      canManageUsers: false,
      isAdmin: false,
      isReadOnly: true,
      canEdit: false,
      canUpload: false,
      allowedActivities: null,
      hasExplicitActivityConfig: false
    };
  }

  const explicitActivities = normalizeAllowedActivitiesList(user.allowedActivities);
  const hasExplicitActivityConfig = Boolean(explicitActivities);

  const roleStr = String(user.role || 'Viewer').trim();
  const roleLower = roleStr.toLowerCase();
  const isAdmin = Boolean(
    user.isAdmin ||
      roleLower === 'admin' ||
      roleLower.includes('system admin') ||
      roleLower.includes('administrator')
  );
  const isReadOnly = isViewerRole(roleStr, isAdmin);
  const canEdit = !isReadOnly;
  const canUpload = !isReadOnly;
  const sanitizeActivities = (list: string[] | null): string[] | null => {
    if (!list) return null;
    return isReadOnly ? stripViewerRestrictedActivities(list) : list;
  };
  const canManageUsers =
    !isReadOnly &&
    (isAdmin || Boolean(explicitActivities && explicitActivities.includes('settings:users')));

  const rawHub = String(user.hub || '').trim();
  const hubNorm = normalizeText(rawHub);
  const hubTokens = rawHub
    .split(/[,;|]+/)
    .map(t => t.trim())
    .filter(Boolean);
  const isMohRole = /\bmoh\b|ministry of health/i.test(roleStr);
  const isMohHub = /\bmoh\b|ministry of health/i.test(hubNorm);
  const isNationalHubAssignment = !rawHub || hubNorm.includes('all hubs') || hubNorm.includes('national');

  // Role-based MOH Federal Scoping: scoped to 2. MOH DSP Management (2.1-2.5) with full 20-plant visibility
  if (!isAdmin && (isMohHub || (isMohRole && isNationalHubAssignment))) {
    const allPlants = Object.values(index.byCode);
    const resolvedMohRoleLevel: RoleLevel = isReadOnly ? 'viewer' : 'national';
    return {
      isNational: true,
      scopeType: 'moh',
      roleLevel: resolvedMohRoleLevel,
      assignedLabel: isMohHub ? rawHub : 'Ministry of Health (MOH Federal)',
      roleLabel: roleStr,
      plantCodes: [],
      canonicalPlantCodes: allPlants.map(p => p.code),
      plantKeywords: ['moh', 'ministry of health'],
      regions: [...activeRegionCatalog],
      servingPlants: allPlants,
      servedFacilityCount: allPlants.reduce((s, p) => s + p.facilityCount, 0),
      hasMasterHfPlantData: index.hasMasterData,
      canManageUsers,
      isAdmin: false,
      isReadOnly,
      canEdit,
      canUpload,
      allowedActivities: sanitizeActivities(
        explicitActivities ?? getDefaultActivitiesForRole('moh', false)
      ),
      hasExplicitActivityConfig
    };
  }

  // Admins or explicit National assignments get full national visibility across all 20 serving plants
  if (isAdmin || isNationalHubAssignment) {
    const allPlants = Object.values(index.byCode);
    const resolvedNatRoleLevel: RoleLevel = isAdmin
      ? 'admin'
      : isReadOnly
      ? 'viewer'
      : 'national';
    return {
      isNational: true,
      scopeType: 'national',
      roleLevel: resolvedNatRoleLevel,
      assignedLabel: rawHub || 'All Hubs & Warehouses (National)',
      roleLabel: roleStr,
      plantCodes: [],
      canonicalPlantCodes: allPlants.map(p => p.code),
      plantKeywords: [],
      regions: [],
      servingPlants: allPlants,
      servedFacilityCount: allPlants.reduce((s, p) => s + p.facilityCount, 0),
      hasMasterHfPlantData: index.hasMasterData,
      canManageUsers,
      isAdmin,
      isReadOnly,
      canEdit,
      canUpload,
      allowedActivities: isAdmin ? null : sanitizeActivities(explicitActivities ?? null),
      hasExplicitActivityConfig
    };
  }

  const isRhbRole = /\b(rhb|regional|region)\b|regional health bureau/i.test(roleLower);

  // Multi-selection support: when user.hub contains multiple comma/semicolon/pipe-separated Regions, Hubs, or Plant codes
  if (hubTokens.length > 1) {
    const mergedPlantsByCode: Record<string, ServingPlantInfo> = {};
    const mergedPlantCodes = new Set<string>();
    const mergedKeywords = new Set<string>();
    const selectedRegions = new Set<string>();
    const inferredRegions = new Set<string>();
    const selectedHubLabels: string[] = [];

    for (const token of hubTokens) {
      const tokenNorm = normalizeText(token);
      if (!tokenNorm) continue;

      const strippedReg = token.replace(/^(region|rhb)\s*[:\-]\s*/i, '').trim();
      const isRegPrefix = /^(region|rhb)\s*[:\-]/i.test(token);
      const tokenRegion = activeRegionCatalog.find(r => {
        const rNorm = normalizeText(r);
        const sNorm = normalizeText(strippedReg);
        if (sNorm === rNorm) return true;
        return isRegPrefix ? regionNamesMatch(strippedReg, r) : false;
      });

      if (tokenRegion && (isRegPrefix || (!tokenNorm.includes('hub') && !tokenNorm.includes('warehouse')))) {
        selectedRegions.add(tokenRegion);
        const regPlants = index.byRegion[tokenRegion] || [];
        regPlants.forEach(p => {
          mergedPlantsByCode[p.code] = p;
          p.aliases.forEach(a => mergedPlantCodes.add(a));
        });
        buildKeywordsFromPlants(regPlants, [tokenRegion]).forEach(kw => mergedKeywords.add(kw));
        continue;
      }

      const tokenHub =
        HUB_DEFINITIONS.find(def => normalizeText(def.label) === tokenNorm) ||
        HUB_DEFINITIONS.find(def =>
          def.plantCodes.some(code => new RegExp(`\\b${code.toLowerCase()}\\b`).test(tokenNorm))
        ) ||
        HUB_DEFINITIONS.find(def => def.keywords.some(kw => tokenNorm.includes(kw)));

      if (tokenHub) {
        selectedHubLabels.push(tokenHub.label);
        tokenHub.plantCodes.forEach(c => mergedPlantCodes.add(c));
        tokenHub.keywords.forEach(kw => mergedKeywords.add(kw));
        const hubPlants = tokenHub.canonicalCodes.map(c => index.byCode[c]).filter(Boolean);
        hubPlants.forEach(p => {
          mergedPlantsByCode[p.code] = p;
          p.aliases.forEach(a => mergedPlantCodes.add(a));
          if (p.source === 'master-hf') {
            p.servedRegions.forEach(r => {
              const resolved = hfRegions.length > 0 ? resolveHfRegionName(r, hfRegions) : r;
              if (resolved) inferredRegions.add(resolved);
            });
          }
        });
        tokenHub.regions.forEach(r => {
          const resolved = hfRegions.length > 0 ? resolveHfRegionName(r, hfRegions) : r;
          if (resolved) inferredRegions.add(resolved);
        });
        buildKeywordsFromPlants(hubPlants).forEach(kw => mergedKeywords.add(kw));
        continue;
      }

      const canonicalFromToken = getCanonicalPlantCode(token);
      const regHub =
        EPSS_HUBS_REGISTRY.find(h => h.code === canonicalFromToken) ||
        EPSS_HUBS_REGISTRY.find(h => {
          const codeLower = h.code.toLowerCase();
          const addrLower = normalizeText(h.address || '');
          return tokenNorm.includes(codeLower) || (addrLower && tokenNorm.includes(addrLower));
        });

      if (regHub) {
        selectedHubLabels.push(`${regHub.address || regHub.name} Hub (${regHub.code})`);
        const plantInfo = index.byCode[regHub.code];
        if (plantInfo) {
          mergedPlantsByCode[plantInfo.code] = plantInfo;
          plantInfo.aliases.forEach(a => mergedPlantCodes.add(a));
          if (plantInfo.source === 'master-hf') {
            plantInfo.servedRegions.forEach(r => {
              const resolved = hfRegions.length > 0 ? resolveHfRegionName(r, hfRegions) : r;
              if (resolved) inferredRegions.add(resolved);
            });
          }
        }
        (HUB_CODE_ALIASES[regHub.code] || [regHub.code]).forEach(c => mergedPlantCodes.add(c));
        const resolvedRegHubRegion = hfRegions.length > 0 ? resolveHfRegionName(regHub.region, hfRegions) : regHub.region;
        if (resolvedRegHubRegion) inferredRegions.add(resolvedRegHubRegion);
        mergedKeywords.add(normalizeText(regHub.address || regHub.name));
        mergedKeywords.add(regHub.code.toLowerCase());
        continue;
      }

      const fallbackReg = activeRegionCatalog.find(r => regionNamesMatch(token, r));
      if (fallbackReg) {
        selectedRegions.add(fallbackReg);
        const regPlants = index.byRegion[fallbackReg] || [];
        regPlants.forEach(p => {
          mergedPlantsByCode[p.code] = p;
          p.aliases.forEach(a => mergedPlantCodes.add(a));
        });
        buildKeywordsFromPlants(regPlants, [fallbackReg]).forEach(kw => mergedKeywords.add(kw));
        continue;
      }

      if (canonicalFromToken && index.byCode[canonicalFromToken]) {
        const plantInfo = index.byCode[canonicalFromToken];
        mergedPlantsByCode[plantInfo.code] = plantInfo;
        plantInfo.aliases.forEach(a => mergedPlantCodes.add(a));
        selectedHubLabels.push(plantInfo.label);
      } else {
        mergedPlantCodes.add(token.toUpperCase());
        mergedKeywords.add(tokenNorm);
        selectedHubLabels.push(token);
      }
    }

    const servingPlants = Object.values(mergedPlantsByCode);
    const canonicalPlantCodes = servingPlants.map(p => p.code);
    const finalRegions =
      selectedRegions.size > 0
        ? Array.from(selectedRegions)
        : Array.from(inferredRegions);
    const useRegionScope =
      selectedRegions.size > 0 && (selectedHubLabels.length === 0 || isRhbRole);
    const scopeType: AccessScopeType = useRegionScope ? 'region' : 'hub';

    const assignedLabel =
      useRegionScope && selectedRegions.size > 0
        ? `${Array.from(selectedRegions).join(', ')} RHB`
        : selectedHubLabels.length > 0 && selectedHubLabels.length <= 2 && selectedRegions.size === 0
        ? selectedHubLabels.join(' + ')
        : `${servingPlants.length || hubTokens.length} Selected (${[...Array.from(selectedRegions), ...canonicalPlantCodes].slice(0, 4).join(', ')}${canonicalPlantCodes.length + selectedRegions.size > 4 ? '…' : ''})`;

    return {
      isNational: false,
      scopeType,
      roleLevel: isReadOnly ? 'viewer' : scopeType === 'region' ? 'region' : 'branch',
      assignedLabel,
      roleLabel: roleStr,
      plantCodes: Array.from(mergedPlantCodes),
      canonicalPlantCodes,
      plantKeywords: Array.from(mergedKeywords),
      regions: finalRegions,
      servingPlants,
      servedFacilityCount: servingPlants.reduce((s, p) => s + p.facilityCount, 0),
      hasMasterHfPlantData: servingPlants.some(p => p.source === 'master-hf'),
      canManageUsers,
      isAdmin: false,
      isReadOnly,
      canEdit,
      canUpload,
      allowedActivities: sanitizeActivities(explicitActivities ?? null),
      hasExplicitActivityConfig
    };
  }

  // 1. Explicit "Region: <Name>" or "RHB: <Name>" or matching Ethiopian Region name directly
  const strippedRegion = rawHub.replace(/^(region|rhb)\s*[:\-]\s*/i, '').trim();
  const isExplicitRegionPrefix = /^(region|rhb)\s*[:\-]/i.test(rawHub);
  const matchedRegion = activeRegionCatalog.find(r => {
    const rNorm = normalizeText(r);
    const sNorm = normalizeText(strippedRegion);
    if (sNorm === rNorm) return true;
    if (isExplicitRegionPrefix) {
      return regionNamesMatch(strippedRegion, r);
    }
    return false;
  });

  if (matchedRegion && (isExplicitRegionPrefix || (!hubNorm.includes('hub') && !hubNorm.includes('warehouse')))) {
    const servingPlants = index.byRegion[matchedRegion] || [];
    const canonicalPlantCodes = servingPlants.map(p => p.code);
    const plantCodes = Array.from(new Set(servingPlants.flatMap(p => p.aliases)));
    const plantKeywords = buildKeywordsFromPlants(servingPlants, [matchedRegion]);
    const servedFacilityCount = servingPlants.reduce((s, p) => s + p.facilityCount, 0);

    return {
      isNational: false,
      scopeType: 'region',
      roleLevel: isReadOnly ? 'viewer' : 'region',
      assignedLabel: `${matchedRegion} RHB`,
      roleLabel: roleStr,
      plantCodes,
      canonicalPlantCodes,
      plantKeywords,
      regions: [matchedRegion],
      servingPlants,
      servedFacilityCount,
      hasMasterHfPlantData: servingPlants.some(p => p.source === 'master-hf'),
      canManageUsers,
      isAdmin: false,
      isReadOnly,
      canEdit,
      canUpload,
      allowedActivities: sanitizeActivities(explicitActivities ?? null),
      hasExplicitActivityConfig
    };
  }

  // 2. Match against known EPSS Hubs (exact label first, then exact plant code token, then keyword)
  const matchedHub =
    HUB_DEFINITIONS.find(def => normalizeText(def.label) === hubNorm) ||
    HUB_DEFINITIONS.find(def =>
      def.plantCodes.some(code => new RegExp(`\\b${code.toLowerCase()}\\b`).test(hubNorm))
    ) ||
    HUB_DEFINITIONS.find(def => def.keywords.some(kw => hubNorm.includes(kw)));

  if (matchedHub) {
    if (isRhbRole) {
      const primaryRegion = matchedHub.regions[0];
      const regionalServingPlants = index.byRegion[primaryRegion] || [];
      const hubPlants = matchedHub.canonicalCodes.map(c => index.byCode[c]).filter(Boolean);
      const mergedByCode: Record<string, ServingPlantInfo> = {};
      [...regionalServingPlants, ...hubPlants].forEach(p => {
        mergedByCode[p.code] = p;
      });
      const servingPlants = Object.values(mergedByCode);
      const plantCodes = Array.from(new Set(servingPlants.flatMap(p => p.aliases)));
      const plantKeywords = Array.from(
        new Set([...matchedHub.keywords, ...buildKeywordsFromPlants(servingPlants, [primaryRegion])])
      );

      return {
        isNational: false,
        scopeType: 'region',
        roleLevel: isReadOnly ? 'viewer' : 'region',
        assignedLabel: `${primaryRegion} RHB`,
        roleLabel: roleStr,
        plantCodes,
        canonicalPlantCodes: servingPlants.map(p => p.code),
        plantKeywords,
        regions: [primaryRegion],
        servingPlants,
        servedFacilityCount: regionalServingPlants.reduce((s, p) => s + p.facilityCount, 0),
        hasMasterHfPlantData: servingPlants.some(p => p.source === 'master-hf'),
        canManageUsers,
        isAdmin: false,
        isReadOnly,
        canEdit,
        canUpload,
        allowedActivities: sanitizeActivities(explicitActivities ?? null),
        hasExplicitActivityConfig
      };
    }

    const servingPlants = matchedHub.canonicalCodes.map(c => index.byCode[c]).filter(Boolean);
    const regionsSet = new Set<string>(
      hfRegions.length > 0
        ? matchedHub.regions.map(r => resolveHfRegionName(r, hfRegions)).filter(Boolean)
        : matchedHub.regions
    );
    let servedFacilityCount = 0;
    servingPlants.forEach(p => {
      servedFacilityCount += p.facilityCount;
      if (p.source === 'master-hf') {
        p.servedRegions.forEach(r => {
          const resolved = hfRegions.length > 0 ? resolveHfRegionName(r, hfRegions) : r;
          if (resolved) regionsSet.add(resolved);
        });
      }
    });

    return {
      isNational: false,
      scopeType: 'hub',
      roleLevel: isReadOnly ? 'viewer' : 'branch',
      assignedLabel: matchedHub.label,
      roleLabel: roleStr,
      plantCodes: matchedHub.plantCodes,
      canonicalPlantCodes: matchedHub.canonicalCodes,
      plantKeywords: Array.from(new Set([...matchedHub.keywords, ...buildKeywordsFromPlants(servingPlants)])),
      regions: Array.from(regionsSet),
      servingPlants,
      servedFacilityCount,
      hasMasterHfPlantData: servingPlants.some(p => p.source === 'master-hf'),
      canManageUsers,
      isAdmin: false,
      isReadOnly,
      canEdit,
      canUpload,
      allowedActivities: sanitizeActivities(explicitActivities ?? null),
      hasExplicitActivityConfig
    };
  }

  // 3. Fallback: match against EPSS_HUBS_REGISTRY directly by code/alias/address
  const canonicalFromText = getCanonicalPlantCode(rawHub);
  const registryHub =
    EPSS_HUBS_REGISTRY.find(h => h.code === canonicalFromText) ||
    EPSS_HUBS_REGISTRY.find(h => {
      const codeLower = h.code.toLowerCase();
      const addrLower = normalizeText(h.address || '');
      return hubNorm.includes(codeLower) || (addrLower && hubNorm.includes(addrLower));
    });

  if (registryHub) {
    const plantInfo = index.byCode[registryHub.code];
    const servingPlants = plantInfo ? [plantInfo] : [];
    const plantCodes = HUB_CODE_ALIASES[registryHub.code] || [registryHub.code];
    const resolvedBaseRegion = hfRegions.length > 0 ? resolveHfRegionName(registryHub.region, hfRegions) : registryHub.region;
    const regionsSet = new Set<string>(resolvedBaseRegion ? [resolvedBaseRegion] : []);
    if (plantInfo?.source === 'master-hf') {
      plantInfo.servedRegions.forEach(r => {
        const resolved = hfRegions.length > 0 ? resolveHfRegionName(r, hfRegions) : r;
        if (resolved) regionsSet.add(resolved);
      });
    }

    return {
      isNational: false,
      scopeType: 'hub',
      roleLevel: isReadOnly ? 'viewer' : 'branch',
      assignedLabel: `${registryHub.address || registryHub.name} Hub (${registryHub.code})`,
      roleLabel: roleStr,
      plantCodes,
      canonicalPlantCodes: [registryHub.code],
      plantKeywords: Array.from(
        new Set([normalizeText(registryHub.address || registryHub.name), registryHub.code.toLowerCase(), ...plantCodes.map(c => c.toLowerCase())])
      ),
      regions: Array.from(regionsSet),
      servingPlants,
      servedFacilityCount: plantInfo?.facilityCount || 0,
      hasMasterHfPlantData: plantInfo?.source === 'master-hf',
      canManageUsers,
      isAdmin: false,
      isReadOnly,
      canEdit,
      canUpload,
      allowedActivities: sanitizeActivities(explicitActivities ?? null),
      hasExplicitActivityConfig
    };
  }

  // 4. Fallback: generic region/keyword match from rawHub text
  const fallbackRegion = activeRegionCatalog.find(r => regionNamesMatch(rawHub, r));
  if (fallbackRegion) {
    const servingPlants = index.byRegion[fallbackRegion] || [];
    return {
      isNational: false,
      scopeType: 'region',
      roleLevel: isReadOnly ? 'viewer' : 'region',
      assignedLabel: `${fallbackRegion} RHB`,
      roleLabel: roleStr,
      plantCodes: Array.from(new Set(servingPlants.flatMap(p => p.aliases))),
      canonicalPlantCodes: servingPlants.map(p => p.code),
      plantKeywords: buildKeywordsFromPlants(servingPlants, [fallbackRegion]),
      regions: [fallbackRegion],
      servingPlants,
      servedFacilityCount: servingPlants.reduce((s, p) => s + p.facilityCount, 0),
      hasMasterHfPlantData: servingPlants.some(p => p.source === 'master-hf'),
      canManageUsers,
      isAdmin: false,
      isReadOnly,
      canEdit,
      canUpload,
      allowedActivities: sanitizeActivities(explicitActivities ?? null),
      hasExplicitActivityConfig
    };
  }

  const fallbackAliases = expandPlantAliases(rawHub.toUpperCase());
  const fallbackCanonical = getCanonicalPlantCode(rawHub.toUpperCase());
  return {
    isNational: false,
    scopeType: 'hub',
    roleLevel: isReadOnly ? 'viewer' : 'branch',
    assignedLabel: rawHub,
    roleLabel: roleStr,
    plantCodes: fallbackAliases.length > 0 ? fallbackAliases : [rawHub.toUpperCase()],
    canonicalPlantCodes: fallbackCanonical ? [fallbackCanonical] : [rawHub.toUpperCase()],
    plantKeywords: [hubNorm],
    regions: [],
    servingPlants: index.byCode[fallbackCanonical] ? [index.byCode[fallbackCanonical]] : [],
    servedFacilityCount: index.byCode[fallbackCanonical]?.facilityCount || 0,
    hasMasterHfPlantData: Boolean(index.byCode[fallbackCanonical]?.source === 'master-hf'),
    canManageUsers,
    isAdmin: false,
    isReadOnly,
    canEdit,
    canUpload,
    allowedActivities: sanitizeActivities(explicitActivities ?? null),
    hasExplicitActivityConfig
  };
}

function matchesPlantCodeOrKeyword(value: string | undefined | null, scope: UserAccessScope): boolean {
  if (!value) return false;
  const upper = String(value).trim().toUpperCase();
  const norm = normalizeText(value);
  if (scope.plantCodes.some(code => upper === code || upper.startsWith(code) || upper.includes(code))) {
    return true;
  }
  const canonical = getCanonicalPlantCode(upper);
  if (canonical && scope.canonicalPlantCodes.includes(canonical)) {
    return true;
  }
  if (scope.plantKeywords.some(kw => kw.length >= 3 && norm.includes(kw))) {
    return true;
  }
  return false;
}

export function matchesRegionText(value: string | undefined | null, scope: UserAccessScope): boolean {
  if (!value || scope.regions.length === 0) return false;
  return scope.regions.some(region => regionNamesMatch(value, region));
}

export function scopeItems(
  items: MedicalDeviceItem[],
  scope: UserAccessScope,
  hfListItems: HealthFacilityRecord[] = []
): MedicalDeviceItem[] {
  if (scope.isNational) return items;

  const scopedFacilities = new Set(
    scopeHealthFacilities(hfListItems, scope).map(hf => normalizeText(hf.customerDescription))
  );

  return items.filter(item => {
    if (matchesPlantCodeOrKeyword(item.plant, scope) || matchesPlantCodeOrKeyword(item.plantName, scope)) {
      return true;
    }
    const itemRegion = (item as any).region || item.additionalAttributes?.region || '';
    if (matchesRegionText(itemRegion, scope) || matchesRegionText(item.plantName, scope)) {
      return scope.scopeType === 'region' || !item.plant;
    }
    const resp = normalizeText(item.responsibleBody);
    if (scopedFacilities.size > 0 && resp && scopedFacilities.has(resp)) {
      return true;
    }
    return false;
  });
}

export function scopeMultipleStock(
  records: MultipleStockRecord[],
  scope: UserAccessScope
): MultipleStockRecord[] {
  if (scope.isNational) return records;
  return records.filter(rec => matchesPlantCodeOrKeyword(rec.plant, scope));
}

export function scopeReceiving(
  records: ReceivingDataRecord[],
  scope: UserAccessScope
): ReceivingDataRecord[] {
  if (scope.isNational) return records;
  return records.filter(rec => matchesPlantCodeOrKeyword(rec.plant, scope));
}

export function scopeDistribution(
  records: DistributionDataRecord[],
  scope: UserAccessScope,
  hfListItems: HealthFacilityRecord[] = []
): DistributionDataRecord[] {
  if (scope.isNational) return records;

  const facilityMap = new Map<string, HealthFacilityRecord>();
  hfListItems.forEach(hf => {
    const nameKey = normalizeText(hf.customerDescription);
    if (nameKey) facilityMap.set(nameKey, hf);
  });

  return records.filter(rec => {
    const matchedHf = rec.customerName ? facilityMap.get(normalizeText(rec.customerName)) : undefined;

    if (scope.scopeType === 'region') {
      if (rec.regionDescr) {
        return matchesRegionText(rec.regionDescr, scope);
      }
      if (matchedHf?.region) {
        return matchesRegionText(matchedHf.region, scope);
      }
      return matchesPlantCodeOrKeyword(rec.plant || matchedHf?.deliveringPlant, scope);
    }

    // Hub scope: match serving plant directly (from distribution row or facility master lookup)
    if (matchesPlantCodeOrKeyword(rec.plant, scope)) return true;
    if (matchedHf && matchesPlantCodeOrKeyword(matchedHf.deliveringPlant || matchedHf.plant || matchedHf.hub, scope)) {
      return true;
    }
    if (!rec.plant && !matchedHf && matchesRegionText(rec.regionDescr, scope)) return true;
    return false;
  });
}

export function scopeHealthFacilities(
  records: HealthFacilityRecord[],
  scope: UserAccessScope
): HealthFacilityRecord[] {
  if (scope.isNational) return records;
  return records.filter(hf => {
    if (scope.scopeType === 'region') {
      if (hf.region) {
        return matchesRegionText(hf.region, scope);
      }
      return matchesPlantCodeOrKeyword(hf.deliveringPlant || hf.plant || hf.hub, scope);
    }

    if (
      matchesPlantCodeOrKeyword(hf.deliveringPlant, scope) ||
      matchesPlantCodeOrKeyword(hf.plant, scope) ||
      matchesPlantCodeOrKeyword(hf.hub, scope) ||
      matchesPlantCodeOrKeyword(hf.deliveringPlantDescr, scope)
    ) {
      return true;
    }
    return !hf.deliveringPlant && !hf.plant && matchesRegionText(hf.region, scope);
  });
}

export function scopeDspRecords(
  records: DspWorkflowRecord[],
  scope: UserAccessScope
): DspWorkflowRecord[] {
  if (scope.scopeType === 'moh') {
    return records.filter(rec => {
      const sub = canonicalizeSubStage(rec.subStage, rec.stage);
      const rawStatus = String(rec.status || '').trim();
      const isDraft = rawStatus === 'Draft' || rawStatus === 'Saved Draft';

      // MOH users operate strictly in Stage 2: MOH DSP Management (2.1–2.5)
      if (isDossierInTier(rec, 'moh-osp-management')) {
        if ((sub === '2.1' || sub === '2.3') && isDraft) return false;
        return true;
      }

      // Include submitted RHB -> MOH dossiers (non-draft) so Stage 2.3 & 2.4 aggregation reflect live RHB submissions
      if (isRhbSubmittedToMohRecord(rec) && !isDraft) {
        return true;
      }

      return false;
    });
  }

  if (scope.isNational) return records;

  if (scope.scopeType === 'region') {
    const primaryRegion = scope.regions[0] || '';
    const scoped: DspWorkflowRecord[] = [];

    for (const rec of records) {
      // RHB users strictly see Stage 3 (3.1 Breakdown Received from MOH & 3.2 Submit Breakdown to MOH)
      if (!isDossierInTier(rec, 'rhb-breakdown-management')) continue;

      const sub = canonicalizeSubStage(rec.subStage, rec.stage);
      const rawStatus = String(rec.status || '').trim();
      const isDraft = rawStatus === 'Draft' || rawStatus === 'Saved Draft';
      // Hide MOH unsent drafts from RHB incoming inbox (3.1)
      if (sub === '3.1' && isDraft) continue;

      const originalRows = rec.facilityMatrixData?.rows || [];
      const matchingRows = originalRows.filter(row => matchesRegionText(row.region, scope));
      const targetedMatches = (rec.targetedRegions || []).some(r => matchesRegionText(r, scope));
      const orgMatches =
        matchesRegionText(rec.senderOrg, scope) ||
        matchesRegionText(rec.recipientOrg, scope) ||
        matchesRegionText(rec.facilityMatrixData?.region, scope);

      // Must explicitly belong to this RHB user's assigned region
      const belongsToRegion =
        originalRows.length > 0
          ? matchingRows.length > 0 || (sub === '3.2' && (targetedMatches || orgMatches) && matchingRows.length === 0 && originalRows.every(r => !r.region))
          : targetedMatches || orgMatches;

      if (!belongsToRegion) continue;

      const filteredTargetedRegions = (rec.targetedRegions || []).filter(r => matchesRegionText(r, scope));
      const scopedRegions =
        filteredTargetedRegions.length > 0
          ? filteredTargetedRegions
          : primaryRegion
            ? [primaryRegion]
            : rec.targetedRegions || [];

      if (originalRows.length > 0 && rec.facilityMatrixData) {
        const cols = rec.facilityMatrixData.columns || [];
        const slicedItems = (rec.itemsIncluded || []).map((item, idx) => {
          const matchedCol =
            cols.find(c => c.code === item.material || c.name === item.description) || cols[idx];
          if (!matchedCol) return item;
          const regionQty = matchingRows.reduce(
            (sum, row) => sum + (Number(row.quantities?.[matchedCol.id] ?? row.quantities?.[matchedCol.code]) || 0),
            0
          );
          return {
            ...item,
            quantity: regionQty
          };
        });

        const slicedTotalQty =
          cols.length > 0
            ? matchingRows.reduce(
                (sum, row) =>
                  sum +
                  cols.reduce(
                    (cSum, c) => cSum + (Number(row.quantities?.[c.id] ?? row.quantities?.[c.code]) || 0),
                    0
                  ),
                0
              )
            : slicedItems.reduce((s, it) => s + (Number(it.quantity) || 0), 0);

        scoped.push({
          ...rec,
          targetedRegions: scopedRegions,
          recipientOrg:
            sub === '3.1' && primaryRegion
              ? `${primaryRegion} Regional Health Bureau`
              : rec.recipientOrg,
          targetedFacilitiesCount: matchingRows.length,
          totalQuantity: slicedTotalQty,
          itemsIncluded: slicedItems,
          facilityMatrixData: {
            ...rec.facilityMatrixData,
            region: primaryRegion || rec.facilityMatrixData.region,
            rows: matchingRows
          }
        });
      } else {
        scoped.push({
          ...rec,
          targetedRegions: scopedRegions,
          recipientOrg:
            sub === '3.1' && primaryRegion
              ? `${primaryRegion} Regional Health Bureau`
              : rec.recipientOrg
        });
      }
    }

    return scoped;
  }

  return records.filter(rec => {
    const regionMatch = (rec.targetedRegions || []).some(r => matchesRegionText(r, scope));
    const itemPlantMatch = (rec.itemsIncluded || []).some(
      it => matchesPlantCodeOrKeyword(it.plant, scope) || matchesPlantCodeOrKeyword(it.dspRequestTo, scope)
    );
    const orgMatch =
      matchesPlantCodeOrKeyword(rec.senderOrg, scope) ||
      matchesPlantCodeOrKeyword(rec.recipientOrg, scope) ||
      matchesRegionText(rec.senderOrg, scope) ||
      matchesRegionText(rec.recipientOrg, scope) ||
      matchesRegionText(rec.subject, scope) ||
      matchesPlantCodeOrKeyword(rec.subject, scope);

    return itemPlantMatch || orgMatch || (regionMatch && rec.stage === 'epss-to-branch');
  });
}

export function scopeNoBkdItems(
  items: NoBkdItem[],
  scope: UserAccessScope
): NoBkdItem[] {
  if (scope.isNational) return items;
  return items.filter(item => {
    if (matchesPlantCodeOrKeyword(item.plant, scope)) return true;
    if (matchesRegionText(item.wbsElement, scope) || matchesRegionText(item.remark, scope)) return true;
    return false;
  });
}

export function scopeInstallationRecords(
  records: InstallationWarrantyRecord[],
  scope: UserAccessScope,
  hfListItems: HealthFacilityRecord[] = []
): InstallationWarrantyRecord[] {
  if (scope.isNational) return records;

  const facilityMap = new Map<string, HealthFacilityRecord>();
  hfListItems.forEach(hf => {
    const nameKey = normalizeText(hf.customerDescription);
    if (nameKey) facilityMap.set(nameKey, hf);
  });

  return records.filter(rec => {
    const matchedHf = rec.healthFacilityName
      ? facilityMap.get(normalizeText(rec.healthFacilityName))
      : undefined;

    if (scope.scopeType === 'region') {
      if (rec.region) return matchesRegionText(rec.region, scope);
      if (matchedHf?.region) return matchesRegionText(matchedHf.region, scope);
      return matchesPlantCodeOrKeyword(matchedHf?.deliveringPlant || matchedHf?.plant, scope);
    }

    // Hub scope: prefer facility's serving plant if present in master HF list
    if (matchedHf && (matchedHf.deliveringPlant || matchedHf.plant || matchedHf.hub)) {
      return matchesPlantCodeOrKeyword(
        matchedHf.deliveringPlant || matchedHf.plant || matchedHf.hub,
        scope
      );
    }
    if (matchesPlantCodeOrKeyword(rec.healthFacilityName, scope)) return true;
    if (matchesRegionText(rec.region, scope)) return true;
    return false;
  });
}

export interface ScopePendingTaskSummary {
  pendingDspCount: number;
  pendingNoBkdCount: number;
  pendingInstallationCount: number;
  totalPendingTasks: number;
}

export function getScopePendingTaskSummary(
  dspRecords: DspWorkflowRecord[],
  noBkdItems: NoBkdItem[],
  installationRecords: InstallationWarrantyRecord[]
): ScopePendingTaskSummary {
  const pendingDspCount = (dspRecords || []).filter(r => {
    const s = normalizeDspStatus(r.status, r.subStage, r.stage);
    return (
      s !== 'Verified by MOH' &&
      s !== 'Sent to EPSS HO' &&
      s !== 'Received by EPSS HO' &&
      s !== 'Sent to Branch' &&
      s !== 'Received by Branch' &&
      s !== 'Completed' &&
      s !== 'Cancelled' &&
      s !== 'Superseded'
    );
  }).length;
  const pendingNoBkdCount = (noBkdItems || []).filter(
    i => (i.mohApprovalStatus || 'Pending') === 'Pending'
  ).length;
  const pendingInstallationCount = (installationRecords || []).filter(r => {
    const s = normalizeText(r.installationStatus || r.status);
    return s.includes('pending') || s.includes('not installed') || s.includes('site') || s.includes('commissioning');
  }).length;

  return {
    pendingDspCount,
    pendingNoBkdCount,
    pendingInstallationCount,
    totalPendingTasks: pendingDspCount + pendingNoBkdCount + pendingInstallationCount
  };
}
