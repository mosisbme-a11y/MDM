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
import { StageSourceDataModal } from './StageSourceDataModal';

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
  lineItems: number;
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
  lineItems: number;
  allStatuses: StatusBreakdownItem[];
}

interface DonutSliceDatum {
  ring: 'category' | 'status';
  name: string;
  categoryLabel?: string;
  categoryKey?: DspHighLevelCategory;
  description: string;
  value: number;
  chartValue: number;
  color: string;
  pct: number;
  lineItems: number;
}

interface SourceInspectionTarget {
  title: string;
  statusFilter?: string;
  categoryFilter?: DspHighLevelCategory;
}

function normalizeItemKey(codeVal: unknown, descVal: unknown): string | null {
  const rawCode = String(codeVal ?? '').trim().toUpperCase();
  const cleanCode =
    rawCode &&
    rawCode !== '-' &&
    rawCode !== '--' &&
    rawCode !== 'N/A' &&
    rawCode !== 'NONE' &&
    !/^(COL|ROW)-\d+$/i.test(rawCode)
      ? rawCode.replace(/\s+/g, ' ')
      : '';
  if (cleanCode) {
    return `MAT:${cleanCode}`;
  }
  const rawDesc = String(descVal ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (rawDesc && rawDesc !== '-' && rawDesc !== '--' && rawDesc !== 'N/A') {
    return `DESC:${rawDesc}`;
  }
  return null;
}

function getDossierUniqueLineItemKeys(rec: DspWorkflowRecord): string[] {
  const keys = new Set<string>();

  if (Array.isArray(rec.itemsIncluded) && rec.itemsIncluded.length > 0) {
    rec.itemsIncluded.forEach((item: any) => {
      const key = normalizeItemKey(
        item?.material ?? item?.materialCode ?? item?.code,
        item?.description ?? item?.materialDescription ?? item?.name
      );
      if (key) keys.add(key);
    });
  }

  if (Array.isArray(rec.exactRows) && rec.exactRows.length > 0) {
    rec.exactRows.forEach((row: Record<string, any>) => {
      const key = normalizeItemKey(
        row?.material ?? row?.materialCode ?? row?.['Material'] ?? row?.['Material Code'] ?? row?.['Code'],
        row?.materialDescription ??
          row?.description ??
          row?.['Material Description'] ??
          row?.['Description'] ??
          row?.['Item Description'] ??
          row?.['Product']
      );
      if (key) keys.add(key);
    });
  }

  if (Array.isArray(rec.facilityMatrixData?.columns) && rec.facilityMatrixData!.columns.length > 0) {
    rec.facilityMatrixData!.columns.forEach((col: any) => {
      const key = normalizeItemKey(col?.code, col?.name);
      if (key) keys.add(key);
    });
  }

  if (Array.isArray(rec.stage4MatrixData?.columns) && rec.stage4MatrixData.columns.length > 0) {
    rec.stage4MatrixData.columns.forEach((col: any) => {
      const key = normalizeItemKey(col?.code, col?.name);
      if (key) keys.add(key);
    });
  }

  if (keys.size === 0) {
    const fallbackDevices = Number(rec.totalDevices) || 0;
    for (let i = 0; i < fallbackDevices; i++) {
      keys.add(`FALLBACK:${rec.id}:${i}`);
    }
  }

  return Array.from(keys);
}

export const DspStatusDonutOverview: React.FC<DspStatusDonutOverviewProps> = ({
  records,
  currentStage,
  activeStageLabel
}) => {
  const [scope, setScope] = useState<'all' | 'tier'>('all');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [sourceInspection, setSourceInspection] = useState<SourceInspectionTarget | null>(null);

  const scopedRecords = useMemo(() => {
    if (scope === 'tier' && currentStage && currentStage !== 'all') {
      return records.filter((r) => isDossierInTier(r, currentStage as DspHierarchyTierId));
    }
    return records;
  }, [records, scope, currentStage]);

  const { buckets, totalCount, totalLineItems, innerRingData, outerRingData } = useMemo(() => {
    const countsByCategory: Record<DspHighLevelCategory, number> = {
      'In Progress': 0,
      'Completed': 0,
      'On Hold / Revision': 0
    };
    const uniqueItemsByCategory: Record<DspHighLevelCategory, Set<string>> = {
      'In Progress': new Set<string>(),
      'Completed': new Set<string>(),
      'On Hold / Revision': new Set<string>()
    };
    const countsByStatus: Record<string, number> = {};
    const uniqueItemsByStatus: Record<string, Set<string>> = {};
    const allUniqueItems = new Set<string>();

    scopedRecords.forEach((rec) => {
      const normalized = normalizeDspStatus(rec.status, rec.subStage, rec.stage);
      const cat = getDspHighLevelCategory(rec.status, rec.subStage, rec.stage);
      const itemKeys = getDossierUniqueLineItemKeys(rec);

      countsByCategory[cat] += 1;
      countsByStatus[normalized] = (countsByStatus[normalized] || 0) + 1;

      if (!uniqueItemsByStatus[normalized]) {
        uniqueItemsByStatus[normalized] = new Set<string>();
      }

      itemKeys.forEach((k) => {
        uniqueItemsByCategory[cat].add(k);
        uniqueItemsByStatus[normalized].add(k);
        allUniqueItems.add(k);
      });
    });

    const total = scopedRecords.length;
    const totalUniqueLineItems = allUniqueItems.size;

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
            lineItems: uniqueItemsByStatus[st]?.size || 0
          };
        });

      return {
        ...meta,
        count,
        pct,
        lineItems: uniqueItemsByCategory[meta.key].size,
        allStatuses
      };
    });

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
          categoryKey: b.key,
          description: st.description,
          value: st.count,
          chartValue,
          color: st.chartColor,
          pct: st.pct,
          lineItems: st.lineItems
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
        categoryKey: b.key,
        description: b.description,
        value: b.count,
        chartValue: categoryChartValue,
        color: b.color,
        pct: b.pct,
        lineItems: b.lineItems
      };
    });

    return {
      buckets: computedBuckets,
      totalCount: total,
      totalLineItems: totalUniqueLineItems,
      innerRingData: innerData,
      outerRingData: outerData
    };
  }, [scopedRecords]);

  const openStatusSource = (statusLabel: string) => {
    setSourceInspection({
      title: `Status Source: ${statusLabel}`,
      statusFilter: statusLabel
    });
  };

  const openCategorySource = (category: DspHighLevelCategory, categoryLabel: string) => {
    setSourceInspection({
      title: `Category Source: ${categoryLabel}`,
      categoryFilter: category
    });
  };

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
              DSP Archive Status Overview
            </h3>
            <span className="text-[11px] font-mono font-bold text-slate-500">
              ({totalCount} {totalCount === 1 ? 'Archive' : 'Archives'} • {formatNumber(totalLineItems)} {totalLineItems === 1 ? 'Unique Line Item' : 'Unique Line Items'})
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
                All DSP Archives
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
            <div
              key={b.key}
              onDoubleClick={() => openCategorySource(b.key, b.label)}
              title="Double-click to view source archives"
              className="flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 px-1.5 py-0.5 rounded-md transition"
            >
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
              <span className="font-bold text-slate-700">{b.label}:</span>
              <span className="font-mono font-black text-slate-900">{b.count}</span>
              <span className="font-mono text-[11px] text-slate-500">
                ({b.pct}% · {formatNumber(b.lineItems)} {b.lineItems === 1 ? 'unique item' : 'unique items'})
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-4 flex flex-col items-center justify-center gap-3">
          {/* Concentric Dual-Ring Donut Chart */}
          <div className="relative w-56 h-56 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                {/* Inner Ring: High-Level Categories */}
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
                  onDoubleClick={(entry: any) => {
                    const catKey = (entry?.categoryKey || entry?.payload?.categoryKey) as DspHighLevelCategory | undefined;
                    const catLabel = entry?.name || entry?.payload?.name;
                    if (catKey && catLabel) {
                      openCategorySource(catKey, catLabel);
                    }
                  }}
                >
                  {innerRingData.map((entry, idx) => (
                    <Cell
                      key={`dsp-inner-${entry.name}-${idx}`}
                      fill={entry.color}
                      fillOpacity={totalCount > 0 && entry.value === 0 ? 0.65 : 1}
                      className="cursor-pointer"
                    />
                  ))}
                </Pie>

                {/* Outer Ring: Individual Statuses */}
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
                  onDoubleClick={(entry: any) => {
                    const statusName = entry?.name || entry?.payload?.name;
                    if (statusName) {
                      openStatusSource(statusName);
                    }
                  }}
                >
                  {outerRingData.map((entry, idx) => (
                    <Cell
                      key={`dsp-outer-${entry.name}-${idx}`}
                      fill={entry.color}
                      fillOpacity={totalCount > 0 && entry.value === 0 ? 0.65 : 1}
                      className="cursor-pointer"
                    />
                  ))}
                </Pie>

                <Tooltip
                  content={({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload?: DonutSliceDatum }> }) => {
                    if (!active || !payload || !payload.length) return null;
                    const item = payload[0]?.payload;
                    if (!item) return null;
                    return (
                      <div className="bg-slate-900 border border-slate-700 text-white rounded-xl p-3 shadow-xl text-xs space-y-1.5 max-w-[245px] z-50">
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
                            {item.value} {item.value === 1 ? 'archive' : 'archives'}
                          </span>
                          <span className="font-black text-white">{item.pct}%</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-300">
                          Unique Line Items: <span className="font-bold text-white">{formatNumber(item.lineItems)} {item.lineItems === 1 ? 'line item' : 'line items'}</span>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-snug pt-0.5">
                          {item.description}
                        </p>
                        <div className="text-[10px] font-semibold text-amber-300 pt-0.5">
                          Double-click to inspect source
                        </div>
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
                {totalCount === 1 ? 'Archive' : 'Archives'}
              </span>
            </div>
          </div>

          <div className="text-[10px] font-semibold text-slate-500 text-center">
            Inner ring: Group split • Outer ring: Individual statuses • Double-click any status to view source
          </div>
        </div>
      )}

      {sourceInspection && (
        <StageSourceDataModal
          isOpen={!!sourceInspection}
          onClose={() => setSourceInspection(null)}
          stageKey={scope === 'tier' && currentStage !== 'all' ? currentStage : 'all'}
          stageTitle={sourceInspection.title}
          records={scopedRecords}
          statusFilter={sourceInspection.statusFilter}
          categoryFilter={sourceInspection.categoryFilter}
        />
      )}
    </div>
  );
};

