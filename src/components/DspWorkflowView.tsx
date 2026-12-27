import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Send,
  FileText,
  Building2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Download,
  Search,
  Filter,
  ArrowRight,
  Hospital,
  Warehouse,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  PlusCircle,
  FileCheck,
  Printer,
  Trash2,
  BadgeAlert,
  ArrowUpRight,
  Sparkles,
  Share2,
  Plus,
  Archive,
  FileSpreadsheet,
  Zap,
  Hourglass,
  Calendar,
  UserCheck,
  Check,
  X,
  BellRing,
  Mail,
  MessageCircle,
  Eye,
  Copy,
  BarChart3,
  TrendingUp,
  GitMerge,
  Activity,
  Maximize2,
  Minimize2
} from 'lucide-react';
import {
  FunnelChart,
  Funnel,
  LabelList,
  Tooltip,
  Cell,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid
} from 'recharts';
import { DSPRequestModal } from './DSPRequestModal';
import { BreakdownRequestModal } from './BreakdownRequestModal';
import { RegionBreakdownModal } from './RegionBreakdownModal';
import { RegionalSubmittedDataView } from './RegionalSubmittedDataView';
import { 
  RegionBreakdownMatrixTable, 
  DEFAULT_STAGE_3_COLUMNS,
  DEFAULT_STAGE_3_ROWS
} from './RegionBreakdownMatrixTable';
import {
  Stage4MohSubmittedMatrixTable,
  Stage4MatrixData,
  DEFAULT_STAGE_4_COLUMNS,
  DEFAULT_STAGE_4_ROWS
} from './Stage4MohSubmittedMatrixTable';
import { Stage5EpssHoAggregationView } from './Stage5EpssHoAggregationView';
import { Stage6EpssBranchDispatchView } from './Stage6EpssBranchDispatchView';
import { BranchReceivedDspView } from './BranchReceivedDspView';
import { DspRequestMohTemplateView } from './DspRequestMohTemplateView';
import { DspReceivedFromMohView } from './DspReceivedFromMohView';
import { DspBreakdownReceivedFromMohView } from './DspBreakdownReceivedFromMohView';
import { DspBreakdownMohToRhbView } from './DspBreakdownMohToRhbView';
import { DossierFacilityMatrixDetailsTable } from './DossierFacilityMatrixDetailsTable';
import { StageSourceDataModal } from './StageSourceDataModal';
import { SavedDraftsManagerModal } from './SavedDraftsManagerModal';
import { DspSubStepsStepper } from './DspSubStepsStepper';
import { DspStatusDonutOverview } from './DspStatusDonutOverview';
import { 
    MedicalDeviceItem, 
    EpssSubTab, 
    MultipleStockRecord, 
    DeviceDocument, 
    HealthFacilityRecord,
    DspWorkflowRecord,
    RegionBreakdownMatrixData,
    RegionBreakdownColumn,
    RegionBreakdownRow,
    AuthUser,
    DistributionDataRecord,
    ReceivingDataRecord
} from '../types';
import { formatCurrency, formatNumber, downloadCSV } from '../utils/formatters';
import { DSP_REQUEST_TEMPLATE_COLUMNS, TODAY_ISO_DATE } from '../data/defaultDspRequestTemplateData';
import { pushCentralMasterData } from '../utils/centralSyncService';
import {
  canonicalizeSubStage,
  DspHierarchyTierId,
  getDspHierarchyInfo,
  isDossierInTier,
  isDossierInSubStep,
  getDossierTier
} from '../data/defaultDspWorkflows';
import { isProgramHpStockItem } from '../data/defaultDspRequestTemplateData';
import { mapFacilityToHub, getHubByCode } from '../data/epssHubs';
import { RhbBreakdownAggregationView } from './RhbBreakdownAggregationView';
import { aggregateRhbSubmissionsToMoh, isRhbSubmittedToMohRecord } from '../utils/rhbAggregation';
import { extractHfRegions, regionNamesMatch, resolveHfRegionName } from '../utils/hfRegions';
import {
  getDspStatusDefinition,
  DSP_STATUS_DEFINITIONS,
  DSP_STATUS_ORDER,
  normalizeDspStatus
} from '../utils/dspStatusDefinitions';
import { UserAccessScope } from '../utils/accessScope';

export interface DateCountInfo {
  days: number;
  label: string;
  sublabel: string;
  statusText: string;
  badgeClass: string;
  isActionTaken: boolean;
  actionDate?: string;
  actionBy?: string;
  actionType?: string;
  turnaroundDays?: number;
}

/**
 * Calculates calendar days elapsed between submission date and action date (or today if pending)
 */
export function computeDateCount(
  dateSubmitted: string,
  actionDate?: string,
  status?: string,
  actionBy?: string,
  actionType?: string,
  recordedTurnaround?: number
): DateCountInfo {
  if (!dateSubmitted) {
    return {
      days: 0,
      label: 'No Send Date',
      sublabel: 'Pending dispatch',
      statusText: 'Unsent',
      badgeClass: 'bg-slate-50 text-slate-600 border-slate-200',
      isActionTaken: false
    };
  }

  const parseToMidnight = (dStr: string) => {
    try {
      const clean = dStr.split('T')[0];
      const parts = clean.split('-');
      if (parts.length === 3) {
        const [y, m, d] = parts.map(Number);
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
          return new Date(y, m - 1, d).getTime();
        }
      }
      const parsed = new Date(dStr).getTime();
      return isNaN(parsed) ? Date.now() : parsed;
    } catch {
      return Date.now();
    }
  };

  const startMs = parseToMidnight(dateSubmitted);
  const normStatus = status ? normalizeDspStatus(status) : undefined;
  const isActionTaken =
    !!actionDate ||
    normStatus === 'Verified by MOH' ||
    normStatus === 'Sent to EPSS HO' ||
    normStatus === 'Received by EPSS HO' ||
    normStatus === 'Sent to Branch' ||
    normStatus === 'Received by Branch' ||
    normStatus === 'Completed' ||
    normStatus === 'Cancelled' ||
    normStatus === 'Superseded';

  if (isActionTaken) {
    const endMs = actionDate ? parseToMidnight(actionDate) : parseToMidnight(new Date().toISOString().split('T')[0]);
    const computedDays = recordedTurnaround !== undefined ? recordedTurnaround : Math.max(0, Math.floor((endMs - startMs) / (1000 * 60 * 60 * 24)));

    return {
      days: computedDays,
      turnaroundDays: computedDays,
      label: `${computedDays} Day${computedDays === 1 ? '' : 's'} Turnaround`,
      sublabel: actionDate ? `Action on ${actionDate}` : 'Action Completed',
      statusText: actionType || '',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      isActionTaken: true,
      actionDate: actionDate || dateSubmitted,
      actionBy,
      actionType
    };
  }

  // Active date count while waiting to Take action
  const nowMs = parseToMidnight(new Date().toISOString().split('T')[0]);
  const diffDays = Math.max(0, Math.floor((nowMs - startMs) / (1000 * 60 * 60 * 24)));

  if (diffDays === 0) {
    return {
      days: 0,
      label: 'Sent Today (Day 0)',
      sublabel: 'Awaiting MOH Action',
      statusText: 'Dispatched Today',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      isActionTaken: false
    };
  } else if (diffDays <= 2) {
    return {
      days: diffDays,
      label: `Day ${diffDays} (${diffDays}d Elapsed)`,
      sublabel: 'Within Normal SLA',
      statusText: 'Awaiting Action',
      badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
      isActionTaken: false
    };
  } else if (diffDays <= 5) {
    return {
      days: diffDays,
      label: `Day ${diffDays} (${diffDays}d Elapsed)`,
      sublabel: 'Follow-Up Recommended',
      statusText: 'Action Due',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      isActionTaken: false
    };
  } else {
    return {
      days: diffDays,
      label: `Day ${diffDays} (${diffDays}d Elapsed)`,
      sublabel: 'Urgent • Action Overdue',
      statusText: 'Overdue (>5 Days)',
      badgeClass: 'bg-rose-50 text-rose-800 border-rose-300 font-bold',
      isActionTaken: false
    };
  }
}

import { getDossierDisplayInfo, resolveCanonicalEpssDspName } from '../utils/dspDisplayUtils';
export { getDossierDisplayInfo };
export type { DossierDisplayInfo } from '../utils/dspDisplayUtils';



export const SUBMITTING_CRITERIA_MAP: Record<string, { title: string; sender: string; recipient: string; criteria: string[] }> = {
  '1.1': {
    title: 'DSP Request to MOH',
    sender: 'EPSS Head Office (Medical Equipment Directorate)',
    recipient: 'Ministry of Health (PMD Directorate)',
    criteria: [
      'Official Request Covering Letter (Signed & Sealed)',
      'Stock Verification List & Equipment Catalog Matching',
      'Prioritized Health Facility Request Dossier (Excel + PDF)',
      'Executive Quota Summary & Budgetary Valuation'
    ]
  },
  '1.2': {
    title: 'DSP Received from MOH',
    sender: 'Ministry of Health (PMD Directorate)',
    recipient: 'EPSS Head Office',
    criteria: [
      'Official MOH Endorsement Letter with Reference Number',
      'Approved National Allocation Quota Summary',
      'Technical Committee Review Sign-off & Guidelines'
    ]
  },
  '1.3.1': {
    title: 'Map HF to Hub',
    sender: 'EPSS Head Office Technical Operations',
    recipient: 'EPSS Regional Distribution Hubs',
    criteria: [
      'Master Health Facility Registry Code Mapping',
      'Geographic Hub Catchment Proximity Validation',
      'Cold-Chain & Heavy Equipment Transport Feasibility Check'
    ]
  },
  '1.3.2': {
    title: 'Send DSP to Hub',
    sender: 'EPSS Head Office Logistics',
    recipient: 'Regional Distribution Hubs / Plants',
    criteria: [
      'Individual Hub Allocation Breakdown Dispatch',
      'Plant Manager Official Acknowledgment Receipt',
      'Inventory Reserve Hold Authorization'
    ]
  },
  '1.3.3': {
    title: 'Item Aggregation',
    sender: 'EPSS Technical Operations',
    recipient: 'EPSS Executive Directorate & MOH',
    criteria: [
      'Multi-Region Material Requirement Roll-up',
      'Stock Ledger Reconciliation vs Unrestricted Quota',
      'Equipment Specification Normalization'
    ]
  },
  '1.3.4': {
    title: 'Order process',
    sender: 'Procurement & Logistics Directorate',
    recipient: 'EPSS Central Dispatch & Warehouses',
    criteria: [
      'Official Release Order & Purchase Contract Linking',
      'Quality Assurance & Pre-Shipment Clearance Certificate',
      'Transport & Waybill Logistics Scheduling'
    ]
  },
  '2.1': {
    title: 'DSP Received from EPSS',
    sender: 'EPSS Head Office',
    recipient: 'Ministry of Health (PMD Directorate)',
    criteria: [
      'DSP Master Document Receipt Validation',
      'National Priority Alignment Verification',
      'Technical Equipment Specification Approval'
    ]
  },
  '2.2': {
    title: 'DSP Request to RHB',
    sender: 'Ministry of Health (PMD Directorate)',
    recipient: 'Regional Health Bureaus (RHBs)',
    criteria: [
      'Official Ministerial Breakdown Letter',
      'Regional Quota Matrix Spreadsheet',
      'Submission SLA Timeline Notice (Standard 3 Days)'
    ]
  },
  '2.3': {
    title: 'Breakdown Received from RHB',
    sender: 'Regional Health Bureaus (RHBs)',
    recipient: 'Ministry of Health (PMD Directorate)',
    criteria: [
      'RHB Head Official Sign-off & Bureau Stamp',
      'Facility-Level Distribution Matrix (Woreda/Zone/Facility)',
      'Site Readiness & Infrastructure Clearance Checklist'
    ]
  },
  '2.4': {
    title: 'Breakdown Aggregation by RHB',
    sender: 'MOH Technical Aggregation Team',
    recipient: 'MOH Executive Council',
    criteria: [
      'Multi-Regional Consolidated Breakdown Validation',
      'Zero-Discrepancy Quantity Cross-Check',
      'Priority Health Facility Coverage Index'
    ]
  },
  '2.5': {
    title: 'DSP Aggr. Submitted to EPSS',
    sender: 'Ministry of Health (PMD Directorate)',
    recipient: 'EPSS Head Office',
    criteria: [
      'Minister / State Minister Final Approval Seal',
      'Final Two-Tier National Breakdown Matrix',
      'EPSS Release Order Authorization Memo'
    ]
  },
  '3.1': {
    title: 'Breakdown Received from MOH',
    sender: 'Ministry of Health (PMD Directorate)',
    recipient: 'Regional Health Bureau (RHB) Planning Team',
    criteria: [
      'Ministerial Allocation Guideline Review',
      'Zonal & Woreda Need Assessment Integration',
      'Target Hospital / Health Center Readiness Screening'
    ]
  },
  '3.2': {
    title: 'Submit Breakdown to MOH',
    sender: 'Regional Health Bureau (RHB)',
    recipient: 'Ministry of Health (PMD Directorate)',
    criteria: [
      'RHB Bureau Head Approval Signature',
      'Completed Two-Tier Health Facility Matrix',
      'Formal Submission Transmittal Letter'
    ]
  },
  '4.1': {
    title: 'Received DSP',
    sender: 'Ministry of Health / EPSS HO',
    recipient: 'EPSS Branch Hubs & Plants',
    criteria: [
      'Branch Inward Dispatch Notice Registration',
      'Health Facility Destination Verification',
      'Stock Physical Lot / Serial Allocation'
    ]
  },
  '4.2': {
    title: 'Analysis & compare with DSP',
    sender: 'EPSS Branch Hub Operations',
    recipient: 'EPSS Quality & Logistics Division',
    criteria: [
      'SOH Ledger vs Allocation Comparison',
      'Discrepancy & Variance Audit Report',
      'Waybill Generation & Final Gate Pass Approval'
    ]
  },
  '4.3': {
    title: 'DSP Distribution Status',
    sender: 'EPSS Branch Hub Operations',
    recipient: 'Health Facilities & EPSS Head Office',
    criteria: [
      'Facility-Level Dispatch & Delivery Tracking',
      'POD Confirmation & Distributed Quantity Verification',
      'Hub & Package Distribution Completion Rate'
    ]
  }
};

export interface DspWorkflowViewProps {
  currentSubTab?: EpssSubTab;
  onSelectSubTab?: (tab: EpssSubTab) => void;
  items?: MedicalDeviceItem[];
  onSelectItem?: (item: MedicalDeviceItem) => void;
  multipleStockItems?: MultipleStockRecord[];
  setMultipleStockItems?: React.Dispatch<React.SetStateAction<MultipleStockRecord[]>>;
  distributionRecords?: DistributionDataRecord[];
  receivingRecords?: ReceivingDataRecord[];
  onAddDocument?: (doc: DeviceDocument) => void;
  userId?: string;
  hfListItems?: HealthFacilityRecord[];
  setHfListItems?: React.Dispatch<React.SetStateAction<HealthFacilityRecord[]>>;
  dspRecords?: DspWorkflowRecord[];
  allDspRecords?: DspWorkflowRecord[];
  setDspRecords?: React.Dispatch<React.SetStateAction<DspWorkflowRecord[]>>;
  dsp22Columns?: any[];
  dsp22Rows?: any[];
  onTriggerCloudSync?: (
    successMsg: string,
    mutation: {
      type: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE' | 'DELIVERY_UPDATE' | 'DELETE' | 'MAINTENANCE_LOG';
      title: string;
      payload?: any;
    }
  ) => void;
  currentUser?: AuthUser;
  accessScope?: UserAccessScope;
}

