import React, { useState, useMemo } from 'react';
import {
  BarChart,
  Bar,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  Legend,
  LabelList
} from 'recharts';
import {
  Layers,
  ArrowUpRight,
  ShieldCheck,
  Truck,
  PackageCheck,
  Wrench,
  HelpCircle,
  Info,
  Layers3,
  Boxes,
  FileText,
  Hospital,
  CheckCircle2,
  Activity,
  CircleDollarSign,
  Building2,
  Link2
} from 'lucide-react';
import { InventorySummary, MedicalDeviceItem, ReceivingDataRecord, MaterialMasterRecord, MultipleStockRecord, InstallationWarrantyRecord } from '../types';
import { formatNumber, formatCurrency } from '../utils/formatters';
import { ReceivingDataAnalyticsSection } from './ReceivingDataAnalyticsSection';
import { DashboardSourceDataModal, DashboardSourceDataMode } from './DashboardSourceDataModal';
import { DataQualityWidget } from './DataQualityWidget';
import { getPositiveReceivingRecords, parseReceivingAmount } from '../data/defaultReceivingData';

interface DashboardAnalyticsTabProps {
  summary?: InventorySummary;
  items: MedicalDeviceItem[];
  materialMasterItems: MaterialMasterRecord[];
  multipleStockItems: MultipleStockRecord[];
  receivingRecords?: ReceivingDataRecord[];
  installationWarrantyRecords?: InstallationWarrantyRecord[];
  isVerticalLayout?: boolean;
  showAllPrograms?: boolean;
  setShowAllPrograms?: (show: boolean) => void;
  regionDistribution?: any[];
  trendMetricMode?: any;
  setTrendMetricMode?: any;
  trendData?: any[];
  COLORS?: string[];
  topManufacturers?: any[];
  pieData?: any[];
  PIE_COLORS?: string[];
  sohStats?: any;
  nonMovingStats?: any;
  warehouseReceivedStats?: any;
  onNavigateTab: (tab: string) => void;
  onFilterStatus: (status: string) => void;
  onOpenSohModal?: () => void;
  onOpenNonMovingModal?: () => void;
  onOpenWarehouseReceivedModal?: () => void;
  onOpenInstallationModal: (status?: string) => void;
  plantFilter: string | string[];
  setPlantFilter: (val: string | string[]) => void;
  groupFilter: string;
  setGroupFilter: (val: string) => void;
  startDate: string;
  setStartDate: (val: string) => void;
  endDate: string;
  setEndDate: (val: string) => void;
}

interface GraphicDataItem {
  name: string;
  shortName?: string;
  fullName?: string;
  units: number;
  lineItems: number;
  color: string;
  statusKey?: string;
  valuation?: number;
}

// Custom Recharts Tooltip integrated directly on graph hover clearly identifying Quantity vs Line Items
const CustomStatusTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data: GraphicDataItem = payload[0].payload;
    const name = data.fullName || data.name || label || '';
    const units = Number(data.units ?? 0);
    const lineItems = Number(data.lineItems ?? 0);
    const valuation = data.valuation;
    const isOneToOne = units === lineItems && units > 0;
    const isBulk = units > lineItems && lineItems > 0;

    return (
      <div className="bg-slate-900/95 backdrop-blur-xs text-white px-4 py-3 rounded-xl shadow-2xl text-xs space-y-2 border border-slate-700/80 min-w-[240px]">
        <div className="font-bold text-slate-100 border-b border-slate-700/60 pb-1.5 flex items-center justify-between gap-2">
          <span>{name}</span>
        </div>
        
        {/* Metric 1: Physical Quantity / Units */}
        <div className="flex items-center justify-between gap-4 text-emerald-400 font-medium">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="text-slate-300">Quantity (Physical Units):</span>
          </div>
          <span className="font-mono font-bold">{formatNumber(units)} physical units</span>
        </div>

        {/* Metric 2: Line of Items */}
        <div className="flex items-center justify-between gap-4 text-cyan-300 font-medium">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-400" />
            <span className="text-slate-300">Line of Item (Distinct SKUs):</span>
          </div>
          <span className="font-mono font-bold">{formatNumber(lineItems)} catalog lines</span>
        </div>

        {valuation ? (
          <div className="pt-1.5 border-t border-slate-800 text-[10px] text-slate-400">
            <div className="flex items-center justify-between text-slate-300">
              <span>Valuation:</span>
              <span className="font-mono font-bold text-amber-300">ETB {formatNumber(Number(valuation))}</span>
            </div>
          </div>
        ) : null}
      </div>
    );
  }
  return null;
};

