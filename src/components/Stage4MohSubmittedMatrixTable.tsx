import React, { useState, useMemo, useEffect } from 'react';
import {
  Download,
  FileSpreadsheet,
  Search,
  Filter,
  Plus,
  Trash2,
  Check,
  Edit3,
  Copy,
  Building2,
  Calendar,
  Layers,
  Sparkles,
  Maximize2,
  Minimize2,
  CheckCircle2,
  FileText,
  X,
  RefreshCw,
  Printer,
  Send,
  UserCheck,
  FolderArchive,
  Eye,
  Paperclip,
  ChevronDown
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { formatNumber } from '../utils/formatters';
import { DspWorkflowRecord, HealthFacilityRecord } from '../types';
import { getDossierDisplayInfo, resolveCanonicalEpssDspName } from '../utils/dspDisplayUtils';
import { getDspStatusDefinition } from '../utils/dspStatusDefinitions';
import { MASTER_EQUIPMENT_CATALOG } from './RegionBreakdownMatrixTable';
import { extractHfRegions, regionNamesMatch } from '../utils/hfRegions';

export interface Stage4Column {
  id: string;
  name: string; // e.g. "Anesthesia machine"
  code: string; // e.g. "403-XRRD-0101"
}

export interface Stage4Row {
  id: string;
  date?: string;
  region: string;
  zone: string;
  woreda: string;
  healthFacility: string;
  packages: string; // e.g. "MCH"
  plant?: string; // e.g. "AA01", "HO01", "AD01" (EPSS Hub / Delivering Plant)
  quantities: Record<string, number>;
}

export interface Stage4MatrixData {
  date: string;
  region: string;
  columns: Stage4Column[];
  rows: Stage4Row[];
}

export function lookupHubFromHfMasterData(
  facilityName: string,
  _regionName: string,
  hfList: HealthFacilityRecord[] = []
): string {
  if (!facilityName) return '';
  const cleanFac = facilityName.trim().toLowerCase();

  if (hfList && hfList.length > 0) {
    const match = hfList.find(hf => {
      const desc = (hf.customerDescription || '').toLowerCase();
      const cust = (hf.customer || '').toLowerCase();
      return desc.includes(cleanFac) || cleanFac.includes(desc) || cust === cleanFac;
    });

    if (match) {
      if (match.deliveringPlant) return match.deliveringPlant;
      if (match.plant) return match.plant;
      if (match.deliveringPlantDescr) return match.deliveringPlantDescr;
    }
  }

  return '';
}

export const DEFAULT_STAGE_4_COLUMNS: Stage4Column[] = [];

export const DEFAULT_STAGE_4_ROWS: Stage4Row[] = [];

interface Stage4MohSubmittedMatrixTableProps {
  data?: Stage4MatrixData;
  onUpdateData?: (updated: Stage4MatrixData) => void;
  isEditable?: boolean;
  hfListItems?: HealthFacilityRecord[];
  dossiers?: any[];
  sentDossiers?: DspWorkflowRecord[];
  onDeleteSentDossier?: (dossierId: string) => void;
  selectedDossierId?: string;
  onSelectDossier?: (dossierId: string) => void;
  title?: string;
  subtitle?: string;
  onTransmitEPSS?: (metadata: {
    signatory: string;
    role: string;
    organization: string;
    dspName?: string;
    date: string;
    matrixData: Stage4MatrixData;
  }) => void;
}

export const Stage4MohSubmittedMatrixTable: React.FC<Stage4MohSubmittedMatrixTableProps> = ({
  data,
  onUpdateData,
  isEditable = true,
  hfListItems = [],
  dossiers = [],
  sentDossiers = [],
  onDeleteSentDossier,
  selectedDossierId = '',
  onSelectDossier,
  title = 'DSP Submitted MOH to EPSS - Health Facility Breakdown Matrix',
  subtitle = '',
  onTransmitEPSS
}) => {
  const [internalDate, setInternalDate] = useState<string>(data?.date || new Date().toISOString().split('T')[0]);
  const [columns, setColumns] = useState<Stage4Column[]>(data?.columns || DEFAULT_STAGE_4_COLUMNS);
  const [rows, setRows] = useState<Stage4Row[]>(data?.rows || DEFAULT_STAGE_4_ROWS);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRegionFilter, setSelectedRegionFilter] = useState<string>('all');
  const [selectedZone, setSelectedZone] = useState('all');
  const [selectedPackage, setSelectedPackage] = useState('all');
  const [isEditingMode, setIsEditingMode] = useState(isEditable);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Column configurator modal
  const [isColumnPickerOpen, setIsColumnPickerOpen] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [newColumnCode, setNewColumnCode] = useState('');
  const [batchQtyInputs, setBatchQtyInputs] = useState<Record<string, string>>({});
  const [matrixTemplateFormat, setMatrixTemplateFormat] = useState<'moh-to-epss' | 'dsp-aggr-submitted-to-epss'>('moh-to-epss');

  // Transmittal Modal State
  const [isTransmitModalOpen, setIsTransmitModalOpen] = useState(false);
  const [signatoryName, setSignatoryName] = useState('');
  const [signatoryRole, setSignatoryRole] = useState('');
  const [signatoryOrg, setSignatoryOrg] = useState('');
  const [dspProjectTitle, setDspProjectTitle] = useState(() =>
    resolveCanonicalEpssDspName(dossiers, dossiers.find(d => d.id === selectedDossierId) || dossiers[0] || null)
  );

  // Sent Dossiers to EPSS archive state
  const [showSentDossiersSection, setShowSentDossiersSection] = useState(false);
  const [selectedSentDossierId, setSelectedSentDossierId] = useState<string>('');
  const [sentDossierSearchQuery, setSentDossierSearchQuery] = useState<string>('');
  const [confirmDeleteSentId, setConfirmDeleteSentId] = useState<string | null>(null);

  const handleBatchApplyQtyToAllRows = (colId: string, customQty?: number) => {
    const valToApply = customQty !== undefined ? customQty : (Number(batchQtyInputs[colId]) || 0);
    setRows(prevRows =>
      prevRows.map(row => ({
        ...row,
        quantities: {
          ...row.quantities,
          [colId]: valToApply
        }
      }))
    );
    const targetCol = columns.find(c => c.id === colId);
    setToastMessage(`✓ Applied ${valToApply} units of "${targetCol?.name || ''}" across all ${rows.length} facility rows!`);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Mapping analysis & template engine modal state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);

  const handleSelectItemOneByOne = (val: string) => {
    if (!val) return;
    const [code, name] = val.split(':::');
    const itemCode = code || '';
    const itemName = name || '';
    if (!itemCode && !itemName) return;

    const exists = columns.some(c => c.code === itemCode || c.name.toLowerCase() === itemName.toLowerCase());
    if (exists) {
      showToast(`⚠️ "${itemName}" is already in equipment columns.`);
      return;
    }

    const newCol: Stage4Column = {
      id: `col-item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: itemName,
      code: itemCode
    };

    const updatedCols = [...columns, newCol];
    setColumns(updatedCols);

    const updatedRows = rows.map(r => ({
      ...r,
      quantities: { ...r.quantities, [newCol.id]: 0 }
    }));
    setRows(updatedRows);
    notifyChange(updatedCols, updatedRows);
    showToast(`✓ Selected "${itemName} (${itemCode})" & added as column!`);
  };

  const toggleItemOneByOne = (item: { name: string; code: string }) => {
    const existingCol = columns.find(c => c.code === item.code || c.name.toLowerCase() === item.name.toLowerCase());
    if (existingCol) {
      handleRemoveColumn(existingCol.id);
    } else {
      handleSelectItemOneByOne(`${item.code}:::${item.name}`);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleDownloadExactTemplate = (format: 'xlsx' | 'csv' = 'xlsx') => {
    const headersRow1 = [
      'Date', 'Region', 'Zone', 'Woreda', 'Name of health facility', 'List of Packeges',
      ...columns.map(c => c.name)
    ];
    const headersRow2 = [
      '', '', '', '', '', 'List of Packeges',
      ...columns.map(c => c.code)
    ];

    const exportRows = rows.map(r => [
      r.date || internalDate, r.region, r.zone, r.woreda, r.healthFacility, r.packages,
      ...columns.map(c => r.quantities[c.id] ?? 0)
    ]);

    if (format === 'csv') {
      const csvData = [
        headersRow1,
        headersRow2,
        ...exportRows
      ].map(r => r.map(c => `"${c}"`).join(',')).join('\n');

      const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Health_Facility_Allocation_Matrix_Template_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('✓ Downloaded Health Facility Matrix CSV template!');
      return;
    }

    const aoa = [
      headersRow1,
      headersRow2,
      ...exportRows
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 13 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 38 }, { wch: 16 },
      ...columns.map(() => ({ wch: 20 }))
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'HF Allocation Matrix');
    XLSX.writeFile(wb, `Health_Facility_Allocation_Matrix_Template_${new Date().toISOString().split('T')[0]}.xlsx`);
    showToast('✓ Downloaded Health Facility Matrix Excel (.xlsx) template!');
  };

  const notifyChange = (updatedCols: Stage4Column[], updatedRows: Stage4Row[]) => {
    if (onUpdateData) {
      const derivedRegion =
        selectedRegionFilter === 'all'
          ? Array.from(new Set(updatedRows.map(r => (r.region || '').trim()).filter(Boolean))).join(', ')
          : selectedRegionFilter;
      onUpdateData({
        date: internalDate,
        region: derivedRegion,
        columns: updatedCols,
        rows: updatedRows
      });
    }
  };

  // Sync when data prop changes
  useEffect(() => {
    if (data) {
      if (data.date) setInternalDate(data.date);
      setColumns(data.columns || []);
      setRows(data.rows || []);
      setSelectedRegionFilter('all');
      setSelectedZone('all');
      setSelectedPackage('all');
    }
  }, [data]);

  // Sync default DSP Project title with canonical EPSS-created DSP Name when available
  useEffect(() => {
    const activeDossier = dossiers.find(d => d.id === selectedDossierId) || dossiers[0] || null;
    const canonical = resolveCanonicalEpssDspName(dossiers, activeDossier);
    if (canonical) {
      setDspProjectTitle(canonical);
    }
  }, [selectedDossierId, dossiers]);

  const uniqueRegions = useMemo(() => {
    const hfRegions = extractHfRegions(hfListItems);
    if (hfRegions.length > 0) return hfRegions;
    const set = new Set<string>();
    rows.forEach(r => { if (r.region) set.add(r.region.trim()); });
    return Array.from(set).filter(Boolean).sort();
  }, [hfListItems, rows]);

  const uniqueZones = useMemo(() => {
    const set = new Set<string>();
    rows.forEach(r => {
      if (selectedRegionFilter === 'all' || regionNamesMatch(r.region, selectedRegionFilter)) {
        if (r.zone) set.add(r.zone);
      }
    });
    return Array.from(set).sort();
  }, [rows, selectedRegionFilter]);

  const uniquePackages = useMemo(() => {
    const set = new Set<string>();
    rows.forEach(r => { if (r.packages) set.add(r.packages); });
    return Array.from(set).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter(r => {
      const matchRegion = selectedRegionFilter === 'all' || regionNamesMatch(r.region, selectedRegionFilter);
      const matchZone = selectedZone === 'all' || r.zone === selectedZone;
      const matchPackage = selectedPackage === 'all' || r.packages === selectedPackage;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        r.region.toLowerCase().includes(q) ||
        r.zone.toLowerCase().includes(q) ||
        r.woreda.toLowerCase().includes(q) ||
        r.healthFacility.toLowerCase().includes(q) ||
        r.packages.toLowerCase().includes(q);

      return matchRegion && matchZone && matchPackage && matchSearch;
    });
  }, [rows, selectedRegionFilter, selectedZone, selectedPackage, searchQuery]);

  // Column totals
  const columnTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    columns.forEach(col => {
      totals[col.id] = filteredRows.reduce((sum, r) => sum + (Number(r.quantities[col.id]) || 0), 0);
    });
    return totals;
  }, [columns, filteredRows]);

  const grandTotalUnits = useMemo(() => {
    return Object.values(columnTotals).reduce((sum, val) => sum + val, 0);
  }, [columnTotals]);

  // Sent Dossiers to EPSS archive derivations
  const sentEpssDossiers = useMemo(() => {
    return Array.isArray(sentDossiers) ? sentDossiers : [];
  }, [sentDossiers]);

  const activeSentDossier = useMemo(() => {
    if (sentEpssDossiers.length === 0) return null;
    if (selectedSentDossierId) {
      const found = sentEpssDossiers.find(d => d.id === selectedSentDossierId);
      if (found) return found;
    }
    return sentEpssDossiers[0];
  }, [sentEpssDossiers, selectedSentDossierId]);

  const extractDossierMatrix = (dossier: DspWorkflowRecord | null): { columns: Stage4Column[]; rows: any[] } => {
    if (!dossier) return { columns: [], rows: [] };
    if (dossier.stage4MatrixData && Array.isArray(dossier.stage4MatrixData.rows) && Array.isArray(dossier.stage4MatrixData.columns)) {
      return {
        columns: dossier.stage4MatrixData.columns,
        rows: dossier.stage4MatrixData.rows
      };
    }
    if (dossier.facilityMatrixData && Array.isArray(dossier.facilityMatrixData.rows) && Array.isArray(dossier.facilityMatrixData.columns)) {
      return {
        columns: dossier.facilityMatrixData.columns,
        rows: dossier.facilityMatrixData.rows
      };
    }
    return { columns: [], rows: [] };
  };

  const activeSentMatrix = useMemo(() => extractDossierMatrix(activeSentDossier), [activeSentDossier]);

  const filteredActiveSentMatrixRows = useMemo(() => {
    const q = sentDossierSearchQuery.trim().toLowerCase();
    if (!q) return activeSentMatrix.rows;
    return activeSentMatrix.rows.filter((r: any) =>
      String(r.region || '').toLowerCase().includes(q) ||
      String(r.zone || '').toLowerCase().includes(q) ||
      String(r.woreda || '').toLowerCase().includes(q) ||
      String(r.healthFacility || r.customerDescription || '').toLowerCase().includes(q) ||
      String(r.packages || '').toLowerCase().includes(q)
    );
  }, [activeSentMatrix.rows, sentDossierSearchQuery]);

  const activeSentStats = useMemo(() => {
    const colTotals: Record<string, number> = {};
    let totalUnits = 0;
    activeSentMatrix.columns.forEach((col) => {
      const colSum = filteredActiveSentMatrixRows.reduce(
        (sum: number, row: any) => sum + (Number(row.quantities?.[col.id] ?? row.quantities?.[col.code]) || 0),
        0
      );
      colTotals[col.id] = colSum;
      totalUnits += colSum;
    });
    return { colTotals, totalUnits };
  }, [activeSentMatrix.columns, filteredActiveSentMatrixRows]);

  const handleDownloadSentDossierExcel = (dossier: DspWorkflowRecord) => {
    const matrix = extractDossierMatrix(dossier);
    const safeRef = String(dossier.dspRefNumber || dossier.dspName || 'Sent_EPSS_Archive').replace(/[^a-zA-Z0-9_-]/g, '_');

    if (matrix.rows.length > 0 && matrix.columns.length > 0) {
      const headerRow1 = ['S/N', 'Date', 'Region', 'Zone', 'Woreda', 'Name of health facility', 'List of Packages', ...matrix.columns.map(c => c.name), 'Row Total'];
      const headerRow2 = ['', '', '', '', '', '', '', ...matrix.columns.map(c => c.code), 'Units'];
      const dataRows = matrix.rows.map((r: any, idx: number) => {
        const rowSum = matrix.columns.reduce((sum, c) => sum + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0);
        return [
          idx + 1,
          r.date || dossier.dateSubmitted || '',
          r.region || '',
          r.zone || '',
          r.woreda || '',
          r.healthFacility || r.customerDescription || '',
          r.packages || '',
          ...matrix.columns.map(c => Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0),
          rowSum
        ];
      });
      const totalRow = [
        '', '', '', '', '', 'TOTAL', `${matrix.rows.length} Facilities`,
        ...matrix.columns.map(c => matrix.rows.reduce((sum: number, r: any) => sum + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0)),
        matrix.rows.reduce((sum: number, r: any) => sum + matrix.columns.reduce((cs, c) => cs + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0), 0)
      ];
      const ws = XLSX.utils.aoa_to_sheet([headerRow1, headerRow2, ...dataRows, totalRow]);
      ws['!cols'] = [
        { wch: 6 }, { wch: 13 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 34 }, { wch: 16 },
        ...matrix.columns.map(() => ({ wch: 18 })), { wch: 12 }
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Sent to EPSS Matrix');
      XLSX.writeFile(wb, `MOH_Sent_to_EPSS_${safeRef}.xlsx`);
      showToast(`✓ Downloaded Excel for ${dossier.dspName || dossier.dspRefNumber}`);
      return;
    }

    const items = dossier.itemsIncluded || [];
    const aoa = [
      ['S/N', 'Material', 'Material Description', 'Qty'],
      ...items.map((it: any, idx: number) => [idx + 1, it.material || '', it.description || it.materialDescription || '', Number(it.quantity ?? it.qty) || 0])
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Archive Items');
    XLSX.writeFile(wb, `MOH_Sent_to_EPSS_${safeRef}.xlsx`);
    showToast(`✓ Downloaded Excel for ${dossier.dspName || dossier.dspRefNumber}`);
  };

  const handleDownloadSentDossierCSV = (dossier: DspWorkflowRecord) => {
    const matrix = extractDossierMatrix(dossier);
    const safeRef = String(dossier.dspRefNumber || dossier.dspName || 'Sent_EPSS_Archive').replace(/[^a-zA-Z0-9_-]/g, '_');
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    let lines: string[] = [];
    if (matrix.rows.length > 0 && matrix.columns.length > 0) {
      const h1 = ['S/N', 'Date', 'Region', 'Zone', 'Woreda', 'Name of health facility', 'List of Packages', ...matrix.columns.map(c => c.name), 'Row Total'];
      const h2 = ['', '', '', '', '', '', '', ...matrix.columns.map(c => c.code), 'Units'];
      lines = [
        h1.map(esc).join(','),
        h2.map(esc).join(','),
        ...matrix.rows.map((r: any, idx: number) => {
          const rowSum = matrix.columns.reduce((sum, c) => sum + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0);
          return [
            idx + 1,
            r.date || dossier.dateSubmitted || '',
            r.region || '',
            r.zone || '',
            r.woreda || '',
            r.healthFacility || r.customerDescription || '',
            r.packages || '',
            ...matrix.columns.map(c => Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0),
            rowSum
          ].map(esc).join(',');
        })
      ];
    } else {
      lines = [
        ['S/N', 'Material', 'Material Description', 'Qty'].map(esc).join(','),
        ...(dossier.itemsIncluded || []).map((it: any, idx: number) =>
          [idx + 1, it.material || '', it.description || it.materialDescription || '', Number(it.quantity ?? it.qty) || 0].map(esc).join(',')
        )
      ];
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MOH_Sent_to_EPSS_${safeRef}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded CSV for ${dossier.dspName || dossier.dspRefNumber}`);
  };

  const handleDownloadSentDossierSummary = (dossier: DspWorkflowRecord) => {
    if (dossier.pdfFile && (dossier.pdfFile as any).blob) {
      const url = URL.createObjectURL((dossier.pdfFile as any).blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = dossier.pdfFile.name || 'Sent_Archive_Letter.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(`✓ Downloaded attachment ${dossier.pdfFile.name}`);
      return;
    }

    const matrix = extractDossierMatrix(dossier);
    const dspInfo = getDossierDisplayInfo(dossier);
    const totalUnits = matrix.rows.length > 0
      ? matrix.rows.reduce((sum: number, r: any) => sum + matrix.columns.reduce((cs, c) => cs + (Number(r.quantities?.[c.id] ?? r.quantities?.[c.code]) || 0), 0), 0)
      : (dossier.totalQuantity || 0);
    const summaryText = [
      'DSP SENT ARCHIVE SUMMARY (MOH -> EPSS HEAD OFFICE)',
      '================================================',
      `DSP Name: ${dossier.dspName || dspInfo.dspName || '-'}`,
      `Reference Number: ${dossier.dspRefNumber || '-'}`,
      `Official Letter Ref: ${dossier.officialLetterRef || '-'}`,
      `Date Submitted: ${dossier.dateSubmitted || '-'}`,
      `Authorized Person: ${dossier.authorizedPerson || dossier.signatory || dspInfo.authorizedPerson || '-'}`,
      `Role: ${dossier.role || dossier.signatoryRole || dspInfo.role || '-'}`,
      `Organization: ${dossier.organization || dossier.senderOrg || dspInfo.organization || '-'}`,
      `Status: Sent to EPSS HO`,
      `Targeted Regions: ${(dossier.targetedRegions || []).join(', ') || '-'}`,
      `Total Facilities: ${matrix.rows.length || dossier.targetedFacilitiesCount || 0}`,
      `Total Equipment Columns: ${matrix.columns.length || dossier.totalDevices || 0}`,
      `Total Units: ${totalUnits}`,
      '',
      'NOTES:',
      dossier.notes || '-'
    ].join('\n');

    const safeRef = String(dossier.dspRefNumber || dossier.dspName || 'Sent_EPSS_Archive').replace(/[^a-zA-Z0-9_-]/g, '_');
    const blob = new Blob([summaryText], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MOH_Sent_to_EPSS_Summary_${safeRef}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`✓ Downloaded summary for ${dossier.dspName || dossier.dspRefNumber}`);
  };

  // Cell quantity change
  const handleQuantityChange = (rowId: string, colId: string, value: string) => {
    const num = Math.max(0, parseInt(value, 10) || 0);
    const updated = rows.map(r => {
      if (r.id === rowId) {
        return {
          ...r,
          quantities: {
            ...r.quantities,
            [colId]: num
          }
        };
      }
      return r;
    });
    setRows(updated);
    notifyChange(columns, updated);
  };

  // Row field change
  const handleRowFieldChange = (rowId: string, field: keyof Omit<Stage4Row, 'quantities'>, value: string) => {
    const updated = rows.map(r => {
      if (r.id === rowId) {
        return { ...r, [field]: value };
      }
      return r;
    });
    setRows(updated);
    notifyChange(columns, updated);
  };

  // Add Row
  const handleAddRow = () => {
    const newRow: Stage4Row = {
      id: `s4-row-${Date.now()}`,
      region: selectedRegionFilter !== 'all' ? selectedRegionFilter : '',
      zone: '',
      woreda: '',
      healthFacility: '',
      packages: '',
      quantities: {}
    };
    columns.forEach(col => {
      newRow.quantities[col.id] = 0;
    });
    const updated = [...rows, newRow];
    setRows(updated);
    notifyChange(columns, updated);
    showToast('✓ Added blank facility row');
  };

  // Delete Row
  const handleDeleteRow = (rowId: string) => {
    if (rows.length <= 1) {
      alert('Cannot delete the last row.');
      return;
    }
    const updated = rows.filter(r => r.id !== rowId);
    setRows(updated);
    notifyChange(columns, updated);
  };

  // Add Column
  const handleAddColumn = () => {
    if (!newColumnName.trim()) return;
    const colCode = newColumnCode.trim();
    const newCol: Stage4Column = {
      id: `col-${Date.now()}`,
      name: newColumnName.trim(),
      code: colCode
    };
    const updatedCols = [...columns, newCol];
    setColumns(updatedCols);

    const updatedRows = rows.map(r => ({
      ...r,
      quantities: {
        ...r.quantities,
        [newCol.id]: 0
      }
    }));
    setRows(updatedRows);
    notifyChange(updatedCols, updatedRows);

    setNewColumnName('');
    setNewColumnCode('');
    setIsColumnPickerOpen(false);
    showToast(`✓ Added column: ${newCol.name} (${newCol.code})`);
  };

  // Remove Column
  const handleRemoveColumn = (colId: string) => {
    if (columns.length <= 1) {
      alert('Cannot remove the last equipment column.');
      return;
    }
    const updatedCols = columns.filter(c => c.id !== colId);
    setColumns(updatedCols);
    const updatedRows = rows.map(r => {
      const copy = { ...r.quantities };
      delete copy[colId];
      return { ...r, quantities: copy };
    });
    setRows(updatedRows);
    notifyChange(updatedCols, updatedRows);
    showToast('✓ Removed equipment column');
  };

  // Update Column Header
  const handleUpdateColumnHeader = (colId: string, name: string, code: string) => {
    const updatedCols = columns.map(c => c.id === colId ? { ...c, name, code } : c);
    setColumns(updatedCols);
    notifyChange(updatedCols, rows);
  };

  // Export to Excel with two-tier header (no HUB column in MOH -> EPSS format)
  const handleExportExcel = () => {
    const headerRow1: string[] = [
      'Date',
      'Region',
      'Zone',
      'Woreda',
      'Name of health facility',
      'List of Packeges',
      ...columns.map(c => c.name)
    ];

    const headerRow2: string[] = [
      '',
      '',
      '',
      '',
      '',
      'List of Packeges',
      ...columns.map(c => c.code)
    ];

    const dataRows = filteredRows.map(r => [
      r.date || internalDate,
      r.region,
      r.zone,
      r.woreda,
      r.healthFacility,
      r.packages,
      ...columns.map(c => r.quantities[c.id] !== undefined ? r.quantities[c.id] : 0)
    ]);

    const totalRow = [
      '',
      'TOTAL',
      '',
      '',
      `${filteredRows.length} Facilities`,
      '',
      ...columns.map(c => columnTotals[c.id] || 0)
    ];

    const aoa = [headerRow1, headerRow2, ...dataRows, totalRow];
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Set column widths
    ws['!cols'] = [
      { wch: 12 },
      { wch: 16 },
      { wch: 18 },
      { wch: 12 },
      { wch: 28 },
      { wch: 18 },
      ...columns.map(() => ({ wch: 22 }))
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MOH_EPSS_Breakdown_Matrix');
    XLSX.writeFile(wb, `Stage4_MOH_to_EPSS_Matrix_${new Date().toISOString().split('T')[0]}.xlsx`);
    showToast('✓ Excel export downloaded successfully!');
  };

  // Download Blank Template (no HUB column)
  const handleDownloadBlankTemplate = () => {
    const headerRow1 = [
      'Date',
      'Region',
      'Zone',
      'Woreda',
      'Name of health facility',
      'List of Packeges',
      ...columns.map(c => c.name)
    ];

    const headerRow2 = [
      '',
      '',
      '',
      '',
      '',
      'List of Packeges',
      ...columns.map(c => c.code)
    ];

    const aoa = [headerRow1, headerRow2];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 13 },
      { wch: 16 },
      { wch: 18 },
      { wch: 12 },
      { wch: 28 },
      { wch: 18 },
      ...columns.map(() => ({ wch: 22 }))
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, `Stage4_MOH_EPSS_Breakdown_Template.xlsx`);
    showToast('✓ Template downloaded successfully!');
  };

  return (
    <div className={`space-y-4 ${isFullScreen ? 'fixed inset-0 z-[60] w-screen h-screen bg-slate-50 p-4 md:p-6 overflow-y-auto' : ''}`}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 size={16} className="text-emerald-400" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-purple-600 text-white shadow-sm">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black text-slate-900 tracking-tight">
                {matrixTemplateFormat === 'dsp-aggr-submitted-to-epss' 
                  ? 'DSP Aggr. Submitted to EPSS - Health Facility Matrix' 
                  : title}
              </h2>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {isEditable && (
            <>
              {/* Send to EPSS Button - Prominent Action */}
              <button
                type="button"
                onClick={() => setIsTransmitModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer border-b-4 border-amber-700 shadow-md transition-all active:border-b-0 active:translate-y-[2px]"
                title="Send official aggregated breakdown matrix directly to EPSS Head Office"
              >
                <Send size={15} className="text-slate-950" />
                <span className="uppercase font-black tracking-wider">Send to EPSS</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
            title="Export to Excel with two-tier headers"
          >
            <FileSpreadsheet size={14} />
            <span>Export Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTemplateModal(true)}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
            title="Download blank matrix templates"
          >
            <Download size={14} className="text-purple-600" />
          </button>

          {isEditable && (
            <button
              type="button"
              onClick={() => setIsEditingMode(!isEditingMode)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border ${
                isEditingMode
                  ? 'bg-purple-50 border-purple-300 text-purple-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Edit3 size={14} />
              <span>{isEditingMode ? 'Finish Editing' : 'Edit Matrix'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullScreen(!isFullScreen)}
            className="p-2 rounded-xl bg-white hover:bg-slate-50 text-slate-500 border border-slate-200 cursor-pointer transition"
            title={isFullScreen ? 'Exit full screen' : 'Expand full screen'}
          >
            {isFullScreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>



      {/* SENT DOSSIERS TO EPSS (2.5) ARCHIVE & DETAIL VIEWER */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => setShowSentDossiersSection(prev => !prev)}
          className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer text-left"
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <FolderArchive className="w-4 h-4 text-cyan-600 shrink-0" />
            <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Sent Archives to EPSS
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-cyan-100 text-cyan-900 border border-cyan-200">
              {sentEpssDossiers.length} {sentEpssDossiers.length === 1 ? 'Archive' : 'Archives'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-500 shrink-0 font-bold ml-2">
            <span>{showSentDossiersSection ? 'Hide Sent Archives' : 'Show Sent Archives'}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showSentDossiersSection ? 'rotate-180' : ''}`} />
          </div>
        </button>

        {showSentDossiersSection && (
          <div className="p-4 border-t border-slate-200 space-y-4">
            {sentEpssDossiers.length === 0 ? (
              <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-1.5">
                <FileText className="w-6 h-6 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-700">No archives sent to EPSS yet.</p>
                <p className="text-[11px] text-slate-500">
                  Review your aggregated matrix below and click <strong className="text-slate-700">Send to EPSS</strong> to archive what you send here.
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
                        <th className="py-2 px-3 border border-slate-900">DSP Name</th>
                        <th className="py-2 px-3 border border-slate-900">Authorized Person</th>
                        <th className="py-2 px-3 border border-slate-900">Role</th>
                        <th className="py-2 px-3 border border-slate-900 text-center">Status</th>
                        <th className="py-2 px-3 border border-slate-900 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="font-medium text-slate-900">
                      {sentEpssDossiers.map((dossier, idx) => {
                        const isSelected = activeSentDossier?.id === dossier.id;
                        const dspInfo = getDossierDisplayInfo(dossier, idx);
                        const displayStatus = dossier.status === 'Received by EPSS HO' ? 'Sent to EPSS HO' : dossier.status;
                        const statusDef = getDspStatusDefinition(displayStatus, '2.5', 'moh-osp-management');
                        return (
                          <tr
                            key={dossier.id}
                            onClick={() => setSelectedSentDossierId(dossier.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-cyan-50/90' : 'bg-white hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-2 px-3 border border-slate-900 text-center font-mono font-bold">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 whitespace-nowrap font-mono text-slate-800">
                              {dossier.dateSubmitted || '-'}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 font-bold text-slate-950">
                              <div>{dossier.dspName || dspInfo.dspName || dossier.subject || dossier.dspRefNumber}</div>
                              {dossier.pdfFile?.name && (
                                <div className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-medium text-amber-800">
                                  <Paperclip className="w-3 h-3" />
                                  <span>{dossier.pdfFile.name}</span>
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 text-slate-900">
                              {dossier.authorizedPerson || dossier.signatory || dspInfo.authorizedPerson || '-'}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 text-slate-800">
                              {dossier.role || dossier.signatoryRole || dspInfo.role || '-'}
                            </td>
                            <td className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusDef.badgeClasses}`}
                                title={statusDef.description}
                              >
                                {statusDef.label}
                              </span>
                            </td>
                            <td className="py-2 px-3 border border-slate-900" onClick={e => e.stopPropagation()}>
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedSentDossierId(dossier.id)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition ${
                                    isSelected
                                      ? 'bg-cyan-500 text-white'
                                      : 'bg-slate-900 hover:bg-black text-white'
                                  }`}
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{isSelected ? 'Viewing' : 'View'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadSentDossierExcel(dossier)}
                                  className="p-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                                  title="Download Archive Excel (.xlsx)"
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadSentDossierSummary(dossier)}
                                  className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 cursor-pointer"
                                  title="Download Archive Summary"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                                {onDeleteSentDossier && (
                                  confirmDeleteSentId === dossier.id ? (
                                    <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-300 rounded px-1 py-0.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onDeleteSentDossier(dossier.id);
                                          if (selectedSentDossierId === dossier.id) setSelectedSentDossierId('');
                                          setConfirmDeleteSentId(null);
                                          showToast(`✓ Removed sent archive ${dossier.dspRefNumber || dossier.dspName}`);
                                        }}
                                        className="p-1 rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                                        title="Confirm Delete"
                                      >
                                        <Check className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteSentId(null)}
                                        className="p-1 rounded bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 cursor-pointer"
                                        title="Cancel"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteSentId(dossier.id)}
                                      className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                      title="Remove Sent Archive"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )
                                )}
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
                    {/* Active Sent Dossier Action Bar */}
                    <div className="bg-slate-900 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-slate-200 flex items-center gap-2 flex-wrap">
                        <span className="text-white font-black">{activeSentDossier.dspName || activeSentDossier.dspRefNumber}</span>
                        {activeSentDossier.dspRefNumber && (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-cyan-300">
                            {activeSentDossier.dspRefNumber}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadSentDossierSummary(activeSentDossier)}
                          className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Summary</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSentDossierExcel(activeSentDossier)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Excel</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSentDossierCSV(activeSentDossier)}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-slate-700"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-300" />
                          <span>CSV</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer border border-slate-700"
                          title="Print Sent Archive"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Search Strip */}
                    {activeSentMatrix.rows.length > 0 && (
                      <div className="bg-slate-50 border-b border-slate-200 p-3 flex items-center justify-end">
                        <div className="relative w-full md:w-72">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={sentDossierSearchQuery}
                            onChange={e => setSentDossierSearchQuery(e.target.value)}
                            placeholder="Search facility, region, zone, woreda..."
                            className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                      </div>
                    )}

                    {/* Exact Transmitted Health Facility Breakdown Matrix */}
                    <div className="overflow-x-auto bg-white">
                      {activeSentMatrix.rows.length > 0 && activeSentMatrix.columns.length > 0 ? (
                        <table className="w-full border-collapse text-xs select-text">
                          <thead>
                            <tr className="bg-[#fed7aa] border-b border-slate-300 text-slate-900 font-bold">
                              <th className="py-2 px-3 text-center border-r border-slate-300 w-12">S/N</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[100px] italic">Date</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[120px]">Region</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[120px]">Zone</th>
                              <th className="py-2 px-3 text-center border-r border-slate-300 min-w-[90px]">Woreda</th>
                              <th className="py-2 px-3 text-left border-r border-slate-300 min-w-[220px]">Name of health facility</th>
                              <th className="py-2 px-3 text-center border-r border-slate-300 min-w-[110px] bg-[#dbeafe]">List of Packages</th>
                              {activeSentMatrix.columns.map(col => (
                                <th key={`sent-25-h1-${col.id}`} className="py-1.5 px-2 text-center border-r border-slate-300 min-w-[150px] bg-[#fed7aa] font-bold leading-tight">
                                  {col.name}
                                </th>
                              ))}
                              <th className="py-2 px-3 text-center bg-yellow-200 text-slate-950 font-black w-24">Row Total</th>
                            </tr>
                            <tr className="bg-white border-b-2 border-slate-900 text-slate-700 font-mono text-[10px]">
                              <th className="bg-[#ffedd5] border-r border-slate-200"></th>
                              <th className="bg-[#ffedd5] border-r border-slate-200"></th>
                              <th className="bg-[#ffedd5] border-r border-slate-200"></th>
                              <th className="bg-[#ffedd5] border-r border-slate-200"></th>
                              <th className="bg-[#ffedd5] border-r border-slate-200"></th>
                              <th className="bg-[#ffedd5] border-r border-slate-200 font-sans text-[10px] text-slate-500 px-3 text-left font-bold uppercase">
                                Facility Breakdown
                              </th>
                              <th className="bg-[#eff6ff] border-r border-slate-200 font-sans text-[10px] text-slate-600 px-2 text-center italic">
                                Package
                              </th>
                              {activeSentMatrix.columns.map(col => (
                                <th key={`sent-25-h2-${col.id}`} className="py-1 px-2 text-center border-r border-slate-300 font-bold text-slate-900">
                                  {col.code}
                                </th>
                              ))}
                              <th className="bg-yellow-100 text-center text-[10px] font-bold text-slate-800">Units</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredActiveSentMatrixRows.length === 0 ? (
                              <tr>
                                <td colSpan={activeSentMatrix.columns.length + 8} className="py-8 text-center text-slate-500 font-bold">
                                  No matching health facilities found inside this sent archive.
                                </td>
                              </tr>
                            ) : (
                              filteredActiveSentMatrixRows.map((row: any, idx: number) => {
                                const rowSum = activeSentMatrix.columns.reduce(
                                  (sum, col) => sum + (Number(row.quantities?.[col.id] ?? row.quantities?.[col.code]) || 0),
                                  0
                                );
                                return (
                                  <tr key={row.id || idx} className="border-b border-slate-200 hover:bg-cyan-50/40">
                                    <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-600">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-mono text-slate-700 whitespace-nowrap">
                                      {row.date || activeSentDossier.dateSubmitted || '-'}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-900">
                                      {row.region || '-'}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 text-slate-700">
                                      {row.zone || '-'}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 text-center font-mono text-slate-700">
                                      {row.woreda || '-'}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-900">
                                      {row.healthFacility || row.customerDescription || '-'}
                                    </td>
                                    <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-blue-900 bg-[#dbeafe]/30">
                                      {row.packages || '-'}
                                    </td>
                                    {activeSentMatrix.columns.map(col => {
                                      const val = Number(row.quantities?.[col.id] ?? row.quantities?.[col.code]) || 0;
                                      return (
                                        <td
                                          key={`sent-25-cell-${row.id || idx}-${col.id}`}
                                          className={`py-2 px-2 border-r border-slate-200 text-center font-mono font-bold ${
                                            val > 0 ? 'text-slate-950 font-black' : 'text-slate-400'
                                          }`}
                                        >
                                          {formatNumber(val)}
                                        </td>
                                      );
                                    })}
                                    <td className="py-2 px-3 text-center font-mono font-black text-amber-950 bg-amber-50">
                                      {formatNumber(rowSum)}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                          {filteredActiveSentMatrixRows.length > 0 && (
                            <tfoot>
                              <tr className="bg-slate-900 text-white font-black text-xs">
                                <td colSpan={7} className="py-2.5 px-3 text-right uppercase tracking-wider text-amber-400 font-mono">
                                  Total Earmarked Units Sent ({filteredActiveSentMatrixRows.length} Facilities):
                                </td>
                                {activeSentMatrix.columns.map(col => (
                                  <td key={`sent-25-tot-${col.id}`} className="py-2.5 px-2 text-center border-r border-slate-700 font-mono text-cyan-300">
                                    {formatNumber(activeSentStats.colTotals[col.id] || 0)}
                                  </td>
                                ))}
                                <td className="py-2.5 px-3 text-center font-mono text-emerald-300 bg-emerald-950">
                                  {formatNumber(activeSentStats.totalUnits)}
                                </td>
                              </tr>
                            </tfoot>
                          )}
                        </table>
                      ) : (
                        <table className="w-full border-collapse text-xs select-text">
                          <thead>
                            <tr className="bg-[#FFA500] text-black italic font-bold text-xs border-b-2 border-black">
                              <th className="py-2 px-3 text-center border-r border-black w-12">S/N</th>
                              <th className="py-2 px-3 text-left border-r border-black font-mono">Material</th>
                              <th className="py-2 px-3 text-left border-r border-black">Material Description</th>
                              <th className="py-2 px-3 text-right">Qty</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(activeSentDossier.itemsIncluded || []).length === 0 ? (
                              <tr>
                                <td colSpan={4} className="py-8 text-center text-slate-500 font-bold">
                                  No facility matrix rows or line items recorded inside this archive.
                                </td>
                              </tr>
                            ) : (
                              (activeSentDossier.itemsIncluded || []).map((it: any, idx: number) => (
                                <tr key={`sent-25-fb-${idx}`} className="border-b border-slate-200 hover:bg-amber-50/40">
                                  <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-600">{idx + 1}</td>
                                  <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-indigo-900">{it.material}</td>
                                  <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-900">{it.description || it.materialDescription}</td>
                                  <td className="py-2 px-3 text-right font-mono font-bold text-cyan-800">{formatNumber(Number(it.quantity ?? it.qty) || 0)}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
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

      {/* Column Configurator Drawer */}
      {isColumnPickerOpen && (
        <div className="bg-white border border-purple-200 rounded-xl p-3.5 text-xs space-y-3 animate-in fade-in duration-200 shadow-sm">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-slate-100 pb-2.5 gap-2">
            <span className="font-bold text-slate-900 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-purple-600" />
              <span>Selectable Equipment Columns in Matrix ({columns.length})</span>
            </span>
            <span className="text-[10px] text-slate-500 font-mono">Select items one by one from catalog or click &times; to remove item</span>
          </div>

          {/* Select Item One by One Dropdown & Checklist Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 bg-purple-50/80 border border-purple-200 p-2 rounded-xl text-xs">
            <div className="flex items-center gap-2 flex-1 w-full">
              <span className="font-bold text-purple-950 shrink-0 flex items-center gap-1 text-[11px]">
                <CheckCircle2 size={15} className="text-purple-600" />
                <span>Select Item One by One:</span>
              </span>
              <select
                onChange={(e) => {
                  if (e.target.value) {
                    handleSelectItemOneByOne(e.target.value);
                    e.target.value = '';
                  }
                }}
                defaultValue=""
                className="flex-1 bg-white border border-purple-300 text-slate-900 rounded-lg px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer shadow-2xs"
              >
                <option value="" disabled>⚡ -- Pick Equipment Item One by One from Catalog --</option>
                {MASTER_EQUIPMENT_CATALOG.map((item, idx) => (
                  <option key={`${item.code}-${idx}`} value={`${item.code}:::${item.name}`}>
                    {item.name} ({item.code})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setIsChecklistOpen(!isChecklistOpen)}
              className="px-3 py-1.5 rounded-lg bg-purple-900 hover:bg-black text-purple-200 font-bold text-xs transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-2xs"
            >
              <Check className="w-3.5 h-3.5 text-purple-400" />
              <span>{isChecklistOpen ? 'Hide Item Checklist' : '📋 Checklist (Select One by One)'}</span>
            </button>
          </div>

          {/* Item Checklist Drawer (Select / Deselect One by One) */}
          {isChecklistOpen && (
            <div className="p-3 bg-purple-50/40 border border-purple-200 rounded-xl space-y-2 animate-in fade-in">
              <div className="flex items-center justify-between text-[11px] font-bold text-purple-950">
                <span>Master Catalog Items Checklist — Click any item to select or deselect one by one:</span>
                <span className="font-mono text-purple-900 font-extrabold bg-purple-200 px-2 py-0.5 rounded-full text-[10px]">
                  {columns.length} Columns Selected
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-1.5 bg-white rounded-lg border border-slate-200">
                {MASTER_EQUIPMENT_CATALOG.map((catItem, idx) => {
                  const isSelected = columns.some(c => c.code === catItem.code || c.name.toLowerCase() === catItem.name.toLowerCase());
                  return (
                    <label
                      key={`check-${catItem.code}-${idx}`}
                      className={`flex items-center gap-2 p-2 rounded-lg border transition cursor-pointer text-[11px] ${
                        isSelected
                          ? 'bg-purple-100/90 border-purple-400 text-purple-950 font-bold'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleItemOneByOne(catItem)}
                        className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 border-slate-300 cursor-pointer"
                      />
                      <div className="truncate flex-1">
                        <div className="truncate font-semibold">{catItem.name}</div>
                        <div className="text-[10px] font-mono text-slate-500">{catItem.code}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active Columns Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {columns.map(col => (
              <div
                key={col.id}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50 border border-purple-200 text-slate-800 font-mono text-[11px]"
              >
                <span className="font-bold text-purple-900">{col.name}</span>
                <span className="text-[10px] text-slate-500">({col.code})</span>
                <button
                  type="button"
                  onClick={() => handleRemoveColumn(col.id)}
                  className="ml-1 p-0.5 hover:bg-rose-100 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                  title="Remove column"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          {/* APPLIED SELECTED ITEMS EXACT QUANTITIES SUMMARY TABLE */}
          {columns.length > 0 && (
            <div className="mt-2 border border-purple-200 rounded-xl overflow-hidden bg-white shadow-2xs">
              <div className="px-3 py-2 bg-gradient-to-r from-purple-600 to-indigo-700 text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide">
                  <Sparkles className="w-4 h-4 text-purple-200" />
                  <span>Applied Equipment Quantities Table ({columns.length} Selected Items)</span>
                </div>
                <span className="text-[10px] font-mono font-bold bg-purple-950/40 text-purple-100 px-2.5 py-0.5 rounded-full border border-purple-300/40">
                  Total Earmarked Units: {formatNumber(rows.reduce((total, r) => total + columns.reduce((s, c) => s + (Number(r.quantities[c.id]) || 0), 0), 0))}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-purple-50/80 text-purple-950 font-bold text-[11px] sticky top-0 border-b border-purple-200">
                    <tr>
                      <th className="py-2 px-3 w-10 text-center">#</th>
                      <th className="py-2 px-3">Equipment Item Description</th>
                      <th className="py-2 px-3">SAP Material Code</th>
                      <th className="py-2 px-3 text-center">Allocated Facilities</th>
                      <th className="py-2 px-3 text-right">Applied Total Quantity</th>
                      <th className="py-2 px-3 text-center">Batch Set Qty to All Rows</th>
                      <th className="py-2 px-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {columns.map((col, idx) => {
                      const totalQty = rows.reduce((sum, r) => sum + (Number(r.quantities[col.id]) || 0), 0);
                      const facCount = rows.filter(r => (Number(r.quantities[col.id]) || 0) > 0).length;
                      return (
                        <tr key={`applied-sum-${col.id}`} className="hover:bg-purple-50/50 transition-colors">
                          <td className="py-2 px-3 text-center text-slate-400 font-sans text-xs">{idx + 1}</td>
                          <td className="py-2 px-3 font-sans font-bold text-slate-900">
                            {col.name}
                          </td>
                          <td className="py-2 px-3 text-purple-800 font-bold">
                            {col.code || ''}
                          </td>
                          <td className="py-2 px-3 text-center font-sans">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                              {facCount} / {rows.length} Rows
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-black text-emerald-700 text-xs">
                            {formatNumber(totalQty)} units
                          </td>
                          <td className="py-2 px-3 text-center font-sans">
                            <div className="flex items-center justify-center gap-1">
                              <input
                                type="number"
                                min="0"
                                placeholder="Qty"
                                value={batchQtyInputs[col.id] || ''}
                                onChange={(e) => setBatchQtyInputs(prev => ({ ...prev, [col.id]: e.target.value }))}
                                className="w-16 px-2 py-1 bg-white border border-purple-300 rounded text-xs font-mono font-bold text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleBatchApplyQtyToAllRows(col.id)}
                                className="px-2 py-1 rounded bg-purple-600 hover:bg-purple-700 text-white font-bold text-[10px] transition cursor-pointer whitespace-nowrap"
                                title={`Apply specified quantity to all ${rows.length} facility rows`}
                              >
                                Apply All
                              </button>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveColumn(col.id)}
                              className="p-1 hover:bg-rose-100 text-rose-600 rounded transition cursor-pointer"
                              title="Remove item column"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center gap-2 pt-2 border-t border-slate-100">
            <input
              type="text"
              placeholder="New Equipment Description (e.g. Suction Machine)..."
              value={newColumnName}
              onChange={(e) => setNewColumnName(e.target.value)}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-purple-500"
            />
            <input
              type="text"
              placeholder="SAP Material Code (e.g. 403-XRRD-0101)..."
              value={newColumnCode}
              onChange={(e) => setNewColumnCode(e.target.value)}
              className="w-full sm:w-48 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:outline-none focus:border-purple-500"
            />
            <button
              type="button"
              onClick={handleAddColumn}
              className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold text-xs cursor-pointer shadow-sm"
            >
              Add Column
            </button>
          </div>
        </div>
      )}

      {/* SPREADSHEET TABLE: Matching Exact User Attachment Format */}
      <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse font-sans">
            <thead>
              {/* Header Row 1: Matching Image 1 (Date, Region, Zone, Woreda, Name of health facility, List of Packeges) */}
              <tr className="border-b border-slate-300 text-xs font-medium">
                <th className="p-2.5 bg-white font-bold border-r border-slate-300 min-w-[90px] text-slate-900">
                  Date
                </th>
                <th className="p-2.5 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold min-w-[120px]">
                  Region
                </th>
                <th className="p-2.5 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold min-w-[130px]">
                  Zone
                </th>
                <th className="p-2.5 italic bg-[#fef08a] text-slate-900 border-r border-slate-300 font-semibold min-w-[80px] text-center">
                  Woreda
                </th>
                <th className="p-2.5 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold min-w-[200px]">
                  Name of health facility
                </th>
                <th className="p-2.5 italic bg-[#dbeafe] text-slate-900 border-r border-slate-300 font-semibold min-w-[130px] text-center">
                  List of Packeges
                </th>
                {columns.map(col => (
                  <th
                    key={col.id}
                    className="p-2.5 bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold text-left min-w-[170px] leading-tight"
                  >
                    {isEditingMode ? (
                      <input
                        type="text"
                        value={col.name}
                        onChange={(e) => handleUpdateColumnHeader(col.id, e.target.value, col.code)}
                        className="w-full bg-white border border-purple-300 rounded p-1 text-xs font-bold text-slate-900 focus:outline-none focus:border-purple-500"
                        placeholder="Item Description..."
                      />
                    ) : (
                      <div title={col.name}>{col.name}</div>
                    )}
                  </th>
                ))}
                {isEditingMode && (
                  <th className="p-2 bg-slate-100 text-center text-slate-500 font-bold min-w-[60px]">
                    Action
                  </th>
                )}
              </tr>

              {/* Header Row 2: Sub-headers with SAP Material Numbers & Light Blue Subheader */}
              <tr className="border-b border-slate-300 bg-white text-[11px] font-mono">
                <th className="p-2 bg-white border-r border-slate-300"></th>
                <th className="p-2 bg-[#ffedd5] border-r border-slate-300"></th>
                <th className="p-2 bg-[#ffedd5] border-r border-slate-300"></th>
                <th className="p-2 bg-[#fef9c3] border-r border-slate-300"></th>
                <th className="p-2 bg-[#ffedd5] border-r border-slate-300"></th>
                <th className="p-2 italic bg-[#dbeafe] text-slate-900 border-r border-slate-300 font-semibold text-center">
                  List of Packeges
                </th>
                {columns.map(col => (
                  <th
                    key={col.id}
                    className="p-2 bg-white text-slate-800 border-r border-slate-300 font-mono text-[11px] font-bold text-left tracking-tight"
                  >
                    {isEditingMode ? (
                      <input
                        type="text"
                        value={col.code}
                        onChange={(e) => handleUpdateColumnHeader(col.id, col.name, e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded p-0.5 text-[11px] font-mono text-slate-800 focus:outline-none focus:border-purple-500"
                        placeholder="SAP Code..."
                      />
                    ) : (
                      <div className="font-mono">{col.code}</div>
                    )}
                  </th>
                ))}
                {isEditingMode && (
                  <th className="p-2 bg-slate-100 text-center"></th>
                )}
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-slate-200 text-slate-800 bg-white">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + (isEditingMode ? 7 : 6)} className="py-12 text-center text-slate-400">
                    No matching facilities found in this filter. Click "+ Add Facility Row" to add a new record.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    {/* Date */}
                    <td className="p-2 border-r border-slate-200 text-slate-600 font-mono text-[11px] text-center whitespace-nowrap">
                      {isEditingMode ? (
                        <input
                          type="text"
                          value={row.date || internalDate}
                          onChange={(e) => handleRowFieldChange(row.id, 'date' as any, e.target.value)}
                          className="w-full text-center bg-transparent border-0 border-b border-transparent hover:border-slate-300 focus:border-purple-500 focus:bg-white px-1 py-0.5 rounded text-xs font-mono"
                        />
                      ) : (
                        <span>{row.date || internalDate}</span>
                      )}
                    </td>

                    {/* Region */}
                    <td className="p-2 border-r border-slate-200">
                      {isEditingMode ? (
                        <select
                          value={row.region}
                          onChange={(e) => handleRowFieldChange(row.id, 'region', e.target.value)}
                          className="w-full bg-transparent border-0 border-b border-transparent hover:border-slate-300 focus:border-purple-500 focus:bg-white px-1 py-0.5 rounded text-xs cursor-pointer"
                        >
                          <option value="">-- Select Region --</option>
                          {uniqueRegions.map(reg => <option key={reg} value={reg}>{reg}</option>)}
                        </select>
                      ) : (
                        <span className="font-medium">{row.region}</span>
                      )}
                    </td>

                    {/* Zone */}
                    <td className="p-2 border-r border-slate-200">
                      {isEditingMode ? (
                        <select
                          value={row.zone}
                          onChange={(e) => handleRowFieldChange(row.id, 'zone', e.target.value)}
                          className="w-full bg-transparent border-0 border-b border-transparent hover:border-slate-300 focus:border-purple-500 focus:bg-white px-1 py-0.5 rounded text-xs cursor-pointer"
                        >
                          <option value="">-- Select Zone --</option>
                          {uniqueZones.map(zone => <option key={zone} value={zone}>{zone}</option>)}
                        </select>
                      ) : (
                        <span>{row.zone}</span>
                      )}
                    </td>

                    {/* Woreda */}
                    <td className="p-2 border-r border-slate-200 text-center font-mono">
                      {isEditingMode ? (
                        <select
                          value={row.woreda}
                          onChange={(e) => handleRowFieldChange(row.id, 'woreda', e.target.value)}
                          className="w-full text-center bg-transparent border-0 border-b border-transparent hover:border-slate-300 focus:border-purple-500 focus:bg-white px-1 py-0.5 rounded text-xs font-mono cursor-pointer"
                        >
                          <option value="">-- Select Woreda --</option>
                          {Array.from(new Set(rows.map(r => r.woreda).filter(Boolean))).sort().map(woreda => <option key={woreda} value={woreda}>{woreda}</option>)}
                        </select>
                      ) : (
                        <span>{row.woreda}</span>
                      )}
                    </td>

                    {/* Name of health facility */}
                    <td className="p-2 border-r border-slate-200">
                      {isEditingMode ? (
                        hfListItems.length > 0 ? (
                          <select
                            value={row.healthFacility}
                            onChange={(e) => handleRowFieldChange(row.id, 'healthFacility', e.target.value)}
                            className="w-full bg-transparent border-0 border-b border-transparent hover:border-slate-300 focus:border-purple-500 focus:bg-white px-1 py-0.5 rounded text-xs font-medium text-slate-900 cursor-pointer"
                          >
                            <option value="">-- Select Health Facility --</option>
                            {!hfListItems.some(hf => hf.customerDescription === row.healthFacility) && row.healthFacility && (
                              <option value={row.healthFacility}>{row.healthFacility}</option>
                            )}
                            {hfListItems.map(hf => <option key={hf.id} value={hf.customerDescription}>{hf.customerDescription}</option>)}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={row.healthFacility}
                            onChange={(e) => handleRowFieldChange(row.id, 'healthFacility', e.target.value)}
                            className="w-full bg-transparent border-0 border-b border-transparent hover:border-slate-300 focus:border-purple-500 focus:bg-white px-1 py-0.5 rounded text-xs font-medium text-slate-900"
                          />
                        )
                      ) : (
                        <span className="font-semibold text-slate-900">{row.healthFacility}</span>
                      )}
                    </td>

                    {/* List of Packeges (light blue background matching screenshot) */}
                    <td className="p-2 border-r border-slate-200 text-center bg-[#eff6ff] font-semibold text-blue-900">
                      {isEditingMode ? (
                        <input
                          type="text"
                          value={row.packages}
                          onChange={(e) => handleRowFieldChange(row.id, 'packages', e.target.value)}
                          className="w-full text-center bg-white border border-blue-200 rounded px-1 py-0.5 text-xs font-bold text-blue-900"
                        />
                      ) : (
                        <span>{row.packages}</span>
                      )}
                    </td>

                    {/* Equipment Quantities Cells */}
                    {columns.map(col => (
                      <td key={col.id} className="p-2 border-r border-slate-200 text-right font-mono font-medium">
                        {isEditingMode ? (
                          <input
                            type="number"
                            min="0"
                            value={row.quantities[col.id] !== undefined ? row.quantities[col.id] : 0}
                            onChange={(e) => handleQuantityChange(row.id, col.id, e.target.value)}
                            className="w-full text-right bg-transparent border-0 border-b border-transparent hover:border-purple-300 focus:border-purple-600 focus:bg-purple-50/50 px-1 py-0.5 rounded font-mono font-bold text-slate-900"
                          />
                        ) : (
                          <span className={row.quantities[col.id] > 0 ? 'font-bold text-slate-900' : 'text-slate-300'}>
                            {row.quantities[col.id] || 0}
                          </span>
                        )}
                      </td>
                    ))}

                    {/* Delete Row Action */}
                    {isEditingMode && (
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition"
                          title="Delete row"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>

            {/* Total Footer Row */}
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900 text-xs">
                <td colSpan={5} className="p-2.5 border-r border-slate-300">
                  <div className="flex items-center justify-between">
                    <span className="uppercase tracking-wider text-[11px] font-black text-slate-700">Total Approved Allocation</span>
                    <span className="text-[11px] font-mono text-slate-600">{filteredRows.length} Health Facilities</span>
                  </div>
                </td>
                <td className="p-2.5 border-r border-slate-300 text-center bg-[#dbeafe] text-blue-900 font-mono font-bold">
                  TOTAL
                </td>
                {columns.map(col => (
                  <td key={col.id} className="p-2.5 border-r border-slate-300 text-right font-mono font-black text-purple-900">
                    {formatNumber(columnTotals[col.id] || 0)}
                  </td>
                ))}
                {isEditingMode && <td className="p-2.5 bg-slate-100"></td>}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Official Matrix Template Engine Modal */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200">
            {/* Modal Header */}
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/30">
                  <FileSpreadsheet size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-black tracking-tight uppercase flex items-center gap-2">
                    <span>EPSS Allocation Matrix Template Engine</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-400/20 text-amber-300 font-mono border border-amber-400/30">
                      Official EPSS Standard
                    </span>
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setShowTemplateModal(false)}
                className="p-2 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Template Header Bar */}
            <div className="flex items-center gap-2 p-3 bg-slate-100 border-b border-slate-200">
              <div className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs bg-slate-900 text-amber-400 shadow-md">
                <Building2 size={15} />
                <span>Health Facility Allocation Matrix Template</span>
              </div>
            </div>

            {/* Modal Body Preview */}
            <div className="p-6 overflow-y-auto flex-1 bg-slate-50 space-y-4">
              <div className="space-y-3">
                <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-900 font-medium">
                  📌 <strong>Health Facility Allocation Matrix Layout:</strong> Two-tier equipment allocation matrix with Date, Region, Zone, Woreda, Name of health facility, List of Packages, and Equipment columns.
                </div>

                <div className="border border-slate-300 rounded-2xl overflow-x-auto bg-white shadow-xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-purple-100 border-b border-slate-300 font-bold text-xs text-slate-800">
                        <th className="p-2 border-r border-slate-300">Date</th>
                        <th className="p-2 border-r border-slate-300">Region</th>
                        <th className="p-2 border-r border-slate-300">Zone</th>
                        <th className="p-2 border-r border-slate-300">Woreda</th>
                        <th className="p-2 border-r border-slate-300">Name of health facility</th>
                        <th className="p-2 border-r border-slate-300 bg-purple-200/60 text-purple-950 font-bold">List of Packeges</th>
                        {columns.map(c => (
                          <th key={`tpl-hf-h1-${c.id}`} className="p-2 border-r border-slate-300">{c.name}</th>
                        ))}
                      </tr>
                      <tr className="bg-purple-50 border-b border-slate-300 font-mono text-[11px] text-slate-700">
                        <td className="p-2 border-r border-slate-300"></td>
                        <td className="p-2 border-r border-slate-300"></td>
                        <td className="p-2 border-r border-slate-300"></td>
                        <td className="p-2 border-r border-slate-300"></td>
                        <td className="p-2 border-r border-slate-300"></td>
                        <td className="p-2 border-r border-slate-300 bg-purple-100 italic text-purple-800 text-[10px] text-center">List of Packeges</td>
                        {columns.map(c => (
                          <td key={`tpl-hf-h2-${c.id}`} className="p-2 border-r border-slate-300 font-bold">{c.code}</td>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white font-mono text-xs">
                      {rows.length === 0 ? (
                        <tr>
                          <td colSpan={columns.length + 6} className="p-4 text-center text-slate-400 italic font-sans">
                            No facility rows loaded yet.
                          </td>
                        </tr>
                      ) : (
                        rows.slice(0, 5).map((r, rIdx) => (
                          <tr key={`tpl-hf-r-${r.id || rIdx}`}>
                            <td className="p-2 border-r border-slate-200">{r.date || internalDate}</td>
                            <td className="p-2 border-r border-slate-200">{r.region}</td>
                            <td className="p-2 border-r border-slate-200">{r.zone}</td>
                            <td className="p-2 border-r border-slate-200">{r.woreda}</td>
                            <td className="p-2 border-r border-slate-200 font-sans font-medium">{r.healthFacility}</td>
                            <td className="p-2 border-r border-slate-200 text-center font-sans">{r.packages}</td>
                            {columns.map(c => (
                              <td key={`tpl-hf-c-${r.id}-${c.id}`} className="p-2 border-r border-slate-200 text-right font-bold">
                                {r.quantities[c.id] ?? 0}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            <div className="p-4 bg-white border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-slate-500 font-medium">
                Select download format for matrix template:
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    handleDownloadExactTemplate('csv');
                    setShowTemplateModal(false);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition cursor-pointer flex items-center gap-2"
                >
                  <Download size={15} />
                  <span>Download CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleDownloadExactTemplate('xlsx');
                    setShowTemplateModal(false);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition shadow-lg cursor-pointer flex items-center gap-2"
                >
                  <FileSpreadsheet size={16} />
                  <span>Download Excel (.xlsx)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SEND TO EPSS (MOH TO EPSS TRANSMITTAL WITH FULL-COLUMNS PREVIEW) */}
      {isTransmitModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 font-sans">
          <div className="bg-white rounded-2xl max-w-5xl w-full p-6 shadow-2xl border border-slate-200 flex flex-col gap-5 animate-scale-in max-h-[92vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-[#0a0f1d] text-amber-400 shadow-lg">
                  <Send className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight uppercase">Send Aggregated Breakdown Matrix to EPSS</h3>
                  <p className="hidden">
                    Review full Health Facility breakdown columns before storing as an official archive inside DSP Received from MOH
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTransmitModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-5 pr-1">
              {/* DSP PROJECT NAME (AUTO-FILLED FROM EPSS) */}
              <div className="p-4 bg-amber-50/50 border border-amber-200 rounded-2xl space-y-2 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-amber-700" />
                    <span className="text-[11px] font-black text-amber-900 uppercase tracking-wider">DSP Project Name</span>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Auto-filled from EPSS DSP Request to MOH"
                  value={dspProjectTitle}
                  readOnly
                  disabled
                  className="w-full bg-slate-100 border border-slate-300 rounded-xl px-4 py-3 text-sm font-bold text-slate-800 cursor-not-allowed shadow-sm"
                />
              </div>

              {/* FULL-COLUMNS TRANSMITTAL DATA PREVIEW (EXACT DATA BEING SENT & STORED IN 1.2 DSP RECEIVED FROM MOH) */}
              <div className="border-2 border-slate-900 rounded-2xl overflow-hidden shadow-sm">
                <div className="bg-[#0B1527] px-4 py-2.5 text-white text-[10px] font-black uppercase tracking-widest flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-amber-400" />
                    <span>Exact Data Being Sent to EPSS — Full Columns Preview ({rows.length} Facilities &times; {columns.length} Equipment Columns)</span>
                  </span>
                  <span className="text-amber-300 font-mono">Stored in DSP Received from MOH</span>
                </div>

                <div className="overflow-x-auto bg-white">
                  <table className="w-full text-left border-collapse text-[11px] font-sans">
                    <thead className="sticky top-0 z-10">
                      <tr className="border-b border-slate-300 font-bold">
                        <th className="p-2 bg-[#fed7aa] text-slate-900 border-r border-slate-300 text-center w-10">S/N</th>
                        <th className="p-2 bg-white text-slate-900 border-r border-slate-300 min-w-[90px]">Date</th>
                        <th className="p-2 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 min-w-[100px]">Region</th>
                        <th className="p-2 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 min-w-[110px]">Zone</th>
                        <th className="p-2 italic bg-[#fef08a] text-slate-900 border-r border-slate-300 min-w-[85px] text-center">Woreda</th>
                        <th className="p-2 italic bg-[#fed7aa] text-slate-900 border-r border-slate-300 min-w-[180px]">Name of health facility</th>
                        <th className="p-2 italic bg-[#dbeafe] text-slate-900 border-r border-slate-300 min-w-[110px] text-center">List of Packages</th>
                        {columns.map(col => (
                          <th
                            key={`modal-h1-${col.id}`}
                            className="p-2 bg-[#fed7aa] text-slate-900 border-r border-slate-300 font-semibold text-left min-w-[140px] leading-tight"
                          >
                            <div title={col.name}>{col.name}</div>
                          </th>
                        ))}
                        <th className="p-2 bg-[#fde047] text-slate-900 border-l border-slate-300 text-center min-w-[70px]">Total</th>
                      </tr>
                      <tr className="border-b border-slate-300 bg-white font-mono text-[10px]">
                        <th className="p-1.5 bg-[#ffedd5] border-r border-slate-300"></th>
                        <th className="p-1.5 bg-white border-r border-slate-300"></th>
                        <th className="p-1.5 bg-[#ffedd5] border-r border-slate-300"></th>
                        <th className="p-1.5 bg-[#ffedd5] border-r border-slate-300"></th>
                        <th className="p-1.5 bg-[#fef9c3] border-r border-slate-300"></th>
                        <th className="p-1.5 bg-[#ffedd5] border-r border-slate-300"></th>
                        <th className="p-1.5 italic bg-[#dbeafe] text-slate-900 border-r border-slate-300 text-center font-sans">List of Packages</th>
                        {columns.map(col => (
                          <th key={`modal-h2-${col.id}`} className="p-1.5 bg-white text-slate-800 border-r border-slate-300 font-bold text-left">
                            {col.code}
                          </th>
                        ))}
                        <th className="p-1.5 bg-[#fef08a] text-slate-900 text-center">Units</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {rows.length === 0 ? (
                        <tr>
                          <td colSpan={columns.length + 8} className="py-6 text-center text-slate-400 italic">
                            No facility rows available in matrix.
                          </td>
                        </tr>
                      ) : (
                        rows.map((r, idx) => {
                          const rowSum = columns.reduce((s, c) => s + (Number(r.quantities[c.id]) || 0), 0);
                          return (
                            <tr key={`modal-row-${r.id || idx}`} className="hover:bg-amber-50/40">
                              <td className="p-2 border-r border-slate-200 text-center font-mono font-bold text-slate-500">{idx + 1}</td>
                              <td className="p-2 border-r border-slate-200 font-mono text-slate-600 whitespace-nowrap">{r.date || internalDate}</td>
                              <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{r.region}</td>
                              <td className="p-2 border-r border-slate-200 text-slate-700">{r.zone}</td>
                              <td className="p-2 border-r border-slate-200 text-center font-mono text-slate-700">{r.woreda}</td>
                              <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{r.healthFacility}</td>
                              <td className="p-2 border-r border-slate-200 text-center bg-[#eff6ff] font-bold text-blue-900">{r.packages}</td>
                              {columns.map(col => (
                                <td key={`modal-cell-${r.id}-${col.id}`} className="p-2 border-r border-slate-200 text-right font-mono font-bold text-slate-900">
                                  {Number(r.quantities[col.id]) || 0}
                                </td>
                              ))}
                              <td className="p-2 text-center font-mono font-black text-amber-900 bg-amber-50">{formatNumber(rowSum)}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    <tfoot className="sticky bottom-0 bg-slate-900 text-white font-black text-[11px]">
                      <tr>
                        <td colSpan={7} className="p-2 text-right uppercase tracking-wider text-amber-400 font-mono">
                          TOTAL ({rows.length} Health Facilities):
                        </td>
                        {columns.map(col => {
                          const colSum = rows.reduce((sum, r) => sum + (Number(r.quantities[col.id]) || 0), 0);
                          return (
                            <td key={`modal-tot-${col.id}`} className="p-2 text-right font-mono text-amber-300 border-r border-slate-700">
                              {formatNumber(colSum)}
                            </td>
                          );
                        })}
                        <td className="p-2 text-center font-mono text-emerald-400 bg-slate-950">
                          {formatNumber(rows.reduce((sum, r) => sum + columns.reduce((cs, c) => cs + (Number(r.quantities[c.id]) || 0), 0), 0))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* CONFIRMATION TABLE FOR SELECTED ITEMS */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto bg-white">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 font-bold text-slate-600">
                      <tr>
                        <th className="p-2">Equipment Description</th>
                        <th className="p-2">Material Code</th>
                        <th className="p-2 text-right">Total Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {columns.map(col => {
                        const qty = rows.reduce((sum, r) => sum + (Number(r.quantities[col.id]) || 0), 0);
                        return (
                          <tr key={`conf-${col.id}`} className="hover:bg-slate-50 transition-colors">
                            <td className="p-2 text-slate-900">{col.name}</td>
                            <td className="p-2 text-indigo-600 font-mono font-bold">{col.code}</td>
                            <td className="p-2 text-right font-black text-emerald-700">{formatNumber(qty)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Linked with Health Facility Master Data Info Box */}
              <div className="hidden">
                <div className="shrink-0 w-6 h-6 rounded-full bg-white border border-emerald-200 flex items-center justify-center mt-0.5">
                  <CheckCircle2 size={14} className="text-emerald-500" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-xs font-black text-emerald-900 tracking-tight">Exact Two-Tier Matrix Storage in EPSS (DSP Received from MOH)</h4>
                  <p className="text-[11px] text-emerald-700 leading-relaxed font-medium">
                    Submitting this matrix will transmit and store the exact Date, Region, Zone, Woreda, Health Facility Name, List of Packages, and all Equipment Columns as an official archive inside <strong>DSP Received from MOH</strong>.
                  </p>
                </div>
              </div>

              {/* AUTHORIZED MOH SIGNATORY & INSTITUTIONAL PROFILE */}
              <div className="p-5 bg-white border border-slate-200 rounded-2xl space-y-4 shadow-sm">
                <div className="flex items-center gap-2 text-indigo-900 font-black uppercase text-[11px] tracking-wider">
                  <UserCheck className="w-5 h-5 text-indigo-600" />
                  <span>Authorized MOH Signatory &amp; Institutional Profile</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Authorized Person *</label>
                    <input
                      type="text"
                      placeholder="Name"
                      value={signatoryName}
                      onChange={(e) => setSignatoryName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:border-indigo-500 focus:bg-white outline-none transition shadow-2xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Official Role *</label>
                    <input
                      type="text"
                      placeholder="Title"
                      value={signatoryRole}
                      onChange={(e) => setSignatoryRole(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:border-indigo-500 focus:bg-white outline-none transition shadow-2xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Organization *</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="MOH"
                        value={signatoryOrg}
                        onChange={(e) => {
                          const val = e.target.value;
                          const upper = val.trim().toUpperCase();
                          if (upper === 'EPSS' || upper === 'RHB') return;
                          setSignatoryOrg(val);
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 focus:border-indigo-500 focus:bg-white outline-none transition shadow-2xs"
                      />
                      <div className="flex gap-1 shrink-0">
                        {(['MOH', 'EPSS', 'RHB'] as const).map((org) => {
                          const isInactive = org === 'EPSS' || org === 'RHB';
                          return (
                            <button
                              key={org}
                              type="button"
                              disabled={isInactive}
                              onClick={() => {
                                if (!isInactive) setSignatoryOrg(org);
                              }}
                              title={isInactive ? `${org} is Inactive in MOH Section` : `Select ${org}`}
                              className={`px-1.5 py-1 text-[10px] font-black rounded-lg border transition ${
                                isInactive
                                  ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-45 cursor-not-allowed line-through'
                                  : signatoryOrg === org
                                    ? 'bg-amber-500 text-slate-950 border-amber-600 cursor-pointer'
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
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => setIsTransmitModalOpen(false)}
                className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer text-xs shadow-2xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rows.length === 0 || columns.length === 0}
                onClick={() => {
                  if (!signatoryName.trim()) {
                    alert('Please fill in the Authorized Person Name before transmitting.');
                    return;
                  }

                  const cleanRows: Stage4Row[] = rows.map(({ plant: _omitPlant, ...rest }) => ({
                    ...rest,
                    date: rest.date || internalDate,
                    quantities: { ...(rest.quantities || {}) }
                  }));

                  if (onTransmitEPSS) {
                    const activeDossier = dossiers.find(d => d.id === selectedDossierId);
                    onTransmitEPSS({
                      signatory: signatoryName.trim(),
                      role: signatoryRole.trim(),
                      organization: signatoryOrg,
                      dspName: dspProjectTitle.trim() || activeDossier?.dspName || '',
                      date: internalDate,
                      matrixData: {
                        date: internalDate,
                        region:
                          selectedRegionFilter === 'all'
                            ? Array.from(new Set(cleanRows.map(r => (r.region || '').trim()).filter(Boolean))).join(', ')
                            : selectedRegionFilter,
                        columns: columns.map(c => ({ ...c })),
                        rows: cleanRows
                      }
                    });
                  }

                  setToastMessage(`✓ Successfully Sent Aggregated Breakdown to EPSS! Archived under Sent Archives to EPSS & stored in DSP Received from MOH (Signatory: ${signatoryName}).`);
                  setTimeout(() => setToastMessage(null), 4000);
                  setIsTransmitModalOpen(false);
                }}
                className="px-8 py-3 bg-[#0a0f1d] hover:bg-black disabled:opacity-40 text-amber-400 rounded-xl font-black transition cursor-pointer flex items-center gap-2.5 shadow-xl active:scale-95 text-xs uppercase tracking-wider group"
              >
                <Send className="w-4 h-4 text-amber-400 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                <span>Confirm Transmit to EPSS</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
