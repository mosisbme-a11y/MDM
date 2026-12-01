import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Search,
  Eye,
  Download,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  FileText
} from 'lucide-react';
import { NationalSpecRecord } from '../types';
import { downloadCSV, formatNumber } from '../utils/formatters';

interface NationalSpecViewProps {
  records: NationalSpecRecord[];
  onClearRecords?: () => void;
  isAdmin?: boolean;
}

export type FacilityCategoryKey = 'TH' | 'PH&HC' | 'GH';

const FACILITY_CATEGORY_DEFS: Array<{
  key: FacilityCategoryKey;
  label: string;
  fullTitle: string;
  activeClass: string;
  badgeClass: string;
}> = [
  {
    key: 'TH',
    label: 'TH',
    fullTitle: 'Tertiary Hospital',
    activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-xs',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200'
  },
  {
    key: 'PH&HC',
    label: 'PH&HC',
    fullTitle: 'Primary Hospital & Health Center',
    activeClass: 'bg-teal-600 text-white border-teal-600 shadow-xs',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200'
  },
  {
    key: 'GH',
    label: 'GH',
    fullTitle: 'General Hospital',
    activeClass: 'bg-amber-600 text-white border-amber-600 shadow-xs',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
  }
];

const isCategorized = (rec: NationalSpecRecord): boolean => {
  const cat = String(rec.category || '').trim();
  return cat !== '' && cat.toLowerCase() !== 'uncategorized';
};

export const extractFacilityCategoryTokens = (rawCategory: string): FacilityCategoryKey[] => {
  const raw = String(rawCategory || '').trim().toUpperCase();
  if (!raw) return [];

  // Preserve compound PH&HC / PH & HC / PH/HC / PH and HC before splitting on & or /
  const prepared = raw
    .replace(/PRIMARY\s*HOSPITAL\s*(?:&|AND|\/)?\s*HEALTH\s*CENT(?:ER|RE)S?/g, '__PHHC__')
    .replace(/TERTIARY\s*HOSPITALS?/g, 'TH')
    .replace(/GENERAL\s*HOSPITALS?/g, 'GH')
    .replace(/P\.?\s*H\.?\s*(?:&|AND|\/|\+)\s*H\.?\s*C\.?/g, '__PHHC__')
    .replace(/\bPHHC\b/g, '__PHHC__')
    .replace(/\bT\.?\s*H\.?\b/g, 'TH')
    .replace(/\bG\.?\s*H\.?\b/g, 'GH');

  const tokens = prepared
    .split(/[,;/|&\n+]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const found: FacilityCategoryKey[] = [];
  if (tokens.includes('TH')) found.push('TH');
  if (tokens.includes('__PHHC__') || (tokens.includes('PH') && tokens.includes('HC'))) {
    found.push('PH&HC');
  } else if (tokens.includes('PH') || tokens.includes('HC')) {
    found.push('PH&HC');
  }
  if (tokens.includes('GH')) found.push('GH');
  return found;
};

const matchesSelectedCategory = (rawCategory: string, selectedCategory: string): boolean => {
  if (selectedCategory === 'all') return true;
  if (selectedCategory === 'TH' || selectedCategory === 'PH&HC' || selectedCategory === 'GH') {
    return extractFacilityCategoryTokens(rawCategory).includes(selectedCategory);
  }
  return String(rawCategory || '').trim() === selectedCategory;
};

const renderCategoryBadges = (rawCategory: string) => {
  const trimmed = String(rawCategory || '').trim();
  if (!trimmed) {
    return <span className="text-slate-400 italic">Uncategorized</span>;
  }

  const facilityTokens = extractFacilityCategoryTokens(trimmed);
  if (facilityTokens.length > 0) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {facilityTokens.map((tok) => {
          const def = FACILITY_CATEGORY_DEFS.find((d) => d.key === tok);
          return (
            <span
              key={tok}
              title={def?.fullTitle || tok}
              className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold border rounded-xs ${
                def?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {tok}
            </span>
          );
        })}
      </div>
    );
  }

  return (
    <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 rounded-xs">
      {trimmed}
    </span>
  );
};

