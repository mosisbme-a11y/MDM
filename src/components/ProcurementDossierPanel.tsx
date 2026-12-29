import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Send,
  FileText,
  Eye,
  Download,
  Copy,
  Check,
  Trash2,
  X,
  Paperclip,
  ChevronDown,
  ChevronUp,
  ArrowDownToLine
} from 'lucide-react';
import {
  ProcurementRequestRecord,
  ProcurementTeamItem,
  ProcurementTeamRecord,
  ProcurementWorkflowDossierMeta,
  ProcurementWorkflowKey
} from '../types';
import { formatNumber } from '../utils/formatters';

export interface WorkflowRoutingConfig {
  senderLabel: string;
  defaultReceiverKey: ProcurementWorkflowKey;
  defaultReceiverLabel: string;
  buttonLabel: string;
  receivers: Array<{
    workflowKey: ProcurementWorkflowKey;
    label: string;
    unitName: string;
    alsoDeliverToPmdInbox?: boolean;
  }>;
}

export const PROCUREMENT_WORKFLOW_ROUTING: Record<ProcurementWorkflowKey, WorkflowRoutingConfig> = {
  'moh-proc-request-epss': {
    senderLabel: 'MOH',
    defaultReceiverKey: 'proc-received-from-moh',
    defaultReceiverLabel: 'EPSS (Proc Received From MOH)',
    buttonLabel: 'Send to EPSS',
    receivers: [
      { workflowKey: 'proc-received-from-moh', label: 'EPSS — Proc Received From MOH', unitName: 'EPSS' },
      { workflowKey: 'dmd-to-pmd', label: 'PMD — DMD TO PMD', unitName: 'PMD' },
      { workflowKey: 'dmd-to-mxcd', label: 'MXCD — DMD TO MXCD', unitName: 'MXCD' }
    ]
  },
  'proc-received-from-moh': {
    senderLabel: 'EPSS',
    defaultReceiverKey: 'dmd-to-pmd',
    defaultReceiverLabel: 'PMD (DMD TO PMD)',
    buttonLabel: 'Forward Dossier',
    receivers: [
      { workflowKey: 'dmd-to-pmd', label: 'PMD — DMD TO PMD', unitName: 'PMD', alsoDeliverToPmdInbox: true },
      { workflowKey: 'dmd-to-mxcd', label: 'MXCD — DMD TO MXCD', unitName: 'MXCD' },
      { workflowKey: 'moh-proc-request-epss', label: 'MOH — MOH Proc Request TO EPSS', unitName: 'MOH' }
    ]
  },
  'dmd-to-pmd': {
    senderLabel: 'DMD',
    defaultReceiverKey: 'dmd-to-pmd',
    defaultReceiverLabel: 'PMD',
    buttonLabel: 'Send to PMD',
    receivers: [
      { workflowKey: 'dmd-to-pmd', label: 'PMD — Received from DMD', unitName: 'PMD', alsoDeliverToPmdInbox: true },
      { workflowKey: 'dmd-to-mxcd', label: 'MXCD — DMD TO MXCD', unitName: 'MXCD' },
      { workflowKey: 'proc-received-from-moh', label: 'EPSS — Proc Received From MOH', unitName: 'EPSS' }
    ]
  },
  'dmd-to-mxcd': {
    senderLabel: 'DMD',
    defaultReceiverKey: 'mxcd-to-dmd',
    defaultReceiverLabel: 'MXCD',
    buttonLabel: 'Send to MXCD',
    receivers: [
      { workflowKey: 'mxcd-to-dmd', label: 'MXCD — MXCD TO DMD', unitName: 'MXCD' },
      { workflowKey: 'dmd-to-pmd', label: 'PMD — DMD TO PMD', unitName: 'PMD', alsoDeliverToPmdInbox: true },
      { workflowKey: 'proc-received-from-moh', label: 'EPSS — Proc Received From MOH', unitName: 'EPSS' }
    ]
  },
  'mxcd-to-dmd': {
    senderLabel: 'MXCD',
    defaultReceiverKey: 'dmd-to-mxcd',
    defaultReceiverLabel: 'DMD',
    buttonLabel: 'Send to DMD',
    receivers: [
      { workflowKey: 'dmd-to-mxcd', label: 'DMD — DMD TO MXCD', unitName: 'DMD' },
      { workflowKey: 'dmd-to-pmd', label: 'PMD — DMD TO PMD', unitName: 'PMD', alsoDeliverToPmdInbox: true },
      { workflowKey: 'proc-received-from-moh', label: 'EPSS — Proc Received From MOH', unitName: 'EPSS' }
    ]
  },
  'facility-proc-request-epss': {
    senderLabel: 'Health Facility',
    defaultReceiverKey: 'proc-received-from-moh',
    defaultReceiverLabel: 'EPSS (Proc Received From MOH)',
    buttonLabel: 'Send to EPSS',
    receivers: [
      { workflowKey: 'proc-received-from-moh', label: 'EPSS — Proc Received From MOH', unitName: 'EPSS' },
      { workflowKey: 'moh-proc-request-epss', label: 'MOH — MOH Proc Request TO EPSS', unitName: 'MOH' },
      { workflowKey: 'dmd-to-pmd', label: 'PMD — DMD TO PMD', unitName: 'PMD' }
    ]
  }
};

