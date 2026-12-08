import * as XLSX from 'xlsx';
import { DistributionDataRecord } from '../types';
import { downloadCSV } from '../utils/formatters';
import { parseExactPostingDate } from './defaultReceivingData';

export const DISTRIBUTION_DATA_COLUMNS = [
  'Plant',
  'Sales Org Descr',
  'Customer Name',
  'Material Code',
  'Material Descr',
  'Quantity',
  'Unit',
  'Net Value',
  'Manufacturer Descr',
  'Batch',
  'Wbs Element Descr',
  'Material Type Descr',
  'Region Descr',
  'Zone Descr',
  'Woreda Descr',
  'POD status',
  'Delivery Date',
  'POD Numbers'
] as const;

export const DEFAULT_DISTRIBUTION_DATA_RECORDS: Omit<DistributionDataRecord, 'id'>[] = [];

/**
 * Categorizes a distribution record into Revolving Drug Fund (RDF) or Health Program (HP)
 */
export function getDistributionFundStream(rec: Partial<DistributionDataRecord>): 'RDF' | 'HP' {
  const wbs = (rec.wbsElementDescr || '').trim();
  // If Wbs Element Descr has a value, it's HP; otherwise RDF
  if (wbs !== '') {
    return 'HP';
  }
  return 'RDF';
}

function normalizeKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const DELIVERY_DATE_ALIASES = [
  'deliverydate',
  'actualdeliverydate',
  'actgidt',
  'gidat',
  'poddate',
  'dispatchdate',
  'issuedate',
  'documentdate',
  'docdate',
  'postingdate',
  'billingdate',
  'bldat',
  'wadat',
  'wadatist',
  'lfdat',
  'date',
  'delivery_date'
];

export function extractExactDistributionFields(row: Record<string, any>): Omit<DistributionDataRecord, 'id' | 'uploadedAt' | 'sourceFile' | 'rawImportedRow'> | null {
  if (!row || typeof row !== 'object') return null;

  const hasValues = Object.values(row).some(
    (v) => v !== undefined && v !== null && String(v).trim() !== ''
  );
  if (!hasValues) return null;

  const rowMap: Record<string, any> = {};
  Object.keys(row).forEach((k) => {
    rowMap[normalizeKey(k)] = row[k];
  });

  const getRaw = (aliases: string[]): any => {
    for (const alias of aliases) {
      const val = rowMap[normalizeKey(alias)];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return val;
      }
    }
    return undefined;
  };

  const getStr = (aliases: string[]): string => {
    const val = getRaw(aliases);
    return val !== undefined ? String(val).trim() : '';
  };

  const getNum = (aliases: string[]): number => {
    const val = getRaw(aliases);
    if (val === undefined) return 0;
    const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.-]/g, ''));
    return !isNaN(num) ? num : 0;
  };

  const materialDesc = getStr(['materialdescr', 'materialdescription', 'description', 'product', 'itemdescription', 'itemname', 'productname']);
  const materialCode = getStr(['materialcode', 'material', 'materialnumber', 'matnr', 'itemcode', 'productcode', 'code']);

  if (!materialDesc && !materialCode) return null;

  const qty = getNum(['quantity', 'qty', 'menge', 'lfimg', 'deliveredqty', 'delivqty']);
  const netVal = getNum(['netvalue', 'amount', 'totalamount', 'value', 'netwr', 'dmbtr', 'totalvalue']);
  const plant = getStr(['plant', 'deliveringplant', 'werks', 'hub', 'hubcode', 'branch']);
  const salesOrg = getStr(['salesorgdescr', 'salesorg', 'salesorganization', 'vkorg']);

  const customer = getStr(['customername', 'customer', 'customerdescription', 'healthfacility', 'facilityname', 'facility', 'hospital', 'name1', 'shiptoparty']);
  const region = getStr(['regiondescr', 'region', 'state']);
  const zone = getStr(['zonedescr', 'zone', 'subcity']);
  const woreda = getStr(['woredadescr', 'woreda', 'district']);

  const unit = getStr(['unit', 'uom', 'baseunitofmeasure', 'salesunit', 'vrkme', 'meins']);
  const manufacturer = getStr(['manufacturerdescr', 'manufacturer', 'vendor', 'brand']);
  const batch = getStr(['batch', 'charg', 'lot', 'batchno']);
  const wbs = getStr(['wbselementdescr', 'wbselement', 'wbs', 'program', 'project']);
  const matType = getStr(['materialtypedescr', 'materialtype', 'mtart', 'category']);
  const podStatus = getStr(['podstatus', 'pod', 'status', 'deliverystatus']);
  const podNumbers = getStr(['podnumbers', 'podnumber', 'podnum', 'podno', 'deliverynumber', 'deliveryno', 'vbeln', 'documentno']);

  const rawDeliveryDate = getRaw(DELIVERY_DATE_ALIASES);
  const parsedDate = parseExactPostingDate(rawDeliveryDate, rowMap);
  const deliveryDate = parsedDate
    ? parsedDate.formattedDate
    : rawDeliveryDate !== undefined
      ? String(rawDeliveryDate).trim()
      : '';

  return {
    plant,
    salesOrgDescr: salesOrg,
    customerName: customer,
    materialCode,
    materialDescr: materialDesc,
    quantity: qty,
    unit,
    netValue: netVal,
    manufacturerDescr: manufacturer,
    batch,
    wbsElementDescr: wbs,
    materialTypeDescr: matType,
    regionDescr: region,
    zoneDescr: zone,
    woredaDescr: woreda,
    podStatus,
    deliveryDate,
    podNumbers
  };
}

