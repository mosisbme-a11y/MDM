import React, { useState, useMemo, useRef } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  CartesianGrid,
  PieChart,
  Pie,
  Legend,
  ComposedChart,
  AreaChart,
  Area,
  LabelList
} from 'recharts';
import {
  BarChart3,
  PieChart as PieChartIcon,
  Boxes,
  Sparkles,
  Layers,
  Building2,
  AlertTriangle,
  CheckCircle2,
  Download,
  Filter,
  Check,
  Package,
  ShieldCheck,
  TrendingUp,
  FileSpreadsheet,
  CircleDot,
  Percent,
  ArrowRight,
  Coins,
  Eye,
  EyeOff
} from 'lucide-react';
import { MultipleStockRecord } from '../types';
import { formatCurrency, formatNumber, downloadCSV } from '../utils/formatters';
import { PlantSourceDataModal, PlantBreakdownMetrics } from './PlantSourceDataModal';
import { DashboardSourceDataModal } from './DashboardSourceDataModal';

function formatCompactETB(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1e9) return `${(val / 1e9).toFixed(2)}B ETB`;
  if (abs >= 1e7) return `${(val / 1e6).toFixed(1)}M ETB`;
  if (abs >= 1e6) return `${(val / 1e6).toFixed(2)}M ETB`;
  if (abs >= 1e3) return `${(val / 1e3).toFixed(1)}K ETB`;
  return `${val.toFixed(0)} ETB`;
}

function getUniqueItemKey(item: MultipleStockRecord): string {
  const mat = (item.material || '').trim().toUpperCase();
  if (mat) return mat;
  const desc = (item.materialDescription || '').trim().toUpperCase();
  if (desc) return desc;
  return item.id;
}

/**
 * Classifies a MultipleStockRecord into RDF (Revolving Drug Fund) or HP (Health Program)
 * Excel / SAP EPSS Standard:
 * - Special Stock Type 'Q' = Health Program (HP)
 * - Special Stock Type Blank / Empty = Revolving Drug Fund (RDF)
 */
export function getRdfHpCategory(item: MultipleStockRecord): 'RDF' | 'HP' {
  const sType = (item.specialStockType || '').trim();

  // Primary Rule: Special Stock Type 'Q' from Excel represents Health Program (HP)
  if (sType.toUpperCase() === 'Q' || sType.toUpperCase().startsWith('Q')) {
    return 'HP';
  }

  // Primary Rule: Special Stock Type Blank / Empty from Excel represents Revolving Drug Fund (RDF)
  if (
    sType === '' ||
    sType === '-' ||
    sType === '--' ||
    sType.toLowerCase() === 'blank' ||
    sType.toLowerCase() === 'none' ||
    sType.toLowerCase() === 'standard' ||
    sType.toLowerCase() === 'rdf' ||
    sType.toLowerCase() === 'normal'
  ) {
    return 'RDF';
  }

  // Secondary indicator checks
  if (/\b(q|hp|health\s*program|program|project|donation|grant|unicef|usaid|gf|global fund)\b/i.test(sType)) {
    return 'HP';
  }

  const wbs = (item.wbsElement || '').toLowerCase();
  if (wbs.includes('hp') || wbs.includes('project') || wbs.includes('donation')) {
    return 'HP';
  }

  return 'RDF';
}

interface MultipleStockAnalyticsProps {
  multipleStockItems: MultipleStockRecord[];
  onUploadMultipleStockData?: (records: MultipleStockRecord[], mode?: 'append' | 'replace') => void;
  isSidebarCollapsed?: boolean;
  hideWhenEmpty?: boolean;
  hideUpload?: boolean;
  showHighValuationTable?: boolean;
  onNavigateToMultipleStock?: () => void;
  hideNavigateToMultipleStock?: boolean;
  hideQuickFilters?: boolean;
  plantFilter?: string | string[];
  onPlantFilterChange?: (plant: string | string[]) => void;
  groupFilter?: string;
  onGroupFilterChange?: (group: string) => void;
  streamFilter?: 'all' | 'RDF' | 'HP';
  onStreamFilterChange?: (stream: 'all' | 'RDF' | 'HP') => void;
}