export function isDossierRecord(rec: ProcurementRequestRecord): boolean {
  return rec.recordKind === 'dossier' && Boolean(rec.dossierMeta);
}

function buildDossierSummaryText(meta: ProcurementWorkflowDossierMeta): string {
  return [
    `PROCUREMENT DOSSIER: ${meta.dossierName}`,
    `Date: ${meta.dateSent}`,
    `From: ${meta.senderLabel} -> To: ${meta.receiverLabel}`,
    `Authorized Person: ${meta.authorizedPerson} (${meta.role})`,
    `Status: ${meta.status}`,
    `Items: ${meta.itemCount} | Total Value: ${formatNumber(meta.totalValue)}`,
    meta.note ? `Note: ${meta.note}` : '',
    meta.attachedLetter ? `Attached Letter: ${meta.attachedLetter.fileName}` : ''
  ]
    .filter(Boolean)
    .join('\n');
}

function exportDossierItemsToExcel(meta: ProcurementWorkflowDossierMeta) {
  const rows = meta.items || [];
  let data: Array<Record<string, string | number>> = [];

  if (meta.schemaType === 'costing-15col') {
    data = rows.map((r, i) => ({
      'S/N': r.sn || i + 1,
      'Item Description': r.itemName || '',
      'Unit': r.unit || '',
      'Currency': r.currency || '',
      'FOB Price': r.fobPrice ?? 0,
      'NBE': r.nbe ?? 0,
      'LC': r.lc ?? 0,
      'Freight': r.freight ?? 0,
      'Storage': r.storage ?? 0,
      'Custom': r.custom ?? 0,
      'Insurance': r.insurance ?? 0,
      'Provision 11%': r.provision11 ?? 0,
      'PMS 19.75%': r.pms1975 ?? 0,
      'Margin 10%': r.margin10 ?? 0,
      'Final Price': r.finalPrice ?? 0
    }));
  } else {
    data = rows.map((r, i) => ({
      'SN': r.sn || i + 1,
      'Item Name': r.itemName || '',
      'Category': r.category || '',
      'Unit': r.unit || '',
      'Ordered Qty': r.orderedQty ?? 0,
      'Unit Estimated Price in USD': r.unitEstimatedPriceUsd ?? 0,
      'PSM %': r.psmPercent ?? 0,
      'Unit Price Including PSM': r.unitPriceIncludingPsm ?? 0,
      'Total Estimated Price Including PSM': r.totalEstimatedPriceIncludingPsm ?? 0,
      'Beneficiary': r.beneficiary || '',
      'Specialty/Service/Kit Name': r.specialtyServiceKitName || '',
      'Source of Fund': r.sourceOfFund || '',
      'Year': r.year || ''
    }));
  }

  const ws = XLSX.utils.json_to_sheet(data.length > 0 ? data : [{ Info: 'No items attached' }]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dossier Items');
  const safeName = (meta.dossierName || 'Dossier')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42);
  XLSX.writeFile(wb, `${safeName}_${meta.dateSent || 'export'}.xlsx`);
}