export function resolveExactDistributionRecord(rec: DistributionDataRecord): DistributionDataRecord {
  if (!rec.rawImportedRow || typeof rec.rawImportedRow !== 'object') {
    return rec;
  }
  const exact = extractExactDistributionFields(rec.rawImportedRow);
  if (!exact) return rec;
  return {
    ...rec,
    ...exact
  };
}

export function parseDistributionDataRows(rawRows: any[], sourceName: string = 'Upload'): DistributionDataRecord[] {
  if (!rawRows || !Array.isArray(rawRows) || rawRows.length === 0) return [];

  const records: DistributionDataRecord[] = [];
  const now = Date.now();

  rawRows.forEach((row, idx) => {
    const exact = extractExactDistributionFields(row);
    if (!exact) return;

    records.push({
      id: `dist-${now}-${idx}-${Math.random().toString(36).substr(2, 6)}`,
      ...exact,
      uploadedAt: new Date().toISOString(),
      sourceFile: sourceName,
      rawImportedRow: row
    });
  });

  return records;
}

export function downloadDistributionDataTemplateCSV(): void {
  const data = DEFAULT_DISTRIBUTION_DATA_RECORDS.map((r) => ({
    'Plant': r.plant,
    'Sales Org Descr': r.salesOrgDescr,
    'Customer Name': r.customerName,
    'Material Code': r.materialCode,
    'Material Descr': r.materialDescr,
    'Quantity': r.quantity,
    'Unit': r.unit,
    'Net Value': r.netValue,
    'Manufacturer Descr': r.manufacturerDescr,
    'Batch': r.batch,
    'Wbs Element Descr': r.wbsElementDescr,
    'Material Type Descr': r.materialTypeDescr,
    'Region Descr': r.regionDescr,
    'Zone Descr': r.zoneDescr,
    'Woreda Descr': r.woredaDescr,
    'POD status': r.podStatus,
    'Delivery Date': r.deliveryDate,
    'POD Numbers': r.podNumbers
  }));

  downloadCSV(`EPSS_Distribution_Data_Template_18Col_${new Date().toISOString().split('T')[0]}.csv`, data);
}

export function downloadDistributionDataTemplateExcel(): void {
  const rows = DEFAULT_DISTRIBUTION_DATA_RECORDS.map((r) => ({
    'Plant': r.plant,
    'Sales Org Descr': r.salesOrgDescr,
    'Customer Name': r.customerName,
    'Material Code': r.materialCode,
    'Material Descr': r.materialDescr,
    'Quantity': r.quantity,
    'Unit': r.unit,
    'Net Value': r.netValue,
    'Manufacturer Descr': r.manufacturerDescr,
    'Batch': r.batch,
    'Wbs Element Descr': r.wbsElementDescr,
    'Material Type Descr': r.materialTypeDescr,
    'Region Descr': r.regionDescr,
    'Zone Descr': r.zoneDescr,
    'Woreda Descr': r.woredaDescr,
    'POD status': r.podStatus,
    'Delivery Date': r.deliveryDate,
    'POD Numbers': r.podNumbers
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows, {
    header: [...DISTRIBUTION_DATA_COLUMNS]
  });

  worksheet['!cols'] = [
    { wch: 10 }, // Plant
    { wch: 30 }, // Sales Org Descr
    { wch: 35 }, // Customer Name
    { wch: 14 }, // Material Code
    { wch: 45 }, // Material Descr
    { wch: 10 }, // Quantity
    { wch: 10 }, // Unit
    { wch: 16 }, // Net Value
    { wch: 28 }, // Manufacturer Descr
    { wch: 16 }, // Batch
    { wch: 35 }, // Wbs Element Descr
    { wch: 24 }, // Material Type Descr
    { wch: 26 }, // Region Descr
    { wch: 22 }, // Zone Descr
    { wch: 22 }, // Woreda Descr
    { wch: 18 }, // POD status
    { wch: 14 }, // Delivery Date
    { wch: 16 }  // POD Numbers
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Distribution Data');
  XLSX.writeFile(workbook, `EPSS_Distribution_Data_Template_18Col_${new Date().toISOString().split('T')[0]}.xlsx`);
}

export function generateDistributionDataCSVText(): string {
  const headers = [...DISTRIBUTION_DATA_COLUMNS].join(',');
  const lines = DEFAULT_DISTRIBUTION_DATA_RECORDS.map((r) => {
    return [
      `"${r.plant}"`,
      `"${r.salesOrgDescr.replace(/"/g, '""')}"`,
      `"${r.customerName.replace(/"/g, '""')}"`,
      `"${r.materialCode}"`,
      `"${r.materialDescr.replace(/"/g, '""')}"`,
      r.quantity,
      `"${r.unit}"`,
      r.netValue.toFixed(2),
      `"${r.manufacturerDescr.replace(/"/g, '""')}"`,
      `"${r.batch}"`,
      `"${r.wbsElementDescr.replace(/"/g, '""')}"`,
      `"${r.materialTypeDescr}"`,
      `"${r.regionDescr}"`,
      `"${r.zoneDescr}"`,
      `"${r.woredaDescr}"`,
      `"${r.podStatus}"`,
      r.deliveryDate,
      `"${r.podNumbers}"`
    ].join(',');
  });

  return [headers, ...lines].join('\n');
}
