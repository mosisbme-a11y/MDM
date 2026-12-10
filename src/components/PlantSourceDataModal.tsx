import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Download,
  Search,
  Building2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  AlertCircle
} from 'lucide-react';
import { MultipleStockRecord } from '../types';
import { formatCurrency, formatNumber, downloadCSV } from '../utils/formatters';

export interface PlantBreakdownMetrics {
  name: string;
  displayName: string;
  valuation: number;
  units: number;
  lineItems: number;
  unrestrictedValuation?: number;
  inTransitValuation?: number;
  qcValuation?: number;
  uniqueMaterials?: number;
  rdfValuation: number;
  rdfUnits: number;
  rdfLineItems: number;
  hpValuation: number;
  hpUnits: number;
  hpLineItems: number;
  items: MultipleStockRecord[];
}

export interface PlantSourceDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedPlantName: string;
  allPlants?: PlantBreakdownMetrics[];
  onSelectPlantName?: (plantName: string) => void;
}

type SortField =
  | 'material'
  | 'materialDescription'
  | 'plant'
  | 'unrestrictedValuation'
  | 'inTransitValuation'
  | 'qcValuation'
  | 'totalValuation'
  | 'totalUnits';

export const PlantSourceDataModal: React.FC<PlantSourceDataModalProps> = ({
  isOpen,
  onClose,
  selectedPlantName,
  allPlants = [],
  onSelectPlantName
}) => {
  const [viewMode, setViewMode] = useState<'plants' | 'items'>(
    selectedPlantName === 'ALL' ? 'plants' : 'items'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('totalValuation');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setViewMode(selectedPlantName === 'ALL' ? 'plants' : 'items');
      setSearchQuery('');
    }
  }, [isOpen, selectedPlantName]);

  const activePlant = useMemo(() => {
    if (!selectedPlantName || selectedPlantName === 'ALL') return null;
    return allPlants.find((p) => p.name === selectedPlantName) || null;
  }, [allPlants, selectedPlantName]);

  const isAllPlantsView = !activePlant;

  const displayedPlants = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = q
      ? allPlants.filter((p) =>
          (p.displayName || p.name).toLowerCase().includes(q)
        )
      : allPlants;

    return [...list].sort((a, b) => (b.valuation || 0) - (a.valuation || 0));
  }, [allPlants, searchQuery]);

  const rawRecords = useMemo(() => {
    if (activePlant) {
      return activePlant.items || [];
    }
    return allPlants.flatMap((p) => p.items || []);
  }, [activePlant, allPlants]);

  const summaryMetrics = useMemo(() => {
    const sourceList = activePlant ? [activePlant] : allPlants;
    let totalValuation = 0;
    let rdfValuation = 0;
    let hpValuation = 0;
    let unrestrictedValuation = 0;
    let inTransitValuation = 0;
    let qcValuation = 0;
    const materialSet = new Set<string>();

    sourceList.forEach((p) => {
      totalValuation += p.valuation || 0;
      rdfValuation += p.rdfValuation || 0;
      hpValuation += p.hpValuation || 0;
      unrestrictedValuation += p.unrestrictedValuation || 0;
      inTransitValuation += p.inTransitValuation || 0;
      qcValuation += p.qcValuation || 0;
      (p.items || []).forEach((item) => {
        const k = (item.material || '').trim().toUpperCase() || (item.materialDescription || '').trim().toUpperCase() || item.id;
        materialSet.add(k);
      });
    });

    return {
      plantCount: sourceList.length,
      totalValuation,
      rdfValuation,
      hpValuation,
      unrestrictedValuation,
      inTransitValuation,
      qcValuation,
      uniqueMaterials: activePlant?.uniqueMaterials ?? materialSet.size
    };
  }, [activePlant, allPlants]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = q
      ? rawRecords.filter((item) => {
          return (
            (item.material || '').toLowerCase().includes(q) ||
            (item.materialDescription || '').toLowerCase().includes(q) ||
            (item.plant || '').toLowerCase().includes(q)
          );
        })
      : rawRecords;

    return [...list].sort((a, b) => {
      let valA: string | number = 0;
      let valB: string | number = 0;

      if (sortField === 'totalValuation') {
        valA =
          (a.currentValueOfUnrestrictedStock || 0) +
          (a.valueOfBlockedStock || 0) +
          (a.valueOfStockInQualityInspection || 0);
        valB =
          (b.currentValueOfUnrestrictedStock || 0) +
          (b.valueOfBlockedStock || 0) +
          (b.valueOfStockInQualityInspection || 0);
      } else if (sortField === 'unrestrictedValuation') {
        valA = a.currentValueOfUnrestrictedStock || 0;
        valB = b.currentValueOfUnrestrictedStock || 0;
      } else if (sortField === 'inTransitValuation') {
        valA = a.valueOfBlockedStock || 0;
        valB = b.valueOfBlockedStock || 0;
      } else if (sortField === 'qcValuation') {
        valA = a.valueOfStockInQualityInspection || 0;
        valB = b.valueOfStockInQualityInspection || 0;
      } else if (sortField === 'totalUnits') {
        valA =
          (a.unrestrictedStock || 0) +
          (a.blockedStock || 0) +
          (a.stockInQualityInspection || 0);
        valB =
          (b.unrestrictedStock || 0) +
          (b.blockedStock || 0) +
          (b.stockInQualityInspection || 0);
      } else if (sortField === 'material') {
        valA = a.material || '';
        valB = b.material || '';
      } else if (sortField === 'plant') {
        valA = a.plant || '';
        valB = b.plant || '';
      } else {
        valA = a.materialDescription || '';
        valB = b.materialDescription || '';
      }

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortAsc ? Number(valA) - Number(valB) : Number(valB) - Number(valA);
    });
  }, [rawRecords, searchQuery, sortField, sortAsc]);

  const filteredStats = useMemo(() => {
    let totalValuation = 0;
    let totalUnits = 0;
    const materialSet = new Set<string>();

    filteredRecords.forEach((item) => {
      totalValuation +=
        (item.currentValueOfUnrestrictedStock || 0) +
        (item.valueOfBlockedStock || 0) +
        (item.valueOfStockInQualityInspection || 0);
      totalUnits +=
        (item.unrestrictedStock || 0) +
        (item.blockedStock || 0) +
        (item.stockInQualityInspection || 0);
      materialSet.add(item.material || item.materialDescription || item.id);
    });

    return {
      count: filteredRecords.length,
      totalValuation,
      totalUnits,
      uniqueMaterials: materialSet.size
    };
  }, [filteredRecords]);

  if (!isOpen) return null;

  const handleToggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const handleExportCSV = () => {
    const dateStr = new Date().toISOString().split('T')[0];

    if (isAllPlantsView && viewMode === 'plants') {
      const plantRows = displayedPlants.map((p, idx) => ({
        '#': idx + 1,
        'Plant Hub': p.displayName || p.name,
        'RDF Total Value (ETB)': p.rdfValuation || 0,
        'HP Total Value (ETB)': p.hpValuation || 0,
        'Unrestricted (ETB)': p.unrestrictedValuation || 0,
        'In Transit (ETB)': p.inTransitValuation || 0,
        'In QC (ETB)': p.qcValuation || 0,
        'Total Value (ETB)': p.valuation || 0,
        'Unique Line of Items': p.uniqueMaterials || 0
      }));
      downloadCSV(`Stock_Analysis_Per_Plant_${dateStr}.csv`, plantRows);
      return;
    }

    const csvData = filteredRecords.map((item, idx) => {
      const unresVal = item.currentValueOfUnrestrictedStock || 0;
      const transitVal = item.valueOfBlockedStock || 0;
      const qcVal = item.valueOfStockInQualityInspection || 0;
      const totalUnits =
        (item.unrestrictedStock || 0) +
        (item.blockedStock || 0) +
        (item.stockInQualityInspection || 0);

      return {
        '#': idx + 1,
        'Plant Hub': item.plant || 'Central HO',
        'Material': item.material || '',
        'Description': item.materialDescription || '',
        'Unrestricted (ETB)': unresVal,
        'In Transit (ETB)': transitVal,
        'In QC (ETB)': qcVal,
        'Total Value (ETB)': unresVal + transitVal + qcVal,
        'Units': totalUnits
      };
    });

    const scopeLabel = activePlant
      ? activePlant.name.replace(/[^a-zA-Z0-9_-]/g, '_')
      : 'All_Plants';
    downloadCSV(`Stock_Analysis_${scopeLabel}_${dateStr}.csv`, csvData);
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortAsc ? (
      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
    ) : (
      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
    );
  };

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-5 border-b border-indigo-900/60 shrink-0">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 rounded-2xl bg-indigo-600/40 border border-indigo-400/30 text-indigo-300 shrink-0">
                <Building2 className="w-6 h-6 text-indigo-300" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-base sm:text-lg font-black uppercase tracking-wide text-white">
                    Stock Analysis per Plant:{' '}
                    <span className="text-indigo-300">
                      {activePlant ? activePlant.displayName || activePlant.name : `All Plants (${allPlants.length})`}
                    </span>
                  </h3>
                  {allPlants.length > 0 && onSelectPlantName && (
                    <select
                      value={activePlant ? activePlant.name : 'ALL'}
                      onChange={(e) => onSelectPlantName(e.target.value)}
                      className="bg-indigo-950/90 text-white text-xs font-bold px-2.5 py-1 rounded-lg border border-indigo-400/40 focus:outline-none cursor-pointer"
                      title="Switch Displayed Plant"
                    >
                      <option value="ALL" className="bg-slate-900 text-white">
                        All Plants ({allPlants.length} Hubs)
                      </option>
                      {allPlants.map((p) => (
                        <option key={p.name} value={p.name} className="bg-slate-900 text-white">
                          {p.displayName || p.name} ({p.uniqueMaterials || 0} SKUs)
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-start lg:self-center">
              <button
                type="button"
                onClick={handleExportCSV}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-md active:scale-95"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Exact Displayed Chart Metrics Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-4 pt-4 border-t border-indigo-800/60 text-xs">
            <div className="bg-white/5 border border-white/10 rounded-xl p-2.5">
              <span className="text-[10px] text-indigo-300 uppercase tracking-wider font-bold block">
                Total Value (ETB)
              </span>
              <span className="text-sm sm:text-base font-black font-mono text-white mt-0.5 block truncate">
                {formatCurrency(summaryMetrics.totalValuation)}
              </span>
            </div>

            <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-2.5">
              <span className="text-[10px] text-emerald-300 uppercase tracking-wider font-bold block">
                RDF Total Value (ETB)
              </span>
              <span className="text-sm sm:text-base font-black font-mono text-emerald-200 mt-0.5 block truncate">
                {formatCurrency(summaryMetrics.rdfValuation)}
              </span>
            </div>

            <div className="bg-violet-950/40 border border-violet-500/30 rounded-xl p-2.5">
              <span className="text-[10px] text-violet-300 uppercase tracking-wider font-bold block">
                HP Total Value (ETB)
              </span>
              <span className="text-sm sm:text-base font-black font-mono text-violet-200 mt-0.5 block truncate">
                {formatCurrency(summaryMetrics.hpValuation)}
              </span>
            </div>

            <div className="bg-amber-950/40 border border-amber-500/30 rounded-xl p-2.5">
              <span className="text-[10px] text-amber-300 uppercase tracking-wider font-bold block">
                Unrestricted (ETB)
              </span>
              <span className="text-sm sm:text-base font-black font-mono text-amber-200 mt-0.5 block truncate">
                {formatCurrency(summaryMetrics.unrestrictedValuation)}
              </span>
            </div>

            <div className="bg-sky-950/40 border border-sky-500/30 rounded-xl p-2.5">
              <span className="text-[10px] text-sky-300 uppercase tracking-wider font-bold block">
                Unique Line of Items
              </span>
              <span className="text-sm sm:text-base font-black font-mono text-sky-200 mt-0.5 block truncate">
                {formatNumber(summaryMetrics.uniqueMaterials)} Items
              </span>
            </div>
          </div>
        </div>

        {/* View Mode & Search Bar */}
        <div className="bg-slate-50 border-b border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
            <button
              type="button"
              onClick={() => {
                if (activePlant && onSelectPlantName) {
                  onSelectPlantName('ALL');
                }
                setViewMode('plants');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                viewMode === 'plants' && isAllPlantsView
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Plant Summary ({allPlants.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('items')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                viewMode === 'items'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Source Items ({rawRecords.length})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={
                viewMode === 'plants' && isAllPlantsView
                  ? 'Filter plant hubs...'
                  : 'Search material, description, plant...'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full text-xs pl-8 pr-8 py-1.5 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Table Content */}
        <div className="flex-1 overflow-y-auto p-4 min-h-[320px]">
          {isAllPlantsView && viewMode === 'plants' ? (
            displayedPlants.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center text-center p-6 bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
                <AlertCircle className="w-8 h-8 text-slate-400 mb-2" />
                <p className="text-sm font-bold text-slate-700">No matching plant hubs</p>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 select-none">
                      <th className="py-3 px-3 w-10 text-center border-r border-slate-200">#</th>
                      <th className="py-3 px-3 border-r border-slate-200">Plant Hub</th>
                      <th className="py-3 px-3 text-right border-r border-slate-200 text-emerald-800">
                        RDF Total Value (ETB)
                      </th>
                      <th className="py-3 px-3 text-right border-r border-slate-200 text-violet-800">
                        HP Total Value (ETB)
                      </th>
                      <th className="py-3 px-3 text-right border-r border-slate-200 text-indigo-900">
                        Total Value (ETB)
                      </th>
                      <th className="py-3 px-3 text-right text-sky-800">Unique Line of Items</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {displayedPlants.map((p, idx) => (
                      <tr
                        key={p.name}
                        onClick={() => {
                          onSelectPlantName?.(p.name);
                          setViewMode('items');
                        }}
                        className="hover:bg-indigo-50/60 transition cursor-pointer"
                      >
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px] border-r border-slate-200">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-indigo-700 border-r border-slate-200">
                          {p.displayName || p.name}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-700 border-r border-slate-200">
                          {formatCurrency(p.rdfValuation || 0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-violet-700 border-r border-slate-200">
                          {formatCurrency(p.hpValuation || 0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900 border-r border-slate-200">
                          {formatCurrency(p.valuation || 0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-sky-700">
                          {formatNumber(p.uniqueMaterials || 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : filteredRecords.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center p-6 bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
              <AlertCircle className="w-8 h-8 text-slate-400 mb-2" />
              <p className="text-sm font-bold text-slate-700">No matching source records</p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 select-none">
                    <th className="py-3 px-3 w-10 text-center border-r border-slate-200">#</th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-slate-200/70 transition border-r border-slate-200"
                      onClick={() => handleToggleSort('material')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Material</span>
                        {renderSortIcon('material')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-slate-200/70 transition border-r border-slate-200"
                      onClick={() => handleToggleSort('materialDescription')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Description</span>
                        {renderSortIcon('materialDescription')}
                      </div>
                    </th>
                    {isAllPlantsView && (
                      <th
                        className="py-3 px-3 cursor-pointer hover:bg-slate-200/70 transition border-r border-slate-200"
                        onClick={() => handleToggleSort('plant')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Plant</span>
                          {renderSortIcon('plant')}
                        </div>
                      </th>
                    )}
                    <th
                      className="py-3 px-3 text-right cursor-pointer hover:bg-slate-200/70 transition border-r border-slate-200 text-emerald-800"
                      onClick={() => handleToggleSort('unrestrictedValuation')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Unrestricted (ETB)</span>
                        {renderSortIcon('unrestrictedValuation')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 text-right cursor-pointer hover:bg-slate-200/70 transition border-r border-slate-200 text-amber-800"
                      onClick={() => handleToggleSort('inTransitValuation')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>In Transit (ETB)</span>
                        {renderSortIcon('inTransitValuation')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 text-right cursor-pointer hover:bg-slate-200/70 transition border-r border-slate-200 text-rose-800"
                      onClick={() => handleToggleSort('qcValuation')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>In QC (ETB)</span>
                        {renderSortIcon('qcValuation')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 text-right cursor-pointer hover:bg-slate-200/70 transition border-r border-slate-200 text-indigo-900"
                      onClick={() => handleToggleSort('totalValuation')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Total Value (ETB)</span>
                        {renderSortIcon('totalValuation')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 text-right cursor-pointer hover:bg-slate-200/70 transition"
                      onClick={() => handleToggleSort('totalUnits')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Units</span>
                        {renderSortIcon('totalUnits')}
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {filteredRecords.map((item, idx) => {
                    const unresVal = item.currentValueOfUnrestrictedStock || 0;
                    const transitVal = item.valueOfBlockedStock || 0;
                    const qcVal = item.valueOfStockInQualityInspection || 0;
                    const totalVal = unresVal + transitVal + qcVal;
                    const totalQty =
                      (item.unrestrictedStock || 0) +
                      (item.blockedStock || 0) +
                      (item.stockInQualityInspection || 0);

                    return (
                      <tr key={item.id || idx} className="hover:bg-indigo-50/40 transition">
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px] border-r border-slate-200">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-indigo-700 whitespace-nowrap border-r border-slate-200">
                          {item.material || 'N/A'}
                        </td>
                        <td
                          className="py-2.5 px-3 font-medium text-slate-900 max-w-xs truncate border-r border-slate-200"
                          title={item.materialDescription}
                        >
                          {item.materialDescription || 'Unnamed Material'}
                        </td>
                        {isAllPlantsView && (
                          <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap border-r border-slate-200">
                            {item.plant || 'Central HO'}
                          </td>
                        )}
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-700 whitespace-nowrap border-r border-slate-200">
                          {formatCurrency(unresVal)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-amber-700 whitespace-nowrap border-r border-slate-200">
                          {formatCurrency(transitVal)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-rose-700 whitespace-nowrap border-r border-slate-200">
                          {formatCurrency(qcVal)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-indigo-700 whitespace-nowrap border-r border-slate-200">
                          {formatCurrency(totalVal)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                          {formatNumber(totalQty)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Bottom Footer */}
        <div className="bg-slate-100 border-t border-slate-200 p-3.5 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-3 text-slate-600">
            {isAllPlantsView && viewMode === 'plants' ? (
              <>
                <span>
                  Displayed Hubs: <strong className="text-slate-900">{displayedPlants.length}</strong>
                </span>
                <span className="text-slate-300">•</span>
                <span>
                  Unique Materials: <strong className="font-mono text-sky-700">{formatNumber(summaryMetrics.uniqueMaterials)}</strong>
                </span>
                <span className="text-slate-300">•</span>
                <span>
                  Total Value: <strong className="font-mono text-emerald-700">{formatCurrency(summaryMetrics.totalValuation)}</strong>
                </span>
              </>
            ) : (
              <>
                <span>
                  Showing <strong className="text-slate-900">{filteredStats.count}</strong> of{' '}
                  <strong>{rawRecords.length}</strong> items
                </span>
                <span className="text-slate-300">•</span>
                <span>
                  Unique Materials: <strong className="font-mono text-sky-700">{formatNumber(filteredStats.uniqueMaterials)}</strong>
                </span>
                <span className="text-slate-300">•</span>
                <span>
                  Total Value: <strong className="font-mono text-emerald-700">{formatCurrency(filteredStats.totalValuation)}</strong>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlantSourceDataModal;
