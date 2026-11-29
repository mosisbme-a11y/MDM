import React, { useMemo } from 'react';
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

export type PipelineGroupId = 'approved' | 'logistics' | 'regulatory' | 'final';

interface StageMeta {
  stageNumber: string;
  stageLabel: string;
  status: ContractTrackingStatus;
  group: PipelineGroupId;
  bg: string;
  border: string;
  badgeBg: string;
  textColor: string;
  iconColor: string;
  barGradient: string;
  pillBg: string;
  Icon: React.FC<{ className?: string }>;
}

export const CONTRACT_STAGE_CONFIG: StageMeta[] = [
  // Group 1: Approved & Verified (Stages 01 - 05)
  {
    stageNumber: '01',
    stageLabel: 'Stage 01',
    status: 'Under Production',
    group: 'approved',
    bg: 'bg-emerald-50',
    border: 'border-emerald-400',
    badgeBg: 'bg-emerald-600 text-white',
    textColor: 'text-emerald-900',
    iconColor: 'text-emerald-600',
    barGradient: 'from-emerald-600 via-emerald-500 to-teal-400',
    pillBg: 'bg-emerald-600',
    Icon: Factory
  },
  {
    stageNumber: '02',
    stageLabel: 'Stage 02',
    status: 'Shipped',
    group: 'approved',
    bg: 'bg-emerald-50',
    border: 'border-emerald-400',
    badgeBg: 'bg-emerald-600 text-white',
    textColor: 'text-emerald-900',
    iconColor: 'text-emerald-600',
    barGradient: 'from-emerald-600 via-emerald-500 to-teal-400',
    pillBg: 'bg-emerald-600',
    Icon: Ship
  },
  {
    stageNumber: '03',
    stageLabel: 'Stage 03',
    status: 'Arrived Djibouti',
    group: 'approved',
    bg: 'bg-emerald-50',
    border: 'border-emerald-400',
    badgeBg: 'bg-emerald-600 text-white',
    textColor: 'text-emerald-900',
    iconColor: 'text-emerald-600',
    barGradient: 'from-emerald-600 via-emerald-500 to-teal-400',
    pillBg: 'bg-emerald-600',
    Icon: Anchor
  },
  {
    stageNumber: '04',
    stageLabel: 'Stage 04',
    status: 'Original Document Received',
    group: 'approved',
    bg: 'bg-emerald-50',
    border: 'border-emerald-400',
    badgeBg: 'bg-emerald-600 text-white',
    textColor: 'text-emerald-900',
    iconColor: 'text-emerald-600',
    barGradient: 'from-emerald-600 via-emerald-500 to-teal-400',
    pillBg: 'bg-emerald-600',
    Icon: FileCheck
  },
  {
    stageNumber: '05',
    stageLabel: 'Stage 05',
    status: 'Under Taking Letter and Marin Time',
    group: 'approved',
    bg: 'bg-emerald-50',
    border: 'border-emerald-400',
    badgeBg: 'bg-emerald-600 text-white',
    textColor: 'text-emerald-900',
    iconColor: 'text-emerald-600',
    barGradient: 'from-emerald-600 via-emerald-500 to-teal-400',
    pillBg: 'bg-emerald-600',
    Icon: FileSignature
  },

  // Group 2: Logistics & Tax Clearance (Stages 06 - 08)
  {
    stageNumber: '06',
    stageLabel: 'Stage 06',
    status: 'Mojo Dry Port',
    group: 'logistics',
    bg: 'bg-blue-50',
    border: 'border-blue-400',
    badgeBg: 'bg-blue-600 text-white',
    textColor: 'text-blue-900',
    iconColor: 'text-blue-600',
    barGradient: 'from-blue-600 via-blue-500 to-sky-400',
    pillBg: 'bg-blue-600',
    Icon: Warehouse
  },
  {
    stageNumber: '07',
    stageLabel: 'Stage 07',
    status: 'Custom Assessment',
    group: 'logistics',
    bg: 'bg-blue-50',
    border: 'border-blue-400',
    badgeBg: 'bg-blue-600 text-white',
    textColor: 'text-blue-900',
    iconColor: 'text-blue-600',
    barGradient: 'from-blue-600 via-blue-500 to-sky-400',
    pillBg: 'bg-blue-600',
    Icon: ClipboardCheck
  },
  {
    stageNumber: '08',
    stageLabel: 'Stage 08',
    status: 'Paid Tax',
    group: 'logistics',
    bg: 'bg-blue-50',
    border: 'border-blue-400',
    badgeBg: 'bg-blue-600 text-white',
    textColor: 'text-blue-900',
    iconColor: 'text-blue-600',
    barGradient: 'from-blue-600 via-blue-500 to-sky-400',
    pillBg: 'bg-blue-600',
    Icon: Receipt
  },

  // Group 3: Regulatory & Compliance Review (Stages 09 - 11)
  {
    stageNumber: '09',
    stageLabel: 'Stage 09',
    status: 'EFDA Apply',
    group: 'regulatory',
    bg: 'bg-orange-50',
    border: 'border-orange-400',
    badgeBg: 'bg-orange-600 text-white',
    textColor: 'text-orange-900',
    iconColor: 'text-orange-600',
    barGradient: 'from-orange-500 via-orange-400 to-amber-400',
    pillBg: 'bg-orange-500',
    Icon: Stamp
  },
  {
    stageNumber: '10',
    stageLabel: 'Stage 10',
    status: 'Send Declaration to EPSS',
    group: 'regulatory',
    bg: 'bg-orange-50',
    border: 'border-orange-400',
    badgeBg: 'bg-orange-600 text-white',
    textColor: 'text-orange-900',
    iconColor: 'text-orange-600',
    barGradient: 'from-orange-500 via-orange-400 to-amber-400',
    pillBg: 'bg-orange-500',
    Icon: Send
  },
  {
    stageNumber: '11',
    stageLabel: 'Stage 11',
    status: 'Inbound Create',
    group: 'regulatory',
    bg: 'bg-orange-50',
    border: 'border-orange-400',
    badgeBg: 'bg-orange-600 text-white',
    textColor: 'text-orange-900',
    iconColor: 'text-orange-600',
    barGradient: 'from-orange-500 via-orange-400 to-amber-400',
    pillBg: 'bg-orange-500',
    Icon: Package
  },

  // Group 4: Final Milestone (Stage 12)
  {
    stageNumber: '12',
    stageLabel: 'Stage 12 (Final)',
    status: 'Deliver To WOS',
    group: 'final',
    bg: 'bg-slate-100',
    border: 'border-slate-400',
    badgeBg: 'bg-slate-600 text-white',
    textColor: 'text-slate-800',
    iconColor: 'text-slate-600',
    barGradient: 'from-slate-600 via-slate-500 to-slate-400',
    pillBg: 'bg-slate-600',
    Icon: Truck
  }
];

