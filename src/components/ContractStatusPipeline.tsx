import React from 'react';
import {
  Factory,
  Ship,
  Anchor,
  FileCheck,
  FileSignature,
  Warehouse,
  ClipboardCheck,
  Receipt,
  Stamp,
  Send,
  Package,
  Truck,
  RotateCcw
} from 'lucide-react';
import { ContractTrackingStatus } from '../types';

interface StageMeta {
  status: ContractTrackingStatus;
  bg: string;
  border: string;
  badgeBg: string;
  textColor: string;
  iconColor: string;
  Icon: React.FC<{ className?: string }>;
}

export const CONTRACT_STAGE_CONFIG: StageMeta[] = [
  // Row 1
  {
    status: 'Under Production',
    bg: 'bg-[#EBF3FE]',
    border: 'border-[#3B82F6]',
    badgeBg: 'bg-[#1D4ED8] text-white',
    textColor: 'text-[#1E3A8A]',
    iconColor: 'text-[#1D4ED8]',
    Icon: Factory
  },
  {
    status: 'Shipped',
    bg: 'bg-[#EDE9FE]',
    border: 'border-[#818CF8]',
    badgeBg: 'bg-[#6366F1] text-white',
    textColor: 'text-[#3730A3]',
    iconColor: 'text-[#6366F1]',
    Icon: Ship
  },
  {
    status: 'Arrived Djibouti',
    bg: 'bg-[#DCF3FE]',
    border: 'border-[#38BDF8]',
    badgeBg: 'bg-[#0284C7] text-white',
    textColor: 'text-[#075985]',
    iconColor: 'text-[#0284C7]',
    Icon: Anchor
  },
  {
    status: 'Original Document Received',
    bg: 'bg-[#D6F5F2]',
    border: 'border-[#2DD4BF]',
    badgeBg: 'bg-[#0D9488] text-white',
    textColor: 'text-[#115E59]',
    iconColor: 'text-[#0D9488]',
    Icon: FileCheck
  },
  {
    status: 'Under Taking Letter and Marin Time',
    bg: 'bg-[#D1F9E7]',
    border: 'border-[#34D399]',
    badgeBg: 'bg-[#059669] text-white',
    textColor: 'text-[#065F46]',
    iconColor: 'text-[#059669]',
    Icon: FileSignature
  },
  {
    status: 'Mojo Dry Port',
    bg: 'bg-[#EDF8C8]',
    border: 'border-[#A3E635]',
    badgeBg: 'bg-[#65A30D] text-white',
    textColor: 'text-[#3F6212]',
    iconColor: 'text-[#65A30D]',
    Icon: Warehouse
  },

  // Row 2
  {
    status: 'Custom Assessment',
    bg: 'bg-[#FEF6C7]',
    border: 'border-[#FACC15]',
    badgeBg: 'bg-[#EAB308] text-white',
    textColor: 'text-[#854D0E]',
    iconColor: 'text-[#CA8A04]',
    Icon: ClipboardCheck
  },
  {
    status: 'Paid Tax',
    bg: 'bg-[#FFEDD5]',
    border: 'border-[#FB923C]',
    badgeBg: 'bg-[#F97316] text-white',
    textColor: 'text-[#9A3412]',
    iconColor: 'text-[#EA580C]',
    Icon: Receipt
  },
  {
    status: 'EFDA Apply',
    bg: 'bg-[#FEE2E2]',
    border: 'border-[#F87171]',
    badgeBg: 'bg-[#EF4444] text-white',
    textColor: 'text-[#991B1B]',
    iconColor: 'text-[#DC2626]',
    Icon: Stamp
  },
  {
    status: 'Send Declaration to EPSS',
    bg: 'bg-[#EDE5FE]',
    border: 'border-[#C084FC]',
    badgeBg: 'bg-[#9333EA] text-white',
    textColor: 'text-[#6B21A8]',
    iconColor: 'text-[#9333EA]',
    Icon: Send
  },
  {
    status: 'Inbound Create',
    bg: 'bg-[#FCE7F3]',
    border: 'border-[#F472B6]',
    badgeBg: 'bg-[#DB2777] text-white',
    textColor: 'text-[#9D174D]',
    iconColor: 'text-[#DB2777]',
    Icon: Package
  },
  {
    status: 'Deliver To WOS',
    bg: 'bg-[#E2E8F0]',
    border: 'border-[#94A3B8]',
    badgeBg: 'bg-[#64748B] text-white',
    textColor: 'text-[#334155]',
    iconColor: 'text-[#64748B]',
    Icon: Truck
  }
];

