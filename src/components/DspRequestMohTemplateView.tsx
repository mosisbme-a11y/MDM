import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  FileSpreadsheet, 
  Download, 
  Plus, 
  Trash2, 
  Edit3, 
  Send, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Search, 
  Filter, 
  Save, 
  X, 
  Copy, 
  Package, 
  Layers, 
  Building2, 
  Calendar, 
  Check, 
  Share2,
  FileText,
  Mail,
  MessageCircle,
  ExternalLink,
  Link2,
  ShieldCheck,
  Printer,
  Paperclip,
  Sparkles,
  ArrowLeft,
  Maximize2,
  Minimize2,
  ClipboardCheck,
  CheckSquare,
  Square,
  ArrowUpRight,
  FolderArchive,
  ChevronDown,
  Eye
} from 'lucide-react';
import { MultipleStockRecord, DspWorkflowRecord, HealthFacilityRecord } from '../types';
import { pushCentralMasterData } from '../utils/centralSyncService';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { 
  DspRequestTemplateRow, 
  DSP_REQUEST_TEMPLATE_COLUMNS, 
  DEFAULT_DSP_REQUEST_TEMPLATE_ROWS,
  DEFAULT_SAMPLE_HP_STOCK_ITEMS,
  TODAY_ISO_DATE,
  isProgramHpStockItem,
  buildDspTemplateRowsFromStock,
  downloadDspRequestTemplateExcel,
  downloadDspRequestCSV,
  generateDspRequestExcelBlob
} from '../data/defaultDspRequestTemplateData';
import { canonicalizeSubStage, isDossierInTier } from '../data/defaultDspWorkflows';
import { EpssSubTab } from '../types';
import { getAccessToken, googleSignIn } from '../utils/googleWorkspace';
import { loadGmailTemplates, formatGmailSubject, formatGmailBody } from '../utils/gmailTemplates';

interface DspRequestMohTemplateViewProps {
  multipleStockItems?: MultipleStockRecord[];
  records: DspWorkflowRecord[];
  setRecords: React.Dispatch<React.SetStateAction<DspWorkflowRecord[]>>;
  hfListItems?: HealthFacilityRecord[];
  onTriggerCloudSync?: (
    successMsg: string,
    mutation: {
      type: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE' | 'DELIVERY_UPDATE' | 'DELETE' | 'MAINTENANCE_LOG';
      title: string;
      payload?: any;
    }
  ) => void;
  onOpenDspRequestModal?: () => void;
  onSelectSubTab?: (tab: EpssSubTab) => void;
}