const PIPELINE_GROUPS: Array<{
  id: PipelineGroupId;
  title: string;
  colSpanClass: string;
  headerBg: string;
  zoneBg: string;
  stages: StageMeta[];
}> = [
  {
    id: 'approved',
    title: 'APPROVED & VERIFIED',
    colSpanClass: 'col-span-5',
    headerBg: 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white',
    zoneBg: 'bg-gradient-to-b from-emerald-50/90 via-emerald-50/40 to-white',
    stages: CONTRACT_STAGE_CONFIG.slice(0, 5)
  },
  {
    id: 'logistics',
    title: 'LOGISTICS & TAX CLEARANCE',
    colSpanClass: 'col-span-3',
    headerBg: 'bg-gradient-to-r from-blue-600 to-blue-500 text-white',
    zoneBg: 'bg-gradient-to-b from-blue-50/90 via-blue-50/40 to-white',
    stages: CONTRACT_STAGE_CONFIG.slice(5, 8)
  },
  {
    id: 'regulatory',
    title: 'REGULATORY & COMPLIANCE REVIEW',
    colSpanClass: 'col-span-3',
    headerBg: 'bg-gradient-to-r from-orange-500 to-amber-500 text-white',
    zoneBg: 'bg-gradient-to-b from-orange-50/90 via-orange-50/40 to-white',
    stages: CONTRACT_STAGE_CONFIG.slice(8, 11)
  },
  {
    id: 'final',
    title: 'FINAL MILESTONE',
    colSpanClass: 'col-span-1',
    headerBg: 'bg-slate-600 text-white',
    zoneBg: 'bg-gradient-to-b from-slate-100/90 via-slate-50/50 to-white',
    stages: CONTRACT_STAGE_CONFIG.slice(11, 12)
  }
];

