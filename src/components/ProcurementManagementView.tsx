import React, { Component, ErrorInfo, ReactNode, useEffect } from 'react';
import {
  Building2,
  ShoppingBag,
  Layers,
  ShieldCheck,
  Send,
  Landmark,
  Warehouse,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import {
  MedicalDeviceItem,
  ProgramMdRecord,
  MohMdRecord,
  AgreementProcurementRecord,
  NationalSpecRecord,
  ProcurementTeamRecord,
  ProcurementRequestRecord,
  ProcurementWorkflowKey,
  CommittedDemandRecord,
  SupplyPlanRecord,
  EpssSubTab
} from '../types';
import { formatNumber } from '../utils/formatters';
import { TotalDeliveryAgreementSection } from './TotalDeliveryAgreementSection';
import { MdCdssManagementView } from './MdCdssManagementView';
import { NationalSpecView } from './NationalSpecView';
import { ProcurementTeamView } from './ProcurementTeamView';
import { MohMdView } from './MohMdView';
import { MohProcRequestView, PROCUREMENT_WORKFLOW_META } from './MohProcRequestView';
import { MxcdToDmdCostingView } from './MxcdToDmdCostingView';

export type ProcurementSubTabKey =
  | 'hp'
  | 'moh-md'
  | 'cdss'
  | 'agreement'
  | 'national-spec'
  | 'procurement-team'
  | ProcurementWorkflowKey;

const ALL_PROCUREMENT_KEYS: ProcurementSubTabKey[] = [
  'hp',
  'moh-md',
  'cdss',
  'agreement',
  'national-spec',
  'procurement-team',
  'proc-received-from-moh',
  'moh-proc-request-epss',
  'dmd-to-pmd',
  'dmd-to-mxcd',
  'mxcd-to-dmd',
  'facility-proc-request-epss'
];

const WORKFLOW_KEYS: ProcurementWorkflowKey[] = [
  'proc-received-from-moh',
  'moh-proc-request-epss',
  'dmd-to-pmd',
  'dmd-to-mxcd',
  'mxcd-to-dmd',
  'facility-proc-request-epss'
];

class ProcurementErrorBoundary extends Component<
  { viewKey: string; children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ProcurementManagementView] Render error:', error, info);
  }

  componentDidUpdate(prevProps: { viewKey: string }) {
    if (prevProps.viewKey !== this.props.viewKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="text-sm font-bold text-slate-900">Unable to display this procurement view</div>
          <p className="text-xs text-slate-600 max-w-md mx-auto">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry View</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface ProcurementManagementViewProps {
  currentSubTab: ProcurementSubTabKey;
  onSelectSubTab: (tab: ProcurementSubTabKey) => void;
  epssSubTab: EpssSubTab;
  onSelectEpssSubTab?: (tab: EpssSubTab) => void;
  items: MedicalDeviceItem[];
  epssFilteredItems: MedicalDeviceItem[];
  programMdRecords: ProgramMdRecord[];
  onUploadProgramMdData?: (records: ProgramMdRecord[], mode?: 'append' | 'replace', files?: { name: string; url: string }[]) => void;
  onClearProgramMdData?: () => void;
  onAddProgramMdRecord?: (record: ProgramMdRecord) => void;
  onUpdateProgramMdRecord?: (record: ProgramMdRecord) => void;
  onDeleteProgramMdRecord?: (id: string) => void;
  mohMdRecords?: MohMdRecord[];
  onUploadMohMdData?: (records: MohMdRecord[], mode?: 'append' | 'replace', files?: { name: string; url: string }[]) => void;
  onClearMohMdData?: () => void;
  onAddMohMdRecord?: (record: MohMdRecord) => void;
  onUpdateMohMdRecord?: (record: MohMdRecord) => void;
  onDeleteMohMdRecord?: (id: string) => void;
  agreementProcurementRecords: AgreementProcurementRecord[];
  onUploadAgreementProcurementData?: (records: AgreementProcurementRecord[], mode?: 'append' | 'replace', files?: { name: string; url: string }[]) => void;
  onClearAgreementProcurementData?: () => void;
  onAddAgreementProcurementRecord?: (record: AgreementProcurementRecord) => void;
  onUpdateAgreementProcurementRecord?: (record: AgreementProcurementRecord) => void;
  onDeleteAgreementProcurementRecord?: (id: string) => void;
  nationalSpecRecords: NationalSpecRecord[];
  onUpdateNationalSpecRecord?: (record: NationalSpecRecord) => void;
  onClearNationalSpecData?: () => void;
  procurementTeamRecords?: ProcurementTeamRecord[];
  onAddProcurementTeamRecord?: (record: ProcurementTeamRecord) => void;
  onUpdateProcurementTeamRecord?: (record: ProcurementTeamRecord) => void;
  onDeleteProcurementTeamRecord?: (id: string) => void;
  onClearProcurementTeamData?: () => void;
  procurementWorkflowRecords?: ProcurementRequestRecord[];
  onUploadProcurementWorkflowData?: (
    workflowKey: ProcurementWorkflowKey,
    records: ProcurementRequestRecord[],
    mode: 'append' | 'replace',
    fileName?: string
  ) => void;
  onAddProcurementWorkflowRecord?: (record: ProcurementRequestRecord) => void;
  onUpdateProcurementWorkflowRecord?: (record: ProcurementRequestRecord) => void;
  onDeleteProcurementWorkflowRecord?: (id: string) => void;
  onClearProcurementWorkflowData?: (workflowKey: ProcurementWorkflowKey) => void;
  committedDemandRecords?: CommittedDemandRecord[];
  supplyPlanRecords?: SupplyPlanRecord[];
  onUploadCommittedDemandData?: (records: CommittedDemandRecord[], mode?: 'append' | 'replace', fileName?: string) => void;
  onClearCommittedDemandData?: () => void;
  onAddCommittedDemandRecord?: (record: CommittedDemandRecord) => void;
  onUpdateCommittedDemandRecord?: (record: CommittedDemandRecord) => void;
  onDeleteCommittedDemandRecord?: (id: string) => void;
  currentUserName?: string;
  isAdmin?: boolean;
  language?: string;
  onSelectItem?: (item: MedicalDeviceItem) => void;
  onNavigateTab?: (tab: string) => void;
}

export const ProcurementManagementView: React.FC<ProcurementManagementViewProps> = ({
  currentSubTab,
  onSelectSubTab,
  epssSubTab,
  onSelectEpssSubTab,
  items,
  epssFilteredItems,
  programMdRecords,
  onUploadProgramMdData,
  onClearProgramMdData,
  onAddProgramMdRecord,
  onUpdateProgramMdRecord,
  onDeleteProgramMdRecord,
  mohMdRecords = [],
  onClearMohMdData,
  onAddMohMdRecord,
  onUpdateMohMdRecord,
  onDeleteMohMdRecord,
  agreementProcurementRecords,
  onUploadAgreementProcurementData,
  onClearAgreementProcurementData,
  onAddAgreementProcurementRecord,
  onUpdateAgreementProcurementRecord,
  onDeleteAgreementProcurementRecord,
  nationalSpecRecords,
  onUpdateNationalSpecRecord,
  onClearNationalSpecData,
  procurementTeamRecords = [],
  onAddProcurementTeamRecord,
  onUpdateProcurementTeamRecord,
  onDeleteProcurementTeamRecord,
  onClearProcurementTeamData,
  procurementWorkflowRecords = [],
  onUploadProcurementWorkflowData,
  onAddProcurementWorkflowRecord,
  onUpdateProcurementWorkflowRecord,
  onDeleteProcurementWorkflowRecord,
  onClearProcurementWorkflowData,
  committedDemandRecords = [],
  supplyPlanRecords = [],
  onUploadCommittedDemandData,
  onClearCommittedDemandData,
  onAddCommittedDemandRecord,
  onUpdateCommittedDemandRecord,
  onDeleteCommittedDemandRecord,
  currentUserName,
  isAdmin = false,
  language = 'en',
  onSelectItem,
  onNavigateTab
}) => {
  // Strictly resolve active key across all 12 distinct Procurement Management modules
  const activeKey: ProcurementSubTabKey = ALL_PROCUREMENT_KEYS.includes(currentSubTab)
    ? currentSubTab
    : WORKFLOW_KEYS.includes(epssSubTab as ProcurementWorkflowKey)
    ? (epssSubTab as ProcurementWorkflowKey)
    : 'hp';

  const isWorkflowView = WORKFLOW_KEYS.includes(activeKey as ProcurementWorkflowKey);

  // Scroll to top on every sub-tab click so shorter views never appear below the fold as a blank canvas
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeKey, epssSubTab]);

  const countForWorkflow = (key: ProcurementWorkflowKey) =>
    procurementWorkflowRecords.filter((r) => r.workflowKey === key).length;

  const subTabsConfig: Array<{
    id: ProcurementSubTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    countLabel: string;
    activeCardClass: string;
    inactiveCardClass: string;
    iconClass: string;
  }> = [
    {
      id: 'hp',
      label: 'MD Agreement',
      icon: Building2,
      countLabel: `${formatNumber(programMdRecords.length)}`,
      activeCardClass: 'bg-amber-50/90 border-amber-500 text-amber-950 ring-2 ring-amber-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-amber-500'
    },
    {
      id: 'moh-md',
      label: 'MOH MD',
      icon: Landmark,
      countLabel: `${formatNumber(mohMdRecords.length)}`,
      activeCardClass: 'bg-indigo-50/90 border-indigo-500 text-indigo-950 ring-2 ring-indigo-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-indigo-600'
    },
    {
      id: 'cdss',
      label: 'CDSS',
      icon: ShoppingBag,
      countLabel: `${formatNumber(epssFilteredItems.length)}`,
      activeCardClass: 'bg-cyan-50/90 border-cyan-500 text-cyan-950 ring-2 ring-cyan-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-cyan-600'
    },
    {
      id: 'agreement',
      label: 'Agreement',
      icon: Layers,
      countLabel: `${formatNumber(agreementProcurementRecords.length)}`,
      activeCardClass: 'bg-blue-50/90 border-blue-500 text-blue-950 ring-2 ring-blue-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-blue-600'
    },
    {
      id: 'national-spec',
      label: 'National Spec',
      icon: ShieldCheck,
      countLabel: `${formatNumber(nationalSpecRecords.length)}`,
      activeCardClass: 'bg-emerald-50/90 border-emerald-500 text-emerald-950 ring-2 ring-emerald-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-emerald-600'
    },
    {
      id: 'procurement-team',
      label: 'Received from DMD',
      icon: Send,
      countLabel: `${formatNumber(procurementTeamRecords.length)}`,
      activeCardClass: 'bg-rose-50/90 border-rose-500 text-rose-950 ring-2 ring-rose-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-rose-600'
    },
    {
      id: 'proc-received-from-moh',
      label: 'Proc Received From MOH',
      icon: Landmark,
      countLabel: `${formatNumber(countForWorkflow('proc-received-from-moh'))}`,
      activeCardClass: 'bg-teal-50/90 border-teal-500 text-teal-950 ring-2 ring-teal-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-teal-600'
    },
    {
      id: 'moh-proc-request-epss',
      label: 'MOH Proc Request TO EPSS',
      icon: Send,
      countLabel: `${formatNumber(countForWorkflow('moh-proc-request-epss'))}`,
      activeCardClass: 'bg-cyan-50/90 border-cyan-500 text-cyan-950 ring-2 ring-cyan-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-cyan-600'
    },
    {
      id: 'dmd-to-pmd',
      label: 'DMD TO PMD',
      icon: Layers,
      countLabel: `${formatNumber(countForWorkflow('dmd-to-pmd'))}`,
      activeCardClass: 'bg-amber-50/90 border-amber-500 text-amber-950 ring-2 ring-amber-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-amber-600'
    },
    {
      id: 'dmd-to-mxcd',
      label: 'DMD TO MXCD',
      icon: Building2,
      countLabel: `${formatNumber(countForWorkflow('dmd-to-mxcd'))}`,
      activeCardClass: 'bg-indigo-50/90 border-indigo-500 text-indigo-950 ring-2 ring-indigo-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-indigo-600'
    },
    {
      id: 'mxcd-to-dmd',
      label: 'MXCD TO DMD',
      icon: Warehouse,
      countLabel: `${formatNumber(countForWorkflow('mxcd-to-dmd'))}`,
      activeCardClass: 'bg-purple-50/90 border-purple-500 text-purple-950 ring-2 ring-purple-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-purple-600'
    },
    {
      id: 'facility-proc-request-epss',
      label: 'Facility Proc request to EPSS',
      icon: ShoppingBag,
      countLabel: `${formatNumber(countForWorkflow('facility-proc-request-epss'))}`,
      activeCardClass: 'bg-emerald-50/90 border-emerald-500 text-emerald-950 ring-2 ring-emerald-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-emerald-600'
    }
  ];

  const handleSubTabClick = (tabId: ProcurementSubTabKey) => {
    onSelectSubTab(tabId);
    if (tabId === 'hp') {
      onSelectEpssSubTab?.('hp-procurement-request-list');
    } else if (tabId === 'moh-md') {
      onSelectEpssSubTab?.('moh-md');
    } else if (tabId === 'cdss') {
      onSelectEpssSubTab?.('cdss-procurement-status');
    } else if (tabId === 'agreement') {
      onSelectEpssSubTab?.('agreement-list-facility');
    } else if (tabId === 'national-spec') {
      onSelectEpssSubTab?.('national-spec');
    } else if (tabId === 'procurement-team') {
      onSelectEpssSubTab?.('procurement-team');
    } else {
      onSelectEpssSubTab?.(tabId);
    }
  };

  const activeTitle =
    isWorkflowView
      ? PROCUREMENT_WORKFLOW_META[activeKey as ProcurementWorkflowKey].title
      : subTabsConfig.find((t) => t.id === activeKey)?.label || 'Procurement Management';

  const errorBoundaryKey = `${activeKey}:${epssSubTab}`;

  return (
    <div className="space-y-4">
      {/* Dedicated Procurement Management Executive Sub-Bar */}
      <div className="bg-white bg-[linear-gradient(to_right,rgba(15,23,42,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.03)_1px,transparent_1px)] [background-size:20px_20px] border border-slate-300 rounded-none p-3 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900 tracking-tight">
            Procurement Management
          </h2>
          <span className="text-[11px] font-semibold text-slate-500">
            Active View: <strong className="text-slate-900">{activeTitle}</strong>
          </span>
        </div>

        {/* Clean 12-Module Sub-Bar Buttons Grid (Zero Overlap, Full Wrapping, Crisp Square) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2">
          {subTabsConfig.map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeKey === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSubTabClick(tab.id)}
                title={tab.label}
                className={`px-2.5 py-2 rounded-none border text-left transition-colors duration-150 cursor-pointer flex items-center justify-between gap-1.5 min-w-0 ${
                  isCurrent ? tab.activeCardClass : tab.inactiveCardClass
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${tab.iconClass}`} />
                  <span className="text-[11px] font-bold truncate block">{tab.label}</span>
                </div>
                <span
                  className={`text-[10px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded-none border shrink-0 ${
                    isCurrent
                      ? 'bg-white text-slate-900 border-slate-300'
                      : 'bg-slate-100 text-slate-600 border-slate-300'
                  }`}
                >
                  {tab.countLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Strictly Single Active View — Mutually Exclusive with Error Boundary & Clean Mount Key */}
      <ProcurementErrorBoundary viewKey={errorBoundaryKey}>
        {activeKey === 'hp' && (
          <div key="view-hp" className="w-full">
            <TotalDeliveryAgreementSection
              items={epssFilteredItems}
              onNavigateTab={onNavigateTab}
              language={language}
              currentSubTab="hp"
              isAdmin={isAdmin}
              programMdRecords={programMdRecords}
              onUploadProgramMdData={onUploadProgramMdData}
              onClearProgramMdData={onClearProgramMdData}
              onAddProgramMdRecord={onAddProgramMdRecord}
              onUpdateProgramMdRecord={onUpdateProgramMdRecord}
              onDeleteProgramMdRecord={onDeleteProgramMdRecord}
              agreementProcurementRecords={agreementProcurementRecords}
              onUploadAgreementProcurementData={onUploadAgreementProcurementData}
              onClearAgreementProcurementData={onClearAgreementProcurementData}
              onAddAgreementProcurementRecord={onAddAgreementProcurementRecord}
              onUpdateAgreementProcurementRecord={onUpdateAgreementProcurementRecord}
              onDeleteAgreementProcurementRecord={onDeleteAgreementProcurementRecord}
              onSelectItem={onSelectItem}
            />
          </div>
        )}

        {activeKey === 'moh-md' && (
          <div key="view-moh-md" className="w-full">
            <MohMdView
              records={mohMdRecords}
              onClearData={onClearMohMdData}
              onAddRecord={onAddMohMdRecord}
              onUpdateRecord={onUpdateMohMdRecord}
              onDeleteRecord={onDeleteMohMdRecord}
              onNavigateToUploadCenter={
                onNavigateTab
                  ? () => {
                      onNavigateTab('defective');
                      setTimeout(() => window.dispatchEvent(new CustomEvent('epss:open-upload-center')), 30);
                    }
                  : undefined
              }
              isAdmin={isAdmin}
            />
          </div>
        )}

        {activeKey === 'cdss' && (
          <div key={`view-cdss-${epssSubTab}`} className="w-full">
            <MdCdssManagementView
              currentSubTab={
                epssSubTab === 'cdss-management' ||
                epssSubTab === 'cdss-procurement-status' ||
                epssSubTab === 'cdss-committed-demand' ||
                epssSubTab === 'cdss-delivery-status'
                  ? epssSubTab
                  : 'cdss-procurement-status'
              }
              onSelectSubTab={(tab) => onSelectEpssSubTab?.(tab)}
              items={epssFilteredItems}
              committedDemandRecords={committedDemandRecords}
              supplyPlanRecords={supplyPlanRecords}
              onUploadCommittedDemandData={onUploadCommittedDemandData}
              onClearCommittedDemandData={onClearCommittedDemandData}
              onAddCommittedDemandRecord={onAddCommittedDemandRecord}
              onUpdateCommittedDemandRecord={onUpdateCommittedDemandRecord}
              onDeleteCommittedDemandRecord={onDeleteCommittedDemandRecord}
              isAdmin={isAdmin}
              onSelectItem={onSelectItem}
            />
          </div>
        )}

        {activeKey === 'agreement' && (
          <div key={`view-agreement-${epssSubTab}`} className="w-full">
            <TotalDeliveryAgreementSection
              items={items}
              onNavigateTab={onNavigateTab}
              language={language}
              currentSubTab={
                epssSubTab === 'agreement-delivery-rate' ||
                epssSubTab === 'agreement-procurement-status' ||
                epssSubTab === 'agreement-official-letter' ||
                epssSubTab === 'agreement-list-facility' ||
                epssSubTab === 'agreement-columns'
                  ? epssSubTab
                  : 'agreement-list-facility'
              }
              onSelectSubTab={(tab) => onSelectEpssSubTab?.(tab as EpssSubTab)}
              isAdmin={isAdmin}
              programMdRecords={programMdRecords}
              onUploadProgramMdData={onUploadProgramMdData}
              onClearProgramMdData={onClearProgramMdData}
              onAddProgramMdRecord={onAddProgramMdRecord}
              onUpdateProgramMdRecord={onUpdateProgramMdRecord}
              onDeleteProgramMdRecord={onDeleteProgramMdRecord}
              agreementProcurementRecords={agreementProcurementRecords}
              onUploadAgreementProcurementData={onUploadAgreementProcurementData}
              onClearAgreementProcurementData={onClearAgreementProcurementData}
              onAddAgreementProcurementRecord={onAddAgreementProcurementRecord}
              onUpdateAgreementProcurementRecord={onUpdateAgreementProcurementRecord}
              onDeleteAgreementProcurementRecord={onDeleteAgreementProcurementRecord}
              onSelectItem={onSelectItem}
            />
          </div>
        )}

        {activeKey === 'national-spec' && (
          <div key="view-national-spec" className="w-full">
            <NationalSpecView
              records={nationalSpecRecords}
              onUpdateRecord={onUpdateNationalSpecRecord}
              onClearRecords={onClearNationalSpecData}
              onSendToProcurementTeam={onAddProcurementTeamRecord}
              onNavigateToProcurementTeam={() => handleSubTabClick('procurement-team')}
              currentUserName={currentUserName}
              isAdmin={isAdmin}
            />
          </div>
        )}

        {activeKey === 'procurement-team' && (
          <div key="view-procurement-team" className="w-full">
            <ProcurementTeamView
              records={procurementTeamRecords}
              onUpdateRecord={onUpdateProcurementTeamRecord}
              onDeleteRecord={onDeleteProcurementTeamRecord}
              onClearRecords={onClearProcurementTeamData}
              onNavigateToNationalSpec={() => handleSubTabClick('national-spec')}
              isAdmin={isAdmin}
            />
          </div>
        )}

        {isWorkflowView && (
          <div key={`view-workflow-${activeKey}`} className="w-full">
            {activeKey === 'mxcd-to-dmd' ? (
              <MxcdToDmdCostingView
                records={procurementWorkflowRecords}
                onUploadData={onUploadProcurementWorkflowData}
                onAddRecord={onAddProcurementWorkflowRecord}
                onUpdateRecord={onUpdateProcurementWorkflowRecord}
                onDeleteRecord={onDeleteProcurementWorkflowRecord}
                onClearData={onClearProcurementWorkflowData}
                isAdmin={isAdmin}
              />
            ) : (
              <MohProcRequestView
                workflowKey={activeKey as ProcurementWorkflowKey}
                records={procurementWorkflowRecords}
                onUploadData={onUploadProcurementWorkflowData}
                onAddRecord={onAddProcurementWorkflowRecord}
                onUpdateRecord={onUpdateProcurementWorkflowRecord}
                onDeleteRecord={onDeleteProcurementWorkflowRecord}
                onClearData={onClearProcurementWorkflowData}
                isAdmin={isAdmin}
              />
            )}
          </div>
        )}
      </ProcurementErrorBoundary>
    </div>
  );
};