export function buildDossierPairRecords(params: {
  senderWorkflowKey: ProcurementWorkflowKey;
  receiverWorkflowKey: ProcurementWorkflowKey;
  receiverUnitName: string;
  dossierName: string;
  authorizedPerson: string;
  role: string;
  dateSent: string;
  note?: string;
  attachedLetter?: ProcurementWorkflowDossierMeta['attachedLetter'];
  items: ProcurementRequestRecord[];
  schemaType: 'standard-13col' | 'costing-15col';
  alsoDeliverToPmdInbox?: boolean;
}): {
  senderRecord: ProcurementRequestRecord;
  receiverRecord: ProcurementRequestRecord | null;
  pmdInboxRecord: ProcurementTeamRecord | null;
} {
  const routing = PROCUREMENT_WORKFLOW_ROUTING[params.senderWorkflowKey];
  const senderLabel = routing.senderLabel;
  const receiverLabel = params.receiverUnitName;
  const dossierId = `pw-dossier-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const totalValue = params.items.reduce((sum, r) => {
    if (params.schemaType === 'costing-15col') {
      return sum + (Number(r.finalPrice) || 0);
    }
    return sum + (Number(r.totalEstimatedPriceIncludingPsm) || 0);
  }, 0);

  const strippedItems = params.items.map((item) => ({
    ...item,
    recordKind: 'item' as const,
    dossierMeta: undefined
  }));

  const makeBlankEnvelope = (
    id: string,
    workflowKey: ProcurementWorkflowKey,
    meta: ProcurementWorkflowDossierMeta
  ): ProcurementRequestRecord => ({
    id,
    workflowKey,
    recordKind: 'dossier',
    sn: '',
    itemName: meta.dossierName,
    category: meta.status,
    unit: '',
    orderedQty: meta.itemCount,
    unitEstimatedPriceUsd: 0,
    psmPercent: 0,
    unitPriceIncludingPsm: 0,
    totalEstimatedPriceIncludingPsm: meta.totalValue,
    beneficiary: meta.receiverLabel,
    specialtyServiceKitName: '',
    sourceOfFund: '',
    year: (meta.dateSent || '').slice(0, 4),
    uploadedAt: new Date().toISOString(),
    dossierMeta: meta
  });

  const senderMeta: ProcurementWorkflowDossierMeta = {
    dossierId,
    dossierName: params.dossierName.trim(),
    direction: 'sent',
    senderWorkflowKey: params.senderWorkflowKey,
    senderLabel,
    receiverWorkflowKey: params.receiverWorkflowKey,
    receiverLabel,
    authorizedPerson: params.authorizedPerson.trim(),
    role: params.role.trim(),
    dateSent: params.dateSent,
    status: `Sent to ${receiverLabel}`,
    note: params.note?.trim() || undefined,
    attachedLetter: params.attachedLetter,
    itemCount: strippedItems.length,
    totalValue,
    schemaType: params.schemaType,
    items: strippedItems
  };

  const senderRecord = makeBlankEnvelope(`${dossierId}-sent`, params.senderWorkflowKey, senderMeta);

  // Create a distinct Received copy in the target workflow (even if targeting the same workflowKey like DMD -> PMD)
  const receiverMeta: ProcurementWorkflowDossierMeta = {
    ...senderMeta,
    direction: 'received',
    status: `Received from ${senderLabel}`
  };
  const receiverRecord =
    params.receiverWorkflowKey !== params.senderWorkflowKey
      ? makeBlankEnvelope(`${dossierId}-recv`, params.receiverWorkflowKey, receiverMeta)
      : null;

  let pmdInboxRecord: ProcurementTeamRecord | null = null;
  if (params.alsoDeliverToPmdInbox) {
    const mappedItems: ProcurementTeamItem[] = strippedItems.map((it, idx) => ({
      id: `pt-${dossierId}-${idx}`,
      nationalSpecId: it.id,
      sn: it.sn || idx + 1,
      itemName: it.itemName,
      category: it.category || 'Procurement Request',
      quantity: it.orderedQty || 1,
      unit: it.unit || 'PCS',
      remarks: it.beneficiary ? `Beneficiary: ${it.beneficiary}` : it.remark || '',
      fullSpecification: [
        it.category ? `Category: ${it.category}` : '',
        it.sourceOfFund ? `Source of Fund: ${it.sourceOfFund}` : '',
        it.specialtyServiceKitName ? `Specialty/Kit: ${it.specialtyServiceKitName}` : '',
        it.totalEstimatedPriceIncludingPsm
          ? `Est. Total (incl. PSM): ${formatNumber(it.totalEstimatedPriceIncludingPsm)}`
          : '',
        it.finalPrice ? `Final Price: ${formatNumber(it.finalPrice)}` : ''
      ]
        .filter(Boolean)
        .join('\n')
    }));

    pmdInboxRecord = {
      id: `pmd-${dossierId}`,
      referenceNo: `${senderLabel}-PMD-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
      subject: params.dossierName.trim(),
      dispatchDate: params.dateSent,
      recipientTeam: 'Procurement Team (PMD)',
      sentBy: senderLabel,
      authorizedPersonName: params.authorizedPerson.trim(),
      authorizedPersonRole: params.role.trim(),
      coverNote: params.note?.trim() || `Transferred from ${senderLabel} (${strippedItems.length} item(s)).`,
      status: 'Sent to Procurement Team',
      items: mappedItems,
      attachedLetter: params.attachedLetter
        ? {
            fileName: params.attachedLetter.fileName,
            fileUrl: params.attachedLetter.fileUrl,
            mimeType: params.attachedLetter.mimeType,
            fileSize: params.attachedLetter.fileSize,
            uploadedAt: new Date().toISOString()
          }
        : undefined,
      createdAt: new Date().toISOString()
    };
  }

  return { senderRecord, receiverRecord, pmdInboxRecord };
}

