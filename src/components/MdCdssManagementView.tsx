import React, { useState, useMemo } from 'react';
import {
  ShoppingBag,
  Target,
  Truck,
  Building2,
  CheckCircle2,
  Download,
  Search,
  TrendingUp,
  CircleDollarSign,
  Boxes,
  Upload,
  Trash2,
  Plus,
  Edit3,
  Eye,
  X
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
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

const HUB_NAMES_MAP: Record<string, string> = {
  HO01: 'Head Office',
  AA01: 'Addis Ababa 1',
  AA02: 'Addis Ababa 2',
  AD01: 'Adama',
  AR01: 'Arba Minch',
  AS01: 'Assosa',
  BD01: 'Bahir Dar',
  DD01: 'Dire Dawa',
  DS01: 'Dessie',
  GB01: 'Gambella',
  GD01: 'Gondar',
  HW01: 'Hawassa',
  JJ01: 'Jijiga',
  JM01: 'Jimma',
  KB01: 'Kebri Dehar',
  MK01: 'Mekelle',
  NG01: 'Negele',
  NK01: 'Nekemte',
  SH02: 'Shire',
  SM01: 'Semera'
};

const formatHubLabel = (plantCode: string): string => {
  const code = String(plantCode || '').trim().toUpperCase();
  if (!code) return 'Unspecified';
  const hubName = HUB_NAMES_MAP[code];
  return hubName ? `${code} · ${hubName}` : code;
};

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
  stageScope?: 'procurement' | 'inbound' | 'all';
  items?: MedicalDeviceItem[];
  committedDemandRecords?: CommittedDemandRecord[];
  supplyPlanRecords?: SupplyPlanRecord[];
  onUploadCommittedDemandData?: (records: CommittedDemandRecord[], mode?: 'append' | 'replace', fileName?: string) => void;
  onClearCommittedDemandData?: () => void;
  onAddCommittedDemandRecord?: (record: CommittedDemandRecord) => void;
  onUpdateCommittedDemandRecord?: (record: CommittedDemandRecord) => void;
  onDeleteCommittedDemandRecord?: (id: string) => void;
  isAdmin?: boolean;
  onSelectItem?: (item: MedicalDeviceItem) => void;
}

