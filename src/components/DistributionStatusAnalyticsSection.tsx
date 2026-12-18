import React, { useState, useMemo } from 'react';
import {
  Building2,
  Warehouse,
  Calendar,
  TrendingUp,
  BarChart3,
  Hash,
  X,
  ExternalLink,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Legend,
  CartesianGrid
} from 'recharts';
import { DistributionDataRecord } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';
import {
  getDistributionFundStream,
  resolveExactDistributionRecord
} from '../data/defaultDistributionData';
import { parseExactPostingDate } from '../data/defaultReceivingData';

export function getPlantSymbol(plant?: string): string {
  const raw = (plant || '').trim();
  if (!raw) return '—';
  const parenMatch = raw.match(/\(([A-Z0-9]{2,8})\)/i);
  if (parenMatch) return parenMatch[1].toUpperCase();

  const lower = raw.toLowerCase();
  if (lower.includes('head office') || lower.includes('central')) return 'HO01';
  if (lower.includes('addis ababa') && lower.includes('1')) return 'AA01';
  if (lower.includes('addis ababa') && lower.includes('2')) return 'AA02';
  if (lower.includes('adama')) return 'AD01';
  if (lower.includes('arba minch')) return 'AR01';
  if (lower.includes('assosa')) return 'AS01';
  if (lower.includes('bahir dar')) return 'BD01';
  if (lower.includes('dessie')) return 'DE01';
  if (lower.includes('dire dawa')) return 'DI01';
  if (lower.includes('gambella')) return 'GA01';
  if (lower.includes('gondar')) return 'GO01';
  if (lower.includes('hawassa')) return 'HA01';
  if (lower.includes('jimma')) return 'JI01';
  if (lower.includes('jijiga')) return 'JJ01';
  if (lower.includes('kebri')) return 'KD01';
  if (lower.includes('mekelle')) return 'MK01';
  if (lower.includes('negele')) return 'NB01';
  if (lower.includes('nekemte')) return 'NK01';
  if (lower.includes('semera')) return 'SE01';
  if (lower.includes('shire')) return 'SH01';

  return raw.length <= 6 ? raw.toUpperCase() : raw.slice(0, 4).toUpperCase();
}

export function extractDeliveryYear(dateStr?: string, rawImportedRow?: Record<string, any>): string {
  const candidates = [
    dateStr,
    rawImportedRow?.['Delivery Date'],
    rawImportedRow?.['Actual Delivery Date'],
    rawImportedRow?.['POD Date'],
    rawImportedRow?.['Document Date'],
    rawImportedRow?.['Date'],
    rawImportedRow?.['Posting Date']
  ];
  for (const cand of candidates) {
    if (cand === undefined || cand === null) continue;
    const str = String(cand).trim();
    if (!str) continue;

    const exact = parseExactPostingDate(cand, rawImportedRow);
    if (exact && exact.year >= 1970 && exact.year <= 2100) {
      return String(exact.year);
    }

    const yearMatch = str.match(/\b(19\d{2}|20\d{2})\b/);
    if (yearMatch) return yearMatch[1];
  }
  const exactFromRow = parseExactPostingDate(undefined, rawImportedRow);
  if (exactFromRow && exactFromRow.year >= 1970 && exactFromRow.year <= 2100) {
    return String(exactFromRow.year);
  }
  return 'Unspecified';
}

export function getUniqueItemKey(r: DistributionDataRecord): string {
  const code = (r.materialCode || '').trim().toUpperCase();
  const descr = (r.materialDescr || '').trim().toUpperCase();
  return code && code !== '-' ? code : (descr || r.id);
}