interface ContractStatusPipelineProps {
  statusCounts: Record<string, number>;
  currentFilter: string;
  onSelectStatus: (status: ContractTrackingStatus | 'all') => void;
}

export const ContractStatusPipeline: React.FC<ContractStatusPipelineProps> = ({
  statusCounts,
  currentFilter,
  onSelectStatus
}) => {
  const row1 = CONTRACT_STAGE_CONFIG.slice(0, 6);
  const row2 = CONTRACT_STAGE_CONFIG.slice(6, 12);

  const renderCard = (cfg: StageMeta) => {
    const isSelected = currentFilter === cfg.status;
    const count = statusCounts[cfg.status] || 0;
    const { Icon } = cfg;

    return (
      <button
        type="button"
        key={cfg.status}
        onClick={() => onSelectStatus(isSelected ? 'all' : cfg.status)}
        title={`${cfg.status} (${count} items) - Click to filter`}
        className={`group relative flex-1 min-w-[140px] sm:min-w-[155px] min-h-[96px] sm:min-h-[102px] p-3 sm:p-3.5 rounded-2xl border-2 transition-all duration-200 cursor-pointer flex flex-col justify-between text-left select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${cfg.bg} ${cfg.border} ${
          isSelected
            ? 'ring-3 ring-blue-600/70 shadow-lg scale-[1.02] z-10'
            : 'shadow-2xs hover:shadow-md hover:-translate-y-0.5'
        }`}
      >
        {/* Top: Status label on left, count badge on right */}
        <div className="flex items-start justify-between gap-1.5 w-full">
          <span
            className={`font-bold text-[12px] sm:text-[13px] leading-tight line-clamp-2 max-w-[76%] ${cfg.textColor}`}
          >
            {cfg.status}
          </span>
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${cfg.badgeBg} shadow-xs`}
          >
            {count}
          </span>
        </div>

        {/* Bottom: Status icon on bottom-right */}
        <div className="flex justify-end items-end w-full mt-2">
          <Icon className={`w-5 h-5 ${cfg.iconColor} transition-transform duration-200 group-hover:scale-110`} />
        </div>
      </button>
    );
  };

  const renderConnector = (key: string) => (
    <div
      key={key}
      className="flex items-center justify-center text-slate-300 shrink-0 select-none px-0.5"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="w-3.5 h-3.5 text-slate-300"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="9 18 15 12 9 6" />
      </svg>
    </div>
  );

  return (
    <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-xs space-y-3">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-slate-700">
            Contract Tracking Pipeline (12 Stages)
          </span>
          {currentFilter !== 'all' && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
              Filtered: {currentFilter}
            </span>
          )}
        </div>

        {currentFilter !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectStatus('all')}
            className="text-xs font-bold text-blue-700 hover:text-blue-900 hover:underline cursor-pointer flex items-center gap-1 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Show All Stages</span>
          </button>
        )}
      </div>

      {/* Row 1: Stages 1 - 6 */}
      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 pt-0.5">
        {row1.map((cfg, idx) => (
          <React.Fragment key={cfg.status}>
            {renderCard(cfg)}
            {idx < row1.length - 1 && renderConnector(`r1-c-${idx}`)}
          </React.Fragment>
        ))}
      </div>

      {/* Row 2: Stages 7 - 12 */}
      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 pt-0.5">
        {row2.map((cfg, idx) => (
          <React.Fragment key={cfg.status}>
            {renderCard(cfg)}
            {idx < row2.length - 1 && renderConnector(`r2-c-${idx}`)}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
