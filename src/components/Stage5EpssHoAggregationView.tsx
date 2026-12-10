import React, { useState, useMemo } from 'react';
import {
  GitMerge,
  CheckCircle2,
  AlertCircle,
  Download,
  Filter,
  Search,
  Sparkles,
  ArrowRight,
  Layers,
  RefreshCw,
  Truck,
  FileSpreadsheet,
  FileText,
  ChevronDown,
  ChevronRight,
  Eye,
  SlidersHorizontal,
  BookmarkCheck,
  Check,
  X,
  Plus,
  Trash2,
  Copy,
  Printer,
  Table,
  CheckSquare
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  DspWorkflowRecord,
  HealthFacilityRecord
} from '../types';
import {
  EpssHubInfo,
  getHubByCode,
  mapFacilityToHub
} from '../data/epssHubs';
import { formatNumber } from '../utils/formatters';
import { canonicalizeSubStage, isDossierInTier } from '../data/defaultDspWorkflows';
import { resolveCanonicalEpssDspName } from '../utils/dspDisplayUtils';

export interface Stage5AllocationItem {
  id: string;
  healthFacility: string;
  region: string;
  zone: string;
  woreda: string;
  packages: string;
  hubCode: string;
  hubName: string;
  masterCustomerCode?: string;
  masterFacilityName?: string;
  matchMethod: 'exact-master' | 'fuzzy-master' | 'zone-region-fallback' | 'manual-override' | 'unmapped';
  matchConfidence: number;
  quantities: Record<string, number>;
  totalQty: number;
}

export interface Stage5Column {
  id: string;
  name: string;
  code: string;
}

// Order Process Line Item (SAP Stock Transport Order - STO)
export interface OrderProcessLineItem {
  id: string;
  itemCategory: string; // 'U' (Auto U)
  material: string;     // Material code of item (e.g. '403-XRRD-0101')
  materialDescription: string;
  quantity: number;     // Summary quantity
  plant: string;        // Mapped HUB (Receiving Plant, e.g. 'AD01')
  plantName: string;    // e.g. 'Adama Hub'
  storageLocation: string; // Stor.Location (e.g. '0001')
  purchasingGroup: string; // PGr: 'HP4' (Auto HP4)
  supplyingPlant: string;  // SPlt: 'HO01' (Auto HO01)
  purchasingOrg: string;   // POrg: 'HP02' (Auto HP02)
  contributingFacilities: {
    facilityName: string;
    region: string;
    zone: string;
    woreda: string;
    qty: number;
  }[];
}

interface Stage5EpssHoAggregationViewProps {
  records: DspWorkflowRecord[];
  setRecords: React.Dispatch<React.SetStateAction<DspWorkflowRecord[]>>;
  hfListItems: HealthFacilityRecord[];
  setHfListItems?: React.Dispatch<React.SetStateAction<HealthFacilityRecord[]>>;
  initialTab?: 'aggregated-matrix' | 'order-process';
  onNavigateToMapHfToHub?: () => void;
  onProceedToOrderProcess?: () => void;
  onTriggerCloudSync?: (
    successMsg: string,
    mutation: {
      type: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE' | 'DELIVERY_UPDATE' | 'DELETE' | 'MAINTENANCE_LOG';
      title: string;
      payload?: any;
    }
  ) => void;
}