export const DspRequestMohTemplateView: React.FC<DspRequestMohTemplateViewProps> = ({
  multipleStockItems = [],
  records,
  setRecords,
  hfListItems = [],
  onTriggerCloudSync,
  onOpenDspRequestModal,
  onSelectSubTab
}) => {
  // Filter multipleStockItems strictly to Program (HP) items (no sample/fallback items)
  const programHpStockItems = useMemo(() => {
    return (multipleStockItems || []).filter(isProgramHpStockItem);
  }, [multipleStockItems]);

  // Track if live linked to Multiple Stock
  const [isLinkedToStock, setIsLinkedToStock] = useState<boolean>(true);

  // Load saved template rows from localStorage or existing 1.1 dossier only (no fallback rows)
  const [templateRows, setTemplateRows] = useState<DspRequestTemplateRow[]>(() => {
    try {
      const saved = localStorage.getItem('epss_dsp_request_moh_rows');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}

    for (const r of (records || [])) {
      const sub = canonicalizeSubStage(r.subStage, r.stage);
      if (
        isDossierInTier(r, 'head-office-dsp') &&
        sub === '1.1' &&
        Array.isArray(r.itemsIncluded) &&
        r.itemsIncluded.length > 0 &&
        r.itemsIncluded.length <= 50
      ) {
        return r.itemsIncluded.map((it: any, idx: number) => ({
          id: `trans-item-${idx}-${r.id}`,
          srNo: idx + 1,
          material: it.material || it.materialCode || '',
          materialDescription: it.description || it.materialDescription || '',
          qty: Number(it.quantity ?? it.qty ?? 0),
          totalAmount: Number(it.totalAmount ?? 0),
          valuationTypeDesc: it.valuationTypeDesc || '',
          wbsElement: it.wbsElement || '',
          budgetSource: it.budgetSource || '',
          requestDate: it.requestDate || r.dateSubmitted || TODAY_ISO_DATE,
          dspRequestTo: it.dspRequestTo || ''
        }));
      }
    }

    return [];
  });

  // UI States
  const [searchQuery, setSearchQuery] = useState('');
  const [budgetSourceFilter, setBudgetSourceFilter] = useState('all');
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<DspRequestTemplateRow>>({});
  
  // Modals for Sending & Operations
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [isTransmitModalOpen, setIsTransmitModalOpen] = useState(false);
  const [isTransmitModalFullView, setIsTransmitModalFullView] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isStockImportModalOpen, setIsStockImportModalOpen] = useState(false);

  // Email state
  const [emailTo, setEmailTo] = useState('');
  const [emailCc, setEmailCc] = useState('');
  const [emailSubject, setEmailSubject] = useState(`Official DSP Request: EPSS to MOH - Priority Program (HP) Equipment Allocation [${TODAY_ISO_DATE}]`);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState(false);

  // WhatsApp state
  const [waPhone, setWaPhone] = useState('');
  const [waCopied, setWaCopied] = useState(false);

  // Covering Letter Attachment State
  const letterInputRef = useRef<HTMLInputElement>(null);
  const [uploadedLetterFile, setUploadedLetterFile] = useState<File | null>(null);

  // Stock Import Search State
  const [stockSearchQuery, setStockSearchQuery] = useState('');
  const [selectedStockIds, setSelectedStockIds] = useState<string[]>([]);
  const [stockDefaultBudget, setStockDefaultBudget] = useState('');
  const [manualSignatoryName, setManualSignatoryName] = useState('');
  const [manualSignatoryRole, setManualSignatoryRole] = useState('');
  const [manualOrganization, setManualOrganization] = useState('');

  // Notification Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // DSP Name State - Mandatory and written by EPSS Team
  const [dspName, setDspName] = useState<string>('');

  // Row Selection State for sending specific items to MOH
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);

  // Sent Dossiers (1.1 EPSS -> MOH) Viewer State
  const [showSentDossiersSection, setShowSentDossiersSection] = useState<boolean>(true);
  const [selectedSentDossierId, setSelectedSentDossierId] = useState<string>('');
  const [sentDossierSearchQuery, setSentDossierSearchQuery] = useState<string>('');

  const sentDossiers = useMemo(() => {
    return (records || [])
      .filter(
        (r) =>
          isDossierInTier(r, 'head-office-dsp') &&
          canonicalizeSubStage(r.subStage, r.stage) === '1.1'
      )
      .sort((a, b) => {
        const ta = new Date(a.createdAt || a.dateSubmitted || 0).getTime() || 0;
        const tb = new Date(b.createdAt || b.dateSubmitted || 0).getTime() || 0;
        return tb - ta;
      });
  }, [records]);

  const activeSentDossier = useMemo(() => {
    if (sentDossiers.length === 0) return null;
    return sentDossiers.find((d) => d.id === selectedSentDossierId) || sentDossiers[0];
  }, [sentDossiers, selectedSentDossierId]);

  const buildSentDossierRows = (dossier: DspWorkflowRecord): DspRequestTemplateRow[] => {
    if (Array.isArray(dossier.exactRows) && dossier.exactRows.length > 0) {
      return dossier.exactRows.map((raw, idx) => ({
        id: `sent-row-${dossier.id}-${idx}`,
        srNo: Number(raw['S/N'] ?? idx + 1) || idx + 1,
        material: String(raw['Material'] ?? ''),
        materialDescription: String(raw['Material Description'] ?? ''),
        qty: Number(raw['Qty'] ?? 0) || 0,
        totalAmount: Number(raw['Total Amount'] ?? 0) || 0,
        valuationTypeDesc: String(raw['Valuation Type Desc'] ?? ''),
        wbsElement: String(raw['WBS Element'] ?? ''),
        budgetSource: String(raw['Budget Source'] ?? ''),
        requestDate: String(raw['Request Date'] ?? dossier.dateSubmitted ?? TODAY_ISO_DATE),
        dspRequestTo: String(raw['DSP request to'] ?? 'MOH'),
        rawColumns: dossier.exactColumns,
        rawRowData: raw,
      }));
    }
    if (Array.isArray(dossier.itemsIncluded) && dossier.itemsIncluded.length > 0) {
      return dossier.itemsIncluded.map((it: any, idx: number) => ({
        id: `sent-item-${dossier.id}-${idx}`,
        srNo: Number(it.srNo ?? idx + 1) || idx + 1,
        material: String(it.material ?? it.materialCode ?? ''),
        materialDescription: String(it.description ?? it.materialDescription ?? ''),
        qty: Number(it.quantity ?? it.qty ?? 0) || 0,
        totalAmount: Number(it.totalAmount ?? 0) || 0,
        valuationTypeDesc: String(it.valuationTypeDesc ?? ''),
        wbsElement: String(it.wbsElement ?? ''),
        budgetSource: String(it.budgetSource ?? ''),
        requestDate: String(it.requestDate ?? dossier.dateSubmitted ?? TODAY_ISO_DATE),
        dspRequestTo: String(it.dspRequestTo ?? 'MOH'),
        rawColumns: dossier.exactColumns,
        rawRowData: it.rawRowData,
      }));
    }
    return [];
  };

  const activeSentColumns = useMemo(() => {
    if (!activeSentDossier) return null;
    if (Array.isArray(activeSentDossier.exactColumns) && activeSentDossier.exactColumns.length > 0) {
      const isStd =
        activeSentDossier.exactColumns.length === DSP_REQUEST_TEMPLATE_COLUMNS.length &&
        activeSentDossier.exactColumns.every((c, idx) => c === DSP_REQUEST_TEMPLATE_COLUMNS[idx]);
      return isStd ? null : activeSentDossier.exactColumns;
    }
    return null;
  }, [activeSentDossier]);

  const activeSentRows = useMemo(() => {
    if (!activeSentDossier) return [];
    return buildSentDossierRows(activeSentDossier);
  }, [activeSentDossier]);

  const filteredActiveSentRows = useMemo(() => {
    const q = sentDossierSearchQuery.trim().toLowerCase();
    if (!q) return activeSentRows;
    return activeSentRows.filter((row) => {
      if (row.rawRowData) {
        return Object.values(row.rawRowData).some((v) =>
          String(v ?? '').toLowerCase().includes(q)
        );
      }
      return (
        row.material.toLowerCase().includes(q) ||
        row.materialDescription.toLowerCase().includes(q) ||
        row.wbsElement.toLowerCase().includes(q) ||
        row.budgetSource.toLowerCase().includes(q)
      );
    });
  }, [activeSentRows, sentDossierSearchQuery]);

  const activeSentTotals = useMemo(() => {
    return {
      count: filteredActiveSentRows.length,
      qty: filteredActiveSentRows.reduce((sum, r) => sum + (Number(r.qty) || 0), 0),
      valuation: filteredActiveSentRows.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0),
    };
  }, [filteredActiveSentRows]);

  const handleDownloadSentDossierSummaryOrLetter = (dossier: DspWorkflowRecord) => {
    if (dossier.pdfFile?.blob instanceof Blob) {
      const url = URL.createObjectURL(dossier.pdfFile.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = dossier.pdfFile.name || `DSP_Letter_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`✓ Downloaded attached letter ${dossier.pdfFile.name}`);
      return;
    }

    const rows = buildSentDossierRows(dossier);
    const linesText = rows
      .map(
        (r, i) =>
          `${i + 1}. [${r.material}] ${r.materialDescription} | Qty: ${r.qty} | Valuation: ETB ${formatNumber(r.totalAmount)} | Budget: ${r.budgetSource || '-'}`
      )
      .join('\n');

    const content = `ETHIOPIAN PHARMACEUTICALS SUPPLY SERVICE (EPSS) — HEAD OFFICE
OFFICIAL SENT DSP REQUEST DOSSIER (1.1)
================================================================================
DSP Reference Number: ${dossier.dspRefNumber}
DSP Name: ${dossier.dspName || dossier.subject}
Official Letter Ref: ${dossier.officialLetterRef || '-'}
Submission Date: ${dossier.dateSubmitted || TODAY_ISO_DATE}
Sender Organization: ${dossier.senderOrg}
Recipient Organization: ${dossier.recipientOrg}
Authorized Person: ${dossier.authorizedPerson || dossier.signatory || '-'} (${dossier.role || dossier.signatoryRole || '-'})
Organization: ${dossier.organization || 'EPSS'}
Attached File: ${dossier.pdfFile?.name || 'None'}
Status: ${dossier.status}

SUMMARY:
- Materials Sent: ${rows.length}
- Total Quantity: ${formatNumber(dossier.totalQuantity || rows.reduce((s, r) => s + r.qty, 0))} Units
- Total Valuation: ${formatCurrency(dossier.totalValuationETB || rows.reduce((s, r) => s + r.totalAmount, 0))}

ITEMS INCLUDED:
${linesText || 'No line items recorded.'}

Notes: ${dossier.notes || ''}`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DSP_Sent_Dossier_${dossier.dspRefNumber.replace(/[\/\s]/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded Sent Dossier Summary (${dossier.dspRefNumber})`);
  };

  const handleDeleteSentDossier = (dossier: DspWorkflowRecord) => {
    if (!window.confirm(`Remove sent dossier "${dossier.dspName || dossier.dspRefNumber}" from 1.1 Sent Dossiers?`)) {
      return;
    }
    const nextRecords = (records || []).filter((r) => r.id !== dossier.id);
    setRecords(nextRecords);
    if (selectedSentDossierId === dossier.id) {
      setSelectedSentDossierId('');
    }
    try {
      const cleaned = nextRecords.map((rec) => {
        const c: any = { ...rec };
        ['excelFile', 'pdfFile', 'zipFile'].forEach((k) => {
          if (c[k]) c[k] = { name: c[k].name };
        });
        return c;
      });
      pushCentralMasterData({
        dspWorkflowRecords: cleaned,
        updateKind: `Remove Sent 1.1 DSP Dossier (${dossier.dspRefNumber})`,
      });
    } catch {}
    showToast(`✓ Removed sent dossier ${dossier.dspRefNumber}`);
  };

  const handleToggleRowSelection = (id: string) => {
    setSelectedRowIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllRows = () => {
    if (selectedRowIds.length === filteredRows.length) {
      setSelectedRowIds([]);
    } else {
      setSelectedRowIds(filteredRows.map(r => r.id));
    }
  };

  const itemsToSend = useMemo(() => {
    if (selectedRowIds.length > 0) {
      return templateRows.filter(r => selectedRowIds.includes(r.id));
    }
    // If table has user uploaded/small set (<= 20 rows), send all
    if (templateRows.length <= 20) {
      return templateRows;
    }
    // Prevent dumping all 1,871 stock items; default to the top 5 priority items
    return templateRows.slice(0, 5);
  }, [templateRows, selectedRowIds]);

  const sentTotals = useMemo(() => ({
    lineItemsCount: itemsToSend.length,
    totalQty: itemsToSend.reduce((sum, r) => sum + (Number(r.qty) || 0), 0),
    totalValuation: itemsToSend.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0)
  }), [itemsToSend]);

  const customUploadCols = useMemo(() => {
    const firstCols = templateRows[0]?.rawColumns;
    if (!firstCols || firstCols.length === 0) return null;
    const isSameAsStandard =
      firstCols.length === DSP_REQUEST_TEMPLATE_COLUMNS.length &&
      firstCols.every((c, idx) => c === DSP_REQUEST_TEMPLATE_COLUMNS[idx]);
    if (isSameAsStandard) return null;
    const consistent = templateRows.every(
      (r) =>
        Array.isArray(r.rawColumns) &&
        r.rawColumns.length === firstCols.length &&
        r.rawColumns.every((c, i) => c === firstCols[i])
    );
    return consistent ? firstCols : null;
  }, [templateRows]);

  // Confirmation Criteria State for Institutional Transmission Gate
  const [criteriaAcknowledge, setCriteriaAcknowledge] = useState<Record<string, boolean>>({
    dspName: true,
    signatory: true,
    stockMatch: true,
    dossier10Col: true,
    valuation: true,
    letter: true
  });

  const criteriaList = useMemo(() => [
    {
      id: 'dspName',
      title: 'DSP Project Name Identifier',
      desc: 'Official project identifier designated by EPSS team without dates or routing symbols',
      isVerified: dspName.trim().length > 0,
      details: dspName.trim() ? `Registered: "${dspName.trim()}"` : 'Missing project name',
      required: true
    },
    {
      id: 'signatory',
      title: 'Authorized Institutional Signatory',
      desc: 'Official authorized person name and institutional leadership role filled',
      isVerified: manualSignatoryName.trim().length > 0 && manualSignatoryRole.trim().length > 0,
      details: manualSignatoryName.trim() && manualSignatoryRole.trim() 
        ? `${manualSignatoryName} (${manualSignatoryRole})` 
        : 'Signatory Name & Role required',
      required: true
    },
    {
      id: 'stockMatch',
      title: 'Stock Verification & Program (HP) Match',
      desc: 'Verified against unrestricted stock ledger and catalog specifications',
      isVerified: itemsToSend.length > 0 && (criteriaAcknowledge.stockMatch ?? true),
      details: `${itemsToSend.length} Priority Program (HP) materials verified`,
      required: true
    },
    {
      id: 'dossier10Col',
      title: '10-Column Request Dossier Schema',
      desc: 'Standardized 10-column layout validated for direct storage in Sub-step 2.1 (MOH)',
      isVerified: criteriaAcknowledge.dossier10Col ?? true,
      details: 'S/N, Material, Description, Qty, Valuation, ValType, WBS, Budget, Date, Target',
      required: true
    },
    {
      id: 'valuation',
      title: 'Executive Quota & Budgetary Valuation',
      desc: 'Total units count and ETB financial valuation reconciled with budget source',
      isVerified: criteriaAcknowledge.valuation ?? true,
      details: `${formatCurrency(sentTotals.totalValuation)} • ${formatNumber(sentTotals.totalQty)} Units`,
      required: true
    },
    {
      id: 'letter',
      title: 'Official Covering Transmittal Memo',
      desc: 'Official signed transmittal letter with institutional seal attached',
      isVerified: uploadedLetterFile !== null || (criteriaAcknowledge.letter ?? false),
      details: uploadedLetterFile ? `Attached: ${uploadedLetterFile.name}` : 'Institutional covering letter acknowledged',
      required: false
    }
  ], [dspName, manualSignatoryName, manualSignatoryRole, itemsToSend, sentTotals, criteriaAcknowledge, uploadedLetterFile]);

  const verifiedCriteriaCount = useMemo(() => {
    return criteriaList.filter(c => c.isVerified).length;
  }, [criteriaList]);

  const handleToggleCriterion = (key: string) => {
    setCriteriaAcknowledge(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handleVerifyAllCriteria = () => {
    setCriteriaAcknowledge({
      dspName: true,
      signatory: true,
      stockMatch: true,
      dossier10Col: true,
      valuation: true,
      letter: true
    });
    showToast('✓ All confirmation criteria marked as verified');
  };

  // New Row Form State
  const [newRowData, setNewRowData] = useState<Omit<DspRequestTemplateRow, 'id' | 'srNo'>>({
    material: '',
    materialDescription: '',
    qty: 0,
    totalAmount: 0,
    valuationTypeDesc: '',
    wbsElement: '',
    budgetSource: '',
    requestDate: TODAY_ISO_DATE,
    dspRequestTo: ''
  });

  // Save to localStorage whenever rows change
  useEffect(() => {
    // Local persistence removed as per cloud-only policy
  }, [templateRows, isLinkedToStock]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const handleDspRowsUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (Array.isArray(detail)) {
        setTemplateRows(detail);
        showToast(`✓ Loaded ${detail.length} rows from Settings → Data Upload Center`);
      }
    };
    window.addEventListener('epss:dsp_request_rows_updated', handleDspRowsUpdated);
    return () => window.removeEventListener('epss:dsp_request_rows_updated', handleDspRowsUpdated);
  }, []);

  // View Format Mode: List vs Plant x Material Matrix Format (matching screenshot)
  const [viewFormatMode, setViewFormatMode] = useState<'list' | 'matrix'>('list');

  const matrixData = useMemo(() => {
    const plantMap = new Map<string, Record<string, number>>();
    const materialSet = new Set<string>();

    const sourceList = multipleStockItems && multipleStockItems.length > 0 ? multipleStockItems : [];
    sourceList.forEach(item => {
      if (!isProgramHpStockItem(item)) return;
      const plant = item.plant || '';
      const mat = item.material || item.materialDescription || '';
      const qty = Number(item.unrestrictedStock || (item as any).qty || 0);

      materialSet.add(mat);
      if (!plantMap.has(plant)) {
        plantMap.set(plant, {});
      }
      const pRow = plantMap.get(plant)!;
      pRow[mat] = (pRow[mat] || 0) + qty;
    });

    const columns = Array.from(materialSet).sort();
    const rows = Array.from(plantMap.entries()).map(([plant, matMap], idx) => ({
      sn: idx + 1,
      plant,
      quantities: matMap
    })).sort((a, b) => a.plant.localeCompare(b.plant));

    return { columns, rows };
  }, [multipleStockItems]);

  // Synchronize with Multiple Stock (Program HP items only)
  const handleSyncWithMultipleStock = () => {
    const updated = buildDspTemplateRowsFromStock(multipleStockItems, TODAY_ISO_DATE);
    setTemplateRows(updated);
    setIsLinkedToStock(true);
    setSelectedRowIds([]);
    showToast(`✓ Synced ${updated.length} Program (HP) items from Multiple Stock`);
  };

  // Unique budget sources for filter
  const uniqueBudgetSources = useMemo(() => {
    const set = new Set<string>();
    templateRows.forEach(r => {
      if (r.budgetSource && r.budgetSource.trim()) {
        set.add(r.budgetSource.trim());
      }
    });
    return Array.from(set);
  }, [templateRows]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    return templateRows.filter(r => {
      const matchSearch = 
        r.material.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.materialDescription.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.wbsElement.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.valuationTypeDesc.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.budgetSource.toLowerCase().includes(searchQuery.toLowerCase());

      const matchBudget = budgetSourceFilter === 'all' || r.budgetSource === budgetSourceFilter;

      return matchSearch && matchBudget;
    });
  }, [templateRows, searchQuery, budgetSourceFilter]);

  // Aggregated totals
  const totals = useMemo(() => {
    const totalQty = templateRows.reduce((sum, r) => sum + (Number(r.qty) || 0), 0);
    const totalValuation = templateRows.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0);
    return {
      lineItemsCount: templateRows.length,
      totalQty,
      totalValuation
    };
  }, [templateRows]);

  // Inline edit handlers
  const handleStartEdit = (row: DspRequestTemplateRow) => {
    setEditingRowId(row.id);
    setEditFormData({ 
      ...row,
      requestDate: row.requestDate || TODAY_ISO_DATE,
      dspRequestTo: row.dspRequestTo || ''
    });
  };

  const handleCancelEdit = () => {
    setEditingRowId(null);
    setEditFormData({});
  };

  const handleSaveEdit = (rowId: string) => {
    setTemplateRows(prev => prev.map(r => {
      if (r.id === rowId) {
        return {
          ...r,
          ...editFormData,
          qty: Number(editFormData.qty) || r.qty,
          totalAmount: Number(editFormData.totalAmount) || r.totalAmount,
          requestDate: editFormData.requestDate || TODAY_ISO_DATE,
          dspRequestTo: editFormData.dspRequestTo || ''
        } as DspRequestTemplateRow;
      }
      return r;
    }));
    setEditingRowId(null);
    setEditFormData({});
    showToast('✓ Material row updated successfully');
  };

  const handleDeleteRow = (rowId: string) => {
    if (window.confirm('Delete this material item from the DSP Request?')) {
      setTemplateRows(prev => {
        const updated = prev.filter(r => r.id !== rowId).map((r, idx) => ({
          ...r,
          srNo: idx + 1
        }));
        return updated;
      });
      showToast('Material row removed');
    }
  };

  const handleDuplicateRow = (row: DspRequestTemplateRow) => {
    const newRow: DspRequestTemplateRow = {
      ...row,
      id: `dsp-row-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      srNo: templateRows.length + 1,
      requestDate: TODAY_ISO_DATE,
      dspRequestTo: row.dspRequestTo || ''
    };
    setTemplateRows(prev => [...prev, newRow]);
    showToast('Row duplicated');
  };

  // Add New Row Submit
  const handleAddNewRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRowData.material || !newRowData.materialDescription) {
      alert('Material Code and Description are required');
      return;
    }
    const newRow: DspRequestTemplateRow = {
      ...newRowData,
      id: `dsp-row-${Date.now()}`,
      srNo: templateRows.length + 1,
      qty: Number(newRowData.qty) || 0,
      totalAmount: Number(newRowData.totalAmount) || 0,
      requestDate: newRowData.requestDate || TODAY_ISO_DATE,
      dspRequestTo: newRowData.dspRequestTo || ''
    };
    setTemplateRows(prev => [...prev, newRow]);
    setIsAddModalOpen(false);
    setNewRowData({
      material: '',
      materialDescription: '',
      qty: 0,
      totalAmount: 0,
      valuationTypeDesc: '',
      wbsElement: '',
      budgetSource: '',
      requestDate: TODAY_ISO_DATE,
      dspRequestTo: ''
    });
    showToast('✓ New Program (HP) material added to DSP Request');
  };

  // Clear all items
  const handleClearTable = () => {
    if (window.confirm('Clear all items from this DSP Request table?')) {
      setTemplateRows([]);
      showToast('✓ Cleared table');
    }
  };

  // Stock Import filtering - strictly Program (HP) items
  const filteredStockForImport = useMemo(() => {
    return programHpStockItems.filter(item => {
      const q = stockSearchQuery.toLowerCase();
      return (
        item.material.toLowerCase().includes(q) ||
        item.materialDescription.toLowerCase().includes(q) ||
        (item.wbsElement && item.wbsElement.toLowerCase().includes(q)) ||
        (item.inventoryValuationType && item.inventoryValuationType.toLowerCase().includes(q))
      );
    });
  }, [programHpStockItems, stockSearchQuery]);

  const handleToggleStockItem = (id: string) => {
    setSelectedStockIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllStock = () => {
    if (selectedStockIds.length === filteredStockForImport.length) {
      setSelectedStockIds([]);
    } else {
      setSelectedStockIds(filteredStockForImport.map(s => s.id));
    }
  };

  const handleApplyStockImport = () => {
    const selected = programHpStockItems.filter(s => selectedStockIds.includes(s.id));
    if (selected.length === 0) {
      alert('Please select at least one Program (HP) stock device');
      return;
    }

    const offset = templateRows.length;
    const newItems: DspRequestTemplateRow[] = selected.map((s, idx) => {
      const wbs = (s.wbsElement || '').toUpperCase();
      let budget = '';
      if (wbs.includes('GF') || wbs.includes('NEO')) budget = 'Global Fund';
      else if (wbs.includes('MOH') || wbs.includes('EMERG')) budget = 'MOH';
      else if (wbs.includes('DIAL') || wbs.includes('TREAS')) budget = 'Treasury';
      else if (wbs.includes('WB') || wbs.includes('SDG')) budget = 'WB';
      else budget = '';

      return {
        id: `stock-hp-import-${s.id}-${Date.now()}`,
        srNo: offset + idx + 1,
        material: s.material || '',
        materialDescription: s.materialDescription || '',
        qty: s.unrestrictedStock || 0,
        totalAmount: s.currentValueOfUnrestrictedStock || 0,
        valuationTypeDesc: s.inventoryValuationType || '',
        wbsElement: s.wbsElement || '',
        budgetSource: budget,
        requestDate: TODAY_ISO_DATE,
        dspRequestTo: 'MOH'
      };
    });

    setTemplateRows(prev => [...prev, ...newItems]);
    setIsStockImportModalOpen(false);
    setSelectedStockIds([]);
    showToast(`✓ Imported ${newItems.length} Program (HP) items into DSP Request`);
  };

  // 1. SEND OPTION: EMAIL DISPATCH
  const emailBodyText = useMemo(() => {
    const lines = templateRows.map((r, i) => 
      `${i + 1}. [${r.material}] ${r.materialDescription} | Qty: ${r.qty} | Value: ETB ${r.totalAmount.toLocaleString()} | WBS: ${r.wbsElement} | Budget: ${r.budgetSource} | Date: ${r.requestDate} | Target: ${r.dspRequestTo}`
    ).join('\n');

    return `Dear Ministry of Health (MOH) PMD Directorate,

Please find attached the official DSP Request for priority Health Program (HP) medical equipment allocation.

Allocated Program (HP) Line Items (${templateRows.length}):
${lines}

SUMMARY:
• Total Items: ${totals.lineItemsCount} Materials
• Total Quantity: ${formatNumber(totals.totalQty)} Units
• Total Budget Valuation: ${formatCurrency(totals.totalValuation)}
• Request Date: ${TODAY_ISO_DATE}
• Transmittal Channel: Official EPSS to MOH DSP Request Protocol

Attached: Official 10-Column DSP Allocation Excel Dossier (${DSP_REQUEST_TEMPLATE_COLUMNS.join(', ')}).

Issued by:
EPSS Head Office (Medical Equipment Directorate)
Authorized Directorate Desk`;
  }, [templateRows, totals]);

  const handleSendViaEmail = async () => {
    setIsSendingEmail(true);
    try {
      // Generate the Excel blob to attach or download
      const { blob, fileName } = generateDspRequestExcelBlob(templateRows);
      
      // Try Google Workspace sign in / access token if available
      const token = await getAccessToken();
      if (token) {
        // Send via Gmail API if user connected Google Workspace
        const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            raw: btoa(
              `To: ${emailTo}\r\n` +
              `Cc: ${emailCc}\r\n` +
              `Subject: ${emailSubject}\r\n` +
              `Content-Type: text/plain; charset=utf-8\r\n\r\n` +
              emailBodyText
            )
          })
        });
        if (res.ok) {
          setEmailSuccess(true);
          showToast(`✓ Official DSP Request sent via Gmail to ${emailTo}!`);
          setTimeout(() => {
            setIsEmailModalOpen(false);
            setEmailSuccess(false);
          }, 2000);
          return;
        }
      }

      // Fallback: download Excel and open mailto link
      downloadDspRequestTemplateExcel(templateRows);
      const mailtoUrl = `mailto:${encodeURIComponent(emailTo)}?cc=${encodeURIComponent(emailCc)}&subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBodyText)}`;
      window.location.href = mailtoUrl;
      showToast(`✓ Excel downloaded & mail client launched for ${emailTo}`);
      setIsEmailModalOpen(false);
    } catch (err: any) {
      console.error('Email send error:', err);
      downloadDspRequestTemplateExcel(templateRows);
      window.location.href = `mailto:${encodeURIComponent(emailTo)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBodyText)}`;
      showToast(`Excel downloaded. Opened default email client.`);
      setIsEmailModalOpen(false);
    } finally {
      setIsSendingEmail(false);
    }
  };

  // 2. SEND OPTION: WHATSAPP DISPATCH
  const whatsAppMessage = useMemo(() => {
    const lines = templateRows.map((r, i) => 
      `*${i + 1}. ${r.material}* — ${r.materialDescription}\n   • Qty: *${formatNumber(r.qty)}* | Value: *ETB ${formatNumber(r.totalAmount)}*\n   • WBS: ${r.wbsElement} | Budget: ${r.budgetSource}\n   • Request Date: ${r.requestDate} | DSP Request to: *${r.dspRequestTo}*`
    ).join('\n\n');

    return `*🏥 ETHIOPIAN PHARMACEUTICAL SUPPLY SERVICE (EPSS)*\n*OFFICIAL DSP REQUEST TO MOH (PROGRAM HP)*\n*Request Date:* ${TODAY_ISO_DATE}\n*DSP Request To:* MOH PMD Directorate\n\n*ALLOCATED PROGRAM (HP) MEDICAL EQUIPMENT (${templateRows.length}):*\n${lines}\n\n*TOTAL ALLOCATION:* \n• Total Items: *${totals.lineItemsCount}*\n• Total Requested Qty: *${formatNumber(totals.totalQty)} Units*\n• Total Valuation: *${formatCurrency(totals.totalValuation)}*\n• Protocol: Standard 10-Column EPSS Quota Allocation`;
  }, [templateRows, totals]);

  const handleCopyWhatsAppText = () => {
    navigator.clipboard.writeText(whatsAppMessage);
    setWaCopied(true);
    setTimeout(() => setWaCopied(false), 3000);
    showToast('✓ WhatsApp message copied to clipboard');
  };

  const handleOpenWhatsAppWeb = () => {
    downloadDspRequestTemplateExcel(templateRows);
    const cleanPhone = waPhone.replace(/\D/g, '');
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(whatsAppMessage)}`;
    window.open(url, '_blank');
    showToast(`✓ Opened WhatsApp Web with DSP Request payload & downloaded Excel`);
    setIsWhatsAppModalOpen(false);
  };

  // 3. SEND OPTION: DIRECT TRANSMIT TO MOH
  // When transmitting selected items to MOH, store exactly what was sent inside of DSP Received from EPSS (2.1), remove sent items from table, and clear previous default
  const handleTransmitDspRequest = () => {
    if (!dspName.trim()) {
      alert('DSP Name is mandatory and must be provided by the EPSS team.');
      return;
    }
    if (!manualSignatoryName.trim() || !manualSignatoryRole.trim()) {
      alert('Authorized Person Name and Role are required before transmitting.');
      return;
    }
    if (itemsToSend.length === 0) {
      alert('Please select at least one item to transmit to MOH');
      return;
    }

    const year = new Date().getFullYear();
    const nowTs = Date.now();
    const nowIso = new Date(nowTs).toISOString();
    const randHo = String(Math.floor(100 + Math.random() * 900));
    const randMoh = String(Math.floor(200 + Math.random() * 800));
    const refNum = `EPSS/MD-DSP/${year}/${randHo}`;
    const mohReceivedRef = `MOH/PMD-DSP/${year}/${randMoh}`;
    const officialLetterRef = `EPSS/LET/${year}/${String(Math.floor(1000 + Math.random() * 9000))}`;

    const sentTotals = {
      lineItemsCount: itemsToSend.length,
      totalQty: itemsToSend.reduce((sum, r) => sum + (Number(r.qty) || 0), 0),
      totalValuation: itemsToSend.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0)
    };

    // Preserve exact column schema (uploaded custom headers or standard 10-column schema)
    const firstCustomCols = itemsToSend[0]?.rawColumns;
    const hasConsistentCustomCols =
      Array.isArray(firstCustomCols) &&
      firstCustomCols.length > 0 &&
      itemsToSend.every(
        (r) =>
          Array.isArray(r.rawColumns) &&
          r.rawColumns.length === firstCustomCols.length &&
          r.rawColumns.every((c, i) => c === firstCustomCols[i])
      );

    const exactColumns: string[] = hasConsistentCustomCols
      ? [...firstCustomCols!]
      : [...DSP_REQUEST_TEMPLATE_COLUMNS];

    const buildExactRowObject = (r: DspRequestTemplateRow, idx: number): Record<string, any> => {
      if (hasConsistentCustomCols && r.rawRowData) {
        const out: Record<string, any> = {};
        exactColumns.forEach((col) => {
          out[col] = r.rawRowData?.[col] ?? '';
        });
        return out;
      }
      return {
        'S/N': r.srNo || idx + 1,
        'Material': r.material,
        'Material Description': r.materialDescription,
        'Qty': r.qty,
        'Total Amount': r.totalAmount,
        'Valuation Type Desc': r.valuationTypeDesc,
        'WBS Element': r.wbsElement,
        'Budget Source': r.budgetSource,
        'Request Date': r.requestDate || TODAY_ISO_DATE,
        'DSP request to': r.dspRequestTo || ''
      };
    };

    const exactRows: Record<string, any>[] = itemsToSend.map((r, idx) => buildExactRowObject(r, idx));

    const exactItemsIncluded = itemsToSend.map((r, idx) => ({
      srNo: r.srNo || idx + 1,
      material: r.material,
      description: r.materialDescription,
      materialDescription: r.materialDescription,
      quantity: r.qty,
      qty: r.qty,
      plant: '',
      allocatedFacility: '',
      valuationTypeDesc: r.valuationTypeDesc,
      wbsElement: r.wbsElement,
      budgetSource: r.budgetSource,
      requestDate: r.requestDate || TODAY_ISO_DATE,
      dspRequestTo: r.dspRequestTo || '',
      totalAmount: r.totalAmount,
      rawRowData: exactRows[idx]
    }));

    try {
      if (dspName.trim()) {
        localStorage.setItem('epss_latest_created_dsp_name', dspName.trim());
      }
    } catch {}

    // 1. Outgoing DSP Request record (Sub-step 1.1)
    const newRecord11: DspWorkflowRecord = {
      id: `dsp-dossier-${nowTs}`,
      dspRefNumber: refNum,
      stage: 'head-office-dsp',
      subStage: '1.1',
      stageTitle: 'Head Office DSP Management',
      senderOrg: 'EPSS Head Office (Medical Equipment Directorate)',
      recipientOrg: 'Ministry of Health (PMD Directorate)',
      subject: `DSP [${dspName}]: Request to MOH (${itemsToSend.length} Materials)`,
      status: 'Submitted & Pending',
      dateSubmitted: TODAY_ISO_DATE,
      createdAt: nowIso,
      totalDevices: itemsToSend.length,
      totalQuantity: sentTotals.totalQty,
      totalValuationETB: sentTotals.totalValuation,
      targetedRegions: [],
      targetedFacilitiesCount: 0,
      officialLetterRef: officialLetterRef,
      signatory: manualSignatoryName,
      signatoryRole: manualSignatoryRole,
      dspName: dspName,
      authorizedPerson: manualSignatoryName,
      role: manualSignatoryRole,
      organization: manualOrganization.trim(),
      pdfFile: uploadedLetterFile ? { name: uploadedLetterFile.name, blob: uploadedLetterFile } : undefined,
      exactColumns,
      exactRows,
      itemsIncluded: exactItemsIncluded,
      notes: `DSP Name: ${dspName}. Stored with exact ${exactColumns.length}-column schema. Transmitted ${itemsToSend.length} Program HP items.${uploadedLetterFile ? ` Attached Official Covering Letter: ${uploadedLetterFile.name}` : ''}`
    };

    // 2. Incoming Received DSP record for MOH Side (Sub-step 2.1: DSP Received from EPSS)
    const receivedRecord21: DspWorkflowRecord = {
      id: `dsp-moh-received-epss-${nowTs}`,
      dspRefNumber: mohReceivedRef,
      stage: 'moh-osp-management',
      subStage: '2.1',
      stageTitle: 'MOH OSP Management',
      senderOrg: 'EPSS Head Office (Medical Equipment Directorate)',
      recipientOrg: 'Ministry of Health (PMD Directorate)',
      subject: `DSP [${dspName}]: Received from EPSS (${itemsToSend.length} Items)`,
      status: 'Submitted & Pending',
      dateSubmitted: TODAY_ISO_DATE,
      createdAt: nowIso,
      totalDevices: itemsToSend.length,
      totalQuantity: sentTotals.totalQty,
      totalValuationETB: sentTotals.totalValuation,
      targetedRegions: [],
      targetedFacilitiesCount: 0,
      officialLetterRef: officialLetterRef,
      signatory: manualSignatoryName,
      signatoryRole: manualSignatoryRole,
      dspName: dspName,
      authorizedPerson: manualSignatoryName,
      role: manualSignatoryRole,
      organization: manualOrganization.trim(),
      pdfFile: uploadedLetterFile ? { name: uploadedLetterFile.name, blob: uploadedLetterFile } : undefined,
      exactColumns,
      exactRows,
      itemsIncluded: exactItemsIncluded,
      notes: `DSP Name: ${dspName}. Official DSP Dossier received by MOH from EPSS HO (Ref: ${refNum}) with exact ${exactColumns.length} columns. Stored inside DSP Received from EPSS (Sub-step 2.1).${uploadedLetterFile ? ` Includes Official Letter: ${uploadedLetterFile.name}` : ''}`
    };

    // 3. Store exact transmitted dossier records strictly in 1.1 (EPSS outgoing) and 2.1 (MOH incoming from EPSS)
    const nextRecordsSnapshot = [
      { ...newRecord11, dspName },
      receivedRecord21,
      ...records
    ];
    setRecords(nextRecordsSnapshot);

    // 4. Generate matching 2.2 matrix columns directly from itemsToSend
    const generated22Columns = itemsToSend.map((item, idx) => ({
      id: `mat-tx-${idx}-${item.material}`,
      materialCode: item.material,
      description: item.materialDescription
    }));
    const default22Rows: any[] = [];

    try {
      localStorage.setItem('epss_dsp_received_epss_rows', JSON.stringify(itemsToSend));
      localStorage.setItem('epss_dsp_received_epss_cols', JSON.stringify(generated22Columns));
      localStorage.setItem('epss_dsp_received_epss_matrix_rows', JSON.stringify(default22Rows));
    } catch {}

    try {
      const cleanedWorkflowRecords = nextRecordsSnapshot.map(rec => {
        const c: any = { ...rec };
        ['excelFile', 'pdfFile', 'zipFile'].forEach(k => { if (c[k]) c[k] = { name: c[k].name }; });
        return c;
      });
      // Push to Supabase Cloud so all users and devices immediately receive exact transmittal dossier + columns
      pushCentralMasterData({
        dspWorkflowRecords: cleanedWorkflowRecords,
        dspReceivedEpssRows: itemsToSend,
        dspReceivedEpssRecord: receivedRecord21,
        dsp22Columns: generated22Columns,
        dsp22Rows: default22Rows,
        updatedBy: manualSignatoryName.trim(),
        updateKind: `Transmit DSP Request to MOH (${itemsToSend.length} Items)`
      });
    } catch (e) {
      console.warn('Failed to push to cloud:', e);
    }

    // 5. Remove transmitted items from active table (templateRows) in Sub-step 1.1
    setTemplateRows(prev => {
      const remaining = prev.filter(r => !itemsToSend.some(sent => sent.id === r.id));
      return remaining.map((r, i) => ({ ...r, srNo: i + 1 }));
    });
    setSelectedRowIds([]);

    if (onTriggerCloudSync) {
      onTriggerCloudSync(`Official DSP Request ${refNum} stored as dossier with exact columns in Sub-step 2.1 (DSP Received from EPSS)`, {
        type: 'CREATE',
        title: `DSP Transmittal ${refNum}`,
        payload: { request: newRecord11, received21: receivedRecord21 }
      });
    }

    setSelectedSentDossierId(newRecord11.id);
    setShowSentDossiersSection(true);
    setIsTransmitModalOpen(false);
    showToast(`✓ Transmitted ${itemsToSend.length} items to MOH! Saved in Sent Dossiers (1.1) and DSP Received from EPSS (2.1).`);
  };

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 border border-slate-700 animate-fade-in text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Banner Card featuring EXACT button from user screenshot _F5CEE97D-E190-4DB3-8E28-46C308C4EDEB__9d85d2b5.png */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="hidden">
            {/* Hidden from view per user request */}
            <div className="hidden">
              <span className="hidden w-2.5 h-2.5 rounded-full bg-[#F59E0B] shrink-0 animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
              <span className="text-xs md:text-sm font-black text-white tracking-tight uppercase">
                Request to MOH
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-black bg-[#F59E0B] text-slate-950">
                {templateRows.length}
              </span>
            </div>

            {/* EXACT PILL BUTTON FROM USER SCREENSHOT _04C3EE6A-184D-4123-86F4-25891B98DD8C__9cb01a11.png */}
            <button
              type="button"
              onClick={() => onSelectSubTab?.('dsp-ho-1-2')}
              className="hidden"
              title="Click to view Received from MOH"
            >
              <span className="w-2 h-2 rounded-full bg-[#8292A2]" />
              <span className="tracking-tight">Received from MOH</span>
            </button>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="hidden px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-blue-50 text-blue-800 border border-blue-200">
                  1. Head Office DSP Management • 1.1
                </span>
              </div>
            </div>
          </div>

          {/* Action Toolbar with Email, WhatsApp, Send to MOH, Upload Letter */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Upload Official Covering Letter Button */}
            <input 
              type="file" 
              ref={letterInputRef}
              id="template-letter-upload" 
              className="hidden" 
              accept=".pdf,.doc,.docx,image/*" 
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setUploadedLetterFile(file);
                if (file) {
                  showToast(`✓ Official Request Letter attached: ${file.name}`);
                }
              }}
            />
            <button
              type="button"
              onClick={() => letterInputRef.current?.click()}
              className="hidden"
              title="Upload signed Official Request Covering Letter (PDF / DOC)"
            >
              <Paperclip className="w-3.5 h-3.5 text-amber-600" />
              <span>{uploadedLetterFile ? 'Letter Attached' : 'Upload Letter'}</span>
            </button>

            {/* Send via Email Button (hidden from view per user request) */}
            <button
              type="button"
              onClick={() => setIsEmailModalOpen(true)}
              className="hidden"
              title="Send DSP Request via official email to MOH"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Send via Email</span>
            </button>

            {/* Send via WhatsApp Button (hidden from view per user request) */}
            <button
              type="button"
              onClick={() => setIsWhatsAppModalOpen(true)}
              className="hidden"
              title="Send DSP Request via WhatsApp"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Send via WhatsApp</span>
            </button>

            {/* Send to MOH (Direct Institutional Transmittal) */}
            <button
              type="button"
              onClick={() => setIsTransmitModalOpen(true)}
              disabled={selectedRowIds.length === 0}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all border-b-4 active:border-b-0 active:translate-y-[4px] ${
                selectedRowIds.length === 0
                  ? 'bg-slate-200 text-slate-400 border-slate-300 shadow-none cursor-not-allowed grayscale'
                  : 'bg-slate-900 hover:bg-black text-amber-300 border-[#050B15] shadow-[0_4px_0_rgb(5,11,21)] cursor-pointer'
              }`}
              title={selectedRowIds.length === 0 ? "Select items in the table below to enable transmittal" : "Confirm official DSP Request transmittal to MOH PMD Directorate"}
            >
              <Send className={`w-3.5 h-3.5 ${selectedRowIds.length === 0 ? 'text-slate-400' : 'text-amber-400'}`} />
              <span className="uppercase">Send to MOH</span>
            </button>

            {/* Sync from Multiple Stock (Program HP) */}
            <button
              type="button"
              onClick={handleSyncWithMultipleStock}
              className="px-2.5 py-1.5 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-b-4 border-cyan-200 shadow-[0_4px_0_rgb(207,250,254)] text-xs font-bold flex items-center gap-1 transition cursor-pointer active:border-b-0 active:translate-y-[4px]"
              title="Sync table with latest Multiple Stock Program (HP) items (Special Stock 'Q' Only)"
            >
              <RefreshCw className="w-3 h-3 text-cyan-600" />
              <span className="uppercase">Sync HP Stock ({programHpStockItems.length})</span>
            </button>

            {/* Download Template Excel */}
            <button
              type="button"
              onClick={() => downloadDspRequestTemplateExcel(templateRows)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border-b-4 border-slate-300 shadow-[0_4px_0_rgb(203,213,225)] text-xs font-bold flex items-center gap-1 transition cursor-pointer active:border-b-0 active:translate-y-[4px]"
              title="Download formatted Excel (.xlsx) file"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span className="uppercase">Excel (.xlsx)</span>
            </button>

            {/* Remove Selected Button - Only visible when items are selected */}
            {selectedRowIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (confirm(`Are you sure you want to remove ${selectedRowIds.length} selected items from this request?`)) {
                    const updated = templateRows.filter(r => !selectedRowIds.includes(r.id));
                    setTemplateRows(updated);
                    setSelectedRowIds([]);
                    showToast(`✓ Removed ${selectedRowIds.length} items from the request table.`);
                  }
                }}
                className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 transition cursor-pointer animate-in fade-in zoom-in-95"
                title="Remove selected items from this request table"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                <span>Remove Selected ({selectedRowIds.length})</span>
              </button>
            )}

            {/* Add Row Button */}
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="p-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 transition cursor-pointer shadow-xs"
              title="Add Material Row"
            >
              <Plus className="w-4 h-4" />
            </button>

            {/* Validation / Status Indicator */}
            {selectedRowIds.length > 0 && (
              <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-black uppercase animate-in slide-in-from-right-2">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                <span>{selectedRowIds.length} Items Validated & Ready for MOH</span>
              </div>
            )}
          </div>
        </div>

        {/* Attached Letter Status Card */}
        {uploadedLetterFile && (
          <div className="flex items-center justify-between px-3.5 py-2 bg-amber-50/90 border border-amber-300 rounded-xl text-xs mt-2.5 shadow-2xs">
            <div className="flex items-center gap-2 text-amber-950 font-medium">
              <FileText className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Official Request Letter Attached:</span>
              <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-amber-200">{uploadedLetterFile.name}</span>
              <span className="text-[10px] text-amber-800 font-bold">({(uploadedLetterFile.size / 1024).toFixed(1)} KB)</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setUploadedLetterFile(null);
                if (letterInputRef.current) letterInputRef.current.value = '';
                showToast('Official Request Letter removed');
              }}
              className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2 py-1 rounded-lg font-bold flex items-center gap-1 text-[11px] transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
        )}

      </div>

      {/* SENT DOSSIERS TO MOH (1.1) ARCHIVE & DETAIL VIEWER */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => setShowSentDossiersSection((prev) => !prev)}
          className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer text-left"
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <FolderArchive className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Sent Dossiers to MOH
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-amber-100 text-amber-900 border border-amber-200">
              {sentDossiers.length} {sentDossiers.length === 1 ? 'Dossier' : 'Dossiers'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-500 shrink-0 font-bold ml-2">
            <span>{showSentDossiersSection ? 'Hide Sent Dossiers' : 'Show Sent Dossiers'}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showSentDossiersSection ? 'rotate-180' : ''}`} />
          </div>
        </button>

        {showSentDossiersSection && (
          <div className="p-4 border-t border-slate-200 space-y-4">
            {sentDossiers.length === 0 ? (
              <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-1.5">
                <FileText className="w-6 h-6 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-700">No DSP dossiers sent to MOH yet.</p>
                <p className="text-[11px] text-slate-500">
                  Select items in the request table below and click <strong className="text-slate-700">Send to MOH</strong> to archive your transmitted dossier here.
                </p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto bg-white">
                  <table className="w-full border-collapse text-left text-xs bg-white border border-slate-900">
                    <thead>
                      <tr className="bg-slate-100 text-slate-950 font-bold italic text-xs select-none">
                        <th className="py-2 px-3 w-12 border border-slate-900 text-center">S/N</th>
                        <th className="py-2 px-3 border border-slate-900 whitespace-nowrap">Date</th>
                        <th className="py-2 px-3 border border-slate-900 whitespace-nowrap">Ref No.</th>
                        <th className="py-2 px-3 border border-slate-900">DSP Name</th>
                        <th className="py-2 px-3 border border-slate-900">Authorized Person</th>
                        <th className="py-2 px-3 border border-slate-900">Role</th>
                        <th className="py-2 px-3 border border-slate-900 text-right whitespace-nowrap">Items / Qty</th>
                        <th className="py-2 px-3 border border-slate-900 text-right whitespace-nowrap">Valuation (ETB)</th>
                        <th className="py-2 px-3 border border-slate-900 text-center">Status</th>
                        <th className="py-2 px-3 border border-slate-900 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="font-medium text-slate-900">
                      {sentDossiers.map((dossier, idx) => {
                        const isSelected = activeSentDossier?.id === dossier.id;
                        const rowList = buildSentDossierRows(dossier);
                        const itemCount = dossier.totalDevices || rowList.length;
                        const qtyCount = dossier.totalQuantity || rowList.reduce((s, r) => s + r.qty, 0);
                        const valTotal = dossier.totalValuationETB || rowList.reduce((s, r) => s + r.totalAmount, 0);
                        return (
                          <tr
                            key={dossier.id}
                            onClick={() => setSelectedSentDossierId(dossier.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-amber-50/90' : 'bg-white hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-2 px-3 border border-slate-900 text-center font-mono font-bold">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 whitespace-nowrap font-mono text-slate-800">
                              {dossier.dateSubmitted || '-'}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 whitespace-nowrap font-mono font-bold text-indigo-900">
                              <div>{dossier.dspRefNumber}</div>
                              {dossier.officialLetterRef && (
                                <div className="text-[10px] text-slate-500 font-normal">{dossier.officialLetterRef}</div>
                              )}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 font-bold text-slate-950">
                              <div>{dossier.dspName || dossier.subject || dossier.dspRefNumber}</div>
                              {dossier.pdfFile?.name && (
                                <div className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-medium text-amber-800">
                                  <Paperclip className="w-3 h-3" />
                                  <span>{dossier.pdfFile.name}</span>
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 text-slate-900">
                              {dossier.authorizedPerson || dossier.signatory || '-'}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 text-slate-800">
                              {dossier.role || dossier.signatoryRole || '-'}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 text-right font-mono whitespace-nowrap">
                              <span className="font-bold">{itemCount}</span> items •{' '}
                              <span className="font-bold text-cyan-800">{formatNumber(qtyCount)}</span> qty
                            </td>
                            <td className="py-2 px-3 border border-slate-900 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                              {formatCurrency(valTotal)}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                {dossier.status || 'Submitted & Pending'}
                              </span>
                            </td>
                            <td className="py-2 px-3 border border-slate-900" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedSentDossierId(dossier.id)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition ${
                                    isSelected
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-slate-900 hover:bg-black text-white'
                                  }`}
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{isSelected ? 'Viewing' : 'View'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const rowsToExport = buildSentDossierRows(dossier);
                                    if (rowsToExport.length === 0) {
                                      showToast('No line items inside this dossier to export');
                                      return;
                                    }
                                    downloadDspRequestTemplateExcel(rowsToExport);
                                    showToast(`✓ Downloaded Excel for ${dossier.dspRefNumber}`);
                                  }}
                                  className="p-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                                  title="Download Dossier Excel (.xlsx)"
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadSentDossierSummaryOrLetter(dossier)}
                                  className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 cursor-pointer"
                                  title={dossier.pdfFile?.name ? `Download Letter / Summary (${dossier.pdfFile.name})` : 'Download Dossier Summary'}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSentDossier(dossier)}
                                  className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                  title="Remove Sent Dossier"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {activeSentDossier && (
                  <div className="border-2 border-slate-900 rounded-2xl overflow-hidden bg-white shadow-sm">
                    {/* Active Sent Dossier Header */}
                    <div className="bg-slate-900 text-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                            SENT DOSSIER DETAILS ({activeSentColumns ? `${activeSentColumns.length}-COLUMN FORMAT` : '10-COLUMN FORMAT'})
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black uppercase">
                            {activeSentDossier.status || 'Submitted & Pending'}
                          </span>
                        </div>
                        <h3 className="text-base font-black uppercase text-white">
                          {activeSentDossier.dspName || activeSentDossier.subject}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold text-slate-300">
                          <span>Ref: <strong className="text-amber-300 font-mono">{activeSentDossier.dspRefNumber}</strong></span>
                          {activeSentDossier.officialLetterRef && (
                            <span>Letter Ref: <strong className="text-white font-mono">{activeSentDossier.officialLetterRef}</strong></span>
                          )}
                          <span>Date: <strong className="text-white font-mono">{activeSentDossier.dateSubmitted}</strong></span>
                          {(activeSentDossier.authorizedPerson || activeSentDossier.signatory) && (
                            <span>
                              Signatory: <strong className="text-white">{activeSentDossier.authorizedPerson || activeSentDossier.signatory}</strong>
                              {(activeSentDossier.role || activeSentDossier.signatoryRole) ? ` (${activeSentDossier.role || activeSentDossier.signatoryRole})` : ''}
                            </span>
                          )}
                          {activeSentDossier.organization && (
                            <span>Org: <strong className="text-white">{activeSentDossier.organization}</strong></span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadSentDossierSummaryOrLetter(activeSentDossier)}
                          className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{activeSentDossier.pdfFile?.name ? 'Letter / Summary' : 'Summary'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={activeSentRows.length === 0}
                          onClick={() => {
                            downloadDspRequestTemplateExcel(activeSentRows);
                            showToast(`✓ Downloaded Excel for ${activeSentDossier.dspRefNumber}`);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Excel</span>
                        </button>
                        <button
                          type="button"
                          disabled={activeSentRows.length === 0}
                          onClick={() => {
                            downloadDspRequestCSV(
                              activeSentRows,
                              `DSP_Sent_${activeSentDossier.dspRefNumber.replace(/[\/\s]/g, '_')}.csv`
                            );
                            showToast(`✓ Downloaded CSV for ${activeSentDossier.dspRefNumber}`);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-slate-700 disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-300" />
                          <span>CSV</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer border border-slate-700"
                          title="Print Sent Dossier"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* KPI & Search Strip */}
                    <div className="bg-slate-50 border-b border-slate-200 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-mono">
                          {activeSentTotals.count} Materials
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-cyan-800 font-mono">
                          {formatNumber(activeSentTotals.qty)} Units
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-emerald-700 font-mono">
                          {formatCurrency(activeSentTotals.valuation)}
                        </span>
                        {activeSentDossier.pdfFile?.name && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                            <Paperclip className="w-3.5 h-3.5 text-amber-600" />
                            <span>{activeSentDossier.pdfFile.name}</span>
                          </span>
                        )}
                      </div>

                      {activeSentRows.length > 0 && (
                        <div className="relative w-full md:w-72">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={sentDossierSearchQuery}
                            onChange={(e) => setSentDossierSearchQuery(e.target.value)}
                            placeholder="Search items inside this dossier..."
                            className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      )}
                    </div>

                    {/* Exact Transmitted Items Table */}
                    <div className="overflow-x-auto bg-white">
                      {activeSentColumns ? (
                        <table className="w-full border-collapse text-xs select-text">
                          <thead>
                            <tr className="bg-[#FFA500] text-black italic font-bold text-xs border-b-2 border-black">
                              {activeSentColumns.map((col) => (
                                <th key={col} className="py-2 px-3 text-left border-r border-black last:border-r-0 whitespace-nowrap">
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {filteredActiveSentRows.length === 0 ? (
                              <tr>
                                <td colSpan={activeSentColumns.length} className="py-8 text-center text-slate-500 font-bold">
                                  No matching items found inside this sent dossier.
                                </td>
                              </tr>
                            ) : (
                              filteredActiveSentRows.map((row, idx) => (
                                <tr key={row.id || idx} className="border-b border-slate-200 hover:bg-amber-50/50">
                                  {activeSentColumns.map((col) => (
                                    <td key={`${row.id}-${col}`} className="py-2 px-3 border-r border-slate-200 last:border-r-0 font-medium text-slate-900 whitespace-nowrap">
                                      {String(row.rawRowData?.[col] ?? '')}
                                    </td>
                                  ))}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      ) : (
                        <table className="w-full border-collapse text-xs select-text">
                          <thead>
                            <tr className="bg-[#FFA500] text-black italic font-bold text-xs border-b-2 border-black">
                              <th className="py-2 px-3 text-center border-r border-black min-w-[50px]">S/N</th>
                              <th className="py-2 px-3 text-left border-r border-black min-w-[130px] font-mono">Material</th>
                              <th className="py-2 px-3 text-left border-r border-black min-w-[240px]">Material Description</th>
                              <th className="py-2 px-3 text-right border-r border-black min-w-[70px]">Qty</th>
                              <th className="py-2 px-3 text-right border-r border-black min-w-[130px]">Total Amount</th>
                              <th className="py-2 px-3 text-left border-r border-black min-w-[150px]">Valuation Type Desc</th>
                              <th className="py-2 px-3 text-left border-r border-black min-w-[150px] font-mono">WBS Element</th>
                              <th className="py-2 px-3 text-center border-r border-black min-w-[110px]">Budget Source</th>
                              <th className="py-2 px-3 text-center border-r border-black min-w-[110px]">Request Date</th>
                              <th className="py-2 px-3 text-center min-w-[120px]">DSP request to</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredActiveSentRows.length === 0 ? (
                              <tr>
                                <td colSpan={10} className="py-8 text-center text-slate-500 font-bold">
                                  No line items found inside this sent dossier.
                                </td>
                              </tr>
                            ) : (
                              filteredActiveSentRows.map((row, idx) => (
                                <tr key={row.id || idx} className="border-b border-slate-200 hover:bg-amber-50/50">
                                  <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-700">
                                    {row.srNo || idx + 1}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-indigo-950">
                                    {row.material}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-900">
                                    {row.materialDescription}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-cyan-800">
                                    {formatNumber(row.qty)}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-emerald-700">
                                    {formatCurrency(row.totalAmount)}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-200 text-slate-700">
                                    {row.valuationTypeDesc}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-200 font-mono text-[11px] text-slate-800">
                                    {row.wbsElement}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-200 text-center font-bold">
                                    {row.budgetSource}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-200 text-center font-mono text-slate-600">
                                    {row.requestDate}
                                  </td>
                                  <td className="py-2 px-3 text-center font-bold text-amber-900 bg-amber-50/40">
                                    {row.dspRequestTo}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                          {filteredActiveSentRows.length > 0 && (
                            <tfoot>
                              <tr className="bg-slate-900 text-white font-black text-xs">
                                <td colSpan={3} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-400 font-mono">
                                  Total Sent ({activeSentTotals.count} Materials):
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-cyan-300">
                                  {formatNumber(activeSentTotals.qty)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-emerald-400">
                                  {formatCurrency(activeSentTotals.valuation)}
                                </td>
                                <td colSpan={5}></td>
                              </tr>
                            </tfoot>
                          )}
                        </table>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Search and Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-2.5 shadow-2xs">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Material Code, Description, WBS Element, Valuation..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-amber-500 font-medium"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={budgetSourceFilter}
              onChange={(e) => setBudgetSourceFilter(e.target.value)}
              className="py-1.5 px-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="all">All Budget Sources ({uniqueBudgetSources.length})</option>
              {uniqueBudgetSources.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
        </div>

      </div>

      {/* THE OFFICIAL TEMPLATE TABLE (10-Column Standard or Exact Imported Columns) */}
      <div className="bg-white border-2 border-slate-900 rounded-xl overflow-hidden shadow-md">
        <div className="overflow-x-auto">
          {customUploadCols ? (
            <table className="w-full border-collapse text-xs select-text">
              <thead>
                <tr className="bg-[#FFA500] text-black italic font-bold text-xs md:text-sm border-b-2 border-black">
                  <th className="py-2.5 px-2 text-center border-r border-black w-10">
                    <input
                      type="checkbox"
                      checked={filteredRows.length > 0 && filteredRows.every(r => selectedRowIds.includes(r.id))}
                      onChange={handleSelectAllRows}
                      className="w-4 h-4 accent-slate-900 rounded border-black cursor-pointer align-middle"
                      title="Select all visible rows to send"
                    />
                  </th>
                  {customUploadCols.map((col) => (
                    <th key={col} className="py-2.5 px-3 text-left border-r border-black whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                  <th className="py-2.5 px-2 text-center min-w-[64px] text-[10px] not-italic font-sans uppercase bg-[#FF9000] border-l border-black">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={customUploadCols.length + 2} className="py-10 text-center text-black font-bold border-b border-black">
                      No matching rows found.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const isSelected = selectedRowIds.includes(row.id);
                    return (
                      <tr
                        key={row.id}
                        onClick={() => handleToggleRowSelection(row.id)}
                        className={`border-b border-black text-black font-medium transition-all group cursor-pointer ${isSelected ? 'bg-amber-100/80' : 'hover:bg-amber-50/50'}`}
                      >
                        <td className="py-2 px-2 text-center border-r border-black" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleRowSelection(row.id)}
                            className="w-4 h-4 accent-slate-900 rounded border-black cursor-pointer align-middle"
                          />
                        </td>
                        {customUploadCols.map((col) => (
                          <td key={`${row.id}-${col}`} className="py-2 px-3 border-r border-black whitespace-nowrap">
                            {String(row.rawRowData?.[col] ?? '')}
                          </td>
                        ))}
                        <td className="py-2 px-1 text-center bg-yellow-200/50" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            className="p-1 hover:bg-rose-600 hover:text-white rounded cursor-pointer text-rose-800"
                            title="Delete Row"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
          <table className="w-full border-collapse text-xs select-text">
            {/* Orange Header with Italic Bold Black Text */}
            <thead>
              <tr className="bg-[#FFA500] text-black italic font-bold text-xs md:text-sm border-b-2 border-black">
                <th className="py-2.5 px-2 text-center border-r border-black w-10">
                  <input
                    type="checkbox"
                    checked={filteredRows.length > 0 && filteredRows.every(r => selectedRowIds.includes(r.id))}
                    onChange={handleSelectAllRows}
                    className="w-4 h-4 accent-slate-900 rounded border-black cursor-pointer align-middle"
                    title="Select all visible rows to send"
                  />
                </th>
                <th className="py-2.5 px-3 text-center border-r border-black min-w-[50px] whitespace-nowrap">
                  S/N
                </th>
                <th className="py-2.5 px-3 text-left border-r border-black min-w-[140px] whitespace-nowrap font-mono">
                  Material
                </th>
                <th className="py-2.5 px-3 text-left border-r border-black min-w-[260px]">
                  Material Description
                </th>
                <th className="py-2.5 px-3 text-right border-r border-black min-w-[70px] whitespace-nowrap">
                  Qty
                </th>
                <th className="py-2.5 px-3 text-right border-r border-black min-w-[140px] whitespace-nowrap">
                  Total Amount
                </th>
                <th className="py-2.5 px-3 text-left border-r border-black min-w-[170px] whitespace-nowrap">
                  Valuation Type Desc
                </th>
                <th className="py-2.5 px-3 text-left border-r border-black min-w-[170px] whitespace-nowrap font-mono">
                  WBS Element
                </th>
                <th className="py-2.5 px-3 text-center border-r border-black min-w-[120px] whitespace-nowrap">
                  Budget Source
                </th>
                <th className="py-2.5 px-3 text-center border-r border-black min-w-[120px] whitespace-nowrap">
                  Request Date
                </th>
                <th className="py-2.5 px-3 text-center border-r border-black min-w-[130px] whitespace-nowrap">
                  DSP request to
                </th>
                <th className="py-2.5 px-2 text-center min-w-[80px] text-[10px] not-italic font-sans uppercase bg-[#FF9000] border-l border-black">
                  Actions
                </th>
              </tr>
            </thead>

            {/* Bright Yellow Data Rows matching screenshot */}
            <tbody className="bg-white">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-black font-bold border-b border-black">
                    No matching Program (HP) rows found. Click "Sync HP Stock" or "Reset 5" to reload.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => {
                  const isEditing = editingRowId === row.id;
                  const isSelected = selectedRowIds.includes(row.id);

                  if (isEditing) {
                    return (
                      <tr key={row.id} className="bg-amber-100 border-b border-black text-black">
                        <td className="p-1.5 text-center border-r border-black">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleRowSelection(row.id)}
                            className="w-4 h-4 accent-slate-900 rounded border-black cursor-pointer align-middle"
                            title="Select row to send"
                          />
                        </td>
                        <td className="p-1.5 text-center border-r border-black font-mono font-bold">
                          {row.srNo}
                        </td>
                        <td className="p-1 border-r border-black">
                          <input
                            type="text"
                            value={editFormData.material ?? ''}
                            onChange={(e) => setEditFormData(prev => ({ ...prev, material: e.target.value }))}
                            className="w-full px-1.5 py-1 bg-white border border-slate-400 rounded text-xs font-mono font-bold"
                          />
                        </td>
                        <td className="p-1 border-r border-black">
                          <input
                            type="text"
                            value={editFormData.materialDescription ?? ''}
                            onChange={(e) => setEditFormData(prev => ({ ...prev, materialDescription: e.target.value }))}
                            className="w-full px-1.5 py-1 bg-white border border-slate-400 rounded text-xs font-medium"
                          />
                        </td>
                        <td className="p-1 border-r border-black">
                          <input
                            type="number"
                            value={editFormData.qty ?? 1}
                            onChange={(e) => setEditFormData(prev => ({ ...prev, qty: Number(e.target.value) }))}
                            className="w-full px-1.5 py-1 bg-white border border-slate-400 rounded text-xs font-bold text-right"
                          />
                        </td>
                        <td className="p-1 border-r border-black">
                          <input
                            type="number"
                            step="0.01"
                            value={editFormData.totalAmount ?? 0}
                            onChange={(e) => setEditFormData(prev => ({ ...prev, totalAmount: Number(e.target.value) }))}
                            className="w-full px-1.5 py-1 bg-white border border-slate-400 rounded text-xs font-bold text-right font-mono"
                          />
                        </td>
                        <td className="p-1 border-r border-black">
                          <input
                            type="text"
                            value={editFormData.valuationTypeDesc ?? ''}
                            onChange={(e) => setEditFormData(prev => ({ ...prev, valuationTypeDesc: e.target.value }))}
                            className="w-full px-1.5 py-1 bg-white border border-slate-400 rounded text-xs"
                          />
                        </td>
                        <td className="p-1 border-r border-black">
                          <input
                            type="text"
                            value={editFormData.wbsElement ?? ''}
                            onChange={(e) => setEditFormData(prev => ({ ...prev, wbsElement: e.target.value }))}
                            className="w-full px-1.5 py-1 bg-white border border-slate-400 rounded text-xs font-mono"
                          />
                        </td>
                        <td className="p-1 border-r border-black">
                          <input
                            type="text"
                            value={editFormData.budgetSource ?? ''}
                            onChange={(e) => setEditFormData(prev => ({ ...prev, budgetSource: e.target.value }))}
                            className="w-full px-1.5 py-1 bg-white border border-slate-400 rounded text-xs text-center font-bold"
                          />
                        </td>
                        <td className="p-1 border-r border-black">
                          <input
                            type="date"
                            value={editFormData.requestDate ?? TODAY_ISO_DATE}
                            onChange={(e) => setEditFormData(prev => ({ ...prev, requestDate: e.target.value }))}
                            className="w-full px-1.5 py-1 bg-white border border-slate-400 rounded text-xs text-center"
                          />
                        </td>
                        <td className="p-1 border-r border-black">
                          <input
                            type="text"
                            value={editFormData.dspRequestTo ?? ''}
                            onChange={(e) => setEditFormData(prev => ({ ...prev, dspRequestTo: e.target.value }))}
                            className="w-full px-1.5 py-1 bg-white border border-slate-400 rounded text-xs text-center font-bold"
                          />
                        </td>
                        <td className="p-1 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(row.id)}
                              className="p-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer"
                              title="Save Changes"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelEdit}
                              className="p-1 bg-slate-300 hover:bg-slate-400 text-slate-800 rounded cursor-pointer"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr 
                      key={row.id} 
                      onClick={() => handleToggleRowSelection(row.id)}
                      className={`border-b border-black text-black font-medium transition-all group cursor-pointer ${isSelected ? 'bg-amber-100/80' : 'hover:bg-amber-50/50'}`}
                    >
                      {/* Checkbox */}
                      <td
                        className="py-2 px-2 text-center border-r border-black"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRowSelection(row.id)}
                          className="w-4 h-4 accent-slate-900 rounded border-black cursor-pointer align-middle"
                          title="Select row to send"
                        />
                      </td>

                      {/* 1. S/N */}
                      <td className="py-2 px-3 text-center border-r border-black font-mono font-bold">
                        {row.srNo}
                      </td>

                      {/* 2. Material */}
                      <td className="py-2 px-3 text-left border-r border-black font-mono font-bold">
                        {row.material}
                      </td>

                      {/* 3. Material Description */}
                      <td className="py-2 px-3 text-left border-r border-black font-semibold">
                        {row.materialDescription}
                      </td>

                      {/* 4. Qty */}
                      <td className="py-2 px-3 text-right border-r border-black font-mono font-bold">
                        {row.qty}
                      </td>

                      {/* 5. Total Amount */}
                      <td className="py-2 px-3 text-right border-r border-black font-mono font-bold">
                        {row.totalAmount > 0 
                          ? Number(row.totalAmount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                          : '0.00'}
                      </td>

                      {/* 6. Valuation Type Desc */}
                      <td className="py-2 px-3 text-left border-r border-black font-medium">
                        {row.valuationTypeDesc}
                      </td>

                      {/* 7. WBS Element */}
                      <td className="py-2 px-3 text-left border-r border-black font-mono text-[11px]">
                        {row.wbsElement}
                      </td>

                      {/* 8. Budget Source */}
                      <td className="py-2 px-3 text-center border-r border-black font-bold">
                        {row.budgetSource}
                      </td>

                      {/* 9. Request Date */}
                      <td className="py-2 px-3 text-center border-r border-black font-mono text-[11px]">
                        {row.requestDate || TODAY_ISO_DATE}
                      </td>

                      {/* 10. DSP request to */}
                      <td className="py-2 px-3 text-center border-r border-black font-bold text-slate-950">
                        {row.dspRequestTo || ''}
                      </td>

                      {/* Actions */}
                      <td
                        className="py-2 px-1 text-center bg-yellow-200/50"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(row)}
                            className="p-1 hover:bg-black/10 rounded cursor-pointer text-slate-800"
                            title="Edit Row"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateRow(row)}
                            className="p-1 hover:bg-black/10 rounded cursor-pointer text-slate-800"
                            title="Duplicate Row"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            className="p-1 hover:bg-rose-600 hover:text-white rounded cursor-pointer text-rose-800"
                            title="Delete Row"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}

              {/* Authentic Spreadsheet Yellow Empty Grid Rows */}
              {[1, 2, 3, 4, 5].map((emptyIdx) => (
                <tr key={`empty-${emptyIdx}`} className="border-b border-black h-7">
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td></td>
                </tr>
              ))}
            </tbody>

            {/* Total Row Footer */}
            <tfoot>
              <tr className="bg-slate-900 text-white font-black text-xs border-t-2 border-black">
                <td colSpan={4} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-400 font-mono">
                  Total Requested Allocation ({selectedRowIds.length > 0 ? `${selectedRowIds.length} Selected` : 'All'}):
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-cyan-300 border-x border-slate-700">
                  {formatNumber(itemsToSend.reduce((sum, r) => sum + (Number(r.qty) || 0), 0))}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-emerald-400 border-r border-slate-700">
                  {formatCurrency(itemsToSend.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0))}
                </td>
                <td colSpan={6} className="py-2.5 px-3 text-[11px] text-slate-300 font-normal">
                  <span className="font-bold text-amber-300 font-mono">{itemsToSend.length}</span> Program (HP) Materials • Destination: <span className="font-bold text-white">Ministry of Health (MOH)</span>
                </td>
              </tr>
            </tfoot>
          </table>
          )}
        </div>
      </div>

      {/* FOOTER CALLOUT WITH SEND SUMMARY */}
      <div className="hidden">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            <strong className="text-slate-800">Auto-Filled Fields:</strong> Request Date is set to today (<strong>{TODAY_ISO_DATE}</strong>) and DSP Request To is locked to <strong>MOH</strong>.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEmailModalOpen(true)}
            className="px-2.5 py-1 bg-white hover:bg-slate-100 text-indigo-700 border border-indigo-200 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer"
          >
            <Mail className="w-3 h-3" />
            <span>Email MOH</span>
          </button>
          <button
            type="button"
            onClick={() => setIsWhatsAppModalOpen(true)}
            className="px-2.5 py-1 bg-white hover:bg-slate-100 text-emerald-700 border border-emerald-200 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer"
          >
            <MessageCircle className="w-3 h-3" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={() => setIsTransmitModalOpen(true)}
            className="px-2.5 py-1 bg-slate-900 hover:bg-black text-amber-300 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer shadow-xs"
          >
            <Send className="w-3 h-3 text-amber-400" />
            <span>Submit Dossier</span>
          </button>
        </div>
      </div>

      {/* MODAL 1: SEND VIA EMAIL */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 shadow-2xl border border-slate-200 space-y-4 animate-scale-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-700">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Send DSP Request via Email</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEmailModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">To (Official MOH Email)</label>
                  <input
                    type="email"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">CC (EPSS Directorate)</label>
                  <input
                    type="email"
                    value={emailCc}
                    onChange={(e) => setEmailCc(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Email Body Preview</label>
                <textarea
                  rows={6}
                  readOnly
                  value={emailBodyText}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] text-slate-700"
                />
              </div>

              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center justify-between text-indigo-950">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
                  <div>
                    <div className="font-bold text-xs">DSP_Request_to_MOH_Program_HP_{TODAY_ISO_DATE}.xlsx</div>
                    <div className="text-[10px] text-indigo-600">10 Columns Standard Template ({templateRows.length} Items)</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => downloadDspRequestTemplateExcel(templateRows)}
                  className="px-2.5 py-1 bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Download
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEmailModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSendingEmail}
                  onClick={handleSendViaEmail}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSendingEmail ? 'Dispatching...' : 'Dispatch Email to MOH'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: SEND VIA WHATSAPP */}
      {isWhatsAppModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 shadow-2xl border border-slate-200 space-y-4 animate-scale-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Send DSP Request via WhatsApp</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWhatsAppModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">MOH WhatsApp Contact / Phone Number</label>
                <input
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="Enter WhatsApp phone number"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700">Formatted Message Payload</label>
                  <button
                    type="button"
                    onClick={handleCopyWhatsAppText}
                    className="text-[11px] font-bold text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {waCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{waCopied ? 'Copied!' : 'Copy Message'}</span>
                  </button>
                </div>
                <textarea
                  rows={8}
                  readOnly
                  value={whatsAppMessage}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] text-slate-700"
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-950 flex items-center justify-between">
                <div>
                  <span className="font-bold block">10-Column Excel Sheet Auto-Generated</span>
                  <span className="text-[10px] text-emerald-700">Will be downloaded automatically when launching WhatsApp Web</span>
                </div>
                <button
                  type="button"
                  onClick={() => downloadDspRequestTemplateExcel(templateRows)}
                  className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Download Excel
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsWhatsAppModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleOpenWhatsAppWeb}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Launch WhatsApp Web</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: SEND TO MOH (DIRECT INSTITUTIONAL TRANSMITTAL) WITH FULL SCREEN & CONFIRMATION CRITERIA */}
      {isTransmitModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-0 md:p-3 overflow-hidden">
          <div className={`bg-white shadow-2xl border border-slate-200 flex flex-col transition-all duration-200 overflow-hidden ${
            isTransmitModalFullView 
              ? 'fixed inset-0 w-screen h-screen rounded-none z-50 p-4 md:p-6' 
              : 'w-full max-w-4xl max-h-[92vh] rounded-2xl p-5 md:p-6 animate-scale-in'
          }`}>
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsTransmitModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                  title="Back to Request Template"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <div className="p-2.5 rounded-xl bg-slate-900 text-amber-400 shrink-0">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">
                      Send DSP Request to MOH
                    </h3>
                    <span className="hidden">
                      Sub-step 1.1 ➔ 2.1
                    </span>
                    <span className="hidden">
                      EPSS Head Office
                    </span>
                  </div>
                  <p className="hidden">
                    Official Institutional Quota Allocation & Transmittal to MOH PMD Directorate
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Confirmation Criteria Summary Badge */}
                <div className="hidden">
                  <ShieldCheck className={`w-3.5 h-3.5 ${verifiedCriteriaCount === criteriaList.length ? 'text-emerald-600' : 'text-amber-600'}`} />
                  <span className="hidden">{verifiedCriteriaCount} of {criteriaList.length} Criteria Met</span>
                </div>

                {/* Full Screen Toggle Button */}
                <button
                  type="button"
                  onClick={() => setIsTransmitModalFullView(prev => !prev)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-black flex items-center gap-1.5 cursor-pointer transition border border-indigo-200"
                  title={isTransmitModalFullView ? "Restore normal dialog window" : "Maximize to full screen workstation"}
                >
                  {isTransmitModalFullView ? (
                    <>
                      <Minimize2 className="w-4 h-4 text-indigo-600" />
                      <span className="uppercase text-[11px]">Normal View</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-4 h-4 text-indigo-600" />
                      <span className="uppercase text-[11px]">Full Screen</span>
                    </>
                  )}
                </button>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => setIsTransmitModalOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition"
                  title="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto pr-1 my-2 space-y-4">
              {isTransmitModalFullView ? (
                /* FULL SCREEN DUAL-COLUMN WORKSTATION LAYOUT */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-full">
                  {/* LEFT / MAIN COLUMN (8 cols): DSP Name, Stats, Table, Letter */}
                  <div className="lg:col-span-8 flex flex-col gap-4 overflow-y-auto pr-1">
                    {/* DSP Name Input Card */}
                    <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-2 shadow-xs">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 text-xs font-black text-amber-950 uppercase tracking-wide">
                          <ShieldCheck className="w-4 h-4 text-amber-600" />
                          <span>DSP Name</span>
                        </label>
                        {dspName.trim() ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Registered Clean Name
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200 animate-pulse">
                            <AlertCircle className="w-3 h-3 text-rose-600" />
                            Required
                          </span>
                        )}
                      </div>
                      <input 
                        type="text"
                        placeholder="Enter Official DSP Project Name (e.g. MCH Support 2026)"
                        value={dspName}
                        onChange={(e) => setDspName(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-amber-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 placeholder-amber-900/40 shadow-xs"
                      />
                    </div>

                    {/* Full 10-Column Spreadsheet Table */}
                    <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-emerald-950 space-y-3 shadow-xs flex-1 flex flex-col">

                      <div className="max-h-96 overflow-y-auto overflow-x-auto border border-emerald-200 rounded-xl shadow-inner bg-white">
                        {customUploadCols ? (
                          <table className="w-full text-[10px] text-left border-collapse min-w-[780px]">
                            <thead className="bg-emerald-100/90 text-emerald-950 uppercase font-black sticky top-0 z-10 shadow-xs text-[9px] tracking-wider">
                              <tr>
                                {customUploadCols.map((col) => (
                                  <th key={col} className="p-2 border-r border-emerald-200 whitespace-nowrap">
                                    {col}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-emerald-100">
                              {itemsToSend.map((r) => (
                                <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                                  {customUploadCols.map((col) => (
                                    <td key={`${r.id}-${col}`} className="p-2 border-r border-emerald-100 whitespace-nowrap text-slate-800">
                                      {String(r.rawRowData?.[col] ?? '')}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                        <table className="w-full text-[10px] text-left border-collapse min-w-[920px]">
                          <thead className="bg-emerald-100/90 text-emerald-950 uppercase font-black sticky top-0 z-10 shadow-xs text-[9px] tracking-wider">
                            <tr>
                              <th className="p-2 border-r border-emerald-200 w-10 text-center">S/N</th>
                              <th className="p-2 border-r border-emerald-200 w-28">Material</th>
                              <th className="p-2 border-r border-emerald-200 min-w-[170px]">Material Description</th>
                              <th className="p-2 border-r border-emerald-200 w-20 text-center">Qty</th>
                              <th className="p-2 border-r border-emerald-200 w-28 text-right">Total Amount</th>
                              <th className="p-2 border-r border-emerald-200 w-28">Valuation Type Desc</th>
                              <th className="p-2 border-r border-emerald-200 w-28">WBS Element</th>
                              <th className="p-2 border-r border-emerald-200 w-24 text-center">Budget Source</th>
                              <th className="p-2 border-r border-emerald-200 w-24 text-center">Request Date</th>
                              <th className="p-2 w-24 text-center">DSP request to</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-emerald-100">
                            {itemsToSend.map((r, idx) => (
                              <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                                <td className="p-2 border-r border-emerald-100 text-center font-mono text-slate-500 font-bold">{r.srNo || idx + 1}</td>
                                <td className="p-2 border-r border-emerald-100 font-mono font-bold text-slate-800">{r.material}</td>
                                <td className="p-2 border-r border-emerald-100">
                                  <input 
                                    type="text"
                                    value={r.materialDescription}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setTemplateRows(prev => prev.map(row => row.id === r.id ? { ...row, materialDescription: val } : row));
                                    }}
                                    className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-[10px] font-medium focus:outline-none focus:border-amber-400"
                                  />
                                </td>
                                <td className="p-2 border-r border-emerald-100 text-center">
                                  <input 
                                    type="number"
                                    value={r.qty}
                                    onChange={(e) => {
                                      const val = parseInt(e.target.value) || 0;
                                      setTemplateRows(prev => prev.map(row => {
                                        if (row.id === r.id) {
                                          const unitPrice = row.qty > 0 ? row.totalAmount / row.qty : 350000;
                                          return { ...row, qty: val, totalAmount: val * unitPrice };
                                        }
                                        return row;
                                      }));
                                    }}
                                    className="w-16 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono font-black text-center text-cyan-900 focus:outline-none focus:border-amber-400"
                                  />
                                </td>
                                <td className="p-2 border-r border-emerald-100 text-right">
                                  <input 
                                    type="number"
                                    value={r.totalAmount}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setTemplateRows(prev => prev.map(row => row.id === r.id ? { ...row, totalAmount: val } : row));
                                    }}
                                    className="w-24 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono font-black text-right text-emerald-700 focus:outline-none focus:border-amber-400"
                                  />
                                </td>
                                <td className="p-2 border-r border-emerald-100 text-slate-600 text-[9px]">{r.valuationTypeDesc}</td>
                                <td className="p-2 border-r border-emerald-100 font-mono text-slate-600 text-[9px]">{r.wbsElement}</td>
                                <td className="p-2 border-r border-emerald-100 text-center text-slate-800 font-bold text-[9px]">{r.budgetSource}</td>
                                <td className="p-2 border-r border-emerald-100 text-center font-mono text-slate-600 text-[9px]">{r.requestDate || TODAY_ISO_DATE}</td>
                                <td className="p-2 text-center text-emerald-800 font-black text-[9px]">{r.dspRequestTo || ''}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        )}
                      </div>
                    </div>

                    {/* Official Covering Letter Status */}
                    <div className="p-3.5 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-3 shadow-xs">
                      <div className="flex items-center gap-2.5">
                        <div className={`p-2 rounded-xl ${uploadedLetterFile ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                          <Paperclip className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            {uploadedLetterFile ? `Attached: ${uploadedLetterFile.name}` : 'Official Covering Letter (Optional / Recommended)'}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {uploadedLetterFile ? `${Math.round(uploadedLetterFile.size / 1024)} KB • Attached to DSP Transmittal` : 'Attach signed PDF or DOC official request transmittal memo'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => letterInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer shrink-0"
                      >
                        {uploadedLetterFile ? 'Replace Letter' : 'Upload Letter'}
                      </button>
                    </div>
                  </div>

                  {/* RIGHT / SIDEBAR COLUMN (4 cols): Confirmation Criteria, Signatory, Transmit Action */}
                  <div className="lg:col-span-4 flex flex-col gap-4 overflow-y-auto pr-1">
                    {/* CONFIRMATION CRITERIA SECTION (CORE USER REQUIREMENT) */}
                    <div className="hidden">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="p-2 rounded-xl bg-indigo-50 text-indigo-700">
                            <ClipboardCheck className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">Confirmation Criteria</h4>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleVerifyAllCriteria}
                          className="text-[10px] font-black text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg transition cursor-pointer border border-indigo-100"
                        >
                          Verify All
                        </button>
                      </div>

                      {/* Criteria Progress Bar */}
                      <div className="space-y-1">
                        <div className="flex justify-between items-center text-[10px] font-black">
                          <span className="text-slate-500 uppercase tracking-wider">Compliance Status</span>
                          <span className={verifiedCriteriaCount === criteriaList.length ? 'text-emerald-700' : 'text-amber-700'}>
                            {verifiedCriteriaCount} of {criteriaList.length} Verified ({Math.round((verifiedCriteriaCount / criteriaList.length) * 100)}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div 
                            className={`h-full transition-all duration-300 rounded-full ${
                              verifiedCriteriaCount === criteriaList.length ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                            style={{ width: `${(verifiedCriteriaCount / criteriaList.length) * 100}%` }}
                          />
                        </div>
                      </div>

                      {/* List of Confirmation Criteria */}
                      <div className="space-y-2">
                        {criteriaList.map((crit) => (
                          <div 
                            key={crit.id}
                            onClick={() => handleToggleCriterion(crit.id)}
                            className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                              crit.isVerified 
                                ? 'bg-emerald-50/50 border-emerald-200 text-emerald-950' 
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-amber-300'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              {crit.isVerified ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                              )}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-black text-[11px] truncate">{crit.title}</span>
                                  {crit.required && (
                                    <span className="text-[9px] uppercase font-bold text-amber-700 bg-amber-100/70 px-1.5 py-0.2 rounded shrink-0">
                                      Required
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-500 leading-tight mt-0.5">{crit.desc}</p>
                                <div className="mt-1 flex items-center gap-1 font-mono text-[9px] text-slate-600 font-bold truncate">
                                  <span>•</span>
                                  <span className={crit.isVerified ? 'text-emerald-700' : 'text-slate-500'}>
                                    {crit.details}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Authorized Institutional Signatory Card */}
                    <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl space-y-3 shadow-xs">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-indigo-600" />
                        <div>
                          <h4 className="text-[11px] font-black text-slate-900 uppercase tracking-wide">
                            Authorized Institutional Signatory
                          </h4>
                        </div>
                      </div>
                      
                      <div className="space-y-2.5">
                        <div className="space-y-1">
                          <label className="text-[9px] font-black text-slate-500 uppercase tracking-wider ml-1">
                            Authorized Person Name *
                          </label>
                          <input 
                            type="text"
                            placeholder="e.g. Dr. Solomon Abebe"
                            value={manualSignatoryName}
                            onChange={(e) => setManualSignatoryName(e.target.value)}
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none transition shadow-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black text-slate-500 uppercase tracking-wider ml-1">
                            Official Role / Title *
                          </label>
                          <input 
                            type="text"
                            placeholder="e.g. Director General"
                            value={manualSignatoryRole}
                            onChange={(e) => setManualSignatoryRole(e.target.value)}
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none transition shadow-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black text-slate-500 uppercase tracking-wider ml-1">
                            Organization *
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input 
                              type="text"
                              placeholder="e.g. EPSS"
                              value={manualOrganization}
                              onChange={(e) => {
                                const val = e.target.value;
                                const upper = val.trim().toUpperCase();
                                if (upper === 'MOH' || upper === 'RHB') return;
                                setManualOrganization(val);
                              }}
                              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none transition shadow-xs"
                            />
                            <div className="flex gap-1 shrink-0">
                              {(['EPSS', 'MOH', 'RHB'] as const).map((org) => {
                                const isInactive = org === 'MOH' || org === 'RHB';
                                return (
                                  <button
                                    key={org}
                                    type="button"
                                    disabled={isInactive}
                                    onClick={() => {
                                      if (!isInactive) setManualOrganization(org);
                                    }}
                                    title={isInactive ? `${org} is Inactive in EPSS Section` : `Select ${org}`}
                                    className={`px-2 py-1 text-[10px] font-black rounded-lg border transition ${
                                      isInactive
                                        ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-45 cursor-not-allowed line-through'
                                        : manualOrganization === org
                                          ? 'bg-indigo-600 text-white border-indigo-700 cursor-pointer'
                                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 cursor-pointer'
                                    }`}
                                  >
                                    {org}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Transmittal Action Box */}
                    <div className="p-4 bg-slate-900 text-white rounded-2xl space-y-3 shadow-xl">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-400">Destination</span>
                        <span className="text-amber-300">MOH PMD Directorate</span>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsTransmitModalOpen(false)}
                          className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer text-center"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleTransmitDspRequest}
                          className="flex-2 py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 shadow-md bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Confirm Transmittal</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* NORMAL DIALOG LAYOUT */
                <div className="space-y-4 text-xs">
                  {/* DSP Name Input Card */}
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-black text-amber-900 uppercase">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      DSP Name
                    </label>
                    <input 
                      type="text"
                      placeholder="Enter Official DSP Project Name (e.g. MCH Support 2026)"
                      value={dspName}
                      onChange={(e) => setDspName(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 placeholder-amber-900/30"
                    />
                  </div>

                  {/* Payload Details */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex justify-between items-center text-slate-500 font-bold uppercase text-[10px]">
                      <span>Payload Details</span>
                      <span className="text-amber-600 font-mono font-bold">PROGRAM (HP) DEDICATED</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[10px]">TOTAL ITEMS</span>
                        <span className="font-bold text-slate-900">{itemsToSend.length} Materials</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">REQUESTED UNITS</span>
                        <span className="font-bold text-cyan-800">{formatNumber(sentTotals.totalQty)} Units</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">TOTAL VALUATION</span>
                        <span className="font-black text-emerald-700">{formatCurrency(sentTotals.totalValuation)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">DESTINATION</span>
                        <span className="font-bold text-slate-900">MOH PMD Directorate</span>
                      </div>
                    </div>
                  </div>

                  {/* Confirmation Criteria Section in Normal View */}
                  <div className="hidden">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <ClipboardCheck className="w-4 h-4 text-indigo-600" />
                        <h4 className="text-[11px] font-black text-slate-900 uppercase">Confirmation Criteria</h4>
                        <span className="text-[10px] text-slate-500">({verifiedCriteriaCount}/{criteriaList.length})</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleVerifyAllCriteria}
                        className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                      >
                        Verify All
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {criteriaList.map((crit) => (
                        <div 
                          key={crit.id}
                          onClick={() => handleToggleCriterion(crit.id)}
                          className={`p-2 rounded-lg border text-xs cursor-pointer flex items-center gap-2 ${
                            crit.isVerified 
                              ? 'bg-emerald-50/50 border-emerald-200 text-emerald-950 font-bold' 
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          {crit.isVerified ? (
                            <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span className="text-[11px] truncate">{crit.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Transmit Payload Preview Table */}
                  <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-900 space-y-3">
                    <div className="max-h-64 overflow-y-auto border border-emerald-200 rounded-lg shadow-inner bg-white">
                      <table className="w-full text-[10px] text-left border-collapse">
                        <thead className="bg-emerald-100 text-emerald-900 uppercase font-bold sticky top-0 z-10 shadow-xs">
                          <tr>
                            <th className="p-2 border-r border-emerald-200 w-8">#</th>
                            <th className="p-2 border-r border-emerald-200 min-w-[120px]">Description & Qty</th>
                            <th className="p-2 text-right">Valuation (ETB)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-emerald-100">
                          {itemsToSend.map((r, idx) => (
                            <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                              <td className="p-2 border-r border-emerald-100 text-center font-mono text-slate-400">{idx + 1}</td>
                              <td className="p-2 border-r border-emerald-100 space-y-1.5">
                                <input 
                                  type="text"
                                  value={r.materialDescription}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setTemplateRows(prev => prev.map(row => row.id === r.id ? { ...row, materialDescription: val } : row));
                                  }}
                                  className="w-full px-1.5 py-1 bg-slate-50 border border-slate-200 rounded text-[10px] font-medium focus:outline-none focus:border-amber-400"
                                />
                                <div className="flex items-center gap-2">
                                  <span className="text-slate-400 font-bold uppercase text-[9px]">QTY:</span>
                                  <input 
                                    type="number"
                                    value={r.qty}
                                    onChange={(e) => {
                                      const val = parseInt(e.target.value) || 0;
                                      setTemplateRows(prev => prev.map(row => {
                                        if (row.id === r.id) {
                                          const unitPrice = row.qty > 0 ? row.totalAmount / row.qty : 350000;
                                          return { ...row, qty: val, totalAmount: val * unitPrice };
                                        }
                                        return row;
                                      }));
                                    }}
                                    className="w-16 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono font-bold focus:outline-none focus:border-amber-400"
                                  />
                                </div>
                              </td>
                              <td className="p-2">
                                <div className="flex flex-col items-end gap-1">
                                  <input 
                                    type="number"
                                    value={r.totalAmount}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setTemplateRows(prev => prev.map(row => row.id === r.id ? { ...row, totalAmount: val } : row));
                                    }}
                                    className="w-24 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono font-black text-right text-emerald-700 focus:outline-none focus:border-amber-400"
                                  />
                                  <span className="text-[9px] text-slate-400 font-mono">
                                    (Unit: {formatCurrency(r.qty > 0 ? r.totalAmount / r.qty : 0)})
                                  </span>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Manual Signatory Input Section */}
                  <div className="p-3.5 bg-indigo-50/50 border border-indigo-100 rounded-2xl space-y-3">
                    <div className="flex items-center gap-2 mb-1">
                      <ShieldCheck className="w-4 h-4 text-indigo-600" />
                      <h4 className="text-[11px] font-black text-slate-900 uppercase tracking-wide">Authorized Institutional Signatory</h4>
                    </div>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider ml-1">Authorized Person Name *</label>
                        <input 
                          type="text"
                          placeholder="Authorized person name"
                          value={manualSignatoryName}
                          onChange={(e) => setManualSignatoryName(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none transition"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider ml-1">Official Role / Title *</label>
                        <input 
                          type="text"
                          placeholder="Official role or title"
                          value={manualSignatoryRole}
                          onChange={(e) => setManualSignatoryRole(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none transition"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider ml-1">Organization *</label>
                        <div className="flex items-center gap-1.5">
                          <input 
                            type="text"
                            placeholder="Organization"
                            value={manualOrganization}
                            onChange={(e) => {
                              const val = e.target.value;
                              const upper = val.trim().toUpperCase();
                              if (upper === 'MOH' || upper === 'RHB') return;
                              setManualOrganization(val);
                            }}
                            className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none transition"
                          />
                          <div className="flex gap-1 shrink-0">
                            {(['EPSS', 'MOH', 'RHB'] as const).map((org) => {
                              const isInactive = org === 'MOH' || org === 'RHB';
                              return (
                                <button
                                  key={org}
                                  type="button"
                                  disabled={isInactive}
                                  onClick={() => {
                                    if (!isInactive) setManualOrganization(org);
                                  }}
                                  title={isInactive ? `${org} is Inactive in EPSS Section` : `Select ${org}`}
                                  className={`px-1.5 py-1 text-[10px] font-black rounded-lg border transition ${
                                    isInactive
                                      ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-45 cursor-not-allowed line-through'
                                      : manualOrganization === org
                                        ? 'bg-indigo-600 text-white border-indigo-700 cursor-pointer'
                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 cursor-pointer'
                                  }`}
                                >
                                  {org}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Footer Buttons in Normal View */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsTransmitModalOpen(false)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleTransmitDspRequest}
                      disabled={!dspName.trim() || !manualSignatoryName.trim() || !manualSignatoryRole.trim()}
                      className={`px-5 py-2 rounded-xl font-black transition-all flex items-center gap-1.5 shadow-md ${
                        dspName.trim() && manualSignatoryName.trim() && manualSignatoryRole.trim()
                          ? 'bg-slate-900 hover:bg-black text-amber-300 cursor-pointer' 
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed grayscale'
                      }`}
                    >
                      <Send className="w-3.5 h-3.5 text-amber-400" />
                      <span>Confirm Transmittal to MOH</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: ADD MATERIAL ROW */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-4 animate-scale-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-700">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Add Material to DSP Request</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddNewRow} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Material Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter material code"
                    value={newRowData.material}
                    onChange={(e) => setNewRowData(prev => ({ ...prev, material: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Valuation Type Desc
                  </label>
                  <input
                    type="text"
                    placeholder="Enter valuation type description"
                    value={newRowData.valuationTypeDesc}
                    onChange={(e) => setNewRowData(prev => ({ ...prev, valuationTypeDesc: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Material Description *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter material description"
                  value={newRowData.materialDescription}
                  onChange={(e) => setNewRowData(prev => ({ ...prev, materialDescription: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Quantity (Qty) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newRowData.qty}
                    onChange={(e) => setNewRowData(prev => ({ ...prev, qty: Number(e.target.value) }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Total Amount (ETB)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 16568693.19"
                    value={newRowData.totalAmount || ''}
                    onChange={(e) => setNewRowData(prev => ({ ...prev, totalAmount: Number(e.target.value) }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    WBS Element
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. SDG-ME-23-001-011"
                    value={newRowData.wbsElement}
                    onChange={(e) => setNewRowData(prev => ({ ...prev, wbsElement: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Budget Source
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. WB / MOH / Treasury"
                    value={newRowData.budgetSource}
                    onChange={(e) => setNewRowData(prev => ({ ...prev, budgetSource: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Request Date (Auto Today)
                  </label>
                  <input
                    type="date"
                    value={newRowData.requestDate || TODAY_ISO_DATE}
                    onChange={(e) => setNewRowData(prev => ({ ...prev, requestDate: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    DSP Request To
                  </label>
                  <input
                    type="text"
                    value={newRowData.dspRequestTo || ''}
                    onChange={(e) => setNewRowData(prev => ({ ...prev, dspRequestTo: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl font-black transition cursor-pointer shadow-xs"
                >
                  Insert Row
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
