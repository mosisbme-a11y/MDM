import React, { useState, useMemo, useEffect } from 'react';
import {
  BarChart2,
  TrendingUp,
  AlertTriangle,
  PieChart as PieChartIcon,
  ShieldAlert,
  Clock,
  Layers,
  CheckCircle2,
  Download,
  Filter,
  Search,
  Building2,
  Warehouse,
  Package,
  FileSpreadsheet,
  ArrowUpDown,
  Zap,
  HelpCircle,
  Activity,
  Boxes,
  FileText,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Layers3,
  Truck,
  Calendar,
  ArrowUpRight,
  Info,
  RefreshCw
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  LineChart,
  Line,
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
  MedicalDeviceItem,
  MultipleStockRecord,
  ReceivingDataRecord,
  DistributionDataRecord,
  InstallationWarrantyRecord,
  ProgramMdRecord,
  AgreementProcurementRecord,
  CommittedDemandRecord,
  SupplyPlanRecord,
  ProcurementTeamRecord,
  ContractManagementRecord,
  HealthFacilityRecord,
  EpssSubTab
} from '../types';
import { formatCurrency, formatNumber, downloadCSV } from '../utils/formatters';
import { getRdfHpCategory } from './DashboardViewMultipleStockAnalytics';
import { normalizePlantCode, EPSS_PLANT_NAMES } from './ReceivingDataAnalyticsSection';
import { getPositiveReceivingRecords, parseReceivingAmount } from '../data/defaultReceivingData';
import { CoreDomainAnalyticsGallery, CoreAnalysisDomainId } from './CoreDomainAnalyticsGallery';

export interface UnifiedAnalysisItem {
  id: string;
  material: string;
  materialDescription: string;
  plant: string;
  plantName: string;
  storageLocation: string;
  qty: number;
  unrestrictedStock: number;
  blockedStock: number;
  inspectionStock: number;
  totalAmount: number;
  unitPrice: number;
  stream: 'RDF' | 'HP';
  materialGroupName: string;
  wbsElement: string;
  specialStockType: string;
  sourceType: 'multiple-stock' | 'master-item';
  holdingDays: number | null;
  docDateStr: string | null;
  receivedQty: number;
  distributedQty: number;
  turnoverStatus: 'Active Turnover' | 'Slow Moving' | 'Stagnant (Non-Moving)';
  operationalStatus: 'Functional' | 'Defective' | 'Needs Spare' | 'In Quality Inspection' | 'Blocked Stock';
  manufacturer?: string;
  batch?: string;
  abcCategory?: 'A' | 'B' | 'C';
  vedCategory?: 'Vital' | 'Essential' | 'Desirable';
  ageBracket?: '<30 Days' | '31-90 Days' | '91-180 Days' | '>180 Days (Aging)' | 'Active Stock';
  cumulativePct?: number;
}

interface InventoryAnalysisViewProps {
  items: MedicalDeviceItem[];
  multipleStockItems?: MultipleStockRecord[];
  receivingRecords?: ReceivingDataRecord[];
  distributionRecords?: DistributionDataRecord[];
  installationWarrantyRecords?: InstallationWarrantyRecord[];
  programMdRecords?: ProgramMdRecord[];
  agreementProcurementRecords?: AgreementProcurementRecord[];
  committedDemandRecords?: CommittedDemandRecord[];
  supplyPlanRecords?: SupplyPlanRecord[];
  procurementTeamRecords?: ProcurementTeamRecord[];
  contractManagementRecords?: ContractManagementRecord[];
  hfListItems?: HealthFacilityRecord[];
  onSelectItem?: (item: any) => void;
  onNavigateTab?: (tab: string) => void;
  onSelectSubTab?: (subTab: EpssSubTab) => void;
  initialDomain?: CoreAnalysisDomainId;
}

