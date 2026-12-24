import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ArrowRight,
  MapPin,
  BarChart3
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  Cell,
  LabelList
} from 'recharts';
import { DspWorkflowRecord, EpssSubTab, HealthFacilityRecord } from '../types';
import {
  canonicalizeSubStage,
  DspHierarchyTierId,
  isDossierInTier
} from '../data/defaultDspWorkflows';
import { normalizeDspStatus } from '../utils/dspStatusDefinitions';
import { extractHfRegions, resolveHfRegionName, regionNamesMatch } from '../utils/hfRegions';
import { resolveSubmissionRegions } from '../utils/rhbAggregation';
import { StageSourceDataModal } from './StageSourceDataModal';

function computeElapsedDays(startDate?: string, endDate?: string, recordedTurnaround?: number): number {
  if (typeof recordedTurnaround === 'number' && !isNaN(recordedTurnaround) && recordedTurnaround >= 0) {
    return recordedTurnaround;
  }
  if (!startDate) return 0;
  const start = new Date(startDate);
  if (isNaN(start.getTime())) return 0;
  const end = endDate ? new Date(endDate) : new Date();
  if (isNaN(end.getTime())) return 0;
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
}

interface DspSlaTurnaroundPanelProps {
  records: DspWorkflowRecord[];
  hfListItems: HealthFacilityRecord[];
  currentStage: string;
  onSelectSubTab?: (subTab: EpssSubTab) => void;
  onFilterByRegion?: (region: string) => void;
}

interface StageSlaConfig {
  tierId: DspHierarchyTierId;
  shortName: string;
  label: string;
  slaDays: number;
  defaultSubTab: EpssSubTab;
}

const STAGE_SLA_CONFIGS: StageSlaConfig[] = [
  {
    tierId: 'head-office-dsp',
    shortName: '1. EPSS HO',
    label: 'EPSS Head Office Dispatch & Hub Aggregation',
    slaDays: 2,
    defaultSubTab: 'dsp-request-moh-epss'
  },
  {
    tierId: 'moh-osp-management',
    shortName: '2. MOH',
    label: 'MOH Review, Breakdown Request & Approval',
    slaDays: 3,
    defaultSubTab: 'dsp-moh-2-1'
  },
  {
    tierId: 'rhb-breakdown-management',
    shortName: '3. RHB',
    label: 'RHB Health Facility Breakdown Completion',
    slaDays: 5,
    defaultSubTab: 'dsp-rhb-3-2'
  },
  {
    tierId: 'branches-dsp-management',
    shortName: '4. Branch',
    label: 'Branch Distribution Execution & Receipt',
    slaDays: 4,
    defaultSubTab: 'dsp-branches-4-1'
  }
];

function isTerminalCompletedRecord(r: DspWorkflowRecord): boolean {
  const norm = normalizeDspStatus(r.status, r.subStage, r.stage);
  const statusStr = String(r.status || '').trim();
  if (statusStr === 'Draft' || statusStr === 'Saved Draft') return false;
  if (r.actionTakenDate) return true;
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
}

function resolveTargetSubTabForRecord(r: DspWorkflowRecord): EpssSubTab {
  const sub = canonicalizeSubStage(r.subStage, r.stage);
  if (sub === '1.1') return 'dsp-ho-1-1';
  if (sub === '1.2') return 'dsp-ho-1-2';
  if (sub === '1.3.1') return 'dsp-ho-1-3-1';
  if (sub === '1.3.3') return 'dsp-ho-1-3-3';
  if (sub === '1.3.4') return 'dsp-ho-1-3-4';
  if (sub === '2.1') return 'dsp-moh-2-1';
  if (sub === '2.2') return 'dsp-moh-2-2';
  if (sub === '2.3') return 'dsp-moh-2-3';
  if (sub === '2.4') return 'dsp-moh-2-4';
  if (sub === '2.5') return 'dsp-moh-2-5';
  if (sub === '3.1') return 'dsp-rhb-3-1';
  if (sub === '3.2') return 'dsp-rhb-3-2';
  if (sub === '4.1') return 'dsp-branches-4-1';
  if (sub === '4.2') return 'dsp-branches-4-2';
  if (sub === '4.3') return 'dsp-branches-4-3';
  return 'dsp-mgmt';
}

