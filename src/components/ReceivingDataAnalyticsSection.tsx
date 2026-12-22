import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import {
  BarChart3,
  PieChart as PieChartIcon,
  Calendar,
  Building2,
  PackageCheck,
  Filter,
  CheckCircle2,
  DollarSign,
  Layers,
  ChevronDown,
  Download,
  RefreshCw,
  FileText,
  TrendingUp,
  ShieldCheck,
  Truck,
  ArrowUpRight,
  Boxes,
  HelpCircle,
  Camera,
  Image as ImageIcon,
  Search,
  Table2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X
} from 'lucide-react';
import { ReceivingDataRecord, MedicalDeviceItem, MultipleStockRecord } from '../types';
import { formatCurrency, formatNumber, downloadCSV } from '../utils/formatters';
import { ExportChartsModal } from './ExportChartsModal';
import { exportElementAsPNG } from '../utils/chartExport';
import { DashboardSourceDataModal } from './DashboardSourceDataModal';
import { isMovementType641, getReceivingFundStream, getPositiveReceivingRecords, parseReceivingAmount } from '../data/defaultReceivingData';

interface ReceivingDataAnalyticsSectionProps {
  receivingRecords?: ReceivingDataRecord[];
  items?: MedicalDeviceItem[];
  multipleStockItems?: MultipleStockRecord[];
  onNavigateTab?: (tab: string) => void;
  className?: string;
  isDashboardEmbedded?: boolean;
  collapsible?: boolean;
}

// Plant code to friendly name lookup in EPSS network
export const EPSS_PLANT_NAMES: Record<string, string> = {
  HO01: 'Head Office / Central Hub',
  AA01: 'Addis Ababa Hub 1',
  AA02: 'Addis Ababa Hub 2',
  AD01: 'Adama Hub',
  AR01: 'Arba Minch Hub',
  AS01: 'Assosa Hub',
  BD01: 'Bahir Dar Hub',
  DE01: 'Dessie Hub',
  DS01: 'Dessie Hub',
  DI01: 'Dire Dawa Hub',
  DD01: 'Dilla Hub',
  DR01: 'Dire Dawa Hub',
  GA01: 'Gambella Hub',
  GB01: 'Gambella Hub',
  GO01: 'Gondar Hub',
  GD01: 'Gondar Hub',
  GS01: 'Gondar Hub',
  HA01: 'Hawassa Hub',
  HW01: 'Hawassa Hub',
  JI01: 'Jimma Hub',
  JM01: 'Jimma Hub',
  JJ01: 'Jijiga Hub',
  KD01: 'Kebri-Dehar Hub',
  KB01: 'Kebri-Dehar Hub',
  MK01: 'Mekelle Hub',
  NB01: 'Negele Borena Hub',
  NG01: 'Negele Hub',
  NK01: 'Nekemte Hub',
  SE01: 'Semera Hub',
  SM01: 'Semera Hub',
  SD01: 'Semera Hub',
  SH01: 'Shire Hub',
  SH02: 'Shire Hub',
  DB01: 'Debre Berhan Hub',
  HG01: 'Hawzen Hub',
  SR01: 'Shire Hub',
  RO01: 'Robe Hub'
};

export function normalizePlantCode(plant?: string): string {
  const raw = (plant || '').trim();
  if (!raw) return 'Unassigned';

  // Extract explicit hub code in parentheses, e.g. "Hawassa Branch (HA01)" -> "HA01"
  const parenMatch = raw.match(/\(([A-Z0-9]{2,8})\)/i);
  if (parenMatch) return parenMatch[1].toUpperCase();

  const upper = raw.toUpperCase();
  if (EPSS_PLANT_NAMES[upper]) return upper;

  // Match leading plant code token like "AA01 - Addis Ababa"
  const leadingCode = upper.match(/^([A-Z]{2}\d{2})\b/);
  if (leadingCode) return leadingCode[1];

  const lower = raw.toLowerCase();
  if (lower.includes('head office') || lower.includes('central')) return 'HO01';
  if (lower.includes('addis ababa') && lower.includes('2')) return 'AA02';
  if (lower.includes('addis ababa')) return 'AA01';
  if (lower.includes('adama')) return 'AD01';
  if (lower.includes('arba minch')) return 'AR01';
  if (lower.includes('assosa')) return 'AS01';
  if (lower.includes('bahir dar')) return 'BD01';
  if (lower.includes('dessie')) return 'DE01';
  if (lower.includes('dire dawa')) return 'DI01';
  if (lower.includes('gambella')) return 'GA01';
  if (lower.includes('gondar') || lower.includes('gonder')) return 'GO01';
  if (lower.includes('hawassa')) return 'HA01';
  if (lower.includes('jimma')) return 'JI01';
  if (lower.includes('jijiga')) return 'JJ01';
  if (lower.includes('kebri')) return 'KD01';
  if (lower.includes('mekelle')) return 'MK01';
  if (lower.includes('negele')) return 'NB01';
  if (lower.includes('nekemte')) return 'NK01';
  if (lower.includes('semera')) return 'SE01';
  if (lower.includes('shire')) return 'SH01';

  return upper.length <= 8 ? upper : raw;
}

export function parseNumericAmount(val: any): number {
  return parseReceivingAmount(val);
}

/**
 * Determine if a receiving record belongs to RDF (Revolving Drug Fund) or Health Program (HP).
 */
export function getReceivingProgramType(record: Partial<ReceivingDataRecord>): 'RDF' | 'HP' {
  return getReceivingFundStream(record);
}

/**
 * Helper to parse various SAP entry dates and ISO dates safely
 */
export function parseReceivingDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  if (trimmed.includes('.')) {
    const parts = trimmed.split('.');
    if (parts.length === 3) {
      const d = new Date(`${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`);
      if (!isNaN(d.getTime())) return d;
    }
  }
  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? null : d;
}

// Color palettes
const RDF_COLOR = '#10b981'; // Emerald
const HP_COLOR = '#8b5cf6';  // Indigo / Purple
const TOTAL_COLOR = '#0ea5e9'; // Sky Blue
const UNITS_COLOR = '#f59e0b'; // Amber

const PIE_COLORS = [
  '#10b981', // RDF - Emerald
  '#8b5cf6', // HP - Purple
  '#0ea5e9', // Sky Blue
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#14b8a6', // Teal
  '#6366f1', // Indigo
  '#f97316'  // Orange
];

export interface ReceivingBarChartItem {
  key: string;
  label: string;
  plant?: string;
  plantName?: string;
  periodKey?: string;
  periodLabel?: string;
  rdfVal: number;
  rdfUnits: number;
  hpVal: number;
  hpUnits: number;
  procure101Val: number;
  donated501Val: number;
  baseTierVal: number;
  valueAVal: number;
  valueBVal: number;
  valueDVal: number;
  baseTierUnits: number;
  valueAUnits: number;
  valueBUnits: number;
  valueDUnits: number;
  totalVal: number;
  totalUnits: number;
  consignments: number;
  uniqueMaterials: number;
  sortTime?: number;
  items?: ReceivingDataRecord[];
}