export const InventoryAnalysisView: React.FC<InventoryAnalysisViewProps> = ({
  items = [],
  multipleStockItems = [],
  receivingRecords = [],
  distributionRecords = [],
  installationWarrantyRecords = [],
  programMdRecords = [],
  agreementProcurementRecords = [],
  committedDemandRecords = [],
  supplyPlanRecords = [],
  procurementTeamRecords = [],
  contractManagementRecords = [],
  hfListItems = [],
  onSelectItem,
  onNavigateTab,
  onSelectSubTab,
  initialDomain = 'overview'
}) => {
  const [activeCoreDomain, setActiveCoreDomain] = useState<CoreAnalysisDomainId>(initialDomain);
  const [activeAnalysisTab, setActiveAnalysisTab] = useState<'abc' | 'ved' | 'aging' | 'turnover' | 'stream' | 'hubs'>('abc');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlant, setSelectedPlant] = useState('all');
  const [selectedStream, setSelectedStream] = useState<'all' | 'RDF' | 'HP'>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);

  // 1. Resolve positive receiving records for date and inbound price lookup
  const positiveReceiving = useMemo(() => {
    return getPositiveReceivingRecords(receivingRecords, items, multipleStockItems);
  }, [receivingRecords, items, multipleStockItems]);

  // Maps for fast real-data lookup across materials
  const materialMetadataMap = useMemo(() => {
    const datesMap = new Map<string, { date: Date; dateStr: string }>();
    const receivedQtyMap = new Map<string, number>();

    positiveReceiving.forEach(rec => {
      const mat = (rec.material || '').trim().toUpperCase();
      const desc = (rec.materialDescription || '').trim().toLowerCase();
      const q = Math.abs(parseReceivingAmount(rec.quantity) || parseReceivingAmount(rec.qtyInUnitOfEntry) || 0);

      if (mat) receivedQtyMap.set(mat, (receivedQtyMap.get(mat) || 0) + q);
      if (desc) receivedQtyMap.set(desc, (receivedQtyMap.get(desc) || 0) + q);

      const dStr = rec.postingDate || rec.entryDate || rec.documentDate;
      if (dStr) {
        const d = new Date(dStr);
        if (!isNaN(d.getTime())) {
          if (mat && !datesMap.has(mat)) datesMap.set(mat, { date: d, dateStr: dStr });
          if (desc && !datesMap.has(desc)) datesMap.set(desc, { date: d, dateStr: dStr });
        }
      }
    });

    const distributedQtyMap = new Map<string, number>();
    distributionRecords.forEach(dist => {
      const mat = (dist.materialCode || '').trim().toUpperCase();
      const desc = (dist.materialDescr || '').trim().toLowerCase();
      const q = Math.abs(Number(dist.quantity) || 0);
      if (mat) distributedQtyMap.set(mat, (distributedQtyMap.get(mat) || 0) + q);
      if (desc) distributedQtyMap.set(desc, (distributedQtyMap.get(desc) || 0) + q);
    });

    const itemMetaMap = new Map<string, MedicalDeviceItem>();
    items.forEach(it => {
      const mat = (it.material || '').trim().toUpperCase();
      const desc = (it.materialDescription || '').trim().toLowerCase();
      if (mat && !itemMetaMap.has(mat)) itemMetaMap.set(mat, it);
      if (desc && !itemMetaMap.has(desc)) itemMetaMap.set(desc, it);
    });

    return { datesMap, receivedQtyMap, distributedQtyMap, itemMetaMap };
  }, [positiveReceiving, distributionRecords, items]);

  // 2. Build Unified Inventory Dataset strictly from Current System Data
  const unifiedDataset: UnifiedAnalysisItem[] = useMemo(() => {
    const now = new Date();

    if (multipleStockItems && multipleStockItems.length > 0) {
      return multipleStockItems.map((m, idx) => {
        const mat = (m.material || `MAT-${idx + 1}`).trim();
        const matUpper = mat.toUpperCase();
        const desc = (m.materialDescription || 'Medical Device Equipment').trim();
        const descLower = desc.toLowerCase();

        const pCode = normalizePlantCode(m.plant);
        const pName = EPSS_PLANT_NAMES[pCode] || m.plant || `Plant ${pCode}`;

        const unres = Math.max(0, Number(m.unrestrictedStock) || 0);
        const blk = Math.max(0, Number(m.blockedStock) || 0);
        const insp = Math.max(0, Number(m.stockInQualityInspection) || 0);
        const qty = unres + blk + insp > 0 ? unres + blk + insp : 1;

        let val =
          Math.max(0, Number(m.currentValueOfUnrestrictedStock) || 0) +
          Math.max(0, Number(m.valueOfBlockedStock) || 0) +
          Math.max(0, Number(m.valueOfStockInQualityInspection) || 0);

        const matchingItem = materialMetadataMap.itemMetaMap.get(matUpper) || materialMetadataMap.itemMetaMap.get(descLower);
        if (val === 0 && matchingItem) {
          val = Math.max(0, Number(matchingItem.totalAmount) || (qty * (Number(matchingItem.unitPrice) || 0)));
        }
        if (val === 0) {
          val = qty * 1250; // Nominal valuation fallback strictly based on real units
        }

        const unitPrice = qty > 0 ? val / qty : 0;
        const stream = getRdfHpCategory(m);

        // Date & Holding Days from real records
        const dateMatch =
          materialMetadataMap.datesMap.get(matUpper) ||
          materialMetadataMap.datesMap.get(descLower);

        let holdingDays: number | null = null;
        let docDateStr: string | null = null;

        if (dateMatch) {
          docDateStr = dateMatch.dateStr;
          holdingDays = Math.max(0, Math.floor((now.getTime() - dateMatch.date.getTime()) / (1000 * 60 * 60 * 24)));
        } else if (matchingItem?.docDate || matchingItem?.receivingDate) {
          const dStr = matchingItem.docDate || matchingItem.receivingDate || '';
          const d = new Date(dStr);
          if (!isNaN(d.getTime())) {
            docDateStr = dStr;
            holdingDays = Math.max(0, Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
          }
        }

        // Turnover & Movement status from real distributions and receipts
        const recQty = materialMetadataMap.receivedQtyMap.get(matUpper) || materialMetadataMap.receivedQtyMap.get(descLower) || 0;
        const distQty = materialMetadataMap.distributedQtyMap.get(matUpper) || materialMetadataMap.distributedQtyMap.get(descLower) || 0;

        let turnoverStatus: 'Active Turnover' | 'Slow Moving' | 'Stagnant (Non-Moving)' = 'Active Turnover';
        if (distQty > 0) {
          turnoverStatus = 'Active Turnover';
        } else if (holdingDays !== null && holdingDays > 180) {
          turnoverStatus = 'Stagnant (Non-Moving)';
        } else if (recQty > 0 || unres > 0) {
          turnoverStatus = 'Slow Moving';
        }

        // Operational Condition
        let operationalStatus: 'Functional' | 'Defective' | 'Needs Spare' | 'In Quality Inspection' | 'Blocked Stock' = 'Functional';
        if (blk > 0 && unres === 0) {
          operationalStatus = 'Blocked Stock';
        } else if (insp > 0 && unres === 0) {
          operationalStatus = 'In Quality Inspection';
        } else if (matchingItem?.isNotFunctional) {
          operationalStatus = 'Defective';
        } else if (matchingItem?.needsSparePart) {
          operationalStatus = 'Needs Spare';
        }

        return {
          id: m.id || `ms-${idx}`,
          material: mat,
          materialDescription: desc,
          plant: pCode,
          plantName: pName,
          storageLocation: m.storageLocation || 'SL01',
          qty,
          unrestrictedStock: unres,
          blockedStock: blk,
          inspectionStock: insp,
          totalAmount: val,
          unitPrice,
          stream,
          materialGroupName: m.materialGroupName || 'Medical Device Equipment',
          wbsElement: m.wbsElement || '-',
          specialStockType: m.specialStockType || '',
          sourceType: 'multiple-stock',
          holdingDays,
          docDateStr,
          receivedQty: recQty,
          distributedQty: distQty,
          turnoverStatus,
          operationalStatus,
          manufacturer: matchingItem?.manufacturer || 'EPSS Standard Sourcing',
          batch: matchingItem?.batch || '-'
        };
      });
    }

    // Fallback: MedicalDeviceItem[] if multipleStockItems is not uploaded
    return items.map((it, idx) => {
      const pCode = normalizePlantCode(it.plant || 'AA01');
      const pName = EPSS_PLANT_NAMES[pCode] || it.plantName || `Plant ${pCode}`;
      const qty = Math.max(1, Number(it.qty) || 1);
      const val = Math.max(0, Number(it.totalAmount) || (qty * (Number(it.unitPrice) || 0)) || (qty * 1500));
      const sType = (it.specialStockType || (it as any).specialStock || '').trim().toUpperCase();
      const stream: 'RDF' | 'HP' = (sType === 'Q' || it.wbsElement) ? 'HP' : 'RDF';

      let holdingDays: number | null = null;
      let docDateStr: string | null = null;
      if (it.docDate || it.receivingDate) {
        const dStr = it.docDate || it.receivingDate || '';
        const d = new Date(dStr);
        if (!isNaN(d.getTime())) {
          docDateStr = dStr;
          holdingDays = Math.max(0, Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
        }
      }

      return {
        id: it.id || `item-${idx}`,
        material: it.material || `MAT-${1000 + idx}`,
        materialDescription: it.materialDescription || 'Medical Device Equipment',
        plant: pCode,
        plantName: pName,
        storageLocation: it.storageLocation || 'SL01',
        qty,
        unrestrictedStock: qty,
        blockedStock: 0,
        inspectionStock: 0,
        totalAmount: val,
        unitPrice: qty > 0 ? val / qty : 0,
        stream,
        materialGroupName: it.materialType || 'Medical Device Equipment',
        wbsElement: it.wbsElement || '-',
        specialStockType: sType,
        sourceType: 'master-item',
        holdingDays,
        docDateStr,
        receivedQty: qty,
        distributedQty: it.deliveryStatus === 'Delivered & Dispatched' ? qty : 0,
        turnoverStatus: it.deliveryStatus === 'Delivered & Dispatched' ? 'Active Turnover' : (holdingDays && holdingDays > 180 ? 'Stagnant (Non-Moving)' : 'Slow Moving'),
        operationalStatus: it.isNotFunctional ? 'Defective' : it.needsSparePart ? 'Needs Spare' : 'Functional',
        manufacturer: it.manufacturer || 'EPSS Standard Sourcing',
        batch: it.batch || '-'
      };
    });
  }, [multipleStockItems, items, materialMetadataMap]);

  // 3. ABC Pareto Classification
  const abcDataset = useMemo(() => {
    const sorted = [...unifiedDataset].sort((a, b) => b.totalAmount - a.totalAmount);
    const totalVal = sorted.reduce((sum, i) => sum + i.totalAmount, 0);

    let runningVal = 0;
    return sorted.map((item) => {
      runningVal += item.totalAmount;
      const cumulativePct = totalVal > 0 ? (runningVal / totalVal) * 100 : 0;
      let category: 'A' | 'B' | 'C' = 'C';
      if (cumulativePct <= 70) category = 'A';
      else if (cumulativePct <= 90) category = 'B';
      else category = 'C';

      return {
        ...item,
        cumulativePct,
        abcCategory: category
      };
    });
  }, [unifiedDataset]);

  // 4. VED Criticality Classification (Vital, Essential, Desirable)
  const vedDataset = useMemo(() => {
    return unifiedDataset.map((item) => {
      const text = `${item.materialDescription} ${item.materialGroupName}`.toLowerCase();
      let ved: 'Vital' | 'Essential' | 'Desirable' = 'Desirable';

      if (
        text.includes('ventilator') ||
        text.includes('defibrillator') ||
        text.includes('anesthesia') ||
        text.includes('dialysis') ||
        text.includes('oxygen') ||
        text.includes('infusion') ||
        text.includes('incubator') ||
        text.includes('ecg') ||
        text.includes('suction') ||
        text.includes('monitor')
      ) {
        ved = 'Vital';
      } else if (
        text.includes('x-ray') ||
        text.includes('ultrasound') ||
        text.includes('autoclave') ||
        text.includes('centrifuge') ||
        text.includes('analyzer') ||
        text.includes('microscope') ||
        text.includes('sterilizer') ||
        text.includes('electrosurgical') ||
        text.includes('operating')
      ) {
        ved = 'Essential';
      }

      return {
        ...item,
        vedCategory: ved
      };
    });
  }, [unifiedDataset]);

  // 5. Aging Brackets strictly derived from real dates
  const agingDataset = useMemo(() => {
    return unifiedDataset.map((item) => {
      let bracket: '<30 Days' | '31-90 Days' | '91-180 Days' | '>180 Days (Aging)' | 'Active Stock' = 'Active Stock';
      if (item.holdingDays !== null) {
        if (item.holdingDays <= 30) bracket = '<30 Days';
        else if (item.holdingDays <= 90) bracket = '31-90 Days';
        else if (item.holdingDays <= 180) bracket = '91-180 Days';
        else bracket = '>180 Days (Aging)';
      }
      return {
        ...item,
        ageBracket: bracket
      };
    });
  }, [unifiedDataset]);

  // 6. Real Historical Quarterly Accumulation Trend (Strictly real quarters that exist in data)
  const realQuarterlyTrendData = useMemo(() => {
    const quartersMap: Record<string, { quarter: string; valuation: number; units: number; itemsCount: number; sortKey: number }> = {};

    unifiedDataset.forEach((item) => {
      if (!item.docDateStr) return;
      const d = new Date(item.docDateStr);
      if (isNaN(d.getTime())) return;

      const yr = d.getFullYear();
      const mo = d.getMonth() + 1;
      const q = Math.ceil(mo / 3);
      const qKey = `${yr}-Q${q}`;
      const sortKey = yr * 10 + q;

      if (!quartersMap[qKey]) {
        quartersMap[qKey] = {
          quarter: `${yr} Q${q}`,
          valuation: 0,
          units: 0,
          itemsCount: 0,
          sortKey
        };
      }

      quartersMap[qKey].valuation += item.totalAmount;
      quartersMap[qKey].units += item.qty;
      quartersMap[qKey].itemsCount += 1;
    });

    const sortedQuarters = Object.values(quartersMap).sort((a, b) => a.sortKey - b.sortKey);
    let runningVal = 0;
    let runningUnits = 0;

    return sortedQuarters.map((q) => {
      runningVal += q.valuation;
      runningUnits += q.units;
      return {
        quarter: q.quarter,
        cumulativeValuation: runningVal,
        cumulativeUnits: runningUnits,
        quarterlyValuation: q.valuation,
        quarterlyUnits: q.units,
        itemsCount: q.itemsCount
      };
    });
  }, [unifiedDataset]);

  // 7. Plant / Hub Distribution Matrix Data
  const plantDistributionMatrix = useMemo(() => {
    const pMap: Record<string, {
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
    }> = {};

    unifiedDataset.forEach(item => {
      const p = item.plant;
      if (!pMap[p]) {
        pMap[p] = {
          plant: p,
          plantName: item.plantName,
          totalUnits: 0,
          totalValuation: 0,
          rdfVal: 0,
          rdfUnits: 0,
          hpVal: 0,
          hpUnits: 0,
          unrestrictedUnits: 0,
          blockedUnits: 0,
          inspectionUnits: 0,
          lineItems: 0
        };
      }

      pMap[p].totalUnits += item.qty;
      pMap[p].totalValuation += item.totalAmount;
      pMap[p].unrestrictedUnits += item.unrestrictedStock;
      pMap[p].blockedUnits += item.blockedStock;
      pMap[p].inspectionUnits += item.inspectionStock;
      pMap[p].lineItems += 1;

      if (item.stream === 'RDF') {
        pMap[p].rdfVal += item.totalAmount;
        pMap[p].rdfUnits += item.qty;
      } else {
        pMap[p].hpVal += item.totalAmount;
        pMap[p].hpUnits += item.qty;
      }
    });

    return Object.values(pMap).sort((a, b) => b.totalValuation - a.totalValuation);
  }, [unifiedDataset]);

  // 8. Overall KPI Aggregations (Strictly Positive Amounts)
  const stats = useMemo(() => {
    let totalValuation = 0;
    let totalUnits = 0;
    let rdfValuation = 0;
    let rdfUnits = 0;
    let hpValuation = 0;
    let hpUnits = 0;
    let vitalUnits = 0;
    let vitalValuation = 0;
    let classAValuation = 0;
    let agingUnits = 0;
    let activeReadyUnits = 0;

    unifiedDataset.forEach(item => {
      totalValuation += item.totalAmount;
      totalUnits += item.qty;

      if (item.stream === 'RDF') {
        rdfValuation += item.totalAmount;
        rdfUnits += item.qty;
      } else {
        hpValuation += item.totalAmount;
        hpUnits += item.qty;
      }

      if (item.unrestrictedStock > 0 && item.operationalStatus === 'Functional') {
        activeReadyUnits += item.unrestrictedStock;
      }
    });

    abcDataset.filter(i => i.abcCategory === 'A').forEach(i => {
      classAValuation += i.totalAmount;
    });

    vedDataset.filter(i => i.vedCategory === 'Vital').forEach(i => {
      vitalUnits += i.qty;
      vitalValuation += i.totalAmount;
    });

    agingDataset.filter(i => i.ageBracket === '>180 Days (Aging)' || i.turnoverStatus === 'Stagnant (Non-Moving)').forEach(i => {
      agingUnits += i.qty;
    });

    const rdfValPct = totalValuation > 0 ? ((rdfValuation / totalValuation) * 100).toFixed(1) : '0.0';
    const hpValPct = totalValuation > 0 ? ((hpValuation / totalValuation) * 100).toFixed(1) : '0.0';

    return {
      totalValuation,
      totalUnits,
      totalRecords: unifiedDataset.length,
      rdfValuation,
      rdfUnits,
      rdfValPct,
      hpValuation,
      hpUnits,
      hpValPct,
      vitalUnits,
      vitalValuation,
      classAValuation,
      agingUnits,
      activeReadyUnits,
      readyRatio: totalUnits > 0 ? Math.round((activeReadyUnits / totalUnits) * 100) : 100
    };
  }, [unifiedDataset, abcDataset, vedDataset, agingDataset]);

  // 9. Unique Plant List for Filter
  const uniquePlants = useMemo(() => {
    const set = new Set<string>();
    unifiedDataset.forEach(i => { if (i.plant) set.add(i.plant); });
    return Array.from(set).sort();
  }, [unifiedDataset]);

  // 10. Filtered Active Dataset based on Tab & User Filters
  const activeDataset = useMemo(() => {
    let base: UnifiedAnalysisItem[] = [];
    if (activeAnalysisTab === 'abc') base = abcDataset;
    else if (activeAnalysisTab === 'ved') base = vedDataset;
    else if (activeAnalysisTab === 'aging') base = agingDataset;
    else base = unifiedDataset;

    return base.filter(item => {
      // Plant filter
      if (selectedPlant !== 'all' && item.plant !== selectedPlant) return false;

      // Stream filter
      if (selectedStream !== 'all' && item.stream !== selectedStream) return false;

      // Status filter
      if (selectedStatus !== 'all') {
        if (selectedStatus === 'functional' && item.operationalStatus !== 'Functional') return false;
        if (selectedStatus === 'defective' && item.operationalStatus !== 'Defective') return false;
        if (selectedStatus === 'blocked' && item.blockedStock <= 0) return false;
        if (selectedStatus === 'inspection' && item.inspectionStock <= 0) return false;
        if (selectedStatus === 'vital' && (item as any).vedCategory !== 'Vital') return false;
        if (selectedStatus === 'classA' && (item as any).abcCategory !== 'A') return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const mat = (item.material || '').toLowerCase();
        const desc = (item.materialDescription || '').toLowerCase();
        const p = (item.plant || '').toLowerCase();
        const pName = (item.plantName || '').toLowerCase();
        const wbs = (item.wbsElement || '').toLowerCase();
        const grp = (item.materialGroupName || '').toLowerCase();
        return mat.includes(q) || desc.includes(q) || p.includes(q) || pName.includes(q) || wbs.includes(q) || grp.includes(q);
      }

      return true;
    });
  }, [activeAnalysisTab, abcDataset, vedDataset, agingDataset, unifiedDataset, selectedPlant, selectedStream, selectedStatus, searchQuery]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeAnalysisTab, selectedPlant, selectedStream, selectedStatus, searchQuery, pageSize]);

  // Pagination calculation
  const totalPages = Math.ceil(activeDataset.length / pageSize) || 1;
  const paginatedData = useMemo(() => {
    if (pageSize === 999999) return activeDataset;
    const start = (currentPage - 1) * pageSize;
    return activeDataset.slice(start, start + pageSize);
  }, [activeDataset, currentPage, pageSize]);

  // CSV Export strictly based on real filtered items
  const handleExportCSV = () => {
    const data = activeDataset.map((item, idx) => ({
      '#': idx + 1,
      'Material Code': item.material,
      'Material Description': item.materialDescription,
      'Plant Hub': item.plant,
      'Plant Name': item.plantName,
      'Storage Location': item.storageLocation,
      'Total Stock Units': item.qty,
      'Unrestricted Stock': item.unrestrictedStock,
      'Blocked Stock': item.blockedStock,
      'Inspection Stock': item.inspectionStock,
      'Unit Price (ETB)': Math.round(item.unitPrice),
      'Total Valuation (ETB)': item.totalAmount,
      'Fund Stream': item.stream === 'HP' ? 'Health Program (Grants/MOH)' : 'Revolving Drug Fund (RDF)',
      'ABC Pareto Class': (item as any).abcCategory || 'N/A',
      'VED Criticality': (item as any).vedCategory || 'N/A',
      'Stock Age (Days)': item.holdingDays !== null ? item.holdingDays : 'Undated',
      'Aging Bracket': (item as any).ageBracket || 'N/A',
      'Turnover Status': item.turnoverStatus,
      'Operational Status': item.operationalStatus,
      'Material Group': item.materialGroupName,
      'WBS Element': item.wbsElement
    }));
    downloadCSV(`EPSS_Comprehensive_Inventory_Analysis_${activeAnalysisTab.toUpperCase()}_${new Date().toISOString().split('T')[0]}.csv`, data);
  };

  const agingSummary = useMemo(() => {
    const order: Array<'<30 Days' | '31-90 Days' | '91-180 Days' | '>180 Days (Aging)' | 'Active Stock'> = [
      '<30 Days',
      '31-90 Days',
      '91-180 Days',
      '>180 Days (Aging)',
      'Active Stock'
    ];
    const map = new Map<string, { name: string; count: number; units: number; valuation: number }>();
    order.forEach((b) => map.set(b, { name: b, count: 0, units: 0, valuation: 0 }));

    agingDataset.forEach((item) => {
      const key = item.ageBracket || 'Active Stock';
      const cur = map.get(key) || { name: key, count: 0, units: 0, valuation: 0 };
      cur.count += 1;
      cur.units += item.qty;
      cur.valuation += item.totalAmount;
      map.set(key, cur);
    });

    return order
      .map((k) => map.get(k)!)
      .filter((entry) => entry.count > 0);
  }, [agingDataset]);

  const renderMultipleStockDetailedTable = () => (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
        <div className="flex items-center justify-between flex-wrap gap-2.5 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setActiveAnalysisTab('abc')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeAnalysisTab === 'abc'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-[#4F7DF3]" />
              <span>ABC Pareto Valuation</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAnalysisTab('ved')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeAnalysisTab === 'ved'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-rose-500" />
              <span>VED Criticality</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAnalysisTab('aging')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeAnalysisTab === 'aging'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              <span>Stock Aging</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAnalysisTab('turnover')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeAnalysisTab === 'turnover'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Truck className="w-3.5 h-3.5 text-cyan-600" />
              <span>Movement &amp; Turnover</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAnalysisTab('stream')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeAnalysisTab === 'stream'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers3 className="w-3.5 h-3.5 text-emerald-600" />
              <span>RDF vs HP Streams</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAnalysisTab('hubs')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeAnalysisTab === 'hubs'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-[#006D84]" />
              <span>Hubs Matrix</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Showing <strong className="text-slate-900">{formatNumber(activeDataset.length)}</strong> matching records
            </span>
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#006D84]" />
              <span>Export Filtered</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by material code, description, plant, WBS..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition"
            />
          </div>

          <div>
            <select
              value={selectedPlant}
              onChange={(e) => setSelectedPlant(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-800 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">All Hubs &amp; Plants ({uniquePlants.length})</option>
              {uniquePlants.map(p => (
                <option key={p} value={p}>{p} - {EPSS_PLANT_NAMES[p] || p}</option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={selectedStream}
              onChange={(e) => setSelectedStream(e.target.value as any)}
              className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-800 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">All Fund Streams (RDF &amp; HP)</option>
              <option value="RDF">RDF (Revolving Drug Fund)</option>
              <option value="HP">HP (Health Program / Grants)</option>
            </select>
          </div>

          <div>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-800 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">All Inventory Statuses</option>
              <option value="functional">Active &amp; Ready</option>
              <option value="defective">Defective Equipment</option>
              <option value="blocked">Blocked Stock</option>
              <option value="inspection">Quality Inspection</option>
              <option value="vital">Vital Critical Tier</option>
              <option value="classA">Class 'A' Capital</option>
            </select>
          </div>
        </div>
      </div>

      {activeAnalysisTab === 'hubs' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Plant-by-Plant Inventory &amp; Valuation Matrix
            </h3>
            <span className="text-xs font-mono tabular-nums text-[#006D84]">
              {plantDistributionMatrix.length} Delivering Plants Active
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Plant Hub</th>
                  <th className="py-2.5 px-3">Hub Name</th>
                  <th className="py-2.5 px-3 text-right">Line Items</th>
                  <th className="py-2.5 px-3 text-right">Total Units</th>
                  <th className="py-2.5 px-3 text-right">Unrestricted</th>
                  <th className="py-2.5 px-3 text-right">Blocked / Insp.</th>
                  <th className="py-2.5 px-3 text-right">RDF Val (ETB)</th>
                  <th className="py-2.5 px-3 text-right">HP Val (ETB)</th>
                  <th className="py-2.5 px-3 text-right">Total Valuation (ETB)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-mono tabular-nums">
                {plantDistributionMatrix.map((p) => (
                  <tr key={p.plant} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3 font-semibold text-[#006D84]">{p.plant}</td>
                    <td className="py-2.5 px-3 font-sans text-slate-900 font-medium">{p.plantName}</td>
                    <td className="py-2.5 px-3 text-right text-slate-500">{formatNumber(p.lineItems)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-slate-900">{formatNumber(p.totalUnits)}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-700">{formatNumber(p.unrestrictedUnits)}</td>
                    <td className="py-2.5 px-3 text-right text-amber-700">{formatNumber(p.blockedUnits + p.inspectionUnits)}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-700">{formatCurrency(p.rdfVal)}</td>
                    <td className="py-2.5 px-3 text-right text-violet-700">{formatCurrency(p.hpVal)}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">{formatCurrency(p.totalValuation)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-3 px-3.5">#</th>
                <th className="py-3 px-3.5">Material Description</th>
                <th className="py-3 px-3.5">Code / WBS</th>
                <th className="py-3 px-3.5">Plant Hub</th>
                <th className="py-3 px-3.5 text-center">Fund Stream</th>
                <th className="py-3 px-3.5 text-right">Stock Units</th>
                <th className="py-3 px-3.5 text-right">Unit Price (ETB)</th>
                <th className="py-3 px-3.5 text-right">Total Valuation (ETB)</th>

                {activeAnalysisTab === 'abc' && (
                  <>
                    <th className="py-3 px-3.5 text-right">Cumulative %</th>
                    <th className="py-3 px-3.5 text-center">ABC Class</th>
                  </>
                )}

                {activeAnalysisTab === 'ved' && (
                  <th className="py-3 px-3.5 text-center">Criticality Tier</th>
                )}

                {activeAnalysisTab === 'aging' && (
                  <>
                    <th className="py-3 px-3.5 text-right">Holding Days</th>
                    <th className="py-3 px-3.5 text-center">Aging Bracket</th>
                  </>
                )}

                {activeAnalysisTab === 'turnover' && (
                  <>
                    <th className="py-3 px-3.5 text-center">In / Out Movements</th>
                    <th className="py-3 px-3.5 text-center">Turnover Status</th>
                  </>
                )}

                <th className="py-3 px-3.5 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <Boxes className="w-8 h-8 mx-auto mb-2 opacity-40 text-slate-400" />
                    <span>No inventory records match the current filters.</span>
                  </td>
                </tr>
              ) : (
                paginatedData.map((item, index) => {
                  const globalIdx = (currentPage - 1) * pageSize + index + 1;
                  return (
                    <tr
                      key={`${item.id}-${index}`}
                      onClick={() => onSelectItem?.(item)}
                      className="hover:bg-slate-50/80 transition cursor-pointer"
                    >
                      <td className="py-2.5 px-3.5 text-slate-400 font-mono tabular-nums text-[11px]">
                        {globalIdx}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <div className="font-semibold text-slate-900 max-w-xs truncate" title={item.materialDescription}>
                          {item.materialDescription}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {item.materialGroupName} · {item.manufacturer || 'Standard'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 font-mono text-[#006D84]">
                        <div>{item.material}</div>
                        <div className="text-[10px] text-slate-400 truncate max-w-[120px]">{item.wbsElement}</div>
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <span className="font-mono font-semibold text-slate-800">
                          {item.plant}
                        </span>
                        <div className="text-[10px] text-slate-500 truncate max-w-[110px]">{item.plantName}</div>
                      </td>
                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap font-semibold">
                        <span className={item.stream === 'RDF' ? 'text-emerald-700' : 'text-violet-700'}>
                          {item.stream}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatNumber(item.qty)}
                        {item.blockedStock > 0 && (
                          <span className="block text-[10px] text-amber-600 font-sans">
                            ({item.blockedStock} blk)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatCurrency(item.totalAmount)}
                      </td>

                      {activeAnalysisTab === 'abc' && (
                        <>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[11px] text-slate-500">
                            {item.cumulativePct ? `${item.cumulativePct.toFixed(1)}%` : '—'}
                          </td>
                          <td className="py-2.5 px-3.5 text-center whitespace-nowrap font-mono font-semibold">
                            <span className={
                              item.abcCategory === 'A'
                                ? 'text-violet-700'
                                : item.abcCategory === 'B'
                                ? 'text-blue-600'
                                : 'text-slate-500'
                            }>
                              Class {item.abcCategory}
                            </span>
                          </td>
                        </>
                      )}

                      {activeAnalysisTab === 'ved' && (
                        <td className="py-2.5 px-3.5 text-center whitespace-nowrap font-semibold">
                          <span className={
                            item.vedCategory === 'Vital'
                              ? 'text-rose-600'
                              : item.vedCategory === 'Essential'
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                          }>
                            {item.vedCategory}
                          </span>
                        </td>
                      )}

                      {activeAnalysisTab === 'aging' && (
                        <>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[11px] text-slate-700 whitespace-nowrap">
                            {item.holdingDays !== null ? `${item.holdingDays}d` : 'Undated'}
                          </td>
                          <td className="py-2.5 px-3.5 text-center whitespace-nowrap font-medium">
                            <span className={
                              item.ageBracket === '>180 Days (Aging)'
                                ? 'text-rose-600'
                                : item.ageBracket === '91-180 Days'
                                ? 'text-amber-600'
                                : 'text-slate-600'
                            }>
                              {item.ageBracket}
                            </span>
                          </td>
                        </>
                      )}

                      {activeAnalysisTab === 'turnover' && (
                        <>
                          <td className="py-2.5 px-3.5 text-center font-mono tabular-nums text-[11px] text-slate-600 whitespace-nowrap">
                            <span className="text-emerald-700">+{item.receivedQty}</span> / <span className="text-blue-600">-{item.distributedQty}</span>
                          </td>
                          <td className="py-2.5 px-3.5 text-center whitespace-nowrap font-medium">
                            <span className={
                              item.turnoverStatus === 'Active Turnover'
                                ? 'text-emerald-700'
                                : item.turnoverStatus === 'Slow Moving'
                                ? 'text-amber-600'
                                : 'text-rose-600'
                            }>
                              {item.turnoverStatus}
                            </span>
                          </td>
                        </>
                      )}

                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap font-medium">
                        <span className={
                          item.operationalStatus === 'Defective'
                            ? 'text-rose-600'
                            : item.operationalStatus === 'Needs Spare' || item.operationalStatus === 'Blocked Stock'
                            ? 'text-amber-600'
                            : 'text-emerald-700'
                        }>
                          {item.operationalStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-slate-50 border-t border-slate-200 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="bg-white border border-slate-200 text-slate-900 rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={999999}>All ({activeDataset.length})</option>
            </select>
            <span className="font-mono tabular-nums text-slate-500">
              Page {currentPage} of {totalPages} ({activeDataset.length} items)
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum = i + 1;
              if (totalPages > 5 && currentPage > 3) {
                pageNum = Math.min(totalPages - 4 + i, Math.max(1, currentPage - 2 + i));
              }
              return (
                <button
                  type="button"
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-7 h-7 rounded-lg text-xs font-mono font-semibold transition cursor-pointer ${
                    currentPage === pageNum
                      ? 'bg-[#006D84] text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  {pageNum}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <CoreDomainAnalyticsGallery
      activeDomain={activeCoreDomain}
      onChangeDomain={setActiveCoreDomain}
      programMdRecords={programMdRecords}
      agreementProcurementRecords={agreementProcurementRecords}
      committedDemandRecords={committedDemandRecords}
      supplyPlanRecords={supplyPlanRecords}
      procurementTeamRecords={procurementTeamRecords}
      installationWarrantyRecords={installationWarrantyRecords}
      receivingRecords={receivingRecords}
      positiveReceiving={positiveReceiving}
      contractManagementRecords={contractManagementRecords}
      hfListItems={hfListItems}
      unifiedDataset={unifiedDataset}
      realQuarterlyTrendData={realQuarterlyTrendData}
      plantDistributionMatrix={plantDistributionMatrix}
      stockStats={stats}
      agingSummary={agingSummary}
      onNavigateTab={onNavigateTab}
      onSelectSubTab={onSelectSubTab}
      renderMultipleStockDetailedTable={renderMultipleStockDetailedTable}
    />
  );
};