export const DspSlaTurnaroundPanel: React.FC<DspSlaTurnaroundPanelProps> = ({
  records,
  hfListItems,
  currentStage,
  onSelectSubTab
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isGraphVisible, setIsGraphVisible] = useState(true);
  const [chartMetricOverride, setChartMetricOverride] = useState<'turnaround' | 'queue' | null>(null);
  const [sourceModalTarget, setSourceModalTarget] = useState<{
    stageKey: string;
    stageTitle: string;
    records: DspWorkflowRecord[];
  } | null>(null);
  const singleClickTimerRef = useRef<number | null>(null);
  const lastDblClickTsRef = useRef<number>(0);

  const hfAvailableRegions = useMemo(() => extractHfRegions(hfListItems || []), [hfListItems]);

  const analytics = useMemo(() => {
    const tierStats = STAGE_SLA_CONFIGS.map((cfg) => {
      const stageRecords = records.filter((r) => isDossierInTier(r, cfg.tierId));
      const pendingRecords = stageRecords.filter((r) => !isTerminalCompletedRecord(r));
      const delayedRecords = pendingRecords.filter((r) => {
        const days = computeElapsedDays(r.dateSubmitted, r.actionTakenDate || r.approvedDate, r.turnaroundDays);
        return days > cfg.slaDays;
      });
      const onTrackPendingCount = Math.max(0, pendingRecords.length - delayedRecords.length);
      const completedRecords = stageRecords.filter((r) => isTerminalCompletedRecord(r));
      const avgDays =
        stageRecords.length > 0
          ? Math.round(
              (stageRecords.reduce((acc, r) => {
                const days = computeElapsedDays(r.dateSubmitted, r.actionTakenDate || r.approvedDate, r.turnaroundDays);
                return acc + days;
              }, 0) /
                stageRecords.length) *
                10
            ) / 10
          : 0;

      return {
        ...cfg,
        totalCount: stageRecords.length,
        pendingCount: pendingRecords.length,
        onTrackPendingCount,
        delayedCount: delayedRecords.length,
        completedCount: completedRecords.length,
        avgDays,
        isOverSlaAvg: avgDays > cfg.slaDays
      };
    });

    // Delayed & Pending Bottleneck Queue (worst over-SLA first)
    const bottleneckItems = records
      .filter((r) => !isTerminalCompletedRecord(r))
      .map((r) => {
        const cfg = STAGE_SLA_CONFIGS.find((c) => isDossierInTier(r, c.tierId)) || STAGE_SLA_CONFIGS[1];
        const days = computeElapsedDays(r.dateSubmitted, r.actionTakenDate || r.approvedDate, r.turnaroundDays);
        const isDraft = String(r.status || '') === 'Draft' || String(r.status || '') === 'Saved Draft';
        const overSlaDays = days - cfg.slaDays;
        return {
          record: r,
          tierShort: cfg.shortName,
          slaDays: cfg.slaDays,
          elapsedDays: days,
          overSlaDays,
          isOverSla: overSlaDays > 0,
          isDraft,
          subStage: canonicalizeSubStage(r.subStage, r.stage)
        };
      })
      .sort((a, b) => b.overSlaDays - a.overSlaDays || b.elapsedDays - a.elapsedDays);

    // Regions Awaiting Submission (Expected from 2.2 / 3.1 minus non-draft 3.2 submitted)
    const submitted32Regions = new Set<string>();
    const draft32Regions = new Set<string>();
    records.forEach((r) => {
      const sub = canonicalizeSubStage(r.subStage, r.stage);
      if (sub !== '3.2') return;
      const isDraft = String(r.status || '') === 'Draft' || String(r.status || '') === 'Saved Draft';
      const regs = resolveSubmissionRegions(r);
      regs.forEach((raw) => {
        const resolved = hfAvailableRegions.length > 0 ? resolveHfRegionName(raw, hfAvailableRegions) : raw;
        if (!resolved) return;
        if (isDraft) draft32Regions.add(resolved);
        else submitted32Regions.add(resolved);
      });
    });

    const expectedRegionsMap = new Map<string, { region: string; oldestRequestDate: string; elapsedDays: number; hasDraft: boolean }>();
    records.forEach((r) => {
      const sub = canonicalizeSubStage(r.subStage, r.stage);
      if (sub !== '2.2' && sub !== '3.1') return;
      const candidateRegions = resolveSubmissionRegions(r);
      const elapsed = computeElapsedDays(r.dateSubmitted);
      candidateRegions.forEach((raw) => {
        const resolved = hfAvailableRegions.length > 0 ? resolveHfRegionName(raw, hfAvailableRegions) : raw;
        if (!resolved) return;
        if (submitted32Regions.has(resolved)) return;
        const prev = expectedRegionsMap.get(resolved);
        if (!prev || elapsed > prev.elapsedDays) {
          expectedRegionsMap.set(resolved, {
            region: resolved,
            oldestRequestDate: r.dateSubmitted || '',
            elapsedDays: elapsed,
            hasDraft: draft32Regions.has(resolved)
          });
        }
      });
    });

    // If no targeted regions explicitly set in 2.2/3.1 but there is an active 3.1/2.2 national broadcast, flag HF regions not yet in submitted32Regions
    if (expectedRegionsMap.size === 0 && hfAvailableRegions.length > 0) {
      const activeBroadcast = records.find((r) => {
        const sub = canonicalizeSubStage(r.subStage, r.stage);
        return (sub === '2.2' || sub === '3.1') && !isTerminalCompletedRecord(r);
      });
      if (activeBroadcast) {
        const elapsed = computeElapsedDays(activeBroadcast.dateSubmitted);
        hfAvailableRegions.forEach((reg) => {
          const alreadySubmitted = Array.from(submitted32Regions).some((s) => regionNamesMatch(s, reg));
          if (!alreadySubmitted) {
            expectedRegionsMap.set(reg, {
              region: reg,
              oldestRequestDate: activeBroadcast.dateSubmitted || '',
              elapsedDays: elapsed,
              hasDraft: Array.from(draft32Regions).some((d) => regionNamesMatch(d, reg))
            });
          }
        });
      }
    }

    const regionsAwaitingSubmission = Array.from(expectedRegionsMap.values()).sort(
      (a, b) => b.elapsedDays - a.elapsedDays || a.region.localeCompare(b.region)
    );

    const totalDelayed = bottleneckItems.filter((b) => b.isOverSla).length;
    const totalPending = bottleneckItems.length;
    const slowestStage = [...tierStats].sort((a, b) => b.delayedCount - a.delayedCount || b.avgDays - a.avgDays)[0];

    return {
      tierStats,
      bottleneckItems,
      regionsAwaitingSubmission,
      totalDelayed,
      totalPending,
      slowestStage
    };
  }, [records, hfAvailableRegions]);

  const hasNonZeroTurnaround = useMemo(
    () => analytics.tierStats.some((t) => t.avgDays > 0),
    [analytics.tierStats]
  );
  const chartMetric: 'turnaround' | 'queue' =
    chartMetricOverride ?? (hasNonZeroTurnaround ? 'turnaround' : 'queue');

  const scheduleNavigateToSubTab = (subTab?: EpssSubTab) => {
    if (!subTab || !onSelectSubTab) return;
    if (singleClickTimerRef.current) {
      window.clearTimeout(singleClickTimerRef.current);
    }
    singleClickTimerRef.current = window.setTimeout(() => {
      singleClickTimerRef.current = null;
      onSelectSubTab(subTab);
    }, 220);
  };

  const openStageSourceModal = (tier?: (typeof analytics.tierStats)[number]) => {
    if (singleClickTimerRef.current) {
      window.clearTimeout(singleClickTimerRef.current);
      singleClickTimerRef.current = null;
    }
    const now = Date.now();
    if (now - lastDblClickTsRef.current < 250) return;
    lastDblClickTsRef.current = now;

    if (tier) {
      setSourceModalTarget({
        stageKey: tier.tierId,
        stageTitle: `${tier.shortName} · ${tier.label} (${tier.totalCount} Dossier${tier.totalCount === 1 ? '' : 's'})`,
        records
      });
      return;
    }
    setSourceModalTarget({
      stageKey: 'all',
      stageTitle: `All DSP SLA Dossiers (${records.length})`,
      records
    });
  };

  if (records.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      {/* Compact SLA Summary Strip + Graph Mode Switcher */}
      <div
        onDoubleClick={() => {
          setIsGraphVisible(true);
          setIsExpanded((prev) => !prev);
        }}
        title="Double-click header to show or hide SLA action queues"
        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 border-b border-slate-200 cursor-pointer select-none"
      >
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-slate-700 shrink-0" />
            <span className="text-xs font-bold text-slate-900">
              Stage Bottleneck &amp; SLA Turnaround
            </span>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-2 shrink-0"
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <div className="inline-flex items-center rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => {
                setIsGraphVisible(true);
                setChartMetricOverride('queue');
              }}
              className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                chartMetric === 'queue'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Stage Queue (Count)
            </button>
            <button
              type="button"
              onClick={() => {
                setIsGraphVisible(true);
                setChartMetricOverride('turnaround');
              }}
              className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                chartMetric === 'turnaround'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Turnaround vs SLA (Days)
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsGraphVisible((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer transition shrink-0"
          >
            <span>{isGraphVisible ? 'Hide Graph' : 'Show Graph'}</span>
            {isGraphVisible ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer transition shrink-0"
          >
            <span>{isExpanded ? 'Hide Action Queues' : 'Inspect Action Queues'}</span>
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Stage Bottleneck & SLA Bar Graph */}
      {isGraphVisible && (
        <div className="px-4 py-3.5 bg-white">
          <div
            className="w-full h-56"
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (Date.now() - lastDblClickTsRef.current < 250) return;
              openStageSourceModal(undefined);
            }}
          >
            <ResponsiveContainer width="100%" height="100%">
              {chartMetric === 'turnaround' ? (
                <BarChart
                  data={analytics.tierStats}
                  margin={{ top: 18, right: 20, left: 4, bottom: 4 }}
                  barGap={6}
                  onDoubleClick={(state: any) => {
                    const matched =
                      (state?.activePayload?.[0]?.payload as (typeof analytics.tierStats)[number] | undefined) ||
                      analytics.tierStats.find((t) => t.shortName === state?.activeLabel);
                    openStageSourceModal(matched);
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="shortName"
                    tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={true}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                    unit="d"
                    width={42}
                  />
                  <RechartsTooltip
                    cursor={{ fill: '#f1f5f9' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const d = payload[0].payload as (typeof analytics.tierStats)[number];
                      return (
                        <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1.5 min-w-[230px]">
                          <div className="font-bold text-amber-300 border-b border-slate-700 pb-1">
                            {d.shortName} · {d.label}
                          </div>
                          <div className="flex justify-between gap-4 font-mono tabular-nums">
                            <span className="text-slate-300">Avg Turnaround:</span>
                            <span className={`font-bold ${d.isOverSlaAvg ? 'text-rose-300' : 'text-white'}`}>
                              {d.avgDays} days
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 font-mono tabular-nums">
                            <span className="text-sky-300">SLA Target:</span>
                            <span className="font-bold text-sky-200">&le; {d.slaDays} days</span>
                          </div>
                          <div className="flex justify-between gap-4 font-mono tabular-nums border-t border-slate-800 pt-1">
                            <span className="text-slate-300">Delayed / Pending / Done:</span>
                            <span className="font-bold">
                              <span className={d.delayedCount > 0 ? 'text-rose-300' : 'text-emerald-300'}>
                                {d.delayedCount}
                              </span>
                              {' / '}
                              <span className="text-amber-300">{d.pendingCount}</span>
                              {' / '}
                              <span className="text-emerald-300">{d.completedCount}</span>
                            </span>
                          </div>
                          <div className="text-[10px] text-amber-300 font-semibold pt-0.5">
                            Double-click bar to show dossiers
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    height={28}
                    wrapperStyle={{ fontSize: '11px', fontWeight: 600 }}
                  />
                  <Bar
                    dataKey="avgDays"
                    name="Avg Turnaround (Days)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                    minPointSize={6}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const payload = barData?.payload as (typeof analytics.tierStats)[number] | undefined;
                      scheduleNavigateToSubTab(payload?.defaultSubTab);
                    }}
                    onDoubleClick={(barData: any) => {
                      const payload = barData?.payload as (typeof analytics.tierStats)[number] | undefined;
                      openStageSourceModal(payload);
                    }}
                  >
                    {analytics.tierStats.map((entry) => (
                      <Cell
                        key={entry.tierId}
                        fill={
                          entry.isOverSlaAvg || entry.delayedCount > 0
                            ? '#e11d48'
                            : currentStage === entry.tierId
                            ? '#0f172a'
                            : '#2563eb'
                        }
                      />
                    ))}
                    <LabelList
                      dataKey="avgDays"
                      position="top"
                      formatter={(val: unknown) => `${val ?? 0}d`}
                      style={{ fill: '#334155', fontSize: 11, fontWeight: 700, fontFamily: 'monospace' }}
                    />
                  </Bar>
                  <Bar
                    dataKey="slaDays"
                    name="SLA Target (Days)"
                    fill="#94a3b8"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const payload = barData?.payload as (typeof analytics.tierStats)[number] | undefined;
                      scheduleNavigateToSubTab(payload?.defaultSubTab);
                    }}
                    onDoubleClick={(barData: any) => {
                      const payload = barData?.payload as (typeof analytics.tierStats)[number] | undefined;
                      openStageSourceModal(payload);
                    }}
                  >
                    <LabelList
                      dataKey="slaDays"
                      position="top"
                      formatter={(val: unknown) => `${val ?? 0}d`}
                      style={{ fill: '#64748b', fontSize: 11, fontWeight: 600, fontFamily: 'monospace' }}
                    />
                  </Bar>
                </BarChart>
              ) : (
                <BarChart
                  data={analytics.tierStats}
                  margin={{ top: 18, right: 20, left: 4, bottom: 4 }}
                  barGap={4}
                  onDoubleClick={(state: any) => {
                    const matched =
                      (state?.activePayload?.[0]?.payload as (typeof analytics.tierStats)[number] | undefined) ||
                      analytics.tierStats.find((t) => t.shortName === state?.activeLabel);
                    openStageSourceModal(matched);
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="shortName"
                    tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                    width={36}
                  />
                  <RechartsTooltip
                    cursor={{ fill: '#f1f5f9' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const d = payload[0].payload as (typeof analytics.tierStats)[number];
                      return (
                        <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1.5 min-w-[230px]">
                          <div className="font-bold text-amber-300 border-b border-slate-700 pb-1">
                            {d.shortName} · {d.label}
                          </div>
                          <div className="flex justify-between gap-4 font-mono tabular-nums">
                            <span className="text-amber-300">On-Track Pending:</span>
                            <span className="font-bold">{d.onTrackPendingCount}</span>
                          </div>
                          <div className="flex justify-between gap-4 font-mono tabular-nums">
                            <span className="text-rose-300">Delayed (&gt; {d.slaDays}d SLA):</span>
                            <span className="font-bold">{d.delayedCount}</span>
                          </div>
                          <div className="flex justify-between gap-4 font-mono tabular-nums">
                            <span className="text-emerald-300">Completed:</span>
                            <span className="font-bold">{d.completedCount}</span>
                          </div>
                          <div className="flex justify-between gap-4 font-mono tabular-nums border-t border-slate-800 pt-1">
                            <span className="text-slate-300">Avg Turnaround:</span>
                            <span className="font-bold">{d.avgDays}d</span>
                          </div>
                          <div className="text-[10px] text-amber-300 font-semibold pt-0.5">
                            Double-click bar to show dossiers
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    height={28}
                    wrapperStyle={{ fontSize: '11px', fontWeight: 600 }}
                  />
                  <Bar
                    dataKey="onTrackPendingCount"
                    name="On-Track Pending"
                    fill="#f59e0b"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={32}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const payload = barData?.payload as (typeof analytics.tierStats)[number] | undefined;
                      scheduleNavigateToSubTab(payload?.defaultSubTab);
                    }}
                    onDoubleClick={(barData: any) => {
                      const payload = barData?.payload as (typeof analytics.tierStats)[number] | undefined;
                      openStageSourceModal(payload);
                    }}
                  >
                    <LabelList
                      dataKey="onTrackPendingCount"
                      position="top"
                      style={{ fill: '#b45309', fontSize: 10, fontWeight: 700, fontFamily: 'monospace' }}
                    />
                  </Bar>
                  <Bar
                    dataKey="delayedCount"
                    name="Delayed (> SLA)"
                    fill="#e11d48"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={32}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const payload = barData?.payload as (typeof analytics.tierStats)[number] | undefined;
                      scheduleNavigateToSubTab(payload?.defaultSubTab);
                    }}
                    onDoubleClick={(barData: any) => {
                      const payload = barData?.payload as (typeof analytics.tierStats)[number] | undefined;
                      openStageSourceModal(payload);
                    }}
                  >
                    <LabelList
                      dataKey="delayedCount"
                      position="top"
                      style={{ fill: '#be123c', fontSize: 10, fontWeight: 700, fontFamily: 'monospace' }}
                    />
                  </Bar>
                  <Bar
                    dataKey="completedCount"
                    name="Completed"
                    fill="#10b981"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={32}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const payload = barData?.payload as (typeof analytics.tierStats)[number] | undefined;
                      scheduleNavigateToSubTab(payload?.defaultSubTab);
                    }}
                    onDoubleClick={(barData: any) => {
                      const payload = barData?.payload as (typeof analytics.tierStats)[number] | undefined;
                      openStageSourceModal(payload);
                    }}
                  >
                    <LabelList
                      dataKey="completedCount"
                      position="top"
                      style={{ fill: '#047857', fontSize: 10, fontWeight: 700, fontFamily: 'monospace' }}
                    />
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Expanded Action Queues */}
      {isExpanded && (
        <div className="p-4 border-t border-slate-200 bg-slate-50/30">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Delayed Breakdowns & Pending Approvals */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  Pending Approvals &amp; Delayed Breakdowns
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {analytics.bottleneckItems.length} open item{analytics.bottleneckItems.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {analytics.bottleneckItems.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500">
                    All DSP dossiers across EPSS, MOH, RHB, and Branch stages are resolved within SLA.
                  </div>
                ) : (
                  analytics.bottleneckItems.slice(0, 12).map(({ record, tierShort, slaDays, elapsedDays, overSlaDays, isOverSla, isDraft, subStage }) => (
                    <button
                      key={record.id}
                      type="button"
                      onClick={() => onSelectSubTab?.(resolveTargetSubTabForRecord(record))}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500">
                          <span className="font-bold text-slate-800">{subStage}</span>
                          <span>·</span>
                          <span>{record.dspRefNumber}</span>
                          {isDraft && (
                            <>
                              <span>·</span>
                              <span className="font-semibold text-amber-700">In Draft</span>
                            </>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                          {record.dspName || record.subject}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className={`text-xs font-bold ${isOverSla ? 'text-rose-700' : 'text-amber-700'}`}>
                          {elapsedDays}d elapsed
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {isOverSla ? `+${overSlaDays}d over ${tierShort} SLA (${slaDays}d)` : `Target ${slaDays}d`}
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Regions Awaiting Submission */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  HF Regions Awaiting 3.2 Facility Breakdown
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {analytics.regionsAwaitingSubmission.length} awaiting
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {analytics.regionsAwaitingSubmission.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500">
                    All requested HF Master regions have submitted non-draft 3.2 breakdowns.
                  </div>
                ) : (
                  analytics.regionsAwaitingSubmission.map((item) => {
                    const overRhbSla = item.elapsedDays > 5;
                    return (
                      <button
                        key={item.region}
                        type="button"
                        onClick={() => onSelectSubTab?.('dsp-rhb-3-2')}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{item.region}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                            {item.hasDraft ? 'Draft in progress' : 'No breakdown draft started'}
                            {item.oldestRequestDate ? ` · Since ${item.oldestRequestDate}` : ''}
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <span className={`text-xs font-bold ${overRhbSla ? 'text-rose-700' : 'text-amber-700'}`}>
                            {item.elapsedDays}d waiting
                          </span>
                          <div className="text-[11px] text-slate-500">
                            {overRhbSla ? `+${item.elapsedDays - 5}d over SLA` : 'Within 5d SLA'}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {sourceModalTarget && (
        <StageSourceDataModal
          isOpen={!!sourceModalTarget}
          onClose={() => setSourceModalTarget(null)}
          stageKey={sourceModalTarget.stageKey}
          stageTitle={sourceModalTarget.stageTitle}
          records={sourceModalTarget.records}
        />
      )}
    </div>
  );
};