export const DashboardViewMultipleStockAnalytics: React.FC<MultipleStockAnalyticsProps> = ({
  multipleStockItems,
  onUploadMultipleStockData,
  isSidebarCollapsed,
  hideWhenEmpty = false,
  hideUpload = false,
  showHighValuationTable = false,
  onNavigateToMultipleStock,
  hideNavigateToMultipleStock = false,
  hideQuickFilters = false,
  plantFilter,
  onPlantFilterChange,
  groupFilter,
  onGroupFilterChange,
  streamFilter,
  onStreamFilterChange
}) => {
  const [internalPlantFilter, setInternalPlantFilter] = useState<string | string[]>('all');
  const [internalGroupFilter, setInternalGroupFilter] = useState<string>('all');
  const [internalStreamFilter, setInternalStreamFilter] = useState<'all' | 'RDF' | 'HP'>('all');

  const selectedPlantFilter = plantFilter !== undefined ? plantFilter : internalPlantFilter;
  const setSelectedPlantFilter = (action: React.SetStateAction<string | string[]>) => {
    const nextVal = typeof action === 'function' ? action(selectedPlantFilter) : action;
    setInternalPlantFilter(nextVal);
    onPlantFilterChange?.(nextVal);
  };
  const selectedGroupFilter = groupFilter !== undefined ? groupFilter : internalGroupFilter;
  const setSelectedGroupFilter = (action: React.SetStateAction<string>) => {
    const nextVal = typeof action === 'function' ? action(selectedGroupFilter) : action;
    setInternalGroupFilter(nextVal);
    onGroupFilterChange?.(nextVal);
  };
  const selectedStreamFilter = streamFilter !== undefined ? streamFilter : internalStreamFilter;
  const setSelectedStreamFilter = (action: React.SetStateAction<'all' | 'RDF' | 'HP'>) => {
    const nextVal = typeof action === 'function' ? action(selectedStreamFilter) : action;
    setInternalStreamFilter(nextVal);
    onStreamFilterChange?.(nextVal);
  };
  const [activeChartTab, setActiveChartTab] = useState<'all' | 'rdf-hp' | 'group' | 'status' | 'plants' | 'plant-metrics'>('all');
  const [rdfCircleMetric, setRdfCircleMetric] = useState<'valuation' | 'items'>('valuation');
  const [hoveredSlice, setHoveredSlice] = useState<'RDF' | 'HP' | null>(null);
  const [selectedPlantKey, setSelectedPlantKey] = useState<string | null>(null);
  const [hiddenChartIds, setHiddenChartIds] = useState<string[]>([]);
  const barDoubleClickTimestampRef = useRef<number>(0);

  const toggleHideChart = (id: string) => {
    setHiddenChartIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleOpenPlantSourceData = (target: string | PlantBreakdownMetrics | { payload?: PlantBreakdownMetrics }) => {
    if (typeof target === 'string') {
      setSelectedPlantKey(target);
      return;
    }
    const payload = (target as { payload?: PlantBreakdownMetrics })?.payload || (target as PlantBreakdownMetrics);
    setSelectedPlantKey(payload?.name || 'ALL');
  };

  const [sourceDataModal, setSourceDataModal] = useState<{
    isOpen: boolean;
    title: string;
    subtitle?: string;
    badge?: string;
    multipleStockRecords?: MultipleStockRecord[];
    initialStreamFilter?: 'all' | 'RDF' | 'HP';
    initialStatusFilter?: string;
    initialPlantFilter?: string;
  }>({
    isOpen: false,
    title: ''
  });

  const handleOpenSourceDataModal = (options: {
    title: string;
    subtitle?: string;
    badge?: string;
    records?: MultipleStockRecord[];
    streamFilter?: 'all' | 'RDF' | 'HP';
    statusFilter?: string;
    plantFilter?: string;
  }) => {
    setSourceDataModal({
      isOpen: true,
      title: options.title,
      subtitle: options.subtitle || 'Underlying multiple stock records filtered from your dashboard selection.',
      badge: options.badge || 'Multiple Stock Source Data',
      multipleStockRecords: options.records || filteredItems,
      initialStreamFilter: options.streamFilter || 'all',
      initialStatusFilter: options.statusFilter || 'all',
      initialPlantFilter: options.plantFilter || 'all'
    });
  };

  const selectedPlantList = useMemo(() => {
    if (!selectedPlantFilter || selectedPlantFilter === 'all') return [];
    if (Array.isArray(selectedPlantFilter)) return selectedPlantFilter;
    if (typeof selectedPlantFilter === 'string') {
      return selectedPlantFilter.split(',').map(s => s.trim()).filter(Boolean);
    }
    return [];
  }, [selectedPlantFilter]);

  // Filtered dataset based on quick analytics filters (Plant, Group, and RDF vs HP Fund Stream)
  const filteredItems = useMemo(() => {
    return multipleStockItems.filter(item => {
      const matchPlant = selectedPlantList.length === 0 || selectedPlantList.includes('all') || selectedPlantList.some(p => p.toLowerCase() === item.plant?.toLowerCase());
      const matchGroup = selectedGroupFilter === 'all' || item.materialGroupName === selectedGroupFilter;
      const matchStream = selectedStreamFilter === 'all' || getRdfHpCategory(item) === selectedStreamFilter;
      return matchPlant && matchGroup && matchStream;
    });
  }, [multipleStockItems, selectedPlantList, selectedGroupFilter, selectedStreamFilter]);

  // Unique plants and groups for dropdowns
  const uniquePlants = useMemo(() => {
    const set = new Set<string>();
    multipleStockItems.forEach(i => { if (i.plant) set.add(i.plant); });
    return Array.from(set).sort();
  }, [multipleStockItems]);

  const uniqueGroups = useMemo(() => {
    const set = new Set<string>();
    multipleStockItems.forEach(i => { if (i.materialGroupName) set.add(i.materialGroupName); });
    return Array.from(set).sort();
  }, [multipleStockItems]);

  // Total Value & Unique Line-of-Items Breakdown (RDF vs HP & Operational Status)
  const msRdfHpCircleData = useMemo(() => {
    let rdfVal = 0;
    const rdfUniqueSet = new Set<string>();
    const rdfQaBlockedSet = new Set<string>();
    let rdfUnrestrictedVal = 0;
    let rdfBlockedVal = 0;
    let rdfInspectionVal = 0;

    let hpVal = 0;
    const hpUniqueSet = new Set<string>();
    const hpQaBlockedSet = new Set<string>();
    let hpUnrestrictedVal = 0;
    let hpBlockedVal = 0;
    let hpInspectionVal = 0;

    const allUniqueSet = new Set<string>();
    const allUnrestrictedSet = new Set<string>();
    const allQaSet = new Set<string>();
    const allBlockedSet = new Set<string>();
    const allQaBlockedSet = new Set<string>();

    filteredItems.forEach(item => {
      const cat = getRdfHpCategory(item);
      const itemKey = getUniqueItemKey(item);
      const valUnres = item.currentValueOfUnrestrictedStock || 0;
      const valBlock = item.valueOfBlockedStock || 0;
      const valInsp = item.valueOfStockInQualityInspection || 0;
      const val = valUnres + valBlock + valInsp;

      const hasUnrestricted = (item.unrestrictedStock || 0) > 0;
      const hasBlocked = (item.blockedStock || 0) > 0;
      const hasQa = (item.stockInQualityInspection || 0) > 0;
      const hasQaOrBlocked = hasBlocked || hasQa;

      allUniqueSet.add(itemKey);
      if (hasUnrestricted) allUnrestrictedSet.add(itemKey);
      if (hasQa) allQaSet.add(itemKey);
      if (hasBlocked) allBlockedSet.add(itemKey);
      if (hasQaOrBlocked) allQaBlockedSet.add(itemKey);

      if (cat === 'RDF') {
        rdfVal += val;
        rdfUniqueSet.add(itemKey);
        if (hasQaOrBlocked) rdfQaBlockedSet.add(itemKey);
        rdfUnrestrictedVal += valUnres;
        rdfBlockedVal += valBlock;
        rdfInspectionVal += valInsp;
      } else {
        hpVal += val;
        hpUniqueSet.add(itemKey);
        if (hasQaOrBlocked) hpQaBlockedSet.add(itemKey);
        hpUnrestrictedVal += valUnres;
        hpBlockedVal += valBlock;
        hpInspectionVal += valInsp;
      }
    });

    const totalVal = rdfVal + hpVal;
    const rdfPct = totalVal > 0 ? Number(((rdfVal / totalVal) * 100).toFixed(1)) : 0;
    const hpPct = totalVal > 0 ? Number(((hpVal / totalVal) * 100).toFixed(1)) : 0;

    const rdfCount = rdfUniqueSet.size;
    const hpCount = hpUniqueSet.size;
    const streamItemsSum = rdfCount + hpCount;
    const rdfItemsPct = streamItemsSum > 0 ? Number(((rdfCount / streamItemsSum) * 100).toFixed(1)) : 0;
    const hpItemsPct = streamItemsSum > 0 ? Number(((hpCount / streamItemsSum) * 100).toFixed(1)) : 0;

    return {
      rdf: {
        valuation: rdfVal,
        percentage: rdfPct,
        count: rdfCount,
        itemsPercentage: rdfItemsPct,
        qaBlockedLines: rdfQaBlockedSet.size,
        unrestrictedVal: rdfUnrestrictedVal,
        blockedVal: rdfBlockedVal,
        inspectionVal: rdfInspectionVal
      },
      hp: {
        valuation: hpVal,
        percentage: hpPct,
        count: hpCount,
        itemsPercentage: hpItemsPct,
        qaBlockedLines: hpQaBlockedSet.size,
        unrestrictedVal: hpUnrestrictedVal,
        blockedVal: hpBlockedVal,
        inspectionVal: hpInspectionVal
      },
      totalValuation: totalVal,
      totalUniqueItems: allUniqueSet.size,
      unrestrictedUniqueItems: allUnrestrictedSet.size,
      qaUniqueItems: allQaSet.size,
      blockedUniqueItems: allBlockedSet.size,
      qaBlockedUniqueItems: allQaBlockedSet.size,
      rdfItemsPercentage: rdfItemsPct,
      hpItemsPercentage: hpItemsPct,
      chartData: [
        {
          key: 'RDF' as const,
          name: 'RDF (Revolving Drug Fund)',
          shortName: 'RDF Stock',
          value: rdfVal,
          percentage: rdfPct,
          itemsCount: rdfCount,
          color: '#c88908',
          legendColor: 'bg-[#c88908]'
        },
        {
          key: 'HP' as const,
          name: 'HP (Health Program)',
          shortName: 'HP Stock',
          value: hpVal,
          percentage: hpPct,
          itemsCount: hpCount,
          color: '#153184',
          legendColor: 'bg-[#153184]'
        }
      ]
    };
  }, [filteredItems]);

  // Pie chart dataset for Inventory Value Distribution Donut (RDF top-right gold, HP navy wrap)
  const rdfHpPieData = useMemo(() => {
    const isVal = rdfCircleMetric === 'valuation';
    const valRdf = msRdfHpCircleData.rdf.valuation;
    const valHp = msRdfHpCircleData.hp.valuation;
    const countRdf = msRdfHpCircleData.rdf.count;
    const countHp = msRdfHpCircleData.hp.count;

    const value1 = isVal ? valRdf : countRdf;
    const value2 = isVal ? valHp : countHp;
    const isBothZero = value1 === 0 && value2 === 0;

    return [
      {
        key: 'RDF' as const,
        name: 'RDF (Revolving Drug Fund)',
        shortName: 'RDF',
        value: isBothZero ? 1 : value1,
        realValue: value1,
        valuation: valRdf,
        itemsCount: countRdf,
        percentage: isVal ? msRdfHpCircleData.rdf.percentage : msRdfHpCircleData.rdfItemsPercentage,
        color: '#c88908',
        hoverColor: '#eab308',
        isZero: value1 === 0
      },
      {
        key: 'HP' as const,
        name: 'HP (Health Program)',
        shortName: 'HP',
        value: isBothZero ? 1 : value2,
        realValue: value2,
        valuation: valHp,
        itemsCount: countHp,
        percentage: isVal ? msRdfHpCircleData.hp.percentage : msRdfHpCircleData.hpItemsPercentage,
        color: '#153184',
        hoverColor: '#1d4ed8',
        isZero: value2 === 0
      }
    ];
  }, [rdfCircleMetric, msRdfHpCircleData]);

  // Aggregate metrics (by Valuation and Unique Line of Items)
  const msTotalValue = useMemo(() => {
    return filteredItems.reduce((sum, item) => {
      return sum + (item.currentValueOfUnrestrictedStock || 0) + (item.valueOfBlockedStock || 0) + (item.valueOfStockInQualityInspection || 0);
    }, 0);
  }, [filteredItems]);

  const msTotalUniqueItems = msRdfHpCircleData.totalUniqueItems;
  const msUnrestrictedLines = msRdfHpCircleData.unrestrictedUniqueItems;
  const msQualityInspectionLines = msRdfHpCircleData.qaUniqueItems;
  const msBlockedLines = msRdfHpCircleData.blockedUniqueItems;
  const msQaBlockedLines = msRdfHpCircleData.qaBlockedUniqueItems;

  // Comprehensive Material Group Analytics (Allocation, Unique Line Items, Stock Health)
  const msGroupAnalytics = useMemo(() => {
    const groups: Record<string, {
      valuation: number;
      unrestrictedVal: number;
      uniqueItems: Set<string>;
      unrestrictedItems: Set<string>;
      qaItems: Set<string>;
      blockedItems: Set<string>;
      qaBlockedItems: Set<string>;
    }> = {};

    filteredItems.forEach(item => {
      const g = item.materialGroupName || item.specialStockType || 'General Devices';
      const itemKey = getUniqueItemKey(item);
      if (!groups[g]) {
        groups[g] = {
          valuation: 0,
          unrestrictedVal: 0,
          uniqueItems: new Set<string>(),
          unrestrictedItems: new Set<string>(),
          qaItems: new Set<string>(),
          blockedItems: new Set<string>(),
          qaBlockedItems: new Set<string>()
        };
      }
      const unresVal = item.currentValueOfUnrestrictedStock || 0;
      const blockVal = item.valueOfBlockedStock || 0;
      const qaVal = item.valueOfStockInQualityInspection || 0;
      const hasUnres = (item.unrestrictedStock || 0) > 0;
      const hasQa = (item.stockInQualityInspection || 0) > 0;
      const hasBlocked = (item.blockedStock || 0) > 0;

      groups[g].valuation += unresVal + blockVal + qaVal;
      groups[g].unrestrictedVal += unresVal;
      groups[g].uniqueItems.add(itemKey);
      if (hasUnres) groups[g].unrestrictedItems.add(itemKey);
      if (hasQa) groups[g].qaItems.add(itemKey);
      if (hasBlocked) groups[g].blockedItems.add(itemKey);
      if (hasQa || hasBlocked) groups[g].qaBlockedItems.add(itemKey);
    });

    const total = msTotalValue || 1;
    const colors = ['#153184', '#1d4ed8', '#c88908', '#d97706', '#eab308', '#0f766e', '#6d28d9'];
    return Object.entries(groups)
      .map(([name, d], idx) => {
        const skuCount = d.uniqueItems.size;
        const unrestrictedLines = d.unrestrictedItems.size;
        return {
          name,
          shortName: name === 'Diagnostic Device' ? 'Diagnostic Device' : name.replace(/\s+Device$/i, ''),
          value: d.valuation,
          valuation: d.valuation,
          compactValuation: formatCompactETB(d.valuation),
          percentage: Number(((d.valuation / total) * 100).toFixed(2)),
          skuCount,
          unrestrictedLines,
          qaLines: d.qaItems.size,
          blockedLines: d.blockedItems.size,
          qaBlockedLines: d.qaBlockedItems.size,
          unrestrictedRate: skuCount > 0 ? Number(((unrestrictedLines / skuCount) * 100).toFixed(1)) : 0,
          color: colors[idx % colors.length]
        };
      })
      .sort((a, b) => b.valuation - a.valuation);
  }, [filteredItems, msTotalValue]);

  const msValueCircleChartData = msGroupAnalytics;

  // Line Items by Special Stock Type / RDF vs HP
  const msRdfBarChartData = useMemo(() => {
    const counts: Record<string, Set<string>> = {};
    filteredItems.forEach(item => {
      const sType = (item.specialStockType || '').trim();
      const label = (sType.toUpperCase() === 'Q' || sType.toUpperCase().startsWith('Q'))
        ? 'Q (HP Stock)'
        : (sType === '' || sType.toLowerCase() === 'standard' || sType.toLowerCase() === 'blank')
        ? 'Blank (RDF Stock)'
        : `${sType} Stock`;
      if (!counts[label]) counts[label] = new Set();
      counts[label].add(item.material || item.id);
    });
    return Object.entries(counts)
      .map(([rdf, set]) => ({
        name: rdf,
        count: set.size
      }))
      .sort((a, b) => b.count - a.count);
  }, [filteredItems]);

  // Plant-by-Plant valuation breakdown (Unrestricted, In Transit, QC, Unique Materials)
  const msPlantBarChartData = useMemo(() => {
    const plantVals: Record<string, { valuation: number; unrestrictedValuation: number; inTransitValuation: number; qcValuation: number; rdfValuation: number; hpValuation: number; units: number; items: MultipleStockRecord[] }> = {};
    filteredItems.forEach(item => {
      const p = item.plant || 'Central HO';
      if (!plantVals[p]) plantVals[p] = { valuation: 0, unrestrictedValuation: 0, inTransitValuation: 0, qcValuation: 0, rdfValuation: 0, hpValuation: 0, units: 0, items: [] };
      const unrestrictVal = item.currentValueOfUnrestrictedStock || 0;
      const transitVal = item.valueOfBlockedStock || 0;
      const qcVal = item.valueOfStockInQualityInspection || 0;
      const val = unrestrictVal + transitVal + qcVal;
      const units = (item.unrestrictedStock || 0) + (item.blockedStock || 0) + (item.stockInQualityInspection || 0);
      
      const cat = getRdfHpCategory(item);
      plantVals[p].valuation += val;
      plantVals[p].unrestrictedValuation += unrestrictVal;
      plantVals[p].inTransitValuation += transitVal;
      plantVals[p].qcValuation += qcVal;
      plantVals[p].units += units;
      plantVals[p].items.push(item);
      
      if (cat === 'RDF') {
        plantVals[p].rdfValuation += val;
      } else {
        plantVals[p].hpValuation += val;
      }
    });
    return Object.entries(plantVals)
      .map(([plant, data]): PlantBreakdownMetrics => ({
        name: plant,
        displayName: plant,
        valuation: data.valuation,
        units: data.units,
        lineItems: data.items.length,
        unrestrictedValuation: data.unrestrictedValuation,
        inTransitValuation: data.inTransitValuation,
        qcValuation: data.qcValuation,
        uniqueMaterials: new Set(data.items.map(i => i.material || i.materialDescription)).size,
        rdfValuation: data.rdfValuation,
        rdfUnits: 0,
        rdfLineItems: data.items.filter(i => getRdfHpCategory(i) === 'RDF').length,
        hpValuation: data.hpValuation,
        hpUnits: 0,
        hpLineItems: data.items.filter(i => getRdfHpCategory(i) === 'HP').length,
        items: data.items
      }))
      .sort((a, b) => b.valuation - a.valuation);
  }, [filteredItems]);

  // Top 5 Highest Valuation Items
  const topValuedItems = useMemo(() => {
    return [...filteredItems]
      .sort((a, b) => {
        const valA = (a.currentValueOfUnrestrictedStock || 0) + (a.valueOfBlockedStock || 0) + (a.valueOfStockInQualityInspection || 0);
        const valB = (b.currentValueOfUnrestrictedStock || 0) + (b.valueOfBlockedStock || 0) + (b.valueOfStockInQualityInspection || 0);
        return valB - valA;
      });
  }, [filteredItems]);

  // Handle Export CSV
  const handleExportCSV = () => {
    const data = filteredItems.map((item, idx) => ({
      '#': idx + 1,
      'Material': item.material,
      'Description': item.materialDescription,
      'Plant': item.plant,
      'Storage Location': item.storageLocation,
      'Special Stock Type': item.specialStockType || 'Blank (RDF)',
      'Fund Stream': getRdfHpCategory(item) === 'HP' ? 'HP (Health Program)' : 'RDF (Revolving Drug Fund)',
      'Unrestricted Qty': item.unrestrictedStock,
      'Inspection Qty': item.stockInQualityInspection,
      'Blocked Qty': item.blockedStock,
      'Valuation ETB': (item.currentValueOfUnrestrictedStock || 0) + (item.valueOfBlockedStock || 0) + (item.valueOfStockInQualityInspection || 0),
      'Material Group': item.materialGroupName,
      'WBS Element': item.wbsElement
    }));
    downloadCSV(`Multiple_Stock_Analytics_${new Date().toISOString().split('T')[0]}.csv`, data);
  };

  // Aggregate sparkline points from real group valuations for the Total Value card
  const totalValueSparklinePoints = useMemo(() => {
    const vals = msGroupAnalytics.map(g => g.valuation);
    if (vals.length === 0) return '2,18 62,18';
    const maxV = Math.max(...vals, 1);
    const ordered = [...vals].reverse();
    return ordered
      .map((v, i) => {
        const x = ordered.length === 1 ? 32 : 2 + (i / (ordered.length - 1)) * 60;
        const y = 19 - (v / maxV) * 15;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [msGroupAnalytics]);

  const unrestrictedValueSharePct = useMemo(() => {
    const total = msRdfHpCircleData.totalValuation;
    if (total <= 0) return '0.00';
    const unresVal = msRdfHpCircleData.rdf.unrestrictedVal + msRdfHpCircleData.hp.unrestrictedVal;
    return ((unresVal / total) * 100).toFixed(2);
  }, [msRdfHpCircleData]);

  const totalQaBlockedLines = msQaBlockedLines;
  const readyStockPct = msTotalUniqueItems > 0 ? ((msUnrestrictedLines / msTotalUniqueItems) * 100).toFixed(1) : '0.0';
  const valuePerSku = msTotalUniqueItems > 0 ? msRdfHpCircleData.totalValuation / msTotalUniqueItems : 0;

  // =========================================================================
  // EMPTY STATE (When no multiple stock items have been loaded)
  // Ensures the section is ALWAYS visible both of collapse and expand!
  // =========================================================================
  if (multipleStockItems.length === 0) {
    if (hideWhenEmpty) {
      return null;
    }
    return (
      <div className="w-full min-w-0 max-w-full bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 text-white rounded-2xl border-2 border-indigo-400/40 shadow-xl p-6 sm:p-8 space-y-6 mt-6 transition-all duration-300">
        {/* Header Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-indigo-800/80 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-2xl bg-indigo-600/40 border border-indigo-400/30 text-indigo-300 shadow-inner shrink-0">
              <Boxes className="w-7 h-7 text-indigo-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/50 text-indigo-200 border border-indigo-400/40 font-mono">
                  Dashboard View Module
                </span>
                <h3 className="text-base sm:text-lg font-black uppercase tracking-wide text-white">
                  Multiple Stock Analytics & Multi-Plant Ledger
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1 font-mono">
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  <span>Auto-Save Online & Active</span>
                </span>
              </div>
            </div>
          </div>

          {/* Action Triggers */}
          <div className="flex flex-wrap items-center gap-2.5">
          </div>
        </div>

        {/* Metric Preview Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5 w-full min-w-0">
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5 backdrop-blur-xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">Total Valuation</div>
            <div className="text-xl font-mono font-black text-white mt-1">ETB 0.00</div>
          </div>
          <div className="bg-white/5 border border-emerald-400/20 rounded-xl p-3.5 backdrop-blur-xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">RDF Stock Valuation</div>
            <div className="text-xl font-mono font-black text-emerald-300 mt-1">ETB 0.00</div>
          </div>
          <div className="bg-white/5 border border-indigo-400/20 rounded-xl p-3.5 backdrop-blur-xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">HP Stock Valuation</div>
            <div className="text-xl font-mono font-black text-indigo-300 mt-1">ETB 0.00</div>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5 backdrop-blur-xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-teal-400">Unrestricted Items</div>
            <div className="text-xl font-mono font-black text-teal-400 mt-1">0 Items</div>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5 backdrop-blur-xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">QA & Blocked</div>
            <div className="text-xl font-mono font-black text-amber-400 mt-1">0 Items</div>
          </div>
        </div>

        {/* Preview Circle Graph for RDF & HP Valuation in Empty State */}
        <div className="bg-white/5 border border-indigo-400/25 rounded-xl p-5 backdrop-blur-xs flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            {/* SVG Donut Circle Graph Preview */}
            <div className="relative w-28 h-28 shrink-0">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="38" stroke="rgba(255,255,255,0.08)" strokeWidth="14" fill="transparent" />
                <circle cx="50" cy="50" r="38" stroke="#059669" strokeWidth="14" strokeDasharray="120 239" strokeDashoffset="0" fill="transparent" />
                <circle cx="50" cy="50" r="38" stroke="#4f46e5" strokeWidth="14" strokeDasharray="119 239" strokeDashoffset="-120" fill="transparent" />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-300">Total Value</span>
                <span className="text-xs font-mono font-black text-white">ETB 0.00</span>
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <PieChartIcon className="w-4 h-4 text-emerald-400" />
                <h4 className="text-sm font-black text-white">RDF vs HP Total Value Circle Graph</h4>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="bg-emerald-950/40 border border-emerald-500/30 px-3.5 py-2 rounded-xl text-left">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                <span className="text-[11px] font-bold text-emerald-300">RDF (Blank Stock)</span>
              </div>
              <div className="text-sm font-mono font-black text-white mt-0.5">ETB 0.00</div>
              <span className="text-[10px] text-emerald-400/80 font-mono">0.0% of Total</span>
            </div>
            <div className="bg-indigo-950/40 border border-indigo-500/30 px-3.5 py-2 rounded-xl text-left">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-400"></span>
                <span className="text-[11px] font-bold text-indigo-300">HP (Q Stock)</span>
              </div>
              <div className="text-sm font-mono font-black text-white mt-0.5">ETB 0.00</div>
              <span className="text-[10px] text-indigo-400/80 font-mono">0.0% of Total</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE ANALYTICS VIEW (When Multiple Stock records are present)
  // Engineered with min-w-0 and xl:grid-cols-2 so it looks pristine both
  // when sidebar is COLLAPSED and when sidebar is EXPANDED!
  // =========================================================================
  return (
    <div className="w-full min-w-0 max-w-full bg-[#f8fafc] rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-4 mt-6 transition-all duration-300">
      {/* Compact Header & Filter Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-wider text-slate-900">
            Multiple Stock Analytics
          </h3>
          {hiddenChartIds.length > 0 && (
            <button
              type="button"
              onClick={() => setHiddenChartIds([])}
              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
              title="Restore all hidden chart components"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Restore Hidden ({hiddenChartIds.length})</span>
            </button>
          )}
        </div>

        {/* Quick Filter & Action Controls */}
        {!hideQuickFilters && (
        <div className="flex flex-wrap items-center gap-2">
          {uniquePlants.length > 0 && (
            <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <span className="font-semibold text-slate-600">Plant:</span>
              <select
                value={selectedPlantFilter}
                onChange={(e) => setSelectedPlantFilter(e.target.value)}
                className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer text-xs"
              >
                <option value="all">All ({uniquePlants.length})</option>
                {uniquePlants.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          )}

          {uniqueGroups.length > 0 && (
            <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs">
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span className="font-semibold text-slate-600">Group:</span>
              <select
                value={selectedGroupFilter}
                onChange={(e) => setSelectedGroupFilter(e.target.value)}
                className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer text-xs max-w-[140px] truncate"
              >
                <option value="all">All ({uniqueGroups.length})</option>
                {uniqueGroups.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs">
            <span className="font-semibold text-slate-600">Fund:</span>
            <select
              value={selectedStreamFilter}
              onChange={(e) => setSelectedStreamFilter(e.target.value as 'all' | 'RDF' | 'HP')}
              className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer text-xs"
            >
              <option value="all">All Funds</option>
              <option value="RDF">RDF ({msRdfHpCircleData.rdf.count})</option>
              <option value="HP">HP ({msRdfHpCircleData.hp.count})</option>
            </select>
          </div>

          {(selectedPlantFilter !== 'all' || selectedGroupFilter !== 'all' || selectedStreamFilter !== 'all') && (
            <button
              type="button"
              onClick={() => { setSelectedPlantFilter('all'); setSelectedGroupFilter('all'); setSelectedStreamFilter('all'); }}
              className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold transition cursor-pointer"
            >
              Reset
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCSV}
            className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
            title="Export filtered Multiple Stock analytics dataset"
          >
            <Download className="w-3.5 h-3.5 text-slate-700" />
            <span>Export CSV</span>
          </button>

          {onNavigateToMultipleStock && !hideNavigateToMultipleStock && (
            <button
              type="button"
              id="btn-navigate-to-multiple-stock-assets"
              onClick={onNavigateToMultipleStock}
              className="btn-assets-table-multiple-stock px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
              title="Open Multiple Stock View to view full asset tables and records"
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>Assets Table →</span>
            </button>
          )}
        </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* ROW 1: 5-COLUMN EXECUTIVE KPI STRIP                                       */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 w-full min-w-0">
        {/* 1. Total Inventory Value */}
        <div
          onDoubleClick={() => handleOpenSourceDataModal({
            title: 'Source Data: Total Inventory Value',
            subtitle: 'All filtered Multiple Stock records contributing to total inventory valuation.'
          })}
          title={`Exact Total: ${formatCurrency(msRdfHpCircleData.totalValuation)} — Double-click for source records`}
          className="bg-white border-[1.5px] border-slate-700/85 rounded-xl px-3.5 py-3 flex flex-col items-center justify-between text-center shadow-2xs cursor-pointer hover:border-slate-950 transition"
        >
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
            Total Inventory Value
          </span>
          <div className="text-xl sm:text-2xl font-extrabold text-[#0b7a4b] font-mono tabular-nums tracking-tight my-1">
            {formatCompactETB(msRdfHpCircleData.totalValuation)}
          </div>
          <div className="flex items-center justify-center gap-2 w-full">
            <span className="text-[11px] font-bold text-[#0b7a4b] font-mono tabular-nums">
              ↗ {unrestrictedValueSharePct}%
            </span>
            <svg viewBox="0 0 64 22" className="w-14 h-5 shrink-0" aria-hidden="true">
              <defs>
                <linearGradient id="kpiSparkGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon
                points={`2,20 ${totalValueSparklinePoints} 62,20`}
                fill="url(#kpiSparkGrad)"
              />
              <polyline
                fill="none"
                stroke="#0b7a4b"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={totalValueSparklinePoints}
              />
            </svg>
          </div>
        </div>

        {/* 2. Total HP Value */}
        <div
          onClick={() => setSelectedStreamFilter(prev => prev === 'HP' ? 'all' : 'HP')}
          onDoubleClick={(e) => {
            e.stopPropagation();
            handleOpenSourceDataModal({
              title: 'Source Data: HP (Health Program)',
              streamFilter: 'HP',
              subtitle: 'Multiple stock records classified under Health Program (Special Stock: Q).'
            });
          }}
          title={`Exact HP Value: ${formatCurrency(msRdfHpCircleData.hp.valuation)} — Click to filter HP, double-click for records`}
          className={`bg-white border-[1.5px] rounded-xl px-3.5 py-3 flex flex-col items-center justify-center text-center shadow-2xs cursor-pointer transition ${
            selectedStreamFilter === 'HP' ? 'border-[#153184] ring-2 ring-[#153184]/25' : 'border-slate-700/85 hover:border-[#153184]'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
            Total HP Value
          </span>
          <div className="text-xl sm:text-2xl font-extrabold text-[#153184] font-mono tabular-nums tracking-tight mt-1.5">
            {formatCompactETB(msRdfHpCircleData.hp.valuation)}
          </div>
        </div>

        {/* 3. Total RDF Value */}
        <div
          onClick={() => setSelectedStreamFilter(prev => prev === 'RDF' ? 'all' : 'RDF')}
          onDoubleClick={(e) => {
            e.stopPropagation();
            handleOpenSourceDataModal({
              title: 'Source Data: RDF (Revolving Drug Fund)',
              streamFilter: 'RDF',
              subtitle: 'Multiple stock records classified under RDF (Special Stock: Blank).'
            });
          }}
          title={`Exact RDF Value: ${formatCurrency(msRdfHpCircleData.rdf.valuation)} — Click to filter RDF, double-click for records`}
          className={`bg-white border-[1.5px] rounded-xl px-3.5 py-3 flex flex-col items-center justify-center text-center shadow-2xs cursor-pointer transition ${
            selectedStreamFilter === 'RDF' ? 'border-[#c88908] ring-2 ring-[#c88908]/25' : 'border-slate-700/85 hover:border-[#c88908]'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
            Total RDF Value
          </span>
          <div className="text-xl sm:text-2xl font-extrabold text-[#b47b09] font-mono tabular-nums tracking-tight mt-1.5">
            {formatCompactETB(msRdfHpCircleData.rdf.valuation)}
          </div>
        </div>

        {/* 4. Total Active SKUs (Unique Line of Items) */}
        <div
          onDoubleClick={() => handleOpenSourceDataModal({
            title: 'Source Data: Active Unique Line Items',
            subtitle: 'All unique line items across HP and RDF streams.'
          })}
          title="Unique line items — Double-click to inspect source records"
          className="bg-white border-[1.5px] border-slate-700/85 rounded-xl px-3.5 py-3 flex flex-col items-center justify-between text-center shadow-2xs cursor-pointer hover:border-slate-950 transition"
        >
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
            Total Active SKUs
          </span>
          <div className="text-xl sm:text-2xl font-extrabold text-slate-950 font-mono tabular-nums tracking-tight my-1">
            {formatNumber(msTotalUniqueItems)}
          </div>
          <div className="text-[11px] font-mono tabular-nums font-semibold flex items-center justify-center gap-1.5">
            <span className="text-[#153184]">+{formatNumber(msRdfHpCircleData.hp.count)} HP</span>
            <span className="text-slate-300">|</span>
            <span className="text-[#b47b09]">{formatNumber(msRdfHpCircleData.rdf.count)} RDF</span>
          </div>
        </div>

        {/* 5. QA / Blocked Unique Line Items */}
        <div
          onDoubleClick={() => handleOpenSourceDataModal({
            title: 'Source Data: QA & Blocked Unique Line Items',
            subtitle: 'Unique line items carrying Quality Inspection or Blocked stock.'
          })}
          title={`QA Items: ${formatNumber(msQualityInspectionLines)} | Blocked Items: ${formatNumber(msBlockedLines)} — Double-click for source records`}
          className="col-span-2 sm:col-span-1 bg-white border-[1.5px] border-slate-700/85 rounded-xl px-3.5 py-3 flex flex-col items-center justify-between text-center shadow-2xs cursor-pointer hover:border-[#dc4c3e] transition"
        >
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
            QA / Blocked Lines
          </span>
          <div className="text-xl sm:text-2xl font-extrabold text-[#dc4c3e] font-mono tabular-nums tracking-tight my-1 inline-flex items-center gap-1.5">
            <AlertTriangle className="w-5 h-5 fill-[#dc4c3e] text-white shrink-0" />
            <span>{formatNumber(totalQaBlockedLines)}</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-700 font-mono tabular-nums">
            {formatNumber(msBlockedLines)} Blocked · {formatNumber(msQualityInspectionLines)} QA
          </span>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ROW 2: INVENTORY VALUE DISTRIBUTION & MATERIAL GROUP ALLOCATION           */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 w-full min-w-0">
        {/* Left Panel: Inventory Value Distribution */}
        {!hiddenChartIds.includes('multiple-stock-rdf-hp-circle-graph') && (
          <div
            id="multiple-stock-rdf-hp-circle-graph"
            onDoubleClick={() => handleOpenSourceDataModal({
              title: 'Source Data: Inventory Value Distribution (HP & RDF)',
              subtitle: 'Multiple Stock records separated into Health Program (HP) and Revolving Drug Fund (RDF).'
            })}
            title="Double-click to view underlying source data records"
            className="lg:col-span-5 bg-white border-[1.5px] border-slate-700/85 rounded-xl p-4 sm:p-5 flex flex-col justify-between min-w-0 shadow-2xs cursor-pointer hover:border-slate-950 transition"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                Inventory Value Distribution
              </h4>
              <div
                className="flex items-center gap-1.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setRdfCircleMetric('valuation')}
                    className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                      rdfCircleMetric === 'valuation' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Value
                  </button>
                  <button
                    type="button"
                    onClick={() => setRdfCircleMetric('items')}
                    className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                      rdfCircleMetric === 'items' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Items
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => toggleHideChart('multiple-stock-rdf-hp-circle-graph')}
                  className="p-1 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                  title="Hide component from view"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Donut Chart + Side Legend */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 my-1">
              <div className="w-48 h-48 sm:w-52 sm:h-52 relative flex items-center justify-center shrink-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                  <PieChart>
                    <Pie
                      data={rdfHpPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      startAngle={90}
                      endAngle={-270}
                      innerRadius={54}
                      outerRadius={84}
                      paddingAngle={1.5}
                      cornerRadius={0}
                      onMouseEnter={(_, index) => setHoveredSlice(index === 0 ? 'RDF' : 'HP')}
                      onMouseLeave={() => setHoveredSlice(null)}
                      onClick={(entry: any) => setSelectedStreamFilter(prev => prev === entry.key ? 'all' : entry.key)}
                      cursor="pointer"
                    >
                      {rdfHpPieData.map((entry, index) => (
                        <Cell
                          key={`rdf-hp-circle-cell-${index}`}
                          fill={entry.color}
                          stroke="#ffffff"
                          strokeWidth={hoveredSlice === entry.key ? 3 : 2}
                          className="transition-all duration-200 cursor-pointer"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            handleOpenSourceDataModal({
                              title: `Source Data: ${entry.name}`,
                              streamFilter: entry.key as 'RDF' | 'HP',
                              subtitle: `Multiple stock line items belonging to ${entry.name}.`
                            });
                          }}
                          style={{
                            opacity: selectedStreamFilter !== 'all' && selectedStreamFilter !== entry.key ? 0.35 : 1,
                            filter: hoveredSlice === entry.key ? 'drop-shadow(0 4px 10px rgba(21,49,132,0.28))' : 'drop-shadow(0 2px 6px rgba(15,23,42,0.12))',
                            outline: 'none'
                          }}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => [
                        rdfCircleMetric === 'valuation'
                          ? `${formatCurrency(Number(item.payload.valuation))} (${item.payload.percentage}%)`
                          : `${formatNumber(Number(item.payload.itemsCount))} Unique Items (${item.payload.percentage}%)`,
                        name
                      ]}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        color: '#fff',
                        borderRadius: '0.5rem',
                        fontSize: '12px'
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>

                {/* Center Value Display */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {hoveredSlice === 'HP'
                      ? (rdfCircleMetric === 'valuation' ? 'HP SHARE' : 'HP ITEMS')
                      : hoveredSlice === 'RDF'
                      ? (rdfCircleMetric === 'valuation' ? 'RDF SHARE' : 'RDF ITEMS')
                      : rdfCircleMetric === 'valuation'
                      ? 'TOTAL VALUE'
                      : 'UNIQUE ITEMS'}
                  </span>
                  <span className="text-sm sm:text-base font-extrabold text-slate-950 font-mono tabular-nums mt-0.5">
                    {hoveredSlice === 'HP'
                      ? (rdfCircleMetric === 'valuation' ? formatCompactETB(msRdfHpCircleData.hp.valuation) : `${formatNumber(msRdfHpCircleData.hp.count)}`)
                      : hoveredSlice === 'RDF'
                      ? (rdfCircleMetric === 'valuation' ? formatCompactETB(msRdfHpCircleData.rdf.valuation) : `${formatNumber(msRdfHpCircleData.rdf.count)}`)
                      : (rdfCircleMetric === 'valuation' ? formatCompactETB(msRdfHpCircleData.totalValuation) : `${formatNumber(msTotalUniqueItems)}`)}
                  </span>
                </div>
              </div>

              {/* Clean Vertical Legend */}
              <div className="flex sm:flex-col items-start gap-2 sm:gap-1 text-xs">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedStreamFilter(prev => prev === 'HP' ? 'all' : 'HP');
                  }}
                  className={`inline-flex items-center gap-2 py-1 px-1.5 rounded transition cursor-pointer ${
                    selectedStreamFilter === 'HP' ? 'font-bold text-[#153184] bg-blue-50' : 'text-slate-800 hover:text-[#153184]'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#153184] shrink-0" aria-hidden="true" />
                  <span className="font-semibold font-mono tabular-nums">
                    HP ({rdfCircleMetric === 'valuation' ? msRdfHpCircleData.hp.percentage : msRdfHpCircleData.hpItemsPercentage}%)
                  </span>
                </button>
                <div className="hidden sm:block w-px h-5 bg-slate-200 ml-2.5" aria-hidden="true" />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedStreamFilter(prev => prev === 'RDF' ? 'all' : 'RDF');
                  }}
                  className={`inline-flex items-center gap-2 py-1 px-1.5 rounded transition cursor-pointer ${
                    selectedStreamFilter === 'RDF' ? 'font-bold text-[#b47b09] bg-amber-50' : 'text-slate-800 hover:text-[#b47b09]'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#c88908] shrink-0" aria-hidden="true" />
                  <span className="font-semibold font-mono tabular-nums">
                    RDF ({rdfCircleMetric === 'valuation' ? msRdfHpCircleData.rdf.percentage : msRdfHpCircleData.rdfItemsPercentage}%)
                  </span>
                </button>
              </div>
            </div>

            {/* Bottom 2 Gold-Trimmed Summary Tiles */}
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div className="bg-amber-50/20 border border-amber-300/90 rounded-lg px-3 py-2.5 shadow-2xs">
                <span className="text-[11px] font-medium text-slate-600 block">Value per Unique Item</span>
                <span className="text-xs sm:text-sm font-bold text-slate-950 font-mono tabular-nums mt-0.5 block">
                  {formatCompactETB(valuePerSku)}/Item
                </span>
              </div>
              <div className="bg-amber-50/20 border border-amber-300/90 rounded-lg px-3 py-2.5 shadow-2xs">
                <span className="text-[11px] font-medium text-slate-600 block">Ready Item Rate</span>
                <span className="text-xs sm:text-sm font-bold text-slate-950 font-mono tabular-nums mt-0.5 block">
                  {readyStockPct}% Ready
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Right Panel: Material Group Allocation */}
        {!hiddenChartIds.includes('ms-pie-chart-card') && (
          <div
            id="ms-pie-chart-card"
            onDoubleClick={() => handleOpenSourceDataModal({
              title: 'Source Data: Material Group Allocation',
              subtitle: 'Catalog items and inventory valuation aggregated across all EPSS material groups.'
            })}
            title="Double-click to inspect Material Group records"
            className={`${
              hiddenChartIds.includes('multiple-stock-rdf-hp-circle-graph') ? 'lg:col-span-12' : 'lg:col-span-7'
            } bg-white border-[1.5px] border-slate-700/85 rounded-xl p-4 sm:p-5 flex flex-col justify-between min-w-0 shadow-2xs cursor-pointer hover:border-slate-950 transition`}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                Material Group Allocation
              </h4>
              <div
                className="flex items-center gap-2 shrink-0"
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                <span className="text-[11px] font-semibold text-slate-500 font-mono">
                  {msGroupAnalytics.length} Groups
                </span>
                <button
                  type="button"
                  onClick={() => toggleHideChart('ms-pie-chart-card')}
                  className="p-1 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                  title="Hide component from view"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="h-64 sm:h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                <BarChart data={msGroupAnalytics} margin={{ top: 38, right: 12, left: 12, bottom: 8 }}>
                  <defs>
                    <linearGradient id="msAllocNavyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1d4ed8" />
                      <stop offset="100%" stopColor="#0f2361" />
                    </linearGradient>
                    <linearGradient id="msAllocGoldGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#eab308" />
                      <stop offset="100%" stopColor="#b47b09" />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="shortName"
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    tick={{ fontSize: 11, fill: '#1e293b', fontWeight: 600 }}
                  />
                  <YAxis hide domain={[0, (dataMax: number) => (dataMax > 0 ? dataMax * 1.25 : 1)]} />
                  <Tooltip
                    formatter={(val: any, _name: any, item: any) => [
                      `${formatCurrency(Number(val))} (${item?.payload?.percentage ?? 0}%)`,
                      item?.payload?.name || 'Valuation'
                    ]}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      color: '#fff',
                      borderRadius: '0.5rem',
                      fontSize: '12px'
                    }}
                  />
                  <Bar
                    dataKey="valuation"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={68}
                    background={{ fill: '#f1f5f9', radius: 6 }}
                  >
                    <LabelList
                      dataKey="valuation"
                      position="top"
                      content={(props: any) => {
                        const { x, y, width, index } = props;
                        const row = msGroupAnalytics[index];
                        if (!row || x === undefined || y === undefined) return null;
                        const cx = Number(x) + Number(width || 0) / 2;
                        const topY = Number(y);
                        return (
                          <g>
                            <text
                              x={cx}
                              y={topY - 18}
                              textAnchor="middle"
                              fill="#0f172a"
                              fontSize={11}
                              fontWeight={700}
                              fontFamily="monospace"
                            >
                              {row.compactValuation}
                            </text>
                            <text
                              x={cx}
                              y={topY - 5}
                              textAnchor="middle"
                              fill="#475569"
                              fontSize={10}
                              fontWeight={600}
                              fontFamily="monospace"
                            >
                              {row.percentage}%
                            </text>
                          </g>
                        );
                      }}
                    />
                    {msGroupAnalytics.map((entry, idx) => (
                      <Cell
                        key={`alloc-bar-${idx}`}
                        fill={idx < 2 ? 'url(#msAllocNavyGrad)' : 'url(#msAllocGoldGrad)'}
                        className="cursor-pointer hover:opacity-90 transition-opacity"
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          handleOpenSourceDataModal({
                            title: `Source Data: Material Group — ${entry.name}`,
                            statusFilter: entry.name,
                            subtitle: `Multiple stock records under material group '${entry.name}'.`
                          });
                        }}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* ROW 3: MATERIAL GROUP UNIQUE ITEMS + STOCK HEALTH & AVAILABILITY          */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 w-full min-w-0">
        {/* Bottom-Left: Material Group Unique Line of Items */}
        {!hiddenChartIds.includes('ms-volume-skus-card') && (
          <div
            id="ms-volume-skus-card"
            onDoubleClick={() => handleOpenSourceDataModal({
              title: 'Source Data: Material Group Unique Line Items',
              subtitle: 'Unique line of items and unrestricted item counts across material groups.'
            })}
            title="Double-click to view underlying source data records"
            className="lg:col-span-6 bg-white border-[1.5px] border-slate-700/85 rounded-xl p-4 sm:p-5 flex flex-col justify-between min-w-0 shadow-2xs cursor-pointer hover:border-slate-950 transition"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                Material Group Unique Items
              </h4>
              <div
                className="flex items-center gap-3 text-[11px] font-semibold text-slate-600 shrink-0"
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#4c1d95]" aria-hidden="true" />
                  <span>Unique Items</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-0.5 bg-[#6d28d9]" aria-hidden="true" />
                  <span>Unrestricted</span>
                </span>
                <button
                  type="button"
                  onClick={() => toggleHideChart('ms-volume-skus-card')}
                  className="p-1 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                  title="Hide component from view"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="h-52 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                <ComposedChart data={msGroupAnalytics} margin={{ top: 14, right: 12, left: 0, bottom: 6 }}>
                  <defs>
                    <linearGradient id="msVioletAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6d28d9" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#6d28d9" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="shortName"
                    axisLine={{ stroke: '#94a3b8' }}
                    tickLine={false}
                    interval={0}
                    tick={{ fontSize: 11, fill: '#1e293b', fontWeight: 600 }}
                  />
                  <YAxis yAxisId="left" hide />
                  <YAxis yAxisId="right" orientation="right" hide />
                  <Tooltip
                    formatter={(val: any, name: any) => [
                      `${formatNumber(Number(val))} unique items`,
                      name
                    ]}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      color: '#fff',
                      borderRadius: '0.5rem',
                      fontSize: '12px'
                    }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="skuCount"
                    name="Unique Line Items"
                    fill="#4c1d95"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={42}
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="unrestrictedLines"
                    name="Unrestricted Items"
                    stroke="#5b21b6"
                    strokeWidth={2.5}
                    fill="url(#msVioletAreaGrad)"
                    dot={{ r: 3.5, fill: '#5b21b6', stroke: '#ffffff', strokeWidth: 1.5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Bottom-Right: Stock Health & Status (Counted by Unique Line of Items) */}
        {!hiddenChartIds.includes('ms-bar-chart-card') && (
          <div
            id="ms-bar-chart-card"
            onDoubleClick={() => handleOpenSourceDataModal({
              title: 'Source Data: Stock Health & Availability',
              subtitle: 'Unrestricted item availability rate and operational status across material groups.'
            })}
            title="Double-click to inspect stock status records"
            className={`${
              hiddenChartIds.includes('ms-volume-skus-card') ? 'lg:col-span-12' : 'lg:col-span-6'
            } bg-white border-[1.5px] border-slate-700/85 rounded-xl p-4 sm:p-5 flex flex-col justify-between min-w-0 shadow-2xs cursor-pointer hover:border-slate-950 transition`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                Stock Health &amp; Availability
              </h4>
              <div
                className="flex items-center gap-3 text-[11px] font-semibold text-slate-700 shrink-0"
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#0f766e]" aria-hidden="true" />
                  <span>Unrestricted %</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#15803d]" aria-hidden="true" />
                  <span>Ready Items</span>
                </span>
                <button
                  type="button"
                  onClick={() => toggleHideChart('ms-bar-chart-card')}
                  className="p-1 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                  title="Hide component from view"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="h-44 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                <AreaChart data={msGroupAnalytics} margin={{ top: 10, right: 14, left: -12, bottom: 4 }}>
                  <defs>
                    <linearGradient id="msTealHealthGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0d9488" stopOpacity="0.4" />
                      <stop offset="100%" stopColor="#0d9488" stopOpacity="0.04" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="2 2" vertical={false} stroke="#cbd5e1" />
                  <XAxis
                    dataKey="shortName"
                    axisLine={{ stroke: '#94a3b8' }}
                    tickLine={false}
                    interval={0}
                    tick={{ fontSize: 11, fill: '#1e293b', fontWeight: 600 }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickFormatter={(v) => `${v}%`}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                  />
                  <Tooltip
                    formatter={(val: any, _name: any, item: any) => [
                      `${val}% Ready (${formatNumber(item?.payload?.unrestrictedLines || 0)} / ${formatNumber(item?.payload?.skuCount || 0)} unique items)`,
                      item?.payload?.name || 'Availability'
                    ]}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      color: '#fff',
                      borderRadius: '0.5rem',
                      fontSize: '12px'
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="unrestrictedRate"
                    name="Unrestricted %"
                    stroke="#0f766e"
                    strokeWidth={2.5}
                    fill="url(#msTealHealthGrad)"
                    dot={{ r: 4, fill: '#15803d', stroke: '#ffffff', strokeWidth: 1.5 }}
                    activeDot={{ r: 5.5, fill: '#0f766e', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Live Stock Status Summary Strip (Counted by Unique Line of Items) */}
            <div className="grid grid-cols-3 gap-2 pt-2.5 mt-1 border-t border-slate-200 text-[11px] font-mono tabular-nums font-bold text-center">
              <div
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  handleOpenSourceDataModal({ title: 'Source Data: Unrestricted Stock Items' });
                }}
                className="text-emerald-800 bg-emerald-50 border border-emerald-200/80 py-1 rounded-md cursor-pointer hover:bg-emerald-100 transition"
              >
                Unrestricted: {formatNumber(msUnrestrictedLines)} items
              </div>
              <div
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  handleOpenSourceDataModal({ title: 'Source Data: Quality Inspection Stock Items' });
                }}
                className="text-amber-800 bg-amber-50 border border-amber-200/80 py-1 rounded-md cursor-pointer hover:bg-amber-100 transition"
              >
                QA Test: {formatNumber(msQualityInspectionLines)} items
              </div>
              <div
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  handleOpenSourceDataModal({ title: 'Source Data: Blocked Stock Items' });
                }}
                className="text-rose-800 bg-rose-50 border border-rose-200/80 py-1 rounded-md cursor-pointer hover:bg-rose-100 transition"
              >
                Blocked: {formatNumber(msBlockedLines)} items
              </div>
            </div>
          </div>
        )}
      </div>

      {/* High-Valuation Multiple Stock Assets Table (Rendered only when showHighValuationTable is true) */}
      {showHighValuationTable && topValuedItems.length > 0 && (
        <div className="bg-white rounded-xl border-[1.5px] border-slate-700/85 p-4 sm:p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#153184]" />
              <h4 className="text-xs font-bold uppercase text-slate-900 tracking-wider">
                High-Valuation Multiple Stock Assets
              </h4>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 font-mono">Ranked by total valuation</span>
          </div>

          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-100">
                <tr className="border-b border-slate-200 text-slate-700 uppercase text-[10px] font-bold">
                  <th className="pb-2 pt-1 px-2">Material</th>
                  <th className="pb-2 pt-1 px-2">Description</th>
                  <th className="pb-2 pt-1 px-2">Plant</th>
                  <th className="pb-2 pt-1 px-2 text-right">Unrestricted</th>
                  <th className="pb-2 pt-1 px-2 text-right">Total Value (ETB)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-[11px]">
                {topValuedItems.map((item, idx) => {
                  const val = (item.currentValueOfUnrestrictedStock || 0) + (item.valueOfBlockedStock || 0) + (item.valueOfStockInQualityInspection || 0);
                  return (
                    <tr key={idx} className="hover:bg-slate-50 transition">
                      <td className="py-2 px-2 text-[#153184] font-bold">{item.material}</td>
                      <td className="py-2 px-2 font-sans font-medium text-slate-900 max-w-[240px] truncate">{item.materialDescription}</td>
                      <td className="py-2 px-2 text-slate-700">{item.plant}</td>
                      <td className="py-2 px-2 text-right text-emerald-700 font-bold">{formatNumber(item.unrestrictedStock)}</td>
                      <td className="py-2 px-2 text-right font-bold text-slate-900">{formatCurrency(val)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ROW 4: STOCK ANALYSIS PER PLANT (PRESERVED FULL-WIDTH MULTI-PLANT VIEW)   */}
      {/* ========================================================================= */}
      <div id="multiple-stock-charts-container" className="grid grid-cols-1 gap-4 w-full min-w-0">
        {!hiddenChartIds.includes('ms-plant-chart-card') && (
          <div 
            id="ms-plant-chart-card"
            onDoubleClick={() => {
              if (Date.now() - barDoubleClickTimestampRef.current < 250) return;
              if (msPlantBarChartData.length > 0) {
                handleOpenPlantSourceData('ALL');
              }
            }}
            className="bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 text-white border-2 border-indigo-400/40 rounded-2xl p-5 sm:p-6 flex flex-col justify-between w-full min-w-0 overflow-hidden shadow-xl cursor-pointer hover:border-indigo-300 transition-all"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-indigo-800/80 pb-3">
              <div 
                className="flex items-center gap-2.5 group/title"
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (msPlantBarChartData.length > 0) {
                    handleOpenPlantSourceData('ALL');
                  }
                }}
              >
                <div className="p-2 rounded-xl bg-indigo-600/40 border border-indigo-400/30 text-indigo-300 group-hover/title:scale-105 transition-transform">
                  <Sparkles className="w-5 h-5 text-indigo-300" />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-black uppercase tracking-wide text-white group-hover/title:text-indigo-200 transition-colors">
                    Stock Analysis per Plant
                  </h4>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 text-xs font-mono bg-indigo-900/80 px-3 py-1.5 rounded-xl border border-indigo-700/60">
                  <span className="text-indigo-300">Total Plants:</span>
                  <span className="font-bold text-white">{msPlantBarChartData.length} Hubs</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); toggleHideChart('ms-plant-chart-card'); }}
                  className="p-1.5 rounded-xl bg-indigo-900/80 hover:bg-indigo-800 text-indigo-300 hover:text-white border border-indigo-700/60 transition cursor-pointer"
                  title="Hide component from view"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div 
              className="h-[520px] w-full min-w-0 relative bg-slate-950/40 p-4 rounded-xl border border-indigo-500/20"
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (Date.now() - barDoubleClickTimestampRef.current < 250) return;
                if (msPlantBarChartData.length > 0) {
                  handleOpenPlantSourceData('ALL');
                }
              }}
            >
              <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                <BarChart 
                  data={msPlantBarChartData} 
                  margin={{ top: 20, right: 30, left: 10, bottom: 65 }}
                  onDoubleClick={(state: any) => {
                    if (Date.now() - barDoubleClickTimestampRef.current < 250) return;
                    const activeLabel = state?.activeLabel;
                    if (activeLabel && msPlantBarChartData.some(p => p.name === activeLabel)) {
                      barDoubleClickTimestampRef.current = Date.now();
                      handleOpenPlantSourceData(String(activeLabel));
                      return;
                    }
                    if (msPlantBarChartData.length > 0) {
                      barDoubleClickTimestampRef.current = Date.now();
                      handleOpenPlantSourceData('ALL');
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis 
                    dataKey="name" 
                    tick={{ fontSize: 11, fill: '#cbd5e1', fontWeight: 600 }} 
                    interval={0} 
                    angle={-30} 
                    textAnchor="end"
                  />
                  <YAxis 
                    yAxisId="left" 
                    orientation="left" 
                    stroke="#94a3b8" 
                    tick={{ fontSize: 10, fill: '#94a3b8' }} 
                    tickFormatter={(val) => val >= 1e9 ? `${(val / 1e9).toFixed(1)}B` : val >= 1e6 ? `${(val / 1e6).toFixed(0)}M` : val}
                    label={{ value: 'Value (ETB)', angle: -90, position: 'insideLeft', fill: '#94a3b8', fontSize: 10 }}
                  />
                  <YAxis 
                    yAxisId="right" 
                    orientation="right" 
                    stroke="#38bdf8" 
                    tick={{ fontSize: 10, fill: '#38bdf8' }}
                    label={{ value: 'Unique Materials', angle: 90, position: 'insideRight', fill: '#38bdf8', fontSize: 10 }}
                  />
                  <Tooltip
                    formatter={(val: any, name: any) => [
                      name === 'Unique Materials' ? `${formatNumber(Number(val))} SKUs` : formatCurrency(Number(val)),
                      name
                    ]}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#fff', borderRadius: '0.75rem', fontSize: '11px', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.5)' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px', color: '#e2e8f0' }} />
                  <Bar
                    yAxisId="left"
                    dataKey="unrestrictedValuation"
                    name="Unrestricted (ETB)"
                    stackId="valuation"
                    fill="#10b981"
                    radius={[0, 0, 0, 0]}
                    onDoubleClick={(data: any) => {
                      barDoubleClickTimestampRef.current = Date.now();
                      handleOpenPlantSourceData(data);
                    }}
                    className="cursor-pointer hover:opacity-80 transition-opacity"
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="inTransitValuation"
                    name="In Transit (ETB)"
                    stackId="valuation"
                    fill="#d97706"
                    radius={[0, 0, 0, 0]}
                    onDoubleClick={(data: any) => {
                      barDoubleClickTimestampRef.current = Date.now();
                      handleOpenPlantSourceData(data);
                    }}
                    className="cursor-pointer hover:opacity-80 transition-opacity"
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="qcValuation"
                    name="In QC (ETB)"
                    stackId="valuation"
                    fill="#ef4444"
                    radius={[4, 4, 0, 0]}
                    onDoubleClick={(data: any) => {
                      barDoubleClickTimestampRef.current = Date.now();
                      handleOpenPlantSourceData(data);
                    }}
                    className="cursor-pointer hover:opacity-80 transition-opacity"
                  />
                  <Line yAxisId="right" type="monotone" dataKey="uniqueMaterials" name="Unique Materials" stroke="#38bdf8" strokeWidth={2} dot={{ r: 4, fill: '#38bdf8' }} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* High-Valuation Multiple Stock Assets displayed prominently above */}
      
      {/* Plant Source Data Modal */}
      <PlantSourceDataModal 
        isOpen={selectedPlantKey !== null}
        onClose={() => setSelectedPlantKey(null)}
        selectedPlantName={selectedPlantKey || 'ALL'}
        allPlants={msPlantBarChartData}
        onSelectPlantName={(plantName) => setSelectedPlantKey(plantName)}
      />

      {/* Multiple Stock Source Data Inspection Modal */}
      <DashboardSourceDataModal
        isOpen={sourceDataModal.isOpen}
        onClose={() => setSourceDataModal(prev => ({ ...prev, isOpen: false }))}
        title={sourceDataModal.title}
        subtitle={sourceDataModal.subtitle}
        badge={sourceDataModal.badge}
        mode="multiple-stock"
        multipleStockRecords={sourceDataModal.multipleStockRecords}
        initialStreamFilter={sourceDataModal.initialStreamFilter}
        initialStatusFilter={sourceDataModal.initialStatusFilter}
        initialPlantFilter={sourceDataModal.initialPlantFilter}
      />
    </div>
  );
};
