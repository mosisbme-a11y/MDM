import React from 'react';
import {
  Building2,
  ShoppingBag,
  Layers,
  ShieldCheck,
  Send,
  Landmark
} from 'lucide-react';
import {
  MedicalDeviceItem,
  ProgramMdRecord,
  MohMdRecord,
  AgreementProcurementRecord,
  NationalSpecRecord,
  ProcurementTeamRecord,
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

export type ProcurementSubTabKey = 'hp' | 'moh-md' | 'cdss' | 'agreement' | 'national-spec' | 'procurement-team';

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
  onUploadMohMdData,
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
  // Normalize active tab
  const activeKey: ProcurementSubTabKey =
    currentSubTab === 'hp' ||
    currentSubTab === 'moh-md' ||
    currentSubTab === 'cdss' ||
    currentSubTab === 'agreement' ||
    currentSubTab === 'national-spec' ||
    currentSubTab === 'procurement-team'
      ? currentSubTab
      : 'hp';

  const subTabsConfig = [
    {
      id: 'hp' as const,
      label: 'MD Agreement',
      fullTitle: 'MD Agreement Requisitions & Purchase Orders',
      desc: '10-column requisitions & SAP purchase orders',
      icon: Building2,
      count: programMdRecords.length,
      countLabel: `${formatNumber(programMdRecords.length)} rows`,
      accentBg: 'bg-amber-500',
      activeCardClass: 'bg-amber-50/90 border-amber-500 text-amber-950 ring-2 ring-amber-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-amber-500'
    },
    {
      id: 'moh-md' as const,
      label: 'MOH MD',
      fullTitle: 'MOH Medical Devices Procurement & Requisitions',
      desc: 'Ministry of Health medical devices requisitions & purchase orders',
      icon: Landmark,
      count: mohMdRecords.length,
      countLabel: `${formatNumber(mohMdRecords.length)} rows`,
      accentBg: 'bg-indigo-600',
      activeCardClass: 'bg-indigo-50/90 border-indigo-500 text-indigo-950 ring-2 ring-indigo-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-indigo-600'
    },
    {
      id: 'cdss' as const,
      label: 'CDSS',
      fullTitle: 'Clinical Decision Support & Demand',
      desc: 'Committed demand, procurement & delivery status',
      icon: ShoppingBag,
      count: epssFilteredItems.length,
      countLabel: `${formatNumber(epssFilteredItems.length)} items`,
      accentBg: 'bg-cyan-600',
      activeCardClass: 'bg-cyan-50/90 border-cyan-500 text-cyan-950 ring-2 ring-cyan-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-cyan-600'
    },
    {
      id: 'agreement' as const,
      label: 'Agreement',
      fullTitle: 'MD Framework Agreements',
      desc: 'Accords, facility lists, letters & delivery rate',
      icon: Layers,
      count: agreementProcurementRecords.length || 10,
      countLabel: agreementProcurementRecords.length > 0 ? `${formatNumber(agreementProcurementRecords.length)} records` : 'Framework',
      accentBg: 'bg-blue-600',
      activeCardClass: 'bg-blue-50/90 border-blue-500 text-blue-950 ring-2 ring-blue-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-blue-600'
    },
    {
      id: 'national-spec' as const,
      label: 'National Spec',
      fullTitle: 'National Equipment Specifications',
      desc: 'Categorized item list under TH, PH&HC, GH & full specs',
      icon: ShieldCheck,
      count: nationalSpecRecords.length,
      countLabel: `${formatNumber(nationalSpecRecords.length)} items`,
      accentBg: 'bg-emerald-600',
      activeCardClass: 'bg-emerald-50/90 border-emerald-500 text-emerald-950 ring-2 ring-emerald-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-emerald-600'
    },
    {
      id: 'procurement-team' as const,
      label: 'Procurement Received From DMD',
      fullTitle: 'Procurement Received From DMD — Official Dossiers',
      desc: 'Official dossiers, spec lists & letters received from Directorate of Medical Devices (DMD)',
      icon: Send,
      count: procurementTeamRecords.length,
      countLabel: `${formatNumber(procurementTeamRecords.length)} dossiers`,
      accentBg: 'bg-rose-600',
      activeCardClass: 'bg-rose-50/90 border-rose-500 text-rose-950 ring-2 ring-rose-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-rose-600'
    }
  ];

  const handleSubTabClick = (tabId: ProcurementSubTabKey) => {
    onSelectSubTab(tabId);
    if (tabId === 'hp') {
      onSelectEpssSubTab?.('hp-procurement-request-list' as any);
    } else if (tabId === 'moh-md') {
      onSelectEpssSubTab?.('moh-md' as any);
    } else if (tabId === 'cdss') {
      onSelectEpssSubTab?.('cdss-procurement-status');
    } else if (tabId === 'agreement') {
      onSelectEpssSubTab?.('agreement-list-facility');
    } else if (tabId === 'national-spec') {
      onSelectEpssSubTab?.('national-spec' as any);
    } else if (tabId === 'procurement-team') {
      onSelectEpssSubTab?.('procurement-team' as any);
    }
  };

  return (
    <div className="space-y-4">
      {/* Dedicated Procurement Management Executive Sub-Bar */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1 pb-1.5 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900 tracking-tight">
            Procurement Management
          </h2>
        </div>

        {/* 6-Item Sub-Bar Buttons Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {subTabsConfig.map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeKey === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSubTabClick(tab.id)}
                className={`px-3 py-2.5 rounded-xl border text-left transition-all duration-150 cursor-pointer flex items-center justify-between gap-2 ${
                  isCurrent ? tab.activeCardClass : tab.inactiveCardClass
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${tab.iconClass}`} />
                  <span className="text-xs font-bold truncate block">{tab.label}</span>
                </div>
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${
                    isCurrent
                      ? 'bg-white text-slate-900 border-slate-300'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {tab.countLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Distinct Sub-Module Views — Completely Isolated */}

      {/* 1. MD Agreement */}
      {activeKey === 'hp' && (
        <div className="animate-in fade-in duration-150">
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

      {/* 2. MOH MD */}
      {activeKey === 'moh-md' && (
        <div className="animate-in fade-in duration-150">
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

      {/* 2. CDSS */}
      {activeKey === 'cdss' && (
        <div className="animate-in fade-in duration-150">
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

      {/* 3. Agreement */}
      {activeKey === 'agreement' && (
        <div className="animate-in fade-in duration-150">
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

      {/* 4. National Spec */}
      {activeKey === 'national-spec' && (
        <div className="animate-in fade-in duration-150">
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

      {/* 5. Procurement Team */}
      {activeKey === 'procurement-team' && (
        <div className="animate-in fade-in duration-150">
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
    </div>
  );
};
