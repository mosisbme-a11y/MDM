import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  ComposedChart,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  ShoppingBag,
  Wrench,
  PackageCheck,
  Boxes,
  FileText,
  LayoutGrid,
  ArrowUpRight,
  Maximize2,
  X,
  Search,
  Download,
  Phone,
  Building2,
  Users
} from 'lucide-react';
import {
  ProgramMdRecord,
  AgreementProcurementRecord,
  CommittedDemandRecord,
  SupplyPlanRecord,
  ProcurementTeamRecord,
  ContractManagementRecord,
  InstallationWarrantyRecord,
  ReceivingDataRecord,
  HealthFacilityRecord,
  EpssSubTab
} from '../types';
import { formatCurrency, formatNumber, downloadCSV } from '../utils/formatters';
import { parseExactPostingDate, parseReceivingAmount } from '../data/defaultReceivingData';
import { normalizePlantCode, EPSS_PLANT_NAMES } from './ReceivingDataAnalyticsSection';
import { CONTRACT_TRACKING_STATUSES } from './ContractManagementView';
import type { UnifiedAnalysisItem } from './InventoryAnalysisView';

export type CoreAnalysisDomainId =
  | 'overview'
  | 'procurement'
  | 'installation'
  | 'received'
  | 'multiple-stock'
  | 'contract';

export const CHART_PALETTE = [
  '#4F7DF3', // Cobalt Blue
  '#60A5FA', // Sky Blue
  '#8B5CF6', // Violet
  '#F472B6', // Rose Pink
  '#F59E0B', // Warm Amber
  '#0E7490', // Executive Teal
  '#10B981', // Emerald
  '#6366F1'  // Indigo
];

interface ChartGalleryCardProps {
  title: string;
  chartTypeLabel: string;
  metricSummary: string;
  hasData: boolean;
  emptyText: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  onOpenDomain?: () => void;
  domainLabel?: string;
  children: React.ReactNode;
}