export function formatCompactEtb(val: number): string {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}B ETB`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M ETB`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K ETB`;
  return `${Math.round(val).toLocaleString()} ETB`;
}

interface DistributionStatusAnalyticsSectionProps {
  distributionRecords: DistributionDataRecord[];
  selectedDeliveryYear?: string;
  onChangeSelectedDeliveryYear?: React.Dispatch<React.SetStateAction<string>>;
  selectedRegion?: string;
  onChangeSelectedRegion?: React.Dispatch<React.SetStateAction<string>>;
  selectedPlant?: string;
  onChangeSelectedPlant?: React.Dispatch<React.SetStateAction<string>>;
  searchQuery?: string;
  onChangeSearchQuery?: React.Dispatch<React.SetStateAction<string>>;
  isDashboardEmbedded?: boolean;
  onNavigateToDistribution?: () => void;
}

export const DistributionStatusAnalyticsSection: React.FC<DistributionStatusAnalyticsSectionProps> = ({
  distributionRecords = [],
  selectedDeliveryYear: controlledYear,
  onChangeSelectedDeliveryYear,
  selectedRegion: controlledRegion,
  onChangeSelectedRegion,
  selectedPlant: controlledPlant,
  onChangeSelectedPlant,
  searchQuery: controlledSearch,
  onChangeSearchQuery,
  isDashboardEmbedded = false,
  onNavigateToDistribution
}) => {
  const [internalYear, setInternalYear] = useState<string>('all');
  const [internalRegion, setInternalRegion] = useState<string>('all');
  const [internalPlant, setInternalPlant] = useState<string>('all');
  const [internalSearch, setInternalSearch] = useState<string>('');
  const [distStatusMetricMode, setDistStatusMetricMode] = useState<'combined' | 'value' | 'unique-items'>('combined');
  const [distStatusSortOrder, setDistStatusSortOrder] = useState<'high-to-low' | 'latest-year' | 'low-to-high'>('high-to-low');

  const selectedDeliveryYear = controlledYear !== undefined ? controlledYear : internalYear;
  const setSelectedDeliveryYear: React.Dispatch<React.SetStateAction<string>> =
    onChangeSelectedDeliveryYear || setInternalYear;

  const selectedRegion = controlledRegion !== undefined ? controlledRegion : internalRegion;
  const setSelectedRegion: React.Dispatch<React.SetStateAction<string>> =
    onChangeSelectedRegion || setInternalRegion;

  const selectedPlant = controlledPlant !== undefined ? controlledPlant : internalPlant;
  const setSelectedPlant: React.Dispatch<React.SetStateAction<string>> =
    onChangeSelectedPlant || setInternalPlant;

  const searchQuery = controlledSearch !== undefined ? controlledSearch : internalSearch;
  const setSearchQuery: React.Dispatch<React.SetStateAction<string>> =
    onChangeSearchQuery || setInternalSearch;

  const activeRecords: DistributionDataRecord[] = useMemo(() => {
    return (distributionRecords || []).map(resolveExactDistributionRecord);
  }, [distributionRecords]);

  const deliveryYearsList = useMemo(() => {
    const years = Array.from(
      new Set(activeRecords.map(r => extractDeliveryYear(r.deliveryDate, r.rawImportedRow)))
    ).filter(Boolean);
    return years.sort((a, b) => {
      if (a === 'Unspecified') return 1;
      if (b === 'Unspecified') return -1;
      return b.localeCompare(a); // High to Low descending (e.g., 2025, 2024, 2023...)
    });
  }, [activeRecords]);

  // Distribution Status by Region (with Total Value, RDF/HP Value, Unique Line of Items, Units, Line Rows; filterable by Year & Hub)
  const distributionByRegionData = useMemo(() => {
    const map = new Map<
      string,
      {
        region: string;
        shortRegion: string;
        totalValue: number;
        rdfValue: number;
        hpValue: number;
        totalUnits: number;
        lineRows: number;
        uniqueKeys: Set<string>;
        rdfUniqueKeys: Set<string>;
        hpUniqueKeys: Set<string>;
        hubCodes: Set<string>;
        years: Set<string>;
      }
    >();

    activeRecords.forEach(r => {
      const yr = extractDeliveryYear(r.deliveryDate, r.rawImportedRow);
      if (selectedDeliveryYear !== 'all' && yr !== selectedDeliveryYear) return;
      if (selectedPlant !== 'all' && r.plant !== selectedPlant && getPlantSymbol(r.plant) !== selectedPlant) return;

      const regName = (r.regionDescr || '').trim() || 'Unspecified Region';
      const val = Number(r.netValue) || 0;
      const qty = Number(r.quantity) || 0;
      const uKey = getUniqueItemKey(r);
      const hubSym = getPlantSymbol(r.plant);
      const stream = getDistributionFundStream(r);

      const existing = map.get(regName);
      if (existing) {
        existing.totalValue += val;
        if (stream === 'RDF') {
          existing.rdfValue += val;
          existing.rdfUniqueKeys.add(uKey);
        } else {
          existing.hpValue += val;
          existing.hpUniqueKeys.add(uKey);
        }
        existing.totalUnits += qty;
        existing.lineRows += 1;
        existing.uniqueKeys.add(uKey);
        if (hubSym && hubSym !== '—') existing.hubCodes.add(hubSym);
        if (yr !== 'Unspecified') existing.years.add(yr);
      } else {
        const uniqueKeys = new Set<string>([uKey]);
        const rdfUniqueKeys = new Set<string>(stream === 'RDF' ? [uKey] : []);
        const hpUniqueKeys = new Set<string>(stream === 'HP' ? [uKey] : []);
        const hubCodes = new Set<string>();
        if (hubSym && hubSym !== '—') hubCodes.add(hubSym);
        const years = new Set<string>();
        if (yr !== 'Unspecified') years.add(yr);
        const shortRegion =
          regName
            .replace(/City Administration/gi, '')
            .replace(/Regional State/gi, '')
            .replace(/Region/gi, '')
            .trim() || regName;
        map.set(regName, {
          region: regName,
          shortRegion: shortRegion.length > 18 ? `${shortRegion.slice(0, 16)}…` : shortRegion,
          totalValue: val,
          rdfValue: stream === 'RDF' ? val : 0,
          hpValue: stream === 'HP' ? val : 0,
          totalUnits: qty,
          lineRows: 1,
          uniqueKeys,
          rdfUniqueKeys,
          hpUniqueKeys,
          hubCodes,
          years
        });
      }
    });

    return Array.from(map.values())
      .map(d => ({
        region: d.region,
        shortRegion: d.shortRegion,
        totalValue: d.totalValue,
        rdfValue: d.rdfValue,
        hpValue: d.hpValue,
        valueInMillions: Math.round((d.totalValue / 1_000_000) * 100) / 100,
        uniqueItems: d.uniqueKeys.size,
        rdfUniqueItems: d.rdfUniqueKeys.size,
        hpUniqueItems: d.hpUniqueKeys.size,
        lineRows: d.lineRows,
        totalUnits: d.totalUnits,
        hubsCount: d.hubCodes.size,
        avgValuePerUniqueItem: d.uniqueKeys.size > 0 ? d.totalValue / d.uniqueKeys.size : 0,
        yearsLabel: d.years.size > 0 ? Array.from(d.years).sort().join(', ') : '—'
      }))
      .sort((a, b) => {
        if (distStatusSortOrder === 'low-to-high') {
          return distStatusMetricMode === 'unique-items'
            ? a.uniqueItems - b.uniqueItems || a.totalValue - b.totalValue
            : a.totalValue - b.totalValue || a.uniqueItems - b.uniqueItems;
        }
        return distStatusMetricMode === 'unique-items'
          ? b.uniqueItems - a.uniqueItems || b.totalValue - a.totalValue
          : b.totalValue - a.totalValue || b.uniqueItems - a.uniqueItems;
      });
  }, [activeRecords, selectedDeliveryYear, selectedPlant, distStatusMetricMode, distStatusSortOrder]);

  // Distribution Status for Hub (grouped by Hub Code with Total Value, RDF/HP Value, Unique Line of Items, Units, Regions)
  const distributionByHubData = useMemo(() => {
    const map = new Map<
      string,
      {
        hubCode: string;
        rawPlants: Set<string>;
        totalValue: number;
        rdfValue: number;
        hpValue: number;
        totalUnits: number;
        lineRows: number;
        uniqueKeys: Set<string>;
        rdfUniqueKeys: Set<string>;
        hpUniqueKeys: Set<string>;
        regions: Set<string>;
      }
    >();

    activeRecords.forEach(r => {
      const yr = extractDeliveryYear(r.deliveryDate, r.rawImportedRow);
      if (selectedDeliveryYear !== 'all' && yr !== selectedDeliveryYear) return;
      if (selectedRegion !== 'all' && r.regionDescr !== selectedRegion) return;

      const hubCode = getPlantSymbol(r.plant) || 'UNSPECIFIED';
      const val = Number(r.netValue) || 0;
      const qty = Number(r.quantity) || 0;
      const uKey = getUniqueItemKey(r);
      const stream = getDistributionFundStream(r);

      const existing = map.get(hubCode);
      if (existing) {
        existing.totalValue += val;
        if (stream === 'RDF') {
          existing.rdfValue += val;
          existing.rdfUniqueKeys.add(uKey);
        } else {
          existing.hpValue += val;
          existing.hpUniqueKeys.add(uKey);
        }
        existing.totalUnits += qty;
        existing.lineRows += 1;
        existing.uniqueKeys.add(uKey);
        if (r.plant?.trim()) existing.rawPlants.add(r.plant.trim());
        if (r.regionDescr?.trim()) existing.regions.add(r.regionDescr.trim());
      } else {
        const rawPlants = new Set<string>();
        if (r.plant?.trim()) rawPlants.add(r.plant.trim());
        const regions = new Set<string>();
        if (r.regionDescr?.trim()) regions.add(r.regionDescr.trim());
        map.set(hubCode, {
          hubCode,
          rawPlants,
          totalValue: val,
          rdfValue: stream === 'RDF' ? val : 0,
          hpValue: stream === 'HP' ? val : 0,
          totalUnits: qty,
          lineRows: 1,
          uniqueKeys: new Set<string>([uKey]),
          rdfUniqueKeys: new Set<string>(stream === 'RDF' ? [uKey] : []),
          hpUniqueKeys: new Set<string>(stream === 'HP' ? [uKey] : []),
          regions
        });
      }
    });

    return Array.from(map.values())
      .map(d => ({
        hubCode: d.hubCode,
        plantLabel: Array.from(d.rawPlants)[0] || d.hubCode,
        totalValue: d.totalValue,
        rdfValue: d.rdfValue,
        hpValue: d.hpValue,
        valueInMillions: Math.round((d.totalValue / 1_000_000) * 100) / 100,
        uniqueItems: d.uniqueKeys.size,
        rdfUniqueItems: d.rdfUniqueKeys.size,
        hpUniqueItems: d.hpUniqueKeys.size,
        lineRows: d.lineRows,
        totalUnits: d.totalUnits,
        regionsCount: d.regions.size,
        avgValuePerUniqueItem: d.uniqueKeys.size > 0 ? d.totalValue / d.uniqueKeys.size : 0
      }))
      .sort((a, b) => {
        if (distStatusSortOrder === 'low-to-high') {
          return distStatusMetricMode === 'unique-items'
            ? a.uniqueItems - b.uniqueItems || a.totalValue - b.totalValue
            : a.totalValue - b.totalValue || a.uniqueItems - b.uniqueItems;
        }
        return distStatusMetricMode === 'unique-items'
          ? b.uniqueItems - a.uniqueItems || b.totalValue - a.totalValue
          : b.totalValue - a.totalValue || b.uniqueItems - a.uniqueItems;
      });
  }, [activeRecords, selectedDeliveryYear, selectedRegion, distStatusMetricMode, distStatusSortOrder]);

  // Distribution Status by Year (chronological Year breakdown of Total, RDF & HP Value & Unique Line of Items for each)
  const distributionByYearData = useMemo(() => {
    const map = new Map<
      string,
      {
        year: string;
        totalValue: number;
        rdfValue: number;
        hpValue: number;
        totalUnits: number;
        rdfUnits: number;
        hpUnits: number;
        lineRows: number;
        rdfLines: number;
        hpLines: number;
        uniqueKeys: Set<string>;
        rdfUniqueKeys: Set<string>;
        hpUniqueKeys: Set<string>;
        regions: Set<string>;
        hubs: Set<string>;
      }
    >();

    activeRecords.forEach(r => {
      if (selectedRegion !== 'all' && r.regionDescr !== selectedRegion) return;
      if (selectedPlant !== 'all' && r.plant !== selectedPlant && getPlantSymbol(r.plant) !== selectedPlant) return;

      const yr = extractDeliveryYear(r.deliveryDate, r.rawImportedRow);
      const val = Number(r.netValue) || 0;
      const qty = Number(r.quantity) || 0;
      const uKey = getUniqueItemKey(r);
      const hubSym = getPlantSymbol(r.plant);
      const stream = getDistributionFundStream(r);

      const existing = map.get(yr);
      if (existing) {
        existing.totalValue += val;
        existing.totalUnits += qty;
        existing.lineRows += 1;
        existing.uniqueKeys.add(uKey);
        if (stream === 'RDF') {
          existing.rdfValue += val;
          existing.rdfUnits += qty;
          existing.rdfLines += 1;
          existing.rdfUniqueKeys.add(uKey);
        } else {
          existing.hpValue += val;
          existing.hpUnits += qty;
          existing.hpLines += 1;
          existing.hpUniqueKeys.add(uKey);
        }
        if (r.regionDescr?.trim()) existing.regions.add(r.regionDescr.trim());
        if (hubSym && hubSym !== '—') existing.hubs.add(hubSym);
      } else {
        const regions = new Set<string>();
        if (r.regionDescr?.trim()) regions.add(r.regionDescr.trim());
        const hubs = new Set<string>();
        if (hubSym && hubSym !== '—') hubs.add(hubSym);
        map.set(yr, {
          year: yr,
          totalValue: val,
          rdfValue: stream === 'RDF' ? val : 0,
          hpValue: stream === 'HP' ? val : 0,
          totalUnits: qty,
          rdfUnits: stream === 'RDF' ? qty : 0,
          hpUnits: stream === 'HP' ? qty : 0,
          lineRows: 1,
          rdfLines: stream === 'RDF' ? 1 : 0,
          hpLines: stream === 'HP' ? 1 : 0,
          uniqueKeys: new Set<string>([uKey]),
          rdfUniqueKeys: new Set<string>(stream === 'RDF' ? [uKey] : []),
          hpUniqueKeys: new Set<string>(stream === 'HP' ? [uKey] : []),
          regions,
          hubs
        });
      }
    });

    return Array.from(map.values())
      .map(d => ({
        year: d.year,
        totalValue: d.totalValue,
        rdfValue: d.rdfValue,
        hpValue: d.hpValue,
        valueInMillions: Math.round((d.totalValue / 1_000_000) * 100) / 100,
        rdfValueInMillions: Math.round((d.rdfValue / 1_000_000) * 100) / 100,
        hpValueInMillions: Math.round((d.hpValue / 1_000_000) * 100) / 100,
        uniqueItems: d.uniqueKeys.size,
        rdfUniqueItems: d.rdfUniqueKeys.size,
        hpUniqueItems: d.hpUniqueKeys.size,
        lineRows: d.lineRows,
        rdfLines: d.rdfLines,
        hpLines: d.hpLines,
        totalUnits: d.totalUnits,
        rdfUnits: d.rdfUnits,
        hpUnits: d.hpUnits,
        regionsCount: d.regions.size,
        hubsCount: d.hubs.size
      }))
      .sort((a, b) => {
        if (a.year === 'Unspecified') return 1;
        if (b.year === 'Unspecified') return -1;
        if (distStatusSortOrder === 'latest-year') {
          return b.year.localeCompare(a.year);
        }
        if (distStatusSortOrder === 'low-to-high') {
          return distStatusMetricMode === 'unique-items'
            ? a.uniqueItems - b.uniqueItems || a.totalValue - b.totalValue
            : a.totalValue - b.totalValue || a.uniqueItems - b.uniqueItems;
        }
        // Default 'high-to-low': sort descending by Total Value (or unique items)
        return distStatusMetricMode === 'unique-items'
          ? b.uniqueItems - a.uniqueItems || b.totalValue - a.totalValue
          : b.totalValue - a.totalValue || b.totalUnits - a.totalUnits;
      });
  }, [activeRecords, selectedRegion, selectedPlant, distStatusMetricMode, distStatusSortOrder]);

  // Overall RDF & HP Totals (respecting active Region / Hub / Year filters)
  const rdfHpYearlyTotals = useMemo(() => {
    const allRdfKeys = new Set<string>();
    const allHpKeys = new Set<string>();
    const allCombinedKeys = new Set<string>();
    let allRdfValue = 0;
    let allHpValue = 0;

    const scopedRdfKeys = new Set<string>();
    const scopedHpKeys = new Set<string>();
    const scopedCombinedKeys = new Set<string>();
    let scopedRdfValue = 0;
    let scopedHpValue = 0;

    activeRecords.forEach(r => {
      if (selectedRegion !== 'all' && r.regionDescr !== selectedRegion) return;
      if (selectedPlant !== 'all' && r.plant !== selectedPlant && getPlantSymbol(r.plant) !== selectedPlant) return;

      const yr = extractDeliveryYear(r.deliveryDate, r.rawImportedRow);
      const val = Number(r.netValue) || 0;
      const uKey = getUniqueItemKey(r);
      const stream = getDistributionFundStream(r);

      allCombinedKeys.add(uKey);
      if (stream === 'RDF') {
        allRdfValue += val;
        allRdfKeys.add(uKey);
      } else {
        allHpValue += val;
        allHpKeys.add(uKey);
      }

      if (selectedDeliveryYear === 'all' || yr === selectedDeliveryYear) {
        scopedCombinedKeys.add(uKey);
        if (stream === 'RDF') {
          scopedRdfValue += val;
          scopedRdfKeys.add(uKey);
        } else {
          scopedHpValue += val;
          scopedHpKeys.add(uKey);
        }
      }
    });

    return {
      grandRdfValue: allRdfValue,
      grandHpValue: allHpValue,
      grandTotalValue: allRdfValue + allHpValue,
      grandRdfUniqueItems: allRdfKeys.size,
      grandHpUniqueItems: allHpKeys.size,
      grandTotalUniqueItems: allCombinedKeys.size,
      rdfValue: scopedRdfValue,
      hpValue: scopedHpValue,
      totalValue: scopedRdfValue + scopedHpValue,
      rdfUniqueItems: scopedRdfKeys.size,
      hpUniqueItems: scopedHpKeys.size,
      totalUniqueItems: scopedCombinedKeys.size
    };
  }, [activeRecords, selectedRegion, selectedPlant, selectedDeliveryYear]);

  // Unique Line of Items ranked by Total Net Value (filtered by active Year / Region / Hub)
  const uniqueItemsByValueSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        itemKey: string;
        materialCode: string;
        materialDescr: string;
        shortName: string;
        totalValue: number;
        totalUnits: number;
        lineRows: number;
        regions: Set<string>;
        hubs: Set<string>;
        years: Set<string>;
      }
    >();

    activeRecords.forEach(r => {
      const yr = extractDeliveryYear(r.deliveryDate, r.rawImportedRow);
      if (selectedDeliveryYear !== 'all' && yr !== selectedDeliveryYear) return;
      if (selectedRegion !== 'all' && r.regionDescr !== selectedRegion) return;
      if (selectedPlant !== 'all' && r.plant !== selectedPlant && getPlantSymbol(r.plant) !== selectedPlant) return;

      const uKey = getUniqueItemKey(r);
      const val = Number(r.netValue) || 0;
      const qty = Number(r.quantity) || 0;
      const hubSym = getPlantSymbol(r.plant);
      const descr = (r.materialDescr || r.materialCode || uKey).trim();

      const existing = map.get(uKey);
      if (existing) {
        existing.totalValue += val;
        existing.totalUnits += qty;
        existing.lineRows += 1;
        if (r.regionDescr?.trim()) existing.regions.add(r.regionDescr.trim());
        if (hubSym && hubSym !== '—') existing.hubs.add(hubSym);
        if (yr !== 'Unspecified') existing.years.add(yr);
      } else {
        const regions = new Set<string>();
        if (r.regionDescr?.trim()) regions.add(r.regionDescr.trim());
        const hubs = new Set<string>();
        if (hubSym && hubSym !== '—') hubs.add(hubSym);
        const years = new Set<string>();
        if (yr !== 'Unspecified') years.add(yr);
        map.set(uKey, {
          itemKey: uKey,
          materialCode: (r.materialCode || '').trim(),
          materialDescr: descr,
          shortName: descr.length > 22 ? `${descr.slice(0, 20)}…` : descr,
          totalValue: val,
          totalUnits: qty,
          lineRows: 1,
          regions,
          hubs,
          years
        });
      }
    });

    const allSorted = Array.from(map.values())
      .map(item => ({
        itemKey: item.itemKey,
        materialCode: item.materialCode,
        materialDescr: item.materialDescr,
        shortName: item.shortName,
        totalValue: item.totalValue,
        valueInMillions: Math.round((item.totalValue / 1_000_000) * 100) / 100,
        totalUnits: item.totalUnits,
        lineRows: item.lineRows,
        regionsCount: item.regions.size,
        hubsCount: item.hubs.size,
        yearsLabel: item.years.size > 0 ? Array.from(item.years).sort().join(', ') : '—'
      }))
      .sort((a, b) => {
        if (distStatusSortOrder === 'low-to-high') {
          return a.totalValue - b.totalValue || a.totalUnits - b.totalUnits;
        }
        return b.totalValue - a.totalValue || b.totalUnits - a.totalUnits;
      });

    return {
      totalUniqueCount: allSorted.length,
      topItems: allSorted.slice(0, 15)
    };
  }, [activeRecords, selectedDeliveryYear, selectedRegion, selectedPlant, distStatusSortOrder]);

  if (isDashboardEmbedded && activeRecords.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-xs">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
              Distribution Status Analytics — Region, Hub, Year &amp; RDF/HP Valuation
            </h3>
            <p className="text-xs text-slate-500">
              No MD Deliver to HF distribution records match the active filters yet.
            </p>
          </div>
        </div>
        {onNavigateToDistribution && (
          <button
            type="button"
            onClick={onNavigateToDistribution}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer shrink-0"
          >
            <span>Open Distribution Data</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-5">
      {/* Section Header + Global Year, Metric & Sort Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-xs">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                Distribution Status Analytics — By Region, For Hub, By Year &amp; RDF/HP Valuation
              </h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                <ArrowDownWideNarrow className="w-3.5 h-3.5 text-indigo-600" />
                <span>Reformed High &rarr; Low</span>
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {isDashboardEmbedded
                ? 'Regional destinations, EPSS hubs, and yearly delivery records ranked from High to Low.'
                : 'Click any Region, Hub, or Year bar to cross-filter the MD Deliver to HF ledger below.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Year Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
            <Calendar className="w-3.5 h-3.5 text-indigo-600" />
            <span className="text-[10px] font-bold text-slate-500 uppercase">Year:</span>
            <select
              value={selectedDeliveryYear}
              onChange={(e) => setSelectedDeliveryYear(e.target.value)}
              className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="all">All Years ({deliveryYearsList.length})</option>
              {deliveryYearsList.map(yr => (
                <option key={yr} value={yr}>{yr}</option>
              ))}
            </select>
          </div>

          {/* Metric Toggle */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setDistStatusMetricMode('combined')}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer text-xs ${
                distStatusMetricMode === 'combined'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Value &amp; Items
            </button>
            <button
              type="button"
              onClick={() => setDistStatusMetricMode('value')}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer text-xs ${
                distStatusMetricMode === 'value'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Value (ETB)
            </button>
            <button
              type="button"
              onClick={() => setDistStatusMetricMode('unique-items')}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer text-xs ${
                distStatusMetricMode === 'unique-items'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Unique Items
            </button>
          </div>

          {/* Sort Order Selector (Defaults to High to Low) */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setDistStatusSortOrder('high-to-low')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer text-xs ${
                distStatusSortOrder === 'high-to-low'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Display all distribution status data sorted from High to Low (highest valuation/volume first)"
            >
              <ArrowDownWideNarrow className="w-3.5 h-3.5" />
              <span>High &rarr; Low</span>
            </button>
            <button
              type="button"
              onClick={() => setDistStatusSortOrder('latest-year')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer text-xs ${
                distStatusSortOrder === 'latest-year'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Sort latest/highest year first (High to Low)"
            >
              <span>Latest Year</span>
            </button>
            <button
              type="button"
              onClick={() => setDistStatusSortOrder('low-to-high')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-bold transition cursor-pointer text-xs ${
                distStatusSortOrder === 'low-to-high'
                  ? 'bg-slate-700 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Sort Low to High"
            >
              <ArrowUpNarrowWide className="w-3 h-3" />
              <span>Low &rarr; High</span>
            </button>
          </div>

          {isDashboardEmbedded && onNavigateToDistribution && (
            <button
              type="button"
              onClick={onNavigateToDistribution}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer shrink-0"
            >
              <span>Open Ledger</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Active Dimension Cross-Filter Strip */}
      {(selectedRegion !== 'all' || selectedPlant !== 'all' || selectedDeliveryYear !== 'all') && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs">
          <span className="font-bold text-indigo-900 uppercase text-[10px] tracking-wider">Active Graph Filters:</span>
          {selectedDeliveryYear !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedDeliveryYear('all')}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
            >
              <span>Year: {selectedDeliveryYear}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedRegion !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedRegion('all')}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer"
            >
              <span>Region: {selectedRegion}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedPlant !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedPlant('all')}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-teal-600 text-white font-bold cursor-pointer"
            >
              <span>Hub: {selectedPlant}</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Chart 1 (Full Width): Distribution Status by Region */}
      <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span>Distribution Status by Region (Value &amp; Unique Line of Items)</span>
              </h4>
              {!isDashboardEmbedded && (
                <span className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.2 rounded font-mono">
                  {distStatusSortOrder === 'low-to-high' ? 'Low → High' : 'High → Low'}
                </span>
              )}
            </div>
            {!isDashboardEmbedded && (
              <p className="text-[11px] text-slate-500">
                {distributionByRegionData.length} regions ranked {distStatusSortOrder === 'low-to-high' ? 'from lowest to highest' : 'from highest to lowest'} &bull; {formatNumber(uniqueItemsByValueSummary.totalUniqueCount)} total unique line items
                {selectedDeliveryYear !== 'all' ? ` • Filtered to Year ${selectedDeliveryYear}` : ''}
              </p>
            )}
          </div>
          <span className="text-[11px] font-mono font-bold text-slate-600">
            Total: {formatCompactEtb(distributionByRegionData.reduce((s, r) => s + r.totalValue, 0))}
          </span>
        </div>

        <div className="w-full h-80">
          {distributionByRegionData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 font-semibold">
              No regional distribution records available for the selected filters.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={distributionByRegionData}
                margin={{ top: 18, right: 24, left: 10, bottom: 45 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="shortRegion"
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                  height={60}
                  tick={{ fill: '#334155', fontSize: 11, fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                {distStatusMetricMode !== 'unique-items' && (
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: '#1d4ed8', fontSize: 11 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                    label={{ value: 'Value (Million ETB)', angle: -90, position: 'insideLeft', fill: '#1d4ed8', fontSize: 10 }}
                  />
                )}
                {distStatusMetricMode !== 'value' && (
                  <YAxis
                    yAxisId="right"
                    orientation={distStatusMetricMode === 'unique-items' ? 'left' : 'right'}
                    allowDecimals={false}
                    tick={{ fill: '#059669', fontSize: 11 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                    label={{
                      value: 'Unique Line Items',
                      angle: distStatusMetricMode === 'unique-items' ? -90 : 90,
                      position: distStatusMetricMode === 'unique-items' ? 'insideLeft' : 'insideRight',
                      fill: '#059669',
                      fontSize: 10
                    }}
                  />
                )}
                <RechartsTooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload;
                      return (
                        <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1.5 min-w-[230px]">
                          <div className="font-bold text-blue-300 border-b border-slate-700 pb-1">{d.region}</div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-300">Total Value:</span>
                            <span className="font-mono font-bold text-white">{formatCurrency(d.totalValue)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-emerald-300">Unique Line of Items:</span>
                            <span className="font-mono font-bold text-emerald-300">{formatNumber(d.uniqueItems)} items</span>
                          </div>
                          <div className="pt-1 border-t border-slate-800 space-y-0.5 text-[11px]">
                            <div className="flex justify-between gap-4">
                              <span className="text-emerald-400">RDF Valuation ({formatNumber(d.rdfUniqueItems)} unique):</span>
                              <span className="font-mono font-bold text-emerald-300">{formatCompactEtb(d.rdfValue)}</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-violet-400">HP Valuation ({formatNumber(d.hpUniqueItems)} unique):</span>
                              <span className="font-mono font-bold text-violet-300">{formatCompactEtb(d.hpValue)}</span>
                            </div>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-300">Avg Value / Unique Item:</span>
                            <span className="font-mono font-bold text-amber-300">{formatCompactEtb(d.avgValuePerUniqueItem)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-300">Dispatched Units / Lines:</span>
                            <span className="font-mono font-bold text-slate-200">{formatNumber(d.totalUnits)} units ({d.lineRows} lines)</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Active Hubs / Years:</span>
                            <span className="font-mono text-slate-300">{d.hubsCount} hubs &bull; {d.yearsLabel}</span>
                          </div>
                          <div className="pt-1 border-t border-slate-800 text-[10px] text-teal-300 font-semibold">
                            Click bar to filter to {d.region}
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: 11, fontWeight: 700, paddingBottom: 8 }} />
                {distStatusMetricMode !== 'unique-items' && (
                  <Bar
                    yAxisId="left"
                    name="Net Value (Million ETB)"
                    dataKey="valueInMillions"
                    fill="#2563eb"
                    radius={[6, 6, 0, 0]}
                    cursor="pointer"
                    onClick={(data: any) => {
                      if (data?.region) {
                        setSelectedRegion(prev => (prev === data.region ? 'all' : data.region));
                      }
                    }}
                  />
                )}
                {distStatusMetricMode !== 'value' && (
                  <Bar
                    yAxisId="right"
                    name="Unique Line of Items"
                    dataKey="uniqueItems"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                    cursor="pointer"
                    onClick={(data: any) => {
                      if (data?.region) {
                        setSelectedRegion(prev => (prev === data.region ? 'all' : data.region));
                      }
                    }}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Chart 2 & Chart 3 (2-Column Grid): For Hub & By Year */}
      <div className={`grid grid-cols-1 ${isDashboardEmbedded ? '' : 'lg:grid-cols-2'} gap-4`}>
        {/* Chart 2: For Hub */}
        <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Warehouse className="w-4 h-4 text-purple-600" />
                  <span>Distribution Status for Hub (Value &amp; Unique Items)</span>
                </h4>
                {!isDashboardEmbedded && (
                  <span className="text-[10px] font-bold text-purple-700 bg-purple-50 border border-purple-200 px-1.5 py-0.2 rounded font-mono">
                    {distStatusSortOrder === 'low-to-high' ? 'Low → High' : 'High → Low'}
                  </span>
                )}
              </div>
              {!isDashboardEmbedded && (
                <p className="text-[11px] text-slate-500">
                  {distributionByHubData.length} EPSS Hubs ranked {distStatusSortOrder === 'low-to-high' ? 'from lowest to highest' : 'from highest to lowest'} &bull; Click hub bar to filter
                </p>
              )}
            </div>
          </div>

          <div className="w-full h-72">
            {distributionByHubData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 font-semibold">
                No hub records available for the selected filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={distributionByHubData}
                  margin={{ top: 16, right: 20, left: 6, bottom: 32 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="hubCode"
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                    height={46}
                    tick={{ fill: '#334155', fontSize: 11, fontWeight: 700 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  {distStatusMetricMode !== 'unique-items' && (
                    <YAxis
                      yAxisId="left"
                      tick={{ fill: '#7c3aed', fontSize: 10 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                      label={{ value: 'M ETB', angle: -90, position: 'insideLeft', fill: '#7c3aed', fontSize: 10 }}
                    />
                  )}
                  {distStatusMetricMode !== 'value' && (
                    <YAxis
                      yAxisId="right"
                      orientation={distStatusMetricMode === 'unique-items' ? 'left' : 'right'}
                      allowDecimals={false}
                      tick={{ fill: '#0d9488', fontSize: 10 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                      label={{
                        value: 'Unique Items',
                        angle: distStatusMetricMode === 'unique-items' ? -90 : 90,
                        position: distStatusMetricMode === 'unique-items' ? 'insideLeft' : 'insideRight',
                        fill: '#0d9488',
                        fontSize: 10
                      }}
                    />
                  )}
                  <RechartsTooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload;
                        return (
                          <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1">
                            <div className="font-bold text-purple-300 border-b border-slate-700 pb-1">
                              Hub: {d.hubCode} {d.plantLabel && d.plantLabel !== d.hubCode ? `(${d.plantLabel})` : ''}
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-300">Net Value:</span>
                              <span className="font-mono font-bold text-white">{formatCurrency(d.totalValue)}</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-teal-300">Unique Line Items:</span>
                              <span className="font-mono font-bold text-teal-300">{formatNumber(d.uniqueItems)} items</span>
                            </div>
                            <div className="pt-1 border-t border-slate-800 space-y-0.5 text-[11px]">
                              <div className="flex justify-between gap-4">
                                <span className="text-emerald-400">RDF ({formatNumber(d.rdfUniqueItems)} unique):</span>
                                <span className="font-mono font-bold text-emerald-300">{formatCompactEtb(d.rdfValue)}</span>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-violet-400">HP ({formatNumber(d.hpUniqueItems)} unique):</span>
                                <span className="font-mono font-bold text-violet-300">{formatCompactEtb(d.hpValue)}</span>
                              </div>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-300">Units / Lines / Regions:</span>
                              <span className="font-mono text-slate-200">{formatNumber(d.totalUnits)} u &bull; {d.lineRows} l &bull; {d.regionsCount} reg</span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: 11, fontWeight: 700, paddingBottom: 6 }} />
                  {distStatusMetricMode !== 'unique-items' && (
                    <Bar
                      yAxisId="left"
                      name="Net Value (M ETB)"
                      dataKey="valueInMillions"
                      fill="#7c3aed"
                      radius={[5, 5, 0, 0]}
                      cursor="pointer"
                      onClick={(data: any) => {
                        if (data?.hubCode) {
                          setSelectedPlant(prev => (prev === data.hubCode ? 'all' : data.hubCode));
                        }
                      }}
                    />
                  )}
                  {distStatusMetricMode !== 'value' && (
                    <Bar
                      yAxisId="right"
                      name="Unique Line Items"
                      dataKey="uniqueItems"
                      fill="#14b8a6"
                      radius={[5, 5, 0, 0]}
                      cursor="pointer"
                      onClick={(data: any) => {
                        if (data?.hubCode) {
                          setSelectedPlant(prev => (prev === data.hubCode ? 'all' : data.hubCode));
                        }
                      }}
                    />
                  )}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 3: By Year */}
        {!isDashboardEmbedded && (
        <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-amber-600" />
                  <span>Distribution Status by Year (Value &amp; Unique Items)</span>
                </h4>
                <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded font-mono">
                  {distStatusSortOrder === 'latest-year' ? 'Latest Year' : distStatusSortOrder === 'low-to-high' ? 'Low → High' : 'High → Low'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {distributionByYearData.length} delivery years ranked {distStatusSortOrder === 'latest-year' ? 'latest first' : distStatusSortOrder === 'low-to-high' ? 'lowest first' : 'from highest to lowest valuation'} &bull; Click year bar to filter
              </p>
            </div>
          </div>

            <div className="w-full h-72">
              {distributionByYearData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400 font-semibold">
                  No yearly records available for the selected filters.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={distributionByYearData}
                    margin={{ top: 16, right: 20, left: 6, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis
                      dataKey="year"
                      tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                    />
                    {distStatusMetricMode !== 'unique-items' && (
                      <YAxis
                        yAxisId="left"
                        tick={{ fill: '#d97706', fontSize: 10 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                        label={{ value: 'M ETB', angle: -90, position: 'insideLeft', fill: '#d97706', fontSize: 10 }}
                      />
                    )}
                    {distStatusMetricMode !== 'value' && (
                      <YAxis
                        yAxisId="right"
                        orientation={distStatusMetricMode === 'unique-items' ? 'left' : 'right'}
                        allowDecimals={false}
                        tick={{ fill: '#0284c7', fontSize: 10 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                        label={{
                          value: 'Unique Items',
                          angle: distStatusMetricMode === 'unique-items' ? -90 : 90,
                          position: distStatusMetricMode === 'unique-items' ? 'insideLeft' : 'insideRight',
                          fill: '#0284c7',
                          fontSize: 10
                        }}
                      />
                    )}
                    <RechartsTooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1">
                              <div className="font-bold text-amber-300 border-b border-slate-700 pb-1">
                                Year: {d.year}
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-slate-300">Total Value:</span>
                                <span className="font-mono font-bold text-white">{formatCurrency(d.totalValue)}</span>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-sky-300">Unique Line Items:</span>
                                <span className="font-mono font-bold text-sky-300">{formatNumber(d.uniqueItems)} items</span>
                              </div>
                              <div className="pt-1 border-t border-slate-800 space-y-0.5 text-[11px]">
                                <div className="flex justify-between gap-4">
                                  <span className="text-emerald-400">RDF ({formatNumber(d.rdfUniqueItems)} unique):</span>
                                  <span className="font-mono font-bold text-emerald-300">{formatCompactEtb(d.rdfValue)}</span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span className="text-violet-400">HP ({formatNumber(d.hpUniqueItems)} unique):</span>
                                  <span className="font-mono font-bold text-violet-300">{formatCompactEtb(d.hpValue)}</span>
                                </div>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-slate-300">Units / Lines:</span>
                                <span className="font-mono text-slate-200">{formatNumber(d.totalUnits)} units ({d.lineRows} lines)</span>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-slate-400">Coverage:</span>
                                <span className="font-mono text-slate-300">{d.regionsCount} regions &bull; {d.hubsCount} hubs</span>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: 11, fontWeight: 700, paddingBottom: 6 }} />
                    {distStatusMetricMode !== 'unique-items' && (
                      <Bar
                        yAxisId="left"
                        name="Net Value (M ETB)"
                        dataKey="valueInMillions"
                        fill="#f59e0b"
                        radius={[5, 5, 0, 0]}
                        cursor="pointer"
                        onClick={(data: any) => {
                          if (data?.year) {
                            setSelectedDeliveryYear(prev => (prev === data.year ? 'all' : data.year));
                          }
                        }}
                      />
                    )}
                    {distStatusMetricMode !== 'value' && (
                      <Bar
                        yAxisId="right"
                        name="Unique Line Items"
                        dataKey="uniqueItems"
                        fill="#0284c7"
                        radius={[5, 5, 0, 0]}
                        cursor="pointer"
                        onClick={(data: any) => {
                          if (data?.year) {
                            setSelectedDeliveryYear(prev => (prev === data.year ? 'all' : data.year));
                          }
                        }}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        )}
        </div>

      {/* Chart 3B (Full Width): Total Valuation of RDF & HP by Year & Unique Line of Items for Each */}
      <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
        {!isDashboardEmbedded && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-emerald-600" />
                <span>Total Valuation of RDF &amp; HP by Year &amp; Unique Line of Items for Each</span>
              </h4>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded font-mono">
                {distStatusSortOrder === 'latest-year' ? 'Latest Year' : distStatusSortOrder === 'low-to-high' ? 'Low → High' : 'High → Low'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Annual Revolving Drug Fund (RDF) vs. Health Program (HP) delivered valuation and distinct line items for each stream ranked {distStatusSortOrder === 'latest-year' ? 'latest year first' : distStatusSortOrder === 'low-to-high' ? 'lowest first' : 'from highest to lowest'}
              {selectedRegion !== 'all' ? ` • Region: ${selectedRegion}` : ''}
              {selectedPlant !== 'all' ? ` • Hub: ${selectedPlant}` : ''}
              {selectedDeliveryYear !== 'all' ? ` • Selected Year: ${selectedDeliveryYear}` : ''}
            </p>
          </div>
          <span className="text-[11px] font-mono font-bold text-slate-600">
            {distributionByYearData.length} years &bull; Combined: {formatCompactEtb(rdfHpYearlyTotals.totalValue)}
          </span>
        </div>
        )}

        {/* RDF vs HP Valuation & Unique Item KPI Strip */}
        {!isDashboardEmbedded && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-white border border-emerald-200 rounded-xl p-3.5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>RDF Total Valuation</span>
              </span>
              <span className="font-mono text-emerald-700">
                {rdfHpYearlyTotals.totalValue > 0
                  ? `${((rdfHpYearlyTotals.rdfValue / rdfHpYearlyTotals.totalValue) * 100).toFixed(1)}%`
                  : '0.0%'}
              </span>
            </div>
            <div className="mt-1.5 text-lg font-black font-mono text-slate-900">
              {formatCurrency(rdfHpYearlyTotals.rdfValue)}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-emerald-700">
              {formatNumber(rdfHpYearlyTotals.rdfUniqueItems)} Unique Line Items (RDF)
            </div>
          </div>

          <div className="bg-white border border-violet-200 rounded-xl p-3.5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] font-bold text-violet-800 uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-500" />
                <span>HP Total Valuation</span>
              </span>
              <span className="font-mono text-violet-700">
                {rdfHpYearlyTotals.totalValue > 0
                  ? `${((rdfHpYearlyTotals.hpValue / rdfHpYearlyTotals.totalValue) * 100).toFixed(1)}%`
                  : '0.0%'}
              </span>
            </div>
            <div className="mt-1.5 text-lg font-black font-mono text-slate-900">
              {formatCurrency(rdfHpYearlyTotals.hpValue)}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-violet-700">
              {formatNumber(rdfHpYearlyTotals.hpUniqueItems)} Unique Line Items (HP)
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              <span>Combined RDF + HP Valuation</span>
              <span className="font-mono text-slate-500">
                {selectedDeliveryYear === 'all' ? 'All Years' : selectedDeliveryYear}
              </span>
            </div>
            <div className="mt-1.5 text-lg font-black font-mono text-slate-900">
              {formatCurrency(rdfHpYearlyTotals.totalValue)}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-slate-600">
              {formatNumber(rdfHpYearlyTotals.totalUniqueItems)} Total Unique Line Items
            </div>
          </div>
        </div>
        )}

        {/* Composed Bar + Line Chart: RDF & HP Valuation by Year & Unique Line of Items for Each */}
        <div className="w-full h-80 bg-white border border-slate-200/80 rounded-xl p-3">
          {distributionByYearData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 font-semibold">
              No RDF or HP yearly valuation records available for the selected filters.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={distributionByYearData}
                margin={{ top: 18, right: 26, left: 10, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="year"
                  tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                {distStatusMetricMode !== 'unique-items' && (
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: '#334155', fontSize: 11 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                    label={{ value: 'Valuation (Million ETB)', angle: -90, position: 'insideLeft', fill: '#334155', fontSize: 10 }}
                  />
                )}
                {distStatusMetricMode !== 'value' && (
                  <YAxis
                    yAxisId="right"
                    orientation={distStatusMetricMode === 'unique-items' ? 'left' : 'right'}
                    allowDecimals={false}
                    tick={{ fill: '#0f766e', fontSize: 11 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                    label={{
                      value: 'Unique Line Items',
                      angle: distStatusMetricMode === 'unique-items' ? -90 : 90,
                      position: distStatusMetricMode === 'unique-items' ? 'insideLeft' : 'insideRight',
                      fill: '#0f766e',
                      fontSize: 10
                    }}
                  />
                )}
                <RechartsTooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload;
                      return (
                        <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl border border-slate-700 text-xs space-y-2 min-w-[260px]">
                          <div className="font-bold text-amber-300 border-b border-slate-700 pb-1 flex items-center justify-between">
                            <span>Delivery Year: {d.year}</span>
                            <span className="font-mono text-[10px] text-slate-300">{d.regionsCount} reg &bull; {d.hubsCount} hubs</span>
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between gap-4">
                              <span className="text-emerald-300 font-semibold">RDF Valuation:</span>
                              <span className="font-mono font-bold text-emerald-300">{formatCurrency(d.rdfValue)}</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-emerald-200/90">RDF Unique Line Items:</span>
                              <span className="font-mono font-bold text-emerald-200">{formatNumber(d.rdfUniqueItems)} items ({d.rdfLines} lines)</span>
                            </div>
                          </div>
                          <div className="pt-1 border-t border-slate-800 space-y-1">
                            <div className="flex justify-between gap-4">
                              <span className="text-violet-300 font-semibold">HP Valuation:</span>
                              <span className="font-mono font-bold text-violet-300">{formatCurrency(d.hpValue)}</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-violet-200/90">HP Unique Line Items:</span>
                              <span className="font-mono font-bold text-violet-200">{formatNumber(d.hpUniqueItems)} items ({d.hpLines} lines)</span>
                            </div>
                          </div>
                          <div className="pt-1 border-t border-slate-700 flex justify-between gap-4 font-bold">
                            <span className="text-slate-200">Year Total ({formatNumber(d.uniqueItems)} unique):</span>
                            <span className="font-mono text-white">{formatCurrency(d.totalValue)}</span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: 11, fontWeight: 700, paddingBottom: 8 }} />
                {distStatusMetricMode !== 'unique-items' && (
                  <Bar
                    yAxisId="left"
                    name="RDF Total Valuation (M ETB)"
                    dataKey="rdfValueInMillions"
                    fill="#10b981"
                    radius={[5, 5, 0, 0]}
                    cursor="pointer"
                    onClick={(data: any) => {
                      if (data?.year) {
                        setSelectedDeliveryYear(prev => (prev === data.year ? 'all' : data.year));
                      }
                    }}
                  />
                )}
                {distStatusMetricMode !== 'unique-items' && (
                  <Bar
                    yAxisId="left"
                    name="HP Total Valuation (M ETB)"
                    dataKey="hpValueInMillions"
                    fill="#8b5cf6"
                    radius={[5, 5, 0, 0]}
                    cursor="pointer"
                    onClick={(data: any) => {
                      if (data?.year) {
                        setSelectedDeliveryYear(prev => (prev === data.year ? 'all' : data.year));
                      }
                    }}
                  />
                )}
                {distStatusMetricMode === 'unique-items' ? (
                  <>
                    <Bar
                      yAxisId="right"
                      name="RDF Unique Line Items"
                      dataKey="rdfUniqueItems"
                      fill="#059669"
                      radius={[5, 5, 0, 0]}
                      cursor="pointer"
                      onClick={(data: any) => {
                        if (data?.year) {
                          setSelectedDeliveryYear(prev => (prev === data.year ? 'all' : data.year));
                        }
                      }}
                    />
                    <Bar
                      yAxisId="right"
                      name="HP Unique Line Items"
                      dataKey="hpUniqueItems"
                      fill="#7c3aed"
                      radius={[5, 5, 0, 0]}
                      cursor="pointer"
                      onClick={(data: any) => {
                        if (data?.year) {
                          setSelectedDeliveryYear(prev => (prev === data.year ? 'all' : data.year));
                        }
                      }}
                    />
                  </>
                ) : distStatusMetricMode !== 'value' ? (
                  <>
                    <Line
                      yAxisId="right"
                      type="monotone"
                      name="RDF Unique Line Items"
                      dataKey="rdfUniqueItems"
                      stroke="#047857"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#047857' }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      name="HP Unique Line Items"
                      dataKey="hpUniqueItems"
                      stroke="#6d28d9"
                      strokeWidth={2.5}
                      strokeDasharray="4 3"
                      dot={{ r: 4, fill: '#6d28d9' }}
                      activeDot={{ r: 6 }}
                    />
                  </>
                ) : null}
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Clean Yearly RDF & HP Valuation + Unique Line Item Breakdown Table */}
        {!isDashboardEmbedded && distributionByYearData.length > 0 && (
          <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-700">
                  <th className="py-2.5 px-3 border-r border-slate-200">Year (Ranked High &rarr; Low)</th>
                  <th className="py-2.5 px-3 text-right text-emerald-800 border-r border-slate-200">RDF Total Valuation</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700 border-r border-slate-200">RDF Unique Items</th>
                  <th className="py-2.5 px-3 text-right text-violet-800 border-r border-slate-200">HP Total Valuation</th>
                  <th className="py-2.5 px-3 text-right text-violet-700 border-r border-slate-200">HP Unique Items</th>
                  <th className="py-2.5 px-3 text-right text-slate-900 border-r border-slate-200">Combined Valuation</th>
                  <th className="py-2.5 px-3 text-right text-slate-700">Total Unique Items</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {distributionByYearData.map(row => {
                  const isSelected = selectedDeliveryYear === row.year;
                  return (
                    <tr
                      key={row.year}
                      onClick={() => setSelectedDeliveryYear(prev => (prev === row.year ? 'all' : row.year))}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-indigo-50/90 font-semibold' : 'hover:bg-slate-50'
                      }`}
                      title={`Click to filter by year ${row.year}`}
                    >
                      <td className="py-2 px-3 font-bold text-slate-900 border-r border-slate-200">
                        <span className="inline-flex items-center gap-1.5">
                          {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />}
                          <span>{row.year}</span>
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 border-r border-slate-200">
                        {formatCurrency(row.rdfValue)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-800 border-r border-slate-200">
                        {formatNumber(row.rdfUniqueItems)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-violet-700 border-r border-slate-200">
                        {formatCurrency(row.hpValue)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-violet-800 border-r border-slate-200">
                        {formatNumber(row.hpUniqueItems)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 border-r border-slate-200">
                        {formatCurrency(row.totalValue)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-700">
                        {formatNumber(row.uniqueItems)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 text-white font-bold text-xs">
                  <td className="py-2.5 px-3 border-r border-slate-700">Total (Unique Across Years)</td>
                  <td className="py-2.5 px-3 text-right font-mono text-emerald-300 border-r border-slate-700">
                    {formatCurrency(rdfHpYearlyTotals.grandRdfValue)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-emerald-300 border-r border-slate-700">
                    {formatNumber(rdfHpYearlyTotals.grandRdfUniqueItems)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-violet-300 border-r border-slate-700">
                    {formatCurrency(rdfHpYearlyTotals.grandHpValue)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-violet-300 border-r border-slate-700">
                    {formatNumber(rdfHpYearlyTotals.grandHpUniqueItems)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-white border-r border-slate-700">
                    {formatCurrency(rdfHpYearlyTotals.grandTotalValue)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-sky-300">
                    {formatNumber(rdfHpYearlyTotals.grandTotalUniqueItems)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Chart 4 (Full Width): Unique Line of Items by Value */}
      {!isDashboardEmbedded && (
      <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Hash className="w-4 h-4 text-emerald-600" />
                <span>Unique Line of Item by Value (Top {uniqueItemsByValueSummary.topItems.length} of {uniqueItemsByValueSummary.totalUniqueCount} Unique Items)</span>
              </h4>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded font-mono">
                {distStatusSortOrder === 'low-to-high' ? 'Low → High' : 'High → Low'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Each bar represents one unique medical device item ranked {distStatusSortOrder === 'low-to-high' ? 'from lowest to highest' : 'from highest to lowest'} by delivered Net Value (click bar to search item in ledger)
            </p>
          </div>
        </div>

        <div className="w-full h-80">
          {uniqueItemsByValueSummary.topItems.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 font-semibold">
              No unique item data available for the selected filters.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={uniqueItemsByValueSummary.topItems}
                margin={{ top: 18, right: 24, left: 10, bottom: 58 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="shortName"
                  interval={0}
                  angle={-28}
                  textAnchor="end"
                  height={72}
                  tick={{ fill: '#334155', fontSize: 10, fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#047857', fontSize: 11 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                  label={{ value: 'Value (Million ETB)', angle: -90, position: 'insideLeft', fill: '#047857', fontSize: 10 }}
                />
                <RechartsTooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload;
                      return (
                        <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1.5 max-w-xs">
                          <div className="font-bold text-emerald-300 border-b border-slate-700 pb-1">
                            {d.materialDescr}
                          </div>
                          {d.materialCode && (
                            <div className="text-[11px] font-mono text-slate-400">Code: {d.materialCode}</div>
                          )}
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-300">Total Value:</span>
                            <span className="font-mono font-bold text-white">{formatCurrency(d.totalValue)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-300">Units / Deliveries:</span>
                            <span className="font-mono font-bold text-emerald-300">{formatNumber(d.totalUnits)} units ({d.lineRows} lines)</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Reach:</span>
                            <span className="font-mono text-slate-300">{d.regionsCount} regions &bull; {d.hubsCount} hubs &bull; {d.yearsLabel}</span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar
                  name="Unique Item Total Value (Million ETB)"
                  dataKey="valueInMillions"
                  fill="#059669"
                  radius={[6, 6, 0, 0]}
                  cursor="pointer"
                  onClick={(data: any) => {
                    const token = data?.materialCode || data?.materialDescr || '';
                    if (token) setSearchQuery(prev => (prev === token ? '' : token));
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