export const NationalSpecView: React.FC<NationalSpecViewProps> = ({
  records = [],
  onClearRecords,
  isAdmin = false
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSpecRecord, setSelectedSpecRecord] = useState<NationalSpecRecord | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [copiedSpec, setCopiedSpec] = useState(false);

  // Show only categorized items whenever categorized rows exist in the uploaded dataset
  const baseRecords = useMemo(() => {
    const categorized = records.filter(isCategorized);
    return categorized.length > 0 ? categorized : records;
  }, [records]);

  const facilityCounts = useMemo(() => {
    const counts: Record<FacilityCategoryKey, number> = {
      TH: 0,
      'PH&HC': 0,
      GH: 0
    };
    baseRecords.forEach((r) => {
      const tokens = extractFacilityCategoryTokens(r.category || '');
      tokens.forEach((t) => {
        counts[t] += 1;
      });
    });
    return counts;
  }, [baseRecords]);

  // Any additional category strings beyond TH / PH&HC / GH (if uploaded)
  const extraCategories = useMemo(() => {
    const set = new Set<string>();
    baseRecords.forEach((r) => {
      const cat = String(r.category || '').trim();
      if (!cat) return;
      if (extractFacilityCategoryTokens(cat).length === 0) {
        set.add(cat);
      }
    });
    return Array.from(set).sort();
  }, [baseRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return baseRecords.filter((r) => {
      const cat = String(r.category || '').trim();
      const matchesCat = matchesSelectedCategory(cat, selectedCategory);
      const matchesSearch =
        !q ||
        String(r.sn || '').toLowerCase().includes(q) ||
        r.itemName.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [baseRecords, searchQuery, selectedCategory]);

  const selectedIndex = useMemo(() => {
    if (!selectedSpecRecord) return -1;
    return filteredRecords.findIndex((r) => r.id === selectedSpecRecord.id);
  }, [filteredRecords, selectedSpecRecord]);

  // Keyboard navigation inside Full Spec Modal (Left / Right / Escape)
  useEffect(() => {
    if (!selectedSpecRecord) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSpecRecord(null);
      } else if (e.key === 'ArrowLeft' && selectedIndex > 0) {
        setSelectedSpecRecord(filteredRecords[selectedIndex - 1]);
      } else if (e.key === 'ArrowRight' && selectedIndex >= 0 && selectedIndex < filteredRecords.length - 1) {
        setSelectedSpecRecord(filteredRecords[selectedIndex + 1]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSpecRecord, selectedIndex, filteredRecords]);

  const handleExportCSV = () => {
    const rows = filteredRecords.map((r) => {
      const obj: Record<string, any> = {
        'S/N': r.sn,
        'Item Name': r.itemName,
        'Category': r.category || 'Uncategorized'
      };
      (r.specFields || []).forEach((f) => {
        obj[f.label] = f.value;
      });
      return obj;
    });
    downloadCSV(`EPSS_National_Spec_${selectedCategory}_${new Date().toISOString().split('T')[0]}.csv`, rows);
  };

  const handleCopyFullSpec = () => {
    if (!selectedSpecRecord) return;
    const lines: string[] = [
      `S/N: ${selectedSpecRecord.sn}`,
      `Item Name: ${selectedSpecRecord.itemName}`,
      `Category: ${selectedSpecRecord.category || 'Uncategorized'}`,
      ''
    ];
    if (selectedSpecRecord.specFields && selectedSpecRecord.specFields.length > 0) {
      selectedSpecRecord.specFields.forEach((f) => {
        lines.push(`${f.label}:\n${f.value}\n`);
      });
    } else if (selectedSpecRecord.fullSpecification) {
      lines.push(selectedSpecRecord.fullSpecification);
    }
    try {
      navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSpec(true);
      setTimeout(() => setCopiedSpec(false), 2000);
    } catch {}
  };

  return (
    <div className="space-y-4">
      {/* Clean Header Bar (Upload lives inside Data Upload Center) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 bg-linear-to-br from-[#059669] to-[#0d9488] text-white rounded-xl shadow-xs flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              National Spec — Medical Equipment Item List
            </h2>
            <p className="text-xs text-slate-500">
              {formatNumber(baseRecords.length)} categorized items across TH, PH&amp;HC &amp; GH. Click any item one by one to view its full specifications.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {baseRecords.length > 0 && (
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-4 py-2 rounded-lg bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}

          {isAdmin && records.length > 0 && onClearRecords && (
            confirmClearAll ? (
              <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-lg px-2.5 py-1">
                <span className="text-[11px] font-bold text-rose-800">Clear all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearRecords();
                    setConfirmClearAll(false);
                    setSelectedSpecRecord(null);
                  }}
                  className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="p-2 rounded-lg bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-600 transition cursor-pointer"
                title="Clear National Spec records"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          )}
        </div>
      </div>

      {/* Category Switcher (TH, PH&HC, GH) + Search Bar */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Primary Facility Category Tabs: All | TH | PH&HC | GH */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center gap-2 ${
                selectedCategory === 'all'
                  ? 'bg-[#0b132b] text-white border-[#0b132b] shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>All Categories</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                  selectedCategory === 'all' ? 'bg-white/20 text-white' : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                {formatNumber(baseRecords.length)}
              </span>
            </button>

            {FACILITY_CATEGORY_DEFS.map((catDef) => {
              const isActive = selectedCategory === catDef.key;
              const count = facilityCounts[catDef.key];
              return (
                <button
                  key={catDef.key}
                  type="button"
                  title={catDef.fullTitle}
                  onClick={() => setSelectedCategory(catDef.key)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center gap-2 ${
                    isActive
                      ? catDef.activeClass
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{catDef.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-700 border border-slate-200'
                    }`}
                  >
                    {formatNumber(count)}
                  </span>
                </button>
              );
            })}

            {extraCategories.length > 0 && (
              <select
                value={extraCategories.includes(selectedCategory) ? selectedCategory : ''}
                onChange={(e) => setSelectedCategory(e.target.value || 'all')}
                className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-emerald-600"
              >
                <option value="">Other Categories ({extraCategories.length})</option>
                {extraCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Search Input */}
          <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by S/N, Item Name, or Category (TH, PH&HC, GH)..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-hidden focus:border-emerald-600 focus:bg-white"
              />
            </div>

            {(searchQuery || selectedCategory !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Square Item List Table: S/N | Item Name | Category | Action */}
      <div className="bg-white border border-slate-300 rounded-none shadow-sm overflow-hidden">
        <div className="overflow-x-auto max-h-[680px]">
          <table className="w-full text-left border-collapse text-xs text-slate-800">
            <thead className="bg-[#0b132b] text-slate-100 font-bold uppercase text-[11px] tracking-wider sticky top-0 z-10 select-none border-b border-slate-800">
              <tr>
                <th className="py-3 px-4 border-r border-slate-700 w-20 text-center font-mono">
                  S/N
                </th>
                <th className="py-3 px-4 border-r border-slate-700 min-w-[280px]">
                  Item Name
                </th>
                <th className="py-3 px-4 border-r border-slate-700 min-w-[180px]">
                  Category
                </th>
                <th className="py-3 px-4 w-44 text-center">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-16 px-4 text-center text-slate-500">
                    <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm font-bold text-slate-700">
                      {records.length === 0
                        ? 'No National Spec Data Uploaded Yet'
                        : selectedCategory !== 'all'
                        ? `No Items Found Under Category "${selectedCategory}"`
                        : 'No Items Match Your Search'}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {records.length === 0
                        ? 'Open Settings → Data Upload Center → National Spec Upload to import your National Spec item list (TH, PH&HC, GH).'
                        : 'Try selecting another category tab (TH, PH&HC, GH) or clearing your search.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec, idx) => (
                  <tr
                    key={rec.id || idx}
                    onClick={() => setSelectedSpecRecord(rec)}
                    className={`cursor-pointer transition-colors ${
                      selectedSpecRecord?.id === rec.id
                        ? 'bg-emerald-50'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 border-r border-slate-200 text-center font-mono font-bold text-slate-700 tabular-nums">
                      {rec.sn || idx + 1}
                    </td>
                    <td className="py-2.5 px-4 border-r border-slate-200 font-bold text-slate-900">
                      {rec.itemName}
                    </td>
                    <td className="py-2.5 px-4 border-r border-slate-200">
                      {renderCategoryBadges(rec.category)}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSpecRecord(rec);
                        }}
                        className="px-3 py-1.5 rounded-none bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Full Spec</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Full Specification Detail Modal when clicking an item one by one */}
      {selectedSpecRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedSpecRecord(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-[#0b132b] px-6 py-4 text-white flex items-start justify-between gap-4 border-b border-slate-800">
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2.5 bg-emerald-500/20 border border-emerald-500/30 rounded-xl text-emerald-400 shrink-0 mt-0.5">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-emerald-300 font-semibold">
                    <span>S/N #{selectedSpecRecord.sn}</span>
                    {selectedSpecRecord.category && (
                      <>
                        <span>&bull;</span>
                        <span className="px-2 py-0.5 rounded bg-white/10 text-white border border-white/20">
                          Category: {selectedSpecRecord.category}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-white mt-1 leading-snug">
                    {selectedSpecRecord.itemName}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSpecRecord(null)}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Specification Body */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
              {selectedSpecRecord.specFields && selectedSpecRecord.specFields.length > 0 ? (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {selectedSpecRecord.specFields.map((field, fIdx) => (
                    <div key={fIdx} className="bg-white p-4 space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                        {field.label}
                      </div>
                      <div className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                        {field.value}
                      </div>
                    </div>
                  ))}
                </div>
              ) : selectedSpecRecord.fullSpecification ? (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-slate-800 whitespace-pre-line leading-relaxed">
                  {selectedSpecRecord.fullSpecification}
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center text-slate-500">
                  No additional specification columns were included for this item in the uploaded file.
                </div>
              )}

              {selectedSpecRecord.sourceFile && (
                <div className="text-[11px] text-slate-400 font-mono">
                  Source file: {selectedSpecRecord.sourceFile}
                </div>
              )}
            </div>

            {/* Modal Footer: One-by-One Navigation & Copy */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedIndex <= 0}
                  onClick={() => selectedIndex > 0 && setSelectedSpecRecord(filteredRecords[selectedIndex - 1])}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition ${
                    selectedIndex > 0
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer'
                      : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums px-1">
                  {selectedIndex + 1} / {filteredRecords.length}
                </span>
                <button
                  type="button"
                  disabled={selectedIndex < 0 || selectedIndex >= filteredRecords.length - 1}
                  onClick={() =>
                    selectedIndex >= 0 &&
                    selectedIndex < filteredRecords.length - 1 &&
                    setSelectedSpecRecord(filteredRecords[selectedIndex + 1])
                  }
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition ${
                    selectedIndex >= 0 && selectedIndex < filteredRecords.length - 1
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer'
                      : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyFullSpec}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedSpec ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSpec ? 'Copied' : 'Copy Spec'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSpecRecord(null)}
                  className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
