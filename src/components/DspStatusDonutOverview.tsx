import React, { useMemo, useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { ChevronDown, ChevronUp, PieChart as PieChartIcon } from 'lucide-react';
import { DspDossierStatus, DspWorkflowRecord } from '../types';
import {
  DSP_HIGH_LEVEL_CATEGORIES,
  DSP_STATUS_DEFINITIONS,
  DSP_STATUS_ORDER,
  DspHighLevelCategory,
  getDspHighLevelCategory,
  normalizeDspStatus
} from '../utils/dspStatusDefinitions';
import { DspHierarchyTierId, isDossierInTier } from '../data/defaultDspWorkflows';
import { formatNumber } from '../utils/formatters';

interface DspStatusDonutOverviewProps {
  records: DspWorkflowRecord[];
  currentStage: string;
  activeStageLabel: string;
}

interface StatusBreakdownItem {
  status: DspDossierStatus;
  label: DspDossierStatus;
  description: string;
  chartColor: string;
  category: DspHighLevelCategory;
  count: number;
  pct: number;
  units: number;
}

interface BucketSummary {
  key: DspHighLevelCategory;
  label: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  description: string;
  count: number;
  pct: number;
  units: number;
  allStatuses: StatusBreakdownItem[];
}

interface DonutSliceDatum {
  ring: 'category' | 'status';
  name: string;
  categoryLabel?: string;
  description: string;
  value: number;
  chartValue: number;
  color: string;
  pct: number;
  units: number;
}

export const DspStatusDonutOverview: React.FC<DspStatusDonutOverviewProps> = ({
  records,
  currentStage,
  activeStageLabel
}) => {
  const [scope, setScope] = useState<'all' | 'tier'>('all');
  const [isCollapsed, setIsCollapsed] = useState(false);

  const scopedRecords = useMemo(() => {
    if (scope === 'tier' && currentStage && currentStage !== 'all') {
      return records.filter((r) => isDossierInTier(r, currentStage as DspHierarchyTierId));
    }
    return records;
  }, [records, scope, currentStage]);

  const { buckets, totalCount, totalUnits, innerRingData, outerRingData } = useMemo(() => {
    const countsByCategory: Record<DspHighLevelCategory, number> = {
      'In Progress': 0,
      'Completed': 0,
      'On Hold / Revision': 0
    };
    const unitsByCategory: Record<DspHighLevelCategory, number> = {
      'In Progress': 0,
      'Completed': 0,
      'On Hold / Revision': 0
    };
    const countsByStatus: Record<string, number> = {};
    const unitsByStatus: Record<string, number> = {};

    scopedRecords.forEach((rec) => {
      const normalized = normalizeDspStatus(rec.status, rec.subStage, rec.stage);
      const cat = getDspHighLevelCategory(rec.status, rec.subStage, rec.stage);
      const qty = Number(rec.totalQuantity) || 0;

      countsByCategory[cat] += 1;
      unitsByCategory[cat] += qty;
      countsByStatus[normalized] = (countsByStatus[normalized] || 0) + 1;
      unitsByStatus[normalized] = (unitsByStatus[normalized] || 0) + qty;
    });

    const total = scopedRecords.length;
    const sumUnits = Object.values(unitsByCategory).reduce((a, b) => a + b, 0);

    const computedBuckets: BucketSummary[] = DSP_HIGH_LEVEL_CATEGORIES.map((meta) => {
      const count = countsByCategory[meta.key];
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;

      const allStatuses: StatusBreakdownItem[] = DSP_STATUS_ORDER
        .filter((st) => DSP_STATUS_DEFINITIONS[st].category === meta.key)
        .map((st) => {
          const def = DSP_STATUS_DEFINITIONS[st];
          const stCount = countsByStatus[st] || 0;
          const stPct = total > 0 ? Math.round((stCount / total) * 100) : 0;
          return {
            status: st,
            label: def.label,
            description: def.description,
            chartColor: def.chartColor,
            category: def.category,
            count: stCount,
            pct: stPct,
            units: unitsByStatus[st] || 0
          };
        });

      return {
        ...meta,
        count,
        pct,
        units: unitsByCategory[meta.key],
        allStatuses
      };
    });

    // Include every individual status on the outer ring (including Completed, Revision Requested, On Hold, Cancelled, Superseded)
    // and align every inner category arc directly to the sum of its member statuses' chartValue.
    const outerData: DonutSliceDatum[] = computedBuckets.flatMap((b) =>
      b.allStatuses.map((st) => {
        const chartValue =
          total > 0
            ? st.count > 0
              ? Math.max(0.75, (st.count / total) * 16)
              : 0.35
            : 1;

        return {
          ring: 'status' as const,
          name: st.label,
          categoryLabel: b.label,
          description: st.description,
          value: st.count,
          chartValue,
          color: st.chartColor,
          pct: st.pct,
          units: st.units
        };
      })
    );

    const innerData: DonutSliceDatum[] = computedBuckets.map((b) => {
      const categoryChartValue = outerData
        .filter((d) => d.categoryLabel === b.label)
        .reduce((acc, d) => acc + d.chartValue, 0);

      return {
        ring: 'category',
        name: b.label,
        description: b.description,
        value: b.count,
        chartValue: categoryChartValue,
        color: b.color,
        pct: b.pct,
        units: b.units
      };
    });

    return {
      buckets: computedBuckets,
      totalCount: total,
      totalUnits: sumUnits,
      innerRingData: innerData,
      outerRingData: outerData
    };
  }, [scopedRecords]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      {/* Header Bar */}
      <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-slate-900 text-amber-400">
            <PieChartIcon className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
              DSP Dossier Status Overview
            </h3>
            <span className="text-[11px] font-mono font-bold text-slate-500">
              ({totalCount} {totalCount === 1 ? 'Dossier' : 'Dossiers'} • {formatNumber(totalUnits)} Units)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {currentStage !== 'all' && (
            <div className="bg-slate-200/70 p-0.5 rounded-lg flex items-center gap-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                  scope === 'all'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All DSP Dossiers
              </button>
              <button
                type="button"
                onClick={() => setScope('tier')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                  scope === 'tier'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {activeStageLabel}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
          >
            <span>{isCollapsed ? 'Show' : 'Hide'}</span>
            {isCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Compact Collapsed Summary Strip */}
      {isCollapsed ? (
        <div className="px-4 py-2 flex flex-wrap items-center gap-4 text-xs bg-white">
          {buckets.map((b) => (
            <div key={b.key} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
              <span className="font-bold text-slate-700">{b.label}:</span>
              <span className="font-mono font-black text-slate-900">{b.count}</span>
              <span className="font-mono text-[11px] text-slate-500">({b.pct}%)</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-4 flex flex-col items-center justify-center gap-2">
          {/* Concentric Dual-Ring Donut Chart */}
          <div className="relative w-56 h-56 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    {/* Inner Ring: High-Level Categories (In Progress / Completed / On Hold / Revision) */}
                    <Pie
                      data={innerRingData}
                      cx="50%"
                      cy="50%"
                      startAngle={90}
                      endAngle={-270}
                      innerRadius={44}
                      outerRadius={66}
                      paddingAngle={0}
                      dataKey="chartValue"
                      stroke="#ffffff"
                      strokeWidth={2}
                    >
                      {innerRingData.map((entry, idx) => (
                        <Cell
                          key={`dsp-inner-${entry.name}-${idx}`}
                          fill={entry.color}
                          fillOpacity={totalCount > 0 && entry.value === 0 ? 0.65 : 1}
                        />
                      ))}
                    </Pie>

                    {/* Outer Ring: All 16 Statuses in Distinct Colors */}
                    <Pie
                      data={outerRingData}
                      cx="50%"
                      cy="50%"
                      startAngle={90}
                      endAngle={-270}
                      innerRadius={70}
                      outerRadius={102}
                      paddingAngle={0}
                      dataKey="chartValue"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    >
                      {outerRingData.map((entry, idx) => (
                        <Cell
                          key={`dsp-outer-${entry.name}-${idx}`}
                          fill={entry.color}
                          fillOpacity={totalCount > 0 && entry.value === 0 ? 0.65 : 1}
                        />
                      ))}
                    </Pie>

                    <Tooltip
                      content={({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload?: DonutSliceDatum }> }) => {
                        if (!active || !payload || !payload.length) return null;
                        const item = payload[0]?.payload;
                        if (!item) return null;
                        return (
                          <div className="bg-slate-900 border border-slate-700 text-white rounded-xl p-3 shadow-xl text-xs space-y-1.5 max-w-[240px] z-50">
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-bold flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: item.color }}
                                />
                                <span className="truncate">{item.name}</span>
                              </div>
                              {item.categoryLabel && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                                  {item.categoryLabel}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-4 text-[11px] font-mono text-slate-200 border-b border-slate-700/80 pb-1">
                              <span>
                                {item.value} {item.value === 1 ? 'dossier' : 'dossiers'}
                              </span>
                              <span className="font-black text-white">{item.pct}%</span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-300">
                              Volume: <span className="font-bold text-white">{formatNumber(item.units)} units</span>
                            </div>
                            <p className="text-[10px] text-slate-400 leading-snug pt-0.5">
                              {item.description}
                            </p>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>

                {/* Center KPI */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                  <span className="text-2xl font-black font-mono text-slate-900 leading-none">
                    {totalCount}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">
                    {totalCount === 1 ? 'Dossier' : 'Dossiers'}
                  </span>
                </div>
              </div>

          <div className="text-[10px] font-semibold text-slate-500 text-center">
            Inner ring: Group split • Outer ring: Individual statuses
          </div>
        </div>
      )}
    </div>
  );
};