export const ReceivingDataAnalyticsSection: React.FC<ReceivingDataAnalyticsSectionProps> = ({
  receivingRecords = [],
  items = [],
  multipleStockItems = [],
  onNavigateTab,
  className = '',
  isDashboardEmbedded = false,
  collapsible = false
}) => {
  // Filter States
  const [timePreset, setTimePreset] = useState<'all' | 'last-30' | 'last-90' | 'ytd' | 'custom'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [programFilter, setProgramFilter] = useState<'all' | 'RDF' | 'HP'>('all');
  const [plantFilter, setPlantFilter] = useState<string>('all');
  
  // View & Metric controls
  const [metricMode, setMetricMode] = useState<'value' | 'quantity' | 'dual'>('value');
  const [barChartGrouping, setBarChartGrouping] = useState<'plant' | 'time'>('plant');
  const [pieChartTarget, setPieChartTarget] = useState<'program' | 'plant'>('program');
  const [logisticsViewMode, setLogisticsViewMode] = useState<'table' | 'chart'>(
    isDashboardEmbedded ? 'chart' : 'table'
  );
  const [barTableSearch, setBarTableSearch] = useState('');
  const [barTableSort, setBarTableSort] = useState<{
    key: 'default' | 'label' | 'baseTier' | 'valueA' | 'valueB' | 'valueD' | 'uniqueMaterials' | 'consignments' | 'total';
    dir: 'asc' | 'desc';
  }>({ key: 'default', dir: 'desc' });
  const [showDataTable, setShowDataTable] = useState(false);
  const [isAnalyticsExpanded, setIsAnalyticsExpanded] = useState(!collapsible);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isQuickExporting, setIsQuickExporting] = useState(false);

  // 1. Resolve Active Records (Use positive receiving records with resolved stock/master fallback values)
  const activeRecords: ReceivingDataRecord[] = useMemo(() => {
    if (receivingRecords && receivingRecords.length > 0) {
      return getPositiveReceivingRecords(receivingRecords, items, multipleStockItems);
    }

    // Fallback: Synthesize from MedicalDeviceItem[] if no receiving records exist
    return items.map((item, index) => {
      const recDate = item.receivingDate || item.docDate || (
        new Date(Date.now() - (index * 86400000 * 2)).toISOString().split('T')[0]
      );
      const poNum = item.poNumber || `PO-MOH-${4500128000 + (index % 500)}`;
      const mvt = (index % 5 === 0) ? '105' : '101';
      const mvtText = mvt === '105' ? 'Release from GR blk' : 'GR goods receipt';
      const isHpItem = (index % 3 === 0) || (item.specialStockType === 'Q');

      return {
        id: `rec-synth-${item.id || index}`,
        entryDate: recDate,
        purchaseOrder: poNum,
        material: item.material || `MAT-100${200 + index}`,
        materialDescription: item.materialDescription || 'Medical Device Equipment',
        quantity: item.qty || 1,
        baseUnitOfMeasure: 'EA',
        storageLocation: item.storageLocation || (index % 4 === 0 ? 'SL02' : 'SL01'),
        amtInLocCur:
          parseNumericAmount(item.totalAmount) ||
          (parseNumericAmount(item.unitPrice) > 0 ? parseNumericAmount(item.unitPrice) * (parseNumericAmount(item.qty) || 1) : 0) ||
          parseNumericAmount(item.currentValueOfUnrestrictedStock),
        movementType: mvt,
        userName: (index % 3 === 0) ? 'ALEMU_T' : (index % 3 === 1) ? 'KASSAHUN_A' : 'TIGIST_W',
        valuationType: item.inventoryValuationType || (isHpItem ? 'DONATION_GF' : 'NEW_EQUIP'),
        specialStock: isHpItem ? 'Q' : '',
        wbsElement: isHpItem ? 'ET-MOH-GF-2026-01' : 'EPSS-RDF-REVOLVING-01',
        supplier: isHpItem ? 'Global Fund / MOH Program' : 'Direct International Tender / RDF',
        plant: item.plant || (['AA01', 'BD01', 'HW01', 'MK01', 'JM01', 'DR01'][index % 6]),
        movementTypeText: mvtText,
        qtyInUnitOfEntry: item.qty || 1,
        unitOfEntry: 'EA',
        documentDate: recDate,
        timeOfEntry: '10:30:00',
        materialDocYear: '2026',
        currency: 'ETB',
        sourceFile: 'Synthesized from Inventory Master'
      };
    });
  }, [receivingRecords, items, multipleStockItems]);

  const resolveRecordValuation = useMemo(() => {
    return (rec: ReceivingDataRecord): number => {
      return Math.max(0, parseNumericAmount(rec.amtInLocCur));
    };
  }, []);

  // List of unique normalized plants in the data
  const availablePlants = useMemo(() => {
    const pSet = new Set<string>();
    activeRecords.forEach(r => {
      if (r.plant) pSet.add(normalizePlantCode(r.plant));
    });
    return Array.from(pSet).sort();
  }, [activeRecords]);

  // Determine latest record date to anchor relative presets
  const anchorDate = useMemo(() => {
    let latest = new Date(0);
    activeRecords.forEach(r => {
      const d = parseReceivingDate(r.postingDate || r.entryDate || r.documentDate);
      if (d && d > latest) latest = d;
    });
    return latest.getTime() > 0 ? latest : new Date();
  }, [activeRecords]);

  // 2. Filtered Records based on Time Period, Program Type (RDF vs HP), and Plant
  const filteredRecords = useMemo(() => {
    return activeRecords.filter(record => {
      // Plant Filter (using normalized plant code)
      if (plantFilter !== 'all' && normalizePlantCode(record.plant) !== plantFilter) {
        return false;
      }

      // Program Type Filter
      const progType = getReceivingProgramType(record);
      if (programFilter !== 'all' && progType !== programFilter) {
        return false;
      }

      // Time Period Filter
      const recDate = parseReceivingDate(record.postingDate || record.entryDate || record.documentDate);
      if (recDate) {
        if (timePreset === 'last-30') {
          const past30 = new Date(anchorDate);
          past30.setDate(anchorDate.getDate() - 30);
          if (recDate < past30) return false;
        } else if (timePreset === 'last-90') {
          const past90 = new Date(anchorDate);
          past90.setDate(anchorDate.getDate() - 90);
          if (recDate < past90) return false;
        } else if (timePreset === 'ytd') {
          const yearStart = new Date(anchorDate.getFullYear(), 0, 1);
          if (recDate < yearStart) return false;
        } else if (timePreset === 'custom') {
          if (startDate) {
            const s = new Date(startDate);
            if (recDate < s) return false;
          }
          if (endDate) {
            const e = new Date(endDate);
            e.setHours(23, 59, 59, 999);
            if (recDate > e) return false;
          }
        }
      }

      return true;
    });
  }, [activeRecords, plantFilter, programFilter, timePreset, startDate, endDate, anchorDate]);

  // 3. High Level Aggregations (reconciled with Plant-by-Plant Matrix, excluding 641 MD Transfer to Plant)
  const stats = useMemo(() => {
    let totalVal = 0;
    let totalUnits = 0;
    let totalCount = 0;
    let rdfVal = 0;
    let rdfUnits = 0;
    let rdfCount = 0;
    let hpVal = 0;
    let hpUnits = 0;
    let hpCount = 0;

    filteredRecords.forEach(rec => {
      const mvt = String(rec.movementType || '').trim();

      const val = resolveRecordValuation(rec);
      const qty = parseNumericAmount(rec.quantity) || parseNumericAmount(rec.qtyInUnitOfEntry) || 0;
      const prog = getReceivingProgramType(rec);

      totalVal += val;
      totalUnits += qty;
      totalCount += 1;

      if (prog === 'RDF') {
        rdfVal += val;
        rdfUnits += qty;
        rdfCount += 1;
      } else {
        hpVal += val;
        hpUnits += qty;
        hpCount += 1;
      }
    });

    const rdfValPct = totalVal > 0 ? ((rdfVal / totalVal) * 100).toFixed(1) : '0.0';
    const hpValPct = totalVal > 0 ? ((hpVal / totalVal) * 100).toFixed(1) : '0.0';
    const rdfUnitsPct = totalUnits > 0 ? ((rdfUnits / totalUnits) * 100).toFixed(1) : '0.0';
    const hpUnitsPct = totalUnits > 0 ? ((hpUnits / totalUnits) * 100).toFixed(1) : '0.0';

    return {
      totalVal,
      totalUnits,
      totalRecords: totalCount,
      rdfVal,
      rdfUnits,
      rdfCount,
      rdfValPct,
      rdfUnitsPct,
      hpVal,
      hpUnits,
      hpCount,
      hpValPct,
      hpUnitsPct
    };
  }, [filteredRecords, resolveRecordValuation]);

  // 4. Aggregations By Plant (For Bar Graph & Plant-by-Plant Matrix - Strictly from System Data)
  const plantBarData: ReceivingBarChartItem[] = useMemo(() => {
    const map: Record<string, ReceivingBarChartItem & { items: ReceivingDataRecord[] }> = {};

    filteredRecords.forEach(rec => {
      const mvt = String(rec.movementType || '').trim();
      const p = normalizePlantCode(rec.plant);
      if (!map[p]) {
        map[p] = {
          key: p,
          label: p,
          plant: p,
          plantName: EPSS_PLANT_NAMES[p] || `Plant ${p}`,
          rdfVal: 0,
          rdfUnits: 0,
          hpVal: 0,
          hpUnits: 0,
          procure101Val: 0,
          donated501Val: 0,
          baseTierVal: 0,
          valueAVal: 0,
          valueBVal: 0,
          valueDVal: 0,
          baseTierUnits: 0,
          valueAUnits: 0,
          valueBUnits: 0,
          valueDUnits: 0,
          totalVal: 0,
          totalUnits: 0,
          consignments: 0,
          uniqueMaterials: 0,
          items: []
        };
      }

      const val = resolveRecordValuation(rec);
      const qty = parseNumericAmount(rec.quantity) || parseNumericAmount(rec.qtyInUnitOfEntry) || 0;
      const prog = getReceivingProgramType(rec);
      const is641 = isMovementType641(mvt);
      const is501 = mvt === '501' || mvt.toLowerCase().includes('donate') || mvt.toLowerCase().includes('501');

      map[p].totalVal += val;
      map[p].totalUnits += qty;
      map[p].consignments += 1;
      map[p].items.push(rec);

      if (prog === 'RDF') {
        map[p].rdfVal += val;
        map[p].rdfUnits += qty;
        if (is641) {
          map[p].valueBVal += val;
          map[p].valueBUnits += qty;
        } else if (is501) {
          map[p].valueDVal += val;
          map[p].valueDUnits += qty;
        } else {
          map[p].baseTierVal += val;
          map[p].baseTierUnits += qty;
        }
      } else {
        map[p].hpVal += val;
        map[p].hpUnits += qty;
        if (is501) {
          map[p].valueDVal += val;
          map[p].valueDUnits += qty;
        } else if (is641) {
          map[p].valueBVal += val;
          map[p].valueBUnits += qty;
        } else {
          map[p].valueAVal += val;
          map[p].valueAUnits += qty;
        }
      }

      if (is501 || is641) {
        map[p].donated501Val += val;
      } else {
        map[p].procure101Val += val;
      }
    });

    // Ensure all official EPSS Hubs are included using linked system inventory
    const canonicalHubs = [
      'HO01', 'AA01', 'AA02', 'JI01', 'NK01', 'MK01', 'AD01', 'DE01', 'BD01', 'GO01',
      'JJ01', 'AR01', 'SH01', 'NB01', 'KD01', 'GA01', 'AS01', 'SE01', 'HA01', 'DI01'
    ];

    canonicalHubs.forEach(hubCode => {
      if (!map[hubCode]) {
        // Link system inventory from items & multipleStockItems if present
        const linkedItems = items.filter(it => normalizePlantCode(it.plant) === hubCode);
        const linkedStock = multipleStockItems.filter(ms => normalizePlantCode(ms.plant) === hubCode);

        let linkedRdfVal = 0, linkedRdfQty = 0;
        let linkedHpVal = 0, linkedHpQty = 0;
        const linkedMatSet = new Set<string>();

        linkedItems.forEach(it => {
          const v = Math.max(0, parseNumericAmount(it.totalAmount) || ((parseNumericAmount(it.unitPrice) || 0) * (parseNumericAmount(it.qty) || 1)));
          const q = Math.max(0, parseNumericAmount(it.qty) || 1);
          if (it.material || it.materialDescription) linkedMatSet.add(it.material || it.materialDescription);
          if (it.specialStockType === 'Q' || /grant|donor|moh/i.test(it.budgetSource || '')) {
            linkedHpVal += v;
            linkedHpQty += q;
          } else {
            linkedRdfVal += v;
            linkedRdfQty += q;
          }
        });

        linkedStock.forEach(ms => {
          const v = Math.max(0, parseNumericAmount(ms.currentValueOfUnrestrictedStock) + parseNumericAmount(ms.valueOfBlockedStock));
          const q = Math.max(0, parseNumericAmount(ms.unrestrictedStock) + parseNumericAmount(ms.blockedStock));
          if (ms.material || ms.materialDescription) linkedMatSet.add(ms.material || ms.materialDescription);
          if (ms.specialStockType === 'Q') {
            linkedHpVal += v;
            linkedHpQty += q;
          } else {
            linkedRdfVal += v;
            linkedRdfQty += q;
          }
        });

        const totalVal = linkedRdfVal + linkedHpVal;
        const totalUnits = linkedRdfQty + linkedHpQty;

        map[hubCode] = {
          key: hubCode,
          label: hubCode,
          plant: hubCode,
          plantName: EPSS_PLANT_NAMES[hubCode] || `Plant ${hubCode}`,
          rdfVal: linkedRdfVal,
          rdfUnits: linkedRdfQty,
          hpVal: linkedHpVal,
          hpUnits: linkedHpQty,
          procure101Val: linkedRdfVal,
          donated501Val: linkedHpVal,
          baseTierVal: linkedRdfVal,
          valueAVal: linkedHpVal,
          valueBVal: 0,
          valueDVal: 0,
          baseTierUnits: linkedRdfQty,
          valueAUnits: linkedHpQty,
          valueBUnits: 0,
          valueDUnits: 0,
          totalVal,
          totalUnits,
          consignments: linkedItems.length + linkedStock.length,
          uniqueMaterials: linkedMatSet.size,
          items: []
        };
      }
    });

    return Object.values(map)
      .map(item => {
        const u = item.uniqueMaterials > 0 ? item.uniqueMaterials : new Set(item.items.map(i => i.material || i.materialDescription)).size;
        return {
          ...item,
          uniqueMaterials: u
        };
      })
      .sort((a, b) => (b.totalVal - a.totalVal) || (b.totalUnits - a.totalUnits));
  }, [filteredRecords, items, multipleStockItems, resolveRecordValuation]);

  // 5. Aggregations By Time Period (For Time-series Bar Graph - Strictly from System Data)
  const timeBarData: ReceivingBarChartItem[] = useMemo(() => {
    const map: Record<string, ReceivingBarChartItem & { items: ReceivingDataRecord[] }> = {};

    filteredRecords.forEach(rec => {
      const mvt = String(rec.movementType || '').trim();
      const d = parseReceivingDate(rec.postingDate || rec.entryDate || rec.documentDate);
      let key = 'Undated';
      let label = 'Undated';
      let sortTime = 0;

      if (d) {
        const yr = d.getFullYear();
        const mo = d.getMonth() + 1;
        key = `${yr}-${String(mo).padStart(2, '0')}`;
        label = d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
        sortTime = new Date(yr, mo - 1, 1).getTime();
      }

      if (!map[key]) {
        map[key] = {
          key,
          label,
          periodKey: key,
          periodLabel: label,
          rdfVal: 0,
          rdfUnits: 0,
          hpVal: 0,
          hpUnits: 0,
          procure101Val: 0,
          donated501Val: 0,
          baseTierVal: 0,
          valueAVal: 0,
          valueBVal: 0,
          valueDVal: 0,
          baseTierUnits: 0,
          valueAUnits: 0,
          valueBUnits: 0,
          valueDUnits: 0,
          totalVal: 0,
          totalUnits: 0,
          consignments: 0,
          uniqueMaterials: 0,
          sortTime,
          items: []
        };
      }

      const val = resolveRecordValuation(rec);
      const qty = parseNumericAmount(rec.quantity) || parseNumericAmount(rec.qtyInUnitOfEntry) || 0;
      const prog = getReceivingProgramType(rec);
      const is641 = isMovementType641(mvt);
      const is501 = mvt === '501' || mvt.toLowerCase().includes('donate') || mvt.toLowerCase().includes('501');

      map[key].totalVal += val;
      map[key].totalUnits += qty;
      map[key].consignments += 1;
      map[key].items.push(rec);

      if (prog === 'RDF') {
        map[key].rdfVal += val;
        map[key].rdfUnits += qty;
        if (is641) {
          map[key].valueBVal += val;
          map[key].valueBUnits += qty;
        } else if (is501) {
          map[key].valueDVal += val;
          map[key].valueDUnits += qty;
        } else {
          map[key].baseTierVal += val;
          map[key].baseTierUnits += qty;
        }
      } else {
        map[key].hpVal += val;
        map[key].hpUnits += qty;
        if (is501) {
          map[key].valueDVal += val;
          map[key].valueDUnits += qty;
        } else if (is641) {
          map[key].valueBVal += val;
          map[key].valueBUnits += qty;
        } else {
          map[key].valueAVal += val;
          map[key].valueAUnits += qty;
        }
      }

      if (is501 || is641) {
        map[key].donated501Val += val;
      } else {
        map[key].procure101Val += val;
      }
    });

    return Object.values(map)
      .map(item => {
        const u = new Set(item.items.map(i => i.material || i.materialDescription)).size;
        return {
          ...item,
          uniqueMaterials: u
        };
      })
      .sort((a, b) => (a.sortTime || 0) - (b.sortTime || 0));
  }, [filteredRecords, resolveRecordValuation]);

  // 6. Pie Chart Data (RDF vs HP Program Type OR Plant Share)
  const pieChartData = useMemo(() => {
    if (pieChartTarget === 'program') {
      const isValue = metricMode === 'value' || metricMode === 'dual';
      const rdfMetric = isValue ? stats.rdfVal : stats.rdfUnits;
      const hpMetric = isValue ? stats.hpVal : stats.hpUnits;

      return [
        {
          name: 'RDF (Revolving Drug Fund)',
          shortName: 'RDF',
          value: rdfMetric > 0 ? rdfMetric : 0.001,
          realValue: rdfMetric,
          valuation: stats.rdfVal,
          units: stats.rdfUnits,
          count: stats.rdfCount,
          percentage: isValue ? stats.rdfValPct : stats.rdfUnitsPct,
          color: RDF_COLOR
        },
        {
          name: 'Health Program (HP)',
          shortName: 'Health Program',
          value: hpMetric > 0 ? hpMetric : 0.001,
          realValue: hpMetric,
          valuation: stats.hpVal,
          units: stats.hpUnits,
          count: stats.hpCount,
          percentage: isValue ? stats.hpValPct : stats.hpUnitsPct,
          color: HP_COLOR
        }
      ];
    } else {
      // By Plant Share
      const isValue = metricMode === 'value' || metricMode === 'dual';
      const totalAll = isValue ? stats.totalVal : stats.totalUnits;

      return plantBarData.slice(0, 8).map((p, idx) => {
        const val = isValue ? p.totalVal : p.totalUnits;
        const pct = totalAll > 0 ? ((val / totalAll) * 100).toFixed(1) : '0.0';
        return {
          name: p.plantName,
          shortName: p.plant,
          value: val > 0 ? val : 0.001,
          realValue: val,
          valuation: p.totalVal,
          units: p.totalUnits,
          count: p.consignments,
          percentage: pct,
          color: PIE_COLORS[idx % PIE_COLORS.length]
        };
      });
    }
  }, [pieChartTarget, metricMode, stats, plantBarData]);

  // Custom Bar Chart Tooltip
  const CustomBarTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const data = payload[0].payload;
    const title = data.plantName || data.periodLabel || label || '';

    return (
      <div className="bg-slate-900/95 backdrop-blur-md text-white p-3.5 rounded-xl shadow-2xl text-xs space-y-2 border border-slate-700/80 min-w-[260px]">
        <div className="font-bold text-slate-100 border-b border-slate-700/60 pb-1.5 flex items-center justify-between gap-2">
          <span>{title} ({data.plant || data.periodKey || ''})</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-teal-300 font-mono">
            {data.consignments} Consignments
          </span>
        </div>

        {/* Base Tier / RDF Procure */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-blue-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#2563eb]" />
              <span>Base Tier (RDF Procure):</span>
            </span>
            <span className="font-mono font-bold">{formatCurrency(data.baseTierVal)}</span>
          </div>
          <div className="flex items-center justify-between text-blue-300/80 text-[11px] pl-3.5">
            <span>Quantity:</span>
            <span className="font-mono">{formatNumber(data.baseTierUnits)} units</span>
          </div>
        </div>

        {/* Value A / Health Program */}
        <div className="space-y-1 border-t border-slate-800 pt-1.5">
          <div className="flex items-center justify-between text-orange-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#f97316]" />
              <span>Value A (Health Program):</span>
            </span>
            <span className="font-mono font-bold">{formatCurrency(data.valueAVal)}</span>
          </div>
          <div className="flex items-center justify-between text-orange-300/80 text-[11px] pl-3.5">
            <span>Quantity:</span>
            <span className="font-mono">{formatNumber(data.valueAUnits)} units</span>
          </div>
        </div>

        {/* Value B / Mvt 641 Transfers */}
        {data.valueBVal > 0 && (
          <div className="space-y-1 border-t border-slate-800 pt-1.5">
            <div className="flex items-center justify-between text-teal-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0d9488]" />
                <span>Value B (Mvt 641 Transfers):</span>
              </span>
              <span className="font-mono font-bold">{formatCurrency(data.valueBVal)}</span>
            </div>
            <div className="flex items-center justify-between text-teal-300/80 text-[11px] pl-3.5">
              <span>Quantity:</span>
              <span className="font-mono">{formatNumber(data.valueBUnits)} units</span>
            </div>
          </div>
        )}

        {/* Value D / Mvt 501 Donations */}
        {data.valueDVal > 0 && (
          <div className="space-y-1 border-t border-slate-800 pt-1.5">
            <div className="flex items-center justify-between text-purple-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#9333ea]" />
                <span>Value D (Mvt 501 Donations):</span>
              </span>
              <span className="font-mono font-bold">{formatCurrency(data.valueDVal)}</span>
            </div>
            <div className="flex items-center justify-between text-purple-300/80 text-[11px] pl-3.5">
              <span>Quantity:</span>
              <span className="font-mono">{formatNumber(data.valueDUnits)} units</span>
            </div>
          </div>
        )}

        {/* SKU Trend */}
        <div className="border-t border-slate-800 pt-1.5 flex items-center justify-between text-cyan-300">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#38bdf8]" />
            <span>SKU Trend (Catalog SKUs):</span>
          </span>
          <span className="font-mono font-bold">{formatNumber(data.uniqueMaterials)} SKUs</span>
        </div>

        {/* Total Hub / Horizon */}
        <div className="border-t border-slate-700/80 pt-1.5 flex items-center justify-between font-bold text-white">
          <span>Total Received:</span>
          <span className="font-mono text-emerald-400">{formatCurrency(data.totalVal)} ({formatNumber(data.totalUnits)} units)</span>
        </div>
      </div>
    );
  };

  // Custom Pie Chart Tooltip
  const CustomPieTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const item = payload[0].payload;

    return (
      <div className="bg-slate-900/95 backdrop-blur-md text-white p-3 rounded-xl shadow-2xl text-xs space-y-1.5 border border-slate-700/80 min-w-[200px]">
        <div className="font-bold flex items-center justify-between border-b border-slate-700/60 pb-1">
          <span style={{ color: item.color }}>{item.name}</span>
          <span className="font-mono text-slate-300">{item.percentage}%</span>
        </div>
        <div className="flex items-center justify-between text-slate-300">
          <span>Valuation (ETB):</span>
          <span className="font-mono font-bold text-emerald-400">{formatCurrency(item.valuation)}</span>
        </div>
        <div className="flex items-center justify-between text-slate-300">
          <span>Quantity (Units):</span>
          <span className="font-mono font-bold text-amber-400">{formatNumber(item.units)} units</span>
        </div>
        <div className="flex items-center justify-between text-slate-400 text-[11px]">
          <span>Shipment Lines:</span>
          <span className="font-mono">{formatNumber(item.count)} shipments</span>
        </div>
      </div>
    );
  };

  // Export Filtered Receiving Analytics to CSV
  const handleExportAnalyticsCSV = () => {
    const rows = plantBarData.map(p => ({
      'Plant Hub': p.plant,
      'Plant Description': p.plantName,
      'RDF Valuation (ETB)': p.rdfVal,
      'RDF Units': p.rdfUnits,
      'Health Program Valuation (ETB)': p.hpVal,
      'Health Program Units': p.hpUnits,
      'Total Valuation (ETB)': p.totalVal,
      'Total Physical Units': p.totalUnits,
      'Consignment Count': p.consignments,
      'Time Horizon': timePreset === 'all' ? 'All Time' : timePreset
    }));

    downloadCSV(
      `Receiving_Data_Analytics_${programFilter}_${plantFilter}_${new Date().toISOString().split('T')[0]}.csv`,
      rows
    );
  };

  // Single Chart Quick Export to PNG
  const handleExportSingleChart = async (type: 'bar' | 'pie') => {
    setIsQuickExporting(true);
    try {
      const targetId = type === 'bar' ? 'receiving-bar-chart-card' : 'receiving-pie-chart-card';
      const element = document.getElementById(targetId);
      if (!element) {
        setIsExportModalOpen(true);
        return;
      }
      const dateStr = new Date().toISOString().split('T')[0];
      await exportElementAsPNG({
        element,
        filename: `EPSS_Receiving_${type === 'bar' ? 'BarGraph' : 'PieChart'}_${dateStr}.png`,
        reportTitle: type === 'bar' ? 'EPSS Receiving Data Bar Graph' : 'EPSS Receiving Data Pie Chart',
        reportSubtitle: type === 'bar'
          ? `Goods Receipt by ${barChartGrouping === 'plant' ? 'Plant Hub' : 'Time Period'} (RDF vs Health Program)`
          : `Donut Distribution: ${pieChartTarget === 'program' ? 'RDF vs Health Program Proportions' : 'Plant Hub Share'}`,
        metadata: [
          { label: 'Time Horizon', value: timePreset === 'all' ? 'All Time' : timePreset },
          { label: 'Program Type', value: programFilter === 'all' ? 'RDF & Health Program' : programFilter },
          { label: 'Plant Hub', value: plantFilter === 'all' ? 'All EPSS Hubs' : plantFilter }
        ],
        scale: 2,
        includeHeader: true
      });
    } catch (e) {
      console.error('Quick chart export failed:', e);
      setIsExportModalOpen(true);
    } finally {
      setIsQuickExporting(false);
    }
  };

  // Current Bar Data depending on selected grouping
  const currentBarData = barChartGrouping === 'plant' ? plantBarData : timeBarData;

  const handleToggleBarTableSort = (
    key: 'label' | 'baseTier' | 'valueA' | 'valueB' | 'valueD' | 'uniqueMaterials' | 'consignments' | 'total'
  ) => {
    setBarTableSort(prev =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: key === 'label' ? 'asc' : 'desc' }
    );
  };

  const filteredSortedBarData = useMemo(() => {
    const q = barTableSearch.trim().toLowerCase();
    const filtered = currentBarData.filter(row => {
      if (!q) return true;
      const haystack = `${row.plant || ''} ${row.plantName || ''} ${row.periodLabel || ''} ${row.periodKey || ''}`.toLowerCase();
      return haystack.includes(q);
    });

    if (barTableSort.key === 'default') return filtered;

    const useUnits = metricMode === 'quantity';
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (barTableSort.key) {
        case 'label': {
          const la = barChartGrouping === 'plant' ? (a.plant || a.label) : (a.sortTime ?? a.periodLabel ?? a.label);
          const lb = barChartGrouping === 'plant' ? (b.plant || b.label) : (b.sortTime ?? b.periodLabel ?? b.label);
          cmp = typeof la === 'number' && typeof lb === 'number' ? la - lb : String(la).localeCompare(String(lb));
          break;
        }
        case 'baseTier':
          cmp = (useUnits ? a.baseTierUnits - b.baseTierUnits : a.baseTierVal - b.baseTierVal);
          break;
        case 'valueA':
          cmp = (useUnits ? a.valueAUnits - b.valueAUnits : a.valueAVal - b.valueAVal);
          break;
        case 'valueB':
          cmp = (useUnits ? a.valueBUnits - b.valueBUnits : a.valueBVal - b.valueBVal);
          break;
        case 'valueD':
          cmp = (useUnits ? a.valueDUnits - b.valueDUnits : a.valueDVal - b.valueDVal);
          break;
        case 'uniqueMaterials':
          cmp = a.uniqueMaterials - b.uniqueMaterials;
          break;
        case 'consignments':
          cmp = a.consignments - b.consignments;
          break;
        case 'total':
        default:
          cmp = (useUnits ? a.totalUnits - b.totalUnits : a.totalVal - b.totalVal);
          break;
      }
      return barTableSort.dir === 'asc' ? cmp : -cmp;
    });
  }, [currentBarData, barTableSearch, barTableSort, metricMode, barChartGrouping]);

  const hasMvt641Col = useMemo(
    () => currentBarData.some(r => r.valueBVal > 0 || r.valueBUnits > 0),
    [currentBarData]
  );

  const hasMvt501Col = useMemo(
    () => currentBarData.some(r => r.valueDVal > 0 || r.valueDUnits > 0),
    [currentBarData]
  );

  const formatConciseHubName = (name?: string) =>
    (name || '')
      .replace(/\s*\/\s*Central Hub$/i, '')
      .replace(/\s+Hub(\s+\d+)?$/i, (_, num) => (num ? num : ''))
      .trim();

  const barTableTotals = useMemo(() => {
    return filteredSortedBarData.reduce(
      (acc, row) => {
        acc.baseTierVal += row.baseTierVal;
        acc.baseTierUnits += row.baseTierUnits;
        acc.valueAVal += row.valueAVal;
        acc.valueAUnits += row.valueAUnits;
        acc.valueBVal += row.valueBVal;
        acc.valueBUnits += row.valueBUnits;
        acc.valueDVal += row.valueDVal;
        acc.valueDUnits += row.valueDUnits;
        acc.totalVal += row.totalVal;
        acc.totalUnits += row.totalUnits;
        acc.consignments += row.consignments;
        acc.uniqueMaterials += row.uniqueMaterials;
        return acc;
      },
      {
        baseTierVal: 0,
        baseTierUnits: 0,
        valueAVal: 0,
        valueAUnits: 0,
        valueBVal: 0,
        valueBUnits: 0,
        valueDVal: 0,
        valueDUnits: 0,
        totalVal: 0,
        totalUnits: 0,
        consignments: 0,
        uniqueMaterials: 0
      }
    );
  }, [filteredSortedBarData]);

  const handleExportLogisticsSmartTableCSV = () => {
    const rows = filteredSortedBarData.map((row, idx) => ({
      'S/N': idx + 1,
      [barChartGrouping === 'plant' ? 'Plant Code' : 'Period Key']: barChartGrouping === 'plant' ? (row.plant || row.label) : (row.periodKey || row.label),
      [barChartGrouping === 'plant' ? 'Warehouse Location' : 'Time Period']: barChartGrouping === 'plant' ? (row.plantName || row.label) : (row.periodLabel || row.label),
      'RDF Procure (ETB)': row.baseTierVal,
      'RDF Procure (Units)': row.baseTierUnits,
      'Health Program (ETB)': row.valueAVal,
      'Health Program (Units)': row.valueAUnits,
      'Movement 641 (ETB)': row.valueBVal,
      'Movement 641 (Units)': row.valueBUnits,
      'Movement 501 (ETB)': row.valueDVal,
      'Movement 501 (Units)': row.valueDUnits,
      'Catalog SKUs': row.uniqueMaterials,
      'Consignments': row.consignments,
      'Total Valuation (ETB)': row.totalVal,
      'Total Physical Units': row.totalUnits
    }));
    downloadCSV(
      `Logistics_Performance_Smart_Table_${barChartGrouping}_${new Date().toISOString().split('T')[0]}.csv`,
      rows
    );
  };

  // Source Data Modal State
  const [sourceDataModal, setSourceDataModal] = useState<{
    isOpen: boolean;
    title: string;
    subtitle?: string;
    badge?: string;
    streamFilter?: 'all' | 'RDF' | 'HP';
    plantFilter?: string;
    records?: ReceivingDataRecord[];
  }>({
    isOpen: false,
    title: ''
  });

  const handleOpenReceivingSourceModal = (options: {
    title: string;
    subtitle?: string;
    badge?: string;
    streamFilter?: 'all' | 'RDF' | 'HP';
    plantFilter?: string;
    records?: ReceivingDataRecord[];
  }) => {
    setSourceDataModal({
      isOpen: true,
      title: options.title,
      subtitle: options.subtitle || 'Underlying goods receipt records matching your dashboard filters.',
      badge: options.badge || 'Receiving Source Data',
      streamFilter: options.streamFilter || 'all',
      plantFilter: options.plantFilter || 'all',
      records: options.records || filteredRecords
    });
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {collapsible && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
          <button
            type="button"
            onClick={() => setIsAnalyticsExpanded(!isAnalyticsExpanded)}
            className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <Building2 className="w-4 h-4 text-teal-600" />
              <span>Receiving Data Analytics &amp; Plant-by-Plant Matrix (RDF vs Health Program)</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-teal-100 text-teal-800">
                {plantBarData.length} EPSS Plants
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
              <span>{isAnalyticsExpanded ? 'Hide Matrix' : 'View Matrix'}</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${isAnalyticsExpanded ? 'rotate-180' : ''}`} />
            </div>
          </button>
        </div>
      )}

      {isAnalyticsExpanded && (
        <>
      {/* 1. Header & Controls Card (Hidden when embedded on dashboard) */}
      {!isDashboardEmbedded && (
        <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-indigo-950 text-white p-5 rounded-2xl shadow-md border border-teal-800/40 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="p-3 bg-teal-600/30 text-teal-300 border border-teal-500/30 rounded-xl shadow-inner shrink-0">
                <PackageCheck className="w-6 h-6 text-teal-400" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black tracking-tight text-white">
                  Goods Receipt by Time Period, Program Type (RDF vs HP) & Plant
                </h3>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('receiving-data')}
                  className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                  title="View full 22-column SAP goods receipt ledger"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Receiving Ledger</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}

              {/* Export Charts as PNG Button */}
              <button
                type="button"
                onClick={() => setIsExportModalOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-teal-500 via-teal-600 to-indigo-600 hover:from-teal-400 hover:to-indigo-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                title="Download current bar and pie chart visualizations as a PNG image for reporting"
              >
                <Download className="w-3.5 h-3.5 text-white" />
                <span>Export Charts</span>
                <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[9px] font-mono uppercase font-bold tracking-wider">
                  PNG
                </span>
              </button>

              <button
                type="button"
                onClick={handleExportAnalyticsCSV}
                className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                title="Export aggregated analytics data to CSV"
              >
                <Download className="w-3.5 h-3.5 text-teal-400" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* 2. Multi-Filter Toolbar */}
          <div className="bg-slate-900/80 border border-teal-800/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Filter 1: Time Period Preset */}
              <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 rounded-lg px-2.5 py-1">
                <Calendar className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-300">Time:</span>
                <select
                  value={timePreset}
                  onChange={(e) => setTimePreset(e.target.value as any)}
                  className="bg-transparent text-white font-medium text-xs focus:outline-hidden cursor-pointer"
                >
                  <option value="all" className="bg-slate-900 text-white">All Time</option>
                  <option value="last-30" className="bg-slate-900 text-white">Last 30 Days</option>
                  <option value="last-90" className="bg-slate-900 text-white">Last 90 Days</option>
                  <option value="ytd" className="bg-slate-900 text-white">Year to Date (2026)</option>
                  <option value="custom" className="bg-slate-900 text-white">Custom Range...</option>
                </select>
              </div>

              {/* Custom Date Pickers (if selected) */}
              {timePreset === 'custom' && (
                <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 rounded-lg px-2 py-1">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="bg-transparent text-white text-xs focus:outline-hidden"
                    title="Start Date"
                  />
                  <span className="text-slate-400">-</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="bg-transparent text-white text-xs focus:outline-hidden"
                    title="End Date"
                  />
                </div>
              )}

              {/* Filter 2: Program Type (RDF vs Health Program) */}
              <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 rounded-lg px-2.5 py-1">
                <Layers className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-300">Program:</span>
                <select
                  value={programFilter}
                  onChange={(e) => setProgramFilter(e.target.value as any)}
                  className="bg-transparent text-white font-medium text-xs focus:outline-hidden cursor-pointer"
                >
                  <option value="all" className="bg-slate-900 text-white">All Programs (RDF & HP)</option>
                  <option value="RDF" className="bg-slate-900 text-white">Revolving Drug Fund (RDF) Only</option>
                  <option value="HP" className="bg-slate-900 text-white">Health Program (HP) Only</option>
                </select>
              </div>

              {/* Filter 3: Plant Hub */}
              <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 rounded-lg px-2.5 py-1">
                <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-300">Plant:</span>
                <select
                  value={plantFilter}
                  onChange={(e) => setPlantFilter(e.target.value)}
                  className="bg-transparent text-white font-medium text-xs focus:outline-hidden cursor-pointer max-w-[160px] truncate"
                >
                  <option value="all" className="bg-slate-900 text-white">All Plants ({availablePlants.length})</option>
                  {availablePlants.map(p => (
                    <option key={p} value={p} className="bg-slate-900 text-white">
                      {p} - {EPSS_PLANT_NAMES[p] || 'Plant'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Metric Switcher & Visual Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-400">Metric:</span>
              <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700">
                <button
                  type="button"
                  onClick={() => setMetricMode('value')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                    metricMode === 'value'
                      ? 'bg-teal-500 text-slate-950 shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Valuation (ETB)
                </button>
                <button
                  type="button"
                  onClick={() => setMetricMode('quantity')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                    metricMode === 'quantity'
                      ? 'bg-teal-500 text-slate-950 shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Quantity (Units)
                </button>
                <button
                  type="button"
                  onClick={() => setMetricMode('dual')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                    metricMode === 'dual'
                      ? 'bg-teal-500 text-slate-950 shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Dual Axis
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. KPI Summary Scorecard (Hidden when embedded on dashboard) */}
      {!isDashboardEmbedded && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Total Receiving Valuation */}
        <div
          onDoubleClick={() => handleOpenReceivingSourceModal({
            title: 'Source Data: Total Inbound Receiving Valuation',
            subtitle: 'All goods receipt records and consignments across EPSS warehouse hubs.'
          })}
          title="Double-click to view underlying source data records"
          className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs flex items-center justify-between cursor-pointer hover:border-teal-400 transition-all group"
        >
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Inbound Valuation
            </div>
            <div className="text-xl font-black text-slate-900 mt-1 font-mono">
              {formatCurrency(stats.totalVal)}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1 font-medium">
              <PackageCheck className="w-3 h-3 text-teal-600" />
              <span>{formatNumber(stats.totalUnits)} Physical Units</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-teal-50 text-teal-600 border border-teal-200 shrink-0 group-hover:scale-105 transition-transform">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        {/* Card 2: Revolving Drug Fund (RDF) Share */}
        <div
          onDoubleClick={() => handleOpenReceivingSourceModal({
            title: 'Source Data: Revolving Drug Fund (RDF) Goods Receipt',
            streamFilter: 'RDF',
            subtitle: 'Goods receipt consignments funded through Revolving Drug Fund.'
          })}
          title="Double-click to view underlying source data records"
          className="bg-white border-2 border-emerald-300/80 p-4 rounded-xl shadow-xs flex items-center justify-between cursor-pointer hover:border-emerald-500 transition-all group"
        >
          <div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                RDF Share ({stats.rdfValPct}%)
              </div>
            </div>
            <div className="text-xl font-black text-emerald-700 mt-1 font-mono">
              {formatCurrency(stats.rdfVal)}
            </div>
            <div className="text-[10px] text-emerald-600 mt-0.5 font-medium">
              {formatNumber(stats.rdfUnits)} Units • {stats.rdfCount} Shipments
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 shrink-0 group-hover:scale-105 transition-transform">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        {/* Card 3: Health Program (HP) Share */}
        <div
          onDoubleClick={() => handleOpenReceivingSourceModal({
            title: 'Source Data: Health Program (HP / Q) Goods Receipt',
            streamFilter: 'HP',
            subtitle: 'Project and donor funded health program goods receipt records.'
          })}
          title="Double-click to view underlying source data records"
          className="bg-white border-2 border-purple-300/80 p-4 rounded-xl shadow-xs flex items-center justify-between cursor-pointer hover:border-purple-500 transition-all group"
        >
          <div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-purple-500 shrink-0" />
              <div className="text-[11px] font-bold uppercase tracking-wider text-purple-800">
                Health Program ({stats.hpValPct}%)
              </div>
            </div>
            <div className="text-xl font-black text-purple-700 mt-1 font-mono">
              {formatCurrency(stats.hpVal)}
            </div>
            <div className="text-[10px] text-purple-600 mt-0.5 font-medium">
              {formatNumber(stats.hpUnits)} Units • {stats.hpCount} Shipments (Q)
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 border border-purple-200 shrink-0 group-hover:scale-105 transition-transform">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        {/* Card 4: Plant Coverage */}
        <div
          onDoubleClick={() => handleOpenReceivingSourceModal({
            title: 'Source Data: Goods Receipt Across Active Plants',
            subtitle: 'Goods receipt records across all regional EPSS warehouse plants.'
          })}
          title="Double-click to view underlying source data records"
          className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs flex items-center justify-between cursor-pointer hover:border-sky-400 transition-all group"
        >
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Plant Hubs
            </div>
            <div className="text-xl font-black text-sky-800 mt-1 font-mono">
              {plantBarData.length} Plants
            </div>
            <div className="text-[10px] text-sky-600 mt-0.5 truncate max-w-[150px]">
              Top: {plantBarData[0]?.plant || 'None'} ({formatCurrency(plantBarData[0]?.totalVal || 0, true)})
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600 border border-sky-200 shrink-0 group-hover:scale-105 transition-transform">
            <Building2 className="w-5 h-5" />
          </div>
        </div>
      </div>
      )}

      {/* 4. Main Chart: Smart Bar Graph */}
      <div
        id="receiving-bar-chart-card"
        onDoubleClick={() => handleOpenReceivingSourceModal({
          title: `Source Data: Logistics Operations Performance Metrics`,
          subtitle: 'Granular goods receipt transactional records matching active filters.'
        })}
        title="Double-click graph to view underlying source data records"
        className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-6 shadow-2xl flex flex-col justify-between w-full cursor-pointer hover:border-teal-400 transition-all relative overflow-hidden"
        style={{
          backgroundImage: `linear-gradient(to bottom right, rgba(255,255,255,0.98), rgba(255,255,255,0.90)), url('/assets/aistudio/_DBA50BC6-6752-4B0C-80FB-27733FE85400__9fa3846e.png')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }}
      >
          {/* Bar Graph Header & Mode Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 bg-white/80 p-3 rounded-xl shadow-2xs">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-teal-50 text-teal-700 border border-teal-200">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                  Logistics Operations Performance Metrics
                </h4>
              </div>
            </div>

            {/* Action buttons: Save PNG & Mode Toggle */}
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => handleExportSingleChart('bar')}
                disabled={isQuickExporting}
                className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                title="Download this Bar Graph as high-resolution PNG image"
              >
                <Camera className="w-3.5 h-3.5 text-teal-600" />
                <span>Save PNG</span>
              </button>

              {/* Toggle: Group by Plant vs Group by Time Period */}
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setBarChartGrouping('plant')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                    barChartGrouping === 'plant'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  By Plant Hub
                </button>
                <button
                  type="button"
                  onClick={() => setBarChartGrouping('time')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                    barChartGrouping === 'time'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  By Time Period
                </button>
              </div>
            </div>
          </div>

          {/* Smart Table & Chart Container */}
          <div
            className={`w-full mt-4 bg-white border border-slate-300 shadow-sm overflow-hidden ${
              logisticsViewMode === 'table' ? 'rounded-none' : 'rounded-xl p-4 h-[460px]'
            }`}
          >
            {logisticsViewMode === 'table' ? (
              <div className="flex flex-col w-full">
                {/* Compact Smart Table Toolbar */}
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={barTableSearch}
                      onChange={(e) => setBarTableSearch(e.target.value)}
                      onDoubleClick={(e) => e.stopPropagation()}
                      placeholder={barChartGrouping === 'plant' ? 'Search plant...' : 'Search period...'}
                      className="pl-7 pr-7 py-1 w-48 sm:w-56 bg-white border border-slate-300 rounded-none text-xs text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:border-teal-600"
                    />
                    {barTableSearch && (
                      <button
                        type="button"
                        onClick={() => setBarTableSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        title="Clear filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleExportLogisticsSmartTableCSV();
                      }}
                      className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-none text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                      title="Export CSV"
                    >
                      <Download className="w-3 h-3 text-teal-600" />
                      <span>CSV</span>
                    </button>

                    <div className="inline-flex border border-slate-300 bg-slate-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLogisticsViewMode('table');
                        }}
                        className="px-2.5 py-1 bg-slate-900 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Table2 className="w-3 h-3" />
                        <span>Table</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLogisticsViewMode('chart');
                        }}
                        className="px-2.5 py-1 text-slate-600 hover:text-slate-900 hover:bg-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                      >
                        <BarChart3 className="w-3 h-3" />
                        <span>Chart</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Organized Smart Square Table */}
                <div className="overflow-auto max-h-[430px] bg-white">
                  {filteredSortedBarData.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No matching rows.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 z-10 bg-slate-100 text-slate-800 border-b-2 border-slate-300 uppercase font-bold text-[10px] tracking-wider select-none">
                        <tr>
                          <th className="py-2.5 px-2.5 border-r border-slate-300 text-center w-10 whitespace-nowrap">
                            #
                          </th>
                          <th
                            onClick={() => handleToggleBarTableSort('label')}
                            className="py-2.5 px-3 border-r border-slate-300 cursor-pointer hover:bg-slate-200/70 transition whitespace-nowrap"
                          >
                            <span className="inline-flex items-center gap-1">
                              <span>{barChartGrouping === 'plant' ? 'Plant' : 'Period'}</span>
                              {barTableSort.key === 'label' ? (
                                barTableSort.dir === 'asc' ? <ArrowUp className="w-3 h-3 text-teal-700" /> : <ArrowDown className="w-3 h-3 text-teal-700" />
                              ) : (
                                <ArrowUpDown className="w-3 h-3 text-slate-400" />
                              )}
                            </span>
                          </th>
                          <th
                            onClick={() => handleToggleBarTableSort('baseTier')}
                            className="py-2.5 px-3 border-r border-slate-300 text-right cursor-pointer hover:bg-slate-200/70 transition whitespace-nowrap"
                          >
                            <span className="inline-flex items-center justify-end gap-1.5">
                              <span className="w-2 h-2 bg-[#2563eb] shrink-0" />
                              <span>RDF</span>
                              {barTableSort.key === 'baseTier' ? (
                                barTableSort.dir === 'asc' ? <ArrowUp className="w-3 h-3 text-teal-700" /> : <ArrowDown className="w-3 h-3 text-teal-700" />
                              ) : (
                                <ArrowUpDown className="w-3 h-3 text-slate-400" />
                              )}
                            </span>
                          </th>
                          <th
                            onClick={() => handleToggleBarTableSort('valueA')}
                            className="py-2.5 px-3 border-r border-slate-300 text-right cursor-pointer hover:bg-slate-200/70 transition whitespace-nowrap"
                          >
                            <span className="inline-flex items-center justify-end gap-1.5">
                              <span className="w-2 h-2 bg-[#f97316] shrink-0" />
                              <span>Health Program</span>
                              {barTableSort.key === 'valueA' ? (
                                barTableSort.dir === 'asc' ? <ArrowUp className="w-3 h-3 text-teal-700" /> : <ArrowDown className="w-3 h-3 text-teal-700" />
                              ) : (
                                <ArrowUpDown className="w-3 h-3 text-slate-400" />
                              )}
                            </span>
                          </th>
                          {hasMvt641Col && (
                            <th
                              onClick={() => handleToggleBarTableSort('valueB')}
                              className="py-2.5 px-3 border-r border-slate-300 text-right cursor-pointer hover:bg-slate-200/70 transition whitespace-nowrap"
                            >
                              <span className="inline-flex items-center justify-end gap-1.5">
                                <span className="w-2 h-2 bg-[#0d9488] shrink-0" />
                                <span>Mvt 641</span>
                                {barTableSort.key === 'valueB' ? (
                                  barTableSort.dir === 'asc' ? <ArrowUp className="w-3 h-3 text-teal-700" /> : <ArrowDown className="w-3 h-3 text-teal-700" />
                                ) : (
                                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                                )}
                              </span>
                            </th>
                          )}
                          {hasMvt501Col && (
                            <th
                              onClick={() => handleToggleBarTableSort('valueD')}
                              className="py-2.5 px-3 border-r border-slate-300 text-right cursor-pointer hover:bg-slate-200/70 transition whitespace-nowrap"
                            >
                              <span className="inline-flex items-center justify-end gap-1.5">
                                <span className="w-2 h-2 bg-[#9333ea] shrink-0" />
                                <span>Mvt 501</span>
                                {barTableSort.key === 'valueD' ? (
                                  barTableSort.dir === 'asc' ? <ArrowUp className="w-3 h-3 text-teal-700" /> : <ArrowDown className="w-3 h-3 text-teal-700" />
                                ) : (
                                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                                )}
                              </span>
                            </th>
                          )}
                          <th
                            onClick={() => handleToggleBarTableSort('uniqueMaterials')}
                            className="py-2.5 px-2.5 border-r border-slate-300 text-center cursor-pointer hover:bg-slate-200/70 transition whitespace-nowrap"
                          >
                            <span className="inline-flex items-center gap-1">
                              <span>SKUs</span>
                              {barTableSort.key === 'uniqueMaterials' ? (
                                barTableSort.dir === 'asc' ? <ArrowUp className="w-3 h-3 text-teal-700" /> : <ArrowDown className="w-3 h-3 text-teal-700" />
                              ) : (
                                <ArrowUpDown className="w-3 h-3 text-slate-400" />
                              )}
                            </span>
                          </th>
                          <th
                            onClick={() => handleToggleBarTableSort('consignments')}
                            className="py-2.5 px-2.5 border-r border-slate-300 text-center cursor-pointer hover:bg-slate-200/70 transition whitespace-nowrap"
                          >
                            <span className="inline-flex items-center gap-1">
                              <span>Lines</span>
                              {barTableSort.key === 'consignments' ? (
                                barTableSort.dir === 'asc' ? <ArrowUp className="w-3 h-3 text-teal-700" /> : <ArrowDown className="w-3 h-3 text-teal-700" />
                              ) : (
                                <ArrowUpDown className="w-3 h-3 text-slate-400" />
                              )}
                            </span>
                          </th>
                          <th
                            onClick={() => handleToggleBarTableSort('total')}
                            className="py-2.5 px-3 border-r border-slate-300 text-right cursor-pointer hover:bg-slate-200/70 transition whitespace-nowrap"
                          >
                            <span className="inline-flex items-center justify-end gap-1">
                              <span>Total</span>
                              {barTableSort.key === 'total' ? (
                                barTableSort.dir === 'asc' ? <ArrowUp className="w-3 h-3 text-teal-700" /> : <ArrowDown className="w-3 h-3 text-teal-700" />
                              ) : (
                                <ArrowUpDown className="w-3 h-3 text-slate-400" />
                              )}
                            </span>
                          </th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap w-28">
                            Share
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-mono text-[11px] tabular-nums">
                        {filteredSortedBarData.map((row, idx) => {
                          const useQty = metricMode === 'quantity';
                          const denominator = useQty ? barTableTotals.totalUnits : barTableTotals.totalVal;
                          const rowMetricTotal = useQty ? row.totalUnits : row.totalVal;
                          const sharePct = denominator > 0 ? (rowMetricTotal / denominator) * 100 : 0;

                          const baseM = useQty ? row.baseTierUnits : row.baseTierVal;
                          const valAM = useQty ? row.valueAUnits : row.valueAVal;
                          const valBM = useQty ? row.valueBUnits : row.valueBVal;
                          const valDM = useQty ? row.valueDUnits : row.valueDVal;
                          const mixDenom = baseM + valAM + valBM + valDM;

                          const renderMetricCell = (val: number, units: number, activeColorClass: string) => {
                            const hasVal = metricMode === 'quantity' ? units > 0 : val > 0 || units > 0;
                            if (!hasVal) {
                              return <span className="text-slate-300">&mdash;</span>;
                            }
                            if (metricMode === 'quantity') {
                              return <span className={`font-bold ${activeColorClass}`}>{formatNumber(units)}</span>;
                            }
                            if (metricMode === 'dual') {
                              return (
                                <div className="flex flex-col items-end leading-tight">
                                  <span className={`font-bold ${activeColorClass}`}>{formatCurrency(val)}</span>
                                  <span className="text-[10px] text-slate-500">{formatNumber(units)}</span>
                                </div>
                              );
                            }
                            return <span className={`font-bold ${activeColorClass}`}>{formatCurrency(val)}</span>;
                          };

                          return (
                            <tr
                              key={row.key || idx}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                handleOpenReceivingSourceModal({
                                  title:
                                    barChartGrouping === 'plant'
                                      ? `Source Data: ${row.plant} — ${row.plantName}`
                                      : `Source Data: ${row.periodLabel || row.label}`,
                                  plantFilter: barChartGrouping === 'plant' ? row.plant : 'all',
                                  records: barChartGrouping === 'time' && row.items ? row.items : undefined
                                });
                              }}
                              className="even:bg-slate-50/70 hover:bg-teal-50/80 transition cursor-pointer"
                            >
                              <td className="py-2 px-2.5 text-center text-slate-400 border-r border-slate-200">
                                {idx + 1}
                              </td>
                              <td
                                className="py-2 px-3 font-sans border-r border-slate-200 whitespace-nowrap"
                                title={barChartGrouping === 'plant' ? row.plantName : row.periodLabel}
                              >
                                {barChartGrouping === 'plant' ? (
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-teal-800 w-11 shrink-0">{row.plant}</span>
                                    <span className="font-medium text-slate-700">{formatConciseHubName(row.plantName)}</span>
                                  </div>
                                ) : (
                                  <span className="font-semibold text-slate-800">{row.periodLabel || row.label}</span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right border-r border-slate-200 whitespace-nowrap">
                                {renderMetricCell(row.baseTierVal, row.baseTierUnits, 'text-blue-700')}
                              </td>
                              <td className="py-2 px-3 text-right border-r border-slate-200 whitespace-nowrap">
                                {renderMetricCell(row.valueAVal, row.valueAUnits, 'text-orange-700')}
                              </td>
                              {hasMvt641Col && (
                                <td className="py-2 px-3 text-right border-r border-slate-200 whitespace-nowrap">
                                  {renderMetricCell(row.valueBVal, row.valueBUnits, 'text-teal-700')}
                                </td>
                              )}
                              {hasMvt501Col && (
                                <td className="py-2 px-3 text-right border-r border-slate-200 whitespace-nowrap">
                                  {renderMetricCell(row.valueDVal, row.valueDUnits, 'text-purple-700')}
                                </td>
                              )}
                              <td className="py-2 px-2.5 text-center font-bold text-sky-800 border-r border-slate-200 whitespace-nowrap">
                                {formatNumber(row.uniqueMaterials)}
                              </td>
                              <td className="py-2 px-2.5 text-center text-slate-700 font-semibold border-r border-slate-200 whitespace-nowrap">
                                {formatNumber(row.consignments)}
                              </td>
                              <td className="py-2 px-3 text-right border-r border-slate-200 whitespace-nowrap bg-slate-50/40">
                                {renderMetricCell(row.totalVal, row.totalUnits, 'text-slate-950 font-black')}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                <div className="flex flex-col items-end gap-1">
                                  <span className="text-[11px] font-bold text-slate-700">{sharePct.toFixed(1)}%</span>
                                  <div className="w-20 h-1.5 bg-slate-100 border border-slate-200 flex overflow-hidden">
                                    {mixDenom > 0 && (
                                      <>
                                        {baseM > 0 && (
                                          <div
                                            className="h-full bg-[#2563eb]"
                                            style={{ width: `${(baseM / mixDenom) * 100}%` }}
                                          />
                                        )}
                                        {valAM > 0 && (
                                          <div
                                            className="h-full bg-[#f97316]"
                                            style={{ width: `${(valAM / mixDenom) * 100}%` }}
                                          />
                                        )}
                                        {valBM > 0 && (
                                          <div
                                            className="h-full bg-[#0d9488]"
                                            style={{ width: `${(valBM / mixDenom) * 100}%` }}
                                          />
                                        )}
                                        {valDM > 0 && (
                                          <div
                                            className="h-full bg-[#9333ea]"
                                            style={{ width: `${(valDM / mixDenom) * 100}%` }}
                                          />
                                        )}
                                      </>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="sticky bottom-0 z-10 bg-slate-100 font-mono font-bold text-[11px] text-slate-900 border-t-2 border-slate-300 tabular-nums">
                        <tr>
                          <td className="py-2.5 px-2.5 text-center border-r border-slate-300">&Sigma;</td>
                          <td className="py-2.5 px-3 font-sans border-r border-slate-300 whitespace-nowrap">
                            Total
                          </td>
                          <td className="py-2.5 px-3 text-right text-blue-800 border-r border-slate-300 whitespace-nowrap">
                            {metricMode === 'quantity'
                              ? formatNumber(barTableTotals.baseTierUnits)
                              : formatCurrency(barTableTotals.baseTierVal)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-orange-800 border-r border-slate-300 whitespace-nowrap">
                            {metricMode === 'quantity'
                              ? formatNumber(barTableTotals.valueAUnits)
                              : formatCurrency(barTableTotals.valueAVal)}
                          </td>
                          {hasMvt641Col && (
                            <td className="py-2.5 px-3 text-right text-teal-800 border-r border-slate-300 whitespace-nowrap">
                              {metricMode === 'quantity'
                                ? formatNumber(barTableTotals.valueBUnits)
                                : formatCurrency(barTableTotals.valueBVal)}
                            </td>
                          )}
                          {hasMvt501Col && (
                            <td className="py-2.5 px-3 text-right text-purple-800 border-r border-slate-300 whitespace-nowrap">
                              {metricMode === 'quantity'
                                ? formatNumber(barTableTotals.valueDUnits)
                                : formatCurrency(barTableTotals.valueDVal)}
                            </td>
                          )}
                          <td className="py-2.5 px-2.5 text-center text-sky-900 border-r border-slate-300 whitespace-nowrap">
                            {formatNumber(barTableTotals.uniqueMaterials)}
                          </td>
                          <td className="py-2.5 px-2.5 text-center text-slate-900 border-r border-slate-300 whitespace-nowrap">
                            {formatNumber(barTableTotals.consignments)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-950 font-black border-r border-slate-300 whitespace-nowrap">
                            {metricMode === 'quantity'
                              ? formatNumber(barTableTotals.totalUnits)
                              : formatCurrency(barTableTotals.totalVal)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-teal-800 whitespace-nowrap">
                            {(metricMode === 'quantity' ? barTableTotals.totalUnits : barTableTotals.totalVal) > 0
                              ? '100.0%'
                              : '0.0%'}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col h-full">
                <div className="flex justify-end mb-1">
                  <div className="inline-flex border border-slate-300 bg-slate-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLogisticsViewMode('table');
                      }}
                      className="px-2.5 py-1 text-slate-600 hover:text-slate-900 hover:bg-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                    >
                      <Table2 className="w-3 h-3" />
                      <span>Table</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLogisticsViewMode('chart');
                      }}
                      className="px-2.5 py-1 bg-slate-900 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <BarChart3 className="w-3 h-3" />
                      <span>Chart</span>
                    </button>
                  </div>
                </div>
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={currentBarData}
                      margin={{ top: 20, right: 40, left: 20, bottom: 65 }}
                      onDoubleClick={() => handleOpenReceivingSourceModal({
                        title: `Source Data: Logistics Operations Performance Metrics`,
                        subtitle: 'Granular receiving records from current bar graph selection.'
                      })}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey={barChartGrouping === 'plant' ? 'plant' : 'periodLabel'}
                        fontSize={11}
                        tick={{ fill: '#475569', fontWeight: 600 }}
                        tickLine={false}
                        axisLine={{ stroke: '#cbd5e1' }}
                        interval={0}
                        angle={-30}
                        textAnchor="end"
                      />

                      {/* Left Y-Axis for Valuation in ETB */}
                      <YAxis
                        yAxisId="left"
                        fontSize={10}
                        tick={{ fill: '#475569' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(val) => {
                          if (metricMode === 'quantity') return formatNumber(val);
                          if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}B`;
                          if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(0)}M`;
                          if (val >= 1_000) return `${(val / 1_000).toFixed(0)}k`;
                          return String(val);
                        }}
                      />

                      {/* Right Y-Axis for SKU Count / Unique Materials */}
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        fontSize={10}
                        tick={{ fill: '#38bdf8', fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(val) => `${formatNumber(val)} SKUs`}
                      />

                      <Tooltip content={<CustomBarTooltip />} />
                      <Legend
                        wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }}
                        formatter={(value) => <span className="text-slate-700 font-semibold">{value}</span>}
                      />

                      <Bar
                        yAxisId="left"
                        dataKey={metricMode === 'quantity' ? 'baseTierUnits' : 'baseTierVal'}
                        name="RDF Procure"
                        fill="#2563eb"
                        radius={[0, 0, 0, 0]}
                        stackId="performance"
                      />
                      <Bar
                        yAxisId="left"
                        dataKey={metricMode === 'quantity' ? 'valueAUnits' : 'valueAVal'}
                        name="Health Program"
                        fill="#f97316"
                        radius={[0, 0, 0, 0]}
                        stackId="performance"
                      />
                      <Bar
                        yAxisId="left"
                        dataKey={metricMode === 'quantity' ? 'valueBUnits' : 'valueBVal'}
                        name="Movement 641"
                        fill="#0d9488"
                        radius={[0, 0, 0, 0]}
                        stackId="performance"
                      />
                      <Bar
                        yAxisId="left"
                        dataKey={metricMode === 'quantity' ? 'valueDUnits' : 'valueDVal'}
                        name="Movement 501"
                        fill="#9333ea"
                        radius={[4, 4, 0, 0]}
                        stackId="performance"
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="uniqueMaterials"
                        name="SKU Trend"
                        stroke="#38bdf8"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#38bdf8', stroke: '#ffffff', strokeWidth: 1.5 }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        </div>



      {/* 5. Collapsible Detailed Plant × Program Type Matrix (Square Table) */}
      <div className="bg-white border border-slate-300 rounded-none overflow-hidden shadow-2xs">
        <button
          type="button"
          onClick={() => setShowDataTable(!showDataTable)}
          className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-600" />
            <span>Plant-by-Plant Receiving Matrix (RDF vs Health Program)</span>
            <span className="px-2 py-0.5 rounded-none text-[10px] font-mono bg-teal-100 text-teal-800 border border-teal-200">
              {plantBarData.length} EPSS Plants
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-500">
            <span>{showDataTable ? 'Hide Matrix' : 'View Full Matrix'}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showDataTable ? 'rotate-180' : ''}`} />
          </div>
        </button>

        {showDataTable && (
          <div className="p-0 border-t border-slate-300 overflow-x-auto bg-white">
            {plantBarData.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No receiving records match the active filters.
              </div>
            ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-800 border-b-2 border-slate-300 uppercase font-bold text-[11px] tracking-wider select-none">
                <tr>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Plant Hub</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 whitespace-nowrap">Warehouse Location</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-right whitespace-nowrap">RDF Valuation (ETB)</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-right whitespace-nowrap">RDF Units</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-right whitespace-nowrap">HP Valuation (ETB)</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-right whitespace-nowrap">HP Units</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-right whitespace-nowrap">Total Valuation</th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-right whitespace-nowrap">Total Units</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Share (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                {plantBarData.map((row, idx) => {
                  const sharePct = stats.totalVal > 0 ? ((row.totalVal / stats.totalVal) * 100).toFixed(1) : '0.0';
                  return (
                    <tr
                      key={row.plant || idx}
                      onDoubleClick={() => handleOpenReceivingSourceModal({
                        title: `Source Data: ${row.plant} — ${row.plantName}`,
                        plantFilter: row.plant,
                        subtitle: `Granular receiving consignment records for plant hub ${row.plant}.`
                      })}
                      title="Double-click to view source records for this plant hub"
                      className="even:bg-slate-50/60 hover:bg-teal-50/80 transition cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-bold text-teal-800 border-r border-b border-slate-200 whitespace-nowrap">
                        {row.plant}
                      </td>
                      <td className="py-2.5 px-3 font-sans text-slate-700 font-medium border-r border-b border-slate-200 whitespace-nowrap">
                        {row.plantName}
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-700 font-bold border-r border-b border-slate-200 whitespace-nowrap">
                        {formatCurrency(row.rdfVal)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-600 border-r border-b border-slate-200 whitespace-nowrap">
                        {formatNumber(row.rdfUnits)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-purple-700 font-bold border-r border-b border-slate-200 whitespace-nowrap">
                        {formatCurrency(row.hpVal)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-purple-600 border-r border-b border-slate-200 whitespace-nowrap">
                        {formatNumber(row.hpUnits)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-900 font-black border-r border-b border-slate-200 whitespace-nowrap">
                        {formatCurrency(row.totalVal)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-800 font-bold border-r border-b border-slate-200 whitespace-nowrap">
                        {formatNumber(row.totalUnits)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-teal-700 border-b border-slate-200 whitespace-nowrap">
                        {sharePct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-100 font-mono font-bold text-slate-900 border-t-2 border-slate-300">
                <tr>
                  <td className="py-2.5 px-3 font-sans border-r border-slate-300 whitespace-nowrap">Total ({plantBarData.length} Hubs)</td>
                  <td className="py-2.5 px-3 font-sans text-slate-600 border-r border-slate-300 whitespace-nowrap">All Active Warehouses</td>
                  <td className="py-2.5 px-3 text-right text-emerald-800 border-r border-slate-300 whitespace-nowrap">{formatCurrency(stats.rdfVal)}</td>
                  <td className="py-2.5 px-3 text-right text-emerald-700 border-r border-slate-300 whitespace-nowrap">{formatNumber(stats.rdfUnits)}</td>
                  <td className="py-2.5 px-3 text-right text-purple-800 border-r border-slate-300 whitespace-nowrap">{formatCurrency(stats.hpVal)}</td>
                  <td className="py-2.5 px-3 text-right text-purple-700 border-r border-slate-300 whitespace-nowrap">{formatNumber(stats.hpUnits)}</td>
                  <td className="py-2.5 px-3 text-right text-slate-950 font-black border-r border-slate-300 whitespace-nowrap">{formatCurrency(stats.totalVal)}</td>
                  <td className="py-2.5 px-3 text-right text-slate-900 border-r border-slate-300 whitespace-nowrap">{formatNumber(stats.totalUnits)}</td>
                  <td className="py-2.5 px-3 text-center text-teal-800 whitespace-nowrap">{stats.totalVal > 0 ? '100.0%' : '0.0%'}</td>
                </tr>
              </tfoot>
            </table>
            )}
          </div>
        )}
      </div>
        </>
      )}

      {/* Export Charts Modal */}
      <ExportChartsModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        activeFilters={{
          timePeriod: timePreset === 'all' ? 'All Time' : timePreset === 'last-30' ? 'Last 30 Days' : timePreset === 'last-90' ? 'Last 90 Days' : timePreset === 'ytd' ? 'Year to Date 2026' : `${startDate} to ${endDate}`,
          programType: programFilter === 'all' ? 'All Programs (RDF & Health Program)' : programFilter === 'RDF' ? 'Revolving Drug Fund (RDF)' : 'Health Program (HP)',
          plantHub: plantFilter === 'all' ? 'All EPSS Plants & Hubs' : `${EPSS_PLANT_NAMES[plantFilter] || plantFilter} (${plantFilter})`,
          metricMode: metricMode === 'value' ? 'Valuation (ETB)' : metricMode === 'quantity' ? 'Physical Units' : 'Dual-Axis (Valuation & Units)'
        }}
        stats={{
          totalVal: stats.totalVal,
          totalUnits: stats.totalUnits,
          rdfVal: stats.rdfVal,
          rdfUnits: stats.rdfUnits,
          hpVal: stats.hpVal,
          hpUnits: stats.hpUnits,
          consignments: stats.totalRecords
        }}
        defaultTargetId="receiving-bar-and-pie-charts-container"
        barChartTargetId="receiving-bar-chart-card"
        pieChartTargetId="receiving-pie-chart-card"
      />

      {/* Receiving Source Data Inspection Modal */}
      <DashboardSourceDataModal
        isOpen={sourceDataModal.isOpen}
        onClose={() => setSourceDataModal(prev => ({ ...prev, isOpen: false }))}
        title={sourceDataModal.title}
        subtitle={sourceDataModal.subtitle}
        badge={sourceDataModal.badge}
        mode="receiving-data"
        receivingRecords={sourceDataModal.records}
        initialStreamFilter={sourceDataModal.streamFilter}
        initialPlantFilter={sourceDataModal.plantFilter}
      />
    </div>
  );
};

export default ReceivingDataAnalyticsSection;
