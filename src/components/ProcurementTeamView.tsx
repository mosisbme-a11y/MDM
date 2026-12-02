import React, { useMemo, useState } from 'react';
import {
  Send,
  FileText,
  Upload,
  Download,
  Eye,
  Trash2,
  Search,
  Check,
  X,
  MessageSquare,
  Mail,
  Copy,
  Printer,
  ChevronDown,
  ChevronRight,
  Paperclip,
  Calendar,
  UserCheck,
  Package,
  Clock,
  CheckCircle2,
  ShieldCheck
} from 'lucide-react';
import {
  ProcurementTeamAttachedLetter,
  ProcurementTeamItem,
  ProcurementTeamRecord,
  ProcurementTeamStatus
} from '../types';
import { downloadCSV, formatNumber } from '../utils/formatters';

interface ProcurementTeamViewProps {
  records: ProcurementTeamRecord[];
  onUpdateRecord?: (record: ProcurementTeamRecord) => void;
  onDeleteRecord?: (id: string) => void;
  onClearRecords?: () => void;
  onNavigateToNationalSpec?: () => void;
  isAdmin?: boolean;
}

const STATUS_OPTIONS: ProcurementTeamStatus[] = [
  'Sent to Procurement Team',
  'Under Review',
  'Procurement Initiated',
  'Completed'
];

const STATUS_BADGE_MAP: Record<ProcurementTeamStatus, string> = {
  'Sent to Procurement Team': 'bg-amber-50 text-amber-800 border-amber-300',
  'Under Review': 'bg-indigo-50 text-indigo-800 border-indigo-300',
  'Procurement Initiated': 'bg-cyan-50 text-cyan-800 border-cyan-300',
  'Completed': 'bg-emerald-50 text-emerald-800 border-emerald-300'
};

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildOfficialDispatchSummaryText(rec: ProcurementTeamRecord): string {
  const headerLines = [
    'OFFICIAL PROCUREMENT TEAM DISPATCH (PMD)',
    `Reference No: ${rec.referenceNo}`,
    `Date: ${rec.dispatchDate}`,
    `To: ${rec.recipientTeam || 'Procurement Team (PMD)'}`,
    `From: ${rec.sentBy || 'Equipment Planning & Specification'}`,
    `Subject: ${rec.subject}`,
    `Status: ${rec.status}`,
    rec.attachedLetter ? `Attached Official Letter: ${rec.attachedLetter.fileName}` : 'Attached Official Letter: Pending / Refer to Official Transmittal',
    ''
  ];

  if (rec.coverNote && rec.coverNote.trim()) {
    headerLines.push(`Official Note:\n${rec.coverNote.trim()}\n`);
  }

  headerLines.push(`Requested Equipment List (${rec.items.length} Item${rec.items.length === 1 ? '' : 's'}):`);
  rec.items.forEach((item, idx) => {
    const qtyPart = item.quantity ? ` | Qty: ${item.quantity} ${item.unit || 'PCS'}` : '';
    const catPart = item.category ? ` | Category: ${item.category}` : '';
    const remarkPart = item.remarks ? ` | Note: ${item.remarks}` : '';
    headerLines.push(`${idx + 1}. [S/N ${item.sn || idx + 1}] ${item.itemName}${catPart}${qtyPart}${remarkPart}`);
  });

  return headerLines.join('\n');
}

