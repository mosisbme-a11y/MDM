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
  Copy,
  Printer,
  ChevronDown,
  ChevronRight,
  Paperclip
} from 'lucide-react';
import {
  ProcurementTeamAttachedLetter,
  ProcurementTeamItem,
  ProcurementTeamRecord
} from '../types';
import { downloadCSV } from '../utils/formatters';
import { SpecExcelSheet } from './SpecExcelSheet';

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildOfficialDispatchSummaryText(rec: ProcurementTeamRecord): string {
  const headerLines = [
    'OFFICIAL PROCUREMENT DOSSIER — RECEIVED FROM DMD',
    `Dossier Ref No: ${rec.referenceNo}`,
    `Date Received: ${rec.dispatchDate}`,
    `Originating Entity: ${rec.sentBy || 'Directorate of Medical Devices (DMD)'}`,
    rec.authorizedPersonName ? `Authorized Person: ${rec.authorizedPersonName}${rec.authorizedPersonRole ? ` (${rec.authorizedPersonRole})` : ''}` : '',
    `Recipient Entity: ${rec.recipientTeam || 'Procurement Team (PMD)'}`,
    `Subject: ${rec.subject}`,
    `Status: ${rec.status}`,
    rec.attachedLetter ? `Attached Official Letter: ${rec.attachedLetter.fileName}` : 'Attached Official Letter: Pending / Refer to Official Transmittal',
    ''
  ].filter(Boolean);

  if (rec.coverNote && rec.coverNote.trim()) {
    headerLines.push(`Official DMD Note:\n${rec.coverNote.trim()}\n`);
  }

  headerLines.push(`Recorded Equipment Spec List (${rec.items.length} Item${rec.items.length === 1 ? '' : 's'}):`);
  rec.items.forEach((item, idx) => {
    const qtyPart = item.quantity ? ` | Qty: ${item.quantity} ${item.unit || 'PCS'}` : '';
    const catPart = item.category ? ` | Category: ${item.category}` : '';
    const remarkPart = item.remarks ? ` | Note: ${item.remarks}` : '';
    headerLines.push(`${idx + 1}. [S/N ${item.sn || idx + 1}] ${item.itemName}${catPart}${qtyPart}${remarkPart}`);
  });

  return headerLines.join('\n');
}

