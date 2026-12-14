import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Landmark,
  FileSpreadsheet,
  FileText,
  Package,
  Coins,
  Building2,
  Search,
  X,
  Columns,
  ChevronDown,
  Download,
  Upload,
  Plus,
  Edit3,
  Trash2
} from 'lucide-react';
import { MohMdRecord } from '../types';
import { formatNumber, downloadCSV } from '../utils/formatters';

interface MohMdViewProps {
  records?: MohMdRecord[];
  onClearData?: () => void;
  onAddRecord?: (record: MohMdRecord) => void;
  onUpdateRecord?: (record: MohMdRecord) => void;
  onDeleteRecord?: (id: string) => void;
  onNavigateToUploadCenter?: () => void;
  isAdmin?: boolean;
}

const formatPrice = (val: number) => {
  const num = Number(val) || 0;
  return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const MohMdView: React.FC<MohMdViewProps> = ({
  records = [],
  onClearData,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onNavigateToUploadCenter,
  isAdmin = false
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [bidderFilter, setBidderFilter] = useState('all');
  const [budgetFilter, setBudgetFilter] = useState('all');
  const [currencyFilter, setCurrencyFilter] = useState('all');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MohMdRecord | null>(null);
  const [formState, setFormState] = useState({
    sn: '' as string | number,
    po: '',
    itemDescription: '',
    unit: 'PCS',
    unitFobPrice: 0,
    quantity: 1,
    totalPrice: 0,
    currency: 'USD',
    bidder: '',
    budgetSource: '',
    currentStatus: 'Active',
    year: new Date().getFullYear().toString()
  });

  const [isColumnDropdownOpen, setIsColumnDropdownOpen] = useState(false);
  const columnDropdownRef = useRef<HTMLDivElement>(null);
  const [visibleColumns, setVisibleColumns] = useState({
    sn: true,
    po: true,
    itemDescription: true,
    unit: true,
    unitFobPrice: true,
    quantity: true,
    totalPrice: true,
    currency: true,
    bidder: true,
    budgetSource: true,
    currentStatus: true,
    year: true
  });

  const visibleColumnCount = useMemo(
    () => Object.values(visibleColumns).filter(Boolean).length,
    [visibleColumns]
  );

  const toggleAllColumns = (show: boolean) => {
    setVisibleColumns({
      sn: show,
      po: show,
      itemDescription: show,
      unit: show,
      unitFobPrice: show,
      quantity: show,
      totalPrice: show,
      currency: show,
      bidder: show,
      budgetSource: show,
      currentStatus: show,
      year: show
    });
  };

  const uniqueStatuses = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => r.currentStatus && s.add(r.currentStatus));
    return Array.from(s).sort();
  }, [records]);

  const uniqueYears = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => r.year && s.add(String(r.year)));
    return Array.from(s).sort().reverse();
  }, [records]);

  const uniqueBidders = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => r.bidder && s.add(r.bidder));
    return Array.from(s).sort();
  }, [records]);

  const uniqueBudgetSources = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => r.budgetSource && s.add(r.budgetSource));
    return Array.from(s).sort();
  }, [records]);

  const uniqueCurrencies = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => r.currency && s.add(r.currency));
    return Array.from(s).sort();
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return records.filter(r => {
      const matchesSearch =
        !q ||
        String(r.sn ?? '').toLowerCase().includes(q) ||
        (r.po || '').toLowerCase().includes(q) ||
        (r.itemDescription || '').toLowerCase().includes(q) ||
        (r.bidder || '').toLowerCase().includes(q) ||
        (r.budgetSource || '').toLowerCase().includes(q) ||
        (r.currency || '').toLowerCase().includes(q) ||
        (r.currentStatus || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || r.currentStatus === statusFilter;
      const matchesYear = yearFilter === 'all' || String(r.year) === yearFilter;
      const matchesBidder = bidderFilter === 'all' || r.bidder === bidderFilter;
      const matchesBudget = budgetFilter === 'all' || r.budgetSource === budgetFilter;
      const matchesCurrency = currencyFilter === 'all' || r.currency === currencyFilter;
      return matchesSearch && matchesStatus && matchesYear && matchesBidder && matchesBudget && matchesCurrency;
    });
  }, [records, searchQuery, statusFilter, yearFilter, bidderFilter, budgetFilter, currencyFilter]);

  const totalQuantity = useMemo(
    () => filteredRecords.reduce((s, r) => s + (Number(r.quantity) || 0), 0),
    [filteredRecords]
  );

  const currencyTotals = useMemo(() => {
    const map: Record<string, number> = {};
    filteredRecords.forEach(r => {
      const cur = (r.currency || 'USD').toUpperCase();
      map[cur] = (map[cur] || 0) + (Number(r.totalPrice) || 0);
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [filteredRecords]);

  const totalCombinedPrice = useMemo(
    () => filteredRecords.reduce((s, r) => s + (Number(r.totalPrice) || 0), 0),
    [filteredRecords]
  );

  const uniquePOsCount = useMemo(
    () => new Set(filteredRecords.map(r => r.po).filter(Boolean)).size,
    [filteredRecords]
  );

  const downloadTemplate = () => {
    const templateData = [
      {
        'S/N': 1,
        'PO': 'PO-450012900',
        'Item Description': 'Digital X-Ray System',
        'Unit': 'SET',
        'Unit FOB Price': 45000,
        'Quantity': 4,
        'Total Price': 180000,
        'Currency': 'USD',
        'Bidder': 'Siemens Healthineers',
        'Budget Source': 'MOH Treasury',
        'Current Status': 'Active',
        'Year': new Date().getFullYear().toString()
      }
    ];
    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MOH_MD_Template');
    XLSX.writeFile(wb, 'MOH_MD_12_Columns_Template.xlsx');
  };

  const exportToExcel = () => {
    const rows = filteredRecords.map((r, i) => ({
      'S/N': r.sn ?? i + 1,
      'PO': r.po,
      'Item Description': r.itemDescription,
      'Unit': r.unit,
      'Unit FOB Price': r.unitFobPrice,
      'Quantity': r.quantity,
      'Total Price': r.totalPrice,
      'Currency': r.currency,
      'Bidder': r.bidder,
      'Budget Source': r.budgetSource,
      'Current Status': r.currentStatus,
      'Year': r.year
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MOH_MD');
    XLSX.writeFile(wb, `MOH_MD_Records_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const exportToCSV = () => {
    const rows = filteredRecords.map((r, i) => ({
      'S/N': r.sn ?? i + 1,
      'PO': r.po,
      'Item Description': r.itemDescription,
      'Unit': r.unit,
      'Unit FOB Price': r.unitFobPrice,
      'Quantity': r.quantity,
      'Total Price': r.totalPrice,
      'Currency': r.currency,
      'Bidder': r.bidder,
      'Budget Source': r.budgetSource,
      'Current Status': r.currentStatus,
      'Year': r.year
    }));
    downloadCSV(`MOH_MD_Records_${new Date().toISOString().split('T')[0]}.csv`, rows);
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-6 animate-in fade-in duration-200">
      {/* Header Action Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs">
            <Landmark className="w-5 h-5" />
          </span>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              MOH MD — Procurement &amp; Purchase Orders
            </h3>
            <p className="text-xs text-slate-500">
              Ministry of Health medical devices procurement (PO, Unit FOB Price, Currency, Bidder &amp; Budget Source)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isAdmin && onNavigateToUploadCenter && (
            <button
              type="button"
              onClick={onNavigateToUploadCenter}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition flex items-center gap-1.5 cursor-pointer"
              title="Upload MOH MD spreadsheet in Data Upload Center"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Data Upload Center</span>
            </button>
          )}
          <button
            type="button"
            onClick={downloadTemplate}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 transition flex items-center gap-1.5 cursor-pointer"
            title="Download standard 12-column Excel template"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Template (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={exportToExcel}
            disabled={filteredRecords.length === 0}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-40 transition flex items-center gap-1.5 cursor-pointer"
            title="Export filtered records to Excel"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={exportToCSV}
            disabled={filteredRecords.length === 0}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-40 transition flex items-center gap-1.5 cursor-pointer"
            title="Export filtered records to CSV"
          >
            <Download className="w-3.5 h-3.5 text-cyan-600" />
            <span>Export CSV</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingRecord(null);
                setFormState({
                  sn: records.length + 1,
                  po: '',
                  itemDescription: '',
                  unit: 'PCS',
                  unitFobPrice: 0,
                  quantity: 1,
                  totalPrice: 0,
                  currency: 'USD',
                  bidder: '',
                  budgetSource: '',
                  currentStatus: 'Active',
                  year: new Date().getFullYear().toString()
                });
                setIsAddModalOpen(true);
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Record</span>
            </button>
          )}
          {isAdmin && records.length > 0 && onClearData && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Are you sure you want to clear all MOH MD records?')) {
                  onClearData();
                }
              }}
              className="px-2.5 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition flex items-center gap-1 cursor-pointer"
              title="Clear dataset"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-bold uppercase tracking-wider">Total MOH MD Items</span>
            <span className="p-1.5 bg-indigo-50 rounded-lg text-indigo-600">
              <FileText className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900">{filteredRecords.length}</div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <span className="font-semibold text-indigo-700">{uniquePOsCount}</span> distinct PO numbers
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-bold uppercase tracking-wider">Total Quantity</span>
            <span className="p-1.5 bg-blue-50 rounded-lg text-blue-600">
              <Package className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900">{formatNumber(totalQuantity)}</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-bold uppercase tracking-wider">Total Price</span>
            <span className="p-1.5 bg-emerald-50 rounded-lg text-emerald-600">
              <Coins className="w-4 h-4" />
            </span>
          </div>
          {currencyTotals.length === 0 ? (
            <div className="text-2xl font-black text-emerald-700 font-mono">0.00</div>
          ) : currencyTotals.length === 1 ? (
            <div className="text-2xl font-black text-emerald-700 font-mono">
              {currencyTotals[0][0]} {formatPrice(currencyTotals[0][1])}
            </div>
          ) : (
            <div className="space-y-0.5">
              <div className="text-lg font-black text-emerald-700 font-mono">
                {currencyTotals[0][0]} {formatPrice(currencyTotals[0][1])}
              </div>
              <div className="text-[11px] text-slate-500 font-mono truncate">
                {currencyTotals.slice(1).map(([c, v]) => `${c} ${formatPrice(v)}`).join(' · ')}
              </div>
            </div>
          )}
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-bold uppercase tracking-wider">Bidders &amp; Budgets</span>
            <span className="p-1.5 bg-purple-50 rounded-lg text-purple-600">
              <Building2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {uniqueBidders.length} <span className="text-xs text-slate-400 font-normal">Bidders</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {uniqueBudgetSources.length} budget source{uniqueBudgetSources.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by S/N, PO, Item Description, Bidder, Budget Source, Currency, Status..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs font-medium bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            {uniqueStatuses.map(st => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="text-xs font-medium bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
          >
            <option value="all">All Years</option>
            {uniqueYears.map(yr => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>

          <select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value)}
            className="text-xs font-medium bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
          >
            <option value="all">All Currencies</option>
            {uniqueCurrencies.map(cur => (
              <option key={cur} value={cur}>{cur}</option>
            ))}
          </select>

          <select
            value={bidderFilter}
            onChange={(e) => setBidderFilter(e.target.value)}
            className="text-xs font-medium bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer max-w-[150px] truncate"
          >
            <option value="all">All Bidders</option>
            {uniqueBidders.map(b => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          <select
            value={budgetFilter}
            onChange={(e) => setBudgetFilter(e.target.value)}
            className="text-xs font-medium bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer max-w-[160px] truncate"
          >
            <option value="all">All Budget Sources</option>
            {uniqueBudgetSources.map(bs => (
              <option key={bs} value={bs}>{bs}</option>
            ))}
          </select>

          <div className="relative" ref={columnDropdownRef}>
            <button
              type="button"
              onClick={() => setIsColumnDropdownOpen(!isColumnDropdownOpen)}
              className={`px-3 py-2 text-xs font-bold rounded-xl border flex items-center gap-1.5 shadow-2xs cursor-pointer transition ${
                visibleColumnCount < 12
                  ? 'bg-indigo-600 text-white border-indigo-700'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
              title="Toggle visibility of the 12 columns"
            >
              <Columns className="w-3.5 h-3.5" />
              <span>Columns ({visibleColumnCount}/12)</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${isColumnDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {isColumnDropdownOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-64 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 z-30 space-y-2 text-xs animate-in fade-in duration-150">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="font-bold text-slate-800">Toggle 12 Columns</span>
                  <div className="flex items-center gap-2 text-[10px]">
                    <button
                      type="button"
                      onClick={() => toggleAllColumns(true)}
                      className="text-indigo-600 hover:underline font-semibold cursor-pointer"
                    >
                      Show All
                    </button>
                    <span>&bull;</span>
                    <button
                      type="button"
                      onClick={() => toggleAllColumns(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      Hide All
                    </button>
                  </div>
                </div>
                <div className="space-y-1 max-h-72 overflow-y-auto">
                  {[
                    { key: 'sn', label: '1. S/N' },
                    { key: 'po', label: '2. PO' },
                    { key: 'itemDescription', label: '3. Item Description' },
                    { key: 'unit', label: '4. Unit' },
                    { key: 'unitFobPrice', label: '5. Unit FOB Price' },
                    { key: 'quantity', label: '6. Quantity' },
                    { key: 'totalPrice', label: '7. Total Price' },
                    { key: 'currency', label: '8. Currency' },
                    { key: 'bidder', label: '9. Bidder' },
                    { key: 'budgetSource', label: '10. Budget Source' },
                    { key: 'currentStatus', label: '11. Current Status' },
                    { key: 'year', label: '12. Year' }
                  ].map((col) => (
                    <label
                      key={col.key}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer select-none text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={visibleColumns[col.key as keyof typeof visibleColumns]}
                        onChange={(e) =>
                          setVisibleColumns(prev => ({
                            ...prev,
                            [col.key]: e.target.checked
                          }))
                        }
                        className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                      <span className="font-medium truncate">{col.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          {(searchQuery || statusFilter !== 'all' || yearFilter !== 'all' || bidderFilter !== 'all' || budgetFilter !== 'all' || currencyFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setYearFilter('all');
                setBidderFilter('all');
                setBudgetFilter('all');
                setCurrencyFilter('all');
              }}
              className="px-2.5 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
              title="Reset all filters"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* 12-Column Square Grid Data Table */}
      <div className="bg-white border border-slate-300 rounded-none overflow-hidden shadow-sm">
        <div className="overflow-x-auto max-h-[680px] bg-white">
          <table className="w-full text-left text-xs text-slate-800 border-collapse border border-slate-300">
            <thead className="bg-slate-100 text-slate-800 border-b-2 border-slate-300 uppercase font-bold text-[11px] tracking-wider sticky top-0 z-10 select-none">
              <tr>
                {visibleColumns.sn && (
                  <th className="py-2.5 px-3 border-r border-slate-300 bg-slate-100 w-14 text-center text-slate-700 whitespace-nowrap">S/N</th>
                )}
                {visibleColumns.po && (
                  <th className="py-2.5 px-3.5 border-r border-slate-300 font-bold whitespace-nowrap">PO</th>
                )}
                {visibleColumns.itemDescription && (
                  <th className="py-2.5 px-3.5 border-r border-slate-300 font-bold min-w-[230px]">Item Description</th>
                )}
                {visibleColumns.unit && (
                  <th className="py-2.5 px-3 border-r border-slate-300 font-bold text-center whitespace-nowrap">Unit</th>
                )}
                {visibleColumns.unitFobPrice && (
                  <th className="py-2.5 px-3.5 border-r border-slate-300 font-bold text-right whitespace-nowrap">Unit FOB Price</th>
                )}
                {visibleColumns.quantity && (
                  <th className="py-2.5 px-3.5 border-r border-slate-300 font-bold text-right whitespace-nowrap">Quantity</th>
                )}
                {visibleColumns.totalPrice && (
                  <th className="py-2.5 px-3.5 border-r border-slate-300 font-bold text-right whitespace-nowrap">Total Price</th>
                )}
                {visibleColumns.currency && (
                  <th className="py-2.5 px-3 border-r border-slate-300 font-bold text-center whitespace-nowrap">Currency</th>
                )}
                {visibleColumns.bidder && (
                  <th className="py-2.5 px-3.5 border-r border-slate-300 font-bold whitespace-nowrap">Bidder</th>
                )}
                {visibleColumns.budgetSource && (
                  <th className="py-2.5 px-3.5 border-r border-slate-300 font-bold whitespace-nowrap">Budget Source</th>
                )}
                {visibleColumns.currentStatus && (
                  <th className="py-2.5 px-3.5 border-r border-slate-300 font-bold text-center whitespace-nowrap">Current Status</th>
                )}
                {visibleColumns.year && (
                  <th className={`py-2.5 px-3 font-bold text-center whitespace-nowrap ${isAdmin ? 'border-r border-slate-300' : ''}`}>
                    Year
                  </th>
                )}
                {isAdmin && (
                  <th className="py-2.5 px-3 font-bold text-center whitespace-nowrap bg-slate-100">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-800 text-[11px]">
              {filteredRecords.map((rec, idx) => {
                const statusStr = (rec.currentStatus || 'Active').toLowerCase();
                let badgeClass = 'bg-slate-100 text-slate-700 border-slate-300';
                if (statusStr.includes('deliver') || statusStr.includes('complet') || statusStr.includes('receiv')) {
                  badgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold';
                } else if (statusStr.includes('transit') || statusStr.includes('ship')) {
                  badgeClass = 'bg-cyan-50 text-cyan-800 border-cyan-300 font-bold';
                } else if (statusStr.includes('activ') || statusStr.includes('track') || statusStr.includes('progress')) {
                  badgeClass = 'bg-blue-50 text-blue-800 border-blue-300 font-bold';
                } else if (statusStr.includes('pend') || statusStr.includes('approv') || statusStr.includes('deadlin')) {
                  badgeClass = 'bg-amber-50 text-amber-800 border-amber-300 font-bold';
                } else if (statusStr.includes('delay') || statusStr.includes('crit') || statusStr.includes('cancel')) {
                  badgeClass = 'bg-rose-50 text-rose-800 border-rose-300 font-bold';
                }

                return (
                  <tr key={rec.id} className="even:bg-slate-50/60 hover:bg-indigo-50/40 transition-colors group">
                    {visibleColumns.sn && (
                      <td className="py-2.5 px-3 text-center text-slate-600 font-mono tabular-nums text-[11px] border-r border-b border-slate-200 bg-slate-50/70 font-semibold select-none">
                        {rec.sn !== undefined && rec.sn !== '' ? rec.sn : idx + 1}
                      </td>
                    )}
                    {visibleColumns.po && (
                      <td className="py-2.5 px-3.5 border-r border-b border-slate-200 whitespace-nowrap">
                        {rec.po ? (
                          <span className="inline-block bg-indigo-50 text-indigo-800 px-2 py-0.5 border border-indigo-200 rounded-none font-mono tabular-nums font-bold">
                            {rec.po}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic font-normal">N/A</span>
                        )}
                      </td>
                    )}
                    {visibleColumns.itemDescription && (
                      <td className="py-2.5 px-3.5 border-r border-b border-slate-200 max-w-[280px]">
                        <div className="font-sans font-semibold text-slate-900 text-xs truncate" title={rec.itemDescription}>
                          {rec.itemDescription}
                        </div>
                        {rec.sourceFile && (
                          <span className="text-[10px] text-slate-500 font-sans block truncate mt-0.5" title={rec.sourceFile}>
                            {rec.sourceFile}
                          </span>
                        )}
                      </td>
                    )}
                    {visibleColumns.unit && (
                      <td className="py-2.5 px-3 text-center border-r border-b border-slate-200 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-none text-[10px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-300 inline-block">
                          {rec.unit || 'PCS'}
                        </span>
                      </td>
                    )}
                    {visibleColumns.unitFobPrice && (
                      <td className="py-2.5 px-3.5 font-mono tabular-nums font-semibold text-slate-800 text-right border-r border-b border-slate-200 whitespace-nowrap">
                        {formatPrice(rec.unitFobPrice || 0)}
                      </td>
                    )}
                    {visibleColumns.quantity && (
                      <td className="py-2.5 px-3.5 font-mono tabular-nums font-bold text-slate-900 text-right border-r border-b border-slate-200 whitespace-nowrap">
                        {formatNumber(rec.quantity || 0)}
                      </td>
                    )}
                    {visibleColumns.totalPrice && (
                      <td className="py-2.5 px-3.5 font-mono tabular-nums font-bold text-emerald-700 text-right border-r border-b border-slate-200 whitespace-nowrap">
                        {formatPrice(rec.totalPrice || 0)}
                      </td>
                    )}
                    {visibleColumns.currency && (
                      <td className="py-2.5 px-3 text-center border-r border-b border-slate-200 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-none text-[10px] font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 inline-block">
                          {rec.currency || 'USD'}
                        </span>
                      </td>
                    )}
                    {visibleColumns.bidder && (
                      <td className="py-2.5 px-3.5 font-sans text-slate-800 font-medium border-r border-b border-slate-200 whitespace-nowrap max-w-[200px]">
                        <span className="truncate block" title={rec.bidder}>
                          {rec.bidder || <span className="text-slate-400 italic font-normal">Unspecified</span>}
                        </span>
                      </td>
                    )}
                    {visibleColumns.budgetSource && (
                      <td className="py-2.5 px-3.5 font-sans text-slate-700 border-r border-b border-slate-200 whitespace-nowrap max-w-[180px]">
                        <span className="px-2 py-0.5 rounded-none bg-slate-50 border border-slate-300 text-[11px] truncate block" title={rec.budgetSource}>
                          {rec.budgetSource || 'Unspecified'}
                        </span>
                      </td>
                    )}
                    {visibleColumns.currentStatus && (
                      <td className="py-2.5 px-3.5 text-center border-r border-b border-slate-200 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 rounded-none text-[10px] border inline-block ${badgeClass}`}>
                          {rec.currentStatus || 'Active'}
                        </span>
                      </td>
                    )}
                    {visibleColumns.year && (
                      <td className={`py-2.5 px-3 text-center font-mono tabular-nums font-semibold text-slate-800 border-b border-slate-200 whitespace-nowrap ${isAdmin ? 'border-r' : ''}`}>
                        {rec.year || '-'}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="py-2.5 px-3 text-center border-b border-slate-200 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRecord(rec);
                              setFormState({
                                sn: rec.sn ?? idx + 1,
                                po: rec.po || '',
                                itemDescription: rec.itemDescription || '',
                                unit: rec.unit || 'PCS',
                                unitFobPrice: rec.unitFobPrice || 0,
                                quantity: rec.quantity || 1,
                                totalPrice: rec.totalPrice || 0,
                                currency: rec.currency || 'USD',
                                bidder: rec.bidder || '',
                                budgetSource: rec.budgetSource || '',
                                currentStatus: rec.currentStatus || 'Active',
                                year: String(rec.year || new Date().getFullYear())
                              });
                              setIsAddModalOpen(true);
                            }}
                            className="p-1.5 hover:bg-indigo-50 rounded-none text-slate-500 hover:text-indigo-700 border border-transparent hover:border-indigo-200 transition cursor-pointer"
                            title="Edit Record"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete MOH MD record for PO: ${rec.po || rec.itemDescription}?`)) {
                                onDeleteRecord?.(rec.id);
                              }
                            }}
                            className="p-1.5 hover:bg-rose-50 rounded-none text-slate-400 hover:text-rose-600 border border-transparent hover:border-rose-200 transition cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
            {filteredRecords.length > 0 && (
              <tfoot className="bg-slate-100 text-slate-900 font-bold text-[11px] border-t-2 border-slate-300 sticky bottom-0 z-10">
                <tr>
                  {visibleColumns.sn && (
                    <td className="py-2.5 px-3 text-center border-r border-slate-300 font-mono text-slate-600">&Sigma;</td>
                  )}
                  {visibleColumns.po && (
                    <td className="py-2.5 px-3.5 border-r border-slate-300 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {filteredRecords.length} Records
                    </td>
                  )}
                  {visibleColumns.itemDescription && (
                    <td className="py-2.5 px-3.5 border-r border-slate-300 uppercase tracking-wider text-slate-600">
                      Filtered Totals
                    </td>
                  )}
                  {visibleColumns.unit && <td className="py-2.5 px-3 border-r border-slate-300" />}
                  {visibleColumns.unitFobPrice && <td className="py-2.5 px-3.5 border-r border-slate-300" />}
                  {visibleColumns.quantity && (
                    <td className="py-2.5 px-3.5 border-r border-slate-300 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatNumber(totalQuantity)}
                    </td>
                  )}
                  {visibleColumns.totalPrice && (
                    <td className="py-2.5 px-3.5 border-r border-slate-300 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                      {formatPrice(totalCombinedPrice)}
                    </td>
                  )}
                  {visibleColumns.currency && (
                    <td className="py-2.5 px-3 border-r border-slate-300 text-center font-mono text-[10px] text-slate-600">
                      {currencyTotals.length === 1 ? currencyTotals[0][0] : 'Mixed'}
                    </td>
                  )}
                  {visibleColumns.bidder && <td className="py-2.5 px-3.5 border-r border-slate-300" />}
                  {visibleColumns.budgetSource && <td className="py-2.5 px-3.5 border-r border-slate-300" />}
                  {visibleColumns.currentStatus && <td className="py-2.5 px-3.5 border-r border-slate-300" />}
                  {visibleColumns.year && (
                    <td className={`py-2.5 px-3 ${isAdmin ? 'border-r border-slate-300' : ''}`} />
                  )}
                  {isAdmin && <td className="py-2.5 px-3" />}
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {filteredRecords.length === 0 && (
          <div className="py-16 text-center space-y-3 bg-slate-50/50 border-t border-slate-200">
            <Landmark className="w-10 h-10 text-indigo-500/60 mx-auto" />
            <div className="text-sm font-bold text-slate-800">
              {records.length === 0 ? 'No MOH MD Records Uploaded Yet' : 'No Records Match Your Filters'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {records.length === 0
                ? 'Upload your 12-column MOH MD spreadsheet from the Data Upload Center or download the template below.'
                : 'Try adjusting your search or dropdown filters.'}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {records.length === 0 ? (
                <>
                  {isAdmin && onNavigateToUploadCenter && (
                    <button
                      type="button"
                      onClick={onNavigateToUploadCenter}
                      className="px-3.5 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Go to Data Upload Center</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={downloadTemplate}
                    className="px-3.5 py-2 text-xs font-bold rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 transition cursor-pointer flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    <span>Download Template</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setYearFilter('all');
                    setBidderFilter('all');
                    setBudgetFilter('all');
                    setCurrencyFilter('all');
                  }}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 transition cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Single Record Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-indigo-600 text-white">
                  <Landmark className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingRecord ? 'Edit MOH MD Record' : 'Add MOH MD Record'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!formState.po || !formState.itemDescription) return;

                const qty = Number(formState.quantity) || 0;
                const unitPrice = Number(formState.unitFobPrice) || 0;
                const total = Number(formState.totalPrice) || unitPrice * qty;

                if (editingRecord) {
                  onUpdateRecord?.({
                    ...editingRecord,
                    ...formState,
                    unitFobPrice: unitPrice,
                    quantity: qty,
                    totalPrice: total
                  });
                } else {
                  onAddRecord?.({
                    id: `mohmd-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                    ...formState,
                    unitFobPrice: unitPrice,
                    quantity: qty,
                    totalPrice: total,
                    uploadedAt: new Date().toISOString()
                  });
                }
                setIsAddModalOpen(false);
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">1. S/N</label>
                  <input
                    type="text"
                    value={formState.sn}
                    onChange={(e) => setFormState(prev => ({ ...prev, sn: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    placeholder="1"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">2. PO *</label>
                  <input
                    type="text"
                    required
                    value={formState.po}
                    onChange={(e) => setFormState(prev => ({ ...prev, po: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    placeholder="e.g. PO-450012900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">4. Unit</label>
                  <input
                    type="text"
                    value={formState.unit}
                    onChange={(e) => setFormState(prev => ({ ...prev, unit: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    placeholder="PCS / SET"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">3. Item Description *</label>
                <input
                  type="text"
                  required
                  value={formState.itemDescription}
                  onChange={(e) => setFormState(prev => ({ ...prev, itemDescription: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  placeholder="e.g. Digital X-Ray System"
                />
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">5. Unit FOB Price</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={formState.unitFobPrice}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setFormState(prev => ({
                        ...prev,
                        unitFobPrice: val,
                        totalPrice: Number((val * (Number(prev.quantity) || 0)).toFixed(2))
                      }));
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">6. Quantity</label>
                  <input
                    type="number"
                    min="0"
                    value={formState.quantity}
                    onChange={(e) => {
                      const qty = Number(e.target.value);
                      setFormState(prev => ({
                        ...prev,
                        quantity: qty,
                        totalPrice: Number(((Number(prev.unitFobPrice) || 0) * qty).toFixed(2))
                      }));
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">7. Total Price</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={formState.totalPrice}
                    onChange={(e) => setFormState(prev => ({ ...prev, totalPrice: Number(e.target.value) }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">8. Currency</label>
                  <input
                    type="text"
                    value={formState.currency}
                    onChange={(e) => setFormState(prev => ({ ...prev, currency: e.target.value.toUpperCase() }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    placeholder="USD / ETB / EUR"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">9. Bidder</label>
                  <input
                    type="text"
                    value={formState.bidder}
                    onChange={(e) => setFormState(prev => ({ ...prev, bidder: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    placeholder="Bidder / Supplier Name"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">10. Budget Source</label>
                  <input
                    type="text"
                    value={formState.budgetSource}
                    onChange={(e) => setFormState(prev => ({ ...prev, budgetSource: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    placeholder="e.g. MOH Treasury / Global Fund"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">11. Current Status</label>
                  <select
                    value={formState.currentStatus}
                    onChange={(e) => setFormState(prev => ({ ...prev, currentStatus: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="Active">Active</option>
                    <option value="In Transit">In Transit</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Pending">Pending</option>
                    <option value="Delayed">Delayed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">12. Year</label>
                  <input
                    type="text"
                    value={formState.year}
                    onChange={(e) => setFormState(prev => ({ ...prev, year: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition shadow-xs cursor-pointer"
                >
                  {editingRecord ? 'Save Changes' : 'Add Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