export const MdCdssManagementView: React.FC<MdCdssManagementViewProps> = ({
  currentSubTab = 'cdss-management',
  onSelectSubTab,
  stageScope = 'all',
  items = [],
  committedDemandRecords = [],
  supplyPlanRecords = [],
  onUploadCommittedDemandData,
  onClearCommittedDemandData,
  onAddCommittedDemandRecord,
  onUpdateCommittedDemandRecord,
  onDeleteCommittedDemandRecord,
  isAdmin = false
}) => {
  const [procurementRecords] = useState<CdssProcurementRecord[]>(SAMPLE_PROCUREMENT_DATA);
  const [deliveryRecords] = useState<CdssDeliveryRecord[]>(SAMPLE_DELIVERY_DATA);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHub, setSelectedHub] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  // Add / Edit Committed Demand Record Modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CommittedDemandRecord | null>(null);
  const [demandForm, setDemandForm] = useState<{
    sn: string;
    plant: string;
    materialCode: string;
    itemDescription: string;
    unitPrice: string;
    committedQty: string;
    deliveredQty: string;
    status: string;
  }>({
    sn: '',
    plant: 'AA01',
    materialCode: '',
    itemDescription: '',
    unitPrice: '',
    committedQty: '0',
    deliveredQty: '0',
    status: 'AUTO'
  });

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
    if (stageScope === 'inbound') return 'delivery';
    if (stageScope === 'procurement') {
      return currentSubTab === 'cdss-committed-demand' ? 'demand' : 'procurement';
    }
    if (currentSubTab === 'cdss-procurement-status') return 'procurement';
    if (currentSubTab === 'cdss-committed-demand') return 'demand';
    if (currentSubTab === 'cdss-delivery-status') return 'delivery';
    return 'procurement';
  }, [currentSubTab, stageScope]);

  // Distinct Hubs / Plants present in Committed Demand records
  const availableHubs = useMemo(() => {
    const counts = new Map<string, number>();
    demandRecords.forEach((r) => {
      const code = String(r.plant || '').trim().toUpperCase() || 'AA01';
      counts.set(code, (counts.get(code) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([code, count]) => ({ code, count, label: formatHubLabel(code) }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [demandRecords]);

  // Filtered lists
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
    const q = searchQuery.trim().toLowerCase();
    return demandRecords.filter((r) => {
      const plantCode = String(r.plant || '').trim().toUpperCase();
      if (selectedHub !== 'ALL' && plantCode !== selectedHub) return false;
      if (selectedStatus !== 'ALL' && String(r.status || '').toLowerCase() !== selectedStatus.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        String(r.plant || '').toLowerCase().includes(q) ||
        (HUB_NAMES_MAP[plantCode] || '').toLowerCase().includes(q) ||
        String(r.materialCode || '').toLowerCase().includes(q) ||
        String(r.itemDescription || '').toLowerCase().includes(q) ||
        String(r.status || '').toLowerCase().includes(q)
      );
    });
  }, [demandRecords, searchQuery, selectedHub, selectedStatus]);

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

  // Aggregated KPIs (dynamic with active hub/status filter on demand)
  const totalProcurementValETB = useMemo(
    () => procurementRecords.reduce((acc, r) => acc + r.totalContractETB, 0),
    [procurementRecords]
  );

  const totalDemandUnits = useMemo(
    () => filteredDemand.reduce((acc, r) => acc + Number(r.committedQty || 0), 0),
    [filteredDemand]
  );

  const totalDeliveredDemandUnits = useMemo(
    () => filteredDemand.reduce((acc, r) => acc + Number(r.deliveredQty || 0), 0),
    [filteredDemand]
  );

  const totalRemainDemandUnits = useMemo(
    () => filteredDemand.reduce((acc, r) => acc + Number(r.remainQty !== undefined ? r.remainQty : r.committedQty - r.deliveredQty), 0),
    [filteredDemand]
  );

  const totalDeliveryAmountETB = useMemo(
    () => filteredDemand.reduce((acc, r) => acc + Number(r.deliveryAmount !== undefined ? r.deliveryAmount : r.deliveredQty * r.unitPrice), 0),
    [filteredDemand]
  );

  const allDemandCommittedUnits = useMemo(
    () => demandRecords.reduce((acc, r) => acc + Number(r.committedQty || 0), 0),
    [demandRecords]
  );

  const allDemandDeliveredUnits = useMemo(
    () => demandRecords.reduce((acc, r) => acc + Number(r.deliveredQty || 0), 0),
    [demandRecords]
  );

  const pillDemandFulfillment = useMemo(
    () => (allDemandCommittedUnits > 0 ? Math.round((allDemandDeliveredUnits / allDemandCommittedUnits) * 100) : 0),
    [allDemandDeliveredUnits, allDemandCommittedUnits]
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

  // Add / Edit / Delete handlers that work cleanly whether source is committedDemandRecords or derived supplyPlanRecords
  const openAddDemandModal = () => {
    setEditingRecord(null);
    setDemandForm({
      sn: String(demandRecords.length + 1),
      plant: selectedHub !== 'ALL' ? selectedHub : 'AA01',
      materialCode: '',
      itemDescription: '',
      unitPrice: '0',
      committedQty: '0',
      deliveredQty: '0',
      status: 'AUTO'
    });
    setIsEditModalOpen(true);
  };

  const openEditDemandModal = (rec: CommittedDemandRecord) => {
    setEditingRecord(rec);
    setDemandForm({
      sn: String(rec.sn ?? ''),
      plant: String(rec.plant || 'AA01'),
      materialCode: String(rec.materialCode || ''),
      itemDescription: String(rec.itemDescription || ''),
      unitPrice: String(rec.unitPrice ?? 0),
      committedQty: String(rec.committedQty ?? 0),
      deliveredQty: String(rec.deliveredQty ?? 0),
      status: String(rec.status || 'AUTO')
    });
    setIsEditModalOpen(true);
  };

  const handleSaveDemandModal = (e: React.FormEvent) => {
    e.preventDefault();
    const committedQty = Math.max(0, Number(demandForm.committedQty) || 0);
    const deliveredQty = Math.max(0, Number(demandForm.deliveredQty) || 0);
    const unitPrice = Math.max(0, Number(demandForm.unitPrice) || 0);
    const remainQty = committedQty - deliveredQty;
    const deliveryAmount = deliveredQty * unitPrice;
    const resolvedStatus =
      demandForm.status === 'AUTO'
        ? resolveDerivedDemandStatus(committedQty, deliveredQty)
        : demandForm.status;

    const recordPayload: CommittedDemandRecord = {
      id: editingRecord?.id || `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sn: demandForm.sn.trim() || (editingRecord ? editingRecord.sn : demandRecords.length + 1),
      plant: demandForm.plant.trim().toUpperCase() || 'AA01',
      materialCode: demandForm.materialCode.trim(),
      itemDescription: demandForm.itemDescription.trim(),
      unitPrice,
      committedQty,
      deliveredQty,
      remainQty,
      deliveryAmount,
      status: resolvedStatus,
      uploadedAt: new Date().toISOString(),
      sourceFile: editingRecord?.sourceFile || 'Manual Entry'
    };

    const isDerivedMode = committedDemandRecords.length === 0 && demandRecords.length > 0;

    if (editingRecord) {
      if (isDerivedMode && onUploadCommittedDemandData) {
        const nextList = demandRecords.map(r => (r.id === editingRecord.id ? recordPayload : r));
        onUploadCommittedDemandData(nextList, 'replace', 'Committed Demand (Edited)');
      } else if (onUpdateCommittedDemandRecord) {
        onUpdateCommittedDemandRecord(recordPayload);
      }
    } else {
      if (isDerivedMode && onUploadCommittedDemandData) {
        onUploadCommittedDemandData([recordPayload, ...demandRecords], 'replace', 'Committed Demand (Manual Entry)');
      } else if (onAddCommittedDemandRecord) {
        onAddCommittedDemandRecord(recordPayload);
      } else if (onUploadCommittedDemandData) {
        onUploadCommittedDemandData([recordPayload], 'append', 'Manual Entry');
      }
    }

    setIsEditModalOpen(false);
    setEditingRecord(null);
  };

  const handleDeleteDemandRow = (rec: CommittedDemandRecord) => {
    if (!window.confirm(`Delete row "${rec.itemDescription || rec.materialCode}" (${rec.plant})?`)) {
      return;
    }
    const isDerivedMode = committedDemandRecords.length === 0 && demandRecords.length > 0;
    if (isDerivedMode && onUploadCommittedDemandData) {
      const nextList = demandRecords.filter(r => r.id !== rec.id);
      onUploadCommittedDemandData(nextList, 'replace', 'Committed Demand (Updated)');
    } else if (onDeleteCommittedDemandRecord) {
      onDeleteCommittedDemandRecord(rec.id);
    }
  };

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

  const formCommitted = Math.max(0, Number(demandForm.committedQty) || 0);
  const formDelivered = Math.max(0, Number(demandForm.deliveredQty) || 0);
  const formUnitPrice = Math.max(0, Number(demandForm.unitPrice) || 0);
  const formRemainPreview = formCommitted - formDelivered;
  const formAmountPreview = formDelivered * formUnitPrice;

  return (
    <div className="space-y-4 bg-slate-50/90 border border-slate-200 p-4 shadow-xs">
      {/* Sub-View Switcher Tabs scoped cleanly by Stage */}
      <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-300 p-1.5 shadow-2xs">
        {stageScope !== 'inbound' && (
          <button
            type="button"
            onClick={() => onSelectSubTab?.('cdss-procurement-status')}
            className={`px-3.5 py-2 text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 border ${
              activeMode === 'procurement'
                ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <ShoppingBag className={`w-4 h-4 ${activeMode === 'procurement' ? 'text-amber-100' : 'text-amber-600'}`} />
            <span>CDSS Procurement Status</span>
            <span className={`text-[11px] font-mono tabular-nums ${activeMode === 'procurement' ? 'text-amber-100' : 'text-slate-500'}`}>
              · {procurementRecords.length} Tenders
            </span>
          </button>
        )}

        {stageScope !== 'inbound' && (
          <button
            type="button"
            onClick={() => onSelectSubTab?.('cdss-committed-demand')}
            className={`px-3.5 py-2 text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 border ${
              activeMode === 'demand'
                ? 'bg-[#0b6fb8] text-white border-[#095d9b] shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Target className={`w-4 h-4 ${activeMode === 'demand' ? 'text-cyan-100' : 'text-[#0b6fb8]'}`} />
            <span>Committed Demand Management</span>
            <span className={`text-[11px] font-mono tabular-nums ${activeMode === 'demand' ? 'text-cyan-100' : 'text-slate-500'}`}>
              · {pillDemandFulfillment}% Met
            </span>
          </button>
        )}

        {stageScope !== 'procurement' && (
          <button
            type="button"
            onClick={() => onSelectSubTab?.('cdss-delivery-status')}
            className={`px-3.5 py-2 text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 border ${
              activeMode === 'delivery'
                ? 'bg-teal-700 text-white border-teal-800 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Truck className={`w-4 h-4 ${activeMode === 'delivery' ? 'text-teal-100' : 'text-teal-600'}`} />
            <span>CDSS Delivery Status</span>
            <span className={`text-[11px] font-mono tabular-nums ${activeMode === 'delivery' ? 'text-teal-100' : 'text-slate-500'}`}>
              · {totalDelivered} / {totalDispatched} Delivered
            </span>
          </button>
        )}
      </div>

      {/* Dedicated Mode-Specific KPI Strip */}
      {activeMode === 'procurement' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="bg-white border border-slate-300 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Total CDSS Procurement Value</div>
              <div className="text-xl font-black text-amber-700 mt-0.5 font-mono tabular-nums">{formatCurrency(totalProcurementValETB)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{procurementRecords.length} Active Contracts</div>
            </div>
            <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-700">
              <CircleDollarSign className="w-5 h-5" />
            </div>
          </div>
          <div className="bg-white border border-slate-300 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Active Tenders &amp; POs</div>
              <div className="text-xl font-black text-slate-900 mt-0.5 font-mono tabular-nums">{procurementRecords.length}</div>
            </div>
            <div className="p-2.5 bg-slate-100 border border-slate-300 text-amber-700">
              <ShoppingBag className="w-5 h-5" />
            </div>
          </div>
          <div className="bg-white border border-slate-300 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Completed Contracts</div>
              <div className="text-xl font-black text-emerald-700 mt-0.5 font-mono tabular-nums">
                {procurementRecords.filter(r => r.procurementStage === 'Completed').length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">100% cleared &amp; delivered</div>
            </div>
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {activeMode === 'demand' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="bg-white border border-slate-300 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">
                {selectedHub === 'ALL' ? 'Committed National Demand' : `Committed Demand (${formatHubLabel(selectedHub)})`}
              </div>
              <div className="text-xl font-black text-[#0b6fb8] mt-0.5 font-mono tabular-nums">
                {formatNumber(totalDemandUnits)} Units
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5 font-mono tabular-nums">
                Delivered: <span className="font-bold text-emerald-700">{formatNumber(totalDeliveredDemandUnits)}</span> · Remain: <span className="font-bold text-amber-700">{formatNumber(totalRemainDemandUnits)}</span>
              </div>
            </div>
            <div className="p-2.5 bg-sky-50 border border-sky-200 text-[#0b6fb8]">
              <Target className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-slate-300 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Demand Fulfillment Rate</div>
              <div className="text-xl font-black text-emerald-700 mt-0.5 font-mono tabular-nums">{avgDemandFulfillment}%</div>
              <div className="text-[11px] text-slate-600 mt-0.5 font-mono tabular-nums">
                Value: {totalDeliveryAmountETB > 0 ? formatCurrency(totalDeliveryAmountETB) : '0 ETB'}
              </div>
            </div>
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-slate-300 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Committed Demand Records</div>
              <div className="text-xl font-black text-slate-900 mt-0.5 font-mono tabular-nums">{formatNumber(filteredDemand.length)}</div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                {availableHubs.length} {availableHubs.length === 1 ? 'Hub' : 'Hubs'} · Total {formatNumber(demandRecords.length)} rows
              </div>
            </div>
            <div className="p-2.5 bg-slate-100 border border-slate-300 text-slate-700">
              <Building2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {activeMode === 'delivery' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="bg-white border border-slate-300 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">CDSS Dispatched &amp; Arrived</div>
              <div className="text-xl font-black text-teal-700 mt-0.5 font-mono tabular-nums">{totalDelivered} Units</div>
              <div className="text-[11px] text-slate-600 mt-0.5">In-Transit: {totalDispatched - totalDelivered} Units</div>
            </div>
            <div className="p-2.5 bg-teal-50 border border-teal-200 text-teal-700">
              <Truck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-slate-300 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Total Dispatched Units</div>
              <div className="text-xl font-black text-slate-900 mt-0.5 font-mono tabular-nums">{totalDispatched} Units</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{deliveryRecords.length} Waybill Records</div>
            </div>
            <div className="p-2.5 bg-slate-100 border border-slate-300 text-teal-700">
              <Boxes className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-slate-300 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Delivery Receipt Rate</div>
              <div className="text-xl font-black text-emerald-700 mt-0.5 font-mono tabular-nums">
                {totalDispatched > 0 ? Math.round((totalDelivered / totalDispatched) * 100) : 0}%
              </div>
            </div>
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* Visual Chart for CDSS Procurement Pipeline */}
      {activeMode === 'procurement' && (
        <div className="bg-white border border-slate-300 p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Procurement Pipeline Stage Distribution
            </h3>
            <span className="text-[11px] font-mono text-amber-700 font-semibold">
              Procurement Lifecycle
            </span>
          </div>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={procurementStageChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="stage" stroke="#64748b" fontSize={10} />
                <YAxis stroke="#64748b" fontSize={10} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', borderRadius: '0px', fontSize: '11px', color: '#0f172a' }}
                />
                <Bar dataKey="count" name="Active Tenders" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Search, Hub Filter & Toolbar Actions */}
      <div className="bg-white border border-slate-300 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          {/* Search Input */}
          <div className="relative w-full sm:w-72">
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
              className="w-full bg-slate-50 border border-slate-300 pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:border-[#0b6fb8]"
            />
          </div>

          {/* Hub Filter + Status Filter for Committed Demand */}
          {activeMode === 'demand' && (
            <>
              <div className="flex items-center border border-slate-300 bg-slate-50">
                <span className="px-2.5 py-1.5 text-[11px] font-bold text-slate-600 bg-slate-100 border-r border-slate-300 flex items-center gap-1 whitespace-nowrap">
                  <Building2 className="w-3.5 h-3.5 text-[#0b6fb8]" />
                  <span>Hub</span>
                </span>
                <select
                  aria-label="Filter by Hub"
                  value={selectedHub}
                  onChange={(e) => setSelectedHub(e.target.value)}
                  className="bg-white text-slate-900 text-xs font-semibold px-2.5 py-1.5 focus:outline-hidden cursor-pointer min-w-[165px]"
                >
                  <option value="ALL">All Hubs ({demandRecords.length})</option>
                  {availableHubs.map((hub) => (
                    <option key={hub.code} value={hub.code}>
                      {hub.label} ({hub.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center border border-slate-300 bg-slate-50">
                <span className="px-2.5 py-1.5 text-[11px] font-bold text-slate-600 bg-slate-100 border-r border-slate-300 whitespace-nowrap">
                  Status
                </span>
                <select
                  aria-label="Filter by Status"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="bg-white text-slate-900 text-xs font-semibold px-2.5 py-1.5 focus:outline-hidden cursor-pointer"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Partial">Partial</option>
                  <option value="Pending">Pending</option>
                  <option value="Over Delivered">Over Delivered</option>
                </select>
              </div>

              {(selectedHub !== 'ALL' || selectedStatus !== 'ALL' || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedHub('ALL');
                    setSelectedStatus('ALL');
                    setSearchQuery('');
                  }}
                  className="px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition cursor-pointer whitespace-nowrap"
                >
                  Reset Filters
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeMode === 'demand' && (
            <button
              type="button"
              onClick={openAddDemandModal}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Record</span>
            </button>
          )}
          {activeMode === 'demand' && onUploadCommittedDemandData && (
            <button
              type="button"
              onClick={() => setIsUploadModalOpen(true)}
              className="px-3 py-1.5 bg-[#0b6fb8] hover:bg-[#095d9b] text-white border border-[#08538a] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Excel / CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#0b6fb8]" />
            <span>Export CSV</span>
          </button>
          {activeMode === 'demand' && committedDemandRecords.length > 0 && onClearCommittedDemandData && isAdmin && (
            <button
              type="button"
              onClick={onClearCommittedDemandData}
              className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-xs font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
          <div className="text-xs text-slate-600 font-mono tabular-nums pl-1 whitespace-nowrap">
            Showing{' '}
            <strong className="text-slate-900">
              {activeMode === 'procurement'
                ? filteredProcurement.length
                : activeMode === 'demand'
                ? filteredDemand.length
                : filteredDelivery.length}
            </strong>{' '}
            Records
          </div>
        </div>
      </div>

      {/* Mode 1: CDSS Procurement Status Square Table */}
      {activeMode === 'procurement' && (
        <div className="bg-white border border-slate-300 rounded-none overflow-hidden shadow-sm">
          <div className="overflow-x-auto max-h-[650px] bg-white">
            <table className="w-full text-left text-xs text-slate-800 border-collapse border border-slate-300">
              <thead className="bg-slate-100 text-slate-800 border-b-2 border-slate-300 text-[11px] font-bold uppercase tracking-wider sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Tender Ref &amp; Contract</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Medical Device / Category</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Supplier &amp; Method</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-center whitespace-nowrap">Procurement Stage</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-center whitespace-nowrap">Units (Delivered / Contract)</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-right whitespace-nowrap">Contract Value (ETB)</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Funding Source</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-800 text-[11px]">
                {filteredProcurement.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500 border-b border-slate-200">
                      No CDSS procurement records match current search.
                    </td>
                  </tr>
                ) : (
                  filteredProcurement.map((r) => (
                    <tr key={r.id} className="even:bg-slate-50/70 hover:bg-amber-50/40 transition-colors">
                      <td className="py-2.5 px-3 border-r border-b border-slate-200">
                        <div className="font-mono font-bold text-amber-700">{r.tenderRef}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{r.contractNumber}</div>
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200 max-w-xs">
                        <div className="font-semibold text-slate-900">{r.itemDescription}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{r.materialCode} · {r.category}</div>
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200">
                        <div className="font-semibold text-slate-800">{r.supplierName}</div>
                        <div className="text-[10px] text-slate-500">{r.procurementMethod}</div>
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 text-[10px] font-bold border inline-block ${
                          r.procurementStage === 'Completed'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : r.procurementStage === 'In-Transit to Port' || r.procurementStage === 'Customs Cleared'
                            ? 'bg-teal-50 text-teal-800 border-teal-300'
                            : r.procurementStage === 'Awarded / Contract Signed' || r.procurementStage === 'PO Issued'
                            ? 'bg-sky-50 text-sky-800 border-sky-300'
                            : 'bg-amber-50 text-amber-800 border-amber-300'
                        }`}>
                          {r.procurementStage}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200 text-center font-mono tabular-nums whitespace-nowrap">
                        <span className="font-bold text-emerald-700">{r.quantityDelivered}</span>
                        <span className="text-slate-400"> / </span>
                        <span className="text-slate-900 font-semibold">{r.quantityContracted}</span>
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200 text-right font-mono tabular-nums font-bold text-amber-700 whitespace-nowrap">
                        {formatCurrency(r.totalContractETB)}
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200">
                        <div className="text-slate-800 font-semibold">{r.budgetSource}</div>
                        <div className="text-[10px] text-slate-500 font-mono">LC: {r.lcStatus}</div>
                      </td>
                      <td className="py-2.5 px-3 border-b border-slate-200 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(r)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-bold transition cursor-pointer border border-slate-300"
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

      {/* Mode 2: Committed Demand Management Square Grid Table */}
      {activeMode === 'demand' && (
        <div className="bg-white border border-slate-300 rounded-none overflow-hidden shadow-sm">
          <div className="overflow-x-auto max-h-[680px] bg-white">
            <table className="w-full text-left text-xs text-slate-800 border-collapse border border-slate-300">
              <thead className="bg-slate-100 text-slate-800 border-b-2 border-slate-300 text-[11px] font-bold uppercase tracking-wider sticky top-0 z-10 select-none">
                <tr>
                  <th className="py-2.5 px-3 text-center w-12 border-r border-slate-300 whitespace-nowrap">S/N</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Plant / Hub</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Material Code</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 min-w-[230px]">Item Description</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-300 whitespace-nowrap">Unit Price</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-300 whitespace-nowrap">Committed Qty</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-300 whitespace-nowrap">Delivered Qty</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-300 whitespace-nowrap">Remain Qty</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-300 whitespace-nowrap">Delivery Amount</th>
                  <th className="py-2.5 px-3 text-center border-r border-slate-300 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap bg-slate-100">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-800 text-[11px]">
                {filteredDemand.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-12 text-center text-slate-500 border-b border-slate-200">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <span>
                          {demandRecords.length === 0
                            ? 'No Committed Demand Records Yet'
                            : 'No committed demand records match the selected filters.'}
                        </span>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={openAddDemandModal}
                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add First Record</span>
                          </button>
                          {demandRecords.length === 0 && onUploadCommittedDemandData && (
                            <button
                              type="button"
                              onClick={() => setIsUploadModalOpen(true)}
                              className="px-3.5 py-1.5 bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload Committed Demand Data</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredDemand.map((d, idx) => {
                    const remainQty = d.remainQty !== undefined ? d.remainQty : d.committedQty - d.deliveredQty;
                    const deliveryAmount = d.deliveryAmount !== undefined ? d.deliveryAmount : d.deliveredQty * d.unitPrice;
                    const plantCode = String(d.plant || 'AA01').trim().toUpperCase();
                    const hubTitle = HUB_NAMES_MAP[plantCode] ? `${plantCode} - ${HUB_NAMES_MAP[plantCode]}` : plantCode;
                    const statusLower = String(d.status || '').toLowerCase();

                    const statusClass =
                      statusLower === 'delivered'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : statusLower === 'over delivered'
                        ? 'bg-sky-50 text-sky-800 border-sky-300'
                        : statusLower === 'partial'
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-rose-50 text-rose-800 border-rose-300';

                    return (
                      <tr key={d.id} className="even:bg-slate-50/70 hover:bg-sky-50/50 transition-colors">
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-600 border-r border-b border-slate-200 bg-slate-50/70 font-semibold select-none">
                          {d.sn || idx + 1}
                        </td>
                        <td
                          className="py-2.5 px-3 border-r border-b border-slate-200 whitespace-nowrap"
                          title={hubTitle}
                        >
                          <span className="font-mono font-bold text-[#0b6fb8]">{plantCode}</span>
                          {HUB_NAMES_MAP[plantCode] && (
                            <span className="text-[10px] text-slate-500 ml-1.5">{HUB_NAMES_MAP[plantCode]}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 border-r border-b border-slate-200 whitespace-nowrap">
                          {d.materialCode || '-'}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900 border-r border-b border-slate-200 max-w-xs">
                          <div className="truncate" title={d.itemDescription}>
                            {d.itemDescription || '-'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 border-r border-b border-slate-200 whitespace-nowrap">
                          {d.unitPrice ? formatCurrency(d.unitPrice) : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 border-r border-b border-slate-200 whitespace-nowrap">
                          {formatNumber(d.committedQty)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 border-r border-b border-slate-200 whitespace-nowrap">
                          {formatNumber(d.deliveredQty)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold border-r border-b border-slate-200 whitespace-nowrap ${
                            remainQty > 0 ? 'text-amber-700' : remainQty < 0 ? 'text-sky-700' : 'text-slate-500'
                          }`}
                        >
                          {formatNumber(remainQty)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 border-r border-b border-slate-200 whitespace-nowrap">
                          {deliveryAmount ? formatCurrency(deliveryAmount) : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center border-r border-b border-slate-200 whitespace-nowrap">
                          <span className={`px-2 py-0.5 text-[10px] font-bold border inline-block whitespace-nowrap ${statusClass}`}>
                            {d.status || 'Pending'}
                          </span>
                        </td>
                        <td className="py-2 px-2.5 text-center border-b border-slate-200 whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditDemandModal(d)}
                              title="Edit Row"
                              className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={openAddDemandModal}
                              title="Add New Row"
                              className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedRecord(d)}
                              title="View Details"
                              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDemandRow(d)}
                              title="Delete Row"
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredDemand.length > 0 && (
                <tfoot className="bg-slate-100 text-slate-900 font-bold text-[11px] border-t-2 border-slate-300 sticky bottom-0 z-10">
                  <tr>
                    <td className="py-2.5 px-3 text-center border-r border-slate-300 font-mono text-slate-600">&Sigma;</td>
                    <td colSpan={4} className="py-2.5 px-3 border-r border-slate-300 text-slate-800 uppercase tracking-wide">
                      Totals ({formatNumber(filteredDemand.length)} {filteredDemand.length === 1 ? 'Row' : 'Rows'})
                      {selectedHub !== 'ALL' ? ` · ${formatHubLabel(selectedHub)}` : ''}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums border-r border-slate-300 text-slate-900 whitespace-nowrap">
                      {formatNumber(totalDemandUnits)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums border-r border-slate-300 text-emerald-700 whitespace-nowrap">
                      {formatNumber(totalDeliveredDemandUnits)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums border-r border-slate-300 text-amber-700 whitespace-nowrap">
                      {formatNumber(totalRemainDemandUnits)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums border-r border-slate-300 text-emerald-700 whitespace-nowrap">
                      {totalDeliveryAmountETB ? formatCurrency(totalDeliveryAmountETB) : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-center border-r border-slate-300 font-mono tabular-nums text-[#0b6fb8] whitespace-nowrap">
                      {avgDemandFulfillment}% Met
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={openAddDemandModal}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Row</span>
                      </button>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Mode 3: CDSS Delivery Status Square Table */}
      {activeMode === 'delivery' && (
        <div className="bg-white border border-slate-300 rounded-none overflow-hidden shadow-sm">
          <div className="overflow-x-auto max-h-[650px] bg-white">
            <table className="w-full text-left text-xs text-slate-800 border-collapse border border-slate-300">
              <thead className="bg-slate-100 text-slate-800 border-b-2 border-slate-300 text-[11px] font-bold uppercase tracking-wider sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Delivery Ref &amp; Waybill</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Equipment &amp; Contract</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Origin Hub &rarr; Destination Facility</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-center whitespace-nowrap">Dispatched vs Received</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-center whitespace-nowrap">Delivery Fulfillment</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Carrier &amp; Transit Date</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-center whitespace-nowrap">Condition Status</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-800 text-[11px]">
                {filteredDelivery.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500 border-b border-slate-200">
                      No delivery status records match search.
                    </td>
                  </tr>
                ) : (
                  filteredDelivery.map((del) => (
                    <tr key={del.id} className="even:bg-slate-50/70 hover:bg-teal-50/40 transition-colors">
                      <td className="py-2.5 px-3 border-r border-b border-slate-200">
                        <div className="font-mono font-bold text-teal-700">{del.deliveryRef}</div>
                        <div className="text-[10px] text-slate-500 font-mono">WB: {del.waybillNumber}</div>
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200 max-w-xs">
                        <div className="font-semibold text-slate-900">{del.itemDescription}</div>
                        <div className="text-[10px] text-slate-500 font-mono">Contract: {del.contractNumber}</div>
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200">
                        <div className="font-semibold text-slate-800">{del.destinationFacility}</div>
                        <div className="text-[10px] text-slate-500">From {del.originHub} · {del.destinationRegion}</div>
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200 text-center font-mono tabular-nums whitespace-nowrap">
                        <span className="font-bold text-emerald-700">{del.receivedQty}</span>
                        <span className="text-slate-400"> / </span>
                        <span className="text-slate-900 font-semibold">{del.dispatchedQty} Units</span>
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200 text-center font-mono tabular-nums font-bold text-teal-700 whitespace-nowrap">
                        {del.fulfillmentPercent}%
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200">
                        <div className="text-slate-800 font-medium">{del.carrierName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">Dispatched: {del.dispatchDate}</div>
                      </td>
                      <td className="py-2.5 px-3 border-r border-b border-slate-200 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 text-[10px] font-bold border inline-block ${
                          del.deliveryCondition === 'Full & Intact'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : del.deliveryCondition === 'Under Verification'
                            ? 'bg-teal-50 text-teal-800 border-teal-300'
                            : 'bg-amber-50 text-amber-800 border-amber-300'
                        }`}>
                          {del.deliveryCondition}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 border-b border-slate-200 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(del)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-teal-800 text-[10px] font-bold transition cursor-pointer border border-slate-300"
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
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 max-w-xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                CDSS Record Dossier: {selectedRecord.tenderRef || selectedRecord.materialCode || selectedRecord.deliveryRef}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 p-3.5 border border-slate-200 space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 block">ITEM DESCRIPTION</span>
                  <span className="font-semibold text-slate-900">{selectedRecord.itemDescription}</span>
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 block">MATERIAL CODE</span>
                  <span className="font-mono font-bold text-amber-700">{selectedRecord.materialCode}</span>
                </div>
                {selectedRecord.plant !== undefined && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">PLANT / HUB</span>
                    <span className="font-mono font-bold text-[#0b6fb8]">{formatHubLabel(selectedRecord.plant)}</span>
                  </div>
                )}
                {selectedRecord.unitPrice !== undefined && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">UNIT PRICE</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {selectedRecord.unitPrice ? formatCurrency(selectedRecord.unitPrice) : '-'}
                    </span>
                  </div>
                )}
                {selectedRecord.committedQty !== undefined && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">COMMITTED QTY</span>
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      {formatNumber(selectedRecord.committedQty)}
                    </span>
                  </div>
                )}
                {selectedRecord.deliveredQty !== undefined && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">DELIVERED QTY</span>
                    <span className="font-mono tabular-nums font-bold text-emerald-700">
                      {formatNumber(selectedRecord.deliveredQty)}
                    </span>
                  </div>
                )}
                {selectedRecord.remainQty !== undefined && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">REMAIN QTY</span>
                    <span className="font-mono tabular-nums font-bold text-amber-700">
                      {formatNumber(selectedRecord.remainQty)}
                    </span>
                  </div>
                )}
                {selectedRecord.deliveryAmount !== undefined && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">DELIVERY AMOUNT</span>
                    <span className="font-mono tabular-nums font-bold text-emerald-700">
                      {selectedRecord.deliveryAmount ? formatCurrency(selectedRecord.deliveryAmount) : '-'}
                    </span>
                  </div>
                )}
                {selectedRecord.status && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">STATUS</span>
                    <span className="font-bold text-[#0b6fb8]">{selectedRecord.status}</span>
                  </div>
                )}
                {selectedRecord.contractNumber && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">CONTRACT NUMBER</span>
                    <span className="font-mono text-slate-800">{selectedRecord.contractNumber}</span>
                  </div>
                )}
                {selectedRecord.supplierName && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">SUPPLIER</span>
                    <span className="text-slate-800">{selectedRecord.supplierName}</span>
                  </div>
                )}
                {selectedRecord.facilityName && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">HEALTH FACILITY</span>
                    <span className="text-slate-900 font-semibold">{selectedRecord.facilityName}</span>
                  </div>
                )}
                {selectedRecord.totalContractETB && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">TOTAL CONTRACT ETB</span>
                    <span className="font-mono tabular-nums font-bold text-amber-700">
                      {formatCurrency(selectedRecord.totalContractETB)}
                    </span>
                  </div>
                )}
                {selectedRecord.budgetApprovedETB && (
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">APPROVED BUDGET</span>
                    <span className="font-mono tabular-nums font-bold text-emerald-700">
                      {formatCurrency(selectedRecord.budgetApprovedETB)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              {activeMode === 'demand' && selectedRecord.committedQty !== undefined && (
                <button
                  type="button"
                  onClick={() => {
                    const rec = selectedRecord as CommittedDemandRecord;
                    setSelectedRecord(null);
                    openEditDemandModal(rec);
                  }}
                  className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Record</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Committed Demand Record Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDemandModal}
            className="bg-white border border-slate-300 max-w-2xl w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  {editingRecord ? 'Edit Committed Demand Record' : 'Add New Committed Demand Record'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingRecord(null);
                }}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">S/N</label>
                <input
                  type="text"
                  value={demandForm.sn}
                  onChange={(e) => setDemandForm(prev => ({ ...prev, sn: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:border-[#0b6fb8]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Plant / Hub *</label>
                <input
                  type="text"
                  list="cdss-hub-options"
                  required
                  value={demandForm.plant}
                  onChange={(e) => setDemandForm(prev => ({ ...prev, plant: e.target.value.toUpperCase() }))}
                  placeholder="e.g. AA01, AD01, HO01"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 font-mono font-bold text-slate-900 focus:bg-white focus:outline-hidden focus:border-[#0b6fb8]"
                />
                <datalist id="cdss-hub-options">
                  {Object.entries(HUB_NAMES_MAP).map(([code, name]) => (
                    <option key={code} value={code}>
                      {code} · {name}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Material Code *</label>
                <input
                  type="text"
                  required
                  value={demandForm.materialCode}
                  onChange={(e) => setDemandForm(prev => ({ ...prev, materialCode: e.target.value }))}
                  placeholder="e.g. 402-ELSU-0101N"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:border-[#0b6fb8]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Status</label>
                <select
                  value={demandForm.status}
                  onChange={(e) => setDemandForm(prev => ({ ...prev, status: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 font-semibold text-slate-900 focus:bg-white focus:outline-hidden focus:border-[#0b6fb8]"
                >
                  <option value="AUTO">Auto ({resolveDerivedDemandStatus(formCommitted, formDelivered)})</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Partial">Partial</option>
                  <option value="Pending">Pending</option>
                  <option value="Over Delivered">Over Delivered</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Item Description *</label>
                <input
                  type="text"
                  required
                  value={demandForm.itemDescription}
                  onChange={(e) => setDemandForm(prev => ({ ...prev, itemDescription: e.target.value }))}
                  placeholder="Enter medical device description..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 text-slate-900 focus:bg-white focus:outline-hidden focus:border-[#0b6fb8]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Unit Price (ETB)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={demandForm.unitPrice}
                  onChange={(e) => setDemandForm(prev => ({ ...prev, unitPrice: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:border-[#0b6fb8]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Committed Qty *</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={demandForm.committedQty}
                    onChange={(e) => setDemandForm(prev => ({ ...prev, committedQty: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 font-mono font-bold text-slate-900 focus:bg-white focus:outline-hidden focus:border-[#0b6fb8]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Delivered Qty *</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={demandForm.deliveredQty}
                    onChange={(e) => setDemandForm(prev => ({ ...prev, deliveredQty: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 font-mono font-bold text-emerald-700 focus:bg-white focus:outline-hidden focus:border-[#0b6fb8]"
                  />
                </div>
              </div>
            </div>

            {/* Live Computed Summary */}
            <div className="bg-slate-50 border border-slate-200 p-3 grid grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[10px] font-semibold text-slate-500 block">REMAIN QTY</span>
                <span className={`font-mono tabular-nums font-bold ${formRemainPreview > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
                  {formatNumber(formRemainPreview)}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-slate-500 block">DELIVERY AMOUNT</span>
                <span className="font-mono tabular-nums font-bold text-emerald-700">
                  {formAmountPreview > 0 ? formatCurrency(formAmountPreview) : '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-slate-500 block">EFFECTIVE STATUS</span>
                <span className="font-bold text-[#0b6fb8]">
                  {demandForm.status === 'AUTO'
                    ? resolveDerivedDemandStatus(formCommitted, formDelivered)
                    : demandForm.status}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingRecord(null);
                }}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold transition cursor-pointer"
              >
                {editingRecord ? 'Save Changes' : 'Add Record'}
              </button>
            </div>
          </form>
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