// Reusable label renderer that clearly identifies both Quantity (Units) and Line of Items (SKUs)
const renderIntegratedBarLabel = (dataList: GraphicDataItem[]) => (props: any) => {
  const { x, y, width, index } = props;
  const item = dataList[index];
  if (!item) return null;
  return (
    <g transform={`translate(${x + width / 2},${y - 6})`}>
      <text
        x={0}
        y={-10}
        fill="#0f172a"
        textAnchor="middle"
        fontSize={10}
        fontWeight={700}
      >
        Qty: {formatNumber(item.units)} Units
      </text>
      <text
        x={0}
        y={2}
        fill="#0284c7"
        textAnchor="middle"
        fontSize={9}
        fontWeight={600}
      >
        Lines: {formatNumber(item.lineItems)} SKUs
      </text>
    </g>
  );
};

export const DashboardAnalyticsTab: React.FC<DashboardAnalyticsTabProps> = ({
  items,
  materialMasterItems,
  multipleStockItems,
  receivingRecords = [],
  installationWarrantyRecords = [],
  sohStats,
  warehouseReceivedStats,
  onNavigateTab,
  onOpenSohModal,
  onOpenWarehouseReceivedModal,
  onOpenInstallationModal,
  plantFilter,
  setPlantFilter,
  groupFilter,
  setGroupFilter,
  startDate,
  setStartDate,
  endDate,
  setEndDate
}) => {
  const [showDefinitionDetails, setShowDefinitionDetails] = useState(false);

  const plants = useMemo(() => Array.from(new Set(items.map(i => i.plant))), [items]);
  const groups = useMemo(() => Array.from(new Set(items.map(i => i.materialGroupName))), [items]);

  const totalSystemUnits = useMemo(() => {
    return items.reduce((acc, i) => acc + (Number(i.qty) || 0), 0);
  }, [items]);

  // 1. Procurement Status Data (Both Units and Line of Items integrated on graphic)
  const procurementBarData: GraphicDataItem[] = useMemo(() => {
    let criticalUnits = 0, criticalLines = 0;
    let reorderUnits = 0, reorderLines = 0;
    let adequateUnits = 0, adequateLines = 0;

    items.forEach(i => {
      const q = Number(i.qty) || 0;
      if (q <= 5) {
        criticalLines++;
        criticalUnits += q;
      } else if (q <= 15) {
        reorderLines++;
        reorderUnits += q;
      } else {
        adequateLines++;
        adequateUnits += q;
      }
    });

    return [
      {
        name: 'Critical (≤5)',
        shortName: 'Critical (≤5)',
        fullName: 'Critical Stock (≤5 Units Threshold)',
        units: criticalUnits,
        lineItems: criticalLines,
        color: '#ef4444'
      },
      {
        name: 'Reorder (6-15)',
        shortName: 'Reorder (6-15)',
        fullName: 'Reorder Needed (6-15 Units Threshold)',
        units: reorderUnits,
        lineItems: reorderLines,
        color: '#f59e0b'
      },
      {
        name: 'Adequate (>15)',
        shortName: 'Adequate (>15)',
        fullName: 'Adequate Stock (>15 Units Threshold)',
        units: adequateUnits,
        lineItems: adequateLines,
        color: '#10b981'
      }
    ];
  }, [items]);

  // 2. Installation & Warranty Performance Data (Computed strictly from real installationWarrantyRecords)
  const installationOverviewData = useMemo(() => {
    let poQty = 0;
    let hfQty = 0;
    let installedQty = 0;
    let totalPrice = 0;
    let lcRemaining = 0;
    let payableAmountLc = 0;
    let installationPayableAmount = 0;
    let turnkeyWorksPayableAmount = 0;
    let trainingPayableAmountSparePart = 0;
    let extWarrantyPayableAmountMaterial = 0;
    let extWarrantyPayableAmountLabor = 0;
    let installedLines = 0;

    const regionalMap: Record<
      string,
      { region: string; totalVal: number; hfQty: number; installedQty: number; payableVal: number }
    > = {};
    const statusBuckets: Record<string, number> = {};

    (installationWarrantyRecords || []).forEach((r) => {
      const recPoQty = Number(r.poQuantity) || 0;
      const recHfQty = Number(r.hfQuantity) || 0;
      const recInstalledQty = Number(r.installedQuantity) || 0;
      const recTotalPrice = Number(r.totalPrice) || 0;
      const recLcRemaining = Number(r.lcRemaining) || 0;
      const recPayableLc = Number(r.payableAmountLc) || 0;
      const recInstallPayable = Number(r.installationPayableAmount) || 0;
      const recTurnkeyPayable = Number(r.turnkeyWorksPayableAmount) || 0;
      const recTrainingPayable = Number(r.trainingPayableAmountSparePart) || 0;
      const recExtMatPayable = Number(r.extWarrantyPayableAmountMaterial) || 0;
      const recExtLabPayable = Number(r.extWarrantyPayableAmountLabor) || 0;
      const recTotalPayable =
        recPayableLc +
        recInstallPayable +
        recTurnkeyPayable +
        recTrainingPayable +
        recExtMatPayable +
        recExtLabPayable;

      poQty += recPoQty;
      hfQty += recHfQty;
      installedQty += recInstalledQty;
      totalPrice += recTotalPrice;
      lcRemaining += recLcRemaining;
      payableAmountLc += recPayableLc;
      installationPayableAmount += recInstallPayable;
      turnkeyWorksPayableAmount += recTurnkeyPayable;
      trainingPayableAmountSparePart += recTrainingPayable;
      extWarrantyPayableAmountMaterial += recExtMatPayable;
      extWarrantyPayableAmountLabor += recExtLabPayable;

      if (/install|commission|done|complet/i.test(r.installationStatus || '') || recInstalledQty > 0) {
        installedLines += 1;
      }

      const reg = r.region?.trim() || 'Unspecified';
      if (!regionalMap[reg]) {
        regionalMap[reg] = { region: reg, totalVal: 0, hfQty: 0, installedQty: 0, payableVal: 0 };
      }
      regionalMap[reg].totalVal += recTotalPrice;
      regionalMap[reg].hfQty += recHfQty;
      regionalMap[reg].installedQty += recInstalledQty;
      regionalMap[reg].payableVal += recTotalPayable;

      const st = r.installationStatus?.trim() || 'Unspecified';
      statusBuckets[st] = (statusBuckets[st] || 0) + 1;
    });

    const totalPayables =
      payableAmountLc +
      installationPayableAmount +
      turnkeyWorksPayableAmount +
      trainingPayableAmountSparePart +
      extWarrantyPayableAmountMaterial +
      extWarrantyPayableAmountLabor;

    const palette = ['#22a847', '#3b82f6', '#a855f7', '#f59e0b', '#ef4444', '#06b6d4'];
    const statusDistributionPie: Array<{ name: string; value: number; color: string }> = Object.entries(
      statusBuckets
    ).map(([name, value], idx) => ({
      name,
      value,
      color: /install/i.test(name) ? '#22a847' : palette[idx % palette.length]
    }));

    return {
      totals: {
        poQty,
        hfQty,
        installedQty,
        totalPrice,
        lcRemaining,
        payableAmountLc,
        installationPayableAmount,
        turnkeyWorksPayableAmount,
        installedLines,
        totalPayables
      },
      regionalChartData: Object.values(regionalMap),
      statusDistributionPie
    };
  }, [installationWarrantyRecords]);

  // 3. DSP Delivery Status Data (Both Units and Line of Items integrated on graphic)
  const dspDeliveryPieData: GraphicDataItem[] = useMemo(() => {
    const statusMap: Record<string, { units: number; lineItems: number }> = {};
    items.forEach(i => {
      const st = i.deliveryStatus || 'Processing';
      if (!statusMap[st]) {
        statusMap[st] = { units: 0, lineItems: 0 };
      }
      statusMap[st].units += Number(i.qty) || 1;
      statusMap[st].lineItems += 1;
    });

    const colors = ['#0891b2', '#2563eb', '#7c3aed', '#db2777', '#16a34a', '#ea580c'];
    return Object.entries(statusMap).map(([name, stat], idx) => ({
      name,
      fullName: name,
      units: stat.units,
      lineItems: stat.lineItems,
      color: colors[idx % colors.length]
    }));
  }, [items]);

  // 5. Total Item Received Data (Both Units and Line of Items integrated on graphic)
  const receivedBarData: GraphicDataItem[] = useMemo(() => {
    const positiveReceiving = getPositiveReceivingRecords(receivingRecords, items, multipleStockItems);
    // If receivingRecords is available, compute intake directly from SAP Receiving Data (positive amounts only)
    if (positiveReceiving.length > 0) {
      const parseDate = (dStr?: string): Date | null => {
        if (!dStr) return null;
        if (dStr.includes('.')) {
          const parts = dStr.split('.');
          if (parts.length === 3) {
            const d = new Date(`${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`);
            if (!isNaN(d.getTime())) return d;
          }
        }
        const d = new Date(dStr);
        return isNaN(d.getTime()) ? null : d;
      };

      const now = new Date();
      let maxRecordDate = new Date(0);
      positiveReceiving.forEach(r => {
        const d = parseDate(r.postingDate || r.entryDate || r.documentDate);
        if (d && d > maxRecordDate) maxRecordDate = d;
      });

      // Anchor to latest record date if historical upload, else current date
      const diffDays = Math.abs((now.getTime() - maxRecordDate.getTime()) / (1000 * 60 * 60 * 24));
      const refDate = (maxRecordDate.getTime() > 0 && diffDays > 90) ? maxRecordDate : now;

      const d7 = new Date(refDate); d7.setDate(refDate.getDate() - 7);
      const d30 = new Date(refDate); d30.setDate(refDate.getDate() - 30);
      const d90 = new Date(refDate); d90.setDate(refDate.getDate() - 90);

      let u7 = 0, l7 = 0, v7 = 0;
      let u30 = 0, l30 = 0, v30 = 0;
      let u90 = 0, l90 = 0, v90 = 0;
      let uTotal = 0, lTotal = 0, vTotal = 0;

      positiveReceiving.forEach(rec => {
        const u = parseReceivingAmount(rec.quantity) || parseReceivingAmount(rec.qtyInUnitOfEntry);
        const v = parseReceivingAmount(rec.amtInLocCur);
        uTotal += u;
        lTotal += 1;
        vTotal += v;

        const d = parseDate(rec.postingDate || rec.entryDate || rec.documentDate);
        if (d) {
          if (d >= d7) {
            u7 += u; l7 += 1; v7 += v;
            u30 += u; l30 += 1; v30 += v;
            u90 += u; l90 += 1; v90 += v;
          } else if (d >= d30) {
            u30 += u; l30 += 1; v30 += v;
            u90 += u; l90 += 1; v90 += v;
          } else if (d >= d90) {
            u90 += u; l90 += 1; v90 += v;
          }
        }
      });

      return [
        { name: 'Last 7 Days', fullName: 'Warehouse Intake: Last 7 Days (Receiving Ledger)', units: u7, lineItems: l7, color: '#06b6d4', valuation: v7 },
        { name: 'Last 30 Days', fullName: 'Warehouse Intake: Last 30 Days (Receiving Ledger)', units: u30, lineItems: l30, color: '#3b82f6', valuation: v30 },
        { name: 'Last 90 Days', fullName: 'Warehouse Intake: Last 90 Days (Receiving Ledger)', units: u90, lineItems: l90, color: '#6366f1', valuation: v90 },
        { name: 'Cumulative', fullName: 'Total Cumulative Received Intake (All GRNs)', units: uTotal, lineItems: lTotal, color: '#8b5cf6', valuation: vTotal }
      ];
    }

    const deliveredItems = items.filter(i => i.deliveryStatus === 'Delivered & Dispatched');
    const now = new Date();
    const d7 = new Date(); d7.setDate(now.getDate() - 7);
    const d30 = new Date(); d30.setDate(now.getDate() - 30);
    const d90 = new Date(); d90.setDate(now.getDate() - 90);

    let u7 = 0, l7 = 0;
    let u30 = 0, l30 = 0;
    let u90 = 0, l90 = 0;
    let uTotal = 0, lTotal = 0;

    deliveredItems.forEach((item) => {
      const u = Number(item.qty) || 0;
      uTotal += u;
      lTotal += 1;

      const dateStr = item.receivingDate || item.docDate;
      if (dateStr) {
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
          if (d >= d7) {
            u7 += u; l7 += 1;
            u30 += u; l30 += 1;
            u90 += u; l90 += 1;
          } else if (d >= d30) {
            u30 += u; l30 += 1;
            u90 += u; l90 += 1;
          } else if (d >= d90) {
            u90 += u; l90 += 1;
          }
        }
      }
    });

    return [
      { name: 'Last 7 Days', fullName: 'Warehouse Intake: Last 7 Days', units: u7, lineItems: l7, color: '#06b6d4' },
      { name: 'Last 30 Days', fullName: 'Warehouse Intake: Last 30 Days', units: u30, lineItems: l30, color: '#3b82f6' },
      { name: 'Last 90 Days', fullName: 'Warehouse Intake: Last 90 Days', units: u90, lineItems: l90, color: '#6366f1' },
      { name: 'Cumulative', fullName: 'Total Cumulative Received Intake', units: uTotal, lineItems: lTotal, color: '#8b5cf6' }
    ];
  }, [items, warehouseReceivedStats, receivingRecords]);

  // Source Data Modal State
  const [sourceDataModal, setSourceDataModal] = useState<{
    isOpen: boolean;
    title: string;
    subtitle?: string;
    badge?: string;
    items?: MedicalDeviceItem[];
    receivingRecords?: ReceivingDataRecord[];
    initialStreamFilter?: 'all' | 'RDF' | 'HP';
    initialStatusFilter?: string;
    initialPlantFilter?: string;
    mode: DashboardSourceDataMode;
  }>({
    isOpen: false,
    title: '',
    mode: 'medical-device'
  });

  const handleOpenProcurementSourceData = (bucket?: string) => {
    let filtered = items;
    let subtitleText = 'Master inventory equipment items categorized by procurement stock thresholds.';
    let titleText = 'Source Data: Procurement Stock Level Inventory';

    if (bucket === 'Critical Under-stock (<5 Units)') {
      filtered = items.filter(i => (Number(i.qty) || 0) < 5 && (Number(i.qty) || 0) > 0);
      titleText = 'Source Data: Critical Under-Stock (< 5 Units)';
      subtitleText = 'Items critically below emergency minimum stock thresholds requiring urgent reorder.';
    } else if (bucket === 'Reorder Needed (<20 Units)') {
      filtered = items.filter(i => (Number(i.qty) || 0) >= 5 && (Number(i.qty) || 0) < 20);
      titleText = 'Source Data: Reorder Needed (< 20 Units)';
      subtitleText = 'Items approaching safety stock limit requiring standard procurement replenishment.';
    } else if (bucket === 'Healthy Stock Level (>20 Units)') {
      filtered = items.filter(i => (Number(i.qty) || 0) >= 20);
      titleText = 'Source Data: Healthy Stock Level (> 20 Units)';
      subtitleText = 'Items with sufficient operational inventory ready for regional distribution.';
    } else if (bucket === 'Zero Stock (Depleted)') {
      filtered = items.filter(i => (Number(i.qty) || 0) === 0);
      titleText = 'Source Data: Zero Stock (Depleted Inventory)';
      subtitleText = 'Depleted line items with 0 physical units in warehouse storage.';
    }

    setSourceDataModal({
      isOpen: true,
      title: titleText,
      subtitle: subtitleText,
      badge: 'Procurement Source Data',
      mode: 'medical-device',
      items: filtered
    });
  };

  const handleOpenDeliverySourceData = (deliveryStatus?: string) => {
    let filtered = items;
    let titleText = 'Source Data: DSP Delivery Pipeline Records';
    let subtitleText = 'Medical device consignment line items across the delivery supply chain.';

    if (deliveryStatus && deliveryStatus !== 'all') {
      filtered = items.filter(i => (i.deliveryStatus || 'Delivered & Dispatched') === deliveryStatus);
      titleText = `Source Data: Delivery Status — ${deliveryStatus}`;
      subtitleText = `Consignment items currently tracked under '${deliveryStatus}'.`;
    }

    setSourceDataModal({
      isOpen: true,
      title: titleText,
      subtitle: subtitleText,
      badge: 'Delivery Pipeline Source Data',
      mode: 'medical-device',
      items: filtered,
      initialStatusFilter: deliveryStatus && deliveryStatus !== 'all' ? deliveryStatus : 'all'
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 max-w-7xl mx-auto pb-12">
      <DataQualityWidget materialMasterItems={materialMasterItems} multipleStockItems={multipleStockItems} />
      <div id="dashboard-analytics-charts-grid" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Procurement Status Graphic (Units & Line of Items Integrated Directly on Graphic) */}
        <div 
          onDoubleClick={() => handleOpenProcurementSourceData()}
          title="Double-click graph to view underlying source data"
          className="hidden bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4 cursor-pointer hover:border-indigo-300 transition-all group"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 group-hover:scale-105 transition-transform">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Procurement Status</h3>
              </div>
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); onNavigateTab('alerts'); }}
              className="text-xs font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1 cursor-pointer"
            >
              <span>View Alerts</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={procurementBarData}
                margin={{ top: 30, right: 10, left: -20, bottom: 5 }}
                onDoubleClick={() => handleOpenProcurementSourceData()}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" fontSize={11} tick={{ fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis fontSize={11} tick={{ fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomStatusTooltip />} />
                <Bar dataKey="units" radius={[6, 6, 0, 0]}>
                  {procurementBarData.map((entry, index) => (
                    <Cell
                      key={`cell-proc-${index}`}
                      fill={entry.color}
                      className="cursor-pointer hover:opacity-85"
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        handleOpenProcurementSourceData(entry.name);
                      }}
                    />
                  ))}
                  <LabelList content={renderIntegratedBarLabel(procurementBarData)} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Installation & Warranty Overview (Neon Brushed Navy UI matching reference) */}
        <div
          className="lg:col-span-2 rounded-2xl p-[2px] shadow-[0_0_28px_rgba(34,211,238,0.22),0_0_32px_rgba(236,72,153,0.16)]"
          style={{
            background:
              'linear-gradient(115deg, #22d3ee 0%, #3b82f6 28%, #22c55e 54%, #ec4899 82%, #38bdf8 100%)'
          }}
        >
          <div
            className="rounded-[14px] p-4 sm:p-5 space-y-4 text-white relative overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 18% 15%, rgba(29, 78, 216, 0.28), transparent 45%), radial-gradient(circle at 84% 85%, rgba(16, 185, 129, 0.14), transparent 45%), linear-gradient(180deg, #06183a 0%, #092252 50%, #051636 100%)'
            }}
          >
            {/* Top Row: 4 Glowing KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Card 1: TOTAL PRICE (PO VALUE) */}
              <div
                onClick={() => onNavigateTab('installation-warranty')}
                title="Open Installation & Warranty Management"
                className="rounded-xl border border-fuchsia-500/85 bg-[#071a3f]/90 px-4 py-3.5 shadow-[0_0_16px_rgba(217,70,239,0.34),inset_0_0_12px_rgba(217,70,239,0.12)] cursor-pointer hover:border-fuchsia-400 transition-all flex flex-col justify-between min-h-[104px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[11px] font-bold text-slate-100 uppercase tracking-wide leading-tight">
                    TOTAL PRICE
                    <br />
                    (PO VALUE)
                  </div>
                  <Building2 className="w-5 h-5 text-fuchsia-400 shrink-0 drop-shadow-[0_0_8px_rgba(232,121,249,0.75)]" />
                </div>
                <div className="text-xl xl:text-[22px] font-extrabold text-white tracking-tight mt-2 tabular-nums">
                  {formatCurrency(installationOverviewData.totals.totalPrice)}
                </div>
              </div>

              {/* Card 2: INSTALLED QUANTITY */}
              <div
                onClick={() => onNavigateTab('installation-warranty')}
                title="Open Installation & Warranty Management"
                className="rounded-xl border border-blue-500/90 bg-[#071a3f]/90 px-4 py-3.5 shadow-[0_0_16px_rgba(59,130,246,0.34),inset_0_0_12px_rgba(59,130,246,0.12)] cursor-pointer hover:border-blue-400 transition-all flex flex-col justify-between min-h-[104px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[11px] font-bold text-slate-100 uppercase tracking-wide leading-tight">
                    INSTALLED
                    <br />
                    QUANTITY
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-blue-400 shrink-0 drop-shadow-[0_0_8px_rgba(96,165,250,0.75)]" />
                </div>
                <div className="text-xl xl:text-[22px] font-extrabold text-white tracking-tight mt-2 tabular-nums">
                  {formatNumber(installationOverviewData.totals.installedQty)} /{' '}
                  {formatNumber(installationOverviewData.totals.hfQty)}
                </div>
              </div>

              {/* Card 3: LC REMAINING */}
              <div
                onClick={() => onNavigateTab('installation-warranty')}
                title="Open Installation & Warranty Management"
                className="rounded-xl border border-emerald-400/90 bg-[#071a3f]/90 px-4 py-3.5 shadow-[0_0_16px_rgba(34,197,94,0.34),inset_0_0_12px_rgba(34,197,94,0.12)] cursor-pointer hover:border-emerald-300 transition-all flex flex-col justify-between min-h-[104px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[11px] font-bold text-slate-100 uppercase tracking-wide leading-tight">
                    LC REMAINING
                  </div>
                  <Link2 className="w-5 h-5 text-emerald-400 shrink-0 drop-shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
                </div>
                <div className="text-xl xl:text-[22px] font-extrabold text-white tracking-tight mt-2 tabular-nums">
                  {formatCurrency(installationOverviewData.totals.lcRemaining)}
                </div>
              </div>

              {/* Card 4: TOTAL PAYABLE BREAKDOWN */}
              <div
                onClick={() => onNavigateTab('installation-warranty')}
                title="Open Installation & Warranty Management"
                className="rounded-xl border border-cyan-400/90 bg-[#071a3f]/90 px-4 py-3.5 shadow-[0_0_16px_rgba(34,211,238,0.34),inset_0_0_12px_rgba(34,211,238,0.12)] cursor-pointer hover:border-cyan-300 transition-all flex flex-col justify-between min-h-[104px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[11px] font-bold text-slate-100 uppercase tracking-wide leading-tight">
                    TOTAL PAYABLE
                    <br />
                    BREAKDOWN
                  </div>
                  <FileText className="w-5 h-5 text-cyan-400 shrink-0 drop-shadow-[0_0_8px_rgba(34,211,238,0.75)]" />
                </div>
                <div className="text-xl xl:text-[22px] font-extrabold text-white tracking-tight mt-2 tabular-nums">
                  {formatCurrency(installationOverviewData.totals.totalPayables)}
                </div>
              </div>
            </div>

            {/* Bottom Row: Regional Performance Breakdown + Installation Status Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Left Chart Panel: Regional Performance Breakdown */}
              <div className="lg:col-span-2 rounded-xl border border-blue-500/85 bg-[#071b40]/85 p-4 sm:p-5 shadow-[0_0_18px_rgba(59,130,246,0.3),inset_0_0_14px_rgba(59,130,246,0.1)]">
                <h4 className="text-sm font-bold text-white uppercase tracking-wide text-center mb-4">
                  REGIONAL PERFORMANCE BREAKDOWN
                </h4>
                <div className="h-[250px] w-full">
                  {installationOverviewData.regionalChartData.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-300 border border-dashed border-blue-500/30 rounded-lg">
                      No installation & warranty records available for regional breakdown.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={installationOverviewData.regionalChartData}
                        margin={{ top: 22, right: 16, left: 10, bottom: 8 }}
                      >
                        <CartesianGrid stroke="rgba(148, 163, 184, 0.2)" vertical={false} />
                        <XAxis
                          dataKey="region"
                          stroke="rgba(148, 163, 184, 0.45)"
                          tick={{ fill: '#f1f5f9', fontSize: 11 }}
                          tickLine={false}
                        />
                        <YAxis
                          yAxisId="left"
                          stroke="rgba(148, 163, 184, 0.45)"
                          tick={{ fill: '#f1f5f9', fontSize: 10 }}
                          tickLine={false}
                          axisLine={false}
                          domain={[0, 'auto']}
                          tickFormatter={(v) =>
                            Number(v).toLocaleString('en-US', {
                              minimumFractionDigits: Number(v) === 0 ? 0 : 2,
                              maximumFractionDigits: 2
                            })
                          }
                        />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          stroke="rgba(148, 163, 184, 0.45)"
                          tick={{ fill: '#f1f5f9', fontSize: 10 }}
                          tickLine={false}
                          axisLine={false}
                          domain={[0, 'auto']}
                          tickFormatter={(v) =>
                            Number(v).toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2
                            })
                          }
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#061533',
                            borderColor: '#3b82f6',
                            borderRadius: '0.65rem',
                            fontSize: '11px',
                            color: '#f8fafc'
                          }}
                          formatter={(val: any, name: any) => [
                            formatCurrency(Number(val) || 0),
                            String(name)
                          ]}
                        />
                        <Bar
                          yAxisId="left"
                          dataKey="totalVal"
                          name="Total Price (PO Value)"
                          fill="#1274e5"
                          stroke="#e0f2fe"
                          strokeWidth={1.5}
                          maxBarSize={36}
                        >
                          <LabelList
                            dataKey="totalVal"
                            position="top"
                            formatter={(v: unknown) => {
                              const num = Number(v) || 0;
                              return formatNumber(Math.round(num));
                            }}
                            fill="#ffffff"
                            fontSize={10}
                            fontWeight={600}
                            offset={6}
                          />
                        </Bar>
                        <Line
                          yAxisId="right"
                          type="linear"
                          dataKey="payableVal"
                          name="Total Payable"
                          stroke="#38e8d4"
                          strokeWidth={2.5}
                          dot={{ r: 3.5, fill: '#38e8d4', stroke: '#38e8d4', strokeWidth: 1 }}
                          activeDot={{ r: 5, fill: '#ffffff', stroke: '#38e8d4', strokeWidth: 2 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Right Chart Panel: Installation Status Breakdown */}
              <div className="rounded-xl border border-green-400/90 bg-[#071b40]/85 p-4 sm:p-5 shadow-[0_0_18px_rgba(34,197,94,0.3),inset_0_0_14px_rgba(34,197,94,0.1)] flex flex-col justify-between">
                <h4 className="text-sm font-bold text-white uppercase tracking-wide text-center mb-2">
                  INSTALLATION STATUS BREAKDOWN
                </h4>
                <div className="h-[205px] w-full flex items-center justify-center">
                  {installationOverviewData.statusDistributionPie.length === 0 ? (
                    <div className="text-xs text-slate-300 text-center px-4">
                      No installation status records loaded.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={installationOverviewData.statusDistributionPie}
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={82}
                          paddingAngle={installationOverviewData.statusDistributionPie.length > 1 ? 2 : 0}
                          dataKey="value"
                          stroke="none"
                        >
                          {installationOverviewData.statusDistributionPie.map((entry, index) => (
                            <Cell key={`cell-inst-brk-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#061533',
                            borderColor: '#22c55e',
                            borderRadius: '0.65rem',
                            fontSize: '11px',
                            color: '#f8fafc'
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-2">
                  {installationOverviewData.statusDistributionPie.map((entry, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-xs text-slate-100 font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span>{entry.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. DSP Delivery Status Graphic (Units & Line of Items Integrated Directly on Graphic) */}
        <div 
          onDoubleClick={() => handleOpenDeliverySourceData('all')}
          title="Double-click graph to view underlying source data"
          className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-6 shadow-2xl space-y-4 cursor-pointer hover:border-blue-400 transition-all relative overflow-hidden group"
          style={{
            backgroundImage: `linear-gradient(to bottom right, rgba(255,255,255,0.98), rgba(255,255,255,0.90)), url('/assets/aistudio/_DBA50BC6-6752-4B0C-80FB-27733FE85400__9fa3846e.png')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center'
          }}
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 bg-white/80 p-3 rounded-xl shadow-2xs">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 group-hover:scale-105 transition-transform">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">DSP Delivery Status</h3>
              </div>
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); onNavigateTab('agreements'); }}
              className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition"
            >
              <span>View Agreements</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-[280px] w-full bg-white shadow-md p-4 rounded-xl border border-slate-200" onDoubleClick={() => handleOpenDeliverySourceData('all')}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={dspDeliveryPieData}
                  dataKey="units"
                  nameKey="name"
                  cx="50%"
                  cy="46%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                >
                  {dspDeliveryPieData.map((entry, index) => (
                    <Cell
                      key={`cell-dsp-${index}`}
                      fill={entry.color}
                      className="cursor-pointer hover:opacity-80"
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        handleOpenDeliverySourceData(entry.name);
                      }}
                    />
                  ))}
                </Pie>
                <Tooltip content={<CustomStatusTooltip />} />
                <Legend
                  verticalAlign="bottom"
                  height={42}
                  formatter={(val) => {
                    const pData = dspDeliveryPieData.find(d => d.name === val);
                    return (
                      <span className="text-[11px] text-slate-700 font-medium">
                        {val}: <strong className="text-slate-900">Qty: {formatNumber(pData?.units || 0)} Units</strong>{' '}
                        <span className="text-cyan-700 font-semibold">(Lines: {formatNumber(pData?.lineItems || 0)} SKUs)</span>
                      </span>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Receiving Data Analytics: Time Period, Program Type (RDF vs HP) & Plant with Bar Graph & Pie Chart */}
        <div className="lg:col-span-2">
          <ReceivingDataAnalyticsSection
            receivingRecords={receivingRecords}
            items={items}
            multipleStockItems={multipleStockItems}
            onNavigateTab={onNavigateTab}
            isDashboardEmbedded={true}
          />
        </div>
      </div>

      {/* Source Data Inspection Modal */}
      <DashboardSourceDataModal
        isOpen={sourceDataModal.isOpen}
        onClose={() => setSourceDataModal(prev => ({ ...prev, isOpen: false }))}
        title={sourceDataModal.title}
        subtitle={sourceDataModal.subtitle}
        badge={sourceDataModal.badge}
        mode={sourceDataModal.mode}
        items={sourceDataModal.items}
        receivingRecords={sourceDataModal.receivingRecords}
        initialStreamFilter={sourceDataModal.initialStreamFilter}
        initialStatusFilter={sourceDataModal.initialStatusFilter}
        initialPlantFilter={sourceDataModal.initialPlantFilter}
      />
    </div>
  );
};


export default function DashboardAnalyticsTabWrapper(props: DashboardAnalyticsTabProps) {
  return (
    <>
      <DashboardAnalyticsTab {...props} />
    </>
  );
}