export const ProcurementTeamView: React.FC<ProcurementTeamViewProps> = ({
  records = [],
  onUpdateRecord,
  onDeleteRecord,
  onClearRecords,
  onNavigateToNationalSpec,
  isAdmin = false
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProcurementTeamStatus>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals
  const [letterPreviewRecord, setLetterPreviewRecord] = useState<ProcurementTeamRecord | null>(null);
  const [officialTransmittalRecord, setOfficialTransmittalRecord] = useState<ProcurementTeamRecord | null>(null);
  const [specPreviewItem, setSpecPreviewItem] = useState<{
    recordRef: string;
    item: ProcurementTeamItem;
  } | null>(null);

  const stats = useMemo(() => {
    const totalDispatches = records.length;
    const totalItems = records.reduce((acc, r) => acc + (r.items?.length || 0), 0);
    const lettersCount = records.filter((r) => Boolean(r.attachedLetter?.fileUrl)).length;
    const activeCount = records.filter((r) => r.status !== 'Completed').length;
    const completedCount = records.filter((r) => r.status === 'Completed').length;
    return { totalDispatches, totalItems, lettersCount, activeCount, completedCount };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return records.filter((rec) => {
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
      if (!q) return true;
      const matchesMeta =
        rec.referenceNo.toLowerCase().includes(q) ||
        rec.subject.toLowerCase().includes(q) ||
        (rec.sentBy || '').toLowerCase().includes(q) ||
        (rec.attachedLetter?.fileName || '').toLowerCase().includes(q);
      const matchesItems = (rec.items || []).some(
        (it) =>
          it.itemName.toLowerCase().includes(q) ||
          String(it.sn || '').toLowerCase().includes(q) ||
          (it.category || '').toLowerCase().includes(q)
      );
      return matchesMeta || matchesItems;
    });
  }, [records, searchQuery, statusFilter]);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: prev[id] === undefined ? false : !prev[id]
    }));
  };

  const isExpanded = (id: string, idx: number) => {
    if (expandedIds[id] !== undefined) return expandedIds[id];
    return idx < 3; // Auto-expand the newest 3 dispatches
  };

  const handleStatusChange = (rec: ProcurementTeamRecord, nextStatus: ProcurementTeamStatus) => {
    if (!onUpdateRecord) return;
    onUpdateRecord({
      ...rec,
      status: nextStatus,
      updatedAt: new Date().toISOString()
    });
  };

  const handleAttachLetterFile = (rec: ProcurementTeamRecord, file: File | null) => {
    if (!file || !onUpdateRecord) return;
    const reader = new FileReader();
    reader.onload = () => {
      const attachedLetter: ProcurementTeamAttachedLetter = {
        fileName: file.name,
        fileUrl: String(reader.result || ''),
        mimeType: file.type || 'application/octet-stream',
        fileSize: formatFileSize(file.size),
        uploadedAt: new Date().toISOString()
      };
      onUpdateRecord({
        ...rec,
        attachedLetter,
        updatedAt: new Date().toISOString()
      });
    };
    reader.readAsDataURL(file);
  };

  const handleCopySummary = (rec: ProcurementTeamRecord) => {
    const text = buildOfficialDispatchSummaryText(rec);
    try {
      navigator.clipboard.writeText(text);
      setCopiedId(rec.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  const handleExportCSV = () => {
    const rows: Record<string, any>[] = [];
    filteredRecords.forEach((rec) => {
      (rec.items || []).forEach((item, idx) => {
        rows.push({
          'Reference No': rec.referenceNo,
          'Dispatch Date': rec.dispatchDate,
          'Subject': rec.subject,
          'Recipient Team': rec.recipientTeam,
          'Status': rec.status,
          'Official Letter Attached': rec.attachedLetter?.fileName || 'None',
          'Line #': idx + 1,
          'Spec S/N': item.sn,
          'Item Name': item.itemName,
          'Category': item.category,
          'Quantity': item.quantity,
          'Unit': item.unit || 'PCS',
          'Remarks': item.remarks || ''
        });
      });
    });
    downloadCSV(`EPSS_Procurement_Team_Dispatches_${new Date().toISOString().split('T')[0]}.csv`, rows);
  };

  const handleDownloadAttachedLetter = (letter: ProcurementTeamAttachedLetter) => {
    const a = document.createElement('a');
    a.href = letter.fileUrl;
    a.download = letter.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrintOfficialLetter = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 bg-linear-to-br from-rose-600 to-orange-500 text-white rounded-xl shadow-xs flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Procurement Team — Official Equipment Dispatches
            </h2>
            <p className="text-xs text-slate-500">
              Selected National Spec items officially dispatched to the Procurement Team with attached letters, specifications, and status tracking.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onNavigateToNationalSpec && (
            <button
              type="button"
              onClick={onNavigateToNationalSpec}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Select Items in National Spec</span>
            </button>
          )}

          {records.length > 0 && (
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-2 rounded-lg bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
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
                title="Clear all Procurement Team records"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Official Dispatches</span>
            <Send className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {formatNumber(stats.totalDispatches)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Submitted packages to Procurement Team</p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Requested Items</span>
            <Package className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {formatNumber(stats.totalItems)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Total medical equipment line items</p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Attached Letters</span>
            <Paperclip className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {formatNumber(stats.lettersCount)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Official signed letters uploaded</p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Active / Completed</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {formatNumber(stats.activeCount)}{' '}
            <span className="text-sm font-bold text-emerald-600">/ {formatNumber(stats.completedCount)}</span>
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">In progress vs. completed</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-[#0b132b] text-white border-[#0b132b]'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All ({records.length})
          </button>
          {STATUS_OPTIONS.map((st) => {
            const count = records.filter((r) => r.status === st).length;
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  active
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {st} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Ref No., Subject, Item Name, or Category..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-hidden focus:border-rose-500 focus:bg-white"
          />
        </div>
      </div>

      {/* Dispatches List */}
      {filteredRecords.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-xs">
          <Send className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-800">
            {records.length === 0
              ? 'No Official Requests Sent to Procurement Team Yet'
              : 'No Matching Dispatches Found'}
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            {records.length === 0
              ? 'Open National Spec, select equipment rows using the checkboxes, and click "Send to PMD" at the top to attach an official letter and dispatch to the Procurement Team.'
              : 'Try clearing your search query or switching the status filter.'}
          </p>
          {records.length === 0 && onNavigateToNationalSpec && (
            <button
              type="button"
              onClick={onNavigateToNationalSpec}
              className="mt-4 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Go to National Spec</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((rec, idx) => {
            const expanded = isExpanded(rec.id, idx);
            const summaryText = buildOfficialDispatchSummaryText(rec);
            return (
              <div
                key={rec.id}
                className="bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden"
              >
                {/* Batch Header */}
                <div className="px-5 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(rec.id)}
                      className="mt-0.5 p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
                      title={expanded ? 'Collapse items' : 'Expand items'}
                    >
                      {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-md bg-[#0b132b] text-white font-mono text-[11px] font-bold">
                          {rec.referenceNo}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${
                            STATUS_BADGE_MAP[rec.status] || 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {rec.status}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {rec.dispatchDate}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5" />
                          {rec.sentBy}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mt-1 truncate">
                        {rec.subject}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        To: <span className="font-semibold text-slate-700">{rec.recipientTeam}</span> •{' '}
                        <span className="font-bold text-slate-800">{rec.items.length}</span> equipment item(s)
                      </p>
                    </div>
                  </div>

                  {/* Batch Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Status Selector */}
                    {onUpdateRecord && (
                      <select
                        value={rec.status}
                        onChange={(e) => handleStatusChange(rec, e.target.value as ProcurementTeamStatus)}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 cursor-pointer focus:outline-hidden focus:border-rose-500"
                        title="Update procurement status"
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Attached Official Letter Controls */}
                    {rec.attachedLetter?.fileUrl ? (
                      <div className="inline-flex items-center gap-1 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1">
                        <Paperclip className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="text-[11px] font-bold text-indigo-900 max-w-[140px] truncate">
                          {rec.attachedLetter.fileName}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLetterPreviewRecord(rec)}
                          className="ml-1 px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadAttachedLetter(rec.attachedLetter!)}
                          className="p-1 rounded hover:bg-indigo-200/70 text-indigo-700 cursor-pointer"
                          title="Download attached official letter"
                        >
                          <Download className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      onUpdateRecord && (
                        <label className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Attach Official Letter</span>
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0] || null;
                              handleAttachLetterFile(rec, file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )
                    )}

                    {/* Formal Printable Official Letter */}
                    <button
                      type="button"
                      onClick={() => setOfficialTransmittalRecord(rec)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                      title="Open formal printable official transmittal letter"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Official Letter</span>
                    </button>

                    {/* WhatsApp & Email Share */}
                    <a
                      href={`https://api.whatsapp.com/send?text=${encodeURIComponent(summaryText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                      title="Share via WhatsApp"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                    <a
                      href={`mailto:procurement@epss.gov.et?subject=${encodeURIComponent(`${rec.referenceNo} — ${rec.subject}`)}&body=${encodeURIComponent(summaryText)}`}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                      title="Send via Email"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleCopySummary(rec)}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      title="Copy official dispatch text"
                    >
                      {copiedId === rec.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === rec.id ? 'Copied' : 'Copy'}</span>
                    </button>

                    {onDeleteRecord && (
                      confirmDeleteId === rec.id ? (
                        <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteRecord(rec.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rec.id)}
                          className="p-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-400 hover:text-rose-600 cursor-pointer transition"
                          title="Remove dispatch"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Cover Note */}
                {rec.coverNote && expanded && (
                  <div className="px-5 py-2.5 bg-amber-50/50 border-b border-amber-100 text-xs text-slate-700 flex items-start gap-2">
                    <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-slate-800">Official Cover Note: </span>
                      <span>{rec.coverNote}</span>
                    </div>
                  </div>
                )}

                {/* Items Table */}
                {expanded && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs text-slate-800">
                      <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 border-r border-slate-200 w-12 text-center">#</th>
                          <th className="py-2.5 px-3 border-r border-slate-200 w-20 text-center font-mono">S/N</th>
                          <th className="py-2.5 px-4 border-r border-slate-200 min-w-[260px]">Equipment Item Name</th>
                          <th className="py-2.5 px-4 border-r border-slate-200 w-32">Category</th>
                          <th className="py-2.5 px-3 border-r border-slate-200 w-24 text-center">Qty</th>
                          <th className="py-2.5 px-4 border-r border-slate-200 min-w-[160px]">Remarks</th>
                          <th className="py-2.5 px-4 w-36 text-center">Specification</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {(rec.items || []).map((item, itemIdx) => (
                          <tr key={item.id || itemIdx} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono text-slate-500">
                              {itemIdx + 1}
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-700">
                              {item.sn || '—'}
                            </td>
                            <td className="py-2.5 px-4 border-r border-slate-200 font-bold text-slate-900">
                              {item.itemName}
                            </td>
                            <td className="py-2.5 px-4 border-r border-slate-200">
                              <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200 rounded">
                                {item.category || 'General'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-900">
                              {item.quantity} {item.unit || 'PCS'}
                            </td>
                            <td className="py-2.5 px-4 border-r border-slate-200 text-slate-600">
                              {item.remarks || '—'}
                            </td>
                            <td className="py-2.5 px-4 text-center">
                              <button
                                type="button"
                                onClick={() => setSpecPreviewItem({ recordRef: rec.referenceNo, item })}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View Spec</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Attached Official Letter File Preview Modal */}
      {letterPreviewRecord && letterPreviewRecord.attachedLetter && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLetterPreviewRecord(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0b132b] px-5 py-3.5 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Paperclip className="w-4 h-4 text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    Official Attached Letter — {letterPreviewRecord.referenceNo}
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    {letterPreviewRecord.attachedLetter.fileName} ({letterPreviewRecord.attachedLetter.fileSize || 'Document'})
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onUpdateRecord && (
                  <label className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Replace Letter</span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        if (file) {
                          handleAttachLetterFile(letterPreviewRecord, file);
                          setLetterPreviewRecord(null);
                        }
                      }}
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadAttachedLetter(letterPreviewRecord.attachedLetter!)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLetterPreviewRecord(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center min-h-[420px]">
              {letterPreviewRecord.attachedLetter.mimeType?.startsWith('image/') ? (
                <img
                  src={letterPreviewRecord.attachedLetter.fileUrl}
                  alt={letterPreviewRecord.attachedLetter.fileName}
                  className="max-w-full max-h-[72vh] rounded-lg shadow-md border border-slate-200 bg-white"
                />
              ) : letterPreviewRecord.attachedLetter.mimeType === 'application/pdf' ||
                letterPreviewRecord.attachedLetter.fileName.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={letterPreviewRecord.attachedLetter.fileUrl}
                  title={letterPreviewRecord.attachedLetter.fileName}
                  className="w-full h-[72vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center max-w-md space-y-3 shadow-xs">
                  <FileText className="w-12 h-12 text-indigo-500 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-900">
                    {letterPreviewRecord.attachedLetter.fileName}
                  </h4>
                  <p className="text-xs text-slate-500">
                    This document format cannot be previewed inline. Download the official attached letter to open it locally.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleDownloadAttachedLetter(letterPreviewRecord.attachedLetter!)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Official Letter</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Printable Official Transmittal Letter Modal */}
      {officialTransmittalRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setOfficialTransmittalRecord(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0b132b] px-5 py-3.5 text-white flex items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-bold">
                  Official Procurement Transmittal Letter — {officialTransmittalRecord.referenceNo}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintOfficialLetter}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOfficialTransmittalRecord(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-8 bg-white text-slate-900 space-y-6">
              <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
                    Ethiopian Pharmaceuticals Supply Service (EPSS)
                  </p>
                  <h2 className="text-xl font-black text-slate-900 mt-1">
                    OFFICIAL MEDICAL EQUIPMENT PROCUREMENT REQUEST
                  </h2>
                </div>
                <div className="text-right text-xs font-mono space-y-1">
                  <div>
                    <span className="font-bold">Ref No:</span> {officialTransmittalRecord.referenceNo}
                  </div>
                  <div>
                    <span className="font-bold">Date:</span> {officialTransmittalRecord.dispatchDate}
                  </div>
                </div>
              </div>

              <div className="text-xs space-y-1.5">
                <p>
                  <span className="font-bold">To:</span> {officialTransmittalRecord.recipientTeam}
                </p>
                <p>
                  <span className="font-bold">From:</span> {officialTransmittalRecord.sentBy}
                </p>
                <p>
                  <span className="font-bold">Subject:</span> {officialTransmittalRecord.subject}
                </p>
                {officialTransmittalRecord.attachedLetter && (
                  <p>
                    <span className="font-bold">Attached Official Letter:</span>{' '}
                    {officialTransmittalRecord.attachedLetter.fileName}
                  </p>
                )}
              </div>

              <p className="text-xs leading-relaxed text-slate-700">
                {officialTransmittalRecord.coverNote ||
                  'Please find enclosed the officially selected National Specification medical equipment items listed below for procurement processing by the Procurement Team. Technical specifications for each item are verified against the National Spec Master.'}
              </p>

              <table className="w-full text-left border-collapse border border-slate-400 text-xs">
                <thead className="bg-slate-100 font-bold">
                  <tr>
                    <th className="py-2 px-3 border border-slate-400 w-10 text-center">#</th>
                    <th className="py-2 px-3 border border-slate-400 w-20 text-center">Spec S/N</th>
                    <th className="py-2 px-3 border border-slate-400">Equipment Description</th>
                    <th className="py-2 px-3 border border-slate-400 w-28">Category</th>
                    <th className="py-2 px-3 border border-slate-400 w-24 text-center">Quantity</th>
                    <th className="py-2 px-3 border border-slate-400">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {officialTransmittalRecord.items.map((item, idx) => (
                    <tr key={item.id || idx}>
                      <td className="py-2 px-3 border border-slate-300 text-center">{idx + 1}</td>
                      <td className="py-2 px-3 border border-slate-300 text-center font-mono">{item.sn}</td>
                      <td className="py-2 px-3 border border-slate-300 font-semibold">{item.itemName}</td>
                      <td className="py-2 px-3 border border-slate-300">{item.category || 'General'}</td>
                      <td className="py-2 px-3 border border-slate-300 text-center font-mono">
                        {item.quantity} {item.unit || 'PCS'}
                      </td>
                      <td className="py-2 px-3 border border-slate-300">{item.remarks || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="pt-8 grid grid-cols-2 gap-8 text-xs">
                <div>
                  <p className="font-bold text-slate-700">Prepared & Dispatched By:</p>
                  <div className="mt-8 border-t border-slate-400 pt-1.5 text-slate-600">
                    {officialTransmittalRecord.sentBy}
                  </div>
                </div>
                <div>
                  <p className="font-bold text-slate-700">Received By (Procurement Team):</p>
                  <div className="mt-8 border-t border-slate-400 pt-1.5 text-slate-600">
                    Signature & Official Stamp / Date
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Item Full Spec Preview Modal */}
      {specPreviewItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSpecPreviewItem(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0b132b] px-5 py-4 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-emerald-300">
                  {specPreviewItem.recordRef} • S/N #{specPreviewItem.item.sn} • {specPreviewItem.item.category || 'General'}
                </p>
                <h3 className="text-base font-bold truncate mt-0.5">{specPreviewItem.item.itemName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSpecPreviewItem(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 bg-slate-50 space-y-3">
              {specPreviewItem.item.specFields && specPreviewItem.item.specFields.length > 0 ? (
                specPreviewItem.item.specFields.map((sf, idx) => (
                  <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 mb-1.5">
                      {sf.label}
                    </h4>
                    <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                      {sf.value || '—'}
                    </p>
                  </div>
                ))
              ) : specPreviewItem.item.fullSpecification ? (
                <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                  {specPreviewItem.item.fullSpecification}
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  No additional technical specification lines attached for this item.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