export const DspWorkflowView: React.FC<DspWorkflowViewProps> = ({
  currentSubTab = 'dsp-mgmt',
  onSelectSubTab,
  items = [],
  onSelectItem,
  multipleStockItems = [],
  setMultipleStockItems,
  distributionRecords = [],
  receivingRecords = [],
  onAddDocument,
  userId,
  hfListItems = [],
  setHfListItems,
  dspRecords = [],
  allDspRecords,
  setDspRecords,
  dsp22Columns = [],
  dsp22Rows = [],
  onTriggerCloudSync,
  currentUser,
  accessScope
}) => {
  const isRhbScopedUser = Boolean(
    accessScope &&
    !accessScope.isNational &&
    accessScope.scopeType === 'region' &&
    accessScope.regions.length > 0
  );
  const isMohScopedUser = Boolean(
    accessScope &&
    accessScope.scopeType === 'moh' &&
    !accessScope.isAdmin
  );
  const lockedRhbRegion = isRhbScopedUser ? accessScope!.regions[0] : '';
  const hfAvailableRegions = useMemo(() => extractHfRegions(hfListItems || []), [hfListItems]);

  const records = dspRecords;
  const setRecords = setDspRecords || (() => {});
  const [selectedRecord, setSelectedRecord] = useState<DspWorkflowRecord | null>(null);
  const [isDossierDetailModalOpen, setIsDossierDetailModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [agingFilter, setAgingFilter] = useState<'all' | 'pending' | 'overdue' | 'completed'>('all');
  const [selectedRegionsFilter, setSelectedRegionsFilter] = useState<string[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isBreakdownModalOpen, setIsBreakdownModalOpen] = useState(false);
  const [isRegionBreakdownModalOpen, setIsRegionBreakdownModalOpen] = useState(false);
  const [isSavedDraftsManagerOpen, setIsSavedDraftsManagerOpen] = useState(false);
  const [stage3ViewMode, setStage3ViewMode] = useState<'matrix' | 'ledger'>('matrix');
  const [stage4ViewMode, setStage4ViewMode] = useState<'matrix' | 'ledger'>('matrix');
  const [stage5ViewMode, setStage5ViewMode] = useState<'hub-aggregation' | 'ledger'>('hub-aggregation');
  const [stageFilter, setStageFilter] = useState('all');
  const [inspectStageInfo, setInspectStageInfo] = useState<{ stageKey: string; stageTitle: string } | null>(null);
  const [showHeadOfficeSummaryMatrix, setShowHeadOfficeSummaryMatrix] = useState(true);
  const [showStageSummaryMatrix, setShowStageSummaryMatrix] = useState(true);
  const [isLedgerFullScreen, setIsLedgerFullScreen] = useState(false);
  const [selectedStageKey, setSelectedStageKey] = useState<string>('head-office-dsp');
  const [selectedRhbDossierIds, setSelectedRhbDossierIds] = useState<string[]>([]);
  const [proceededToRhbDossierId, setProceededToRhbDossierId] = useState<string>('');
  const [proceededToRhbNonce, setProceededToRhbNonce] = useState<number>(0);
  const [proceededToFacilityDossierId, setProceededToFacilityDossierId] = useState<string>('');
  const [proceededToFacilityNonce, setProceededToFacilityNonce] = useState<number>(0);


  // Take Action modal state for EPSS to MOH requests
  const [actionTargetRecord, setActionTargetRecord] = useState<DspWorkflowRecord | null>(null);
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [actionDecision, setActionDecision] = useState<'Verified by MOH' | 'Proceed to Stage 2 Breakdown' | 'Received by MOH' | 'Revision Requested' | 'On Hold' | 'Cancelled'>('Verified by MOH');
  const [actionFormDate, setActionFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [actionFormOfficer, setActionFormOfficer] = useState('');
  const [actionFormLetterRef, setActionFormLetterRef] = useState('');
  const [actionFormNotes, setActionFormNotes] = useState('');
  const [actionFormRegions, setActionFormRegions] = useState<string[]>([]);
  const [actionFeedbackToast, setActionFeedbackToast] = useState<string | null>(null);

  // Quick WhatsApp Dispatch Modal State for DSP Dossiers
  const [quickWhatsAppModal, setQuickWhatsAppModal] = useState<{
    record: DspWorkflowRecord;
    phone: string;
    messageText: string;
    copied: boolean;
  } | null>(null);

  const handleResendDossierEmail = (rec: DspWorkflowRecord) => {
    const hInfo = getDspHierarchyInfo(rec);
    const dspTitle = rec.dspName || rec.subject?.match(/DSP \[(.*?)\]/)?.[1] || rec.subject || '';
    const stageHeader = hInfo.badgeText || rec.stageTitle || '';
    const targetScope = rec.targetedRegions && rec.targetedRegions.length > 0 
      ? rec.targetedRegions.join(', ') 
      : (rec.recipientOrg || '');

    const subject = `[OFFICIAL DOSSIER RESEND] ${stageHeader} - ${dspTitle} [Ref: ${rec.dspRefNumber}]`;

    // Extract line items
    let itemsText = '';
    if (rec.itemsIncluded && rec.itemsIncluded.length > 0) {
      itemsText = rec.itemsIncluded
        .map((it, idx) => `${idx + 1}. ${it.description || it.material} (${it.material || ''}) — ${Number(it.quantity || 0).toLocaleString()} Units`)
        .join('\n');
    } else if (rec.facilityMatrixData?.columns && rec.facilityMatrixData.columns.length > 0) {
      itemsText = rec.facilityMatrixData.columns
        .map((c: any, idx: number) => `${idx + 1}. ${c.header || c.name || c.description || ''}`)
        .join('\n');
    } else {
      itemsText = 'See attached official allocation breakdown matrix.';
    }

    const facilityCount = rec.targetedFacilitiesCount || rec.facilityMatrixData?.rows?.length || 0;
    const facilityLine = facilityCount > 0 ? `\n- Allocated Health Facilities: ${facilityCount} Facilities` : '';
    const valuationLine = rec.totalValuationETB > 0 ? `\n- Valuation: ${formatCurrency(rec.totalValuationETB)}` : '';

    const body = `Dear Stakeholder / Health Directorate Leadership,\n\n` +
      `OFFICIAL MEDICAL EQUIPMENT DOSSIER TRANSMITTAL RESEND\n` +
      `===================================================\n` +
      `Workflow Stage: ${stageHeader}\n` +
      `Dossier Project: ${dspTitle}\n\n` +
      `Dossier Summary:\n` +
      `- Reference Number: ${rec.dspRefNumber}\n` +
      `- Official Letter: ${rec.officialLetterRef || ''}\n` +
      `- Transmission Date: ${rec.dateSubmitted}\n` +
      `- Originating Entity: ${rec.senderOrg || ''}\n` +
      `- Recipient Entity: ${rec.recipientOrg || targetScope}\n` +
      `- Targeted Scope: ${targetScope}${facilityLine}\n` +
      `- Total Allocated Units: ${Number(rec.totalQuantity || 0).toLocaleString()} Units${valuationLine}\n` +
      `- Status: ${rec.status || ''}\n\n` +
      `Allocated Medical Equipment / Line Items:\n` +
      `${itemsText}\n\n` +
      (rec.notes ? `Official Notes & Remarks:\n${rec.notes}\n\n` : '') +
      `Authorized Signatory: ${rec.signatory || ''} (${rec.signatoryRole || ''})\n\n` +
      `Notice: This transmission serves as an official resend of the verified medical equipment distribution dossier record.`;

    const mailto = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(mailto, '_blank');
    setActionFeedbackToast(`✓ Opened Gmail Composer to Resend Dossier ${rec.dspRefNumber}!`);
    setTimeout(() => setActionFeedbackToast(null), 3500);
  };

  const handleResendDossierWhatsApp = (rec: DspWorkflowRecord) => {
    const hInfo = getDspHierarchyInfo(rec);
    const dspTitle = rec.dspName || rec.subject?.match(/DSP \[(.*?)\]/)?.[1] || rec.subject || '';
    const stageHeader = hInfo.badgeText || rec.stageTitle || '';
    const targetScope = rec.targetedRegions && rec.targetedRegions.length > 0 
      ? rec.targetedRegions.join(', ') 
      : (rec.recipientOrg || '');

    let itemsText = '';
    if (rec.itemsIncluded && rec.itemsIncluded.length > 0) {
      itemsText = rec.itemsIncluded
        .map((it) => `• ${it.description || it.material}: ${Number(it.quantity || 0).toLocaleString()} Units`)
        .join('\n');
    } else if (rec.facilityMatrixData?.columns && rec.facilityMatrixData.columns.length > 0) {
      itemsText = rec.facilityMatrixData.columns
        .map((c: any) => `• ${c.header || c.name || ''}`)
        .join('\n');
    } else {
      itemsText = '• Detailed allocation breakdown attached.';
    }

    const facilityCount = rec.targetedFacilitiesCount || rec.facilityMatrixData?.rows?.length || 0;
    const facilityLine = facilityCount > 0 ? `\n*Health Facilities:* ${facilityCount} Facilities` : '';
    const valuationLine = rec.totalValuationETB > 0 ? `\n*Valuation:* ${formatCurrency(rec.totalValuationETB)}` : '';

    const message = `*FEDERAL DEMOCRATIC REPUBLIC OF ETHIOPIA*
*OFFICIAL MEDICAL EQUIPMENT DOSSIER RESEND*
*Workflow Stage:* ${stageHeader}

*Dossier:* ${dspTitle}
*Reference:* ${rec.dspRefNumber}
*Official Letter:* ${rec.officialLetterRef || ''}
*Transmission Date:* ${rec.dateSubmitted}
*Originating Entity:* ${rec.senderOrg || ''}
*Recipient Entity:* ${rec.recipientOrg || targetScope}
*Target Scope:* ${targetScope}${facilityLine}
*Total Allocated Units:* ${Number(rec.totalQuantity || 0).toLocaleString()} Units${valuationLine}
*Status:* ${rec.status || ''}

*ALLOCATED EQUIPMENT LIST:*
${itemsText}

*Authorized Signatory:* ${rec.signatory || ''} (${rec.signatoryRole || ''})
_Official Dossier Resend Protocol_`;

    setQuickWhatsAppModal({
      record: rec,
      phone: '',
      messageText: message,
      copied: false
    });
  };

  const handleOpenBreakdownEmail = handleResendDossierEmail;
  const handleOpenBreakdownWhatsApp = handleResendDossierWhatsApp;

  const handleOpenActionModal = (rec: DspWorkflowRecord) => {
    setActionTargetRecord(rec);
    const prevAction = rec.actionType as string | undefined;
    const mappedAction =
      prevAction === 'Endorsed & Approved' ? 'Verified by MOH' :
      prevAction === 'Under MOH Technical Review' ? 'Received by MOH' :
      (prevAction as any) || 'Verified by MOH';
    setActionDecision(mappedAction);
    setActionFormDate(rec.actionTakenDate || new Date().toISOString().split('T')[0]);
    setActionFormOfficer(rec.actionTakenBy || '');
    setActionFormLetterRef(rec.actionLetterRef || '');
    setActionFormNotes(rec.actionNotes || '');
    setActionFormRegions(rec.targetedRegions || []);
    setIsActionModalOpen(true);
  };

  const handleSaveAction = () => {
    if (!actionTargetRecord) return;

    const turnaround = computeDateCount(actionTargetRecord.dateSubmitted, actionFormDate).days;
    let newStatus: DspWorkflowRecord['status'] = actionTargetRecord.status;

    if (actionDecision === 'Verified by MOH') {
      newStatus = 'Verified by MOH';
    } else if (actionDecision === 'Proceed to Stage 2 Breakdown') {
      newStatus = 'Sent to RHB';
    } else if (actionDecision === 'Received by MOH') {
      newStatus = 'Received by MOH';
    } else if (actionDecision === 'Revision Requested') {
      newStatus = 'Revision Requested';
    } else if (actionDecision === 'On Hold') {
      newStatus = 'On Hold';
    } else if (actionDecision === 'Cancelled') {
      newStatus = 'Cancelled';
    }

    const updatedRecord: DspWorkflowRecord = {
      ...actionTargetRecord,
      status: newStatus,
      approvedDate: actionDecision === 'Verified by MOH' || actionDecision === 'Proceed to Stage 2 Breakdown' ? actionFormDate : actionTargetRecord.approvedDate,
      actionTakenDate: actionFormDate,
      actionTakenBy: actionFormOfficer,
      actionType: actionDecision,
      actionLetterRef: actionFormLetterRef,
      actionNotes: actionFormNotes,
      targetedRegions: actionDecision === 'Proceed to Stage 2 Breakdown' ? actionFormRegions : actionTargetRecord.targetedRegions,
      turnaroundDays: turnaround
    };

    setRecords(prev => {
      const updated = prev.map(r => r.id === actionTargetRecord.id ? updatedRecord : r);
      return updated;
    });

    if (selectedRecord && selectedRecord.id === actionTargetRecord.id) {
      setSelectedRecord(updatedRecord);
    }

    if (onTriggerCloudSync) {
      onTriggerCloudSync(
        `✓ Action recorded on ${actionTargetRecord.dspRefNumber} (Turnaround: ${turnaround} days) and synced to cloud!`,
        {
          type: 'STATUS_CHANGE',
          title: `Action on ${actionTargetRecord.dspRefNumber}`,
          payload: updatedRecord
        }
      );
    }

    setIsActionModalOpen(false);
    setActionFeedbackToast(`Action recorded on ${actionTargetRecord.dspRefNumber}! Turnaround: ${turnaround} days.`);
    setTimeout(() => setActionFeedbackToast(null), 4000);

    // If user chose to proceed to Stage 2 Breakdown Request
    if (actionDecision === 'Proceed to Stage 2 Breakdown') {
      if (onSelectSubTab) {
        onSelectSubTab('dsp-breakdown-moh-rhb');
      }
      setIsBreakdownModalOpen(true);
    }
    setActionTargetRecord(null);
  };

  const handleRemoveItemFromRecord = (recordId: string, itemIdx: number) => {
    setRecords(prev => {
      const targetRecord = prev.find(r => r.id === recordId);
      if (!targetRecord) return prev;

      const newItems = [...targetRecord.itemsIncluded];
      newItems.splice(itemIdx, 1);

      const updatedRecord: DspWorkflowRecord = {
        ...targetRecord,
        totalDevices: newItems.length,
        totalQuantity: newItems.reduce((sum, it) => sum + (it.quantity || 0), 0),
        totalValuationETB: newItems.reduce((sum, it) => sum + (Number((it as any).totalAmount) || 0), 0),
        itemsIncluded: newItems
      };

      const nextRecs = prev.map(r => r.id === recordId ? updatedRecord : r);
      return nextRecs;
    });
    
    if (onTriggerCloudSync) {
       onTriggerCloudSync(`Item removed from DSP Record ${recordId}`, {
         type: 'UPDATE',
         title: `Update items in ${recordId}`,
       });
    }
  };

  const handleToggleRegion = (reg: string) => {
    setSelectedRegionsFilter(prev => {
      const exists = prev.some(r => r.toLowerCase() === reg.toLowerCase());
      if (exists) {
        return prev.filter(r => r.toLowerCase() !== reg.toLowerCase());
      } else {
        return [...prev, reg];
      }
    });
  };

  const handleSelectAllRegions = () => setSelectedRegionsFilter([...hfAvailableRegions]);
  const handleClearAllRegions = () => setSelectedRegionsFilter([]);


  // Map subTab to stage and subStep
  const { currentStage, currentSubStep } = useMemo(() => {
    const resolveRaw = (): { currentStage: string; currentSubStep: string } => {
      switch (currentSubTab) {
        // 1. Head office DSP management
        case 'head-office-dsp':
          return { currentStage: 'head-office-dsp', currentSubStep: 'all' };
        case 'dsp-ho-1-1':
        case 'dsp-request-moh-epss':
          return { currentStage: 'head-office-dsp', currentSubStep: '1.1' };
        case 'dsp-ho-1-2':
          return { currentStage: 'head-office-dsp', currentSubStep: '1.2' };
        case 'dsp-ho-1-3':
          return { currentStage: 'head-office-dsp', currentSubStep: '1.3' };
        case 'dsp-ho-1-3-1':
        case 'mapping-breakdown':
          return { currentStage: 'head-office-dsp', currentSubStep: '1.3.1' };
        case 'dsp-ho-1-3-2':
          return { currentStage: 'head-office-dsp', currentSubStep: '1.3.2' };
        case 'dsp-ho-1-3-3':
        case 'dsp-aggregation-epss-ho':
          return { currentStage: 'head-office-dsp', currentSubStep: '1.3.3' };
        case 'dsp-ho-1-3-4':
          return { currentStage: 'head-office-dsp', currentSubStep: '1.3.4' };

        // 2. MOH OSP management
        case 'moh-osp-management':
          return { currentStage: 'moh-osp-management', currentSubStep: 'all' };
        case 'dsp-moh-2-1':
          return { currentStage: 'moh-osp-management', currentSubStep: '2.1' };
        case 'dsp-moh-2-2':
        case 'dsp-breakdown-moh-rhb':
          return { currentStage: 'moh-osp-management', currentSubStep: '2.2' };
        case 'dsp-moh-2-3':
          return { currentStage: 'moh-osp-management', currentSubStep: '2.3' };
        case 'dsp-moh-2-4':
        case 'regional-aggregator':
          return { currentStage: 'moh-osp-management', currentSubStep: '2.4' };
        case 'dsp-moh-2-5':
        case 'dsp-submitted-moh-epss-ho':
          return { currentStage: 'moh-osp-management', currentSubStep: '2.5' };

        // 3. RHB Break down management
        case 'rhb-breakdown-management':
          return { currentStage: 'rhb-breakdown-management', currentSubStep: 'all' };
        case 'dsp-rhb-3-1':
          return { currentStage: 'rhb-breakdown-management', currentSubStep: '3.1' };
        case 'dsp-rhb-3-2':
        case 'dsp-submitted-rhb-moh':
          return { currentStage: 'rhb-breakdown-management', currentSubStep: '3.2' };

        // 4. Branches DSP management
        case 'branches-dsp-management':
          return { currentStage: 'branches-dsp-management', currentSubStep: 'all' };
        case 'dsp-branches-4-1':
        case 'dsp-submitted-epss-branch':
        case 'plant-dsp':
          return { currentStage: 'branches-dsp-management', currentSubStep: '4.1' };
        case 'dsp-branches-4-2':
          return { currentStage: 'branches-dsp-management', currentSubStep: '4.2' };
        case 'dsp-branches-4-3':
          return { currentStage: 'branches-dsp-management', currentSubStep: '4.3' };

        default:
          return { currentStage: 'all', currentSubStep: 'all' };
      }
    };

    const raw = resolveRaw();
    if (isRhbScopedUser) {
      if (raw.currentStage !== 'rhb-breakdown-management') {
        return { currentStage: 'rhb-breakdown-management', currentSubStep: '3.1' };
      }
      return {
        currentStage: 'rhb-breakdown-management',
        currentSubStep: raw.currentSubStep === '3.2' ? '3.2' : '3.1'
      };
    }
    if (isMohScopedUser) {
      if (raw.currentStage !== 'moh-osp-management') {
        return { currentStage: 'moh-osp-management', currentSubStep: '2.1' };
      }
      const allowedMohSteps = ['2.1', '2.2', '2.3', '2.4', '2.5'];
      return {
        currentStage: 'moh-osp-management',
        currentSubStep: allowedMohSteps.includes(raw.currentSubStep) ? raw.currentSubStep : '2.1'
      };
    }
    return raw;
  }, [currentSubTab, isRhbScopedUser, isMohScopedUser]);

  useEffect(() => {
    if (currentStage === 'head-office-dsp') {
      setShowHeadOfficeSummaryMatrix(false);
    }
    if (currentStage !== 'all') {
      setSelectedStageKey(currentStage);
      setStageFilter('all');
    }
    if (
      isRhbScopedUser &&
      currentSubTab !== 'dsp-rhb-3-1' &&
      currentSubTab !== 'dsp-rhb-3-2' &&
      currentSubTab !== 'dsp-submitted-rhb-moh' &&
      currentSubTab !== 'rhb-breakdown-management'
    ) {
      onSelectSubTab?.('dsp-rhb-3-1');
    } else if (
      isMohScopedUser &&
      currentSubTab !== 'moh-osp-management' &&
      currentSubTab !== 'dsp-moh-2-1' &&
      currentSubTab !== 'dsp-moh-2-2' &&
      currentSubTab !== 'dsp-moh-2-3' &&
      currentSubTab !== 'dsp-moh-2-4' &&
      currentSubTab !== 'dsp-moh-2-5' &&
      currentSubTab !== 'dsp-breakdown-moh-rhb' &&
      currentSubTab !== 'dsp-submitted-moh-epss-ho' &&
      currentSubTab !== 'regional-aggregator'
    ) {
      onSelectSubTab?.('dsp-moh-2-1');
    }
  }, [currentStage, currentSubStep, isRhbScopedUser, isMohScopedUser, currentSubTab, onSelectSubTab]);

  const activeStageKey = isRhbScopedUser
    ? 'rhb-breakdown-management'
    : isMohScopedUser
      ? 'moh-osp-management'
      : (currentStage !== 'all' ? currentStage : selectedStageKey);

  const liveAggregatedStage4Data = useMemo<Stage4MatrixData>(() => {
    const agg = aggregateRhbSubmissionsToMoh(records, selectedRhbDossierIds);
    return {
      date: agg.latestDate,
      region: agg.regionSummaries.map((rs) => rs.region).filter(Boolean).join(', '),
      columns: agg.unifiedColumns.map((c) => ({ id: c.id, name: c.name, code: c.code })),
      rows: agg.facilityRows.map((r, idx) => ({
        id: `s4-live-${idx}`,
        date: r.submissionDate || agg.latestDate || '',
        region: r.region,
        zone: r.zone,
        woreda: r.woreda,
        healthFacility: r.healthFacility || r.customerDescription || '',
        packages: r.packages || '',
        quantities: { ...r.quantities }
      }))
    };
  }, [records, selectedRhbDossierIds]);

  const convertStage4ToFacilityMatrix = (s4: Stage4MatrixData): RegionBreakdownMatrixData => ({
    date: s4.date || '',
    region: s4.region || '',
    columns: s4.columns.map(c => ({ id: c.id, name: c.name, code: c.code })),
    rows: s4.rows.map((r, idx) => ({
      id: r.id || `mhf-row-${idx}`,
      date: r.date || s4.date || '',
      region: r.region || '',
      zone: r.zone || '',
      woreda: r.woreda || '',
      healthFacility: r.healthFacility || '',
      packages: r.packages || '',
      hub: r.plant || '',
      quantities: { ...(r.quantities || {}) }
    }))
  });

  const handleMohTransmitToEpss = (metadata: {
    signatory: string;
    role: string;
    organization: string;
    dspName?: string;
    date: string;
    matrixData: Stage4MatrixData;
  }) => {
    const ts = Date.now();
    const refNum = `MOH/EPSS-HO/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`;
    const letterRef = `MOH/LET/${ts.toString().slice(-4)}`;

    const cleanMatrixData: Stage4MatrixData = {
      date: metadata.matrixData.date || metadata.date,
      region: metadata.matrixData.region || '',
      columns: (metadata.matrixData.columns || []).map(c => ({
        id: c.id,
        name: c.name,
        code: c.code
      })),
      rows: (metadata.matrixData.rows || []).map(({ plant: _omitPlant, ...r }, idx) => ({
        id: r.id || `s4-sent-${ts}-${idx}`,
        date: r.date || metadata.date,
        region: r.region || '',
        zone: r.zone || '',
        woreda: r.woreda || '',
        healthFacility: r.healthFacility || '',
        packages: r.packages || '',
        quantities: { ...(r.quantities || {}) }
      }))
    };

    const totalUnits = cleanMatrixData.rows.reduce(
      (sum, r) => sum + cleanMatrixData.columns.reduce((cs, c) => cs + (Number(r.quantities[c.id]) || 0), 0),
      0
    );
    const regionsList = [...new Set(cleanMatrixData.rows.map(r => r.region))].filter(Boolean);
    const itemsSummary = cleanMatrixData.columns.map(c => ({
      material: c.code,
      description: c.name,
      quantity: cleanMatrixData.rows.reduce((sum, r) => sum + (Number(r.quantities[c.id]) || 0), 0),
      plant: ''
    }));
    const convertedFacilityMatrix = convertStage4ToFacilityMatrix(cleanMatrixData);
    const dossierTitle =
      resolveCanonicalEpssDspName(records, selectedRecord) ||
      metadata.dspName ||
      `MOH to EPSS Health Facility Matrix${regionsList.length > 0 ? ` (${regionsList.join(', ')})` : ''}`;

    // 1. Incoming dossier in EPSS 1.2 (DSP Received from MOH) with full columns & all rows
    const received12Record: DspWorkflowRecord = {
      id: `dsp-moh-to-epss-12-${ts}`,
      dspRefNumber: refNum,
      dspName: dossierTitle,
      stage: 'head-office-dsp',
      subStage: '1.2',
      stageTitle: 'DSP Received from MOH',
      senderOrg: metadata.organization,
      recipientOrg: 'EPSS Head Office (Medical Equipment Directorate)',
      subject: `DSP [${dossierTitle}]: Received from MOH (${cleanMatrixData.rows.length} Facilities, ${totalUnits} Units)`,
      status: 'Received by EPSS HO',
      dateSubmitted: metadata.date,
      createdAt: new Date(ts).toISOString(),
      totalDevices: cleanMatrixData.columns.length,
      totalQuantity: totalUnits,
      totalValuationETB: 0,
      targetedRegions: regionsList,
      targetedFacilitiesCount: cleanMatrixData.rows.length,
      officialLetterRef: letterRef,
      signatory: metadata.signatory,
      signatoryRole: metadata.role,
      authorizedPerson: metadata.signatory,
      organization: metadata.organization,
      role: metadata.role,
      itemsIncluded: itemsSummary,
      stage4MatrixData: cleanMatrixData,
      facilityMatrixData: convertedFacilityMatrix,
      notes: `Exact Health Facility Breakdown Matrix transmitted from ${metadata.organization} to EPSS Head Office (${cleanMatrixData.columns.length} equipment columns, ${cleanMatrixData.rows.length} facilities). Signatory: ${metadata.signatory} (${metadata.role}).`
    };

    // 2. Linked record for Map HF to Hub
    const map131Record: DspWorkflowRecord = {
      ...received12Record,
      id: `dsp-moh-to-epss-12-${ts}-map-131`,
      stage: 'head-office-dsp',
      subStage: '1.3.1',
      stageTitle: 'Map HF to Hub',
      status: 'Received by EPSS HO',
      createdAt: new Date(ts).toISOString()
    };

    setRecords(prev => [map131Record, received12Record, ...prev]);
    if (!isMohScopedUser) {
      setSelectedRecord(received12Record);
    }
    onTriggerCloudSync?.(
      `✓ Successfully Sent MOH Health Facility Breakdown (${cleanMatrixData.rows.length} facilities, ${cleanMatrixData.columns.length} columns, ${totalUnits} units) to DSP Received from MOH!`,
      {
        type: 'CREATE',
        title: `MOH to EPSS Dossier: ${refNum}`,
        payload: received12Record
      }
    );
    setActionFeedbackToast(
      `✓ Successfully Sent exact ${cleanMatrixData.rows.length}-facility × ${cleanMatrixData.columns.length}-column Matrix to EPSS & archived under Sent Dossiers to EPSS (stored in DSP Received from MOH)!`
    );
    setTimeout(() => setActionFeedbackToast(null), 5000);
    onSelectSubTab?.(isMohScopedUser ? 'dsp-moh-2-5' : 'dsp-ho-1-2');
  };

  const sentToEpssDossiers = useMemo(() => {
    const source = allDspRecords || records;
    const sent12 = source.filter((r) => {
      if (!isDossierInTier(r, 'head-office-dsp')) return false;
      const sub = canonicalizeSubStage(r.subStage, r.stage);
      return sub === '1.2' && !String(r.id || '').endsWith('-map-131');
    });

    const seenRefs = new Set(
      sent12.map((r) => String(r.dspRefNumber || '').trim().toLowerCase()).filter(Boolean)
    );
    const archived25 = source.filter((r) => {
      if (!isDossierInTier(r, 'moh-osp-management')) return false;
      const sub = canonicalizeSubStage(r.subStage, r.stage);
      if (sub !== '2.5') return false;
      if (r.id === 'dsp-moh-aggr-2-5') return false;
      const ref = String(r.dspRefNumber || '').trim().toLowerCase();
      if (ref && seenRefs.has(ref)) return false;
      return true;
    });

    const getSortTs = (r: DspWorkflowRecord): number => {
      if (r.createdAt) {
        const parsed = new Date(r.createdAt).getTime();
        if (!Number.isNaN(parsed)) return parsed;
      }
      const idMatch = String(r.id || '').match(/(\d{13})/);
      if (idMatch?.[1]) return Number(idMatch[1]);
      if (r.dateSubmitted) {
        const parsed = new Date(r.dateSubmitted).getTime();
        if (!Number.isNaN(parsed)) return parsed;
      }
      return 0;
    };

    return [...sent12, ...archived25].sort((a, b) => getSortTs(b) - getSortTs(a));
  }, [allDspRecords, records]);

  const handleDeleteSentEpssDossier = (dossierId: string) => {
    const fullSource = allDspRecords || records;
    const linkedMapId = `${dossierId}-map-131`;
    const nextRecords = fullSource.filter(r => r.id !== dossierId && r.id !== linkedMapId);
    setRecords(prev => prev.filter(r => r.id !== dossierId && r.id !== linkedMapId));
    if (selectedRecord?.id === dossierId || selectedRecord?.id === linkedMapId) {
      setSelectedRecord(null);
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
        updateKind: `Remove Sent EPSS Dossier (${dossierId})`
      });
    } catch {}
  };

  const rhbScopedRecords = useMemo(
    () => records.filter((r) => isDossierInTier(r, 'rhb-breakdown-management')),
    [records]
  );

  const hoMapScopedRecords = useMemo(
    () =>
      records.filter((r) => {
        if (!isDossierInTier(r, 'head-office-dsp')) return false;
        const sub = canonicalizeSubStage(r.subStage, r.stage);
        return sub === '1.2' || sub === '1.3.1';
      }),
    [records]
  );

  const activeStage131Record = useMemo(() => {
    const is131Or12InHeadOffice = (r: DspWorkflowRecord) => {
      if (!isDossierInTier(r, 'head-office-dsp')) return false;
      const sub = canonicalizeSubStage(r.subStage, r.stage);
      return sub === '1.3.1' || sub === '1.2';
    };
    if (
      selectedRecord &&
      is131Or12InHeadOffice(selectedRecord) &&
      (selectedRecord.facilityMatrixData || selectedRecord.stage4MatrixData)
    ) {
      return selectedRecord;
    }
    return (
      records.find(r => isDossierInTier(r, 'head-office-dsp') && canonicalizeSubStage(r.subStage, r.stage) === '1.3.1' && (r.facilityMatrixData || r.stage4MatrixData)) ||
      records.find(r => isDossierInTier(r, 'head-office-dsp') && canonicalizeSubStage(r.subStage, r.stage) === '1.2' && (r.stage4MatrixData || r.facilityMatrixData)) ||
      null
    );
  }, [selectedRecord, records]);

  const latest131VisibleMatrixRef = useRef<RegionBreakdownMatrixData | null>(null);

  useEffect(() => {
    latest131VisibleMatrixRef.current = null;
  }, [activeStage131Record?.id]);

  const activeStage131MatrixData = useMemo<RegionBreakdownMatrixData>(() => {
    if (activeStage131Record?.facilityMatrixData) {
      return activeStage131Record.facilityMatrixData;
    }
    if (activeStage131Record?.stage4MatrixData) {
      return convertStage4ToFacilityMatrix(activeStage131Record.stage4MatrixData);
    }
    return {
      date: '',
      region: '',
      columns: DEFAULT_STAGE_3_COLUMNS,
      rows: DEFAULT_STAGE_3_ROWS
    };
  }, [activeStage131Record]);

  const commitStage131MappedData = (
    updated: RegionBreakdownMatrixData,
    aggregationSubset?: RegionBreakdownMatrixData
  ): DspWorkflowRecord => {
    const cleanNameOnly = (primary?: string, secondary?: string, fallback?: string) => {
      const strip = (v?: string) =>
        (v || '').replace(/\s*\[ID:\s*[^\]]*\]/gi, '').replace(/\s*\(ID:\s*[^)]*\)/gi, '').replace(/\s+#\d+\b/g, '').trim();
      const isIdOnly = (s: string) => !s || /^\d+$/.test(s) || /^HF-\d+$/i.test(s);
      const a = strip(primary);
      const b = strip(secondary);
      const c = strip(fallback);
      if (!isIdOnly(a)) return a;
      if (!isIdOnly(b)) return b;
      if (!isIdOnly(c)) return c;
      return a || b || c || '';
    };

    const isValidMappedHub = (hub?: string) => {
      const h = (hub || '').trim().toUpperCase();
      return Boolean(h && h !== 'HO01' && !h.includes('HEAD'));
    };

    const rowsForAggregation = (aggregationSubset?.rows || updated.rows).filter(r =>
      isValidMappedHub(r.hub)
    );

    const newAllocations = rowsForAggregation.map((r, idx) => {
      const hubCode = (r.hub || '').trim().toUpperCase();
      const hubInfo = getHubByCode(hubCode);
      const quantities = r.quantities || {};
      const totalQty = Object.values(quantities).reduce((acc: number, val: any) => acc + (Number(val) || 0), 0) as number;
      const facilityName = cleanNameOnly(r.healthFacility, r.customerDescription);

      return {
        id: r.id || `alloc-s5-${idx}`,
        healthFacility: facilityName,
        region: r.region || hubInfo?.region || '',
        zone: r.zone || '',
        woreda: r.woreda || '',
        packages: r.packages || '',
        hubCode,
        hubName: hubInfo?.name || hubCode,
        matchMethod: 'manual-override' as const,
        matchConfidence: 100,
        quantities,
        totalQty
      };
    });

    const normalizedMatrix: RegionBreakdownMatrixData = {
      ...updated,
      rows: updated.rows.map(r => {
        const facilityName = cleanNameOnly(r.healthFacility, r.customerDescription);
        const preservedHub = isValidMappedHub(r.hub) ? (r.hub || '').trim().toUpperCase() : '';
        return {
          ...r,
          healthFacility: facilityName,
          customerDescription: facilityName,
          hub: preservedHub
        };
      })
    };

    const totalQty = newAllocations.reduce((sum, a) => sum + a.totalQty, 0);
    const regions = Array.from(new Set(newAllocations.map(a => a.region).filter(Boolean)));
    const activeSub = activeStage131Record
      ? canonicalizeSubStage(activeStage131Record.subStage, activeStage131Record.stage)
      : '';

    const linked131From12 =
      activeStage131Record && activeSub === '1.2'
        ? records.find(
            r =>
              isDossierInTier(r, 'head-office-dsp') &&
              canonicalizeSubStage(r.subStage, r.stage) === '1.3.1' &&
              (r.id === `${activeStage131Record.id}-map-131` ||
                (Boolean(activeStage131Record.dspRefNumber) &&
                  r.dspRefNumber === activeStage131Record.dspRefNumber))
          )
        : undefined;

    const baseRec: DspWorkflowRecord | undefined =
      activeStage131Record && activeSub === '1.3.1'
        ? activeStage131Record
        : linked131From12 ||
          (activeStage131Record && activeSub === '1.2'
            ? {
                ...activeStage131Record,
                id: `${activeStage131Record.id}-map-131`,
                stage: 'head-office-dsp',
                subStage: '1.3.1',
                stageTitle: 'Map HF to Hub'
              }
            : records.find(r => r.id === 'dsp-ho-1-3-1-mapped'));

    const nextRecord: DspWorkflowRecord = baseRec
      ? {
          ...baseRec,
          stage: 'head-office-dsp',
          subStage: '1.3.1',
          facilityMatrixData: normalizedMatrix,
          targetedRegions: regions.length > 0 ? regions : baseRec.targetedRegions,
          targetedFacilitiesCount: normalizedMatrix.rows.length,
          totalDevices: normalizedMatrix.columns.length,
          totalQuantity: totalQty,
          hubAggregationData: {
            dossierId: baseRec.id,
            dspRefNumber: baseRec.dspRefNumber,
            generatedDate: new Date().toISOString().split('T')[0],
            status: newAllocations.length > 0 ? 'Mapped & Ready' : 'Draft',
            mappedFromMapHfToHub: true,
            columns: normalizedMatrix.columns,
            allocations: newAllocations
          }
        }
      : {
          id: 'dsp-ho-1-3-1-mapped',
          dspRefNumber: `EPSS/MAP-HUB/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`,
          stage: 'head-office-dsp',
          subStage: '1.3.1',
          stageTitle: 'Map HF to Hub',
          senderOrg: 'EPSS Head Office (Supply Planning)',
          recipientOrg: 'EPSS Branch Hubs',
          subject: `Map HF to Hub Allocation (${newAllocations.length} Mapped Facilities across ${new Set(newAllocations.map(a => a.hubCode).filter(Boolean)).size} Plants)`,
          status: 'Received by EPSS HO',
          dateSubmitted: normalizedMatrix.date || new Date().toISOString().split('T')[0],
          totalDevices: normalizedMatrix.columns.length,
          totalQuantity: totalQty,
          totalValuationETB: 0,
          targetedRegions: regions,
          targetedFacilitiesCount: normalizedMatrix.rows.length,
          officialLetterRef: '',
          signatory: currentUser?.name || '',
          signatoryRole: currentUser?.role || '',
          itemsIncluded: normalizedMatrix.columns.map(c => ({
            material: c.code,
            description: c.name,
            quantity: newAllocations.reduce((sum, a) => sum + (Number(a.quantities[c.id]) || 0), 0),
            plant: ''
          })),
          facilityMatrixData: normalizedMatrix,
          hubAggregationData: {
            dossierId: 'dsp-ho-1-3-1-mapped',
            dspRefNumber: `EPSS/MAP-HUB/${new Date().getFullYear()}`,
            generatedDate: new Date().toISOString().split('T')[0],
            status: newAllocations.length > 0 ? 'Mapped & Ready' : 'Draft',
            mappedFromMapHfToHub: true,
            columns: normalizedMatrix.columns,
            allocations: newAllocations
          }
        };

    setRecords(prev => {
      const existingIdx = prev.findIndex(r => r.id === nextRecord.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = nextRecord;
        return copy;
      }
      return [nextRecord, ...prev];
    });

    setSelectedRecord(nextRecord);
    return nextRecord;
  };

  const stagesList = [
    { 
      id: 'head-office-dsp', 
      stageKey: 'head-office-dsp', 
      label: 'Head Office DSP Management', 
      color: 'from-blue-600 to-cyan-600', 
      count: records.filter(r => isDossierInTier(r, 'head-office-dsp')).length,
      subSteps: [
        { id: '1.1', label: 'DSP Request to MOH', subTab: 'dsp-ho-1-1' as EpssSubTab },
        { id: '1.2', label: 'DSP Received from MOH', subTab: 'dsp-ho-1-2' as EpssSubTab },
        { id: '1.3.1', label: 'Map HF to Hub', subTab: 'dsp-ho-1-3-1' as EpssSubTab },
        { id: '1.3.2', label: 'Send DSP to Hub', subTab: 'dsp-ho-1-3-2' as EpssSubTab },
        { id: '1.3.3', label: 'Item Aggregation', subTab: 'dsp-ho-1-3-3' as EpssSubTab },
        { id: '1.3.4', label: 'Order process', subTab: 'dsp-ho-1-3-4' as EpssSubTab },
      ]
    },
    { 
      id: 'moh-osp-management', 
      stageKey: 'moh-osp-management', 
      label: 'MOH DSP Management', 
      color: 'from-cyan-600 to-teal-600', 
      count: records.filter(r => isDossierInTier(r, 'moh-osp-management')).length,
      subSteps: [
        { id: '2.1', label: 'DSP Received from EPSS', subTab: 'dsp-moh-2-1' as EpssSubTab },
        { id: '2.2', label: 'DSP Request to RHB', subTab: 'dsp-moh-2-2' as EpssSubTab },
        { id: '2.3', label: 'Breakdown Received from RHB', subTab: 'dsp-moh-2-3' as EpssSubTab },
        { id: '2.4', label: 'Breakdown Aggregation by RHB', subTab: 'dsp-moh-2-4' as EpssSubTab },
        { id: '2.5', label: 'DSP Aggr. Submitted to EPSS', subTab: 'dsp-moh-2-5' as EpssSubTab },
      ]
    },
    { 
      id: 'rhb-breakdown-management', 
      stageKey: 'rhb-breakdown-management', 
      label: 'RHB Breakdown Management', 
      color: 'from-amber-600 to-orange-600', 
      count: records.filter(r => isDossierInTier(r, 'rhb-breakdown-management')).length,
      subSteps: [
        { id: '3.1', label: 'Breakdown Received from MOH', subTab: 'dsp-rhb-3-1' as EpssSubTab },
        { id: '3.2', label: 'Submit Breakdown to MOH', subTab: 'dsp-rhb-3-2' as EpssSubTab },
      ]
    },
    { 
      id: 'branches-dsp-management', 
      stageKey: 'branches-dsp-management', 
      label: 'Branches DSP Management', 
      color: 'from-purple-600 to-indigo-600', 
      count: records.filter(r => isDossierInTier(r, 'branches-dsp-management')).length,
      subSteps: [
        { id: '4.1', label: 'Received DSP', subTab: 'dsp-branches-4-1' as EpssSubTab },
        { id: '4.2', label: 'Analysis & compare with DSP', subTab: 'dsp-branches-4-2' as EpssSubTab },
        { id: '4.3', label: 'DSP Distribution Status', subTab: 'dsp-branches-4-3' as EpssSubTab },
      ]
    },
  ].filter(stageObj => {
    if (isRhbScopedUser) return stageObj.stageKey === 'rhb-breakdown-management';
    if (isMohScopedUser) return stageObj.stageKey === 'moh-osp-management';
    return true;
  });
  const activeStageObj = stagesList.find(s => s.stageKey === activeStageKey) || stagesList[0];

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      let matchStage = true;
      if (currentStage !== 'all') {
        matchStage = isDossierInTier(r, currentStage as DspHierarchyTierId);
      }

      let matchSubStep = true;
      if (currentSubStep && currentSubStep !== 'all') {
        matchSubStep = isDossierInSubStep(r, currentSubStep);
      }

      const matchSearch =
        r.dspRefNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.officialLetterRef.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.senderOrg.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.recipientOrg.toLowerCase().includes(searchQuery.toLowerCase());

      const normalizedStatus = normalizeDspStatus(r.status, r.subStage, r.stage);
      const matchStatus = statusFilter === 'all' || normalizedStatus === statusFilter;

      const isCompletedStatus =
        !!r.actionTakenDate ||
        normalizedStatus === 'Verified by MOH' ||
        normalizedStatus === 'Sent to EPSS HO' ||
        normalizedStatus === 'Received by EPSS HO' ||
        normalizedStatus === 'Sent to Branch' ||
        normalizedStatus === 'Received by Branch' ||
        normalizedStatus === 'Completed' ||
        normalizedStatus === 'Cancelled' ||
        normalizedStatus === 'Superseded';

      // Aging SLA Filter
      let matchAging = true;
      if (agingFilter === 'pending') {
        matchAging = !isCompletedStatus;
      } else if (agingFilter === 'overdue') {
        matchAging = !isCompletedStatus && computeDateCount(r.dateSubmitted).days > 3;
      } else if (agingFilter === 'completed') {
        matchAging = isCompletedStatus;
      }

      const matchRegion = selectedRegionsFilter.length === 0 || 
        (hfAvailableRegions.length > 0 && selectedRegionsFilter.length === hfAvailableRegions.length) ||
        r.targetedRegions.some(reg => 
          selectedRegionsFilter.some(sel => regionNamesMatch(reg, sel))
        );

      const matchStageFilter =
        currentStage !== 'all' ||
        stageFilter === 'all' ||
        isDossierInTier(r, stageFilter as DspHierarchyTierId);

      return matchStage && matchSubStep && matchSearch && matchStatus && matchAging && matchRegion && matchStageFilter;
    });
  }, [records, currentStage, currentSubStep, searchQuery, statusFilter, agingFilter, selectedRegionsFilter, stageFilter, hfAvailableRegions]);

  const totalValuation = useMemo(() => filteredRecords.reduce((s, r) => s + r.totalValuationETB, 0), [filteredRecords]);
  const totalUnits = useMemo(() => filteredRecords.reduce((s, r) => s + r.totalQuantity, 0), [filteredRecords]);
  const totalFacilities = useMemo(() => filteredRecords.reduce((s, r) => s + r.targetedFacilitiesCount, 0), [filteredRecords]);

  const regionalFrequencyData = useMemo(() => {
    const freq: Record<string, number> = {};
    hfAvailableRegions.forEach(r => { freq[r] = 0; });
    
    records.forEach(r => {
      if (r.targetedRegions && r.targetedRegions.length > 0) {
        r.targetedRegions.forEach(reg => {
          const matched = resolveHfRegionName(reg, hfAvailableRegions);
          if (matched) {
            freq[matched] = (freq[matched] || 0) + 1;
          }
        });
      }
    });
    
    return Object.entries(freq)
      .map(([region, count]) => ({ region, count }))
      .filter(d => d.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [records, hfAvailableRegions]);

  // Stage 1 Specific Date Count & Action KPI Metrics
  const epssToMohRecords = useMemo(() => records.filter(r => r.stage === 'moh-to-epss'), [records]);
  const isStage1Resolved = (r: DspWorkflowRecord) => {
    if (r.actionTakenDate) return true;
    const norm = normalizeDspStatus(r.status, r.subStage, r.stage);
    return (
      norm === 'Verified by MOH' ||
      norm === 'Sent to EPSS HO' ||
      norm === 'Received by EPSS HO' ||
      norm === 'Sent to Branch' ||
      norm === 'Received by Branch' ||
      norm === 'Completed' ||
      norm === 'Cancelled' ||
      norm === 'Superseded'
    );
  };
  const stage1PendingCount = useMemo(() => epssToMohRecords.filter(r => !isStage1Resolved(r)).length, [epssToMohRecords]);
  const stage1OverdueCount = useMemo(() => {
    return epssToMohRecords.filter(r => {
      if (isStage1Resolved(r)) return false;
      return computeDateCount(r.dateSubmitted).days > 3;
    }).length;
  }, [epssToMohRecords]);

  const avgTurnaroundDays = useMemo(() => {
    const completed = epssToMohRecords.filter(r => isStage1Resolved(r) || r.turnaroundDays !== undefined);
    if (completed.length === 0) return 0;
    const total = completed.reduce((sum, r) => {
      const count = computeDateCount(r.dateSubmitted, r.actionTakenDate, r.status, r.actionTakenBy, r.actionType, r.turnaroundDays);
      return sum + count.days;
    }, 0);
    return Math.round((total / completed.length) * 10) / 10;
  }, [epssToMohRecords]);

  const handleExportCSV = () => {
    const data = filteredRecords.map((r, idx) => {
      const dateInfo = computeDateCount(r.dateSubmitted, r.actionTakenDate || r.approvedDate, r.status, r.actionTakenBy, r.actionType, r.turnaroundDays);
      const hInfo = getDspHierarchyInfo(r);
      const statusDef = getDspStatusDefinition(r.status, r.subStage, r.stage);
      return {
        '#': idx + 1,
        'DSP Reference': r.dspRefNumber,
        'DSP Management Hierarchy': hInfo.badgeText,
        'Workflow Stage': r.stageTitle,
        'From (Sender)': r.senderOrg,
        'To (Recipient)': r.recipientOrg,
        'Official Letter Ref': r.officialLetterRef,
        'Status': statusDef.label,
        'Submission Date': r.dateSubmitted,
        'Date Count / Turnaround': `${dateInfo.days} Days (${dateInfo.isActionTaken ? 'Action Taken' : 'Pending Action'})`,
        'Action Taken Date': r.actionTakenDate || r.approvedDate || '',
        'Action Taken By': r.actionTakenBy || '',
        'Action Decision': r.actionType || r.status,
        'Total Quantity': r.totalQuantity,
        'Valuation (ETB)': r.totalValuationETB,
        'Targeted Facilities': r.targetedFacilitiesCount,
        'Signatory': `${r.signatory} (${r.signatoryRole})`
      };
    });
    downloadCSV(`EPSS_DSP_Workflow_Ledger_${new Date().toISOString().split('T')[0]}.csv`, data);
  };

  return (
    <div className="space-y-4">
      <DSPRequestModal 
        isOpen={isCreateModalOpen} 
        onClose={() => setIsCreateModalOpen(false)} 
        items={multipleStockItems}
        hfListItems={hfListItems}
        onSubmit={(data) => {
            console.log('DSP Submitted:', data);
            setIsCreateModalOpen(false);
        }}
        onSuccess={(removedItems, metadata) => {
          // Remove selected items from inventory for EPSS to MOH request as requested
          if (setMultipleStockItems) {
            setMultipleStockItems(prev => prev.filter(item => 
              !removedItems.some(removed => removed.id === item.id)
            ));
          }

          // 2. Build exact 10-column dossier payload & store in BOTH 1.1 (EPSS -> MOH) and 2.1 (DSP Received from EPSS)
          const nowTs = Date.now();
          const nowIso = new Date(nowTs).toISOString();
          const reqDate = metadata.date || TODAY_ISO_DATE;
          const totalQty = removedItems.reduce((acc, i) => acc + i.unrestrictedStock, 0);
          const totalVal = removedItems.reduce((acc, i) => acc + i.currentValueOfUnrestrictedStock, 0);
          const year = new Date().getFullYear();
          const refNum = `EPSS/MD-DSP/${year}/${Math.floor(100 + Math.random() * 900)}`;
          const mohReceivedRef = `MOH/PMD-DSP/${year}/${Math.floor(200 + Math.random() * 800)}`;
          const officialLetterRef = `REF-${nowTs.toString().slice(-4)}`;
          const resolvedDspName = metadata.dspName?.trim() || metadata.subject || `DSP Request ${reqDate}`;
          const resolvedSignatory = metadata.signatory?.trim() || currentUser?.name || '';
          const resolvedRole = metadata.signatoryRole?.trim() || currentUser?.role || '';

          const exactColumns: string[] = [...DSP_REQUEST_TEMPLATE_COLUMNS];
          const exactRows: Record<string, any>[] = removedItems.map((i, idx) => ({
            'S/N': idx + 1,
            'Material': i.material,
            'Material Description': i.materialDescription,
            'Qty': i.unrestrictedStock,
            'Total Amount': i.currentValueOfUnrestrictedStock,
            'Valuation Type Desc': i.inventoryValuationType || '',
            'WBS Element': i.wbsElement || '',
            'Budget Source': metadata.budgetSources?.[i.id] || '',
            'Request Date': reqDate,
            'DSP request to': 'MOH'
          }));

          const exactItemsIncluded = removedItems.map((i, idx) => ({
            srNo: idx + 1,
            material: i.material,
            description: i.materialDescription,
            materialDescription: i.materialDescription,
            quantity: i.unrestrictedStock,
            qty: i.unrestrictedStock,
            plant: i.plant || '',
            allocatedFacility: 'MOH Allocation Quota',
            totalAmount: i.currentValueOfUnrestrictedStock,
            valuationTypeDesc: i.inventoryValuationType || '',
            wbsElement: i.wbsElement || '',
            budgetSource: metadata.budgetSources?.[i.id] || '',
            requestDate: reqDate,
            dspRequestTo: 'MOH',
            rawRowData: exactRows[idx]
          }));

          const newRecord11: DspWorkflowRecord = {
            id: `dsp-${nowTs}`,
            dspRefNumber: refNum,
            dspName: resolvedDspName,
            authorizedPerson: resolvedSignatory,
            organization: 'EPSS',
            role: resolvedRole,
            stage: 'head-office-dsp',
            subStage: '1.1',
            stageTitle: 'DSP Request to MOH',
            senderOrg: 'EPSS Head Office (Medical Equipment Directorate)',
            recipientOrg: metadata.recipient || '',
            subject: metadata.subject || `DSP [${resolvedDspName}]: Request to MOH (${removedItems.length} Materials)`,
            status: 'Sent to MOH',
            dateSubmitted: reqDate,
            createdAt: nowIso,
            totalDevices: removedItems.length,
            totalQuantity: totalQty,
            totalValuationETB: totalVal,
            targetedRegions: [...new Set(removedItems.map(i => i.plant))].filter(Boolean) as string[],
            targetedFacilitiesCount: 0,
            officialLetterRef,
            signatory: resolvedSignatory,
            signatoryRole: resolvedRole,
            exactColumns,
            exactRows,
            itemsIncluded: exactItemsIncluded,
            notes: `DSP Name: ${resolvedDspName}. Transmitted with exact 10-column schema. Files: ${metadata.excelName}${metadata.letterName ? `, ${metadata.letterName}` : ''}${metadata.zipName ? `, ${metadata.zipName}` : ''}`,
            excelFile: { name: metadata.excelName, blob: metadata.excelBlob },
            pdfFile: metadata.letterName ? { name: metadata.letterName, blob: metadata.letterBlob } : undefined,
            zipFile: metadata.zipName && metadata.zipBlob ? { name: metadata.zipName, blob: metadata.zipBlob } : undefined
          };

          const receivedRecord21: DspWorkflowRecord = {
            ...newRecord11,
            id: `dsp-moh-received-epss-${nowTs}`,
            dspRefNumber: mohReceivedRef,
            stage: 'moh-osp-management',
            subStage: '2.1',
            stageTitle: 'MOH OSP Management',
            recipientOrg: 'Ministry of Health (PMD Directorate)',
            status: 'Received by MOH',
            subject: `DSP [${resolvedDspName}]: Received from EPSS (${removedItems.length} Items)`,
            notes: `DSP Name: ${resolvedDspName}. Stored inside DSP Received from EPSS with exact ${exactColumns.length} columns from Request Ref ${refNum}.`
          };

          const fullSource = allDspRecords || records;
          const nextRecords = [newRecord11, receivedRecord21, ...fullSource];
          setRecords(prev => [newRecord11, receivedRecord21, ...prev]);

          try {
            const templateRowsSnapshot = exactRows.map((row, idx) => ({
              id: `rec-modal-${nowTs}-${idx}`,
              srNo: Number(row['S/N']) || idx + 1,
              material: row['Material'] || '',
              materialDescription: row['Material Description'] || '',
              qty: Number(row['Qty']) || 0,
              totalAmount: Number(row['Total Amount']) || 0,
              valuationTypeDesc: row['Valuation Type Desc'] || '',
              wbsElement: row['WBS Element'] || '',
              budgetSource: row['Budget Source'] || '',
              requestDate: row['Request Date'] || reqDate,
              dspRequestTo: row['DSP request to'] || ''
            }));
            localStorage.setItem('epss_dsp_received_epss_rows', JSON.stringify(templateRowsSnapshot));
            const cleaned = nextRecords.map(rec => {
              const c: any = { ...rec };
              ['excelFile', 'pdfFile', 'zipFile'].forEach(k => { if (c[k]) c[k] = { name: c[k].name }; });
              return c;
            });
            pushCentralMasterData({
              dspWorkflowRecords: cleaned,
              dspReceivedEpssRows: templateRowsSnapshot,
              dspReceivedEpssRecord: { ...receivedRecord21, excelFile: undefined, pdfFile: undefined, zipFile: undefined },
              updatedBy: resolvedSignatory,
              updateKind: `Transmit DSP Request to MOH (${removedItems.length} Items)`
            });
          } catch (e) {
            console.warn('Cloud push notice:', e);
          }

          if (onTriggerCloudSync) {
            onTriggerCloudSync(
              `✓ Successfully Sent DSP Request ${refNum} to MOH & stored in DSP Received from EPSS!`,
              {
                type: 'CREATE',
                title: `DSP Request ${refNum}`,
                payload: { request: newRecord11, received21: receivedRecord21 }
              }
            );
          }
          setActionFeedbackToast(
            `✓ Successfully Sent DSP Request ${refNum} to MOH (DSP Received from EPSS)!`
          );
          setTimeout(() => setActionFeedbackToast(null), 5000);

          // 3. Record to Document Archive
          if (onAddDocument) {
            const docRecord: DeviceDocument = {
              id: `SENT-${Date.now().toString().slice(-5)}`,
              referenceNumber: refNum,
              title: metadata.subject,
              deviceModel: removedItems.length > 1 ? `${removedItems[0].materialDescription} (+${removedItems.length - 1} items)` : removedItems[0]?.materialDescription || '',
              type: 'Official EPSS-MOH Dossier (Transmitted)',
              category: 'Official MoH Letters',
              manufacturer: 'EPSS HEAD OFFICE',
              senderFacility: 'EPSS Medical Equipment Directorate',
              recipientFacility: metadata.recipient,
              lastUpdated: metadata.date,
              issuedDate: metadata.date,
              driveLink: 'https://mail.google.com',
              status: 'Dispatched',
              officialSeal: true,
              notes: metadata.body,
              fileSize: 'Generated on Send',
              fileType: metadata.zipName ? 'PDF' : 'XLSX', // Mixed payload
              contentPreview: `DSP TRANSMISSION LOG\nDate: ${metadata.date}\nTo: ${metadata.recipient}\nSubject: ${metadata.subject}\n\nFILES SENT:\n1. ${metadata.excelName}\n2. ${metadata.letterName}${metadata.zipName ? `\n3. ${metadata.zipName}` : ''}\n\nSENT FROM: ${metadata.sender}`
            };
            onAddDocument(docRecord);
          }
        }}
      />
      <BreakdownRequestModal
        isOpen={isBreakdownModalOpen}
        onClose={() => setIsBreakdownModalOpen(false)}
        items={multipleStockItems || []}
        hfListItems={hfListItems}
        epssToMohRecords={records.filter(r => isDossierInTier(r, 'moh-osp-management') && canonicalizeSubStage(r.subStage, r.stage) === '2.1')}
        currentUser={currentUser}
        onSaveDraft={(data) => {
          const refNum = `DRAFT-BRK-${Date.now().toString().slice(-6)}`;
          const draftRecord: DspWorkflowRecord = {
            id: `dsp-brk-${Date.now().toString().slice(-6)}`,
            dspRefNumber: refNum,
            stage: 'moh-to-rhb',
            stageTitle: '2. Breakdown Request MOH to Region',
            senderOrg: 'Ministry of Health (PMD Directorate)',
            recipientOrg: 'Regional Health Bureaus',
            subject: 'Draft: Regional Medical Equipment Breakdown Request',
            status: 'Draft',
            dateSubmitted: data.date,
            totalDevices: data.selectedDevices.length,
            totalQuantity: Object.values(data.regionRows).reduce((acc: number, row: any) => acc + Object.values(row.quantities).reduce((accQ: number, q: any) => accQ + (Number(q) || 0), 0), 0),
            totalValuationETB: 0,
            targetedRegions: Array.from(new Set(data.regionRows.map((r: any) => r.region as string))),
            targetedFacilitiesCount: data.regionRows.length,
            officialLetterRef: '',
            signatory: currentUser?.name || '',
            signatoryRole: currentUser?.role || '',
            lastEditedBy: currentUser?.name || currentUser?.email || 'Team User',
            lastEditedByEmail: currentUser?.email || '',
            lastEditedAt: new Date().toISOString(),
            draftRevision: 1,
            itemsIncluded: data.selectedDevices.map((d: any) => ({
              material: d.material,
              description: d.materialDescription,
              quantity: 0,
              plant: d.plant
            })),
            notes: 'Draft breakdown request.',
            facilityMatrixData: {
              date: data.date,
              region: data.regionRows[0]?.region || '',
              columns: data.selectedDevices.map((d: any) => ({ id: d.id, name: d.materialDescription, code: d.material })),
              rows: data.regionRows,
              lastEditedBy: currentUser?.name || currentUser?.email || 'Team User',
              lastEditedByEmail: currentUser?.email || '',
              lastEditedAt: new Date().toISOString(),
              draftRevision: 1
            }
          };
          setRecords(prev => {
            const updated = [...prev, draftRecord];
            return updated;
          });
          setActionFeedbackToast(`✓ Draft saved as ${refNum}!`);
          setTimeout(() => setActionFeedbackToast(null), 3000);
        }}
        onSubmit={(data) => {
          setIsBreakdownModalOpen(false);
          if (data) {
            const refNum = `MOH/PMD-BRK/2026/${Math.floor(100 + Math.random() * 900)}`;
            const newRecord: DspWorkflowRecord = {
              id: `dsp-brk-${Date.now().toString().slice(-6)}`,
              dspRefNumber: refNum,
              stage: 'moh-to-rhb',
              stageTitle: '2. Breakdown Request MOH to Region',
              senderOrg: 'Ministry of Health (PMD Directorate)',
              recipientOrg: (data.targetedRegions && data.targetedRegions.length > 0) ? `${data.targetedRegions.join(', ')} Regional Health Bureaus` : '',
              subject: data.subject || '',
              status: 'Sent to RHB',
              dateSubmitted: data.date || new Date().toISOString().split('T')[0],
              totalDevices: data.itemsIncluded?.length || 0,
              totalQuantity: data.totalQuantity || 0,
              totalValuationETB: data.totalValuationETB || 0,
              targetedRegions: data.targetedRegions || [],
              targetedFacilitiesCount: data.targetedFacilitiesCount || 0,
              officialLetterRef: data.officialLetterRef || '',
              signatory: data.signatory || currentUser?.name || '',
              signatoryRole: currentUser?.role || '',
              itemsIncluded: data.itemsIncluded || [],
              notes: data.notes || '',
              excelFile: data.excelFile,
              pdfFile: data.pdfFile,
              zipFile: data.zipFile
            };

            setRecords(prev => {
              const updated = [newRecord, ...prev];
              return updated;
            });

            if (onTriggerCloudSync) {
              onTriggerCloudSync(
                `✓ Successfully Sent Stage 2 Breakdown Request ${refNum} & synced to cloud!`,
                {
                  type: 'CREATE',
                  title: `Breakdown Request ${refNum}`,
                  payload: newRecord
                }
              );
            }
          }
        }}
        onSuccess={(removedItems, metadata) => {
          setIsBreakdownModalOpen(false);
          if (metadata) {
            const refNum = `MOH/PMD-BRK/2026/${Math.floor(100 + Math.random() * 900)}`;
            const totalQty = removedItems.reduce((acc, i) => acc + (i.unrestrictedStock || 0), 0);
            const totalVal = removedItems.reduce((acc, i) => acc + (i.currentValueOfUnrestrictedStock || 0), 0);

            const newRecord: DspWorkflowRecord = {
              id: `dsp-brk-${Date.now().toString().slice(-6)}`,
              dspRefNumber: refNum,
              stage: 'moh-to-rhb',
              stageTitle: '2. Breakdown Request MOH to Region',
              senderOrg: 'Ministry of Health (PMD Directorate)',
              recipientOrg: metadata.recipient || '',
              subject: metadata.subject || '',
              status: 'Sent to RHB',
              dateSubmitted: metadata.date || new Date().toISOString().split('T')[0],
              totalDevices: removedItems.length,
              totalQuantity: totalQty,
              totalValuationETB: totalVal,
              targetedRegions: [...new Set(removedItems.map(i => i.plant))].filter(Boolean) as string[],
              targetedFacilitiesCount: 0,
              officialLetterRef: '',
              signatory: currentUser?.name || '',
              signatoryRole: currentUser?.role || '',
              itemsIncluded: removedItems.map(i => ({
                material: i.material,
                description: i.materialDescription,
                quantity: i.unrestrictedStock,
                plant: i.plant
              })),
              notes: `Stage 2 Breakdown dossier transmitted via ${metadata.recipient?.includes('@') ? 'Gmail' : 'WhatsApp'} background dispatch. Files: ${metadata.excelName}, ${metadata.letterName}${metadata.zipName ? `, ${metadata.zipName}` : ''}`,
              excelFile: metadata.excelBlob ? { name: metadata.excelName, blob: metadata.excelBlob } : undefined,
              pdfFile: metadata.letterBlob && metadata.letterName ? { name: metadata.letterName, blob: metadata.letterBlob } : undefined,
              zipFile: metadata.zipName && metadata.zipBlob ? { name: metadata.zipName, blob: metadata.zipBlob } : undefined
            };

            setRecords(prev => {
              const updated = [newRecord, ...prev];
              return updated;
            });

            if (onTriggerCloudSync) {
              onTriggerCloudSync(
                `✓ Successfully Sent Stage 2 Breakdown Request ${refNum} & synced to cloud!`,
                {
                  type: 'CREATE',
                  title: `Breakdown Request ${refNum}`,
                  payload: newRecord
                }
              );
            }
          }
        }}
      />
      <RegionBreakdownModal
        isOpen={isRegionBreakdownModalOpen}
        onClose={() => setIsRegionBreakdownModalOpen(false)}
        hfListItems={hfListItems}
        onSubmit={(newRecord) => {
          setRecords(prev => {
            const updated = [newRecord, ...prev];
            return updated;
          });

          if (onTriggerCloudSync) {
            onTriggerCloudSync(
              `✓ Successfully Sent Stage 3 Regional Breakdown ${newRecord.dspRefNumber} & synced to cloud!`,
              {
                type: 'CREATE',
                title: `Regional Breakdown ${newRecord.dspRefNumber}`,
                payload: newRecord
              }
            );
          }
        }}
      />

      {/* High-Level DSP Dossier Status Donut Chart (In Progress vs Completed vs On Hold/Revision) */}
      <DspStatusDonutOverview
        records={records}
        currentStage={currentStage}
        activeStageLabel={activeStageObj.label}
      />

      {/* Active Stage Sub-Steps Connected Workflow Cards */}
      <DspSubStepsStepper
        stageLabel={activeStageObj.label}
        subSteps={activeStageObj.subSteps}
        currentSubStep={currentSubStep}
        onSelectSubStep={(sub) => {
          if (sub.subTab === 'dsp-rhb-3-2') {
            setStage3ViewMode('matrix');
          }
          if (
            currentSubStep === '1.3.1' &&
            (sub.subTab === 'dsp-ho-1-3-3' || sub.subTab === 'dsp-ho-1-3-4')
          ) {
            const visibleSubset = latest131VisibleMatrixRef.current || activeStage131MatrixData;
            commitStage131MappedData(activeStage131MatrixData, visibleSubset);
          }
          onSelectSubTab?.(sub.subTab);
        }}
      />
      {/* Action Notification Banner */}
      {actionFeedbackToast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-xl flex items-center justify-between shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{actionFeedbackToast}</span>
          </div>
          <button
            onClick={() => setActionFeedbackToast(null)}
            className="text-emerald-600 hover:text-emerald-800 text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Region Multi-Select Filter Bar */}
      {currentStage === 'moh-to-rhb' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-amber-50 text-amber-600 border border-amber-100 rounded-lg">
                <Filter className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                HF Regions Filter ({selectedRegionsFilter.length}/{hfAvailableRegions.length} Selected)
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <button
                onClick={handleSelectAllRegions}
                className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 text-amber-700 font-bold transition cursor-pointer border border-slate-200"
              >
                Select All ({hfAvailableRegions.length} Regions)
              </button>
              <button
                onClick={handleClearAllRegions}
                className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold transition cursor-pointer border border-slate-200"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {hfAvailableRegions.length === 0 ? (
              <span className="text-xs text-slate-400 italic">No Health Facility regions loaded yet.</span>
            ) : hfAvailableRegions.map((reg) => {
              const isSelected = selectedRegionsFilter.some(r => regionNamesMatch(r, reg));
              return (
                <button
                  key={reg}
                  onClick={() => handleToggleRegion(reg)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition flex items-center gap-1.5 cursor-pointer border ${
                    isSelected
                      ? 'bg-amber-50 border-amber-200 text-amber-700 shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-amber-500' : 'bg-slate-300'}`} />
                  <span>{reg}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Stage 3 Format Switcher — Hidden per user request */}
      {(currentStage === 'rhb-to-moh' || currentStage === 'rhb-breakdown-management' || currentSubStep === '3.2' || currentSubTab === 'dsp-rhb-3-2') && (
        <div className="hidden">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-800">RHB Breakdown Display Format:</span>
            <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 border border-slate-200">
              <button
                onClick={() => setStage3ViewMode('matrix')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  stage3ViewMode === 'matrix'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Facility Breakdown Matrix (Official Format)</span>
              </button>
            </div>
          </div>

          <div className="hidden">
            Two-tier Header: Region / Zone / Woreda / Name of health facility / List of Packeges / Equipment
          </div>
        </div>
      )}

      {/* Stage 4 Format Switcher */}
      {currentStage === 'moh-to-epss-ho' && (
        <div className="flex flex-wrap items-center justify-between bg-white border border-slate-200 rounded-2xl p-3 px-4 shadow-sm gap-2">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-800">MOH to EPSS Breakdown Display Format:</span>
            <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 border border-slate-200">
              <button
                onClick={() => setStage4ViewMode('matrix')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  stage4ViewMode === 'matrix'
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Facility Breakdown Matrix (Official Format)</span>
              </button>
              <button
                onClick={() => setStage4ViewMode('ledger')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  stage4ViewMode === 'ledger'
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Dossiers Ledger</span>
              </button>
            </div>
          </div>

          <div className="hidden">
            Two-tier Header: Region / Zone / Woreda / Name of health facility / List of Packeges / Equipment
          </div>
        </div>
      )}

      {/* Stage 5 Format Switcher */}
      {currentStage === 'epss-ho-aggregation' && (
        <div className="flex flex-wrap items-center justify-between bg-white border border-slate-200 rounded-2xl p-3 px-4 shadow-sm gap-2">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-800">EPSS HO Aggregation Display Format:</span>
            <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 border border-slate-200">
              <button
                onClick={() => setStage5ViewMode('hub-aggregation')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  stage5ViewMode === 'hub-aggregation'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <GitMerge className="w-3.5 h-3.5" />
                <span>Map HF to Hub based on HF Master data</span>
              </button>
              <button
                onClick={() => setStage5ViewMode('ledger')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  stage5ViewMode === 'ledger'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Dossiers Ledger</span>
              </button>
            </div>
          </div>

          <div className="text-[11px] text-emerald-800 font-semibold bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>Master Data Mapping: Delivering Plant (EPSS Hub) Assignment</span>
          </div>
        </div>
      )}

      {/* Sub-step 3.1: Breakdown Received from MOH (RHB Incoming Dossier Archive) */}
      {(currentSubStep === '3.1' || currentSubTab === 'dsp-rhb-3-1') ? (
        <DspBreakdownReceivedFromMohView
          records={records}
          setRecords={setRecords}
          hfListItems={hfListItems}
          onSelectSubTab={onSelectSubTab}
          accessScope={accessScope}
          preferredDossierId={selectedRecord?.id || proceededToRhbDossierId || undefined}
          onSelectRecordForBreakdown={(rec) => {
            setSelectedRecord(rec);
            setProceededToFacilityDossierId(rec.id);
            setProceededToFacilityNonce(n => n + 1);
            setStage3ViewMode('matrix');
          }}
          onTriggerCloudSync={onTriggerCloudSync}
        />
      ) : ((currentStage === 'rhb-to-moh' || currentStage === 'rhb-breakdown-management' || currentSubStep === '3.2' || currentSubTab === 'dsp-rhb-3-2') && stage3ViewMode === 'matrix') ? (
        <RegionBreakdownMatrixTable
          key="rhb-breakdown-matrix"
          accessScope={accessScope}
          proceedNonce={proceededToFacilityNonce}
          data={
            (() => {
              const targetId = selectedRecord?.id || proceededToFacilityDossierId;
              const liveSelected = targetId
                ? records.find(r => r.id === targetId) || (selectedRecord?.id === targetId ? selectedRecord : undefined)
                : undefined;
              if (
                liveSelected &&
                isDossierInTier(liveSelected, 'rhb-breakdown-management') &&
                canonicalizeSubStage(liveSelected.subStage, liveSelected.stage) === '3.2' &&
                liveSelected.facilityMatrixData
              ) {
                return liveSelected.facilityMatrixData;
              }
              const rec32 = rhbScopedRecords.find(
                r =>
                  canonicalizeSubStage(r.subStage, r.stage) === '3.2' &&
                  r.facilityMatrixData
              );
              if (rec32?.facilityMatrixData) {
                return rec32.facilityMatrixData;
              }
              const rec31 = rhbScopedRecords.find(
                r =>
                  canonicalizeSubStage(r.subStage, r.stage) === '3.1' &&
                  r.facilityMatrixData
              );
              if (rec31?.facilityMatrixData) {
                return {
                  date: rec31.facilityMatrixData.date || new Date().toISOString().split('T')[0],
                  region: lockedRhbRegion || rec31.facilityMatrixData.region || '',
                  columns: rec31.facilityMatrixData.columns || [],
                  rows: []
                };
              }
              return {
                date: '',
                region: lockedRhbRegion || '',
                columns: DEFAULT_STAGE_3_COLUMNS,
                rows: DEFAULT_STAGE_3_ROWS
              };
            })()
          }
          hfListItems={hfListItems}
          isEditable={true}
          showHubColumn={false}
          enableRhbMultiAutoPopulate={true}
          breakdownRequests={rhbScopedRecords}
          dspSourceRecords={records}
          dsp22Rows={dsp22Rows}
          allowedTier="rhb-breakdown-management"
          allowedSubStages={['3.2']}
          hierarchyScopeTitle="RHB Breakdown Management (Submit Breakdown to MOH)"
          currentUserName={currentUser?.name || currentUser?.email || ''}
          currentUserEmail={currentUser?.email || ''}
          currentUserRole={currentUser?.role || ''}
          activeDraftRecord={
            (() => {
              const targetId = selectedRecord?.id || proceededToFacilityDossierId;
              const liveSelectedDraft = targetId
                ? records.find(
                    r =>
                      r.id === targetId &&
                      isDossierInTier(r, 'rhb-breakdown-management') &&
                      canonicalizeSubStage(r.subStage, r.stage) === '3.2' &&
                      ((r.status as string) === 'Draft' || (r.status as string) === 'Saved Draft') &&
                      (!isRhbScopedUser || rhbScopedRecords.some(sr => sr.id === r.id))
                  )
                : undefined;
              if (liveSelectedDraft) return liveSelectedDraft;
              return (
                records.find(
                  r =>
                    isDossierInTier(r, 'rhb-breakdown-management') &&
                    canonicalizeSubStage(r.subStage, r.stage) === '3.2' &&
                    ((r.status as string) === 'Draft' || (r.status as string) === 'Saved Draft') &&
                    (!isRhbScopedUser || rhbScopedRecords.some(sr => sr.id === r.id))
                ) || null
              );
            })()
          }
          selectedBreakdownRequestId={
            (() => {
              const targetId = selectedRecord?.id || proceededToFacilityDossierId;
              const liveTarget = targetId
                ? records.find(r => r.id === targetId) || (selectedRecord?.id === targetId ? selectedRecord : undefined)
                : undefined;
              if (
                liveTarget &&
                isDossierInTier(liveTarget, 'rhb-breakdown-management') &&
                canonicalizeSubStage(liveTarget.subStage, liveTarget.stage) === '3.2'
              ) {
                return liveTarget.id;
              }
              return (
                rhbScopedRecords.find(
                  r => canonicalizeSubStage(r.subStage, r.stage) === '3.2'
                )?.id || ''
              );
            })()
          }
          onSelectBreakdownRequest={(reqId) => {
            const req = rhbScopedRecords.find(r => r.id === reqId);
            if (req) {
              setSelectedRecord(req);
              setProceededToFacilityDossierId(req.id);
            }
          }}
          onTransmitRecord={(newRec) => {
            setRecords(prev => [newRec, ...prev]);
            setSelectedRecord(newRec);
            onTriggerCloudSync?.(
              `✓ Successfully Sent ${newRec.targetedRegions?.[0] ? `${newRec.targetedRegions[0]} ` : ''}breakdown (${newRec.targetedFacilitiesCount} facilities) to ${newRec.recipientOrg}!`,
              {
                type: 'CREATE',
                title: `RHB Breakdown Submitted to ${newRec.recipientOrg}`
              }
            );
            setActionFeedbackToast(
              `✓ Successfully Sent ${newRec.targetedRegions?.[0] ? `${newRec.targetedRegions[0]} ` : ''}breakdown to ${newRec.recipientOrg}. Now visible in Breakdown Received from RHB & Breakdown Aggregation by RHB.`
            );
            setTimeout(() => setActionFeedbackToast(null), 5000);
          }}
          onSaveDraft={(draftMatrix) => {
            const nowIso = new Date().toISOString();
            const editorName = currentUser?.name || currentUser?.email || 'Regional Coordinator';
            const editorEmail = currentUser?.email || '';
            setRecords(prev => {
              const isEditableDraft = (r: DspWorkflowRecord) =>
                (r.status as string) === 'Draft' || (r.status as string) === 'Saved Draft';

              const target32Id =
                (selectedRecord &&
                isDossierInTier(selectedRecord, 'rhb-breakdown-management') &&
                canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage) === '3.2' &&
                isEditableDraft(selectedRecord)
                  ? selectedRecord.id
                  : undefined) ||
                prev.find(
                  r =>
                    isDossierInTier(r, 'rhb-breakdown-management') &&
                    canonicalizeSubStage(r.subStage, r.stage) === '3.2' &&
                    isEditableDraft(r) &&
                    (!isRhbScopedUser || records.some(sr => sr.id === r.id))
                )?.id;

              const existingIdx = target32Id ? prev.findIndex(r => r.id === target32Id) : -1;
              const computedTotalQty = draftMatrix.rows.reduce((sum, r) => {
                return sum + draftMatrix.columns.reduce((csum, c) => csum + (Number(r.quantities[c.id]) || 0), 0);
              }, 0);
              const updatedRegions = lockedRhbRegion
                ? [lockedRhbRegion]
                : Array.from(
                    new Set(
                      draftMatrix.rows
                        .map(r => (r.region || '').trim())
                        .filter(reg => reg && reg.toLowerCase() !== 'all')
                    )
                  );
              const nextRev = Math.max(
                draftMatrix.draftRevision || 0,
                (existingIdx >= 0 ? (prev[existingIdx].draftRevision || 0) : 0) + 1
              );
              const stampedMatrix: RegionBreakdownMatrixData = {
                ...draftMatrix,
                region: updatedRegions.join(', '),
                lastEditedBy: editorName,
                lastEditedByEmail: editorEmail,
                lastEditedAt: nowIso,
                draftRevision: nextRev
              };

              if (existingIdx >= 0) {
                const updatedRec: DspWorkflowRecord = {
                  ...prev[existingIdx],
                  facilityMatrixData: stampedMatrix,
                  targetedFacilitiesCount: draftMatrix.rows.length,
                  targetedRegions: updatedRegions,
                  totalDevices: draftMatrix.columns.length,
                  totalQuantity: computedTotalQty,
                  lastEditedBy: editorName,
                  lastEditedByEmail: editorEmail,
                  lastEditedAt: nowIso,
                  draftRevision: nextRev
                };
                const copy = [...prev];
                copy[existingIdx] = updatedRec;
                return copy;
              }

              const base31 =
                (selectedRecord &&
                isDossierInTier(selectedRecord, 'rhb-breakdown-management') &&
                canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage) === '3.1'
                  ? selectedRecord
                  : undefined) ||
                rhbScopedRecords.find(r => canonicalizeSubStage(r.subStage, r.stage) === '3.1');

              const regionSlugSource = lockedRhbRegion || updatedRegions[0] || '';
              const regionSlug = regionSlugSource ? `-${regionSlugSource.toLowerCase().replace(/\s+/g, '-')}` : '';
              const draft32Id = base31 ? `dsp-rhb-draft-${base31.id}${regionSlug}` : `dsp-rhb-3-2-working${regionSlug}`;

              const newDraft32: DspWorkflowRecord = {
                id: draft32Id,
                dspRefNumber: base31?.dspRefNumber || `RHB/BRK/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`,
                sourceDossierId: base31?.id,
                sourceDspRefNumber: base31?.dspRefNumber,
                dspName: base31?.dspName || resolveCanonicalEpssDspName(prev) || undefined,
                stage: 'rhb-breakdown-management',
                subStage: '3.2',
                stageTitle: 'Submit Breakdown to MOH',
                senderOrg: lockedRhbRegion ? `${lockedRhbRegion} Regional Health Bureau` : 'Regional Health Bureau',
                recipientOrg: 'Ministry of Health (PMD Directorate)',
                subject: `DSP [${base31?.dspName || 'RHB Facility Breakdown'}]: Draft Health Facility Breakdown`,
                status: 'Draft',
                dateSubmitted: draftMatrix.date || new Date().toISOString().split('T')[0],
                createdAt: nowIso,
                totalDevices: draftMatrix.columns.length,
                totalQuantity: computedTotalQty,
                totalValuationETB: 0,
                targetedRegions: updatedRegions,
                targetedFacilitiesCount: draftMatrix.rows.length,
                officialLetterRef: base31?.officialLetterRef || '',
                signatory: editorName,
                signatoryRole: currentUser?.role || '',
                lastEditedBy: editorName,
                lastEditedByEmail: editorEmail,
                lastEditedAt: nowIso,
                draftRevision: nextRev,
                itemsIncluded: draftMatrix.columns.map(c => ({
                  material: c.code,
                  description: c.name,
                  quantity: draftMatrix.rows.reduce((sum, r) => sum + (Number(r.quantities[c.id]) || 0), 0),
                  plant: ''
                })),
                facilityMatrixData: stampedMatrix
              };
              return [newDraft32, ...prev];
            });
            setTimeout(() => {
              try {
                window.dispatchEvent(new CustomEvent('epss:force_save_dsp_now', { detail: { reason: 'Stage 3.2 Manual Draft Save' } }));
              } catch {}
            }, 60);
          }}
          onUpdateData={(updated) => {
            const nowIso = updated.lastEditedAt || new Date().toISOString();
            const editorName = updated.lastEditedBy || currentUser?.name || currentUser?.email || 'Regional Coordinator';
            const editorEmail = updated.lastEditedByEmail ?? (currentUser?.email || '');
            setRecords(prev => {
              const isEditableDraft = (r: DspWorkflowRecord) =>
                (r.status as string) === 'Draft' || (r.status as string) === 'Saved Draft';

              const target32Id =
                (selectedRecord &&
                isDossierInTier(selectedRecord, 'rhb-breakdown-management') &&
                canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage) === '3.2' &&
                isEditableDraft(selectedRecord)
                  ? selectedRecord.id
                  : undefined) ||
                prev.find(
                  r =>
                    isDossierInTier(r, 'rhb-breakdown-management') &&
                    canonicalizeSubStage(r.subStage, r.stage) === '3.2' &&
                    isEditableDraft(r) &&
                    (!isRhbScopedUser || records.some(sr => sr.id === r.id))
                )?.id;

              const existingIdx = target32Id ? prev.findIndex(r => r.id === target32Id) : -1;
              const computedTotalQty = updated.rows.reduce((sum, r) => {
                return sum + updated.columns.reduce((csum, c) => csum + (Number(r.quantities[c.id]) || 0), 0);
              }, 0);
              const updatedRegions = lockedRhbRegion
                ? [lockedRhbRegion]
                : Array.from(
                    new Set(
                      updated.rows
                        .map(r => (r.region || '').trim())
                        .filter(reg => reg && reg.toLowerCase() !== 'all')
                    )
                  );
              const nextRev = updated.draftRevision || (existingIdx >= 0 ? (prev[existingIdx].draftRevision || 0) + 1 : 1);

              if (existingIdx >= 0) {
                const updatedRec: DspWorkflowRecord = {
                  ...prev[existingIdx],
                  facilityMatrixData: {
                    ...updated,
                    region: updatedRegions.join(', '),
                    lastEditedBy: editorName,
                    lastEditedByEmail: editorEmail,
                    lastEditedAt: nowIso,
                    draftRevision: nextRev
                  },
                  targetedFacilitiesCount: updated.rows.length,
                  targetedRegions: updatedRegions,
                  totalDevices: updated.columns.length,
                  totalQuantity: computedTotalQty,
                  lastEditedBy: editorName,
                  lastEditedByEmail: editorEmail,
                  lastEditedAt: nowIso,
                  draftRevision: nextRev
                };
                const copy = [...prev];
                copy[existingIdx] = updatedRec;
                return copy;
              }

              // Never overwrite 3.1 Received from MOH or an already-submitted 3.2 dossier; create a dedicated 3.2 working draft instead
              const base31 =
                (selectedRecord &&
                isDossierInTier(selectedRecord, 'rhb-breakdown-management') &&
                canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage) === '3.1'
                  ? selectedRecord
                  : undefined) ||
                rhbScopedRecords.find(
                  r => canonicalizeSubStage(r.subStage, r.stage) === '3.1'
                );

              const regionSlugSource = lockedRhbRegion || updatedRegions[0] || '';
              const regionSlug = regionSlugSource ? `-${regionSlugSource.toLowerCase().replace(/\s+/g, '-')}` : '';
              const draft32Id = base31
                ? `dsp-rhb-draft-${base31.id}${regionSlug}`
                : `dsp-rhb-3-2-working${regionSlug}`;

              const newDraft32: DspWorkflowRecord = {
                id: draft32Id,
                dspRefNumber: base31?.dspRefNumber || `RHB/BRK/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`,
                sourceDossierId: base31?.id,
                sourceDspRefNumber: base31?.dspRefNumber,
                dspName: base31?.dspName || resolveCanonicalEpssDspName(prev) || undefined,
                stage: 'rhb-breakdown-management',
                subStage: '3.2',
                stageTitle: 'Submit Breakdown to MOH',
                senderOrg: lockedRhbRegion ? `${lockedRhbRegion} Regional Health Bureau` : 'Regional Health Bureau',
                recipientOrg: 'Ministry of Health (PMD Directorate)',
                subject: `DSP [${base31?.dspName || 'RHB Facility Breakdown'}]: Draft Health Facility Breakdown`,
                status: 'Draft',
                dateSubmitted: updated.date || new Date().toISOString().split('T')[0],
                createdAt: nowIso,
                totalDevices: updated.columns.length,
                totalQuantity: computedTotalQty,
                totalValuationETB: 0,
                targetedRegions:
                  lockedRhbRegion
                    ? [lockedRhbRegion]
                    : Array.from(new Set(updated.rows.map(r => r.region).filter(Boolean))),
                targetedFacilitiesCount: updated.rows.length,
                officialLetterRef: base31?.officialLetterRef || '',
                signatory: editorName,
                signatoryRole: currentUser?.role || '',
                lastEditedBy: editorName,
                lastEditedByEmail: editorEmail,
                lastEditedAt: nowIso,
                draftRevision: nextRev,
                itemsIncluded: updated.columns.map(c => ({
                  material: c.code,
                  description: c.name,
                  quantity: updated.rows.reduce((sum, r) => sum + (Number(r.quantities[c.id]) || 0), 0),
                  plant: ''
                })),
                facilityMatrixData: {
                  ...updated,
                  lastEditedBy: editorName,
                  lastEditedByEmail: editorEmail,
                  lastEditedAt: nowIso,
                  draftRevision: nextRev
                }
              };
              return [newDraft32, ...prev];
            });
          }}
          title="DSP Submitted Region to MOH - Health Facility Breakdown Matrix"
          subtitle=""
          savedDraftsCount={records.filter((r) => {
            const isDraft = (r.status as string) === 'Draft' || (r.status as string) === 'Saved Draft';
            if (!isDraft) return false;
            return isDossierInTier(r, 'rhb-breakdown-management');
          }).length}
          onOpenSavedDrafts={() => setIsSavedDraftsManagerOpen(true)}
          onDeleteRecord={(recordId) => {
            if (isRhbScopedUser && !records.some(r => r.id === recordId)) {
              return;
            }
            const fullSource = allDspRecords || records;
            const nextRecords = fullSource.filter(r => r.id !== recordId);
            setRecords(prev => prev.filter(r => r.id !== recordId));
            if (selectedRecord?.id === recordId) {
              setSelectedRecord(null);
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
                updateKind: `Remove Sent 3.2 RHB Dossier (${recordId})`
              });
            } catch {}
          }}
        />
      ) : (currentStage === 'rhb-to-moh' || currentStage === 'rhb-breakdown-management' || currentSubStep === '3.2' || currentSubTab === 'dsp-rhb-3-2') && stage3ViewMode === 'ledger' ? (
        <RegionalSubmittedDataView
          records={records}
          onSelectSubTab={onSelectSubTab}
          checkedDossierIds={selectedRhbDossierIds}
          onChangeCheckedDossierIds={setSelectedRhbDossierIds}
          accessScope={accessScope}
          onDeleteDossier={(dossierId) => {
            const fullSource = allDspRecords || records;
            const nextRecords = fullSource.filter(r => r.id !== dossierId);
            setRecords(prev => prev.filter(r => r.id !== dossierId));
            setSelectedRhbDossierIds(prev => prev.filter(id => id !== dossierId));
            if (selectedRecord?.id === dossierId) {
              setSelectedRecord(null);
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
                updateKind: `Remove RHB Submitted Dossier (${dossierId})`
              });
            } catch {}
          }}
        />
      )
 : currentStage === 'moh-to-epss-ho' && stage4ViewMode === 'matrix' ? (
        <Stage4MohSubmittedMatrixTable
          data={
            (selectedRecord &&
            isDossierInTier(selectedRecord, 'moh-osp-management') &&
            canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage) === '2.5' &&
            selectedRecord.stage4MatrixData
              ? selectedRecord.stage4MatrixData
              : records.find(
                  r =>
                    isDossierInTier(r, 'moh-osp-management') &&
                    canonicalizeSubStage(r.subStage, r.stage) === '2.5' &&
                    r.stage4MatrixData
                )?.stage4MatrixData) || {
              date: '',
              region: '',
              columns: DEFAULT_STAGE_4_COLUMNS,
              rows: DEFAULT_STAGE_4_ROWS
            }
          }
          hfListItems={hfListItems}
          isEditable={true}
          dossiers={records.filter(
            r =>
              isDossierInTier(r, 'moh-osp-management') &&
              canonicalizeSubStage(r.subStage, r.stage) === '2.5'
          )}
          sentDossiers={sentToEpssDossiers}
          onDeleteSentDossier={handleDeleteSentEpssDossier}
          selectedDossierId={
            (selectedRecord &&
            isDossierInTier(selectedRecord, 'moh-osp-management') &&
            canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage) === '2.5'
              ? selectedRecord.id
              : records.find(
                  r =>
                    isDossierInTier(r, 'moh-osp-management') &&
                    canonicalizeSubStage(r.subStage, r.stage) === '2.5'
                )?.id) || ''
          }
          onSelectDossier={(dId) => {
            const req = records.find(
              r =>
                r.id === dId &&
                isDossierInTier(r, 'moh-osp-management') &&
                canonicalizeSubStage(r.subStage, r.stage) === '2.5'
            );
            if (req) {
              setSelectedRecord(req);
            }
          }}
          onUpdateData={(updated) => {
            setRecords(prev => {
              const targetId =
                (selectedRecord &&
                isDossierInTier(selectedRecord, 'moh-osp-management') &&
                canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage) === '2.5'
                  ? selectedRecord.id
                  : undefined) ||
                prev.find(
                  r =>
                    isDossierInTier(r, 'moh-osp-management') &&
                    canonicalizeSubStage(r.subStage, r.stage) === '2.5'
                )?.id;
              const existingIdx = targetId ? prev.findIndex(r => r.id === targetId) : -1;
              if (existingIdx >= 0) {
                const updatedRec = {
                  ...prev[existingIdx],
                  stage4MatrixData: updated,
                  targetedFacilitiesCount: updated.rows.length,
                  totalQuantity: updated.rows.reduce((sum, r) => {
                    return sum + updated.columns.reduce((csum, c) => csum + (Number(r.quantities[c.id]) || 0), 0);
                  }, 0)
                };
                const copy = [...prev];
                copy[existingIdx] = updatedRec;
                return copy;
              }
              return prev;
            });
          }}
          onTransmitEPSS={handleMohTransmitToEpss}
          title="DSP Submitted MOH to EPSS - Health Facility Breakdown Matrix"
          subtitle=""
        />
      ) : (currentSubStep === '1.1' || (currentSubTab as string) === 'dsp-ho-1-1' || (currentSubTab as string) === 'dsp-request-moh-epss') ? (
        <DspRequestMohTemplateView
          multipleStockItems={multipleStockItems}
          records={records}
          setRecords={setRecords}
          hfListItems={hfListItems}
          onTriggerCloudSync={onTriggerCloudSync}
          onOpenDspRequestModal={() => setIsCreateModalOpen(true)}
          onSelectSubTab={onSelectSubTab}
        />
      ) : (currentSubStep === '1.2' || currentSubTab === 'dsp-ho-1-2') ? (
        <DspReceivedFromMohView
          records={records}
          setRecords={setRecords}
          multipleStockItems={multipleStockItems}
          subStageTarget="1.2"
          onSelectSubTab={onSelectSubTab}
          onProceedToMapHf={(dossier12) => {
            // Find or create linked 1.3.1 Map HF to Hub record carrying exact 1.2 matrix
            const existing131 = records.find(
              r =>
                (r.stage === 'epss-ho-aggregation' ||
                  canonicalizeSubStage(r.subStage, r.stage) === '1.3.1') &&
                (r.dspRefNumber === dossier12.dspRefNumber ||
                  r.id === `${dossier12.id}-map-131`)
            );
            if (existing131) {
              setSelectedRecord(existing131);
            } else if (dossier12.stage4MatrixData || dossier12.facilityMatrixData) {
              const s4 = dossier12.stage4MatrixData;
              const fm =
                dossier12.facilityMatrixData ||
                (s4 ? convertStage4ToFacilityMatrix(s4) : undefined);
              const new131: DspWorkflowRecord = {
                ...dossier12,
                id: `${dossier12.id}-map-131`,
                stage: 'epss-ho-aggregation',
                subStage: '1.3.1',
                stageTitle: '5. EPSS HO Aggregation (from MOH)',
                facilityMatrixData: fm
              };
              setRecords(prev => [new131, ...prev]);
              setSelectedRecord(new131);
            }
            setActionFeedbackToast(
              `✓ Successfully Sent "${dossier12.dspName || dossier12.dspRefNumber}" from DSP Received from MOH to Map HF to Hub!`
            );
            setTimeout(() => setActionFeedbackToast(null), 5000);
            onSelectSubTab?.('dsp-ho-1-3-1');
          }}
          onTriggerCloudSync={onTriggerCloudSync}
        />
      ) : (currentSubStep === '1.3.1' || (currentSubTab as string) === 'dsp-ho-1-3-1' || (currentSubTab as string) === 'map-hf-hub') ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white border border-slate-200 rounded-2xl p-2.5 shadow-2xs">
            <div className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-md">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span>Map HF to HUB Matrix Table</span>
            </div>

            <button
              type="button"
              onClick={() => {
                const visibleSubset = latest131VisibleMatrixRef.current || activeStage131MatrixData;
                commitStage131MappedData(activeStage131MatrixData, visibleSubset);
                setActionFeedbackToast('✓ Successfully Sent mapped Health Facility data from Map HF to Hub to Item Aggregation!');
                setTimeout(() => setActionFeedbackToast(null), 5000);
                onSelectSubTab?.('dsp-ho-1-3-3');
              }}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <span>Proceed to Item Aggregation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <RegionBreakdownMatrixTable
            key="ho-131-hub-map-matrix"
            data={activeStage131MatrixData}
            hfListItems={hfListItems}
            isEditable={false}
            hideEquipmentConfigurator={true}
            showHubColumn={true}
            isHubMappedInitially={true}
            breakdownRequests={hoMapScopedRecords}
            dspSourceRecords={records}
            dsp22Rows={dsp22Rows}
            allowedTier="head-office-dsp"
            allowedSubStages={['1.2', '1.3.1']}
            hierarchyScopeTitle="Head Office DSP Management (DSP Received from MOH & Map HF to Hub)"
            selectedBreakdownRequestId={activeStage131Record?.id || ''}
            onSelectBreakdownRequest={(reqId) => {
              const req = hoMapScopedRecords.find(r => r.id === reqId);
              if (req) {
                setSelectedRecord(req);
              }
            }}
            onVisibleMatrixChange={(vis) => {
              latest131VisibleMatrixRef.current = vis;
            }}
            onProceedToAggregation={() => {
              const visibleSubset = latest131VisibleMatrixRef.current || activeStage131MatrixData;
              commitStage131MappedData(activeStage131MatrixData, visibleSubset);
              setActionFeedbackToast('✓ Successfully Sent mapped Health Facility data from Map HF to Hub to Item Aggregation!');
              setTimeout(() => setActionFeedbackToast(null), 5000);
              onSelectSubTab?.('dsp-ho-1-3-3');
            }}
            onUpdateData={(updated) => commitStage131MappedData(updated)}
            title="Map HF to EPSS Hub"
            subtitle=""
          />
        </div>
      ) : (currentSubStep === '1.3.2' || (currentSubTab as string) === 'dsp-ho-1-3-2' || (currentSubTab as string) === 'send-dsp-hub') ? (
        <Stage6EpssBranchDispatchView
          records={records}
          setRecords={setRecords}
          hfListItems={hfListItems}
          onSelectSubTab={onSelectSubTab}
          onTriggerCloudSync={onTriggerCloudSync}
          onDeleteSentDossier={(dossierId) => {
            const fullSource = allDspRecords || records;
            const nextRecords = fullSource.filter(r => r.id !== dossierId);
            setRecords(prev => prev.filter(r => r.id !== dossierId));
            if (selectedRecord?.id === dossierId) {
              setSelectedRecord(null);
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
                updateKind: `Remove Sent Branch Dossier (${dossierId})`
              });
            } catch {}
          }}
          onSentSuccess={(msg) => {
            setActionFeedbackToast(msg);
            setTimeout(() => setActionFeedbackToast(null), 5000);
          }}
        />
      ) : (currentSubStep === '1.3.4' || (currentSubTab as string) === 'dsp-ho-1-3-4' || (currentSubTab as string) === 'order-process') ? (
        <Stage5EpssHoAggregationView
          initialTab="order-process"
          preferredDossierId={selectedRecord?.id || activeStage131Record?.id}
          records={records}
          setRecords={setRecords}
          hfListItems={hfListItems}
          setHfListItems={setHfListItems}
          onNavigateToMapHfToHub={() => onSelectSubTab?.('dsp-ho-1-3-1')}
          onNavigateToItemAggregation={() => onSelectSubTab?.('dsp-ho-1-3-3')}
          onProceedToOrderProcess={(proceededDossier) => {
            if (proceededDossier) setSelectedRecord(proceededDossier);
            setActionFeedbackToast(`✓ Successfully Sent ${proceededDossier?.dspName || proceededDossier?.dspRefNumber || 'aggregated items'} from Item Aggregation to Order process!`);
            setTimeout(() => setActionFeedbackToast(null), 5000);
            onSelectSubTab?.('dsp-ho-1-3-4');
          }}
          onTriggerCloudSync={onTriggerCloudSync}
        />
      ) : (currentSubStep === '1.3.3' || (currentSubTab as string) === 'dsp-ho-1-3-3' || (currentSubTab as string) === 'item-aggregation' || (currentStage === 'epss-ho-aggregation' && stage5ViewMode === 'hub-aggregation')) ? (
        <Stage5EpssHoAggregationView
          initialTab="aggregated-matrix"
          preferredDossierId={activeStage131Record?.id || selectedRecord?.id}
          records={records}
          setRecords={setRecords}
          hfListItems={hfListItems}
          setHfListItems={setHfListItems}
          onNavigateToMapHfToHub={() => onSelectSubTab?.('dsp-ho-1-3-1')}
          onNavigateToItemAggregation={() => onSelectSubTab?.('dsp-ho-1-3-3')}
          onProceedToOrderProcess={(proceededDossier) => {
            if (proceededDossier) setSelectedRecord(proceededDossier);
            setActionFeedbackToast(`✓ Successfully Sent ${proceededDossier?.dspName || proceededDossier?.dspRefNumber || 'aggregated items'} from Item Aggregation to Order process!`);
            setTimeout(() => setActionFeedbackToast(null), 5000);
            onSelectSubTab?.('dsp-ho-1-3-4');
          }}
          onTriggerCloudSync={onTriggerCloudSync}
        />
      ) : (currentStage === 'epss-ho-aggregation' && stage5ViewMode === 'hub-aggregation') ? (
        <Stage5EpssHoAggregationView
          preferredDossierId={activeStage131Record?.id || selectedRecord?.id}
          records={records}
          setRecords={setRecords}
          hfListItems={hfListItems}
          setHfListItems={setHfListItems}
          onNavigateToMapHfToHub={() => onSelectSubTab?.('dsp-ho-1-3-1')}
          onNavigateToItemAggregation={() => onSelectSubTab?.('dsp-ho-1-3-3')}
          onProceedToOrderProcess={(proceededDossier) => {
            if (proceededDossier) setSelectedRecord(proceededDossier);
            onSelectSubTab?.('dsp-ho-1-3-4');
          }}
          onTriggerCloudSync={onTriggerCloudSync}
        />
      ) : (currentStage === 'epss-to-branch' || currentSubStep === '4.1' || currentSubTab === 'dsp-branches-4-1') ? (
        <BranchReceivedDspView
          records={records}
          setRecords={setRecords}
          multipleStockItems={multipleStockItems}
          distributionRecords={distributionRecords}
          receivingRecords={receivingRecords}
          mode="4.1"
          onSelectSubTab={onSelectSubTab}
          onTriggerCloudSync={onTriggerCloudSync}
        />
      ) : (currentSubStep === '4.2' || currentSubTab === 'dsp-branches-4-2') ? (
        <BranchReceivedDspView
          records={records}
          setRecords={setRecords}
          multipleStockItems={multipleStockItems}
          distributionRecords={distributionRecords}
          receivingRecords={receivingRecords}
          mode="4.2"
          onSelectSubTab={onSelectSubTab}
          onTriggerCloudSync={onTriggerCloudSync}
        />
      ) : (currentSubStep === '4.3' || currentSubTab === 'dsp-branches-4-3') ? (
        <BranchReceivedDspView
          records={records}
          setRecords={setRecords}
          multipleStockItems={multipleStockItems}
          distributionRecords={distributionRecords}
          receivingRecords={receivingRecords}
          mode="4.3"
          onSelectSubTab={onSelectSubTab}
          onTriggerCloudSync={onTriggerCloudSync}
        />
      ) : (currentSubStep === '2.1' || currentSubTab === 'dsp-moh-2-1') ? (
        <DspReceivedFromMohView
          records={records}
          setRecords={setRecords}
          multipleStockItems={multipleStockItems}
          subStageTarget="2.1"
          isMohScoped={isMohScopedUser}
          onSelectSubTab={onSelectSubTab}
          onProceedToBreakdown={(dossier21) => {
            setSelectedRecord(dossier21);
            setProceededToRhbDossierId(dossier21.id);
            setProceededToRhbNonce(n => n + 1);
            setActionFeedbackToast(
              `✓ Successfully Sent "${dossier21.dspName || dossier21.dspRefNumber}" from DSP Received from EPSS to DSP Request to RHB!`
            );
            setTimeout(() => setActionFeedbackToast(null), 5000);
            onSelectSubTab?.('dsp-moh-2-2');
          }}
          onTriggerCloudSync={onTriggerCloudSync}
        />
      ) : (currentSubStep === '2.2' || currentSubTab === 'dsp-moh-2-2' || currentSubTab === 'dsp-breakdown-moh-rhb') ? (
        <DspBreakdownMohToRhbView
          records={records}
          setRecords={setRecords}
          multipleStockItems={multipleStockItems}
          hfListItems={hfListItems}
          isMohScoped={isMohScopedUser}
          initialColumns={dsp22Columns}
          initialRows={dsp22Rows}
          preferredDossierId={proceededToRhbDossierId || undefined}
          proceedNonce={proceededToRhbNonce}
          dspReceivedEpssRows={
            (proceededToRhbDossierId
              ? records.find(r => r.id === proceededToRhbDossierId)?.itemsIncluded
              : undefined) ||
            records.find(r => isDossierInTier(r, 'moh-osp-management') && canonicalizeSubStage(r.subStage, r.stage) === '2.1')?.itemsIncluded ||
            []
          }
          dspReceivedMohRows={
            records.find(r => isDossierInTier(r, 'head-office-dsp') && canonicalizeSubStage(r.subStage, r.stage) === '1.2')?.itemsIncluded || []
          }
          onSelectSubTab={onSelectSubTab}
          onTriggerCloudSync={onTriggerCloudSync}
          savedDraftsCount={records.filter((r) => {
            const isDraft = (r.status as string) === 'Draft' || (r.status as string) === 'Saved Draft';
            if (!isDraft) return false;
            return isDossierInTier(r, 'moh-osp-management');
          }).length}
          onOpenSavedDrafts={() => setIsSavedDraftsManagerOpen(true)}
          onSelectRecordForBreakdown={(rec) => {
            setSelectedRecord(rec);
            setProceededToRhbDossierId(rec.id);
          }}
        />
      ) : (currentSubStep === '2.3' || currentSubTab === 'dsp-moh-2-3') ? (
        <RegionalSubmittedDataView
          records={records}
          onSelectSubTab={onSelectSubTab}
          checkedDossierIds={selectedRhbDossierIds}
          onChangeCheckedDossierIds={setSelectedRhbDossierIds}
          onDeleteDossier={(dossierId) => {
            const fullSource = allDspRecords || records;
            const nextRecords = fullSource.filter(r => r.id !== dossierId);
            setRecords(prev => prev.filter(r => r.id !== dossierId));
            setSelectedRhbDossierIds(prev => prev.filter(id => id !== dossierId));
            if (selectedRecord?.id === dossierId) {
              setSelectedRecord(null);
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
                updateKind: `Remove Received RHB Dossier (${dossierId})`
              });
            } catch {}
          }}
        />
      ) : (currentSubStep === '2.4' || currentSubTab === 'dsp-moh-2-4' || currentSubTab === 'regional-aggregator') ? (
        <RhbBreakdownAggregationView
          records={records}
          setRecords={setRecords}
          hfListItems={hfListItems}
          selectedSubmissionIds={selectedRhbDossierIds}
          onChangeSelectedSubmissionIds={setSelectedRhbDossierIds}
          onTriggerCloudSync={onTriggerCloudSync}
          onNavigateToSubmitToMoh={isMohScopedUser ? undefined : () => onSelectSubTab?.('dsp-rhb-3-2')}
          onProceedToEpss={(matrixData, summary) => {
            const existingIdx = records.findIndex(
              (r) =>
                r.id === 'dsp-moh-aggr-2-5' ||
                (canonicalizeSubStage(r.subStage, r.stage) === '2.5' && r.stage === 'moh-osp-management')
            );
            const aggrRecord: DspWorkflowRecord = {
              id: existingIdx >= 0 ? records[existingIdx].id : 'dsp-moh-aggr-2-5',
              dspRefNumber:
                existingIdx >= 0
                  ? records[existingIdx].dspRefNumber
                  : `MOH/EPSS-AGGR/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`,
              stage: 'moh-osp-management',
              subStage: '2.5',
              stageTitle: 'DSP Aggr. Submitted to EPSS',
              senderOrg: 'Ministry of Health (PMD Directorate)',
              recipientOrg: 'EPSS Head Office',
              dspName:
                resolveCanonicalEpssDspName(records) ||
                `Consolidated RHB Aggregation (${summary.regions.length} Region${summary.regions.length !== 1 ? 's' : ''})`,
              subject: `DSP Aggregated RHB Submissions Ready for EPSS (${summary.regions.join(', ')}${summary.regions.length > 0 ? ' — ' : ''}${summary.facilityCount} Facilities)`,
              status: 'Sent to EPSS HO',
              dateSubmitted: summary.latestDate,
              totalDevices: summary.columnCount,
              totalQuantity: summary.totalUnits,
              totalValuationETB: 0,
              targetedRegions: summary.regions,
              targetedFacilitiesCount: summary.facilityCount,
              officialLetterRef:
                existingIdx >= 0
                  ? records[existingIdx].officialLetterRef
                  : '',
              signatory: currentUser?.name || '',
              signatoryRole: currentUser?.role || '',
              itemsIncluded: matrixData.columns.map((c) => ({
                material: c.code,
                description: c.name,
                quantity: matrixData.rows.reduce((sum, r) => sum + (Number(r.quantities[c.id]) || 0), 0),
                plant: ''
              })),
              stage4MatrixData: {
                ...matrixData,
                region: summary.regions.join(', ')
              },
              notes: `Consolidated directly from Breakdown Aggregation by RHB (${summary.regions.length} regions: ${summary.regions.join(', ')}, ${summary.facilityCount} facilities, ${summary.columnCount} equipment columns, ${summary.totalUnits} total units).`
            };

            setRecords((prev) => {
              const idx = prev.findIndex((r) => r.id === aggrRecord.id);
              if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = aggrRecord;
                return copy;
              }
              return [aggrRecord, ...prev];
            });
            setSelectedRecord(aggrRecord);
            onTriggerCloudSync?.(
              `✓ Successfully Sent ${summary.regions.length} RHB submission(s) (${summary.facilityCount} facilities, ${summary.totalUnits} units) to DSP Aggr. Submitted to EPSS!`,
              {
                type: 'UPDATE',
                title: `Aggregated ${summary.regions.length} RHB Submissions for EPSS`
              }
            );
            setActionFeedbackToast(
              `✓ Successfully Sent aggregated ${summary.regions.length} region(s) & ${summary.facilityCount} facilities to DSP Aggr. Submitted to EPSS!`
            );
            setTimeout(() => setActionFeedbackToast(null), 5000);
            onSelectSubTab?.('dsp-moh-2-5');
          }}
        />
      ) : (currentSubStep === '2.5' || currentSubTab === 'dsp-moh-2-5' || currentSubTab === 'dsp-submitted-moh-epss-ho') ? (
        <Stage4MohSubmittedMatrixTable
          data={
            (selectedRecord &&
            isDossierInTier(selectedRecord, 'moh-osp-management') &&
            canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage) === '2.5' &&
            selectedRecord.stage4MatrixData
              ? selectedRecord.stage4MatrixData
              : records.find(
                  (r) =>
                    isDossierInTier(r, 'moh-osp-management') &&
                    canonicalizeSubStage(r.subStage, r.stage) === '2.5' &&
                    r.stage4MatrixData
                )?.stage4MatrixData) || liveAggregatedStage4Data
          }
          hfListItems={hfListItems}
          isEditable={true}
          dossiers={records.filter(
            (r) =>
              isDossierInTier(r, 'moh-osp-management') &&
              canonicalizeSubStage(r.subStage, r.stage) === '2.5'
          )}
          sentDossiers={sentToEpssDossiers}
          onDeleteSentDossier={handleDeleteSentEpssDossier}
          selectedDossierId={
            (selectedRecord &&
            isDossierInTier(selectedRecord, 'moh-osp-management') &&
            canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage) === '2.5' &&
            selectedRecord.stage4MatrixData
              ? selectedRecord.id
              : records.find(
                  (r) =>
                    isDossierInTier(r, 'moh-osp-management') &&
                    canonicalizeSubStage(r.subStage, r.stage) === '2.5' &&
                    r.stage4MatrixData
                )?.id) || ''
          }
          onSelectDossier={(dId) => {
            const req = records.find(
              r =>
                r.id === dId &&
                isDossierInTier(r, 'moh-osp-management') &&
                canonicalizeSubStage(r.subStage, r.stage) === '2.5'
            );
            if (req) {
              setSelectedRecord(req);
            }
          }}
          onUpdateData={(updated) => {
            setRecords(prev => {
              const targetId =
                (selectedRecord &&
                isDossierInTier(selectedRecord, 'moh-osp-management') &&
                canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage) === '2.5'
                  ? selectedRecord.id
                  : undefined) ||
                prev.find(
                  (r) =>
                    isDossierInTier(r, 'moh-osp-management') &&
                    canonicalizeSubStage(r.subStage, r.stage) === '2.5' &&
                    r.stage4MatrixData
                )?.id;
              const existingIdx = targetId ? prev.findIndex(r => r.id === targetId) : -1;
              const totalQty = updated.rows.reduce((sum, r) => {
                return sum + updated.columns.reduce((csum, c) => csum + (Number(r.quantities[c.id]) || 0), 0);
              }, 0);
              if (existingIdx >= 0 && prev[existingIdx]) {
                const updatedRegions = Array.from(
                  new Set(updated.rows.map(r => (r.region || '').trim()).filter(Boolean))
                );
                const updatedRec = {
                  ...prev[existingIdx],
                  stage4MatrixData: {
                    ...updated,
                    region: updatedRegions.join(', ')
                  },
                  targetedRegions: updatedRegions,
                  targetedFacilitiesCount: updated.rows.length,
                  totalDevices: updated.columns.length,
                  totalQuantity: totalQty
                };
                const copy = [...prev];
                copy[existingIdx] = updatedRec;
                return copy;
              }
              const newRec: DspWorkflowRecord = {
                id: 'dsp-moh-aggr-2-5',
                dspRefNumber: `MOH/EPSS-AGGR/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`,
                dspName: resolveCanonicalEpssDspName(prev) || undefined,
                stage: 'moh-osp-management',
                subStage: '2.5',
                stageTitle: 'DSP Aggr. Submitted to EPSS',
                senderOrg: 'Ministry of Health (PMD Directorate)',
                recipientOrg: 'EPSS Head Office',
                subject: `DSP Aggregated RHB Breakdown (${updated.rows.length} Facilities)`,
                status: 'Sent to EPSS HO',
                dateSubmitted: updated.date || new Date().toISOString().split('T')[0],
                totalDevices: updated.columns.length,
                totalQuantity: totalQty,
                totalValuationETB: 0,
                targetedRegions: Array.from(new Set(updated.rows.map(r => r.region).filter(Boolean))),
                targetedFacilitiesCount: updated.rows.length,
                officialLetterRef: '',
                signatory: currentUser?.name || '',
                signatoryRole: currentUser?.role || '',
                itemsIncluded: updated.columns.map(c => ({
                  material: c.code,
                  description: c.name,
                  quantity: updated.rows.reduce((sum, r) => sum + (Number(r.quantities[c.id]) || 0), 0),
                  plant: ''
                })),
                stage4MatrixData: updated
              };
              return [newRec, ...prev];
            });
          }}
          onTransmitEPSS={handleMohTransmitToEpss}
          title="DSP Aggr. Submitted to EPSS - Health Facility Matrix"
          subtitle="Official two-tier equipment allocation matrix submitted by MOH PMD to EPSS Head Office"
        />
      ) : (
        <>
          {/* Filter and Search Bar — Hidden from view per user request */}
          <div className="hidden bg-white border border-slate-200 rounded-xl p-3 flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search material, description, DSP ref, letter number, organization..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/20 transition-all"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* Aging & Date Count SLA Filter */}
              <select
                value={agingFilter}
                onChange={(e) => setAgingFilter(e.target.value as any)}
                className="bg-white border border-slate-200 text-xs text-slate-700 font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500 cursor-pointer shadow-sm hover:border-slate-300 transition-colors"
              >
                <option value="all">All Date Counts & Aging</option>
                <option value="pending">⏳ Awaiting Action (Active Count)</option>
                <option value="overdue">⚠️ Action Overdue (&gt;3 Days)</option>
                <option value="completed">✓ Action Completed (Turnaround)</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-white border border-slate-200 text-xs text-slate-700 font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-amber-500 cursor-pointer shadow-sm hover:border-slate-300 transition-colors"
              >
                <option value="all">All Dossier Statuses</option>
                {DSP_STATUS_ORDER.map(st => (
                  <option key={st} value={st} title={DSP_STATUS_DEFINITIONS[st].description}>
                    {st}
                  </option>
                ))}
              </select>

              {currentStage === 'all' && (
                <select
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value)}
                  className="bg-white border border-slate-200 text-xs text-slate-700 font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-purple-500 cursor-pointer shadow-sm hover:border-slate-300 transition-colors"
                >
                  <option value="all">All DSP Management Tiers</option>
                  {stagesList.map(s => (
                    <option key={s.id} value={s.stageKey}>{s.label}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

      {/* Mechanism 1: Request Items & Order Process Master Table */}

        <div className={currentStage === 'moh-osp-management' ? 'hidden' : `${isLedgerFullScreen ? 'fixed inset-0 z-[60] w-screen h-screen bg-slate-50 p-4 md:p-6 overflow-y-auto' : 'bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm'}`}>
          {currentStage === 'head-office-dsp' ? (
            <>
              <button
                type="button"
                onClick={() => setShowHeadOfficeSummaryMatrix(!showHeadOfficeSummaryMatrix)}
                className="hidden w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                  <span className="text-xs font-black text-slate-900 uppercase tracking-wider whitespace-nowrap">
                    Summary: {stagesList.find(s => s.stageKey === currentStage)?.label}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-100 text-amber-800">
                    {filteredRecords.length} Documents
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
                  <span>{showHeadOfficeSummaryMatrix ? 'Hide Matrix' : 'View Matrix'}</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showHeadOfficeSummaryMatrix ? 'rotate-180' : ''}`} />
                </div>
              </button>

              {showHeadOfficeSummaryMatrix && (
                <div className="border-t border-slate-200">
                  <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const csv = filteredRecords.map((r, idx) => {
                          const dspInfo = getDossierDisplayInfo(r, idx);
                          return {
                            'S/N': idx + 1,
                            'Date': r.dateSubmitted,
                            'DSP Name': dspInfo.dspName,
                            'Authorized person': dspInfo.authorizedPerson,
                            'Role': r.signatoryRole || dspInfo.role || '',
                            'Status': dspInfo.status,
                            'Reference': r.dspRefNumber
                          };
                        });
                        downloadCSV(`dossier-summary-${Date.now()}.csv`, csv);
                      }}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Summary CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsLedgerFullScreen(prev => !prev)}
                      className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                      title={isLedgerFullScreen ? 'Exit full screen' : 'Expand full screen'}
                    >
                      {isLedgerFullScreen ? <Minimize2 className="w-3.5 h-3.5 text-amber-600" /> : <Maximize2 className="w-3.5 h-3.5 text-slate-600" />}
                      <span>{isLedgerFullScreen ? 'Exit Full' : 'Expand'}</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto bg-white">
                    <table className="w-full text-left text-xs border-collapse border border-slate-900">
                      <thead>
                        <tr className="bg-white text-xs font-bold italic text-slate-950 select-none">
                          <th className="py-2 px-3 border border-slate-900 w-14">S/N</th>
                          <th className="py-2 px-3 border border-slate-900 w-28">Date</th>
                          <th className="py-2 px-3 border border-slate-900 min-w-[180px]">DSP Name</th>
                          <th className="py-2 px-3 border border-slate-900 w-44">Authorized person</th>
                          <th className="py-2 px-3 border border-slate-900 w-36">Role</th>
                          <th className="py-2 px-3 border border-slate-900 w-24">View</th>
                          <th className="py-2 px-3 border border-slate-900 w-32">Action</th>
                        </tr>
                      </thead>
                      <tbody className="text-slate-900 bg-white">
                        {filteredRecords.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-12 text-center border border-slate-900 bg-slate-50/30">
                              <div className="flex flex-col items-center gap-2">
                                <FileText className="w-8 h-8 text-slate-200" />
                                <p className="text-slate-400 font-medium italic">No archived documents match the current filters.</p>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          filteredRecords.map((rec, idx) => {
                            const dspInfo = getDossierDisplayInfo(rec, idx);
                            return (
                              <tr key={rec.id} className="hover:bg-amber-50/40 transition-colors">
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
                                  {rec.signatoryRole || dspInfo.role || ''}
                                </td>
                                <td className="py-2 px-3 border border-slate-900">
                                  <button
                                    type="button"
                                    onClick={() => { setSelectedRecord(rec); setIsDossierDetailModalOpen(true); }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 hover:bg-black text-white text-[11px] font-bold cursor-pointer"
                                    title="View archived document details"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>View</span>
                                  </button>
                                </td>
                                <td className="py-2 px-3 border border-slate-900">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenActionModal(rec)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-black uppercase cursor-pointer"
                                    title="Take action on archived document"
                                  >
                                    <Zap className="w-3 h-3" />
                                    <span>Action</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className={currentStage === 'moh-osp-management' ? 'hidden' : 'p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3'}>
                <button
                  type="button"
                  onClick={() => setShowStageSummaryMatrix(!showStageSummaryMatrix)}
                  className="flex items-center gap-2 flex-wrap text-left cursor-pointer hover:opacity-80 transition"
                >
                  <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                  <span className="text-xs font-black text-slate-900 uppercase tracking-wider whitespace-nowrap">
                    Summary: {currentStage === 'all' ? 'All Workflow Dossiers' : stagesList.find(s => s.stageKey === currentStage)?.label} ({filteredRecords.length} Documents)
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  {showStageSummaryMatrix && (
                    <button
                      type="button"
                      onClick={() => {
                        const csv = filteredRecords.map((r, idx) => {
                          const dspInfo = getDossierDisplayInfo(r, idx);
                          return {
                            'S/N': idx + 1,
                            'Date': r.dateSubmitted,
                            'DSP Name': dspInfo.dspName,
                            'Authorized person': dspInfo.authorizedPerson,
                            'Role': dspInfo.role,
                            'Status': dspInfo.status,
                            'Reference': r.dspRefNumber
                          };
                        });
                        downloadCSV(`dossier-summary-${Date.now()}.csv`, csv);
                      }}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Summary CSV</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsLedgerFullScreen(prev => !prev)}
                    className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                    title={isLedgerFullScreen ? 'Exit full screen' : 'Expand full screen'}
                  >
                    {isLedgerFullScreen ? <Minimize2 className="w-3.5 h-3.5 text-amber-600" /> : <Maximize2 className="w-3.5 h-3.5 text-slate-600" />}
                    <span>{isLedgerFullScreen ? 'Exit Full' : 'Expand'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStageSummaryMatrix(!showStageSummaryMatrix)}
                    className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                  >
                    <span>{showStageSummaryMatrix ? 'Hide' : 'Show'}</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showStageSummaryMatrix ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>

              {showStageSummaryMatrix && (
              <div className="overflow-x-auto bg-white">
                <table className="w-full text-left text-xs border-collapse border border-slate-900">
                  <thead>
                    <tr className="bg-white text-xs font-bold italic text-slate-950 select-none">
                      <th className="py-2 px-3 border border-slate-900 w-14">S/N</th>
                      <th className="py-2 px-3 border border-slate-900 w-28">Date</th>
                      <th className="py-2 px-3 border border-slate-900 min-w-[180px]">DSP Name</th>
                      <th className="py-2 px-3 border border-slate-900 w-44">Authorized person</th>
                      <th className="py-2 px-3 border border-slate-900 w-36">Role</th>
                      <th className="py-2 px-3 border border-slate-900 w-24">View</th>
                      <th className="py-2 px-3 border border-slate-900 w-32">Action</th>
                    </tr>
                  </thead>
                  <tbody className="text-slate-900 bg-white">
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center border border-slate-900 bg-slate-50/30">
                          <div className="flex flex-col items-center gap-2">
                            <FileText className="w-8 h-8 text-slate-200" />
                            <p className="text-slate-400 font-medium italic">No archived documents match the current filters.</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredRecords.map((rec, idx) => {
                        const dspInfo = getDossierDisplayInfo(rec, idx);
                        return (
                          <tr key={rec.id} className="hover:bg-amber-50/40 transition-colors">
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
                                onClick={() => { setSelectedRecord(rec); setIsDossierDetailModalOpen(true); }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 hover:bg-black text-white text-[11px] font-bold cursor-pointer"
                                title="View archived document details"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View</span>
                              </button>
                            </td>
                            <td className="py-2 px-3 border border-slate-900">
                              <button
                                type="button"
                                onClick={() => handleOpenActionModal(rec)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-black uppercase cursor-pointer"
                                title="Take action on archived document"
                              >
                                <Zap className="w-3 h-3" />
                                <span>Action</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              )}
            </>
          )}
        </div>

      </>
      )}

      {/* Detailed DSP Dossier Modal */}
      {isDossierDetailModalOpen && selectedRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-900">Dossier Details</span>
                  {(() => {
                    const hInfo = getDspHierarchyInfo(selectedRecord);
                    return (
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${hInfo.badgeClasses}`}>
                        {hInfo.badgeText}
                      </span>
                    );
                  })()}
                </div>
                <h3 className="text-sm font-bold text-slate-900 mt-1">
                  {selectedRecord.dspName || selectedRecord.subject.match(/DSP \[(.*?)\]/)?.[1] || selectedRecord.subject}
                </h3>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsDossierDetailModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg cursor-pointer transition-colors hover:bg-slate-100"
                  title="Close dossier"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Official Letter Routing Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
              <div className="grid grid-cols-1 gap-2">
                <div>
                  <span className="text-slate-500 text-[10px] block font-bold uppercase tracking-tight">SUBMISSION DATE</span>
                  <span className="text-slate-700 font-medium">{selectedRecord.dateSubmitted}</span>
                </div>
              </div>
            </div>

            {/* Date Count & Action Turnaround Card */}
            {(() => {
              const dateInfo = computeDateCount(
                selectedRecord.dateSubmitted,
                selectedRecord.actionTakenDate || selectedRecord.approvedDate,
                selectedRecord.status,
                selectedRecord.actionTakenBy,
                selectedRecord.actionType,
                selectedRecord.turnaroundDays
              );
              return (
                <div className={`p-3.5 rounded-xl border ${dateInfo.badgeClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs`}>
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-white/90 rounded-xl shadow-2xs shrink-0 mt-0.5">
                      {dateInfo.isActionTaken ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <Clock className="w-5 h-5 text-amber-600 animate-pulse" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black uppercase tracking-wider">
                          {dateInfo.isActionTaken ? 'MOH Action Completed & Turnaround Finalized' : 'Active Date Count Tracker (MOH/RHB to MOH)'}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/80 border border-current">
                          {dateInfo.label}
                        </span>
                      </div>
                      <div className="text-xs text-slate-700 font-medium mt-1">
                        {dateInfo.isActionTaken ? (
                          <>
                            Action Decision: <span className="font-bold text-slate-900">{selectedRecord.actionType || ''}</span> on <span className="font-mono font-bold text-slate-900">{selectedRecord.actionTakenDate || selectedRecord.dateSubmitted || ''}</span> by <span className="font-semibold text-slate-900">{selectedRecord.actionTakenBy || ''}</span>
                            {selectedRecord.actionNotes && (
                              <div className="text-[11px] text-slate-600 italic mt-0.5">
                                &ldquo;{selectedRecord.actionNotes}&rdquo;
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            Transmitted on <span className="font-bold font-mono">{selectedRecord.dateSubmitted}</span>. Date counter is actively running while awaiting MOH review & action.
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {selectedRecord.stage === 'moh-to-epss' && (
                    <button
                      onClick={() => handleOpenActionModal(selectedRecord)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shrink-0"
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-300" />
                      <span>{dateInfo.isActionTaken ? 'Update Action' : 'Take Action Now'}</span>
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Direction-Aware Dossier Payload View (1-to-1 Exact Sent Data) */}
            {(() => {
              const recSub = canonicalizeSubStage(selectedRecord.subStage, selectedRecord.stage);
              const isEpssToMoh = recSub === '1.1' || recSub === '2.1' || selectedRecord.stage === 'moh-to-epss';
              const isMohToRhb = recSub === '2.2' || recSub === '3.1' || selectedRecord.stage === 'moh-to-rhb';

              if (isEpssToMoh) {
                const hasCustomExact =
                  Array.isArray(selectedRecord.exactColumns) &&
                  selectedRecord.exactColumns.length > 0 &&
                  Array.isArray(selectedRecord.exactRows) &&
                  selectedRecord.exactRows.length > 0;
                const exactColsToShow = hasCustomExact ? selectedRecord.exactColumns! : [...DSP_REQUEST_TEMPLATE_COLUMNS];

                return (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700 flex items-center justify-between px-1">
                      <span className="flex items-center gap-1.5 uppercase tracking-wider text-[11px] font-black">
                        <FileText className="w-3.5 h-3.5 text-amber-600" />
                        <span>Exact EPSS ➔ MOH Request Dossier ({exactColsToShow.length}-Column Format)</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md font-bold">
                          {hasCustomExact ? selectedRecord.exactRows!.length : selectedRecord.itemsIncluded.length} Materials
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const csv = hasCustomExact
                              ? selectedRecord.exactRows!.map((row) => {
                                  const obj: Record<string, any> = {};
                                  exactColsToShow.forEach((col) => { obj[col] = row[col] ?? ''; });
                                  return obj;
                                })
                              : selectedRecord.itemsIncluded.map((item, idx) => ({
                                  'S/N': item.srNo ?? idx + 1,
                                  'Material': item.material,
                                  'Material Description': item.description || item.materialDescription || '',
                                  'Qty': item.quantity ?? item.qty ?? 0,
                                  'Total Amount': item.totalAmount ?? 0,
                                  'Valuation Type Desc': item.valuationTypeDesc ?? '',
                                  'WBS Element': item.wbsElement ?? '',
                                  'Budget Source': item.budgetSource ?? '',
                                  'Request Date': item.requestDate || selectedRecord.dateSubmitted || '',
                                  'DSP request to': item.dspRequestTo ?? ''
                                }));
                            downloadCSV(`dossier-${selectedRecord.dspRefNumber}-exact.csv`, csv);
                          }}
                          className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs"
                        >
                          <Download className="w-3 h-3" />
                          <span>Export Exact CSV</span>
                        </button>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-2xs max-h-80 overflow-y-auto overflow-x-auto">
                      {hasCustomExact ? (
                        <table className="w-full text-left text-xs border-collapse min-w-[900px]">
                          <thead>
                            <tr className="bg-[#FFA500] border-b-2 border-black text-black italic font-bold text-[11px]">
                              {exactColsToShow.map((col) => (
                                <th key={col} className="p-2 border-r border-black whitespace-nowrap">
                                  {col}
                                </th>
                              ))}
                              <th className="p-2 text-center w-12">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {selectedRecord.exactRows!.map((row, idx) => (
                              <tr key={idx} className="hover:bg-amber-50/40">
                                {exactColsToShow.map((col) => (
                                  <td key={`${idx}-${col}`} className="p-2 border-r border-slate-200 text-slate-900 whitespace-nowrap">
                                    {String(row[col] ?? '')}
                                  </td>
                                ))}
                                <td className="p-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveItemFromRecord(selectedRecord.id, idx)}
                                    className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                                    title="Remove item from this dossier"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <table className="w-full text-left text-xs border-collapse min-w-[900px]">
                          <thead>
                            <tr className="bg-[#FFA500] border-b-2 border-black text-black italic font-bold text-[11px]">
                              <th className="p-2 border-r border-black w-10 text-center">S/N</th>
                              <th className="p-2 border-r border-black font-mono">Material</th>
                              <th className="p-2 border-r border-black">Material Description</th>
                              <th className="p-2 border-r border-black text-right">Qty</th>
                              <th className="p-2 border-r border-black text-right">Total Amount</th>
                              <th className="p-2 border-r border-black">Valuation Type Desc</th>
                              <th className="p-2 border-r border-black font-mono">WBS Element</th>
                              <th className="p-2 border-r border-black text-center">Budget Source</th>
                              <th className="p-2 border-r border-black text-center">Request Date</th>
                              <th className="p-2 border-r border-black text-center">DSP request to</th>
                              <th className="p-2 text-center w-12">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {selectedRecord.itemsIncluded.map((item, idx) => {
                              const qty = item.quantity ?? item.qty ?? 0;
                              const totalAmt = item.totalAmount ?? 0;
                              return (
                                <tr key={idx} className="hover:bg-amber-50/40">
                                  <td className="p-2 border-r border-slate-200 text-center font-mono text-slate-500">{item.srNo ?? idx + 1}</td>
                                  <td className="p-2 border-r border-slate-200 font-mono font-bold text-indigo-950">{item.material}</td>
                                  <td className="p-2 border-r border-slate-200 text-slate-900 font-medium">
                                    {item.description || item.materialDescription || ''}
                                  </td>
                                  <td className="p-2 border-r border-slate-200 text-right font-mono font-black text-cyan-800">{formatNumber(qty)}</td>
                                  <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-emerald-700">{formatCurrency(totalAmt)}</td>
                                  <td className="p-2 border-r border-slate-200 text-slate-700">{item.valuationTypeDesc ?? ''}</td>
                                  <td className="p-2 border-r border-slate-200 font-mono text-slate-800">{item.wbsElement ?? ''}</td>
                                  <td className="p-2 border-r border-slate-200 text-center font-mono font-bold text-indigo-800">{item.budgetSource ?? ''}</td>
                                  <td className="p-2 border-r border-slate-200 text-center font-mono text-slate-600">{item.requestDate || selectedRecord.dateSubmitted || ''}</td>
                                  <td className="p-2 border-r border-slate-200 text-center font-semibold text-amber-900">{item.dspRequestTo ?? ''}</td>
                                  <td className="p-2 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveItemFromRecord(selectedRecord.id, idx)}
                                      className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                                      title="Remove item from this dossier"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                );
              }

              if (isMohToRhb && selectedRecord.facilityMatrixData) {
                const fm = selectedRecord.facilityMatrixData;
                return (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700 flex items-center justify-between px-1">
                      <span className="flex items-center gap-1.5 uppercase tracking-wider text-[11px] font-black">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                        <span>Exact MOH ➔ RHB Regional Quota Breakdown Matrix</span>
                      </span>
                      <span className="text-[10px] font-mono bg-teal-100 text-teal-900 px-2 py-0.5 rounded-md font-bold">
                        {fm.rows.length} Regions • {fm.columns.length} Items
                      </span>
                    </div>
                    <div className="bg-white border border-slate-300 rounded-xl overflow-x-auto max-h-80 overflow-y-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-[#0B1527] text-white text-[11px] font-bold">
                            <th className="p-2 border-r border-white/10 text-center w-10">S/N</th>
                            <th className="p-2 border-r border-white/10">Date</th>
                            <th className="p-2 border-r border-white/10">Region</th>
                            <th className="p-2 border-r border-white/10">Budget Source</th>
                            {fm.columns.map(c => (
                              <th key={c.id} className="p-2 border-r border-white/10 text-center min-w-[110px]">
                                <div>{c.name}</div>
                                <div className="text-[9px] font-mono text-amber-300">{c.code}</div>
                              </th>
                            ))}
                            <th className="p-2 text-center bg-slate-800">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {fm.rows.map((r, idx) => {
                            const rowSum = fm.columns.reduce((s, c) => s + (Number(r.quantities[c.id]) || 0), 0);
                            return (
                              <tr key={r.id || idx} className="hover:bg-teal-50/40">
                                <td className="p-2 border-r border-slate-200 text-center font-mono text-slate-500">{idx + 1}</td>
                                <td className="p-2 border-r border-slate-200 font-mono text-slate-600">{r.date || fm.date}</td>
                                <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{r.region}</td>
                                <td className="p-2 border-r border-slate-200 font-mono text-indigo-800">{r.packages || ''}</td>
                                {fm.columns.map(c => (
                                  <td key={c.id} className="p-2 border-r border-slate-200 text-center font-mono font-bold text-slate-800">
                                    {Number(r.quantities[c.id]) || 0}
                                  </td>
                                ))}
                                <td className="p-2 text-center font-mono font-black text-teal-800 bg-teal-50">{formatNumber(rowSum)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              }

              const facilityMatrixPayload = selectedRecord.stage4MatrixData || selectedRecord.facilityMatrixData;
              if (facilityMatrixPayload) {
                return (
                  <div className="space-y-2 border-t border-slate-200 pt-3">
                    <DossierFacilityMatrixDetailsTable
                      data={facilityMatrixPayload}
                      record={selectedRecord}
                      title="Exact Sent Health Facility Breakdown Matrix"
                      subtitle="Official two-tier equipment allocation matrix as transmitted (Full Columns Dossier)"
                      onResendEmail={handleResendDossierEmail}
                      onResendWhatsApp={handleResendDossierWhatsApp}
                    />
                  </div>
                );
              }

              return (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700 px-1 uppercase tracking-wider">
                    Sent Equipment Quantities Summary
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                          <th className="p-2.5 border-r border-slate-200 w-10 text-center">S/N</th>
                          <th className="p-2.5 border-r border-slate-200 font-mono">Material Code</th>
                          <th className="p-2.5 border-r border-slate-200">Description</th>
                          <th className="p-2.5 text-right">Quantity</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedRecord.itemsIncluded.map((item, idx) => (
                          <tr key={idx}>
                            <td className="p-2 border-r border-slate-200 text-center font-mono text-slate-500">{idx + 1}</td>
                            <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-900">{item.material}</td>
                            <td className="p-2 border-r border-slate-200 text-slate-800">{item.description}</td>
                            <td className="p-2 text-right font-mono font-black text-cyan-700">{formatNumber(item.quantity || 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {/* Signatory Footnote */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
              <div>
                <span className="text-[10px] text-slate-500 block font-bold">AUTHORIZED SIGNATORY</span>
                <span className="font-bold text-slate-900">{selectedRecord.signatory}</span>
                <span className="text-[10px] text-slate-500 block font-medium">{selectedRecord.signatoryRole}</span>
              </div>
              <div className="text-right flex flex-col items-end">
                <span className="text-[10px] text-slate-500 block font-bold uppercase tracking-wider">STATUS & DURATION</span>
                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap justify-end">
                  {(() => {
                    const statusDef = getDspStatusDefinition(selectedRecord.status, selectedRecord.subStage, selectedRecord.stage);
                    return (
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusDef.badgeClasses}`}
                        title={statusDef.description}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusDef.dotColor}`} />
                        <span>{statusDef.label}</span>
                      </span>
                    );
                  })()}
                  {(() => {
                    const dateInfo = computeDateCount(
                      selectedRecord.dateSubmitted,
                      selectedRecord.actionTakenDate || selectedRecord.approvedDate,
                      selectedRecord.status,
                      selectedRecord.actionTakenBy,
                      selectedRecord.actionType,
                      selectedRecord.turnaroundDays
                    );
                    return (
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${dateInfo.badgeClass}`}>
                        {dateInfo.isActionTaken ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>{dateInfo.days}d to Action</span>
                          </>
                        ) : dateInfo.days > 5 ? (
                          <>
                            <AlertCircle className="w-3 h-3 text-rose-600 animate-pulse" />
                            <span>🚨 {dateInfo.days}d Overdue</span>
                          </>
                        ) : dateInfo.days > 2 ? (
                          <>
                            <AlertCircle className="w-3 h-3 text-amber-600" />
                            <span>⚠️ {dateInfo.days}d at MOH</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3 text-cyan-600" />
                            <span>{dateInfo.days}d Elapsed</span>
                          </>
                        )}
                      </span>
                    );
                  })()}
                </div>
              </div>
            </div>
            
            {/* Transmitted Files Archive */}
            {(selectedRecord.excelFile || selectedRecord.pdfFile || selectedRecord.zipFile) && (
              <div className="space-y-2">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5 px-1">
                  <Archive size={12} className="text-amber-500" />
                  <span>Transmitted Files Archive</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedRecord.excelFile && (
                    <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2 shadow-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-1.5 bg-emerald-50 rounded-lg text-emerald-600 shrink-0 border border-emerald-100">
                          <FileSpreadsheet size={16} />
                        </div>
                        <div className="text-left min-w-0">
                          <div className="text-[11px] font-bold text-slate-900 truncate">{selectedRecord.excelFile.name}</div>
                          <div className="text-[9px] text-slate-500 font-mono font-medium">Excel Dataset</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={async () => {
                            const file = new File([selectedRecord.excelFile!.blob], selectedRecord.excelFile!.name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                            if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                              try {
                                await navigator.share({ title: selectedRecord.excelFile!.name, files: [file] });
                              } catch (e) {}
                            } else if (navigator.share) {
                              try {
                                await navigator.share({ title: selectedRecord.excelFile!.name, text: `EPSS DSP Excel: ${selectedRecord.excelFile!.name}` });
                              } catch (e) {}
                            } else if (navigator.clipboard && (window as any).ClipboardItem) {
                              try {
                                const item = new (window as any).ClipboardItem({ [file.type]: file });
                                await navigator.clipboard.write([item]);
                                alert(`Copied ${file.name} to clipboard for pasting!`);
                              } catch (e) {
                                alert(`Ready: ${file.name}`);
                              }
                            }
                          }}
                          className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer transition shadow-sm"
                          title="Share Excel File via OS Native Share Sheet"
                        >
                          <Share2 size={13} />
                        </button>
                        <button
                          onClick={() => {
                            const url = URL.createObjectURL(selectedRecord.excelFile!.blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = selectedRecord.excelFile!.name;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg cursor-pointer transition shadow-sm"
                          title="Download Excel Backup"
                        >
                          <Download size={13} />
                        </button>
                      </div>
                    </div>
                  )}
                  {selectedRecord.pdfFile && (
                    <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2 shadow-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-1.5 bg-indigo-50 rounded-lg text-indigo-600 shrink-0 border border-indigo-100">
                          <FileText size={16} />
                        </div>
                        <div className="text-left min-w-0">
                          <div className="text-[11px] font-bold text-slate-900 truncate">{selectedRecord.pdfFile.name}</div>
                          <div className="text-[9px] text-slate-500 font-mono font-medium">Official PDF Letter</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={async () => {
                            const file = new File([selectedRecord.pdfFile!.blob], selectedRecord.pdfFile!.name, { type: 'application/pdf' });
                            if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                              try {
                                await navigator.share({ title: selectedRecord.pdfFile!.name, files: [file] });
                              } catch (e) {}
                            } else if (navigator.share) {
                              try {
                                await navigator.share({ title: selectedRecord.pdfFile!.name, text: `EPSS DSP Letter: ${selectedRecord.pdfFile!.name}` });
                              } catch (e) {}
                            }
                          }}
                          className="p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer transition shadow-sm"
                          title="Share PDF Letter via OS Native Share Sheet"
                        >
                          <Share2 size={13} />
                        </button>
                        <button
                          onClick={() => {
                            const url = URL.createObjectURL(selectedRecord.pdfFile!.blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = selectedRecord.pdfFile!.name;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg cursor-pointer transition shadow-sm"
                          title="Download PDF Letter Backup"
                        >
                          <Download size={13} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {selectedRecord.zipFile && (
                  <button
                    onClick={() => {
                      const url = URL.createObjectURL(selectedRecord.zipFile!.blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = selectedRecord.zipFile!.name;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="w-full p-2.5 rounded-xl bg-purple-50 border border-purple-200 flex items-center gap-3 hover:bg-purple-100 transition group cursor-pointer shadow-sm"
                  >
                    <div className="p-1.5 bg-white border border-purple-200 rounded-lg text-purple-600 group-hover:scale-110 transition-transform">
                      <Archive size={16} />
                    </div>
                    <div className="text-left min-w-0">
                      <div className="text-[11px] font-bold text-purple-900 truncate">{selectedRecord.zipFile.name}</div>
                      <div className="text-[9px] text-purple-600 font-mono font-medium uppercase tracking-tighter">Batch Archived Bundle (Full Package)</div>
                    </div>
                    <Download size={14} className="ml-auto text-purple-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              {selectedRecord.stage === 'moh-to-epss' && (
                <button
                  onClick={() => handleOpenActionModal(selectedRecord)}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-300" />
                  <span>{selectedRecord.actionTakenDate || normalizeDspStatus(selectedRecord.status, selectedRecord.subStage, selectedRecord.stage) === 'Verified by MOH' ? 'Update MOH Action' : 'Take Action on Request'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleResendDossierEmail(selectedRecord)}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95"
                title="Resend this dossier via Email"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Resend via Email</span>
              </button>
              <button
                type="button"
                onClick={() => handleResendDossierWhatsApp(selectedRecord)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95"
                title="Resend this dossier via WhatsApp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Resend via WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => setIsDossierDetailModalOpen(false)}
                className="px-4 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold transition cursor-pointer border border-slate-200 shadow-sm"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Take Action on DSP Request (EPSS to MOH) Modal */}
      {isActionModalOpen && actionTargetRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-5 space-y-4">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-1 bg-amber-50 text-amber-600 border border-amber-200 rounded-md">
                    <Zap className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Take Action: DSP Request (EPSS to MOH)
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Submission Date: <span className="font-mono font-bold text-slate-700">{actionTargetRecord.dateSubmitted}</span>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsActionModalOpen(false);
                  setActionTargetRecord(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Date Count & Aging Status Banner */}
            {(() => {
              const dateInfo = computeDateCount(
                actionTargetRecord.dateSubmitted,
                actionFormDate,
                actionTargetRecord.status,
                actionTargetRecord.actionTakenBy,
                actionTargetRecord.actionType,
                actionTargetRecord.turnaroundDays
              );
              return (
                <div className={`p-3.5 rounded-xl border ${dateInfo.badgeClass} flex items-center justify-between gap-3`}>
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-white/80 rounded-lg shadow-2xs">
                      {dateInfo.isActionTaken ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <Clock className="w-5 h-5 text-amber-600 animate-pulse" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-black uppercase tracking-wider">
                        {dateInfo.isActionTaken ? 'Action Decision Finalized' : 'Active Date Count Tracker'}
                      </div>
                      <div className="text-sm font-black font-mono mt-0.5">
                        {dateInfo.label}
                      </div>
                      <div className="text-[11px] font-medium opacity-90">
                        {dateInfo.isActionTaken 
                          ? `Recording action on ${actionFormDate} sets turnaround to ${dateInfo.days} calendar days.`
                          : `Sent on ${actionTargetRecord.dateSubmitted} (${dateInfo.days} days elapsed awaiting MOH decision).`}
                      </div>
                    </div>
                  </div>
                  
                  {/* Action Reminder Trigger */}
                  {!dateInfo.isActionTaken && (
                    <button
                      type="button"
                      onClick={() => {
                        const subject = `URGENT FOLLOW-UP: DSP Quota Request ${actionTargetRecord.dspRefNumber} (${dateInfo.days} Days Elapsed)`;
                        const body = `Dear MOH Directorate of Pharmaceuticals and Medical Devices,\n\nThis is an official follow-up reminder regarding DSP Allocation Request Ref: ${actionTargetRecord.dspRefNumber} (Official Letter: ${actionTargetRecord.officialLetterRef}), which was transmitted on ${actionTargetRecord.dateSubmitted}.\n\nIt has been ${dateInfo.days} days since transmittal and is currently awaiting your endorsement / action.\n\nSummary:\n- Allocated Units: ${actionTargetRecord.totalQuantity.toLocaleString()} Units\n- Valuation: ${formatCurrency(actionTargetRecord.totalValuationETB)}\n- Scope: ${actionTargetRecord.subject}\n\nPlease take action or endorse the allocation plan.\n\nThank you,\nEPSS Medical Equipment Directorate`;
                        const mailto = `mailto:${encodeURIComponent(actionTargetRecord.recipientOrg || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
                        window.open(mailto, '_blank');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-[10px] font-bold shadow-2xs transition flex items-center gap-1 cursor-pointer shrink-0"
                      title="Send official reminder with current elapsed days count"
                    >
                      <BellRing className="w-3 h-3 text-amber-600" />
                      <span>Send Reminder</span>
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Allocation Overview */}
            <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-100 p-2.5 rounded-xl text-xs">
              <div>
                <span className="text-[10px] text-slate-400 font-bold block uppercase">TOTAL UNITS</span>
                <span className="font-mono font-black text-cyan-700">{actionTargetRecord.totalQuantity.toLocaleString()} Units</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold block uppercase">VALUATION</span>
                <span className="font-mono font-black text-emerald-700">{formatCurrency(actionTargetRecord.totalValuationETB)}</span>
              </div>
            </div>

            {/* Action Form */}
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1.5">
                  Select MOH Action Decision
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    {
                      id: 'Verified by MOH',
                      title: 'Verified by MOH',
                      desc: DSP_STATUS_DEFINITIONS['Verified by MOH'].description,
                      icon: CheckCircle2,
                      color: 'text-violet-600',
                      border: 'border-violet-200',
                      bg: 'bg-violet-50/50'
                    },
                    {
                      id: 'Proceed to Stage 2 Breakdown',
                      title: 'Verify & Send to RHB',
                      desc: DSP_STATUS_DEFINITIONS['Sent to RHB'].description,
                      icon: ArrowRight,
                      color: 'text-cyan-600',
                      border: 'border-cyan-200',
                      bg: 'bg-cyan-50/50'
                    },
                    {
                      id: 'Received by MOH',
                      title: 'Received by MOH',
                      desc: DSP_STATUS_DEFINITIONS['Received by MOH'].description,
                      icon: Clock,
                      color: 'text-indigo-600',
                      border: 'border-indigo-200',
                      bg: 'bg-indigo-50/50'
                    },
                    {
                      id: 'Revision Requested',
                      title: 'Revision Requested',
                      desc: DSP_STATUS_DEFINITIONS['Revision Requested'].description,
                      icon: AlertCircle,
                      color: 'text-rose-600',
                      border: 'border-rose-200',
                      bg: 'bg-rose-50/50'
                    },
                    {
                      id: 'On Hold',
                      title: 'On Hold',
                      desc: DSP_STATUS_DEFINITIONS['On Hold'].description,
                      icon: Hourglass,
                      color: 'text-orange-600',
                      border: 'border-orange-200',
                      bg: 'bg-orange-50/50'
                    },
                    {
                      id: 'Cancelled',
                      title: 'Cancelled',
                      desc: DSP_STATUS_DEFINITIONS['Cancelled'].description,
                      icon: X,
                      color: 'text-red-600',
                      border: 'border-red-200',
                      bg: 'bg-red-50/50'
                    }
                  ].map(act => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setActionDecision(act.id as any)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-start gap-2.5 ${
                        actionDecision === act.id
                          ? `${act.bg} ${act.border} ring-2 ring-indigo-500/20 shadow-xs`
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <act.icon className={`w-4 h-4 shrink-0 mt-0.5 ${act.color}`} />
                      <div>
                        <div className="text-xs font-bold text-slate-900">{act.title}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">{act.desc}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {actionDecision === 'Proceed to Stage 2 Breakdown' && (
                <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-3 animate-in slide-in-from-top-2 duration-300">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-black text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      Select Regions for Breakdown Request
                    </label>
                    <div className="flex gap-2">
                       <button 
                        type="button"
                        onClick={() => setActionFormRegions([...hfAvailableRegions])}
                        className="text-[9px] font-bold text-indigo-600 hover:underline cursor-pointer"
                       >
                         Select All
                       </button>
                       <button 
                        type="button"
                        onClick={() => setActionFormRegions([])}
                        className="text-[9px] font-bold text-slate-500 hover:underline cursor-pointer"
                       >
                         Clear
                       </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 max-h-32 overflow-y-auto pr-2 scrollbar-thin">
                    {hfAvailableRegions.length === 0 ? (
                      <span className="col-span-3 text-[11px] text-slate-500 italic">No Health Facility regions available.</span>
                    ) : hfAvailableRegions.map(reg => (
                      <label key={reg} className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white/60 transition cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={actionFormRegions.includes(reg)}
                          onChange={(e) => {
                            if (e.target.checked) setActionFormRegions(prev => [...prev, reg]);
                            else setActionFormRegions(prev => prev.filter(r => r !== reg));
                          }}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span className={`text-[11px] font-medium transition-colors ${actionFormRegions.includes(reg) ? 'text-indigo-900 font-bold' : 'text-slate-500'}`}>
                          {reg}
                        </span>
                      </label>
                    ))}
                  </div>
                  {actionFormRegions.length === 0 && (
                    <div className="text-[10px] text-amber-600 font-bold flex items-center gap-1">
                      <AlertCircle size={10} />
                      At least one region must be selected to proceed.
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                    Action Date (Stops Active Date Count)
                  </label>
                  <input
                    type="date"
                    value={actionFormDate}
                    onChange={(e) => setActionFormDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-medium focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-[10px] text-indigo-600 font-semibold block mt-0.5">
                    Calculated Turnaround: {computeDateCount(actionTargetRecord.dateSubmitted, actionFormDate).days} calendar days
                  </span>
                </div>


              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                  Authorized Action Officer / Approver
                </label>
                <input
                  type="text"
                  value={actionFormOfficer}
                  onChange={(e) => setActionFormOfficer(e.target.value)}
                  placeholder="Enter authorized action officer / approver"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                  Action Decision Remarks / Notes
                </label>
                <textarea
                  rows={2}
                  value={actionFormNotes}
                  onChange={(e) => setActionFormNotes(e.target.value)}
                  placeholder="Official decision remarks regarding quota approval, facility readiness, or regional allocation criteria..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsActionModalOpen(false);
                  setActionTargetRecord(null);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-600 text-xs font-bold border border-slate-200 cursor-pointer transition"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSaveAction}
                className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirm Action & Record Turnaround</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick WhatsApp Dispatch Modal for DSP Dossiers */}
      {quickWhatsAppModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-xl w-full p-5 space-y-4 shadow-2xl animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-2xl">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">WhatsApp Dossier Dispatch Resend</h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {quickWhatsAppModal.record.dspName || quickWhatsAppModal.record.dspRefNumber}
                    {quickWhatsAppModal.record.targetedRegions?.length > 0 ? ` • ${quickWhatsAppModal.record.targetedRegions.join(', ')}` : ''}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setQuickWhatsAppModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                  Recipient WhatsApp Phone Number
                </label>
                <input
                  type="text"
                  value={quickWhatsAppModal.phone}
                  onChange={(e) => setQuickWhatsAppModal({ ...quickWhatsAppModal, phone: e.target.value })}
                  placeholder="Enter recipient WhatsApp number"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Formatted WhatsApp Message Body
                  </label>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(quickWhatsAppModal.messageText);
                      setQuickWhatsAppModal({ ...quickWhatsAppModal, copied: true });
                      setTimeout(() => setQuickWhatsAppModal(prev => prev ? { ...prev, copied: false } : null), 2500);
                    }}
                    className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition border border-emerald-200"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{quickWhatsAppModal.copied ? 'Copied!' : 'Copy Text'}</span>
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={8}
                  value={quickWhatsAppModal.messageText}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-800 font-mono focus:outline-none resize-none shadow-inner leading-relaxed"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setQuickWhatsAppModal(null)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer transition"
              >
                Close
              </button>

              <button
                type="button"
                onClick={() => {
                  const waUrl = `https://wa.me/${quickWhatsAppModal.phone.replace(/\D/g, '')}?text=${encodeURIComponent(quickWhatsAppModal.messageText)}`;
                  window.open(waUrl, '_blank');
                  setActionFeedbackToast(`✓ Dispatched Dossier ${quickWhatsAppModal.record.dspRefNumber} to WhatsApp!`);
                  setTimeout(() => setActionFeedbackToast(null), 3500);
                  setQuickWhatsAppModal(null);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-md"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Open in WhatsApp & Send</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {inspectStageInfo && (
        <StageSourceDataModal
          isOpen={!!inspectStageInfo}
          onClose={() => setInspectStageInfo(null)}
          stageKey={inspectStageInfo.stageKey}
          stageTitle={inspectStageInfo.stageTitle}
          records={records}
        />
      )}

      <SavedDraftsManagerModal
        isOpen={isSavedDraftsManagerOpen}
        onClose={() => setIsSavedDraftsManagerOpen(false)}
        records={records}
        activeTier={currentStage !== 'all' ? (currentStage as DspHierarchyTierId) : 'all'}
        onUpdateRecord={(updatedRecord) => {
          setRecords(prev => {
            const updated = prev.map(r => r.id === updatedRecord.id ? updatedRecord : r);
            return updated;
          });
        }}
        onDeleteRecord={(id) => {
          setRecords(prev => {
            const updated = prev.filter(r => r.id !== id);
            return updated;
          });
        }}
        onSubmitDraft={(draftRecord) => {
          const submittedRecord = {
            ...draftRecord,
            status: normalizeDspStatus(undefined, draftRecord.subStage, draftRecord.stage),
            dateSubmitted: new Date().toISOString().split('T')[0]
          };
          setRecords(prev => {
            const updated = [submittedRecord, ...prev.filter(r => r.id !== draftRecord.id)];
            return updated;
          });
        }}
      />
    </div>
  );
};
