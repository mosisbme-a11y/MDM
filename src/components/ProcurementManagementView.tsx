import React from 'react';
import {
  Building2,
  ShoppingBag,
  Layers,
  Zap,
  ShieldCheck
} from 'lucide-react';
import {
  MedicalDeviceItem,
  ProgramMdRecord,
  AgreementProcurementRecord,
  ContractManagementRecord,
  NationalSpecRecord,
  EpssSubTab
} from '../types';
import { formatNumber } from '../utils/formatters';
import { TotalDeliveryAgreementSection } from './TotalDeliveryAgreementSection';
import { MdCdssManagementView } from './MdCdssManagementView';
import { ContractManagementView } from './ContractManagementView';
import { NationalSpecView } from './NationalSpecView';

export type ProcurementSubTabKey = 'hp' | 'cdss' | 'agreement' | 'workflow' | 'national-spec';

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
  agreementProcurementRecords: AgreementProcurementRecord[];
  onUploadAgreementProcurementData?: (records: AgreementProcurementRecord[], mode?: 'append' | 'replace', files?: { name: string; url: string }[]) => void;
  onClearAgreementProcurementData?: () => void;
  onAddAgreementProcurementRecord?: (record: AgreementProcurementRecord) => void;
  onUpdateAgreementProcurementRecord?: (record: AgreementProcurementRecord) => void;
  onDeleteAgreementProcurementRecord?: (id: string) => void;
  contractManagementRecords: ContractManagementRecord[];
  onUploadContractManagementData?: (records: ContractManagementRecord[], mode?: 'append' | 'replace', fileName?: string) => void;
  onClearContractManagementData?: () => void;
  onAddContractManagementRecord?: (record: ContractManagementRecord) => void;
  onUpdateContractManagementRecord?: (record: ContractManagementRecord) => void;
  onDeleteContractManagementRecord?: (id: string) => void;
  nationalSpecRecords: NationalSpecRecord[];
  onUpdateNationalSpecRecord?: (record: NationalSpecRecord) => void;
  onClearNationalSpecData?: () => void;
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
  agreementProcurementRecords,
  onUploadAgreementProcurementData,
  onClearAgreementProcurementData,
  onAddAgreementProcurementRecord,
  onUpdateAgreementProcurementRecord,
  onDeleteAgreementProcurementRecord,
  contractManagementRecords,
  onUploadContractManagementData,
  onClearContractManagementData,
  onAddContractManagementRecord,
  onUpdateContractManagementRecord,
  onDeleteContractManagementRecord,
  nationalSpecRecords,
  onUpdateNationalSpecRecord,
  onClearNationalSpecData,
  isAdmin = false,
  language = 'en',
  onSelectItem,
  onNavigateTab
}) => {
  // Normalize active tab
  const activeKey: ProcurementSubTabKey =
    currentSubTab === 'hp' ||
    currentSubTab === 'cdss' ||
    currentSubTab === 'agreement' ||
    currentSubTab === 'workflow' ||
    currentSubTab === 'national-spec'
      ? currentSubTab
      : 'hp';

  const subTabsConfig = [
    {
      id: 'hp' as const,
      label: 'Program MD',
      fullTitle: 'Program Medical Devices Requisitions',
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
      id: 'workflow' as const,
      label: 'Procurement Workflow',
      fullTitle: 'Procurement & Contract Pipeline',
      desc: '12-stage milestone tracking from production to WOS',
      icon: Zap,
      count: contractManagementRecords.length,
      countLabel: `${formatNumber(contractManagementRecords.length)} contracts`,
      accentBg: 'bg-yellow-500',
      activeCardClass: 'bg-amber-50/90 border-amber-500 text-amber-950 ring-2 ring-amber-400/30 shadow-sm',
      inactiveCardClass: 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
      iconClass: 'text-yellow-500'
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
    }
  ];

  const handleSubTabClick = (tabId: ProcurementSubTabKey) => {
    onSelectSubTab(tabId);
    if (tabId === 'hp') {
      onSelectEpssSubTab?.('hp-procurement-request-list' as any);
    } else if (tabId === 'cdss') {
      onSelectEpssSubTab?.('cdss-procurement-status');
    } else if (tabId === 'agreement') {
      onSelectEpssSubTab?.('agreement-columns');
    } else if (tabId === 'workflow') {
      onSelectEpssSubTab?.('outbound-contract' as any);
    } else if (tabId === 'national-spec') {
      onSelectEpssSubTab?.('national-spec' as any);
    }
  };

  return (
    <div className="space-y-4">
      {/* Dedicated Procurement Management Executive Sub-Bar */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-sm space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 pb-1 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <span>Procurement Management Workspace</span>
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                5 Active Sub-Modules
              </span>
            </h2>
            <p className="text-[11px] text-slate-500">
              Click any sub-module below to view its dedicated records and operational controls without overlap.
            </p>
          </div>
        </div>

        {/* 5-Item Sub-Bar Buttons Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-1">
          {subTabsConfig.map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeKey === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSubTabClick(tab.id)}
                className={`p-3 rounded-xl border text-left transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[76px] ${
                  isCurrent ? tab.activeCardClass : tab.inactiveCardClass
                }`}
              >
                <div className="flex items-start justify-between gap-1.5 w-full">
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
                </div>
                <span className="text-[10px] text-slate-500 line-clamp-1 mt-1 leading-tight block">
                  {tab.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Distinct Sub-Module Views — Completely Isolated */}

      {/* 1. Program MD */}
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
              epssSubTab === 'agreement-columns' ||
              epssSubTab === 'agreement-procurement-status' ||
              epssSubTab === 'agreement-official-letter' ||
              epssSubTab === 'agreement-list-facility'
                ? epssSubTab
                : 'agreement-columns'
            }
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

      {/* 4. Procurement Workflow */}
      {activeKey === 'workflow' && (
        <div className="animate-in fade-in duration-150">
          <ContractManagementView
            currentSubTab={epssSubTab}
            onSelectSubTab={(tab) => onSelectEpssSubTab?.(tab)}
            items={epssFilteredItems}
            onSelectItem={onSelectItem}
            records={contractManagementRecords}
            onUploadRecords={onUploadContractManagementData}
            onClearRecords={onClearContractManagementData}
            onAddRecord={onAddContractManagementRecord}
            onUpdateRecord={onUpdateContractManagementRecord}
            onDeleteRecord={onDeleteContractManagementRecord}
            isAdmin={isAdmin}
          />
        </div>
      )}

      {/* 5. National Spec */}
      {activeKey === 'national-spec' && (
        <div className="animate-in fade-in duration-150">
          <NationalSpecView
            records={nationalSpecRecords}
            onUpdateRecord={onUpdateNationalSpecRecord}
            onClearRecords={onClearNationalSpecData}
            isAdmin={isAdmin}
          />
        </div>
      )}
    </div>
  );
};