interface ProcurementTeamViewProps {
  records: ProcurementTeamRecord[];
  onUpdateRecord?: (record: ProcurementTeamRecord) => void;
  onDeleteRecord?: (id: string) => void;
  onClearRecords?: () => void;
  onNavigateToNationalSpec?: () => void;
  isAdmin?: boolean;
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
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals
  const [takeDataRecord, setTakeDataRecord] = useState<ProcurementTeamRecord | null>(null);
  const [copiedTakeDataNotice, setCopiedTakeDataNotice] = useState<string | null>(null);
  const [letterPreviewRecord, setLetterPreviewRecord] = useState<ProcurementTeamRecord | null>(null);
  const [officialTransmittalRecord, setOfficialTransmittalRecord] = useState<ProcurementTeamRecord | null>(null);
  const [specPreviewItem, setSpecPreviewItem] = useState<{
    recordRef: string;
    item: ProcurementTeamItem;
  } | null>(null);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return records;
    return records.filter((rec) => {
      const matchesMeta =
        rec.referenceNo.toLowerCase().includes(q) ||
        rec.subject.toLowerCase().includes(q) ||
        (rec.sentBy || '').toLowerCase().includes(q) ||
        (rec.authorizedPersonName || '').toLowerCase().includes(q) ||
        (rec.authorizedPersonRole || '').toLowerCase().includes(q) ||
        (rec.attachedLetter?.fileName || '').toLowerCase().includes(q);
      const matchesItems = (rec.items || []).some(
        (it) =>
          it.itemName.toLowerCase().includes(q) ||
          String(it.sn || '').toLowerCase().includes(q) ||
          (it.category || '').toLowerCase().includes(q)
      );
      return matchesMeta || matchesItems;
    });
  }, [records, searchQuery]);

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

  const handleCopyDossierDataForExcel = (rec: ProcurementTeamRecord) => {
    const headers = ['S/N', 'Date', 'Authorized person', 'Role', 'Item S/N', 'Equipment Item Name', 'Category', 'Quantity', 'Unit', 'Remarks', 'Specification'];
    const rows = (rec.items || []).map((item, idx) => [
      idx + 1,
      rec.dispatchDate,
      rec.authorizedPersonName || rec.sentBy || 'Directorate of Medical Devices (DMD)',
      rec.authorizedPersonRole || 'DMD Specialist',
      item.sn || idx + 1,
      item.itemName,
      item.category || 'General',
      item.quantity,
      item.unit || 'PCS',
      item.remarks || '',
      (item.fullSpecification || (item.specFields || []).map((f) => `${f.label}: ${f.value}`).join(' | ')).replace(/\r?\n/g, ' ')
    ]);
    const tsv = [headers.join('\t'), ...rows.map((r) => r.join('\t'))].join('\n');
    try {
      navigator.clipboard.writeText(tsv);
      setCopiedTakeDataNotice(`Copied ${rec.items.length} item(s) formatted for Excel! Ready to paste (Ctrl+V).`);
      setTimeout(() => setCopiedTakeDataNotice(null), 3500);
    } catch {}
  };

  const handleDownloadDossierCSV = (rec: ProcurementTeamRecord) => {
    const rows = (rec.items || []).map((item, idx) => ({
      'S/N': idx + 1,
      'Date': rec.dispatchDate,
      'Authorized person': rec.authorizedPersonName || rec.sentBy || 'Directorate of Medical Devices (DMD)',
      'Role': rec.authorizedPersonRole || 'DMD Specialist',
      'Dossier Ref No': rec.referenceNo,
      'Subject': rec.subject,
      'Item S/N': item.sn || idx + 1,
      'Equipment Item Name': item.itemName,
      'Category': item.category || 'General',
      'Quantity': item.quantity,
      'Unit': item.unit || 'PCS',
      'Remarks': item.remarks || '',
      'Specification': (item.fullSpecification || (item.specFields || []).map((f) => `${f.label}: ${f.value}`).join(' | ')).replace(/\r?\n/g, ' ')
    }));
    downloadCSV(`EPSS_Dossier_${rec.referenceNo}_${rec.dispatchDate}.csv`, rows);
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
    <div className="space-y-3">
      {/* Table Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Send className="w-4 h-4 text-rose-600" />
          <span>Procurement Received From DMD</span>
        </h2>

        {records.length > 0 && (
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search table..."
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-slate-500"
            />
          </div>
        )}
      </div>

      {/* Professional DMD Dossier Ledger Table (Matches user format: S/N | Date | Authorized person | Role | Action) */}
      <div className="bg-white border border-slate-400 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs text-slate-800 border border-slate-400">
            <thead className="bg-slate-50 text-slate-900 border-b border-slate-400">
              <tr>
                <th className="py-2.5 px-3.5 border border-slate-400 text-center font-serif font-bold italic tracking-wide w-16">
                  S/N
                </th>
                <th className="py-2.5 px-4 border border-slate-400 font-serif font-bold italic tracking-wide w-36">
                  Date
                </th>
                <th className="py-2.5 px-4 border border-slate-400 font-serif font-bold italic tracking-wide min-w-[200px]">
                  Authorized person
                </th>
                <th className="py-2.5 px-4 border border-slate-400 font-serif font-bold italic tracking-wide min-w-[200px]">
                  Role
                </th>
                <th className="py-2.5 px-4 border border-slate-400 font-serif font-bold italic tracking-wide min-w-[300px] text-center">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {filteredRecords.length === 0 ? (
                // Display empty template rows 1, 2, 3, 4 matching user's Excel image exactly
                [1, 2, 3, 4].map((sn) => (
                  <tr key={sn} className="h-10 hover:bg-slate-50/40">
                    <td className="py-2 px-3.5 border border-slate-300 text-center font-serif text-slate-800">
                      {sn}
                    </td>
                    <td className="py-2 px-4 border border-slate-300"></td>
                    <td className="py-2 px-4 border border-slate-300"></td>
                    <td className="py-2 px-4 border border-slate-300"></td>
                    <td className="py-2 px-4 border border-slate-300"></td>
                  </tr>
                ))
              ) : (
                filteredRecords.map((rec, idx) => {
                  const expanded = isExpanded(rec.id, idx);
                  const isCopied = copiedId === rec.id;
                  return (
                    <React.Fragment key={rec.id}>
                      <tr className={`hover:bg-amber-50/40 transition-colors ${expanded ? 'bg-amber-50/30' : ''}`}>
                        {/* 1. S/N */}
                        <td className="py-2.5 px-3.5 border border-slate-300 text-center align-middle">
                          <span className="font-serif font-bold text-sm text-slate-900">{idx + 1}</span>
                        </td>

                        {/* 2. Date */}
                        <td className="py-2.5 px-4 border border-slate-300 whitespace-nowrap align-middle">
                          <span className="font-mono font-medium text-slate-800 text-xs">
                            {rec.dispatchDate}
                          </span>
                        </td>

                        {/* 3. Authorized person */}
                        <td className="py-2.5 px-4 border border-slate-300 align-middle">
                          <span className="font-bold text-slate-900">
                            {rec.authorizedPersonName || rec.sentBy || '—'}
                          </span>
                        </td>

                        {/* 4. Role */}
                        <td className="py-2.5 px-4 border border-slate-300 align-middle">
                          <span className="font-medium text-slate-800">
                            {rec.authorizedPersonRole || '—'}
                          </span>
                        </td>

                        {/* 5. Action */}
                        <td className="py-2.5 px-4 border border-slate-300 align-middle">
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            {/* Primary "Take Data" Button */}
                            <button
                              type="button"
                              onClick={() => setTakeDataRecord(rec)}
                              className="px-3 py-1 rounded-lg bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                              title="Take data: view specs, copy for Excel, or export CSV"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Take Data</span>
                              <span className="px-1.5 py-0.2 bg-white/20 rounded text-[10px] font-mono">
                                {rec.items?.length || 0}
                              </span>
                            </button>

                            {/* View / Hide Inline Specs */}
                            <button
                              type="button"
                              onClick={() => toggleExpanded(rec.id)}
                              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                                expanded
                                  ? 'bg-amber-100 border-amber-300 text-amber-900'
                                  : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                              }`}
                              title={expanded ? 'Hide inline items table' : 'View inline items table'}
                            >
                              {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                              <span>{expanded ? 'Hide' : 'Specs'}</span>
                            </button>

                            {/* Official Printable Transmittal Letter */}
                            <button
                              type="button"
                              onClick={() => setOfficialTransmittalRecord(rec)}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                              title="Print / View Official Transmittal Letter"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Letter</span>
                            </button>

                            {/* Attached Letter File (if present) */}
                            {rec.attachedLetter?.fileUrl ? (
                              <button
                                type="button"
                                onClick={() => setLetterPreviewRecord(rec)}
                                className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title={`View attached document: ${rec.attachedLetter.fileName}`}
                              >
                                <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                                <span>Doc</span>
                              </button>
                            ) : (
                              onUpdateRecord && (
                                <label
                                  className="p-1 rounded-lg bg-slate-50 hover:bg-indigo-50 text-slate-500 hover:text-indigo-700 border border-slate-200 text-xs cursor-pointer inline-flex items-center"
                                  title="Attach official letter file"
                                >
                                  <Upload className="w-3.5 h-3.5" />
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

                            {/* Copy Summary */}
                            <button
                              type="button"
                              onClick={() => handleCopySummary(rec)}
                              className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-600 cursor-pointer"
                              title="Copy archived document transmittal summary"
                            >
                              {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>

                            {/* Delete */}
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
                                  title="Delete dossier"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Inline Expanded Items Ledger */}
                      {expanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={5} className="p-4 border border-slate-300">
                            <div className="space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                                <div>
                                  <span className="text-xs font-bold text-slate-900">
                                    Dossier Specifications: {rec.referenceNo}
                                  </span>
                                  <span className="text-xs text-slate-500 ml-2">
                                    ({rec.items?.length || 0} items • Authorized by {rec.authorizedPersonName || rec.sentBy || 'DMD Specialist'})
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyDossierDataForExcel(rec)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                                    title="Copy table to paste directly into Excel"
                                  >
                                    <Copy className="w-3 h-3" />
                                    <span>Copy for Excel</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadDossierCSV(rec)}
                                    className="px-2.5 py-1 rounded-lg bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                                    title="Export archived document to CSV"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Export CSV</span>
                                  </button>
                                </div>
                              </div>

                              <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                                    <tr>
                                      <th className="py-2 px-3 border-r border-slate-200 w-10 text-center">#</th>
                                      <th className="py-2 px-3 border-r border-slate-200 w-16 text-center font-mono">S/N</th>
                                      <th className="py-2 px-4 border-r border-slate-200 min-w-[220px]">Equipment Item Name</th>
                                      <th className="py-2 px-3 border-r border-slate-200 w-28">Category</th>
                                      <th className="py-2 px-3 border-r border-slate-200 w-20 text-center">Qty</th>
                                      <th className="py-2 px-4 border-r border-slate-200 min-w-[140px]">Remarks</th>
                                      <th className="py-2 px-3 w-28 text-center">Specification</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200">
                                    {(rec.items || []).map((item, itemIdx) => (
                                      <tr key={item.id || itemIdx} className="hover:bg-slate-50">
                                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono text-slate-500">{itemIdx + 1}</td>
                                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-700">{item.sn || '—'}</td>
                                        <td className="py-2 px-4 border-r border-slate-200 font-bold text-slate-900">{item.itemName}</td>
                                        <td className="py-2 px-3 border-r border-slate-200">
                                          <span className="inline-flex px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200 rounded">
                                            {item.category || 'General'}
                                          </span>
                                        </td>
                                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-900">
                                          {item.quantity} {item.unit || 'PCS'}
                                        </td>
                                        <td className="py-2 px-4 border-r border-slate-200 text-slate-600">{item.remarks || '—'}</td>
                                        <td className="py-2 px-3 text-center">
                                          <button
                                            type="button"
                                            onClick={() => setSpecPreviewItem({ recordRef: rec.referenceNo, item })}
                                            className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <Eye className="w-2.5 h-2.5" />
                                            <span>View</span>
                                          </button>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Comprehensive Take Data Modal */}
      {takeDataRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setTakeDataRecord(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-[#0b132b] px-6 py-4 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Download className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold truncate">
                    Take Dossier Data — {takeDataRecord.referenceNo}
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5 truncate">
                    Authorized person: <span className="font-bold text-white">{takeDataRecord.authorizedPersonName || takeDataRecord.sentBy || 'Directorate of Medical Devices (DMD)'}</span>
                    {takeDataRecord.authorizedPersonRole ? ` • Role: ${takeDataRecord.authorizedPersonRole}` : ''} • Date: {takeDataRecord.dispatchDate}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTakeDataRecord(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Export & Copy Toolbar */}
            <div className="bg-slate-100 border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyDossierDataForExcel(takeDataRecord)}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                  title="Copy formatted spreadsheet table ready to paste directly into Excel"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy for Excel (TSV)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadDossierCSV(takeDataRecord)}
                  className="px-3.5 py-1.5 rounded-xl bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                  title="Download CSV file for this dossier"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const rec = takeDataRecord;
                    setTakeDataRecord(null);
                    setOfficialTransmittalRecord(rec);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                  title="View / Print Printable Official Letter"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Official Letter</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopySummary(takeDataRecord)}
                  className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  {copiedId === takeDataRecord.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === takeDataRecord.id ? 'Copied Summary' : 'Copy Summary'}</span>
                </button>
              </div>

              <span className="text-xs font-mono font-bold text-slate-700 bg-white border border-slate-200 px-3 py-1 rounded-xl shadow-2xs">
                {takeDataRecord.items?.length || 0} Equipment Item(s)
              </span>
            </div>

            {copiedTakeDataNotice && (
              <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-2 text-xs font-bold text-emerald-800 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600" />
                <span>{copiedTakeDataNotice}</span>
              </div>
            )}

            {/* Table of items */}
            <div className="flex-1 overflow-auto p-6 bg-slate-50">
              <table className="w-full text-left border-collapse text-xs bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs">
                <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 border border-slate-300 w-12 text-center">#</th>
                    <th className="py-2.5 px-3 border border-slate-300 w-20 text-center font-mono">S/N</th>
                    <th className="py-2.5 px-4 border border-slate-300 min-w-[240px]">Equipment Item Name</th>
                    <th className="py-2.5 px-4 border border-slate-300 w-32">Category</th>
                    <th className="py-2.5 px-3 border border-slate-300 w-24 text-center">Qty</th>
                    <th className="py-2.5 px-4 border border-slate-300 min-w-[160px]">Remarks</th>
                    <th className="py-2.5 px-4 border border-slate-300 w-32 text-center">Specification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(takeDataRecord.items || []).map((item, itemIdx) => (
                    <tr key={item.id || itemIdx} className="hover:bg-amber-50/30">
                      <td className="py-2.5 px-3 border border-slate-200 text-center font-mono text-slate-500">{itemIdx + 1}</td>
                      <td className="py-2.5 px-3 border border-slate-200 text-center font-mono font-bold text-slate-700">{item.sn || '—'}</td>
                      <td className="py-2.5 px-4 border border-slate-200 font-bold text-slate-900">{item.itemName}</td>
                      <td className="py-2.5 px-4 border border-slate-200">
                        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200 rounded">
                          {item.category || 'General'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 text-center font-mono font-bold text-slate-900">
                        {item.quantity} {item.unit || 'PCS'}
                      </td>
                      <td className="py-2.5 px-4 border border-slate-200 text-slate-600">{item.remarks || '—'}</td>
                      <td className="py-2.5 px-4 border border-slate-200 text-center">
                        <button
                          type="button"
                          onClick={() => setSpecPreviewItem({ recordRef: takeDataRecord.referenceNo, item })}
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

            {/* Modal Footer */}
            <div className="bg-white border-t border-slate-200 px-6 py-3 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                You can copy this data directly into Excel or export as CSV.
              </span>
              <button
                type="button"
                onClick={() => setTakeDataRecord(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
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
                  Procurement Received From DMD Dossier Transmittal — {officialTransmittalRecord.referenceNo}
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
                    OFFICIAL MEDICAL EQUIPMENT PROCUREMENT DOSSIER — RECEIVED FROM DMD
                  </h2>
                </div>
                <div className="text-right text-xs font-mono space-y-1">
                  <div>
                    <span className="font-bold">Dossier Ref:</span> {officialTransmittalRecord.referenceNo}
                  </div>
                  <div>
                    <span className="font-bold">Date Received:</span> {officialTransmittalRecord.dispatchDate}
                  </div>
                </div>
              </div>

              <div className="text-xs space-y-1.5">
                <p>
                  <span className="font-bold">Recipient:</span> {officialTransmittalRecord.recipientTeam || 'Procurement Team (PMD)'}
                </p>
                <p>
                  <span className="font-bold">Originating Entity:</span> {officialTransmittalRecord.sentBy || 'Directorate of Medical Devices (DMD)'}
                </p>
                {officialTransmittalRecord.authorizedPersonName && (
                  <p>
                    <span className="font-bold">Authorized Person:</span> {officialTransmittalRecord.authorizedPersonName}
                    {officialTransmittalRecord.authorizedPersonRole && (
                      <span className="text-slate-600"> ({officialTransmittalRecord.authorizedPersonRole})</span>
                    )}
                  </p>
                )}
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
                  'Please find enclosed the officially selected National Specification medical equipment items received from the Directorate of Medical Devices (DMD) for procurement requisition processing by the Procurement Team. Technical specifications for each item are verified against the National Spec Master.'}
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
                  <p className="font-bold text-slate-700">Authorized & Dispatched By (DMD):</p>
                  <div className="mt-8 border-t border-slate-400 pt-1.5 text-slate-800">
                    <p className="font-bold text-slate-900">
                      {officialTransmittalRecord.authorizedPersonName || officialTransmittalRecord.sentBy || 'Directorate of Medical Devices (DMD)'}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {officialTransmittalRecord.authorizedPersonRole || 'Directorate of Medical Devices (DMD)'}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Signature & Official Stamp</p>
                  </div>
                </div>
                <div>
                  <p className="font-bold text-slate-700">Received By (Procurement Team):</p>
                  <div className="mt-8 border-t border-slate-400 pt-1.5 text-slate-600">
                    <p className="font-semibold text-slate-700">Procurement Team (PMD)</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Signature & Official Stamp / Date</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Item Full Spec Preview Modal (Smart Square Excel View) */}
      {specPreviewItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSpecPreviewItem(null)}
        >
          <div
            className="bg-white border border-slate-400 rounded-none w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0b132b] px-5 py-3.5 text-white flex items-center justify-between gap-3 border-b border-slate-700">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-emerald-300">
                  {specPreviewItem.recordRef} • S/N #{specPreviewItem.item.sn} • {specPreviewItem.item.category || 'General'}
                </p>
                <h3 className="text-base font-bold truncate mt-0.5">{specPreviewItem.item.itemName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSpecPreviewItem(null)}
                className="p-1.5 rounded-none bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer border border-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 bg-slate-100">
              <SpecExcelSheet
                itemName={specPreviewItem.item.itemName}
                sn={specPreviewItem.item.sn}
                category={specPreviewItem.item.category}
                referenceNo={specPreviewItem.recordRef}
                specFields={specPreviewItem.item.specFields}
                fullSpecification={specPreviewItem.item.fullSpecification}
                copied={copiedId === `spec-${specPreviewItem.item.id}`}
                onCopy={() => {
                  const text =
                    specPreviewItem.item.specFields && specPreviewItem.item.specFields.length > 0
                      ? [
                          `Item: ${specPreviewItem.item.itemName}`,
                          `Ref: ${specPreviewItem.recordRef} | S/N: ${specPreviewItem.item.sn}`,
                          '',
                          ...specPreviewItem.item.specFields.map((sf) => `${sf.label}:\n${sf.value || '—'}`)
                        ].join('\n\n')
                      : specPreviewItem.item.fullSpecification || specPreviewItem.item.itemName;
                  try {
                    navigator.clipboard.writeText(text);
                    const id = `spec-${specPreviewItem.item.id}`;
                    setCopiedId(id);
                    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
                  } catch {}
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