export const Stage5EpssHoAggregationView: React.FC<Stage5EpssHoAggregationViewProps> = ({
  records,
  setRecords,
  hfListItems = [],
  setHfListItems,
  initialTab = 'aggregated-matrix',
  onNavigateToMapHfToHub,
  onProceedToOrderProcess,
  onTriggerCloudSync
}) => {
  // Strictly isolated to Head Office DSP Management (1.3.1 Map HF to Hub / 1.3.3 / 1.3.4) — excludes MOH 2.x, RHB 3.x, Branch 4.x
  const stage5Dossiers = useMemo(() => {
    return records.filter(r => {
      if (!isDossierInTier(r, 'head-office-dsp')) return false;
      const sub = canonicalizeSubStage(r.subStage, r.stage);
      return (
        r.hubAggregationData?.mappedFromMapHfToHub === true ||
        (r.hubAggregationData?.status === 'Mapped & Ready' &&
          Array.isArray(r.hubAggregationData?.allocations) &&
          r.hubAggregationData.allocations.length > 0 &&
          Array.isArray(r.hubAggregationData?.columns) &&
          r.hubAggregationData.columns.length > 0) ||
        ((sub === '1.3.1' || sub === '1.3' || sub === '1.3.3' || sub === '1.3.4') &&
          Boolean(r.facilityMatrixData?.rows?.some(row => Boolean(row.hub && row.hub.trim() && row.hub !== 'HO01'))))
      );
    });
  }, [records]);

  // Selected Dossier State
  const [selectedDossierId, setSelectedDossierId] = useState<string>(() => {
    return stage5Dossiers[0]?.id || '';
  });

  React.useEffect(() => {
    if (stage5Dossiers.length > 0 && !stage5Dossiers.some(d => d.id === selectedDossierId)) {
      setSelectedDossierId(stage5Dossiers[0].id);
    } else if (stage5Dossiers.length === 0 && selectedDossierId !== '') {
      setSelectedDossierId('');
    }
  }, [stage5Dossiers, selectedDossierId]);

  // Current selected dossier
  const currentDossier = useMemo(() => {
    return stage5Dossiers.find(d => d.id === selectedDossierId) || stage5Dossiers[0] || null;
  }, [stage5Dossiers, selectedDossierId]);

  // View Mode: 'aggregated-matrix' | 'order-process'
  const [viewTab, setViewTab] = useState<'aggregated-matrix' | 'order-process'>(initialTab);
  const [showContributingFacilities, setShowContributingFacilities] = useState(false);

  React.useEffect(() => {
    if (initialTab) {
      setViewTab(initialTab);
    }
  }, [initialTab]);

  // Search & Filters for Matrix
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHubFilter, setSelectedHubFilter] = useState<string>('all');

  // Search & Filters for Order Process
  const [orderProcessSearch, setOrderProcessSearch] = useState('');
  const [orderProcessPlantFilter, setOrderProcessPlantFilter] = useState('all');
  const [orderProcessOverrides, setOrderProcessOverrides] = useState<Record<string, { storageLocation?: string; quantity?: number }>>({});
  const [expandedOrderLineId, setExpandedOrderLineId] = useState<string | null>(null);
  const [showSapPreviewModal, setShowSapPreviewModal] = useState(false);

  // Notifications
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);

  // Modal to add new facility row
  const [isAddFacilityModalOpen, setIsAddFacilityModalOpen] = useState(false);
  const [newFacilityForm, setNewFacilityForm] = useState({
    region: '',
    zone: '',
    woreda: '',
    healthFacility: '',
    packages: '',
    defaultQty: 0
  });

  // Equipment Columns strictly from the mapped 1.3.1 Map HF to Hub dossier (no fake defaults)
  const equipmentColumns: Stage5Column[] = useMemo(() => {
    if (!currentDossier) return [];
    if (currentDossier.hubAggregationData?.columns && currentDossier.hubAggregationData.columns.length > 0) {
      return currentDossier.hubAggregationData.columns;
    }
    if (
      currentDossier.facilityMatrixData?.columns &&
      currentDossier.facilityMatrixData.columns.length > 0 &&
      currentDossier.facilityMatrixData.rows?.some(row => Boolean(row.hub && row.hub.trim() && row.hub !== 'HO01'))
    ) {
      return currentDossier.facilityMatrixData.columns.map(c => ({
        id: c.id,
        name: c.name,
        code: c.code
      }));
    }
    return [];
  }, [currentDossier]);

  // Mapped Health Facility Allocations strictly from 1.3.1 Map HF to Hub (no hardcoded fake rows)
  const allocations: Stage5AllocationItem[] = useMemo(() => {
    if (!currentDossier) return [];
    if (currentDossier.hubAggregationData?.allocations && currentDossier.hubAggregationData.allocations.length > 0) {
      return currentDossier.hubAggregationData.allocations;
    }

    const mappedRows = (currentDossier.facilityMatrixData?.rows || []).filter(
      row => Boolean(row.hub && row.hub.trim() && row.hub !== 'HO01')
    );

    if (mappedRows.length > 0) {
      return mappedRows.map((r: any, idx: number) => {
        const match = mapFacilityToHub(
          r.healthFacility || r.customerDescription || '',
          r.region || '',
          r.zone || '',
          r.woreda || '',
          hfListItems
        );
        const hubCode = (r.hub || '').trim();
        const hubInfo = getHubByCode(hubCode);
        const quantities = r.quantities || {};
        const totalQty = Object.values(quantities).reduce((acc: number, val: any) => acc + (Number(val) || 0), 0) as number;

        return {
          id: r.id || `alloc-s5-${idx}`,
          healthFacility: r.healthFacility || r.customerDescription || '',
          region: r.region || match.region || '',
          zone: r.zone || match.zone || '',
          woreda: r.woreda || match.woreda || '',
          packages: r.packages || '',
          hubCode,
          hubName: hubInfo?.name || match.hubName || hubCode,
          masterCustomerCode: match.masterCustomerCode,
          masterFacilityName: match.masterFacilityName,
          matchMethod: match.matchMethod,
          matchConfidence: match.matchConfidence,
          quantities,
          totalQty
        };
      });
    }

    return [];
  }, [currentDossier, hfListItems]);

  // Item Aggregation grouped strictly by Plant (Mapped Hub from 1.3.1 Map HF to Hub)
  const plantAggregatedRows = useMemo(() => {
    if (allocations.length === 0 || equipmentColumns.length === 0) return [];

    const plantMap = new Map<
      string,
      {
        plant: string;
        plantName: string;
        facilityCount: number;
        quantities: Record<string, number>;
        totalQty: number;
        facilities: Stage5AllocationItem[];
      }
    >();

    allocations.forEach((alloc) => {
      const plantCode = (alloc.hubCode || '').trim().toUpperCase();
      if (!plantCode || plantCode === 'HO01') return;
      const hubInfo = getHubByCode(plantCode);

      let entry = plantMap.get(plantCode);
      if (!entry) {
        entry = {
          plant: plantCode,
          plantName: hubInfo?.name || alloc.hubName || plantCode,
          facilityCount: 0,
          quantities: {},
          totalQty: 0,
          facilities: []
        };
        plantMap.set(plantCode, entry);
      }

      entry.facilityCount += 1;
      entry.facilities.push(alloc);

      equipmentColumns.forEach((col) => {
        const qty = Number(alloc.quantities[col.id]) || 0;
        entry!.quantities[col.id] = (entry!.quantities[col.id] || 0) + qty;
        entry!.totalQty += qty;
      });
    });

    return Array.from(plantMap.values())
      .sort((a, b) => a.plant.localeCompare(b.plant))
      .map((entry, idx) => ({
        sn: idx + 1,
        ...entry
      }));
  }, [allocations, equipmentColumns]);

  const filteredPlantRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return plantAggregatedRows.filter((row) => {
      const matchesHub = selectedHubFilter === 'all' || row.plant === selectedHubFilter;
      const matchesSearch =
        !q ||
        row.plant.toLowerCase().includes(q) ||
        row.plantName.toLowerCase().includes(q) ||
        row.facilities.some((f) => f.healthFacility.toLowerCase().includes(q) || f.region.toLowerCase().includes(q));
      return matchesHub && matchesSearch;
    });
  }, [plantAggregatedRows, searchQuery, selectedHubFilter]);

  // Unique regions
  const uniqueRegions = useMemo(() => {
    return Array.from(new Set(allocations.map(a => a.region).filter(Boolean))).sort();
  }, [allocations]);

  // ============================================================================
  // ORDER PROCESS ENGINE (SAP STO Transfer Order Generation)
  // Summarizes allocations by Receiving Plant (Mapped HUB) and Material (code of item)
  // Columns: I (Auto U), Material (code of item), Quantity (summary), Plant (Mapped HUB),
  //          Stor.Location (default 0001), PGr (Auto HP4), SPlt (Auto HO01), POrg (Auto HP02)
  // ============================================================================
  const orderProcessItems: OrderProcessLineItem[] = useMemo(() => {
    // Map of key `${hubCode}__${materialCode}`
    const map = new Map<string, {
      hubCode: string;
      hubName: string;
      materialCode: string;
      materialName: string;
      totalQty: number;
      facilities: { facilityName: string; region: string; zone: string; woreda: string; qty: number }[];
    }>();

    allocations.forEach(alloc => {
      const hubCode = (alloc.hubCode || '').trim();
      if (!hubCode) return;
      const hubInfo = getHubByCode(hubCode);
      const hubName = hubInfo?.name || alloc.hubName || hubCode;

      equipmentColumns.forEach(col => {
        const qty = Number(alloc.quantities[col.id]) || 0;
        if (qty > 0) {
          const key = `${hubCode}__${col.code}`;
          if (!map.has(key)) {
            map.set(key, {
              hubCode,
              hubName,
              materialCode: col.code,
              materialName: col.name,
              totalQty: 0,
              facilities: []
            });
          }
          const entry = map.get(key)!;
          entry.totalQty += qty;
          entry.facilities.push({
            facilityName: alloc.healthFacility,
            region: alloc.region,
            zone: alloc.zone,
            woreda: alloc.woreda,
            qty
          });
        }
      });
    });

    const lines: OrderProcessLineItem[] = [];
    map.forEach((entry, key) => {
      const lineId = `sto-${key}`;
      const override = orderProcessOverrides[lineId];

      lines.push({
        id: lineId,
        itemCategory: 'U', // under I column You fill Auto U
        material: entry.materialCode, // Material means code of item
        materialDescription: entry.materialName,
        quantity: override?.quantity !== undefined ? override.quantity : entry.totalQty, // quantity is summery
        plant: entry.hubCode, // Plant is Mapped HUB
        plantName: entry.hubName,
        storageLocation: override?.storageLocation || '0001', // Stor.Location
        purchasingGroup: 'HP4', // under PGr Column you fill auto HP4
        supplyingPlant: 'HO01', // under SPlt Column you fill auto HO01
        purchasingOrg: 'HP02',  // under POrg Column you fill auto HP02
        contributingFacilities: entry.facilities
      });
    });

    // Sort by Plant (Mapped Hub) then Material code
    return lines.sort((a, b) => a.plant.localeCompare(b.plant) || a.material.localeCompare(b.material));
  }, [allocations, equipmentColumns, orderProcessOverrides]);

  // Filtered Order Process items
  const filteredOrderProcessItems = useMemo(() => {
    return orderProcessItems.filter(item => {
      const matchesSearch =
        item.material.toLowerCase().includes(orderProcessSearch.toLowerCase()) ||
        item.materialDescription.toLowerCase().includes(orderProcessSearch.toLowerCase()) ||
        item.plant.toLowerCase().includes(orderProcessSearch.toLowerCase()) ||
        item.plantName.toLowerCase().includes(orderProcessSearch.toLowerCase());

      const matchesPlant = orderProcessPlantFilter === 'all' || item.plant === orderProcessPlantFilter;

      return matchesSearch && matchesPlant;
    });
  }, [orderProcessItems, orderProcessSearch, orderProcessPlantFilter]);

  // Aggregation by EPSS Hub
  const hubSummaries = useMemo(() => {
    const hubMap = new Map<string, {
      hub: EpssHubInfo;
      facilities: Stage5AllocationItem[];
      totalQuantity: number;
      quantitiesByItem: Record<string, number>;
    }>();

    allocations.forEach((item) => {
      const hubCode = (item.hubCode || '').trim();
      if (!hubCode) return;
      const hubInfo = getHubByCode(hubCode) || {
        code: hubCode,
        name: item.hubName || hubCode,
        region: item.region || '',
        manager: '',
        phone: ''
      };

      if (!hubMap.has(hubCode)) {
        hubMap.set(hubCode, {
          hub: hubInfo,
          facilities: [],
          totalQuantity: 0,
          quantitiesByItem: {}
        });
      }

      const entry = hubMap.get(hubCode)!;
      entry.facilities.push(item);
      entry.totalQuantity += item.totalQty;

      Object.entries(item.quantities || {}).forEach(([colId, qty]) => {
        entry.quantitiesByItem[colId] = (entry.quantitiesByItem[colId] || 0) + (Number(qty) || 0);
      });
    });

    return Array.from(hubMap.values()).sort((a, b) => b.totalQuantity - a.totalQuantity);
  }, [allocations]);

  // Overall Statistics
  const stats = useMemo(() => {
    const totalFacilities = allocations.length;
    const totalUnits = allocations.reduce((sum, a) => sum + a.totalQty, 0);
    const activeHubsCount = hubSummaries.length;
    const exactMatches = allocations.filter(a => a.matchMethod === 'exact-master').length;
    const fuzzyMatches = allocations.filter(a => a.matchMethod === 'fuzzy-master').length;
    const mappedFacilities = allocations.filter(a => a.matchMethod !== 'unmapped').length;
    const coveragePercent = totalFacilities > 0 ? Math.round((mappedFacilities / totalFacilities) * 100) : 0;
    const totalOrderProcessLines = orderProcessItems.length;
    const totalOrderProcessQty = orderProcessItems.reduce((acc, i) => acc + i.quantity, 0);

    return {
      totalFacilities,
      totalUnits,
      activeHubsCount,
      exactMatches,
      fuzzyMatches,
      mappedFacilities,
      coveragePercent,
      totalOrderProcessLines,
      totalOrderProcessQty
    };
  }, [allocations, hubSummaries, orderProcessItems]);

  // 1. ACTION: Add new health facility row
  const handleAddFacilityRow = () => {
    if (!newFacilityForm.healthFacility.trim() || !currentDossier) return;

    const match = mapFacilityToHub(
      newFacilityForm.healthFacility,
      newFacilityForm.region,
      newFacilityForm.zone,
      newFacilityForm.woreda,
      hfListItems
    );

    const initialQuantities: Record<string, number> = {};
    equipmentColumns.forEach(c => {
      initialQuantities[c.id] = newFacilityForm.defaultQty;
    });

    const newAlloc: Stage5AllocationItem = {
      id: `alloc-new-${Date.now()}`,
      healthFacility: newFacilityForm.healthFacility.trim(),
      region: newFacilityForm.region,
      zone: newFacilityForm.zone.trim(),
      woreda: newFacilityForm.woreda.trim(),
      packages: newFacilityForm.packages.trim(),
      hubCode: match.hubCode,
      hubName: match.hubName,
      masterCustomerCode: match.masterCustomerCode,
      masterFacilityName: match.masterFacilityName,
      matchMethod: match.matchMethod,
      matchConfidence: match.matchConfidence,
      quantities: initialQuantities,
      totalQty: newFacilityForm.defaultQty * equipmentColumns.length
    };

    const updatedAllocations = [...allocations, newAlloc];
    const updatedDossier: DspWorkflowRecord = {
      ...currentDossier,
      targetedFacilitiesCount: updatedAllocations.length,
      totalQuantity: updatedAllocations.reduce((sum, a) => sum + a.totalQty, 0),
      hubAggregationData: {
        ...(currentDossier.hubAggregationData || {}),
        columns: equipmentColumns,
        allocations: updatedAllocations
      }
    };

    setRecords(prev => prev.map(r => r.id === currentDossier.id ? updatedDossier : r));
    setIsAddFacilityModalOpen(false);
    setNewFacilityForm({
      region: '',
      zone: '',
      woreda: '',
      healthFacility: '',
      packages: '',
      defaultQty: 0
    });

    setNotification({
      type: 'success',
      message: `Added ${newAlloc.healthFacility} and auto-mapped to ${newAlloc.hubName}!`
    });
  };

  // 7. ACTION: Export Item Aggregation Excel (.xlsx) matching exact S/N | Plant | Item Name / SAP Code format
  const handleExportExcel = () => {
    if (!currentDossier || plantAggregatedRows.length === 0) return;

    const wb = XLSX.utils.book_new();

    // Sheet 1: Exact Item Aggregation by Plant format
    const aggRow1 = ['S/N', 'Plant', ...equipmentColumns.map(c => c.name)];
    const aggRow2 = ['', '', ...equipmentColumns.map(c => c.code)];
    const aggDataRows = filteredPlantRows.map(r => [
      r.sn,
      r.plant,
      ...equipmentColumns.map(c => r.quantities[c.id] || 0)
    ]);

    const wsAgg = XLSX.utils.aoa_to_sheet([aggRow1, aggRow2, ...aggDataRows]);
    wsAgg['!cols'] = [
      { wch: 8 },
      { wch: 12 },
      ...equipmentColumns.map(() => ({ wch: 24 }))
    ];
    XLSX.utils.book_append_sheet(wb, wsAgg, 'Item_Aggregation_By_Plant');

    // Sheet 2: Source Mapped Facilities from 1.3.1 Map HF to Hub
    const srcRow1 = ['Region', 'Zone', 'Woreda', 'Name of health facility', 'List of Packages', 'Plant', ...equipmentColumns.map(c => c.name)];
    const srcRow2 = ['', '', '', '', 'List of Packages', 'Plant', ...equipmentColumns.map(c => c.code)];
    const srcDataRows = allocations.map(item => [
      item.region,
      item.zone,
      item.woreda,
      item.healthFacility,
      item.packages,
      item.hubCode,
      ...equipmentColumns.map(c => item.quantities[c.id] || 0)
    ]);
    const wsSource = XLSX.utils.aoa_to_sheet([srcRow1, srcRow2, ...srcDataRows]);
    XLSX.utils.book_append_sheet(wb, wsSource, 'Source_Map_HF_to_Hub');

    XLSX.writeFile(wb, `EPSS_Item_Aggregation_By_Plant_${currentDossier.dspRefNumber.replace(/[\/\\]/g, '_')}.xlsx`);

    setNotification({
      type: 'success',
      message: 'Exported Item Aggregation by Plant spreadsheet (.xlsx) matching official two-tier format!'
    });
  };

  // 8. ORDER PROCESS ACTIONS:
  // 8A. Copy SAP STO Table (Clipboard TSV ready for SAP ME21N)
  const handleCopySapClipboard = () => {
    // Columns exactly matching user request:
    // I  Material  Quantity  Plant  Stor.Location  PGr  SPlt  POrg
    const headers = ['I', 'Material', 'Quantity', 'Plant', 'Stor.Location', 'PGr', 'SPlt', 'POrg'];
    const rows = filteredOrderProcessItems.map(item => [
      item.itemCategory,    // 'U'
      item.material,        // code of item
      item.quantity,        // summary quantity
      item.plant,           // Mapped HUB code
      item.storageLocation, // Stor.Location (0001)
      item.purchasingGroup, // 'HP4'
      item.supplyingPlant,  // 'HO01'
      item.purchasingOrg    // 'HP02'
    ]);

    const tsvContent = [headers.join('\t'), ...rows.map(r => r.join('\t'))].join('\n');
    navigator.clipboard.writeText(tsvContent).then(() => {
      setNotification({
        type: 'success',
        message: `Copied ${filteredOrderProcessItems.length} SAP STO lines to clipboard (I=U, PGr=HP4, SPlt=HO01, POrg=HP02). Paste (Ctrl+V) directly into SAP ME21N table!`
      });
    }).catch(() => {
      setShowSapPreviewModal(true);
    });
  };

  // 8B. Export Order Process Excel (.xlsx)
  const handleExportOrderProcessExcel = () => {
    if (!currentDossier) return;

    // Exact required columns:
    // I | Material | Quantity | Plant | Stor.Location | PGr | SPlt | POrg
    const headers = [
      'I',
      'Material',
      'Quantity',
      'Plant',
      'Stor.Location',
      'PGr',
      'SPlt',
      'POrg',
      'Material Description',
      'Plant Name (Mapped HUB)',
      'Source Facilities Count'
    ];

    const rows = filteredOrderProcessItems.map(item => [
      item.itemCategory,    // Auto U
      item.material,        // Material code
      item.quantity,        // Summary quantity
      item.plant,           // Mapped HUB
      item.storageLocation, // Stor.Location
      item.purchasingGroup, // Auto HP4
      item.supplyingPlant,  // Auto HO01
      item.purchasingOrg,   // Auto HP02
      item.materialDescription,
      item.plantName,
      item.contributingFacilities.length
    ]);

    const totalRow = [
      'TOTAL',
      `${filteredOrderProcessItems.length} STO Lines`,
      filteredOrderProcessItems.reduce((sum, item) => sum + item.quantity, 0),
      `${Array.from(new Set(filteredOrderProcessItems.map(i => i.plant))).length} Plants`,
      '',
      '',
      '',
      '',
      '',
      '',
      ''
    ];

    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows, totalRow]);
    ws['!cols'] = [
      { wch: 6 },  // I
      { wch: 18 }, // Material
      { wch: 12 }, // Quantity
      { wch: 10 }, // Plant
      { wch: 14 }, // Stor.Location
      { wch: 8 },  // PGr
      { wch: 8 },  // SPlt
      { wch: 8 },  // POrg
      { wch: 32 }, // Material Description
      { wch: 24 }, // Plant Name
      { wch: 18 }  // Source Facilities
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'SAP_STO_Order_Process');
    XLSX.writeFile(wb, `EPSS_SAP_Order_Process_${currentDossier.dspRefNumber.replace(/[\/\\]/g, '_')}.xlsx`);

    setNotification({
      type: 'success',
      message: 'Exported SAP Order Process (STO) spreadsheet (.xlsx) successfully!'
    });
  };

  // 8C. Export Order Process CSV
  const handleExportOrderProcessCSV = () => {
    if (!currentDossier) return;

    const headers = ['I', 'Material', 'Quantity', 'Plant', 'Stor.Location', 'PGr', 'SPlt', 'POrg'];
    const rows = filteredOrderProcessItems.map(item => [
      `"${item.itemCategory}"`,
      `"${item.material}"`,
      item.quantity,
      `"${item.plant}"`,
      `"${item.storageLocation}"`,
      `"${item.purchasingGroup}"`,
      `"${item.supplyingPlant}"`,
      `"${item.purchasingOrg}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `EPSS_SAP_Order_Process_${currentDossier.dspRefNumber.replace(/[\/\\]/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setNotification({
      type: 'success',
      message: 'Exported SAP Order Process to CSV successfully!'
    });
  };

  // 9. ACTION: Advance to Stage 6 Branch Dispatch Order
  const handleAdvanceToStage6 = () => {
    if (!currentDossier) return;

    const canonicalDspName = resolveCanonicalEpssDspName(records, currentDossier) || currentDossier.dspName || currentDossier.dspRefNumber;
    const newStage6Dossier: DspWorkflowRecord = {
      id: `dsp-stage6-${Date.now()}`,
      dspRefNumber: currentDossier.dspRefNumber.replace('HO-AGG', 'BRANCH-DISP').replace('MOH', 'EPSS-DISP'),
      dspName: canonicalDspName,
      stage: 'epss-to-branch',
      stageTitle: '6. DSP Dispatched to EPSS Branch',
      senderOrg: 'EPSS Head Office (Central Logistics Directorate)',
      recipientOrg: `EPSS Branch Hubs (${hubSummaries.map(h => h.hub.name).slice(0, 3).join(', ')}${hubSummaries.length > 3 ? '...' : ''})`,
      subject: `Branch Dispatch Packing & Transport Order - ${canonicalDspName}`,
      status: 'Submitted & Pending',
      dateSubmitted: new Date().toISOString().split('T')[0],
      totalDevices: equipmentColumns.length,
      totalQuantity: stats.totalUnits,
      totalValuationETB: currentDossier.totalValuationETB || 0,
      targetedRegions: uniqueRegions,
      targetedFacilitiesCount: stats.totalFacilities,
      officialLetterRef: currentDossier.officialLetterRef || '',
      signatory: '',
      signatoryRole: '',
      itemsIncluded: currentDossier.itemsIncluded,
      notes: `Generated from Stage 5 Hub Aggregation & SAP Order Process. Total ${orderProcessItems.length} STO lines mapped to ${hubSummaries.length} EPSS branch plants.`,
      hubAggregationData: {
        ...(currentDossier.hubAggregationData || {}),
        orderProcessLines: orderProcessItems
      }
    };

    setRecords(prev => [newStage6Dossier, ...prev]);

    setNotification({
      type: 'success',
      message: `Generated Stage 6 Branch Dispatch Order (${newStage6Dossier.dspRefNumber}) with ${orderProcessItems.length} SAP STO lines for ${hubSummaries.length} EPSS Branch Hubs!`
    });

    if (onTriggerCloudSync) {
      onTriggerCloudSync(`Advanced to Stage 6 Branch Dispatch: ${newStage6Dossier.dspRefNumber}`, {
        type: 'CREATE',
        title: 'Stage 6 Branch Dispatch Created',
        payload: newStage6Dossier
      });
    }
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Toast Notification */}
      {notification && (
        <div className={`p-3 rounded-xl border flex items-center justify-between text-xs font-medium animate-fadeIn ${
          notification.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : notification.type === 'info'
            ? 'bg-blue-50 border-blue-200 text-blue-900'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{notification.message}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="p-1 hover:bg-black/5 rounded-md transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Control Bar: Dossier Selector + Format Switcher */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-3 px-4 shadow-sm">
        {/* Dossier Picker */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-700 flex-shrink-0">Stage 5 Dossier:</span>
          {stage5Dossiers.length > 0 ? (
            <select
              value={selectedDossierId}
              onChange={(e) => setSelectedDossierId(e.target.value)}
              className="bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-900 rounded-xl px-3 py-1.5 focus:outline-none focus:border-blue-500 cursor-pointer shadow-sm max-w-sm truncate"
            >
              {stage5Dossiers.map(d => (
                <option key={d.id} value={d.id}>
                  {resolveCanonicalEpssDspName(records, d) || d.dspRefNumber} ({d.targetedFacilitiesCount} HFs)
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-amber-700 font-semibold bg-amber-50 px-3 py-1 rounded-lg border border-amber-200">
              No mapped data from 1.3.1 Map HF to Hub yet.
            </span>
          )}
          {currentDossier && resolveCanonicalEpssDspName(records, currentDossier) && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px]">
              <span className="font-bold text-amber-700">DSP Project Name:</span>
              <span className="font-black text-slate-900">{resolveCanonicalEpssDspName(records, currentDossier)}</span>
            </div>
          )}
        </div>

        {/* View Mode Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto">
          <button
            onClick={() => setViewTab('aggregated-matrix')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              viewTab === 'aggregated-matrix'
                ? 'bg-[#0B1527] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400" />
            <span>Item Aggregation (By Plant)</span>
          </button>

          <button
            onClick={() => setViewTab('order-process')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              viewTab === 'order-process'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>ORDER PROCESS (SAP STO)</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
              viewTab === 'order-process' ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-800'
            }`}>
              {orderProcessItems.length}
            </span>
          </button>
        </div>
      </div>

      {/* ============================================================================
          VIEW 1: 1.3.3 ITEM AGGREGATION BY PLANT (EXACTLY FROM 1.3.1 MAP HF TO HUB)
          Format: S/N | Plant (Yellow) | Equipment Description (Peach) / SAP Code (White)
          ============================================================================ */}
      {viewTab === 'aggregated-matrix' && (
        <div className="space-y-3">
          {plantAggregatedRows.length === 0 ? (
            <div className="bg-white border-2 border-dashed border-slate-200 rounded-2xl p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6 text-amber-600" />
              </div>
              <div className="space-y-1 max-w-lg mx-auto">
                <h3 className="text-base font-black text-slate-900">
                  No Mapped Data Received from 1.3.1 Map HF to Hub Yet
                </h3>
              </div>
              {onNavigateToMapHfToHub && (
                <button
                  type="button"
                  onClick={onNavigateToMapHfToHub}
                  className="px-5 py-2.5 rounded-xl bg-[#0B1527] hover:bg-black text-amber-400 font-black text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer shadow-md transition"
                >
                  <GitMerge className="w-4 h-4" />
                  <span>Go to 1.3.1 Map HF to Hub</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Compact Summary & Action Toolbar */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0B1527] text-white text-xs font-bold">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span>Sourced strictly from 1.3.1 Map HF to Hub</span>
                    <span className="text-amber-300 font-mono">
                      ({plantAggregatedRows.length} Plants • {allocations.length} Mapped HFs • {formatNumber(stats.totalUnits)} Units)
                    </span>
                  </div>

                  <div className="relative w-full sm:w-56">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Filter Plant..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <select
                    value={selectedHubFilter}
                    onChange={(e) => setSelectedHubFilter(e.target.value)}
                    className="bg-white border border-slate-200 text-xs text-slate-700 font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-amber-500 cursor-pointer"
                  >
                    <option value="all">All Mapped Plants ({plantAggregatedRows.length})</option>
                    {plantAggregatedRows.map(pr => (
                      <option key={pr.plant} value={pr.plant}>
                        {pr.plant} - {pr.plantName} ({pr.facilityCount} HFs)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setShowContributingFacilities(!showContributingFacilities)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{showContributingFacilities ? 'Hide Source HFs' : `Source HFs (${allocations.length})`}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Excel (.xlsx)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onProceedToOrderProcess) {
                        onProceedToOrderProcess();
                      } else {
                        setViewTab('order-process');
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Proceed to Order Process (1.3.4)</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* CLEAN SQUARE PROFESSIONAL ITEM AGGREGATION MATRIX TABLE */}
              <div className="bg-white border border-slate-300 rounded-none shadow-sm overflow-hidden">
                <div className="overflow-x-auto max-h-[650px] overflow-y-auto">
                  <table className="w-full text-left border-collapse select-text text-xs">
                    <thead className="sticky top-0 z-10">
                      {/* TIER 1 HEADER ROW: S/N | Plant | Equipment Description */}
                      <tr className="bg-[#0f172a] text-white">
                        <th className="bg-[#0f172a] text-slate-300 font-bold text-[11px] uppercase tracking-wider border border-slate-700 py-2.5 px-3 text-center w-14 align-middle">
                          S/N
                        </th>
                        <th className="bg-[#1e293b] text-amber-300 font-bold text-[11px] uppercase tracking-wider border border-slate-700 py-2.5 px-3 text-left min-w-[120px] align-middle">
                          Plant
                        </th>
                        {equipmentColumns.map(col => (
                          <th
                            key={col.id}
                            className="bg-[#0f172a] text-slate-100 font-semibold text-[11px] border border-slate-700 py-2.5 px-3 text-left min-w-[175px] leading-snug align-middle"
                          >
                            {col.name}
                          </th>
                        ))}
                      </tr>

                      {/* TIER 2 SUBHEADER ROW: SAP Material Codes */}
                      <tr className="bg-slate-100 text-slate-700">
                        <th className="bg-slate-100 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          #
                        </th>
                        <th className="bg-slate-100 border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Code
                        </th>
                        {equipmentColumns.map(col => (
                          <th
                            key={`code-${col.id}`}
                            className="bg-slate-100 text-slate-700 font-mono text-[11px] font-semibold border border-slate-300 border-b-2 border-b-slate-300 py-1.5 px-3 text-left tracking-tight"
                          >
                            {col.code}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="text-xs text-slate-900 bg-white">
                      {filteredPlantRows.map((plantRow) => (
                        <tr key={plantRow.plant} className="even:bg-slate-50/70 hover:bg-sky-50/70 transition-colors">
                          <td className="py-2 px-3 border border-slate-200 text-center font-mono tabular-nums text-slate-500 font-medium">
                            {plantRow.sn}
                          </td>
                          <td
                            className="py-2 px-3 border border-slate-200 bg-slate-50/80 font-mono font-bold text-slate-900 tracking-wide"
                            title={`${plantRow.plantName} (${plantRow.facilityCount} mapped facilities)`}
                          >
                            {plantRow.plant}
                          </td>
                          {equipmentColumns.map(col => {
                            const qty = plantRow.quantities[col.id] || 0;
                            return (
                              <td
                                key={`${plantRow.plant}-${col.id}`}
                                className={`py-2 px-3 border border-slate-200 text-right font-mono tabular-nums ${
                                  qty > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'
                                }`}
                              >
                                {formatNumber(qty)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>

                    <tfoot className="sticky bottom-0 z-10">
                      <tr className="bg-[#0f172a] font-bold text-white border-t-2 border-slate-700">
                        <td className="py-2.5 px-3 border border-slate-700 text-center font-mono text-slate-400">
                          &Sigma;
                        </td>
                        <td className="py-2.5 px-3 border border-slate-700 bg-[#1e293b] font-bold uppercase tracking-wider text-[11px] text-amber-300">
                          TOTAL ({filteredPlantRows.length} Plants)
                        </td>
                        {equipmentColumns.map(col => {
                          const total = filteredPlantRows.reduce((sum, r) => sum + (r.quantities[col.id] || 0), 0);
                          return (
                            <td
                              key={`tot-${col.id}`}
                              className={`py-2.5 px-3 border border-slate-700 text-right font-mono tabular-nums font-bold ${
                                total > 0 ? 'text-white' : 'text-slate-400'
                              }`}
                            >
                              {formatNumber(total)}
                            </td>
                          );
                        })}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Optional Source Facilities Breakdown Drawer from 1.3.1 Map HF to Hub */}
              {showContributingFacilities && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Contributing Health Facilities from 1.3.1 Map HF to Hub ({allocations.length} Facilities)
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      Aggregated into {plantAggregatedRows.length} Plant rows above
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredPlantRows.map((pr) => (
                      <div key={`src-${pr.plant}`} className="border border-slate-200 rounded-xl p-3 bg-slate-50/70 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="px-2 py-0.5 rounded bg-[#ffff00] border border-amber-400 font-black text-xs text-slate-950">
                            {pr.plant} — {pr.plantName}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-slate-600">
                            {pr.facilityCount} HFs • {formatNumber(pr.totalQty)} Units
                          </span>
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {pr.facilities.map((fac) => (
                            <div key={fac.id} className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                              <div className="truncate mr-2">
                                <div className="font-semibold text-slate-900 truncate">{fac.healthFacility}</div>
                                <div className="text-[10px] text-slate-500">{fac.region} · {fac.zone}</div>
                              </div>
                              <span className="font-mono font-bold text-emerald-700 shrink-0">{fac.totalQty} units</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ============================================================================
          VIEW 2: ORDER PROCESS (SAP Stock Transport Order - STO)
          Columns: I (Auto U) | Material | Quantity | Plant | Stor.Location | PGr | SPlt | POrg
          ============================================================================ */}
      {viewTab === 'order-process' && (
        <div className="space-y-4">
          {/* SAP STO Context Callout */}
          <div className="hidden"></div>

          {/* Order Process Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col md:flex-row items-center justify-between gap-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              {/* Search */}
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search Material code, Plant, Hub..."
                  value={orderProcessSearch}
                  onChange={(e) => setOrderProcessSearch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition-all"
                />
              </div>

              {/* Plant Filter */}
              <select
                value={orderProcessPlantFilter}
                onChange={(e) => setOrderProcessPlantFilter(e.target.value)}
                className="bg-white border border-slate-200 text-xs text-slate-700 font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-blue-500 cursor-pointer shadow-sm"
              >
                <option value="all">All Receiving Plants / Hubs ({hubSummaries.length})</option>
                {hubSummaries.map(({ hub, totalQuantity }) => {
                  const hasDistinctName = hub.name && hub.name.trim().toUpperCase() !== hub.code.trim().toUpperCase();
                  return (
                    <option key={hub.code} value={hub.code}>
                      {hasDistinctName ? `${hub.code} - ${hub.name}` : hub.code} ({totalQuantity} units)
                    </option>
                  );
                })}
              </select>

              <button
                onClick={() => setOrderProcessOverrides({})}
                className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                title="Reset any manual edits to summary quantities or storage locations"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Re-sync from Matrix</span>
              </button>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
              {/* Copy for SAP GUI Button */}
              <button
                onClick={handleCopySapClipboard}
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer active:scale-95"
                title="Copy TSV table to clipboard ready to paste (Ctrl+V) directly into SAP ME21N"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy for SAP GUI</span>
              </button>

              <button
                onClick={handleExportOrderProcessExcel}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                title="Export formatted Excel file for SAP bulk import"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Export Excel (.xlsx)</span>
              </button>

              <button
                onClick={handleExportOrderProcessCSV}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                title="Export CSV"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>CSV</span>
              </button>

              <button
                onClick={() => setShowSapPreviewModal(true)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition flex items-center gap-1 cursor-pointer"
                title="View plain text table preview"
              >
                <Eye className="w-3.5 h-3.5 text-slate-600" />
                <span>Preview</span>
              </button>
            </div>
          </div>

          {/* THE ORDER PROCESS TABLE */}
          <div className="bg-white border border-slate-400 rounded-none shadow-sm overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-100 border-b border-slate-300 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 uppercase tracking-wide">
                SAP Stock Transport Order Table
              </span>
              <div className="hidden">
                Showing <strong>{filteredOrderProcessItems.length}</strong> Order Lines ({formatNumber(filteredOrderProcessItems.reduce((acc, i) => acc + i.quantity, 0))} Units)
              </div>
            </div>

            <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
              <table className="w-full text-left border-collapse select-text text-xs">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-[#0f172a] text-white text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-3 border border-slate-700 w-12 text-center">#</th>
                    <th className="py-2.5 px-3 border border-slate-700 w-14 text-center bg-[#1e3a8a]">
                      I
                    </th>
                    <th className="py-2.5 px-3 border border-slate-700 min-w-[150px]">
                      MATERIAL
                    </th>
                    <th className="py-2.5 px-3 border border-slate-700 min-w-[180px]">
                      DESCRIPTION
                    </th>
                    <th className="py-2.5 px-3 border border-slate-700 text-center w-24 bg-[#451a03] text-amber-200">
                      QUANTITY
                    </th>
                    <th className="py-2.5 px-3 border border-slate-700 min-w-[120px] text-center">
                      PLANT
                    </th>
                    <th className="py-2.5 px-3 border border-slate-700 w-28 text-center">
                      STOR.LOCATION
                    </th>
                    <th className="py-2.5 px-3 border border-slate-700 w-16 text-center">
                      PGR
                    </th>
                    <th className="py-2.5 px-3 border border-slate-700 w-16 text-center">
                      SPLT
                    </th>
                    <th className="py-2.5 px-3 border border-slate-700 w-16 text-center">
                      PORG
                    </th>
                    <th className="py-2.5 px-3 border border-slate-700 min-w-[140px] text-center">
                      SOURCE FACILITIES
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOrderProcessItems.length > 0 ? (
                    filteredOrderProcessItems.map((item, idx) => {
                      const isExpanded = expandedOrderLineId === item.id;
                      const lineNum = (idx + 1) * 10;
                      const hasDistinctPlantName =
                        Boolean(item.plantName) &&
                        item.plantName.trim().toUpperCase() !== item.plant.trim().toUpperCase();

                      return (
                        <React.Fragment key={item.id}>
                          <tr className={`transition-colors hover:bg-sky-50/70 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}`}>
                            {/* Line # */}
                            <td className="py-2 px-3 font-mono text-xs text-slate-500 text-center border border-slate-300">
                              {lineNum}
                            </td>

                            {/* 1. I (Item Category: Auto U) */}
                            <td className="py-2 px-2 text-center border border-slate-300 bg-blue-50/50">
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-none font-mono font-black text-xs bg-blue-700 text-white">
                                {item.itemCategory}
                              </span>
                            </td>

                            {/* 2. Material (Code of Item) */}
                            <td className="py-2 px-3 border border-slate-300 font-mono font-bold text-slate-900 whitespace-nowrap">
                              {item.material}
                            </td>

                            {/* Description */}
                            <td className="py-2 px-3 border border-slate-300 text-slate-800 font-medium">
                              <div className="truncate max-w-xs" title={item.materialDescription}>
                                {item.materialDescription}
                              </div>
                            </td>

                            {/* 3. Quantity (Summary Quantity, Editable) */}
                            <td className="py-1.5 px-2 text-center border border-slate-300 bg-amber-50/50">
                              <input
                                type="number"
                                min={0}
                                value={item.quantity}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value) || 0;
                                  setOrderProcessOverrides(prev => ({
                                    ...prev,
                                    [item.id]: {
                                      ...prev[item.id],
                                      quantity: val
                                    }
                                  }));
                                }}
                                className="w-16 text-center font-mono font-black text-xs text-amber-950 bg-white border border-amber-500 rounded-none px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-amber-600"
                              />
                            </td>

                            {/* 4. Plant (Mapped HUB — single clean label, no double label) */}
                            <td className="py-2 px-3 border border-slate-300 text-center">
                              <div className="inline-flex items-center justify-center gap-1.5">
                                <span className="font-mono font-black text-xs text-indigo-950 bg-indigo-50 px-2.5 py-0.5 rounded-none border border-indigo-300">
                                  {item.plant}
                                </span>
                                {hasDistinctPlantName && (
                                  <span className="font-semibold text-slate-800 text-xs truncate max-w-[140px]">
                                    {item.plantName}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* 5. Stor.Location (Default 0001, Editable) */}
                            <td className="py-1.5 px-2 text-center border border-slate-300">
                              <input
                                type="text"
                                value={item.storageLocation}
                                onChange={(e) => {
                                  setOrderProcessOverrides(prev => ({
                                    ...prev,
                                    [item.id]: {
                                      ...prev[item.id],
                                      storageLocation: e.target.value
                                    }
                                  }));
                                }}
                                className="w-16 text-center font-mono font-semibold text-xs text-slate-900 bg-white border border-slate-300 rounded-none px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-blue-600"
                              />
                            </td>

                            {/* 6. PGR (Auto HP4) */}
                            <td className="py-2 px-2 text-center border border-slate-300 font-mono font-bold text-slate-800 bg-slate-50">
                              {item.purchasingGroup}
                            </td>

                            {/* 7. SPLT (Auto HO01) */}
                            <td className="py-2 px-2 text-center border border-slate-300 font-mono font-bold text-emerald-800 bg-emerald-50/50">
                              {item.supplyingPlant}
                            </td>

                            {/* 8. PORG (Auto HP02) */}
                            <td className="py-2 px-2 text-center border border-slate-300 font-mono font-bold text-indigo-800 bg-indigo-50/50">
                              {item.purchasingOrg}
                            </td>

                            {/* Source Facilities Breakdown Button */}
                            <td className="py-2 px-3 border border-slate-300 text-center">
                              <button
                                onClick={() => setExpandedOrderLineId(isExpanded ? null : item.id)}
                                className="px-2.5 py-1 rounded-none bg-slate-100 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 text-slate-700 border border-slate-300 text-xs font-semibold transition inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>{item.contributingFacilities.length} Facilities</span>
                                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                              </button>
                            </td>
                          </tr>

                          {/* Accordion Drawer showing source facilities */}
                          {isExpanded && (
                            <tr className="bg-slate-50 border-b border-slate-300 animate-fadeIn">
                              <td colSpan={11} className="p-3 pl-10 border border-slate-300">
                                <div className="space-y-2 bg-white p-3 rounded-none border border-slate-300 text-xs">
                                  <div className="font-bold text-slate-900 flex items-center justify-between border-b border-slate-200 pb-1.5">
                                    <span>
                                      <strong>{item.materialDescription}</strong> ({item.material}) | Plant <strong>{item.plant}</strong>
                                      {hasDistinctPlantName ? ` (${item.plantName})` : ''}
                                    </span>
                                    <span className="font-mono text-blue-700 font-black">
                                      Total: {item.quantity} Units
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                                    {item.contributingFacilities.map((fac, fidx) => (
                                      <div key={fidx} className="p-2 rounded-none bg-slate-50 border border-slate-300 flex items-center justify-between">
                                        <div className="truncate mr-2">
                                          <div className="font-semibold text-slate-900 truncate">{fac.facilityName}</div>
                                          <div className="text-[10px] text-slate-500">{fac.region} · {fac.woreda}</div>
                                        </div>
                                        <span className="font-mono font-bold text-blue-700 bg-white px-2 py-0.5 rounded-none border border-slate-300 text-xs flex-shrink-0">
                                          {fac.qty}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-slate-400 border border-slate-300">
                        <Truck className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        <p className="font-semibold text-slate-600 text-sm">No order lines match filters.</p>
                      </td>
                    </tr>
                  )}
                </tbody>

                {/* Footer with totals */}
                <tfoot>
                  <tr className="bg-[#0f172a] text-white font-bold text-xs">
                    <td className="py-2.5 px-3 text-center border border-slate-700 uppercase tracking-wider" colSpan={4}>
                      TOTAL ({filteredOrderProcessItems.length} STO Lines)
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono font-black text-amber-300 bg-[#020617] border border-slate-700 text-sm">
                      {filteredOrderProcessItems.reduce((acc, i) => acc + i.quantity, 0)}
                    </td>
                    <td className="py-2.5 px-3 border border-slate-700" colSpan={6}></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD HEALTH FACILITY ROW */}
      {isAddFacilityModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-slate-900 text-base">Add Facility Allocation Row</h3>
              </div>
              <button
                onClick={() => setIsAddFacilityModalOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Region</label>
                <select
                  value={newFacilityForm.region}
                  onChange={(e) => setNewFacilityForm({ ...newFacilityForm, region: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-amber-500"
                >
                  <option value="">-- Select Region --</option>
                  {['Oromia', 'Amhara', 'Sidama', 'Tigray', 'Somali', 'Addis Ababa', 'Afar', 'South Ethiopia', 'Dire Dawa', 'Harari', 'Benishangul-Gumuz', 'Gambella'].map(reg => (
                    <option key={reg} value={reg}>{reg}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Zone</label>
                  <input
                    type="text"
                    placeholder="Enter zone..."
                    value={newFacilityForm.zone}
                    onChange={(e) => setNewFacilityForm({ ...newFacilityForm, zone: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Woreda</label>
                  <input
                    type="text"
                    placeholder="Enter woreda..."
                    value={newFacilityForm.woreda}
                    onChange={(e) => setNewFacilityForm({ ...newFacilityForm, woreda: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Name of Health Facility *</label>
                <input
                  type="text"
                  placeholder="Enter health facility name..."
                  value={newFacilityForm.healthFacility}
                  onChange={(e) => setNewFacilityForm({ ...newFacilityForm, healthFacility: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">List of Packages</label>
                  <input
                    type="text"
                    value={newFacilityForm.packages}
                    onChange={(e) => setNewFacilityForm({ ...newFacilityForm, packages: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Default Qty per Device</label>
                  <input
                    type="number"
                    min={0}
                    value={newFacilityForm.defaultQty}
                    onChange={(e) => setNewFacilityForm({ ...newFacilityForm, defaultQty: parseInt(e.target.value) || 0 })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                Upon adding, the facility will automatically be matched to its designated EPSS Hub using the HF Master dataset.
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setIsAddFacilityModalOpen(false)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddFacilityRow}
                disabled={!newFacilityForm.healthFacility.trim()}
                className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Add & Auto-Map Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SAP TSV PREVIEW & COPY MODAL */}
      {showSapPreviewModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-base">SAP STO Clipboard Preview (ME21N)</h3>
              </div>
              <button
                onClick={() => setShowSapPreviewModal(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-900 text-emerald-400 p-3 rounded-xl font-mono text-xs overflow-x-auto max-h-72 border border-slate-700">
              <pre className="whitespace-pre">
                {['I', 'Material', 'Quantity', 'Plant', 'Stor.Location', 'PGr', 'SPlt', 'POrg'].join('\t') + '\n'}
                {filteredOrderProcessItems.map(item => [
                  item.itemCategory,
                  item.material,
                  item.quantity,
                  item.plant,
                  item.storageLocation,
                  item.purchasingGroup,
                  item.supplyingPlant,
                  item.purchasingOrg
                ].join('\t')).join('\n')}
              </pre>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500 font-mono">
                {filteredOrderProcessItems.length} lines ready for SAP
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowSapPreviewModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={handleCopySapClipboard}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy TSV to Clipboard</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
