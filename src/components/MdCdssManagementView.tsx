import React, { useState, useMemo } from 'react';
import {
  ShoppingBag,
  Target,
  Truck,
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Download,
  Search,
  Filter,
  ArrowRight,
  TrendingUp,
  BarChart3,
  PieChart as PieIcon,
  ShieldCheck,
  CircleDollarSign,
  FileSpreadsheet,
  FileText,
  BadgeAlert,
  Boxes,
  Landmark,
  Layers,
  ChevronRight,
  Calendar,
  Sparkles,
  RefreshCw,
  Eye,
  Upload,
  Trash2
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { MedicalDeviceItem, EpssSubTab, CommittedDemandRecord, SupplyPlanRecord } from '../types';
import { formatCurrency, formatNumber, downloadCSV } from '../utils/formatters';
import { CommittedDemandUploadModal } from './CommittedDemandUploadModal';

export type { CommittedDemandRecord };

export interface CdssProcurementRecord {
  id: string;
  tenderRef: string;
  contractNumber: string;
  itemDescription: string;
  materialCode: string;
  category: string;
  procurementMethod: 'International Competitive Bidding (ICB)' | 'National Competitive Bidding (NCB)' | 'Direct Procurement (Framework)';
  supplierName: string;
  procurementStage: 'Tender Floating' | 'Technical Evaluation' | 'Awarded / Contract Signed' | 'LC Opened' | 'PO Issued' | 'In-Transit to Port' | 'Customs Cleared' | 'Completed';
  quantityContracted: number;
  quantityDelivered: number;
  unitPriceUSD: number;
  totalContractETB: number;
  budgetSource: 'MOH Capital Budget' | 'Global Fund (GFATM)' | 'World Bank (WB)' | 'SDG Performance Fund';
  fundingYear: string;
  lcStatus: 'LC Settled' | 'LC In Progress' | 'CAD' | 'Exempt / Grant';
  estimatedArrival: string;
}

export interface CdssDeliveryRecord {
  id: string;
  deliveryRef: string;
  contractNumber: string;
  itemDescription: string;
  materialCode: string;
  originHub: string;
  destinationFacility: string;
  destinationRegion: string;
  dispatchedQty: number;
  receivedQty: number;
  pendingTransitQty: number;
  fulfillmentPercent: number;
  waybillNumber: string;
  carrierName: string;
  dispatchDate: string;
  actualArrivalDate?: string;
  deliveryCondition: 'Full & Intact' | 'Under Verification' | 'Delayed in Transit' | 'Partial Delivery';
  grnNumber?: string;
}

const SAMPLE_PROCUREMENT_DATA: CdssProcurementRecord[] = [];
const SAMPLE_DELIVERY_DATA: CdssDeliveryRecord[] = [];

const resolveDerivedDemandStatus = (
  committedQty: number,
  deliveredQty: number
): CommittedDemandRecord['status'] => {
  if (committedQty > 0 && deliveredQty > committedQty) return 'Over Delivered';
  if (committedQty > 0 && deliveredQty === committedQty) return 'Delivered';
  if (deliveredQty > 0) return 'Partial';
  return 'Pending';
};

interface MdCdssManagementViewProps {
  currentSubTab?: EpssSubTab;
  onSelectSubTab?: (tab: EpssSubTab) => void;
  items?: MedicalDeviceItem[];
  committedDemandRecords?: CommittedDemandRecord[];
  supplyPlanRecords?: SupplyPlanRecord[];
  onUploadCommittedDemandData?: (records: CommittedDemandRecord[], mode?: 'append' | 'replace', fileName?: string) => void;
  onClearCommittedDemandData?: () => void;
  isAdmin?: boolean;
  onSelectItem?: (item: MedicalDeviceItem) => void;
}

export const MdCdssManagementView: React.FC<MdCdssManagementViewProps> = ({
  currentSubTab = 'cdss-management',
  onSelectSubTab,
  items = [],
  committedDemandRecords = [],
  supplyPlanRecords = [],
  onUploadCommittedDemandData,
  onClearCommittedDemandData,
  isAdmin = false,
  onSelectItem
}) => {
  const [procurementRecords] = useState<CdssProcurementRecord[]>(SAMPLE_PROCUREMENT_DATA);
  const [deliveryRecords] = useState<CdssDeliveryRecord[]>(SAMPLE_DELIVERY_DATA);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  const demandRecords = useMemo<CommittedDemandRecord[]>(() => {
    if (committedDemandRecords.length > 0) {
      return committedDemandRecords;
    }

    if (supplyPlanRecords.length > 0) {
      const itemLookup = new Map<string, MedicalDeviceItem>();
      items.forEach((it) => {
        const key = String(it.material || '').trim().toLowerCase();
        if (key && !itemLookup.has(key)) itemLookup.set(key, it);
      });

      return supplyPlanRecords
        .filter((sp) => (sp.committedQuantity || 0) > 0 || (sp.deliveredQuantity || 0) > 0 || (sp.annualDemand || 0) > 0)
        .map((sp, idx) => {
          const matchedItem = itemLookup.get(String(sp.materialCode || '').trim().toLowerCase());
          const unitPrice = Number(matchedItem?.unitPrice || 0);
          const committedQty = Number(sp.committedQuantity ?? sp.annualDemand ?? 0);
          const deliveredQty = Number(sp.deliveredQuantity ?? 0);
          const remainQty = committedQty - deliveredQty;
          return {
            id: sp.id || `sp-cmd-${idx + 1}`,
            sn: sp.sn || idx + 1,
            plant: matchedItem?.plant || 'AA01',
            materialCode: sp.materialCode || '',
            itemDescription: sp.materialDescription || '',
            unitPrice,
            committedQty,
            deliveredQty,
            remainQty,
            deliveryAmount: deliveredQty * unitPrice,
            status: resolveDerivedDemandStatus(committedQty, deliveredQty),
            uploadedAt: sp.uploadedAt,
            sourceFile: sp.sourceFile
          };
        });
    }

    return [];
  }, [committedDemandRecords, supplyPlanRecords, items]);

  const activeMode: 'procurement' | 'demand' | 'delivery' = useMemo(() => {
    if (currentSubTab === 'cdss-procurement-status') return 'procurement';
    if (currentSubTab === 'cdss-committed-demand') return 'demand';
    if (currentSubTab === 'cdss-delivery-status') return 'delivery';
    return 'procurement';
  }, [currentSubTab]);

  // Aggregated KPIs
  const totalProcurementValETB = useMemo(
    () => procurementRecords.reduce((acc, r) => acc + r.totalContractETB, 0),
    [procurementRecords]
  );

  const totalDemandUnits = useMemo(
    () => demandRecords.reduce((acc, r) => acc + Number(r.committedQty || 0), 0),
    [demandRecords]
  );

  const totalDeliveredDemandUnits = useMemo(
    () => demandRecords.reduce((acc, r) => acc + Number(r.deliveredQty || 0), 0),
    [demandRecords]
  );

  const avgDemandFulfillment = useMemo(
    () => (totalDemandUnits > 0 ? Math.round((totalDeliveredDemandUnits / totalDemandUnits) * 100) : 0),
    [totalDeliveredDemandUnits, totalDemandUnits]
  );

  const totalDispatched = useMemo(
    () => deliveryRecords.reduce((acc, r) => acc + r.dispatchedQty, 0),
    [deliveryRecords]
  );

  const totalDelivered = useMemo(
    () => deliveryRecords.reduce((acc, r) => acc + r.receivedQty, 0),
    [deliveryRecords]
  );

  // Filtered lists based on search
  const filteredProcurement = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return procurementRecords.filter(
      r =>
        r.tenderRef.toLowerCase().includes(q) ||
        r.contractNumber.toLowerCase().includes(q) ||
        r.itemDescription.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        r.procurementStage.toLowerCase().includes(q)
    );
  }, [procurementRecords, searchQuery]);

  const filteredDemand = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return demandRecords.filter(
      r =>
        r.plant.toLowerCase().includes(q) ||
        r.materialCode.toLowerCase().includes(q) ||
        r.itemDescription.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
    );
  }, [demandRecords, searchQuery]);

  const filteredDelivery = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return deliveryRecords.filter(
      r =>
        r.deliveryRef.toLowerCase().includes(q) ||
        r.destinationFacility.toLowerCase().includes(q) ||
        r.itemDescription.toLowerCase().includes(q) ||
        r.waybillNumber.toLowerCase().includes(q)
    );
  }, [deliveryRecords, searchQuery]);

  // Chart data
  const procurementStageChartData = useMemo(() => {
    return [
      { stage: 'Tender Floating', count: procurementRecords.filter(r => r.procurementStage === 'Tender Floating').length, fill: '#3b82f6' },
      { stage: 'Awarded / Contract', count: procurementRecords.filter(r => r.procurementStage === 'Awarded / Contract Signed').length, fill: '#6366f1' },
      { stage: 'PO & LC', count: procurementRecords.filter(r => r.procurementStage === 'PO Issued' || r.procurementStage === 'LC Opened').length, fill: '#8b5cf6' },
      { stage: 'Transit & Customs', count: procurementRecords.filter(r => r.procurementStage === 'In-Transit to Port' || r.procurementStage === 'Customs Cleared').length, fill: '#f59e0b' },
      { stage: 'Completed', count: procurementRecords.filter(r => r.procurementStage === 'Completed').length, fill: '#10b981' }
    ];
  }, [procurementRecords]);

  const handleExportCSV = () => {
    if (activeMode === 'procurement') {
      const data = filteredProcurement.map((r, idx) => ({
        '#': idx + 1,
        'Tender Ref': r.tenderRef,
        'Contract #': r.contractNumber,
        'Description': r.itemDescription,
        'Supplier': r.supplierName,
        'Stage': r.procurementStage,
        'Contracted Units': r.quantityContracted,
        'Delivered Units': r.quantityDelivered,
        'Total ETB': r.totalContractETB,
        'Funding Source': r.budgetSource,
        'Estimated Arrival': r.estimatedArrival
      }));
      downloadCSV(`EPSS_CDSS_Procurement_${new Date().toISOString().split('T')[0]}.csv`, data);
    } else if (activeMode === 'demand') {
      const data = filteredDemand.map((r) => ({
        'S/N': r.sn,
        'Plant': r.plant,
        'Material Code': r.materialCode,
        'Item Description': r.itemDescription,
        'Unit Price': r.unitPrice,
        'Committed Qty': r.committedQty,
        'Delivered Qty': r.deliveredQty,
        'Remain Qty': r.remainQty !== undefined ? r.remainQty : r.committedQty - r.deliveredQty,
        'Delivery Amount': r.deliveryAmount !== undefined ? r.deliveryAmount : r.deliveredQty * r.unitPrice,
        'Status': r.status
      }));
      downloadCSV(`EPSS_Committed_Demand_${new Date().toISOString().split('T')[0]}.csv`, data);
    } else {
      const data = filteredDelivery.map((r, idx) => ({
        '#': idx + 1,
        'Delivery Ref': r.deliveryRef,
        'Contract #': r.contractNumber,
        'Description': r.itemDescription,
        'Origin Hub': r.originHub,
        'Destination': r.destinationFacility,
        'Region': r.destinationRegion,
        'Dispatched': r.dispatchedQty,
        'Received': r.receivedQty,
        'Waybill': r.waybillNumber,
        'Condition': r.deliveryCondition
      }));
      downloadCSV(`EPSS_CDSS_Delivery_Status_${new Date().toISOString().split('T')[0]}.csv`, data);
    }
  };

  return (
    <div className="space-y-4">
      {/* 3 Sub-View Switcher Pills */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-900 border border-slate-800 p-1.5 rounded-2xl shadow-md">
        <button
          onClick={() => onSelectSubTab?.('cdss-procurement-status')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeMode === 'procurement'
              ? 'bg-amber-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <ShoppingBag className="w-4 h-4 text-amber-300" />
          <span>CDSS Procurement Status</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-950/60 text-amber-300">
            {procurementRecords.length} Tenders
          </span>
        </button>

        <button
          onClick={() => onSelectSubTab?.('cdss-committed-demand')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeMode === 'demand'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Target className="w-4 h-4 text-indigo-300" />
          <span>Committed Demand Management</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-950/60 text-indigo-300">
            {avgDemandFulfillment}% Met
          </span>
        </button>

        <button
          onClick={() => onSelectSubTab?.('cdss-delivery-status')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeMode === 'delivery'
              ? 'bg-teal-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Truck className="w-4 h-4 text-teal-300" />
          <span>CDSS Delivery Status</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-950/60 text-teal-300">
            {totalDelivered} / {totalDispatched} Delivered
          </span>
        </button>
      </div>

      {/* Dedicated Mode-Specific KPI Strip */}
      {activeMode === 'procurement' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Total CDSS Procurement Value</div>
              <div className="text-xl font-black text-amber-400 mt-0.5 font-mono">{formatCurrency(totalProcurementValETB)}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">{procurementRecords.length} Active Contracts</div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-950/60 border border-amber-800/40 text-amber-400">
              <CircleDollarSign className="w-5 h-5" />
            </div>
          </div>
          <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Active Tenders &amp; POs</div>
              <div className="text-xl font-black text-white mt-0.5 font-mono">{procurementRecords.length}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">CDSS Procurement Status View</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-amber-300">
              <ShoppingBag className="w-5 h-5" />
            </div>
          </div>
          <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Completed Contracts</div>
              <div className="text-xl font-black text-emerald-400 mt-0.5 font-mono">
                {procurementRecords.filter(r => r.procurementStage === 'Completed').length}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">100% cleared &amp; delivered</div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-800/40 text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {activeMode === 'demand' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Committed National Demand</div>
              <div className="text-xl font-black text-indigo-400 mt-0.5 font-mono">{totalDemandUnits} Units</div>
              <div className="text-[10px] text-indigo-400/80 mt-0.5">Delivered: {totalDeliveredDemandUnits} Units</div>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-950/60 border border-indigo-800/40 text-indigo-400">
              <Target className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Demand Fulfillment Rate</div>
              <div className="text-xl font-black text-emerald-400 mt-0.5 font-mono">{avgDemandFulfillment}%</div>
              <div className="text-[10px] text-emerald-400/80 mt-0.5">Target: 85% SLA</div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-800/40 text-emerald-400">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Committed Demand Records</div>
              <div className="text-xl font-black text-white mt-0.5 font-mono">{demandRecords.length}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">Committed Demand Management View</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-indigo-300">
              <Building2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {activeMode === 'delivery' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">CDSS Dispatched &amp; Arrived</div>
              <div className="text-xl font-black text-teal-400 mt-0.5 font-mono">{totalDelivered} Units</div>
              <div className="text-[10px] text-teal-400/80 mt-0.5">In-Transit: {totalDispatched - totalDelivered} Units</div>
            </div>
            <div className="p-2.5 rounded-xl bg-teal-950/60 border border-teal-800/40 text-teal-400">
              <Truck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Total Dispatched Units</div>
              <div className="text-xl font-black text-white mt-0.5 font-mono">{totalDispatched} Units</div>
              <div className="text-[10px] text-slate-500 mt-0.5">{deliveryRecords.length} Waybill Records</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-teal-300">
              <Boxes className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Delivery Receipt Rate</div>
              <div className="text-xl font-black text-emerald-400 mt-0.5 font-mono">
                {totalDispatched > 0 ? Math.round((totalDelivered / totalDispatched) * 100) : 0}%
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">CDSS Delivery Status View</div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-800/40 text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* Visual Chart for CDSS Procurement Pipeline */}
      {activeMode === 'procurement' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-md">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                Procurement Pipeline Stage Distribution
              </h3>
            </div>
            <span className="text-[10px] font-mono text-amber-400 bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-800">
              Procurement Lifecycle
            </span>
          </div>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={procurementStageChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
                <XAxis dataKey="stage" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={10} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '11px' }}
                />
                <Bar dataKey="count" name="Active Tenders" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Search Input & Toolbar Actions */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={
              activeMode === 'procurement'
                ? 'Search tender, contract, supplier, item...'
                : activeMode === 'demand'
                ? 'Search plant, material code, item, status...'
                : 'Search delivery ref, facility, waybill...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeMode === 'demand' && onUploadCommittedDemandData && (
            <button
              type="button"
              onClick={() => setIsUploadModalOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Excel / CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>Export CSV</span>
          </button>
          {activeMode === 'demand' && committedDemandRecords.length > 0 && onClearCommittedDemandData && isAdmin && (
            <button
              type="button"
              onClick={onClearCommittedDemandData}
              className="px-2.5 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800/70 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
          <div className="text-xs text-slate-400 font-mono pl-1">
            Showing {
              activeMode === 'procurement'
                ? filteredProcurement.length
                : activeMode === 'demand'
                ? filteredDemand.length
                : filteredDelivery.length
            } Records
          </div>
        </div>
      </div>

      {/* Mode 1: CDSS Procurement Status Table */}
      {activeMode === 'procurement' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-950 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Tender Ref & Contract</th>
                  <th className="py-3 px-4">Medical Device / Category</th>
                  <th className="py-3 px-4">Supplier & Method</th>
                  <th className="py-3 px-4 text-center">Procurement Stage</th>
                  <th className="py-3 px-4 text-center">Units (Delivered / Contract)</th>
                  <th className="py-3 px-4 text-right">Contract Value (ETB)</th>
                  <th className="py-3 px-4">Funding Source</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {filteredProcurement.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      No CDSS procurement records match current search.
                    </td>
                  </tr>
                ) : (
                  filteredProcurement.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-amber-400">{r.tenderRef}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{r.contractNumber}</div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-bold text-white">{r.itemDescription}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{r.materialCode} • {r.category}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-200">{r.supplierName}</div>
                        <div className="text-[10px] text-slate-400">{r.procurementMethod}</div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          r.procurementStage === 'Completed'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            : r.procurementStage === 'In-Transit to Port' || r.procurementStage === 'Customs Cleared'
                            ? 'bg-teal-950 text-teal-300 border border-teal-800'
                            : r.procurementStage === 'Awarded / Contract Signed' || r.procurementStage === 'PO Issued'
                            ? 'bg-indigo-950 text-indigo-300 border border-indigo-800'
                            : 'bg-amber-950 text-amber-300 border border-amber-800'
                        }`}>
                          {r.procurementStage}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-mono">
                        <span className="font-bold text-emerald-400">{r.quantityDelivered}</span>
                        <span className="text-slate-500"> / </span>
                        <span className="text-white">{r.quantityContracted}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-amber-400">
                        {formatCurrency(r.totalContractETB)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-200 font-semibold">{r.budgetSource}</div>
                        <div className="text-[10px] text-slate-400 font-mono">LC: {r.lcStatus}</div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => setSelectedRecord(r)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[10px] font-bold transition cursor-pointer border border-slate-700 shadow-xs"
                        >
                          Dossier
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mode 2: Committed Demand Management Table */}
      {activeMode === 'demand' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-950 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3 text-center w-12">S/N</th>
                  <th className="py-3 px-3">Plant</th>
                  <th className="py-3 px-3">Material Code</th>
                  <th className="py-3 px-3">Item Description</th>
                  <th className="py-3 px-3 text-right">Unit Price</th>
                  <th className="py-3 px-3 text-center">Committed Qty</th>
                  <th className="py-3 px-3 text-center">Delivered Qty</th>
                  <th className="py-3 px-3 text-center">Remain Qty</th>
                  <th className="py-3 px-3 text-right">Delivery Amount</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {filteredDemand.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2.5">
                        <span>
                          {demandRecords.length === 0
                            ? 'No Committed Demand data uploaded yet. Upload your spreadsheet in Data Upload Center or click below.'
                            : 'No committed demand records match search.'}
                        </span>
                        {demandRecords.length === 0 && onUploadCommittedDemandData && (
                          <button
                            type="button"
                            onClick={() => setIsUploadModalOpen(true)}
                            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Upload Committed Demand Data</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredDemand.map((d) => {
                    const remainQty = d.remainQty !== undefined ? d.remainQty : d.committedQty - d.deliveredQty;
                    const deliveryAmount = d.deliveryAmount !== undefined ? d.deliveryAmount : d.deliveredQty * d.unitPrice;
                    return (
                      <tr key={d.id} className="hover:bg-slate-800/40 transition">
                        <td className="py-3 px-3 text-center font-mono text-slate-400">{d.sn}</td>
                        <td className="py-3 px-3 font-mono font-bold text-indigo-400">{d.plant}</td>
                        <td className="py-3 px-3 font-mono text-slate-200">{d.materialCode}</td>
                        <td className="py-3 px-3 font-semibold text-white max-w-xs">{d.itemDescription}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-200">
                          {d.unitPrice ? formatCurrency(d.unitPrice) : '-'}
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-white">{d.committedQty}</td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-emerald-400">{d.deliveredQty}</td>
                        <td className={`py-3 px-3 text-center font-mono font-bold ${remainQty > 0 ? 'text-amber-400' : 'text-slate-400'}`}>
                          {remainQty}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-emerald-400">
                          {deliveryAmount ? formatCurrency(deliveryAmount) : '-'}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            d.status === 'Delivered'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                              : d.status === 'Over Delivered'
                              ? 'bg-cyan-950 text-cyan-300 border border-cyan-800'
                              : d.status === 'Partial'
                              ? 'bg-amber-950 text-amber-300 border border-amber-800'
                              : 'bg-rose-950 text-rose-300 border border-rose-800'
                          }`}>
                            {d.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            onClick={() => setSelectedRecord(d)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 text-[10px] font-bold transition cursor-pointer border border-slate-700 shadow-xs"
                          >
                            Details
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mode 3: CDSS Delivery Status Table */}
      {activeMode === 'delivery' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-950 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Delivery Ref & Waybill</th>
                  <th className="py-3 px-4">Equipment & Contract</th>
                  <th className="py-3 px-4">Origin Hub → Destination Facility</th>
                  <th className="py-3 px-4 text-center">Dispatched vs Received</th>
                  <th className="py-3 px-4 text-center">Delivery Fulfillment</th>
                  <th className="py-3 px-4">Carrier & Transit Date</th>
                  <th className="py-3 px-4 text-center">Condition Status</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {filteredDelivery.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      No delivery status records match search.
                    </td>
                  </tr>
                ) : (
                  filteredDelivery.map((del) => (
                    <tr key={del.id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-teal-400">{del.deliveryRef}</div>
                        <div className="text-[10px] text-slate-400 font-mono">WB: {del.waybillNumber}</div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-bold text-white">{del.itemDescription}</div>
                        <div className="text-[10px] text-slate-400 font-mono">Contract: {del.contractNumber}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-200">{del.destinationFacility}</div>
                        <div className="text-[10px] text-slate-400">From {del.originHub} • {del.destinationRegion}</div>
                      </td>
                      <td className="py-3 px-4 text-center font-mono">
                        <span className="font-bold text-emerald-400">{del.receivedQty}</span>
                        <span className="text-slate-500"> / </span>
                        <span className="text-white">{del.dispatchedQty} Units</span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-mono font-bold text-teal-400">{del.fulfillmentPercent}%</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-200 font-medium">{del.carrierName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">Dispatched: {del.dispatchDate}</div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          del.deliveryCondition === 'Full & Intact'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            : del.deliveryCondition === 'Under Verification'
                            ? 'bg-teal-950 text-teal-300 border border-teal-800'
                            : 'bg-amber-950 text-amber-300 border border-amber-800'
                        }`}>
                          {del.deliveryCondition}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => setSelectedRecord(del)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-300 text-[10px] font-bold transition cursor-pointer border border-slate-700 shadow-xs"
                        >
                          Waybill
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inspect Dossier Modal */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white">
                CDSS Record Dossier: {selectedRecord.tenderRef || selectedRecord.materialCode || selectedRecord.deliveryRef}
              </h3>
              <button
                onClick={() => setSelectedRecord(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[10px] text-slate-500 block">ITEM DESCRIPTION</span>
                  <span className="font-semibold text-white">{selectedRecord.itemDescription}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">MATERIAL CODE</span>
                  <span className="font-mono text-amber-400">{selectedRecord.materialCode}</span>
                </div>
                {selectedRecord.plant !== undefined && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">PLANT</span>
                    <span className="font-mono font-bold text-indigo-400">{selectedRecord.plant}</span>
                  </div>
                )}
                {selectedRecord.unitPrice !== undefined && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">UNIT PRICE</span>
                    <span className="font-mono text-slate-200">{selectedRecord.unitPrice ? formatCurrency(selectedRecord.unitPrice) : '-'}</span>
                  </div>
                )}
                {selectedRecord.committedQty !== undefined && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">COMMITTED QTY</span>
                    <span className="font-mono font-bold text-white">{formatNumber(selectedRecord.committedQty)}</span>
                  </div>
                )}
                {selectedRecord.deliveredQty !== undefined && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">DELIVERED QTY</span>
                    <span className="font-mono font-bold text-emerald-400">{formatNumber(selectedRecord.deliveredQty)}</span>
                  </div>
                )}
                {selectedRecord.remainQty !== undefined && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">REMAIN QTY</span>
                    <span className="font-mono font-bold text-amber-400">{formatNumber(selectedRecord.remainQty)}</span>
                  </div>
                )}
                {selectedRecord.deliveryAmount !== undefined && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">DELIVERY AMOUNT</span>
                    <span className="font-mono font-bold text-emerald-400">{selectedRecord.deliveryAmount ? formatCurrency(selectedRecord.deliveryAmount) : '-'}</span>
                  </div>
                )}
                {selectedRecord.status && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">STATUS</span>
                    <span className="font-bold text-cyan-300">{selectedRecord.status}</span>
                  </div>
                )}
                {selectedRecord.contractNumber && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">CONTRACT NUMBER</span>
                    <span className="font-mono text-slate-300">{selectedRecord.contractNumber}</span>
                  </div>
                )}
                {selectedRecord.supplierName && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">SUPPLIER</span>
                    <span className="text-slate-200">{selectedRecord.supplierName}</span>
                  </div>
                )}
                {selectedRecord.facilityName && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">HEALTH FACILITY</span>
                    <span className="text-slate-200 font-semibold">{selectedRecord.facilityName}</span>
                  </div>
                )}
                {selectedRecord.totalContractETB && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">TOTAL CONTRACT ETB</span>
                    <span className="font-mono font-bold text-amber-400">{formatCurrency(selectedRecord.totalContractETB)}</span>
                  </div>
                )}
                {selectedRecord.budgetApprovedETB && (
                  <div>
                    <span className="text-[10px] text-slate-500 block">APPROVED BUDGET</span>
                    <span className="font-mono font-bold text-emerald-400">{formatCurrency(selectedRecord.budgetApprovedETB)}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {isUploadModalOpen && onUploadCommittedDemandData && (
        <CommittedDemandUploadModal
          isOpen={isUploadModalOpen}
          onClose={() => setIsUploadModalOpen(false)}
          onUploadRecords={(records, mode, fileName) => {
            onUploadCommittedDemandData(records, mode, fileName);
            setIsUploadModalOpen(false);
          }}
        />
      )}
    </div>
  );
};