const PROGRESS_SEGMENT_COLORS = [
  'bg-blue-500',
  'bg-blue-500',
  'bg-sky-500',
  'bg-sky-500',
  'bg-cyan-500',
  'bg-cyan-500',
  'bg-teal-500',
  'bg-teal-500',
  'bg-emerald-500',
  'bg-emerald-500',
  'bg-emerald-500',
  'bg-emerald-600'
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
  const {
    totalTrackedItems,
    activeStagesCount,
    pendingStagesCount,
    progressPercent,
    approvedStagesActive,
    inProcessStagesActive,
    yMax,
    yTicks
  } = useMemo(() => {
    let total = 0;
    let activeStages = 0;
    let approvedActive = 0;
    let inProcessActive = 0;
    let maxVal = 0;

    CONTRACT_STAGE_CONFIG.forEach((stage, idx) => {
      const c = statusCounts[stage.status] || 0;
      total += c;
      if (c > 0) {
        activeStages += 1;
        if (idx < 5) approvedActive += 1;
        else if (idx < 11) inProcessActive += 1;
      }
      if (c > maxVal) maxVal = c;
    });

    const pendingStages = 12 - activeStages;
    const pct = ((activeStages / 12) * 100).toFixed(1);

    let computedMax = 2;
    let ticks = [2, 1, 0];
    if (maxVal >= 2) {
      const step = Math.ceil(maxVal / 2);
      computedMax = step * 2;
      ticks = [computedMax, step, 0];
    }

    return {
      totalTrackedItems: total,
      activeStagesCount: activeStages,
      pendingStagesCount: pendingStages,
      progressPercent: pct,
      approvedStagesActive: approvedActive,
      inProcessStagesActive: inProcessActive,
      yMax: computedMax,
      yTicks: ticks
    };
  }, [statusCounts]);

  // SVG Donut Ring calculations
  const donutRadius = 15;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const numericPct = parseFloat(progressPercent);
  const donutStrokeOffset = donutCircumference - (numericPct / 100) * donutCircumference;

  return (
    <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
      {/* 1. TOP HEADER & KPI SUMMARY CARD */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 uppercase">
            Contract Tracking Pipeline
          </h2>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            12 Stages · Volume &amp; Quantity Tracker
          </p>
        </div>

        {/* Summary Metrics Bar */}
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-2xs flex flex-wrap sm:flex-nowrap items-center gap-4 sm:gap-0 sm:divide-x divide-slate-200">
          <div className="sm:pr-5">
            <div className="text-[11px] font-medium text-slate-500">Total Items tracked</div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-lg font-black text-slate-900 tabular-nums">{totalTrackedItems}</span>
              <span className="text-[11px] font-bold text-slate-600">Active</span>
            </div>
          </div>

          <div className="sm:px-5">
            <div className="text-[11px] font-medium text-slate-500">Approved Stages</div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-lg font-black text-slate-900 tabular-nums">{approvedStagesActive}</span>
              <span className="text-[11px] font-bold text-emerald-700">Verified</span>
            </div>
          </div>

          <div className="sm:px-5">
            <div className="text-[11px] font-medium text-slate-500">In Transit / Process</div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-lg font-black text-slate-900 tabular-nums">{inProcessStagesActive}</span>
              <span className="text-[11px] font-bold text-amber-700">Clearance</span>
            </div>
          </div>

          <div className="sm:pl-5 flex items-center gap-3">
            <div className="relative w-10 h-10 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 38 38">
                <circle
                  cx="19"
                  cy="19"
                  r={donutRadius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="4.5"
                />
                <circle
                  cx="19"
                  cy="19"
                  r={donutRadius}
                  fill="none"
                  stroke="url(#pipelineDonutGrad)"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={donutCircumference}
                  strokeDashoffset={donutStrokeOffset}
                  className="transition-all duration-500"
                />
                <defs>
                  <linearGradient id="pipelineDonutGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#3b82f6" />
                    <stop offset="100%" stopColor="#10b981" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Pipeline Progress</div>
              <div className="text-base font-black text-slate-900 tabular-nums leading-tight">
                {progressPercent}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. OVERALL PIPELINE PROGRESS BAR CARD */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-extrabold text-slate-900 tracking-tight uppercase">
            Overall Pipeline Progress: <span className="tabular-nums">{progressPercent}%</span>{' '}
            <span className="text-cyan-600 mx-1">·</span>{' '}
            <span className="tabular-nums">{activeStagesCount}</span> OF 12 STAGES ACTIVE
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500 tabular-nums">
            <span>
              {activeStagesCount} Active · {pendingStagesCount} Pending
            </span>
            {currentFilter !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectStatus('all')}
                className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 font-bold hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Show All Stages</span>
              </button>
            )}
          </div>
        </div>

        {/* 12-Segment Progress Track */}
        <div className="grid grid-cols-12 gap-1 bg-slate-100 p-0.5 rounded-full overflow-hidden">
          {CONTRACT_STAGE_CONFIG.map((stage, idx) => {
            const count = statusCounts[stage.status] || 0;
            const isActive = count > 0;
            const isSelected = currentFilter === stage.status;
            return (
              <button
                key={stage.status}
                type="button"
                onClick={() => onSelectStatus(isSelected ? 'all' : stage.status)}
                title={`${stage.stageLabel}: ${stage.status} (${count} ${count === 1 ? 'item' : 'items'})`}
                className={`h-2.5 transition-all duration-200 cursor-pointer first:rounded-l-full last:rounded-r-full ${
                  isActive ? PROGRESS_SEGMENT_COLORS[idx] : 'bg-slate-200/90 hover:bg-slate-300'
                } ${isSelected ? 'ring-2 ring-slate-900 ring-offset-1' : 'hover:opacity-90'}`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 tabular-nums">
          <span>0%</span>
          <span>100%</span>
        </div>
      </div>

      {/* 3. QUANTITY BAR GRAPH CARD */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-900">
            Quantity Bar Graph
          </h3>
          {currentFilter !== 'all' && (
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-blue-700">
                Filtered by: {currentFilter}
              </span>
              <button
                type="button"
                onClick={() => onSelectStatus('all')}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-bold underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          )}
        </div>

        {/* Chart Area with Horizontal Scroll Safety for Narrow Screens */}
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[960px]">
            <div className="flex">
              {/* Left Y-Axis Labels */}
              <div className="w-8 shrink-0 pt-7 pb-1 flex flex-col justify-between items-end pr-2 text-[11px] font-semibold text-slate-500 tabular-nums h-[242px]">
                {yTicks.map((tick) => (
                  <span key={tick} className="leading-none">
                    {tick}
                  </span>
                ))}
              </div>

              {/* 4 Group Columns Grid */}
              <div className="flex-1 relative">
                {/* Horizontal Dashed Gridlines across the plot area */}
                <div
                  className="absolute left-0 right-0 top-7 h-[214px] pointer-events-none flex flex-col justify-between z-10"
                  aria-hidden="true"
                >
                  {yTicks.map((tick, tIdx) => (
                    <div
                      key={tick}
                      className={`w-full ${
                        tIdx === yTicks.length - 1
                          ? 'border-b border-slate-300'
                          : 'border-t border-dashed border-slate-200/90'
                      }`}
                    />
                  ))}
                </div>

                {/* Group Columns (5 : 3 : 3 : 1 = 12 equal stage slots) */}
                <div className="grid grid-cols-12 gap-2 relative z-20">
                  {PIPELINE_GROUPS.map((group) => (
                    <div key={group.id} className={`${group.colSpanClass} flex flex-col`}>
                      {/* Group Colored Header Banner */}
                      <div
                        className={`${group.headerBg} rounded-t-lg h-7 px-2 flex items-center justify-center text-[10px] font-extrabold tracking-wider uppercase whitespace-nowrap shadow-2xs`}
                      >
                        <span className="truncate">{group.title}</span>
                      </div>

                      {/* Group Shaded Plot Zone */}
                      <div
                        className={`${group.zoneBg} h-[214px] px-2 pt-3 pb-0 grid ${
                          group.stages.length === 5
                            ? 'grid-cols-5'
                            : group.stages.length === 3
                            ? 'grid-cols-3'
                            : 'grid-cols-1'
                        } gap-2 items-end border-x border-b border-slate-100`}
                      >
                        {group.stages.map((stage) => {
                          const count = statusCounts[stage.status] || 0;
                          const isSelected = currentFilter === stage.status;
                          const isDimmed = currentFilter !== 'all' && !isSelected;
                          const { Icon } = stage;
                          const barHeightPct =
                            count > 0 ? Math.max(22, Math.min(86, Math.round((count / yMax) * 90))) : 0;

                          return (
                            <button
                              key={stage.status}
                              type="button"
                              onClick={() => onSelectStatus(isSelected ? 'all' : stage.status)}
                              title={`${stage.stageLabel} — ${stage.status}: ${count} ${count === 1 ? 'Item' : 'Items'} (Click to filter)`}
                              className={`group h-full flex flex-col justify-end items-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-t-xl transition-opacity duration-200 ${
                                isDimmed ? 'opacity-40 hover:opacity-80' : 'opacity-100'
                              }`}
                            >
                              {stage.group === 'final' && count === 0 ? (
                                /* Empty Final Milestone Dashed Card matching reference screenshot */
                                <div
                                  className={`w-full max-w-[74px] h-[84%] rounded-t-xl border-2 border-dashed border-slate-300 bg-slate-100/80 flex flex-col items-center justify-between py-2.5 px-1 transition-all group-hover:border-slate-400 group-hover:bg-slate-200/60 ${
                                    isSelected ? 'ring-2 ring-blue-600 border-blue-500' : ''
                                  }`}
                                >
                                  <span className="w-1 h-1" aria-hidden="true" />
                                  <div className="text-[10px] font-semibold text-slate-500 text-center leading-tight">
                                    Final
                                    <br />
                                    Milestone
                                    <br />
                                    (0)
                                  </div>
                                  <span className="px-2 py-0.5 rounded-md bg-slate-500 text-white text-[10px] font-bold tabular-nums whitespace-nowrap">
                                    0 Items
                                  </span>
                                </div>
                              ) : count === 0 ? (
                                /* Zero-count slot for Stages 01 - 11 */
                                <div className="w-full max-w-[74px] flex flex-col items-center justify-end pb-1.5">
                                  <span className="mb-1.5 px-2 py-0.5 rounded-md bg-slate-200 text-slate-600 text-[10px] font-bold tabular-nums whitespace-nowrap">
                                    0 Items
                                  </span>
                                  <div
                                    className={`w-full h-11 rounded-t-xl border border-dashed border-slate-300 bg-white/70 flex items-center justify-center transition-all group-hover:border-slate-400 ${
                                      isSelected ? 'ring-2 ring-blue-600' : ''
                                    }`}
                                  >
                                    <Icon className={`w-4 h-4 ${stage.iconColor} opacity-60`} />
                                  </div>
                                </div>
                              ) : (
                                /* Active Vertical Bar with Top Count Pill & Bottom Icon */
                                <div className="w-full max-w-[74px] h-full flex flex-col items-center justify-end">
                                  <span
                                    className={`mb-1.5 px-2.5 py-0.5 rounded-full ${stage.pillBg} text-white text-[10px] font-bold tabular-nums whitespace-nowrap shadow-xs transition-transform group-hover:-translate-y-0.5`}
                                  >
                                    {count} {count === 1 ? 'Item' : 'Items'}
                                  </span>
                                  <div
                                    style={{ height: `${barHeightPct}%` }}
                                    className={`w-full rounded-t-xl bg-gradient-to-b ${stage.barGradient} flex items-end justify-center pb-2.5 shadow-sm transition-all duration-300 group-hover:brightness-105 ${
                                      isSelected
                                        ? 'ring-2 ring-slate-900 ring-offset-1 shadow-md'
                                        : ''
                                    }`}
                                  >
                                    <Icon className="w-5 h-5 text-white drop-shadow-2xs transition-transform duration-200 group-hover:scale-110" />
                                  </div>
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom X-Axis Labels aligned strictly under the 12 stage columns */}
            <div className="flex mt-2.5">
              <div className="w-8 shrink-0" />
              <div className="flex-1 grid grid-cols-12 gap-2">
                {PIPELINE_GROUPS.map((group) => (
                  <div
                    key={`labels-${group.id}`}
                    className={`${group.colSpanClass} px-2 grid ${
                      group.stages.length === 5
                        ? 'grid-cols-5'
                        : group.stages.length === 3
                        ? 'grid-cols-3'
                        : 'grid-cols-1'
                    } gap-2`}
                  >
                    {group.stages.map((stage) => {
                      const isSelected = currentFilter === stage.status;
                      return (
                        <button
                          key={`lbl-${stage.status}`}
                          type="button"
                          onClick={() => onSelectStatus(isSelected ? 'all' : stage.status)}
                          className={`text-center px-0.5 py-1 rounded-md transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50 text-blue-900'
                              : 'hover:bg-slate-100/80 text-slate-700'
                          }`}
                        >
                          <div className="text-[10px] font-bold text-slate-500 whitespace-nowrap">
                            {stage.stageLabel}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-900 leading-tight mt-0.5">
                            {stage.status}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