const ChartGalleryCard: React.FC<ChartGalleryCardProps> = ({
  title,
  chartTypeLabel,
  metricSummary,
  hasData,
  emptyText,
  emptyActionLabel,
  onEmptyAction,
  onOpenDomain,
  domainLabel,
  children
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <>
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between transition-all duration-200 hover:border-blue-400 hover:shadow-md">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
              {domainLabel && <span>{domainLabel}</span>}
              {domainLabel && <span aria-hidden="true">·</span>}
              <span>{chartTypeLabel}</span>
            </div>
            <h3 className="text-sm font-semibold text-slate-900 truncate mt-0.5" title={title}>
              {title}
            </h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onOpenDomain && (
              <button
                type="button"
                onClick={onOpenDomain}
                className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                title="Open module analysis"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Expand chart"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="h-[220px] w-full pt-3">
          {hasData ? (
            children
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
              <p className="text-xs font-medium text-slate-500 max-w-[240px]">{emptyText}</p>
              {emptyActionLabel && onEmptyAction && (
                <button
                  type="button"
                  onClick={onEmptyAction}
                  className="mt-3 px-3 py-1.5 rounded-lg bg-[#006D84] hover:bg-[#00586B] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  {emptyActionLabel}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="pt-2.5 mt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-600 font-mono tabular-nums">
          <span className="truncate">{metricSummary}</span>
          {onOpenDomain && (
            <button
              type="button"
              onClick={onOpenDomain}
              className="font-sans font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspect
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsExpanded(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <div className="text-xs text-slate-500 font-medium">
                  {domainLabel ? `${domainLabel} · ` : ''}{chartTypeLabel}
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{title}</h3>
                <p className="text-xs text-slate-600 font-mono tabular-nums mt-1">{metricSummary}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="h-[460px] w-full">
              {hasData ? (
                children
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <p className="text-sm font-medium text-slate-600">{emptyText}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

interface CoreDomainAnalyticsGalleryProps {
  activeDomain: CoreAnalysisDomainId;
  onChangeDomain: (domain: CoreAnalysisDomainId) => void;
  programMdRecords?: ProgramMdRecord[];
  agreementProcurementRecords?: AgreementProcurementRecord[];
  committedDemandRecords?: CommittedDemandRecord[];
  supplyPlanRecords?: SupplyPlanRecord[];
  procurementTeamRecords?: ProcurementTeamRecord[];
  installationWarrantyRecords?: InstallationWarrantyRecord[];
  receivingRecords?: ReceivingDataRecord[];
  positiveReceiving?: ReceivingDataRecord[];
  contractManagementRecords?: ContractManagementRecord[];
  hfListItems?: HealthFacilityRecord[];
  unifiedDataset: UnifiedAnalysisItem[];
  realQuarterlyTrendData: Array<{
    quarter: string;
    cumulativeValuation: number;
    cumulativeUnits: number;
    quarterlyValuation: number;
    quarterlyUnits: number;
    itemsCount: number;
  }>;
  plantDistributionMatrix: Array<{
    plant: string;
    plantName: string;
    totalUnits: number;
    totalValuation: number;
    rdfVal: number;
    rdfUnits: number;
    hpVal: number;
    hpUnits: number;
    unrestrictedUnits: number;
    blockedUnits: number;
    inspectionUnits: number;
    lineItems: number;
  }>;
  stockStats: {
    totalValuation: number;
    totalUnits: number;
    totalRecords: number;
    rdfValuation: number;
    hpValuation: number;
    readyRatio: number;
    agingUnits: number;
  };
  agingSummary: Array<{ name: string; count: number; units: number; valuation: number }>;
  onNavigateTab?: (tab: string) => void;
  onSelectSubTab?: (subTab: EpssSubTab) => void;
  renderMultipleStockDetailedTable: () => React.ReactNode;
}

export const CoreDomainAnalyticsGallery: React.FC<CoreDomainAnalyticsGalleryProps> = ({
  activeDomain,
  onChangeDomain,
  programMdRecords = [],
  agreementProcurementRecords = [],
  committedDemandRecords = [],
  supplyPlanRecords = [],
  procurementTeamRecords = [],
  installationWarrantyRecords = [],
  receivingRecords = [],
  positiveReceiving = [],
  contractManagementRecords = [],
  hfListItems = [],
  unifiedDataset,
  realQuarterlyTrendData,
  plantDistributionMatrix,
  stockStats,
  agingSummary,
  onNavigateTab,
  onSelectSubTab,
  renderMultipleStockDetailedTable
}) => {
  const [domainSearch, setDomainSearch] = useState('');
  const [procurementSubView, setProcurementSubView] = useState<'program' | 'agreements' | 'supply-plan' | 'committed' | 'contacts'>('program');
  const [contractSubView, setContractSubView] = useState<'contracts' | 'contacts'>('contracts');

  const navigateToModule = (target: Exclude<CoreAnalysisDomainId, 'overview'>) => {
    if (target === 'procurement') {
      onNavigateTab?.('procurement-management');
    } else if (target === 'installation') {
      onNavigateTab?.('installation-warranty');
    } else if (target === 'received') {
      onNavigateTab?.('inventory');
      onSelectSubTab?.('receiving-data');
    } else if (target === 'multiple-stock') {
      onNavigateTab?.('inventory');
      onSelectSubTab?.('multiple-stock');
    } else if (target === 'contract') {
      onNavigateTab?.('contract-management');
    }
  };

  // =========================================================================
  // 1. PROCUREMENT ANALYSIS COMPUTATIONS (REAL SYSTEM RECORDS ONLY)
  // =========================================================================
  const procurementAnalytics = useMemo(() => {
    const totalProgramValue = programMdRecords.reduce((s, r) => s + (Number(r.deliveryAmountEtb) || 0), 0);
    const totalProgramQty = programMdRecords.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
    const totalAgreementValue = agreementProcurementRecords.reduce((s, r) => s + (Number(r.totalContractValue ?? r.amount) || 0), 0);
    const totalCommittedQty = committedDemandRecords.reduce((s, r) => s + (Number(r.committedQty) || 0), 0);
    const totalCommittedDelivered = committedDemandRecords.reduce((s, r) => s + (Number(r.deliveredQty) || 0), 0);
    const totalSupplyDemand = supplyPlanRecords.reduce((s, r) => s + (Number(r.annualDemand) || 0), 0);
    const totalSupplyDelivered = supplyPlanRecords.reduce((s, r) => s + (Number(r.deliveredQuantity) || 0), 0);

    // Chart A: Committed vs Delivered Execution (Column + Line)
    const executionComparison = (committedDemandRecords.length > 0
      ? committedDemandRecords.map((r) => {
          const committed = Number(r.committedQty) || 0;
          const delivered = Number(r.deliveredQty) || 0;
          return {
            name: (r.itemDescription || r.materialCode || r.plant || 'Item').slice(0, 18),
            committed,
            delivered,
            ratePct: committed > 0 ? Math.round((delivered / committed) * 100) : 0
          };
        })
      : supplyPlanRecords.map((r) => {
          const committed = Number(r.committedQuantity || r.annualDemand) || 0;
          const delivered = Number(r.deliveredQuantity) || 0;
          return {
            name: (r.materialDescription || r.materialCode || 'Item').slice(0, 18),
            committed,
            delivered,
            ratePct: committed > 0 ? Math.round((delivered / committed) * 100) : 0
          };
        })
    )
      .sort((a, b) => b.committed - a.committed)
      .slice(0, 10);

    // Chart B: Status Breakdown (Horizontal Stacked / Proportional)
    const statusMap = new Map<string, { status: string; count: number; valueEtb: number }>();
    programMdRecords.forEach((r) => {
      const st = (r.currentStatus || 'Unspecified').trim();
      const prev = statusMap.get(st) || { status: st, count: 0, valueEtb: 0 };
      prev.count += 1;
      prev.valueEtb += Number(r.deliveryAmountEtb) || 0;
      statusMap.set(st, prev);
    });
    agreementProcurementRecords.forEach((r) => {
      const st = (r.fulfillmentStatus || 'Unspecified').trim();
      const prev = statusMap.get(st) || { status: st, count: 0, valueEtb: 0 };
      prev.count += 1;
      prev.valueEtb += Number(r.totalContractValue ?? r.amount) || 0;
      statusMap.set(st, prev);
    });
    committedDemandRecords.forEach((r) => {
      const st = (r.status || 'Pending').trim();
      const prev = statusMap.get(st) || { status: st, count: 0, valueEtb: 0 };
      prev.count += 1;
      prev.valueEtb += Number(r.deliveryAmount) || 0;
      statusMap.set(st, prev);
    });
    const statusBreakdown = Array.from(statusMap.values()).sort((a, b) => b.count - a.count).slice(0, 8);

    // Chart C: Supplier / Owner Allocation Share (Donut)
    const supplierMap = new Map<string, { name: string; value: number; count: number }>();
    programMdRecords.forEach((r) => {
      const sup = (r.supplier || r.deviceOwner || 'Unspecified Supplier').trim();
      const prev = supplierMap.get(sup) || { name: sup, value: 0, count: 0 };
      prev.value += Number(r.deliveryAmountEtb) || Number(r.quantity) || 0;
      prev.count += 1;
      supplierMap.set(sup, prev);
    });
    agreementProcurementRecords.forEach((r) => {
      const fac = (r.facilityName || 'Agreement Counterparty').trim();
      const prev = supplierMap.get(fac) || { name: fac, value: 0, count: 0 };
      prev.value += Number(r.totalContractValue ?? r.amount) || 0;
      prev.count += 1;
      supplierMap.set(fac, prev);
    });
    const supplierShare = Array.from(supplierMap.values())
      .filter((s) => s.value > 0 || s.count > 0)
      .sort((a, b) => b.value - a.value || b.count - a.count)
      .slice(0, 6);

    // Chart D: Yearly Procurement Trend (Area Chart)
    const yearMap = new Map<string, { year: string; programValue: number; agreementValue: number; itemsCount: number }>();
    programMdRecords.forEach((r) => {
      const yr = String(r.requestYear || '').trim() || 'Unspecified';
      const prev = yearMap.get(yr) || { year: yr, programValue: 0, agreementValue: 0, itemsCount: 0 };
      prev.programValue += Number(r.deliveryAmountEtb) || 0;
      prev.itemsCount += 1;
      yearMap.set(yr, prev);
    });
    agreementProcurementRecords.forEach((r) => {
      const yr = String(r.agreementYear || '').trim() || 'Unspecified';
      const prev = yearMap.get(yr) || { year: yr, programValue: 0, agreementValue: 0, itemsCount: 0 };
      prev.agreementValue += Number(r.totalContractValue ?? r.amount) || 0;
      prev.itemsCount += 1;
      yearMap.set(yr, prev);
    });
    const yearlyTrend = Array.from(yearMap.values()).sort((a, b) => a.year.localeCompare(b.year));

    const totalRecordCount =
      programMdRecords.length +
      agreementProcurementRecords.length +
      committedDemandRecords.length +
      supplyPlanRecords.length;

    return {
      totalRecordCount,
      totalValueEtb: totalProgramValue + totalAgreementValue,
      totalProgramQty,
      totalCommittedQty,
      totalCommittedDelivered,
      totalSupplyDemand,
      totalSupplyDelivered,
      executionComparison,
      statusBreakdown,
      supplierShare,
      yearlyTrend
    };
  }, [programMdRecords, agreementProcurementRecords, committedDemandRecords, supplyPlanRecords]);

  // =========================================================================
  // 2. INSTALLATION ANALYSIS COMPUTATIONS
  // =========================================================================
  const installationAnalytics = useMemo(() => {
    let totalPoQty = 0;
    let totalHfQty = 0;
    let totalInstalledQty = 0;
    let totalEquipmentValue = 0;
    let totalInstallCost = 0;
    let totalTrainingCost = 0;
    let totalTurnkeyCost = 0;
    let totalPayableLc = 0;

    const regionMap = new Map<string, { region: string; poQty: number; hfQty: number; installedQty: number; sites: number }>();
    const statusMap = new Map<string, { name: string; value: number; installedQty: number }>();
    const supplierMap = new Map<string, { supplier: string; poQty: number; hfQty: number; installedQty: number }>();

    installationWarrantyRecords.forEach((r) => {
      const poQ = Number(r.poQuantity) || 0;
      const hfQ = Number(r.hfQuantity) || 0;
      const instQ = Number(r.installedQuantity) || 0;

      totalPoQty += poQ;
      totalHfQty += hfQ;
      totalInstalledQty += instQ;
      totalEquipmentValue += Number(r.totalPrice) || 0;
      totalInstallCost += Number(r.installationCost) || 0;
      totalTrainingCost += Number(r.trainingCost) || 0;
      totalTurnkeyCost += Number(r.unitTurnkeyCost) || 0;
      totalPayableLc += Number(r.payableAmountLc) || 0;

      const reg = (r.region || '').trim();
      if (reg && reg.toLowerCase() !== 'unspecified region' && reg.toLowerCase() !== 'unassigned') {
        const prevReg = regionMap.get(reg) || { region: reg, poQty: 0, hfQty: 0, installedQty: 0, sites: 0 };
        prevReg.poQty += poQ;
        prevReg.hfQty += hfQ;
        prevReg.installedQty += instQ;
        prevReg.sites += 1;
        regionMap.set(reg, prevReg);
      }

      const st = (r.installationStatus || r.status || 'Pending').trim();
      const prevSt = statusMap.get(st) || { name: st, value: 0, installedQty: 0 };
      prevSt.value += 1;
      prevSt.installedQty += instQ;
      statusMap.set(st, prevSt);

      const sup = (r.manufacturerSupplierName || r.localAgentName || 'Unspecified Supplier').trim();
      const prevSup = supplierMap.get(sup) || { supplier: sup.slice(0, 18), poQty: 0, hfQty: 0, installedQty: 0 };
      prevSup.poQty += poQ;
      prevSup.hfQty += hfQ;
      prevSup.installedQty += instQ;
      supplierMap.set(sup, prevSup);
    });

    const regionalData = Array.from(regionMap.values())
      .sort((a, b) => b.installedQty - a.installedQty || b.poQty - a.poQty)
      .slice(0, 10);
    const statusDistribution = Array.from(statusMap.values()).sort((a, b) => b.value - a.value);
    const supplierComparison = Array.from(supplierMap.values())
      .sort((a, b) => b.poQty - a.poQty || b.installedQty - a.installedQty)
      .slice(0, 8);
    const costBreakdown = [
      { category: 'Equipment Price', amount: totalEquipmentValue },
      { category: 'Installation Cost', amount: totalInstallCost },
      { category: 'Training Cost', amount: totalTrainingCost },
      { category: 'Turnkey Cost', amount: totalTurnkeyCost },
      { category: 'Payable (LC)', amount: totalPayableLc }
    ].filter((c) => c.amount > 0);

    const completionRate = totalPoQty > 0 ? Math.round((totalInstalledQty / totalPoQty) * 100) : 0;

    return {
      totalRecords: installationWarrantyRecords.length,
      totalPoQty,
      totalHfQty,
      totalInstalledQty,
      completionRate,
      totalEquipmentValue,
      regionalData,
      statusDistribution,
      supplierComparison,
      costBreakdown
    };
  }, [installationWarrantyRecords]);

  // =========================================================================
  // 3. RECEIVED DATA ANALYSIS COMPUTATIONS
  // =========================================================================
  const receivedAnalytics = useMemo(() => {
    const sourceRecs = positiveReceiving.length > 0 ? positiveReceiving : receivingRecords;
    let totalValuation = 0;
    let totalUnits = 0;
    let rdfValue = 0;
    let hpValue = 0;
    let intake101Value = 0;
    let transfer641Value = 0;

    const periodMap = new Map<string, { period: string; valuation: number; units: number; lines: number }>();
    const plantMap = new Map<string, { plant: string; plantName: string; valuation: number; units: number }>();
    const itemMap = new Map<string, { name: string; value: number; units: number }>();

    sourceRecs.forEach((r) => {
      const amt = Math.abs(parseReceivingAmount(r.amtInLocCur) || 0);
      const qty = Math.abs(parseReceivingAmount(r.quantity) || parseReceivingAmount(r.qtyInUnitOfEntry) || 0);
      totalValuation += amt;
      totalUnits += qty;

      const isHp = Boolean((r.wbsElement || '').trim()) || (r.specialStock || '').trim().toUpperCase() === 'Q';
      if (isHp) hpValue += amt;
      else rdfValue += amt;

      const mv = String(r.movementType || '').trim();
      if (mv === '641') transfer641Value += amt;
      else intake101Value += amt;

      const parsedDate = parseExactPostingDate(r.postingDate || r.entryDate || r.documentDate, r);
      const periodKey = parsedDate
        ? `${parsedDate.year}-${String(parsedDate.month).padStart(2, '0')}`
        : 'Undated';
      const prevP = periodMap.get(periodKey) || { period: periodKey, valuation: 0, units: 0, lines: 0 };
      prevP.valuation += amt;
      prevP.units += qty;
      prevP.lines += 1;
      periodMap.set(periodKey, prevP);

      const pCode = normalizePlantCode(r.plant || 'UNKN');
      const prevPl = plantMap.get(pCode) || {
        plant: pCode,
        plantName: EPSS_PLANT_NAMES[pCode] || r.plant || pCode,
        valuation: 0,
        units: 0
      };
      prevPl.valuation += amt;
      prevPl.units += qty;
      plantMap.set(pCode, prevPl);

      const itemName = (r.materialDescription || r.material || 'Unspecified Item').trim().slice(0, 24);
      const prevIt = itemMap.get(itemName) || { name: itemName, value: 0, units: 0 };
      prevIt.value += amt;
      prevIt.units += qty;
      itemMap.set(itemName, prevIt);
    });

    const timelineData = Array.from(periodMap.values())
      .filter((p) => p.period !== 'Undated')
      .sort((a, b) => a.period.localeCompare(b.period));
    const plantData = Array.from(plantMap.values()).sort((a, b) => b.valuation - a.valuation).slice(0, 10);
    const topItemsShare = Array.from(itemMap.values()).sort((a, b) => b.value - a.value).slice(0, 6);
    const movementStreamSplit = [
      {
        category: 'Fund Stream Split',
        primaryLabel: 'RDF',
        primaryVal: rdfValue,
        secondaryLabel: 'HP',
        secondaryVal: hpValue
      },
      {
        category: 'Movement Type Split',
        primaryLabel: 'GR Intake (101)',
        primaryVal: intake101Value,
        secondaryLabel: 'Plant Transfer (641)',
        secondaryVal: transfer641Value
      }
    ].filter((row) => row.primaryVal > 0 || row.secondaryVal > 0);

    return {
      totalRecords: sourceRecs.length,
      totalValuation,
      totalUnits,
      timelineData,
      plantData,
      topItemsShare,
      movementStreamSplit,
      sourceRecs
    };
  }, [positiveReceiving, receivingRecords]);

  // =========================================================================
  // 4. MULTIPLE STOCK GALLERY DATA
  // =========================================================================
  const multipleStockCharts = useMemo(() => {
    const topHubs = plantDistributionMatrix.slice(0, 10).map((h) => ({
      plant: h.plant,
      unrestricted: h.unrestrictedUnits,
      blocked: h.blockedUnits,
      inspection: h.inspectionUnits,
      totalValuation: h.totalValuation
    }));

    const fundSplit = [
      { name: 'RDF Valuation', value: stockStats.rdfValuation },
      { name: 'HP Valuation', value: stockStats.hpValuation }
    ].filter((d) => d.value > 0);

    return { topHubs, fundSplit };
  }, [plantDistributionMatrix, stockStats]);

  // =========================================================================
  // 5. CONTRACT & CONTACT MANAGEMENT COMPUTATIONS
  // =========================================================================
  const contractAnalytics = useMemo(() => {
    let totalContractValue = 0;
    let totalQty = 0;
    const stageMap = new Map<string, { stage: string; count: number; value: number }>();
    const paymentMap = new Map<string, { name: string; value: number; count: number }>();
    const supplierMap = new Map<string, { supplier: string; totalValue: number; qty: number; count: number }>();

    CONTRACT_TRACKING_STATUSES.forEach((st) => {
      stageMap.set(st, { stage: st, count: 0, value: 0 });
    });

    contractManagementRecords.forEach((r) => {
      const val = Number(r.totalPrice) || (Number(r.quantity) || 0) * (Number(r.unitPrice) || 0);
      const q = Number(r.quantity) || 0;
      totalContractValue += val;
      totalQty += q;

      const st = (r.status || 'Under Production').trim();
      const prevStage = stageMap.get(st) || { stage: st, count: 0, value: 0 };
      prevStage.count += 1;
      prevStage.value += val;
      stageMap.set(st, prevStage);

      const pay = (r.paymentStatus || 'Unspecified').trim();
      const prevPay = paymentMap.get(pay) || { name: pay, value: val, count: 0 };
      prevPay.value += val;
      prevPay.count += 1;
      paymentMap.set(pay, prevPay);

      const sup = (r.supplier || 'Unspecified Supplier').trim();
      const prevSup = supplierMap.get(sup) || { supplier: sup.slice(0, 20), totalValue: 0, qty: 0, count: 0 };
      prevSup.totalValue += val;
      prevSup.qty += q;
      prevSup.count += 1;
      supplierMap.set(sup, prevSup);
    });

    const pipelineStages = Array.from(stageMap.values()).filter((s) => s.count > 0 || contractManagementRecords.length > 0);
    const paymentDistribution = Array.from(paymentMap.values()).sort((a, b) => b.count - a.count);
    const topSuppliers = Array.from(supplierMap.values()).sort((a, b) => b.totalValue - a.totalValue || b.count - a.count).slice(0, 8);

    // Unified directory of Suppliers, Local Agents, Facility & Procurement Team contacts across real records
    const contactsDirectory: Array<{
      id: string;
      name: string;
      organization: string;
      role: string;
      phoneOrRef: string;
      sourceModule: string;
    }> = [];

    installationWarrantyRecords.forEach((r) => {
      if (r.localAgentName || r.localAgentRepresentativePositionPhone) {
        contactsDirectory.push({
          id: `inst-agent-${r.id}`,
          name: r.localAgentName || r.manufacturerSupplierName || 'Local Agent',
          organization: r.manufacturerSupplierName || 'Supplier / Agent',
          role: 'Local Agent Representative',
          phoneOrRef: r.localAgentRepresentativePositionPhone || r.po || '—',
          sourceModule: 'Installation'
        });
      }
      if (r.healthFacilityName && r.healthFacilityRepresentativePhone) {
        contactsDirectory.push({
          id: `inst-hf-${r.id}`,
          name: r.healthFacilityName,
          organization: r.region || 'Health Facility',
          role: 'Facility Focal Person',
          phoneOrRef: r.healthFacilityRepresentativePhone,
          sourceModule: 'Installation'
        });
      }
    });

    contractManagementRecords.forEach((r) => {
      if (r.supplier) {
        contactsDirectory.push({
          id: `ctr-sup-${r.id}`,
          name: r.supplier,
          organization: `PO: ${r.po || '—'}`,
          role: `Contract Status: ${r.status || 'Active'}`,
          phoneOrRef: r.lcOpening || r.paymentStatus || '—',
          sourceModule: 'Contract'
        });
      }
    });

    procurementTeamRecords.forEach((r) => {
      contactsDirectory.push({
        id: `proc-team-${r.id}`,
        name: r.authorizedPersonName || r.sentBy || r.recipientTeam,
        organization: r.recipientTeam || 'Procurement Team',
        role: r.authorizedPersonRole || r.status || 'Procurement Officer',
        phoneOrRef: r.referenceNo || r.dispatchDate || '—',
        sourceModule: 'Procurement'
      });
    });

    hfListItems.slice(0, 50).forEach((hf) => {
      if (hf.customerDescription || hf.customer) {
        contactsDirectory.push({
          id: `hf-dir-${hf.id}`,
          name: hf.customerDescription || hf.customer || 'Health Facility',
          organization: [hf.region, hf.zoneDescription].filter(Boolean).join(' · ') || 'Health Facility Directory',
          role: hf.facilityType || hf.ownershipDescription || 'Health Facility',
          phoneOrRef: hf.customer || hf.deliveringPlant || '—',
          sourceModule: 'HF Directory'
        });
      }
    });

    return {
      totalRecords: contractManagementRecords.length,
      totalContractValue,
      totalQty,
      pipelineStages,
      paymentDistribution,
      topSuppliers,
      contactsDirectory
    };
  }, [contractManagementRecords, installationWarrantyRecords, procurementTeamRecords, hfListItems]);

  const domainTabs: Array<{
    id: CoreAnalysisDomainId;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: 'All Core Analysis', count: 5, icon: LayoutGrid },
    { id: 'procurement', label: 'Procurement Analysis', count: procurementAnalytics.totalRecordCount, icon: ShoppingBag },
    { id: 'installation', label: 'Installation', count: installationAnalytics.totalRecords, icon: Wrench },
    { id: 'received', label: 'Received Data', count: receivedAnalytics.totalRecords, icon: PackageCheck },
    { id: 'multiple-stock', label: 'Multiple Stock', count: stockStats.totalRecords, icon: Boxes },
    { id: 'contract', label: 'Contract Management', count: contractAnalytics.totalRecords, icon: FileText }
  ];

  const handleExportActiveDomainCSV = () => {
    const today = new Date().toISOString().split('T')[0];
    if (activeDomain === 'procurement') {
      const rows = programMdRecords.map((r, i) => ({
        '#': i + 1,
        'SAP PO': r.sapPo,
        'Item Description': r.itemDescription,
        'Quantity': r.quantity,
        'Delivery Amount (ETB)': r.deliveryAmountEtb,
        'Supplier': r.supplier,
        'Device Owner': r.deviceOwner,
        'Current Status': r.currentStatus,
        'Request Year': r.requestYear
      }));
      downloadCSV(`EPSS_Procurement_Analysis_${today}.csv`, rows);
    } else if (activeDomain === 'installation') {
      const rows = installationWarrantyRecords.map((r, i) => ({
        '#': i + 1,
        'PO': r.po,
        'Material Code': r.materialCode,
        'Material Description': r.materialDescription,
        'Region': r.region,
        'Health Facility': r.healthFacilityName,
        'Installation Status': r.installationStatus,
        'PO Qty': r.poQuantity ?? 0,
        'HF Qty': r.hfQuantity ?? 0,
        'Installed Qty': r.installedQuantity ?? 0,
        'Total Price': r.totalPrice ?? 0
      }));
      downloadCSV(`EPSS_Installation_Analysis_${today}.csv`, rows);
    } else if (activeDomain === 'received') {
      const rows = receivedAnalytics.sourceRecs.map((r, i) => ({
        '#': i + 1,
        'Posting Date': r.postingDate || r.entryDate || r.documentDate,
        'Plant': r.plant,
        'Movement Type': r.movementType,
        'Material': r.material,
        'Material Description': r.materialDescription,
        'Quantity': r.quantity,
        'Amount (ETB)': r.amtInLocCur
      }));
      downloadCSV(`EPSS_Received_Data_Analysis_${today}.csv`, rows);
    } else if (activeDomain === 'contract') {
      const rows = contractManagementRecords.map((r, i) => ({
        '#': i + 1,
        'PO': r.po,
        'Material Code': r.materialCode,
        'Material Description': r.materialDescription,
        'Supplier': r.supplier,
        'Quantity': r.quantity ?? 0,
        'Total Price': r.totalPrice ?? 0,
        'Payment Status': r.paymentStatus,
        'LC Opening': r.lcOpening,
        'Status': r.status
      }));
      downloadCSV(`EPSS_Contract_Management_Analysis_${today}.csv`, rows);
    } else {
      const rows = unifiedDataset.map((item, idx) => ({
        '#': idx + 1,
        'Material Code': item.material,
        'Material Description': item.materialDescription,
        'Plant Hub': item.plant,
        'Stock Units': item.qty,
        'Total Valuation (ETB)': item.totalAmount,
        'Fund Stream': item.stream,
        'Operational Status': item.operationalStatus
      }));
      downloadCSV(`EPSS_Multiple_Stock_Analysis_${today}.csv`, rows);
    }
  };

  return (
    <div className="space-y-6 bg-[#F8FAFC] p-4 sm:p-6 rounded-2xl border border-slate-200 text-slate-900">
      {/* Executive Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 font-medium flex items-center gap-2">
            <span>Executive Intelligence</span>
            <span aria-hidden="true">·</span>
            <span>5 Core Operational Domains</span>
            <span aria-hidden="true">·</span>
            <span>Live System Data</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Medical Device Core Analysis Workspace
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={domainSearch}
              onChange={(e) => setDomainSearch(e.target.value)}
              placeholder="Filter records, suppliers, POs..."
              className="pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 w-56"
            />
          </div>
          <button
            type="button"
            onClick={handleExportActiveDomainCSV}
            className="px-3.5 py-2 rounded-lg bg-[#006D84] hover:bg-[#00586B] text-white text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Single-Line Domain Switcher */}
      <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto">
        {domainTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeDomain === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeDomain(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#006D84]' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
              <span className="font-mono tabular-nums text-[11px] text-slate-400">
                {tab.id === 'overview' ? '' : formatNumber(tab.count)}
              </span>
            </button>
          );
        })}
      </div>

      {/* 5-Column Core KPI Strip (Flat Hairline Grid, Zero Nested Card Clutter) */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <button
          type="button"
          onClick={() => onChangeDomain('procurement')}
          className={`p-4 text-left transition-colors cursor-pointer hover:bg-slate-50/80 ${activeDomain === 'procurement' ? 'bg-blue-50/40' : ''}`}
        >
          <div className="text-xs font-medium text-slate-500">Procurement Analysis</div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
            {formatCurrency(procurementAnalytics.totalValueEtb)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
            {formatNumber(procurementAnalytics.totalRecordCount)} records · {formatNumber(procurementAnalytics.totalCommittedDelivered)} deliv
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeDomain('installation')}
          className={`p-4 text-left transition-colors cursor-pointer hover:bg-slate-50/80 ${activeDomain === 'installation' ? 'bg-blue-50/40' : ''}`}
        >
          <div className="text-xs font-medium text-slate-500">Installation &amp; Warranty</div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
            {formatNumber(installationAnalytics.totalInstalledQty)} / {formatNumber(installationAnalytics.totalPoQty)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
            {installationAnalytics.completionRate}% installed · {formatNumber(installationAnalytics.totalRecords)} sites
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeDomain('received')}
          className={`p-4 text-left transition-colors cursor-pointer hover:bg-slate-50/80 ${activeDomain === 'received' ? 'bg-blue-50/40' : ''}`}
        >
          <div className="text-xs font-medium text-slate-500">Received Data</div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
            {formatCurrency(receivedAnalytics.totalValuation)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
            {formatNumber(receivedAnalytics.totalUnits)} units · {formatNumber(receivedAnalytics.totalRecords)} receipts
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeDomain('multiple-stock')}
          className={`p-4 text-left transition-colors cursor-pointer hover:bg-slate-50/80 ${activeDomain === 'multiple-stock' ? 'bg-blue-50/40' : ''}`}
        >
          <div className="text-xs font-medium text-slate-500">Multiple Stock</div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
            {formatCurrency(stockStats.totalValuation)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
            {formatNumber(stockStats.totalUnits)} units · {stockStats.readyRatio}% ready
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeDomain('contract')}
          className={`p-4 text-left transition-colors cursor-pointer hover:bg-slate-50/80 ${activeDomain === 'contract' ? 'bg-blue-50/40' : ''}`}
        >
          <div className="text-xs font-medium text-slate-500">Contract Management</div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
            {formatCurrency(contractAnalytics.totalContractValue)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
            {formatNumber(contractAnalytics.totalRecords)} contracts · {formatNumber(contractAnalytics.contactsDirectory.length)} contacts
          </div>
        </button>
      </div>

      {/* =====================================================================
          VIEW 1: OVERVIEW — ALL 5 CORE MODULES CHART GALLERY GRID
         ===================================================================== */}
      {activeDomain === 'overview' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Unified Multi-Domain Chart Gallery
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              10 analytical views across 5 core domains
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {/* 1. Line Chart — Multiple Stock Accumulation */}
            <ChartGalleryCard
              domainLabel="Multiple Stock"
              chartTypeLabel="Line chart"
              title="Cumulative Stock Valuation & Units"
              metricSummary={`${formatCurrency(stockStats.totalValuation)} · ${formatNumber(stockStats.totalUnits)} units`}
              hasData={realQuarterlyTrendData.length > 0}
              emptyText="Upload timestamped Multiple Stock or Receiving records to plot cumulative intake."
              emptyActionLabel="Open Multiple Stock"
              onEmptyAction={() => navigateToModule('multiple-stock')}
              onOpenDomain={() => onChangeDomain('multiple-stock')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={realQuarterlyTrendData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="quarter" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}M`} />
                  <Tooltip formatter={(val: any, name: any) => [name.includes('Val') ? formatCurrency(Number(val)) : formatNumber(Number(val)), name]} />
                  <Line type="monotone" dataKey="cumulativeValuation" name="Cumulative Valuation" stroke="#4F7DF3" strokeWidth={2.5} dot={{ r: 3, fill: '#4F7DF3' }} />
                  <Line type="monotone" dataKey="quarterlyValuation" name="Quarterly Valuation" stroke="#A78BFA" strokeWidth={2} dot={{ r: 2.5, fill: '#A78BFA' }} />
                </LineChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            {/* 2. Column + Line — Procurement Execution */}
            <ChartGalleryCard
              domainLabel="Procurement"
              chartTypeLabel="Column + line"
              title="Committed vs. Delivered Execution"
              metricSummary={`${formatNumber(procurementAnalytics.totalCommittedDelivered)} delivered of ${formatNumber(procurementAnalytics.totalCommittedQty || procurementAnalytics.totalSupplyDemand)}`}
              hasData={procurementAnalytics.executionComparison.length > 0}
              emptyText="No Committed Demand or Supply Plan records uploaded yet."
              emptyActionLabel="Open Procurement"
              onEmptyAction={() => navigateToModule('procurement')}
              onOpenDomain={() => onChangeDomain('procurement')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={procurementAnalytics.executionComparison} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis yAxisId="qty" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="pct" orientation="right" tick={{ fontSize: 10, fill: '#4F7DF3' }} axisLine={false} tickLine={false} domain={[0, 100]} unit="%" />
                  <Tooltip />
                  <Bar yAxisId="qty" dataKey="committed" name="Committed Qty" fill="#93C5FD" radius={[3, 3, 0, 0]} />
                  <Bar yAxisId="qty" dataKey="delivered" name="Delivered Qty" fill="#4F7DF3" radius={[3, 3, 0, 0]} />
                  <Line yAxisId="pct" type="monotone" dataKey="ratePct" name="Fulfillment %" stroke="#0E7490" strokeWidth={2} dot={{ r: 2.5 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            {/* 3. Line + Area — Received Data Intake */}
            <ChartGalleryCard
              domainLabel="Received Data"
              chartTypeLabel="Line + area"
              title="Monthly Receiving Intake Trend"
              metricSummary={`${formatCurrency(receivedAnalytics.totalValuation)} · ${formatNumber(receivedAnalytics.totalUnits)} units`}
              hasData={receivedAnalytics.timelineData.length > 0}
              emptyText="Upload Receiving Data records to analyze monthly inbound intake."
              emptyActionLabel="Open Received Data"
              onEmptyAction={() => navigateToModule('received')}
              onOpenDomain={() => onChangeDomain('received')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={receivedAnalytics.timelineData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="recvAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#60A5FA" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#60A5FA" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(1)}M`} />
                  <Tooltip formatter={(val: any) => [formatCurrency(Number(val)), 'Received Value']} />
                  <Area type="monotone" dataKey="valuation" name="Received Valuation" stroke="#4F7DF3" strokeWidth={2} fill="url(#recvAreaGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            {/* 4. Horizontal Bar Chart — Installation by Region */}
            <ChartGalleryCard
              domainLabel="Installation"
              chartTypeLabel="Bar chart"
              title="Regional Installed vs. PO Quantity"
              metricSummary={`${formatNumber(installationAnalytics.totalInstalledQty)} installed · ${installationAnalytics.completionRate}% rate`}
              hasData={installationAnalytics.regionalData.length > 0}
              emptyText="No Installation & Warranty records uploaded yet."
              emptyActionLabel="Open Installation"
              onEmptyAction={() => navigateToModule('installation')}
              onOpenDomain={() => onChangeDomain('installation')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={installationAnalytics.regionalData} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis type="category" dataKey="region" width={85} tick={{ fontSize: 10, fill: '#334155' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="poQty" name="PO Qty" fill="#93C5FD" radius={[0, 3, 3, 0]} barSize={10} />
                  <Bar dataKey="installedQty" name="Installed Qty" fill="#4F7DF3" radius={[0, 3, 3, 0]} barSize={10} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            {/* 5. Horizontal Stacked Bar — Contract Pipeline */}
            <ChartGalleryCard
              domainLabel="Contract Management"
              chartTypeLabel="Bar chart (stacked)"
              title="Contract Tracking Pipeline Stages"
              metricSummary={`${formatNumber(contractAnalytics.totalRecords)} contracts · ${formatCurrency(contractAnalytics.totalContractValue)}`}
              hasData={contractManagementRecords.length > 0}
              emptyText="No Contract Management shipment or pipeline records uploaded yet."
              emptyActionLabel="Open Contract Mgmt"
              onEmptyAction={() => navigateToModule('contract')}
              onOpenDomain={() => onChangeDomain('contract')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={contractAnalytics.pipelineStages.filter((s) => s.count > 0)}
                  layout="vertical"
                  margin={{ top: 4, right: 14, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis type="category" dataKey="stage" width={115} tick={{ fontSize: 9, fill: '#334155' }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val: any, name: any) => [name === 'Value (ETB)' ? formatCurrency(Number(val)) : formatNumber(Number(val)), name]} />
                  <Bar dataKey="count" name="Contracts" fill="#4F7DF3" radius={[0, 3, 3, 0]} barSize={12} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            {/* 6. Grouped Column — Multiple Stock Hub Composition */}
            <ChartGalleryCard
              domainLabel="Multiple Stock"
              chartTypeLabel="Column chart (grouped)"
              title="Plant Hub Stock Status Comparison"
              metricSummary={`${plantDistributionMatrix.length} hubs · ${formatNumber(stockStats.totalUnits)} units`}
              hasData={multipleStockCharts.topHubs.length > 0}
              emptyText="Upload Multiple Stock data to compare hub unrestricted, blocked, and inspection units."
              emptyActionLabel="Open Multiple Stock"
              onEmptyAction={() => navigateToModule('multiple-stock')}
              onOpenDomain={() => onChangeDomain('multiple-stock')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={multipleStockCharts.topHubs} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="plant" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="unrestricted" name="Unrestricted" fill="#4F7DF3" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="inspection" name="Inspection" fill="#60A5FA" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="blocked" name="Blocked" fill="#F472B6" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            {/* 7. Donut Chart — Fund Stream & Capital Share */}
            <ChartGalleryCard
              domainLabel="Multiple Stock"
              chartTypeLabel="Donut chart"
              title="RDF vs. HP Capital Allocation"
              metricSummary={`RDF ${formatCurrency(stockStats.rdfValuation)} · HP ${formatCurrency(stockStats.hpValuation)}`}
              hasData={multipleStockCharts.fundSplit.length > 0}
              emptyText="No Multiple Stock valuation breakdown available yet."
              emptyActionLabel="Open Multiple Stock"
              onEmptyAction={() => navigateToModule('multiple-stock')}
              onOpenDomain={() => onChangeDomain('multiple-stock')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={multipleStockCharts.fundSplit}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={2}
                  >
                    {multipleStockCharts.fundSplit.map((_, idx) => (
                      <Cell key={`ms-donut-${idx}`} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            {/* 8. Column Chart — Received Data by Plant */}
            <ChartGalleryCard
              domainLabel="Received Data"
              chartTypeLabel="Column chart"
              title="Receiving Valuation by Plant Hub"
              metricSummary={`${receivedAnalytics.plantData.length} receiving hubs · ${formatNumber(receivedAnalytics.totalRecords)} lines`}
              hasData={receivedAnalytics.plantData.length > 0}
              emptyText="No Receiving Data records uploaded yet."
              emptyActionLabel="Open Received Data"
              onEmptyAction={() => navigateToModule('received')}
              onOpenDomain={() => onChangeDomain('received')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={receivedAnalytics.plantData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="plant" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}M`} />
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Bar dataKey="valuation" name="Received Valuation" fill="#4F7DF3" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            {/* 9. Pie Chart — Procurement Supplier / Contract Share */}
            <ChartGalleryCard
              domainLabel="Procurement & Contracts"
              chartTypeLabel="Pie chart"
              title="Top Suppliers & Counterparties by Value"
              metricSummary={`${contractAnalytics.topSuppliers.length + procurementAnalytics.supplierShare.length} active suppliers`}
              hasData={contractAnalytics.topSuppliers.length > 0 || procurementAnalytics.supplierShare.length > 0}
              emptyText="Upload Procurement or Contract records to analyze supplier distribution."
              emptyActionLabel="Open Contract Mgmt"
              onEmptyAction={() => navigateToModule('contract')}
              onOpenDomain={() => onChangeDomain(contractAnalytics.topSuppliers.length > 0 ? 'contract' : 'procurement')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      contractAnalytics.topSuppliers.length > 0
                        ? contractAnalytics.topSuppliers.map((s) => ({ name: s.supplier, value: s.totalValue || s.count }))
                        : procurementAnalytics.supplierShare
                    }
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={76}
                  >
                    {(contractAnalytics.topSuppliers.length > 0
                      ? contractAnalytics.topSuppliers
                      : procurementAnalytics.supplierShare
                    ).map((_, idx) => (
                      <Cell key={`sup-pie-${idx}`} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartGalleryCard>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 2: PROCUREMENT ANALYSIS
         ===================================================================== */}
      {activeDomain === 'procurement' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Procurement Analysis</h2>
              <p className="text-xs text-slate-500">
                Program MD requests, agreement commitments, supply plan fulfillment, and procurement counterparties
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateToModule('procurement')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Open Procurement Module</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ChartGalleryCard
              domainLabel="Procurement"
              chartTypeLabel="Column + line"
              title="Committed Demand vs. Delivered Quantity"
              metricSummary={`${formatNumber(procurementAnalytics.totalCommittedDelivered)} delivered / ${formatNumber(procurementAnalytics.totalCommittedQty || procurementAnalytics.totalSupplyDemand)} committed`}
              hasData={procurementAnalytics.executionComparison.length > 0}
              emptyText="No Committed Demand or Supply Plan records loaded."
              emptyActionLabel="Upload in Procurement"
              onEmptyAction={() => navigateToModule('procurement')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={procurementAnalytics.executionComparison} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis yAxisId="qty" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="pct" orientation="right" tick={{ fontSize: 10, fill: '#4F7DF3' }} axisLine={false} tickLine={false} domain={[0, 100]} unit="%" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar yAxisId="qty" dataKey="committed" name="Committed Qty" fill="#93C5FD" radius={[3, 3, 0, 0]} />
                  <Bar yAxisId="qty" dataKey="delivered" name="Delivered Qty" fill="#4F7DF3" radius={[3, 3, 0, 0]} />
                  <Line yAxisId="pct" type="monotone" dataKey="ratePct" name="Fulfillment %" stroke="#0E7490" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Procurement"
              chartTypeLabel="Bar chart (proportional)"
              title="Procurement & Agreement Status Breakdown"
              metricSummary={`${procurementAnalytics.statusBreakdown.length} active status buckets · ${formatNumber(procurementAnalytics.totalRecordCount)} total rows`}
              hasData={procurementAnalytics.statusBreakdown.length > 0}
              emptyText="No Program MD or Agreement records uploaded yet."
              emptyActionLabel="Upload in Procurement"
              onEmptyAction={() => navigateToModule('procurement')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={procurementAnalytics.statusBreakdown} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis type="category" dataKey="status" width={110} tick={{ fontSize: 10, fill: '#334155' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Records" fill="#8B5CF6" radius={[0, 3, 3, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Procurement"
              chartTypeLabel="Donut chart"
              title="Top Suppliers & Agreement Counterparties"
              metricSummary={`${procurementAnalytics.supplierShare.length} top counterparties shown`}
              hasData={procurementAnalytics.supplierShare.length > 0}
              emptyText="No supplier or counterparty valuation records found."
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={procurementAnalytics.supplierShare}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={2}
                  >
                    {procurementAnalytics.supplierShare.map((_, idx) => (
                      <Cell key={`proc-sup-${idx}`} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Procurement"
              chartTypeLabel="Area chart (stacked)"
              title="Procurement & Agreement Value by Year"
              metricSummary={`${formatCurrency(procurementAnalytics.totalValueEtb)} cumulative value`}
              hasData={procurementAnalytics.yearlyTrend.length > 0}
              emptyText="No yearly request or agreement dates available."
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={procurementAnalytics.yearlyTrend} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(1)}M`} />
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area type="monotone" dataKey="programValue" stackId="1" name="Program MD (ETB)" stroke="#4F7DF3" fill="#93C5FD" fillOpacity={0.75} />
                  <Area type="monotone" dataKey="agreementValue" stackId="1" name="Agreement Value (ETB)" stroke="#8B5CF6" fill="#C4B5FD" fillOpacity={0.75} />
                </AreaChart>
              </ResponsiveContainer>
            </ChartGalleryCard>
          </div>

          {/* Procurement Records Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                {[
                  { id: 'program', label: `Program MD (${programMdRecords.length})` },
                  { id: 'agreements', label: `Agreements (${agreementProcurementRecords.length})` },
                  { id: 'supply-plan', label: `Supply Plan (${supplyPlanRecords.length})` },
                  { id: 'committed', label: `Committed (${committedDemandRecords.length})` },
                  { id: 'contacts', label: `Team Contacts (${procurementTeamRecords.length})` }
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setProcurementSubView(sub.id as any)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      procurementSubView === sub.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              {procurementSubView === 'program' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">SAP PO</th>
                      <th className="py-2.5 px-3">Item Description</th>
                      <th className="py-2.5 px-3">Supplier</th>
                      <th className="py-2.5 px-3">Owner</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3 text-right">Amount (ETB)</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {programMdRecords
                      .filter((r) => !domainSearch || `${r.sapPo} ${r.itemDescription} ${r.supplier}`.toLowerCase().includes(domainSearch.toLowerCase()))
                      .slice(0, 60)
                      .map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono text-slate-700">{r.sapPo || '—'}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">{r.itemDescription}</td>
                          <td className="py-2.5 px-3 text-slate-600">{r.supplier || '—'}</td>
                          <td className="py-2.5 px-3 text-slate-600">{r.deviceOwner || '—'}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(r.quantity)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">{formatCurrency(r.deliveryAmountEtb)}</td>
                          <td className="py-2.5 px-3 text-slate-700">{r.currentStatus || '—'}</td>
                        </tr>
                      ))}
                    {programMdRecords.length === 0 && (
                      <tr><td colSpan={7} className="py-8 text-center text-slate-400">No Program MD records uploaded yet.</td></tr>
                    )}
                  </tbody>
                </table>
              )}

              {procurementSubView === 'agreements' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">Year</th>
                      <th className="py-2.5 px-3">Facility Name</th>
                      <th className="py-2.5 px-3">Execution Date</th>
                      <th className="py-2.5 px-3">Delivery Date</th>
                      <th className="py-2.5 px-3 text-right">Contract Value</th>
                      <th className="py-2.5 px-3">Fulfillment Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {agreementProcurementRecords
                      .filter((r) => !domainSearch || `${r.facilityName} ${r.agreementYear} ${r.fulfillmentStatus}`.toLowerCase().includes(domainSearch.toLowerCase()))
                      .slice(0, 60)
                      .map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono">{r.agreementYear || '—'}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">{r.facilityName || '—'}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">{r.executionDate || '—'}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">{r.deliveryDate || '—'}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">{formatCurrency(Number(r.totalContractValue ?? r.amount) || 0)}</td>
                          <td className="py-2.5 px-3 text-slate-700">{r.fulfillmentStatus || '—'}</td>
                        </tr>
                      ))}
                    {agreementProcurementRecords.length === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-slate-400">No Framework Agreement records uploaded yet.</td></tr>
                    )}
                  </tbody>
                </table>
              )}

              {procurementSubView === 'supply-plan' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">Material Code</th>
                      <th className="py-2.5 px-3">Description</th>
                      <th className="py-2.5 px-3 text-right">Annual Demand</th>
                      <th className="py-2.5 px-3 text-right">SOH</th>
                      <th className="py-2.5 px-3 text-right">Delivered</th>
                      <th className="py-2.5 px-3 text-right">Unmet</th>
                      <th className="py-2.5 px-3">Contract Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {supplyPlanRecords
                      .filter((r) => !domainSearch || `${r.materialCode} ${r.materialDescription}`.toLowerCase().includes(domainSearch.toLowerCase()))
                      .slice(0, 60)
                      .map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono">{r.materialCode || '—'}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">{r.materialDescription}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(r.annualDemand)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(r.stockOnHand)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(r.deliveredQuantity)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600">{formatNumber(r.unmetDemand)}</td>
                          <td className="py-2.5 px-3 text-slate-700">{r.contractStatus || r.tenderStatus || '—'}</td>
                        </tr>
                      ))}
                    {supplyPlanRecords.length === 0 && (
                      <tr><td colSpan={7} className="py-8 text-center text-slate-400">No Supply Plan records uploaded yet.</td></tr>
                    )}
                  </tbody>
                </table>
              )}

              {procurementSubView === 'committed' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">Plant</th>
                      <th className="py-2.5 px-3">Material Code</th>
                      <th className="py-2.5 px-3">Item Description</th>
                      <th className="py-2.5 px-3 text-right">Committed</th>
                      <th className="py-2.5 px-3 text-right">Delivered</th>
                      <th className="py-2.5 px-3 text-right">Remaining</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {committedDemandRecords
                      .filter((r) => !domainSearch || `${r.plant} ${r.materialCode} ${r.itemDescription}`.toLowerCase().includes(domainSearch.toLowerCase()))
                      .slice(0, 60)
                      .map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono">{r.plant || '—'}</td>
                          <td className="py-2.5 px-3 font-mono">{r.materialCode || '—'}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">{r.itemDescription}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(r.committedQty)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(r.deliveredQty)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(r.remainQty)}</td>
                          <td className="py-2.5 px-3 text-slate-700">{r.status || '—'}</td>
                        </tr>
                      ))}
                    {committedDemandRecords.length === 0 && (
                      <tr><td colSpan={7} className="py-8 text-center text-slate-400">No Committed Demand records uploaded yet.</td></tr>
                    )}
                  </tbody>
                </table>
              )}

              {procurementSubView === 'contacts' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">Reference</th>
                      <th className="py-2.5 px-3">Recipient Team</th>
                      <th className="py-2.5 px-3">Authorized Person</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Dispatch Date</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {procurementTeamRecords.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono">{r.referenceNo}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{r.recipientTeam}</td>
                        <td className="py-2.5 px-3 text-slate-700">{r.authorizedPersonName || r.sentBy || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-600">{r.authorizedPersonRole || '—'}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{r.dispatchDate || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700">{r.status}</td>
                      </tr>
                    ))}
                    {procurementTeamRecords.length === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-slate-400">No Procurement Team dispatches recorded yet.</td></tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 3: INSTALLATION ANALYSIS
         ===================================================================== */}
      {activeDomain === 'installation' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Installation &amp; Commissioning Analysis</h2>
              <p className="text-xs text-slate-500">
                Regional rollout coverage, installation status, equipment quantities, and commissioning costs
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateToModule('installation')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Open Installation Module</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ChartGalleryCard
              domainLabel="Installation"
              chartTypeLabel="Bar chart"
              title="Installations by Region (PO vs. Installed)"
              metricSummary={`${formatNumber(installationAnalytics.totalInstalledQty)} installed of ${formatNumber(installationAnalytics.totalPoQty)} PO units`}
              hasData={installationAnalytics.regionalData.length > 0}
              emptyText="No Installation records uploaded yet."
              emptyActionLabel="Upload Installation Data"
              onEmptyAction={() => navigateToModule('installation')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={installationAnalytics.regionalData} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis type="category" dataKey="region" width={95} tick={{ fontSize: 10, fill: '#334155' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="poQty" name="PO Qty" fill="#93C5FD" radius={[0, 3, 3, 0]} />
                  <Bar dataKey="installedQty" name="Installed Qty" fill="#4F7DF3" radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Installation"
              chartTypeLabel="Donut chart"
              title="Installation Status Distribution"
              metricSummary={`${installationAnalytics.completionRate}% overall completion rate`}
              hasData={installationAnalytics.statusDistribution.length > 0}
              emptyText="No Installation status records found."
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={installationAnalytics.statusDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={2}
                  >
                    {installationAnalytics.statusDistribution.map((_, idx) => (
                      <Cell key={`inst-st-${idx}`} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Installation"
              chartTypeLabel="Column chart (grouped)"
              title="Supplier PO vs. HF vs. Installed Quantities"
              metricSummary={`${installationAnalytics.supplierComparison.length} suppliers compared`}
              hasData={installationAnalytics.supplierComparison.length > 0}
              emptyText="No supplier comparison data available."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={installationAnalytics.supplierComparison} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="supplier" tick={{ fontSize: 9, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="poQty" name="PO Qty" fill="#93C5FD" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="hfQty" name="HF Qty" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="installedQty" name="Installed Qty" fill="#4F7DF3" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Installation"
              chartTypeLabel="Column chart"
              title="Installation, Training & Turnkey Cost Breakdown"
              metricSummary={`Equipment Total: ${formatCurrency(installationAnalytics.totalEquipmentValue)}`}
              hasData={installationAnalytics.costBreakdown.length > 0}
              emptyText="No financial cost fields entered in installation records."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={installationAnalytics.costBreakdown} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(1)}M`} />
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Bar dataKey="amount" name="Amount" fill="#60A5FA" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Installation &amp; Facility Focal Records</h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">{installationWarrantyRecords.length} records</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">PO / Inbound</th>
                    <th className="py-2.5 px-3">Equipment Description</th>
                    <th className="py-2.5 px-3">Region · Facility</th>
                    <th className="py-2.5 px-3">Local Agent / Contact</th>
                    <th className="py-2.5 px-3 text-right">PO / Installed</th>
                    <th className="py-2.5 px-3">Installation Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {installationWarrantyRecords
                    .filter((r) => !domainSearch || `${r.po} ${r.materialDescription} ${r.region} ${r.healthFacilityName} ${r.localAgentName}`.toLowerCase().includes(domainSearch.toLowerCase()))
                    .slice(0, 60)
                    .map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono text-slate-700">{r.po || r.inboundNo || '—'}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{r.materialDescription}</td>
                        <td className="py-2.5 px-3 text-slate-700">
                          <div>{r.region || '—'} · {r.healthFacilityName || '—'}</div>
                          {r.healthFacilityRepresentativePhone && (
                            <div className="text-[11px] font-mono text-slate-500">{r.healthFacilityRepresentativePhone}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          <div>{r.localAgentName || r.manufacturerSupplierName || '—'}</div>
                          {r.localAgentRepresentativePositionPhone && (
                            <div className="text-[11px] font-mono text-slate-500">{r.localAgentRepresentativePositionPhone}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatNumber(r.poQuantity ?? 0)} / <strong className="text-slate-900">{formatNumber(r.installedQuantity ?? 0)}</strong>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{r.installationStatus || r.status || '—'}</td>
                      </tr>
                    ))}
                  {installationWarrantyRecords.length === 0 && (
                    <tr><td colSpan={6} className="py-8 text-center text-slate-400">No Installation &amp; Warranty records uploaded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 4: RECEIVED DATA ANALYSIS
         ===================================================================== */}
      {activeDomain === 'received' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Received Data Analysis</h2>
              <p className="text-xs text-slate-500">
                Inbound goods receipt timelines, plant intake distribution, movement types, and fund streams
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateToModule('received')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Open Received Data Module</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ChartGalleryCard
              domainLabel="Received Data"
              chartTypeLabel="Line + area"
              title="Monthly Receiving Valuation Trend"
              metricSummary={`${formatCurrency(receivedAnalytics.totalValuation)} across ${receivedAnalytics.timelineData.length} months`}
              hasData={receivedAnalytics.timelineData.length > 0}
              emptyText="Upload Receiving Data records with posting dates to view intake trends."
              emptyActionLabel="Upload Receiving Data"
              onEmptyAction={() => navigateToModule('received')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={receivedAnalytics.timelineData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="recvDetailGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F7DF3" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#4F7DF3" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(1)}M`} />
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Area type="monotone" dataKey="valuation" name="Intake Valuation (ETB)" stroke="#4F7DF3" strokeWidth={2.5} fill="url(#recvDetailGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Received Data"
              chartTypeLabel="Column chart"
              title="Receiving Valuation by Plant Hub"
              metricSummary={`${receivedAnalytics.plantData.length} plants · ${formatNumber(receivedAnalytics.totalUnits)} units`}
              hasData={receivedAnalytics.plantData.length > 0}
              emptyText="No plant receiving data available."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={receivedAnalytics.plantData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="plant" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}M`} />
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Bar dataKey="valuation" name="Valuation (ETB)" fill="#4F7DF3" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Received Data"
              chartTypeLabel="Bar chart (proportional)"
              title="Fund Stream & Movement Type Split"
              metricSummary="RDF vs HP · GR Intake (101) vs Transfer (641)"
              hasData={receivedAnalytics.movementStreamSplit.length > 0}
              emptyText="No receiving movement breakdown available."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={receivedAnalytics.movementStreamSplit} layout="vertical" margin={{ top: 12, right: 18, left: 10, bottom: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}M`} />
                  <YAxis type="category" dataKey="category" width={125} tick={{ fontSize: 10, fill: '#334155' }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="primaryVal" stackId="a" name="RDF / GR 101" fill="#4F7DF3" barSize={22} />
                  <Bar dataKey="secondaryVal" stackId="a" name="HP / Transfer 641" fill="#60A5FA" radius={[0, 3, 3, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Received Data"
              chartTypeLabel="Pie chart"
              title="Top Received Equipment Share"
              metricSummary={`Top ${receivedAnalytics.topItemsShare.length} items by valuation`}
              hasData={receivedAnalytics.topItemsShare.length > 0}
              emptyText="No received item breakdown available."
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={receivedAnalytics.topItemsShare} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75}>
                    {receivedAnalytics.topItemsShare.map((_, idx) => (
                      <Cell key={`recv-pie-${idx}`} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartGalleryCard>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Received Intake Ledger</h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">{receivedAnalytics.totalRecords} records</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">Posting Date</th>
                    <th className="py-2.5 px-3">Plant</th>
                    <th className="py-2.5 px-3">MvT</th>
                    <th className="py-2.5 px-3">Material</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Amount (ETB)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receivedAnalytics.sourceRecs
                    .filter((r) => !domainSearch || `${r.material} ${r.materialDescription} ${r.plant} ${r.postingDate}`.toLowerCase().includes(domainSearch.toLowerCase()))
                    .slice(0, 60)
                    .map((r, i) => (
                      <tr key={r.id || i} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono text-slate-600">{r.postingDate || r.entryDate || r.documentDate || '—'}</td>
                        <td className="py-2.5 px-3 font-mono">{r.plant || '—'}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{r.movementType || '—'}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-800">{r.material || '—'}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{r.materialDescription || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(Math.abs(parseReceivingAmount(r.quantity) || 0))}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">{formatCurrency(Math.abs(parseReceivingAmount(r.amtInLocCur) || 0))}</td>
                      </tr>
                    ))}
                  {receivedAnalytics.sourceRecs.length === 0 && (
                    <tr><td colSpan={7} className="py-8 text-center text-slate-400">No Receiving Data records uploaded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 5: MULTIPLE STOCK ANALYSIS
         ===================================================================== */}
      {activeDomain === 'multiple-stock' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Multiple Stock Analysis</h2>
              <p className="text-xs text-slate-500">
                ABC Pareto valuation, VED criticality, stock aging, plant readiness, and RDF/HP fund streams
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateToModule('multiple-stock')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Open Multiple Stock Module</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ChartGalleryCard
              domainLabel="Multiple Stock"
              chartTypeLabel="Line chart"
              title="Historical Stock Intake Accumulation"
              metricSummary={`${realQuarterlyTrendData.length} active quarters · ${formatCurrency(stockStats.totalValuation)}`}
              hasData={realQuarterlyTrendData.length > 0}
              emptyText="No dated Multiple Stock or Receiving matches available for trend plotting."
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={realQuarterlyTrendData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="quarter" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis yAxisId="val" tick={{ fontSize: 10, fill: '#4F7DF3' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(1)}M`} />
                  <YAxis yAxisId="u" orientation="right" tick={{ fontSize: 10, fill: '#F59E0B' }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val: any, name: any) => [String(name).includes('Val') ? formatCurrency(Number(val)) : formatNumber(Number(val)), name]} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line yAxisId="val" type="monotone" dataKey="cumulativeValuation" name="Cumulative Valuation" stroke="#4F7DF3" strokeWidth={2.5} />
                  <Line yAxisId="u" type="monotone" dataKey="cumulativeUnits" name="Cumulative Units" stroke="#F59E0B" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Multiple Stock"
              chartTypeLabel="Column chart (grouped)"
              title="Plant Stock Status (Unrestricted / Inspection / Blocked)"
              metricSummary={`${multipleStockCharts.topHubs.length} top plant hubs`}
              hasData={multipleStockCharts.topHubs.length > 0}
              emptyText="No plant stock distribution available."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={multipleStockCharts.topHubs} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="plant" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="unrestricted" name="Unrestricted" fill="#4F7DF3" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="inspection" name="Inspection" fill="#60A5FA" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="blocked" name="Blocked" fill="#F472B6" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Multiple Stock"
              chartTypeLabel="Donut chart"
              title="Fund Stream Allocation (RDF vs. HP)"
              metricSummary={`RDF ${formatCurrency(stockStats.rdfValuation)} · HP ${formatCurrency(stockStats.hpValuation)}`}
              hasData={multipleStockCharts.fundSplit.length > 0}
              emptyText="No RDF/HP valuation split available."
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={multipleStockCharts.fundSplit} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={76} paddingAngle={2}>
                    {multipleStockCharts.fundSplit.map((_, idx) => (
                      <Cell key={`ms-split-${idx}`} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Multiple Stock"
              chartTypeLabel="Bar chart"
              title="Stock Holding Age Brackets"
              metricSummary={`Aging >180d: ${formatNumber(stockStats.agingUnits)} units · ${stockStats.readyRatio}% ready`}
              hasData={agingSummary.length > 0}
              emptyText="No stock aging breakdown available."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={agingSummary} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 10, fill: '#334155' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="units" name="Stock Units" fill="#8B5CF6" radius={[0, 3, 3, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>
          </div>

          {renderMultipleStockDetailedTable()}
        </div>
      )}

      {/* =====================================================================
          VIEW 6: CONTRACT & CONTACT MANAGEMENT ANALYSIS
         ===================================================================== */}
      {activeDomain === 'contract' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Contract &amp; Supplier Contact Analysis</h2>
              <p className="text-xs text-slate-500">
                12-stage import &amp; contract clearing pipeline, LC &amp; payment tracking, and supplier/agent/facility contacts
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateToModule('contract')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Open Contract Management</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ChartGalleryCard
              domainLabel="Contract Management"
              chartTypeLabel="Bar chart"
              title="12-Stage Contract Clearing Pipeline"
              metricSummary={`${formatNumber(contractAnalytics.totalRecords)} active contract items`}
              hasData={contractManagementRecords.length > 0}
              emptyText="No Contract Management records uploaded yet."
              emptyActionLabel="Upload Contracts"
              onEmptyAction={() => navigateToModule('contract')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={contractAnalytics.pipelineStages} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis type="category" dataKey="stage" width={130} tick={{ fontSize: 9, fill: '#334155' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Contracts" fill="#4F7DF3" radius={[0, 3, 3, 0]} barSize={11} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Contract Management"
              chartTypeLabel="Donut chart"
              title="Payment Status & LC Breakdown"
              metricSummary={`${contractAnalytics.paymentDistribution.length} payment status categories`}
              hasData={contractAnalytics.paymentDistribution.length > 0}
              emptyText="No payment status entries recorded."
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={contractAnalytics.paymentDistribution}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={2}
                  >
                    {contractAnalytics.paymentDistribution.map((_, idx) => (
                      <Cell key={`ctr-pay-${idx}`} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Contract Management"
              chartTypeLabel="Column chart"
              title="Top Suppliers by Contract Valuation"
              metricSummary={`Total Contract Value: ${formatCurrency(contractAnalytics.totalContractValue)}`}
              hasData={contractAnalytics.topSuppliers.length > 0}
              emptyText="No supplier valuation data recorded."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={contractAnalytics.topSuppliers} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="supplier" tick={{ fontSize: 9, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(1)}M`} />
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Bar dataKey="totalValue" name="Contract Value" fill="#60A5FA" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>

            <ChartGalleryCard
              domainLabel="Contacts Directory"
              chartTypeLabel="Bar chart"
              title="Verified Contacts Across System Modules"
              metricSummary={`${formatNumber(contractAnalytics.contactsDirectory.length)} suppliers, agents & facility contacts`}
              hasData={contractAnalytics.contactsDirectory.length > 0}
              emptyText="Upload Contract, Installation, Procurement, or HF Directory data to populate contacts."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={['Contract', 'Installation', 'Procurement', 'HF Directory'].map((mod) => ({
                    module: mod,
                    contacts: contractAnalytics.contactsDirectory.filter((c) => c.sourceModule === mod).length
                  }))}
                  margin={{ top: 8, right: 10, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="module" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="contacts" name="Contacts" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartGalleryCard>
          </div>

          {/* Contract & Contacts Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setContractSubView('contracts')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    contractSubView === 'contracts' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Contracts ({contractManagementRecords.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setContractSubView('contacts')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    contractSubView === 'contacts' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Supplier &amp; Facility Contacts ({contractAnalytics.contactsDirectory.length})</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              {contractSubView === 'contracts' ? (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">PO</th>
                      <th className="py-2.5 px-3">Material</th>
                      <th className="py-2.5 px-3">Supplier</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3 text-right">Total Price</th>
                      <th className="py-2.5 px-3">Payment / LC</th>
                      <th className="py-2.5 px-3">Pipeline Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {contractManagementRecords
                      .filter((r) => !domainSearch || `${r.po} ${r.materialCode} ${r.materialDescription} ${r.supplier}`.toLowerCase().includes(domainSearch.toLowerCase()))
                      .slice(0, 60)
                      .map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono text-slate-700">{r.po || '—'}</td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-900">{r.materialDescription || '—'}</div>
                            <div className="font-mono text-[11px] text-slate-500">{r.materialCode}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{r.supplier || '—'}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(r.quantity ?? 0)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">{formatCurrency(r.totalPrice ?? 0)}</td>
                          <td className="py-2.5 px-3 text-slate-600">{[r.paymentStatus, r.lcOpening].filter(Boolean).join(' · ') || '—'}</td>
                          <td className="py-2.5 px-3 text-slate-800 font-medium">{r.status || '—'}</td>
                        </tr>
                      ))}
                    {contractManagementRecords.length === 0 && (
                      <tr><td colSpan={7} className="py-8 text-center text-slate-400">No Contract Management records uploaded yet.</td></tr>
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">Contact / Counterparty</th>
                      <th className="py-2.5 px-3">Organization / Region</th>
                      <th className="py-2.5 px-3">Role / Context</th>
                      <th className="py-2.5 px-3">Phone / Reference</th>
                      <th className="py-2.5 px-3">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {contractAnalytics.contactsDirectory
                      .filter((c) => !domainSearch || `${c.name} ${c.organization} ${c.role} ${c.phoneOrRef}`.toLowerCase().includes(domainSearch.toLowerCase()))
                      .slice(0, 80)
                      .map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-medium text-slate-900 flex items-center gap-2">
                            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{c.name}</span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{c.organization}</td>
                          <td className="py-2.5 px-3 text-slate-600">{c.role}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-700">
                            <span className="inline-flex items-center gap-1.5">
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{c.phoneOrRef}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-500">{c.sourceModule}</td>
                        </tr>
                      ))}
                    {contractAnalytics.contactsDirectory.length === 0 && (
                      <tr><td colSpan={5} className="py-8 text-center text-slate-400">No supplier, agent, or facility contacts found yet.</td></tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