interface ProcurementDossierPanelProps {
  workflowKey: ProcurementWorkflowKey;
  allRecords: ProcurementRequestRecord[];
  onDeleteDossier?: (id: string) => void;
  onLoadDossierItems?: (items: ProcurementRequestRecord[], dossierName: string) => void;
  onOpenSendModal?: () => void;
  sendButtonLabel?: string;
}

export const ProcurementDossierPanel: React.FC<ProcurementDossierPanelProps> = ({
  workflowKey,
  allRecords,
  onDeleteDossier,
  onLoadDossierItems,
  onOpenSendModal,
  sendButtonLabel
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const [directionFilter, setDirectionFilter] = useState<'all' | 'sent' | 'received'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewDossier, setPreviewDossier] = useState<ProcurementRequestRecord | null>(null);

  const routing = PROCUREMENT_WORKFLOW_ROUTING[workflowKey];

  const dossiers = useMemo(() => {
    return allRecords
      .filter((r) => isDossierRecord(r) && r.workflowKey === workflowKey)
      .sort((a, b) => {
        const da = a.dossierMeta?.dateSent || a.uploadedAt || '';
        const db = b.dossierMeta?.dateSent || b.uploadedAt || '';
        return db.localeCompare(da);
      });
  }, [allRecords, workflowKey]);

  const sentCount = useMemo(
    () => dossiers.filter((d) => d.dossierMeta?.direction === 'sent').length,
    [dossiers]
  );
  const receivedCount = useMemo(
    () => dossiers.filter((d) => d.dossierMeta?.direction === 'received').length,
    [dossiers]
  );

  const visibleDossiers = useMemo(() => {
    if (directionFilter === 'all') return dossiers;
    return dossiers.filter((d) => d.dossierMeta?.direction === directionFilter);
  }, [dossiers, directionFilter]);

  const handleCopy = (dossier: ProcurementRequestRecord) => {
    if (!dossier.dossierMeta) return;
    try {
      navigator.clipboard.writeText(buildDossierSummaryText(dossier.dossierMeta));
      setCopiedId(dossier.id);
      setTimeout(() => setCopiedId((prev) => (prev === dossier.id ? null : prev)), 2000);
    } catch {}
  };

  return (
    <div className="bg-white border border-slate-300 rounded-none overflow-hidden">
      {/* Header Bar */}
      <div className="bg-slate-50 border-b border-slate-300 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((p) => !p)}
          className="flex items-center gap-2 text-xs font-extrabold text-slate-900 uppercase tracking-wider cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5 text-slate-700" />
          <span>Sent &amp; Received Dossiers</span>
          <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 bg-slate-200 text-slate-800 border border-slate-300 rounded-none tabular-nums">
            {dossiers.length}
          </span>
          {isOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
          )}
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {dossiers.length > 0 && (
            <div className="inline-flex border border-slate-300 bg-white">
              {(
                [
                  { id: 'all', label: `All (${dossiers.length})` },
                  { id: 'sent', label: `Sent (${sentCount})` },
                  { id: 'received', label: `Received (${receivedCount})` }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDirectionFilter(tab.id)}
                  className={`px-2 py-1 text-[10px] font-bold cursor-pointer transition border-r last:border-r-0 border-slate-300 ${
                    directionFilter === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {onOpenSendModal && (
            <button
              type="button"
              onClick={onOpenSendModal}
              className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-none inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Send className="w-3 h-3" />
              <span>{sendButtonLabel || routing.buttonLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* Exact Dossier Table Format matching screenshot */}
      {isOpen && (
        <div className="p-3 bg-white">
          {visibleDossiers.length === 0 ? (
            <div className="py-5 px-4 text-center border border-dashed border-slate-300 bg-slate-50/50 text-xs text-slate-500">
              No dossiers recorded yet. Click <strong className="text-slate-800">{sendButtonLabel || routing.buttonLabel}</strong> to create and transmit a named dossier.
            </div>
          ) : (
            <div className="overflow-x-auto bg-white">
              <table className="w-full border-collapse text-left text-xs bg-white border border-slate-900">
                <thead>
                  <tr className="bg-slate-100 text-slate-950 font-bold italic text-xs select-none">
                    <th className="py-2 px-3 w-12 border border-slate-900 text-center">S/N</th>
                    <th className="py-2 px-3 border border-slate-900 whitespace-nowrap">Date</th>
                    <th className="py-2 px-3 border border-slate-900 min-w-[200px]">Dossier Name</th>
                    <th className="py-2 px-3 border border-slate-900">Authorized Person</th>
                    <th className="py-2 px-3 border border-slate-900">Role</th>
                    <th className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap">Status</th>
                    <th className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="font-medium text-slate-900">
                  {visibleDossiers.map((dossier, idx) => {
                    const meta = dossier.dossierMeta!;
                    const isSent = meta.direction === 'sent';
                    const isCopied = copiedId === dossier.id;
                    return (
                      <tr
                        key={dossier.id}
                        className="bg-white hover:bg-slate-50 transition-colors"
                      >
                        <td className="py-2 px-3 border border-slate-900 text-center font-mono font-bold tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 border border-slate-900 whitespace-nowrap font-mono text-slate-800">
                          {meta.dateSent || '-'}
                        </td>
                        <td className="py-2 px-3 border border-slate-900 font-bold text-slate-950">
                          <div>{meta.dossierName}</div>
                          <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[10px] font-normal text-slate-600">
                            <span>{formatNumber(meta.itemCount)} item{meta.itemCount === 1 ? '' : 's'}</span>
                            <span>&middot;</span>
                            <span>{meta.senderLabel} &rarr; {meta.receiverLabel}</span>
                            {meta.attachedLetter?.fileName && (
                              <span className="inline-flex items-center gap-1 text-amber-800 font-medium">
                                <Paperclip className="w-2.5 h-2.5" />
                                {meta.attachedLetter.fileName}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 border border-slate-900 text-slate-900">
                          {meta.authorizedPerson || '-'}
                        </td>
                        <td className="py-2 px-3 border border-slate-900 text-slate-800">
                          {meta.role || '-'}
                        </td>
                        <td className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 text-[10px] font-bold border rounded-none ${
                              isSent
                                ? 'bg-blue-50 text-blue-900 border-blue-400'
                                : 'bg-emerald-50 text-emerald-900 border-emerald-500'
                            }`}
                          >
                            {meta.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewDossier(dossier)}
                              className="px-2 py-1 bg-slate-900 hover:bg-slate-700 text-white text-[10px] font-bold rounded-none inline-flex items-center gap-1 cursor-pointer"
                              title="View dossier items"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => exportDossierItemsToExcel(meta)}
                              className="px-2 py-1 bg-[#1d6f42] hover:bg-[#165934] text-white text-[10px] font-bold rounded-none inline-flex items-center gap-1 cursor-pointer"
                              title="Download dossier Excel"
                            >
                              <Download className="w-3 h-3" />
                              <span>Excel</span>
                            </button>
                            {onLoadDossierItems && meta.items && meta.items.length > 0 && (
                              <button
                                type="button"
                                onClick={() => onLoadDossierItems(meta.items, meta.dossierName)}
                                className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-400 text-[10px] font-bold rounded-none inline-flex items-center gap-1 cursor-pointer"
                                title="Load these dossier rows into the table below"
                              >
                                <ArrowDownToLine className="w-3 h-3" />
                                <span>Load</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopy(dossier)}
                              className="p-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-none cursor-pointer"
                              title="Copy summary"
                            >
                              {isCopied ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                            {onDeleteDossier && (
                              <button
                                type="button"
                                onClick={() => onDeleteDossier(dossier.id)}
                                className="p-1 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-700 border border-slate-300 hover:border-rose-300 rounded-none cursor-pointer"
                                title="Delete dossier"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Dossier Excel Preview Modal */}
      {previewDossier?.dossierMeta && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewDossier(null)}
        >
          <div
            className="bg-white border border-slate-900 rounded-none w-full max-w-6xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0b132b] px-5 py-3.5 text-white flex items-center justify-between gap-3 border-b border-slate-700">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-emerald-300">
                  {previewDossier.dossierMeta.dateSent} &middot; {previewDossier.dossierMeta.senderLabel} &rarr; {previewDossier.dossierMeta.receiverLabel} &middot; {previewDossier.dossierMeta.status}
                </div>
                <h3 className="text-base font-bold truncate mt-0.5">
                  {previewDossier.dossierMeta.dossierName}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => exportDossierItemsToExcel(previewDossier.dossierMeta!)}
                  className="px-3 py-1.5 bg-[#1d6f42] hover:bg-[#165934] text-white text-xs font-bold rounded-none inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDossier(null)}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 rounded-none cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Metadata strip */}
            <div className="grid grid-cols-1 sm:grid-cols-4 border-b border-slate-900 bg-slate-50 text-xs">
              <div className="p-2.5 border-b sm:border-b-0 sm:border-r border-slate-300">
                <div className="text-[10px] font-bold uppercase text-slate-500">Authorized Person</div>
                <div className="font-bold text-slate-900">{previewDossier.dossierMeta.authorizedPerson || '-'}</div>
              </div>
              <div className="p-2.5 border-b sm:border-b-0 sm:border-r border-slate-300">
                <div className="text-[10px] font-bold uppercase text-slate-500">Role</div>
                <div className="font-bold text-slate-900">{previewDossier.dossierMeta.role || '-'}</div>
              </div>
              <div className="p-2.5 border-b sm:border-b-0 sm:border-r border-slate-300">
                <div className="text-[10px] font-bold uppercase text-slate-500">Items / Total Value</div>
                <div className="font-bold text-slate-900 font-mono tabular-nums">
                  {formatNumber(previewDossier.dossierMeta.itemCount)} items &middot; {formatNumber(previewDossier.dossierMeta.totalValue)}
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Official Letter</div>
                {previewDossier.dossierMeta.attachedLetter ? (
                  <a
                    href={previewDossier.dossierMeta.attachedLetter.fileUrl}
                    download={previewDossier.dossierMeta.attachedLetter.fileName}
                    className="inline-flex items-center gap-1 font-bold text-emerald-800 hover:underline truncate max-w-full"
                  >
                    <Paperclip className="w-3 h-3 shrink-0" />
                    <span className="truncate">{previewDossier.dossierMeta.attachedLetter.fileName}</span>
                  </a>
                ) : (
                  <div className="text-slate-400">None attached</div>
                )}
              </div>
            </div>

            {previewDossier.dossierMeta.note && (
              <div className="px-4 py-2 bg-amber-50/70 border-b border-slate-300 text-xs text-slate-800">
                <span className="font-bold text-amber-900">Note: </span>
                {previewDossier.dossierMeta.note}
              </div>
            )}

            {/* Square Excel Items Table */}
            <div className="flex-1 overflow-auto p-3 bg-slate-100">
              <table className="w-full border-collapse text-left text-xs bg-white border border-slate-900">
                <thead>
                  {previewDossier.dossierMeta.schemaType === 'costing-15col' ? (
                    <tr className="bg-[#1d6f42] text-white font-bold text-[11px] uppercase">
                      <th className="py-2 px-2 border border-slate-700 text-center">S/N</th>
                      <th className="py-2 px-2.5 border border-slate-700 min-w-[200px]">Item Description</th>
                      <th className="py-2 px-2 border border-slate-700 text-center">Unit</th>
                      <th className="py-2 px-2 border border-slate-700 text-center">Curr</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">FOB</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">NBE</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">LC</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Freight</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Storage</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Custom</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Insurance</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Prov 11%</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">PMS 19.75%</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Margin 10%</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Final Price</th>
                    </tr>
                  ) : (
                    <tr className="bg-[#1d6f42] text-white font-bold text-[11px] uppercase">
                      <th className="py-2 px-2 border border-slate-700 text-center">SN</th>
                      <th className="py-2 px-2.5 border border-slate-700 min-w-[200px]">Item Name</th>
                      <th className="py-2 px-2 border border-slate-700">Category</th>
                      <th className="py-2 px-2 border border-slate-700 text-center">Unit</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Qty</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Unit USD</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">PSM %</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Unit w/ PSM</th>
                      <th className="py-2 px-2 border border-slate-700 text-right">Total w/ PSM</th>
                      <th className="py-2 px-2 border border-slate-700">Beneficiary</th>
                      <th className="py-2 px-2 border border-slate-700">Source of Fund</th>
                      <th className="py-2 px-2 border border-slate-700 text-center">Year</th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {previewDossier.dossierMeta.items.map((it, i) =>
                    previewDossier.dossierMeta!.schemaType === 'costing-15col' ? (
                      <tr key={it.id || i} className="odd:bg-white even:bg-slate-50/70">
                        <td className="py-1.5 px-2 border border-slate-300 text-center font-mono">{it.sn || i + 1}</td>
                        <td className="py-1.5 px-2.5 border border-slate-300 font-semibold">{it.itemName}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-center">{it.unit}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-center">{it.currency}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.fobPrice || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.nbe || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.lc || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.freight || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.storage || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.custom || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.insurance || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.provision11 || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.pms1975 || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.margin10 || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono font-bold tabular-nums">{formatNumber(it.finalPrice || 0)}</td>
                      </tr>
                    ) : (
                      <tr key={it.id || i} className="odd:bg-white even:bg-slate-50/70">
                        <td className="py-1.5 px-2 border border-slate-300 text-center font-mono">{it.sn || i + 1}</td>
                        <td className="py-1.5 px-2.5 border border-slate-300 font-semibold">{it.itemName}</td>
                        <td className="py-1.5 px-2 border border-slate-300">{it.category}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-center">{it.unit}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.orderedQty || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.unitEstimatedPriceUsd || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{it.psmPercent || 0}%</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">{formatNumber(it.unitPriceIncludingPsm || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono font-bold tabular-nums">{formatNumber(it.totalEstimatedPriceIncludingPsm || 0)}</td>
                        <td className="py-1.5 px-2 border border-slate-300">{it.beneficiary}</td>
                        <td className="py-1.5 px-2 border border-slate-300">{it.sourceOfFund}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-center font-mono">{it.year}</td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface SendProcurementDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  workflowKey: ProcurementWorkflowKey;
  schemaType: 'standard-13col' | 'costing-15col';
  itemsToSend: ProcurementRequestRecord[];
  selectedCount: number;
  currentUserName?: string;
  onConfirmSend: (payload: {
    senderRecord: ProcurementRequestRecord;
    receiverRecord: ProcurementRequestRecord | null;
    pmdInboxRecord: ProcurementTeamRecord | null;
    summaryMessage: string;
  }) => void;
}

export const SendProcurementDossierModal: React.FC<SendProcurementDossierModalProps> = ({
  isOpen,
  onClose,
  workflowKey,
  schemaType,
  itemsToSend,
  selectedCount,
  currentUserName = '',
  onConfirmSend
}) => {
  const routing = PROCUREMENT_WORKFLOW_ROUTING[workflowKey];
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [receiverIdx, setReceiverIdx] = useState(0);
  const [dossierName, setDossierName] = useState('');
  const [authorizedPerson, setAuthorizedPerson] = useState(currentUserName);
  const [role, setRole] = useState(`${routing.senderLabel} Authorized Officer`);
  const [dateSent, setDateSent] = useState(() => new Date().toISOString().split('T')[0]);
  const [note, setNote] = useState('');
  const [attachedLetter, setAttachedLetter] = useState<ProcurementWorkflowDossierMeta['attachedLetter']>(undefined);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedReceiver = routing.receivers[receiverIdx] || routing.receivers[0];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeText =
      file.size < 1024
        ? `${file.size} B`
        : file.size < 1024 * 1024
        ? `${(file.size / 1024).toFixed(1)} KB`
        : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
    const reader = new FileReader();
    reader.onload = () => {
      setAttachedLetter({
        fileName: file.name,
        fileUrl: String(reader.result || ''),
        mimeType: file.type || 'application/octet-stream',
        fileSize: sizeText
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dossierName.trim()) {
      setErrorMsg('Dossier Name is required.');
      return;
    }
    if (!authorizedPerson.trim()) {
      setErrorMsg('Authorized Person name is required.');
      return;
    }
    if (!role.trim()) {
      setErrorMsg('Role / Title is required.');
      return;
    }
    if (itemsToSend.length === 0) {
      setErrorMsg('Add or select at least one row before sending a dossier.');
      return;
    }

    const { senderRecord, receiverRecord, pmdInboxRecord } = buildDossierPairRecords({
      senderWorkflowKey: workflowKey,
      receiverWorkflowKey: selectedReceiver.workflowKey,
      receiverUnitName: selectedReceiver.unitName,
      dossierName,
      authorizedPerson,
      role,
      dateSent,
      note,
      attachedLetter,
      items: itemsToSend,
      schemaType,
      alsoDeliverToPmdInbox: selectedReceiver.alsoDeliverToPmdInbox
    });

    onConfirmSend({
      senderRecord,
      receiverRecord,
      pmdInboxRecord,
      summaryMessage: `Sent dossier "${dossierName.trim()}" (${itemsToSend.length} item${itemsToSend.length === 1 ? '' : 's'}) from ${routing.senderLabel} to ${selectedReceiver.unitName}.`
    });

    setDossierName('');
    setNote('');
    setAttachedLetter(undefined);
    setErrorMsg(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-900 rounded-none w-full max-w-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0b132b] px-5 py-3.5 text-white flex items-center justify-between gap-3 border-b border-slate-700">
          <div className="flex items-center gap-2.5 min-w-0">
            <Send className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">
                Send Dossier &mdash; {routing.senderLabel} &rarr; {selectedReceiver.unitName}
              </h3>
              <p className="text-[11px] text-slate-300 font-mono">
                {selectedCount > 0
                  ? `${formatNumber(selectedCount)} selected row(s)`
                  : `${formatNumber(itemsToSend.length)} filtered row(s)`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 rounded-none cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          {errorMsg && (
            <div className="p-2.5 bg-rose-50 border border-rose-300 text-rose-800 font-semibold">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
              Dossier Name *
            </label>
            <input
              type="text"
              required
              value={dossierName}
              onChange={(e) => {
                setDossierName(e.target.value);
                setErrorMsg(null);
              }}
              placeholder={`e.g. ${routing.senderLabel} Batch Request ${new Date().getFullYear()}`}
              className="w-full px-3 py-2 border border-slate-400 rounded-none text-xs font-semibold text-slate-900 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                Sender
              </label>
              <div className="px-3 py-2 bg-slate-100 border border-slate-300 font-bold text-slate-800">
                {routing.senderLabel}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                Receiver *
              </label>
              <select
                value={receiverIdx}
                onChange={(e) => setReceiverIdx(Number(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-400 rounded-none font-semibold text-slate-900 focus:outline-none focus:border-emerald-700 cursor-pointer"
              >
                {routing.receivers.map((r, i) => (
                  <option key={`${r.workflowKey}-${r.unitName}`} value={i}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                Authorized Person *
              </label>
              <input
                type="text"
                required
                value={authorizedPerson}
                onChange={(e) => {
                  setAuthorizedPerson(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Full name"
                className="w-full px-3 py-2 border border-slate-400 rounded-none text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                Role / Title *
              </label>
              <input
                type="text"
                required
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="e.g. Director / Biomedical Engineer"
                className="w-full px-3 py-2 border border-slate-400 rounded-none text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                Date *
              </label>
              <input
                type="date"
                required
                value={dateSent}
                onChange={(e) => setDateSent(e.target.value)}
                className="w-full px-3 py-2 border border-slate-400 rounded-none text-xs font-mono text-slate-900 focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                Official Letter (Optional)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-400 rounded-none text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer truncate"
              >
                <Paperclip className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {attachedLetter ? attachedLetter.fileName : 'Attach Letter / PDF'}
                </span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
              Note / Subject (Optional)
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional official remarks included with the dossier..."
              className="w-full px-3 py-2 border border-slate-400 rounded-none text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-none font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-none font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Dossier</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
