import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  AgreementProcurementRecord,
  AuthUser,
  DistributionDataRecord,
  DspWorkflowRecord,
  HealthFacilityRecord,
  InstallationWarrantyRecord,
  MedicalDeviceItem,
  MultipleStockRecord,
  NoBkdItem,
  ReceivingDataRecord
} from '../types';
import {
  calculateStockHoldingDays,
  getPositiveReceivingRecords,
  parseExactPostingDate,
  parseReceivingAmount
} from '../data/defaultReceivingData';
import { resolveExactDistributionRecord } from '../data/defaultDistributionData';
import { EPSS_HUBS_REGISTRY } from '../data/epssHubs';
import { UserAccessScope } from './accessScope';
import { getDspStatusDefinition, normalizeDspStatus } from './dspStatusDefinitions';

export interface ExecutiveBriefingInput {
  items: MedicalDeviceItem[];
  multipleStockItems: MultipleStockRecord[];
  receivingRecords: ReceivingDataRecord[];
  distributionRecords: DistributionDataRecord[];
  hfListItems: HealthFacilityRecord[];
  dspRecords: DspWorkflowRecord[];
  noBkdItems: NoBkdItem[];
  agreementProcurementRecords: AgreementProcurementRecord[];
  installationWarrantyRecords?: InstallationWarrantyRecord[];
  accessScope?: UserAccessScope;
  currentUser?: AuthUser | null;
  reportMonth?: string; // YYYY-MM
  filtersLabel?: string;
  nearExpiryDays?: number;
}

export interface RegionalCoverageRow {
  region: string;
  mappedFacilities: number;
  facilitiesReached: number;
  coveragePct: number;
  deliveriesCount: number;
  distributedUnits: number;
  distributedValueETB: number;
  podConfirmedCount: number;
  podRatePct: number;
  regionalHubStockUnits: number;
  regionalHubStockValueETB: number;
}

export interface HoldingBucketRow {
  bucket: string;
  consignments: number;
  units: number;
  valuationETB: number;
  sharePct: number;
}

export interface LongestHeldStockRow {
  po: string;
  material: string;
  description: string;
  plant: string;
  postingDate: string;
  holdingDays: number;
  qty: number;
  valuationETB: number;
}

export interface ExpiryRiskRow {
  material: string;
  description: string;
  batch: string;
  plant: string;
  expiryDate: string;
  daysRemaining: number;
  tier: 'Expired (< 0d)' | 'Critical (0-30d)' | 'Near-Expiry (31-90d)' | 'Watchlist (91-180d)';
  qty: number;
  valueAtRiskETB: number;
}

export interface DspBottleneckRow {
  dspRef: string;
  stage: string;
  status: string;
  dateSubmitted: string;
  pendingDays: number;
  targetRegions: string;
  units: number;
  valuationETB: number;
  owner: string;
}

export interface NoBkdBottleneckRow {
  code: string;
  description: string;
  plant: string;
  qty: number;
  bkdType: string;
  mohStatus: string;
  responsibleBody: string;
}

export interface ProcurementBottleneckRow {
  agreementNumber: string;
  title: string;
  supplier: string;
  status: string;
  pendingUnits: number;
  contractValueETB: number;
  committedDate: string;
}

export interface ExecutiveBriefingSnapshot {
  generatedAt: string;
  reportPeriodLabel: string;
  reportMonthKey: string;
  scopeLabel: string;
  isScoped: boolean;
  preparedBy: string;
  filtersLabel: string;
  kpis: {
    masterSkuCount: number;
    masterTotalUnits: number;
    masterValuationETB: number;
    functionalUnits: number;
    defectiveUnits: number;
    needsSpareUnits: number;
    nonMovingUnits: number;
    multipleStockLines: number;
    multipleStockUnits: number;
    multipleStockValuationETB: number;
    unrestrictedUnits: number;
    qualityInspectionUnits: number;
    blockedUnits: number;
    rdfValuationETB: number;
    hpValuationETB: number;
    receivingConsignments: number;
    receivingUnits: number;
    receivingValuationETB: number;
    distributionCount: number;
    distributedUnits: number;
    distributedValueETB: number;
    mappedFacilitiesCount: number;
    facilitiesReachedCount: number;
    nationalCoveragePct: number;
    avgHoldingDays: number;
    maxHoldingDays: number;
    over90DaysUnits: number;
    expiryRiskBatchesCount: number;
    expiryRiskValueETB: number;
    pendingDspCount: number;
    pendingNoBkdCount: number;
    delayedAgreementsCount: number;
    installedCount: number;
    pendingInstallCount: number;
  };
  regionalCoverage: RegionalCoverageRow[];
  holdingBuckets: HoldingBucketRow[];
  longestHeldStock: LongestHeldStockRow[];
  expiryTierSummary: {
    tier: string;
    batches: number;
    units: number;
    valueAtRiskETB: number;
  }[];
  expiryRisks: ExpiryRiskRow[];
  dspBottlenecks: DspBottleneckRow[];
  noBkdBottlenecks: NoBkdBottleneckRow[];
  procurementBottlenecks: ProcurementBottleneckRow[];
}

function fmtMoney(val: number): string {
  const n = Number(val) || 0;
  return `${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} ETB`;
}

function fmtCompact(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1e9) return `${(val / 1e9).toFixed(2)}B ETB`;
  if (abs >= 1e6) return `${(val / 1e6).toFixed(2)}M ETB`;
  if (abs >= 1e3) return `${(val / 1e3).toFixed(1)}K ETB`;
  return `${val.toFixed(0)} ETB`;
}

function fmtNum(val: number): string {
  return Math.round(Number(val) || 0).toLocaleString('en-US');
}

function normalizePlantCode(plant?: string): string {
  const raw = String(plant || '').trim().toUpperCase();
  if (!raw) return 'UNASSIGNED';
  const exact = raw.match(/\b([A-Z]{2}0[12])\b/);
  if (exact) return exact[1];
  return raw;
}

function resolveRegionFromPlant(plant?: string): string {
  const code = normalizePlantCode(plant);
  const aliasMap: Record<string, string> = {
    HW01: 'HA01',
    JM01: 'JI01',
    DS01: 'DE01',
    DD01: 'DI01',
    GB01: 'GA01',
    GD01: 'GO01',
    KB01: 'KD01',
    NG01: 'NB01',
    SM01: 'SE01',
    SH02: 'SH01',
    JG01: 'JJ01'
  };
  const canonical = aliasMap[code] || code;
  const hub = EPSS_HUBS_REGISTRY.find(h => h.code === canonical);
  if (hub) return hub.region;
  const rawLower = String(plant || '').toLowerCase();
  if (rawLower.includes('hawassa') || rawLower.includes('sidama')) return 'Sidama';
  if (rawLower.includes('adama') || rawLower.includes('jimma') || rawLower.includes('nekemte') || rawLower.includes('negele') || rawLower.includes('oromia')) return 'Oromia';
  if (rawLower.includes('bahir') || rawLower.includes('gondar') || rawLower.includes('dessie') || rawLower.includes('amhara')) return 'Amhara';
  if (rawLower.includes('mekelle') || rawLower.includes('shire') || rawLower.includes('tigray')) return 'Tigray';
  if (rawLower.includes('dire dawa')) return 'Dire Dawa';
  if (rawLower.includes('jijiga') || rawLower.includes('jigjiga') || rawLower.includes('kebri') || rawLower.includes('somali')) return 'Somali';
  if (rawLower.includes('gambella')) return 'Gambella';
  if (rawLower.includes('asosa') || rawLower.includes('assosa') || rawLower.includes('benishangul')) return 'Benishangul-Gumuz';
  if (rawLower.includes('semera') || rawLower.includes('afar')) return 'Afar';
  if (rawLower.includes('arba minch') || rawLower.includes('south ethiopia')) return 'South Ethiopia';
  if (rawLower.includes('addis') || rawLower.includes('ho01')) return 'Addis Ababa';
  return 'Unmapped / Central';
}

function parseExpiryDateUTC(raw?: string): { utcMs: number; formatted: string } | null {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str || /^(na|n\/a|none|-+)$/i.test(str)) return null;

  const exact = parseExactPostingDate(str);
  if (exact) {
    return {
      utcMs: Date.UTC(exact.year, exact.month - 1, exact.day),
      formatted: exact.formattedDate
    };
  }

  // Handle MM/YYYY or YYYY-MM
  const ymMatch = str.match(/^(\d{4})[./-](\d{1,2})$/);
  if (ymMatch) {
    const y = parseInt(ymMatch[1], 10);
    const m = parseInt(ymMatch[2], 10);
    if (m >= 1 && m <= 12) {
      return {
        utcMs: Date.UTC(y, m, 0),
        formatted: `${y}-${String(m).padStart(2, '0')}`
      };
    }
  }
  const myMatch = str.match(/^(\d{1,2})[./-](\d{4})$/);
  if (myMatch) {
    const m = parseInt(myMatch[1], 10);
    const y = parseInt(myMatch[2], 10);
    if (m >= 1 && m <= 12) {
      return {
        utcMs: Date.UTC(y, m, 0),
        formatted: `${y}-${String(m).padStart(2, '0')}`
      };
    }
  }

  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    return {
      utcMs: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
      formatted: d.toISOString().split('T')[0]
    };
  }
  return null;
}

function computeDaysSinceDate(dateStr?: string): number {
  if (!dateStr) return 0;
  const parsed = parseExactPostingDate(dateStr) || null;
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  if (parsed) {
    const dUtc = Date.UTC(parsed.year, parsed.month - 1, parsed.day);
    return Math.max(0, Math.round((todayUtc - dUtc) / 86400000));
  }
  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    const dUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return Math.max(0, Math.round((todayUtc - dUtc) / 86400000));
  }
  return 0;
}

export function buildExecutiveBriefingSnapshot(input: ExecutiveBriefingInput): ExecutiveBriefingSnapshot {
  const now = new Date();
  const monthKey = input.reportMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [yr, mo] = monthKey.split('-').map(Number);
  const periodDate = !isNaN(yr) && !isNaN(mo) ? new Date(yr, mo - 1, 1) : now;
  const reportPeriodLabel = periodDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const scope = input.accessScope;
  const isScoped = Boolean(scope && !scope.isNational);
  const scopeLabel = isScoped ? scope!.assignedLabel : 'National (All EPSS Hubs & Regions)';
  const preparedBy = input.currentUser
    ? `${input.currentUser.name} (${input.currentUser.role || 'Authorized Officer'})`
    : 'EPSS Medical Device Management System';

  const items = input.items || [];
  const multipleStock = input.multipleStockItems || [];
  const hfList = input.hfListItems || [];
  const distRecords = (input.distributionRecords || []).map(resolveExactDistributionRecord);
  const positiveRec = getPositiveReceivingRecords(input.receivingRecords || [], items, multipleStock);
  const dspRecords = input.dspRecords || [];
  const noBkd = input.noBkdItems || [];
  const agreements = input.agreementProcurementRecords || [];
  const installations = input.installationWarrantyRecords || [];

  // 1. KPIs
  let masterTotalUnits = 0;
  let masterValuationETB = 0;
  let functionalUnits = 0;
  let defectiveUnits = 0;
  let needsSpareUnits = 0;
  let nonMovingUnits = 0;

  items.forEach(item => {
    const q = Number(item.qty) || 0;
    const amt = Number(item.totalAmount) || q * (Number(item.unitPrice) || 0);
    masterTotalUnits += q;
    masterValuationETB += amt;
    if (item.isNotFunctional) defectiveUnits += q;
    else if (item.needsSparePart) needsSpareUnits += q;
    else functionalUnits += q;
    if (item.isNonMoving) nonMovingUnits += q;
  });

  let unrestrictedUnits = 0;
  let qualityInspectionUnits = 0;
  let blockedUnits = 0;
  let multipleStockValuationETB = 0;
  let rdfValuationETB = 0;
  let hpValuationETB = 0;

  multipleStock.forEach(rec => {
    const u = Number(rec.unrestrictedStock) || 0;
    const qi = Number(rec.stockInQualityInspection) || 0;
    const b = Number(rec.blockedStock) || 0;
    const val =
      (Number(rec.currentValueOfUnrestrictedStock) || 0) +
      (Number(rec.valueOfStockInQualityInspection) || 0) +
      (Number(rec.valueOfBlockedStock) || 0);
    unrestrictedUnits += u;
    qualityInspectionUnits += qi;
    blockedUnits += b;
    multipleStockValuationETB += val;
    const sType = String(rec.specialStockType || '').trim().toUpperCase();
    if (sType.startsWith('Q') || /\b(hp|program|project|donation)\b/i.test(sType)) {
      hpValuationETB += val;
    } else {
      rdfValuationETB += val;
    }
  });
  const multipleStockUnits = unrestrictedUnits + qualityInspectionUnits + blockedUnits;

  let receivingUnits = 0;
  let receivingValuationETB = 0;
  positiveRec.forEach(r => {
    receivingUnits += parseReceivingAmount(r.quantity) || parseReceivingAmount(r.qtyInUnitOfEntry);
    receivingValuationETB += parseReceivingAmount(r.amtInLocCur);
  });

  let distributedUnits = 0;
  let distributedValueETB = 0;
  distRecords.forEach(r => {
    distributedUnits += Number(r.quantity) || 0;
    distributedValueETB += Number(r.netValue) || 0;
  });

  // 2. Regional Distribution Coverage
  interface RegionAcc {
    region: string;
    mappedKeys: Set<string>;
    reachedKeys: Set<string>;
    deliveriesCount: number;
    distributedUnits: number;
    distributedValueETB: number;
    podConfirmedCount: number;
    hubStockUnits: number;
    hubStockValueETB: number;
  }
  const regionMap = new Map<string, RegionAcc>();
  const ensureRegion = (rawName: string): RegionAcc => {
    const clean = (rawName || 'Unmapped / Central').trim() || 'Unmapped / Central';
    const key = clean.toLowerCase();
    for (const [existingKey, val] of regionMap.entries()) {
      if (existingKey === key) return val;
    }
    const acc: RegionAcc = {
      region: clean,
      mappedKeys: new Set(),
      reachedKeys: new Set(),
      deliveriesCount: 0,
      distributedUnits: 0,
      distributedValueETB: 0,
      podConfirmedCount: 0,
      hubStockUnits: 0,
      hubStockValueETB: 0
    };
    regionMap.set(key, acc);
    return acc;
  };

  hfList.forEach(hf => {
    const reg = (hf.region || '').trim() || resolveRegionFromPlant(hf.deliveringPlant || hf.plant || hf.hub);
    const acc = ensureRegion(reg);
    const hfKey = (hf.customer || hf.customerDescription || hf.id).trim().toLowerCase();
    if (hfKey) acc.mappedKeys.add(hfKey);
  });

  const allReachedFacilities = new Set<string>();
  distRecords.forEach(rec => {
    const reg = (rec.regionDescr || '').trim() || resolveRegionFromPlant(rec.plant);
    const acc = ensureRegion(reg);
    acc.deliveriesCount += 1;
    acc.distributedUnits += Number(rec.quantity) || 0;
    acc.distributedValueETB += Number(rec.netValue) || 0;
    const custKey = (rec.customerName || '').trim().toLowerCase();
    if (custKey) {
      acc.reachedKeys.add(custKey);
      allReachedFacilities.add(`${reg.toLowerCase()}::${custKey}`);
    }
    const pod = String(rec.podStatus || '').trim().toLowerCase();
    if (pod && !pod.includes('not') && !pod.includes('pend') && (pod.includes('confirm') || pod.includes('yes') || pod.includes('done') || pod.includes('c') || Boolean(rec.podNumbers))) {
      acc.podConfirmedCount += 1;
    } else if (rec.podNumbers && String(rec.podNumbers).trim() !== '') {
      acc.podConfirmedCount += 1;
    }
  });

  multipleStock.forEach(rec => {
    const reg = resolveRegionFromPlant(rec.plant);
    const acc = ensureRegion(reg);
    const qty = (Number(rec.unrestrictedStock) || 0) + (Number(rec.stockInQualityInspection) || 0) + (Number(rec.blockedStock) || 0);
    const val = (Number(rec.currentValueOfUnrestrictedStock) || 0) + (Number(rec.valueOfStockInQualityInspection) || 0) + (Number(rec.valueOfBlockedStock) || 0);
    acc.hubStockUnits += qty;
    acc.hubStockValueETB += val;
  });

  const regionalCoverage: RegionalCoverageRow[] = Array.from(regionMap.values())
    .map(acc => {
      const mappedFacilities = acc.mappedKeys.size;
      const facilitiesReached = acc.reachedKeys.size;
      const coveragePct =
        mappedFacilities > 0
          ? Math.min(100, Number(((facilitiesReached / mappedFacilities) * 100).toFixed(1)))
          : facilitiesReached > 0
          ? 100
          : 0;
      const podRatePct =
        acc.deliveriesCount > 0 ? Number(((acc.podConfirmedCount / acc.deliveriesCount) * 100).toFixed(1)) : 0;
      return {
        region: acc.region,
        mappedFacilities,
        facilitiesReached,
        coveragePct,
        deliveriesCount: acc.deliveriesCount,
        distributedUnits: acc.distributedUnits,
        distributedValueETB: acc.distributedValueETB,
        podConfirmedCount: acc.podConfirmedCount,
        podRatePct,
        regionalHubStockUnits: acc.hubStockUnits,
        regionalHubStockValueETB: acc.hubStockValueETB
      };
    })
    .sort((a, b) => b.distributedValueETB - a.distributedValueETB || b.regionalHubStockValueETB - a.regionalHubStockValueETB);

  const mappedFacilitiesCount = hfList.length;
  const facilitiesReachedCount = allReachedFacilities.size;
  const nationalCoveragePct =
    mappedFacilitiesCount > 0
      ? Math.min(100, Number(((facilitiesReachedCount / mappedFacilitiesCount) * 100).toFixed(1)))
      : facilitiesReachedCount > 0
      ? 100
      : 0;

  // 3. Stock-Holding Days Analysis
  interface HoldingSample {
    po: string;
    material: string;
    description: string;
    plant: string;
    postingDate: string;
    holdingDays: number;
    qty: number;
    valuationETB: number;
  }
  const holdingSamples: HoldingSample[] = [];

  positiveRec.forEach(r => {
    const days = calculateStockHoldingDays(r.postingDate || r.entryDate || r.documentDate, r);
    if (days !== null) {
      holdingSamples.push({
        po: r.purchaseOrder || r.reference || '-',
        material: r.material || '-',
        description: r.materialDescription || 'Medical Device',
        plant: r.plant || '-',
        postingDate: r.postingDate || r.entryDate || '-',
        holdingDays: days,
        qty: parseReceivingAmount(r.quantity) || parseReceivingAmount(r.qtyInUnitOfEntry),
        valuationETB: parseReceivingAmount(r.amtInLocCur)
      });
    }
  });

  if (holdingSamples.length === 0) {
    items.forEach(item => {
      const dStr = item.receivingDate || item.docDate;
      const days = calculateStockHoldingDays(dStr);
      if (days !== null) {
        holdingSamples.push({
          po: item.poNumber || '-',
          material: item.material || '-',
          description: item.materialDescription || 'Medical Device',
          plant: item.plantName || item.plant || '-',
          postingDate: dStr || '-',
          holdingDays: days,
          qty: Number(item.qty) || 0,
          valuationETB: Number(item.totalAmount) || 0
        });
      }
    });
  }

  const bucketDefs = [
    { label: '0 - 30 Days', min: 0, max: 30 },
    { label: '31 - 90 Days', min: 31, max: 90 },
    { label: '91 - 180 Days', min: 91, max: 180 },
    { label: '> 180 Days', min: 181, max: Infinity }
  ];
  const bucketStats = bucketDefs.map(b => ({ ...b, consignments: 0, units: 0, valuationETB: 0 }));
  let totalHoldingDaysSum = 0;
  let maxHoldingDays = 0;
  let over90DaysUnits = 0;

  holdingSamples.forEach(s => {
    totalHoldingDaysSum += s.holdingDays;
    if (s.holdingDays > maxHoldingDays) maxHoldingDays = s.holdingDays;
    if (s.holdingDays > 90) over90DaysUnits += s.qty;
    const target = bucketStats.find(b => s.holdingDays >= b.min && s.holdingDays <= b.max) || bucketStats[3];
    target.consignments += 1;
    target.units += s.qty;
    target.valuationETB += s.valuationETB;
  });

  const totalSampleUnits = bucketStats.reduce((sum, b) => sum + b.units, 0);
  const holdingBuckets: HoldingBucketRow[] = bucketStats.map(b => ({
    bucket: b.label,
    consignments: b.consignments,
    units: b.units,
    valuationETB: b.valuationETB,
    sharePct: totalSampleUnits > 0 ? Number(((b.units / totalSampleUnits) * 100).toFixed(1)) : 0
  }));

  const avgHoldingDays = holdingSamples.length > 0 ? Math.round(totalHoldingDaysSum / holdingSamples.length) : 0;
  const longestHeldStock = [...holdingSamples]
    .sort((a, b) => b.holdingDays - a.holdingDays || b.valuationETB - a.valuationETB)
    .slice(0, 20);

  // 4. Expiry Risks
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const expiryHorizon = Math.max(180, input.nearExpiryDays || 90);
  const expiryRisksAll: ExpiryRiskRow[] = [];

  items.forEach(item => {
    const parsed = parseExpiryDateUTC(item.expiryDate);
    if (!parsed) return;
    const daysRemaining = Math.round((parsed.utcMs - todayUtc) / 86400000);
    if (daysRemaining > expiryHorizon) return;

    const tier: ExpiryRiskRow['tier'] =
      daysRemaining < 0
        ? 'Expired (< 0d)'
        : daysRemaining <= 30
        ? 'Critical (0-30d)'
        : daysRemaining <= 90
        ? 'Near-Expiry (31-90d)'
        : 'Watchlist (91-180d)';

    const q = Number(item.qty) || 0;
    const val = Number(item.totalAmount) || q * (Number(item.unitPrice) || 0);
    expiryRisksAll.push({
      material: item.material || '-',
      description: item.materialDescription || 'Medical Device',
      batch: item.batch || '-',
      plant: item.plantName || item.plant || '-',
      expiryDate: parsed.formatted,
      daysRemaining,
      tier,
      qty: q,
      valueAtRiskETB: val
    });
  });

  expiryRisksAll.sort((a, b) => a.daysRemaining - b.daysRemaining || b.valueAtRiskETB - a.valueAtRiskETB);

  const tierNames: ExpiryRiskRow['tier'][] = [
    'Expired (< 0d)',
    'Critical (0-30d)',
    'Near-Expiry (31-90d)',
    'Watchlist (91-180d)'
  ];
  const expiryTierSummary = tierNames.map(tier => {
    const matched = expiryRisksAll.filter(r => r.tier === tier);
    return {
      tier,
      batches: matched.length,
      units: matched.reduce((s, r) => s + r.qty, 0),
      valueAtRiskETB: matched.reduce((s, r) => s + r.valueAtRiskETB, 0)
    };
  });
  const expiryRiskValueETB = expiryRisksAll.reduce((s, r) => s + r.valueAtRiskETB, 0);

  // 5. Pending DSP & MOH Bottlenecks
  const dspBottlenecks: DspBottleneckRow[] = dspRecords
    .filter(r => {
      const s = normalizeDspStatus(r.status, r.subStage, r.stage);
      return (
        s !== 'Sent to Branch' &&
        s !== 'Received by Branch' &&
        s !== 'Completed' &&
        s !== 'Cancelled' &&
        s !== 'Superseded'
      );
    })
    .map(r => ({
      dspRef: r.dspRefNumber || r.officialLetterRef || r.id,
      stage: r.stageTitle || r.stage,
      status: getDspStatusDefinition(r.status, r.subStage, r.stage).label,
      dateSubmitted: r.dateSubmitted || '-',
      pendingDays: computeDaysSinceDate(r.dateSubmitted),
      targetRegions: (r.targetedRegions || []).join(', ') || r.recipientOrg || '-',
      units: Number(r.totalQuantity) || 0,
      valuationETB: Number(r.totalValuationETB) || 0,
      owner: r.recipientOrg || r.signatory || '-'
    }))
    .sort((a, b) => b.pendingDays - a.pendingDays || b.valuationETB - a.valuationETB);

  const noBkdBottlenecks: NoBkdBottleneckRow[] = noBkd
    .filter(item => (item.mohApprovalStatus || 'Pending') !== 'Approved')
    .map(item => ({
      code: item.code || '-',
      description: item.description || 'Device Breakdown',
      plant: item.plant || '-',
      qty: Number(item.qty) || 0,
      bkdType: item.wbsElement || 'No Breakdown',
      mohStatus: item.mohApprovalStatus || 'Pending',
      responsibleBody: item.remark || 'MOH / EPSS'
    }));

  const procurementBottlenecks: ProcurementBottleneckRow[] = agreements
    .filter(a => {
      const s = String(a.fulfillmentStatus || '').toLowerCase();
      return (
        !s.includes('delivered') ||
        s.includes('not') ||
        s.includes('pend') ||
        s.includes('delay') ||
        s.includes('partial')
      );
    })
    .map(a => {
      const totalVal = Number(a.totalContractValue) || 0;
      const hasAdvOrAdd = a.advancePayment != null || a.additionalPayment != null;
      const paidOrDelivered =
        a.deliveredAmountOverridden && a.amount != null
          ? Number(a.amount) || 0
          : hasAdvOrAdd
          ? (Number(a.advancePayment) || 0) + (Number(a.additionalPayment) || 0)
          : Number(a.amount) || 0;
      const pendingVal = Math.max(0, totalVal - paidOrDelivered);
      return {
        agreementNumber: a.agreementYear || a.id,
        title: a.facilityName || 'Procurement Agreement',
        supplier: a.sourceFile || 'EPSS Contract',
        status: a.fulfillmentStatus || 'Pending',
        pendingUnits: pendingVal > 0 ? Math.round(pendingVal) : 0,
        contractValueETB: totalVal,
        committedDate: a.deliveryDate || a.executionDate || '-'
      };
    })
    .sort((a, b) => b.contractValueETB - a.contractValueETB);

  const installedCount = installations.filter(i => String(i.installationStatus || i.status || '').toLowerCase().includes('installed') && !String(i.installationStatus || '').toLowerCase().includes('not')).length;
  const pendingInstallCount = installations.length - installedCount;

  return {
    generatedAt: now.toISOString(),
    reportPeriodLabel,
    reportMonthKey: monthKey,
    scopeLabel,
    isScoped,
    preparedBy,
    filtersLabel: input.filtersLabel || 'All Active Categories & Streams',
    kpis: {
      masterSkuCount: items.length,
      masterTotalUnits,
      masterValuationETB,
      functionalUnits,
      defectiveUnits,
      needsSpareUnits,
      nonMovingUnits,
      multipleStockLines: multipleStock.length,
      multipleStockUnits,
      multipleStockValuationETB,
      unrestrictedUnits,
      qualityInspectionUnits,
      blockedUnits,
      rdfValuationETB,
      hpValuationETB,
      receivingConsignments: positiveRec.length,
      receivingUnits,
      receivingValuationETB,
      distributionCount: distRecords.length,
      distributedUnits,
      distributedValueETB,
      mappedFacilitiesCount,
      facilitiesReachedCount,
      nationalCoveragePct,
      avgHoldingDays,
      maxHoldingDays,
      over90DaysUnits,
      expiryRiskBatchesCount: expiryRisksAll.length,
      expiryRiskValueETB,
      pendingDspCount: dspBottlenecks.length,
      pendingNoBkdCount: noBkdBottlenecks.length,
      delayedAgreementsCount: procurementBottlenecks.length,
      installedCount,
      pendingInstallCount
    },
    regionalCoverage,
    holdingBuckets,
    longestHeldStock,
    expiryTierSummary,
    expiryRisks: expiryRisksAll.slice(0, 40),
    dspBottlenecks,
    noBkdBottlenecks: noBkdBottlenecks.slice(0, 40),
    procurementBottlenecks: procurementBottlenecks.slice(0, 30)
  };
}

function drawSectionHeader(doc: jsPDF, title: string, subtitle: string, y: number): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(14, y, pageWidth - 28, 12, 2, 2, 'F');
  doc.setFillColor(11, 111, 184);
  doc.rect(14, y, 3, 12, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 20, y + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, 20, y + 9.8);
  return y + 15;
}

export function exportExecutiveBriefingPDF(snapshot: ExecutiveBriefingSnapshot): string {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedStr = new Date(snapshot.generatedAt).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  // PAGE 1: EXECUTIVE BRIEFING COVER & KPI SUMMARY
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(13, 148, 136); // Teal 600 accent bar
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text('EXECUTIVE MONTHLY BRIEFING PACK', 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Ethiopian Pharmaceuticals Supply Service (EPSS) & Ministry of Health — Medical Device Intelligence', 14, 21);

  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Reporting Period: ${snapshot.reportPeriodLabel}   |   Access Scope: ${snapshot.scopeLabel}`, 14, 28.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(45, 212, 191);
  doc.text(`Generated: ${generatedStr}`, pageWidth - 14, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Prepared by: ${snapshot.preparedBy}`, pageWidth - 14, 21, { align: 'right' });
  doc.text(`Filters: ${snapshot.filtersLabel}`, pageWidth - 14, 28.5, { align: 'right' });

  // 8-Card Executive KPI Grid (2 rows x 4 cols)
  const kpiCards = [
    { label: 'Master Inventory Value', value: fmtCompact(snapshot.kpis.masterValuationETB), sub: `${fmtNum(snapshot.kpis.masterTotalUnits)} units • ${fmtNum(snapshot.kpis.masterSkuCount)} SKUs`, rgb: [11, 111, 184] },
    { label: 'Multiple Stock Valuation', value: fmtCompact(snapshot.kpis.multipleStockValuationETB), sub: `${fmtNum(snapshot.kpis.multipleStockUnits)} units • ${fmtNum(snapshot.kpis.multipleStockLines)} lines`, rgb: [79, 70, 229] },
    { label: 'Warehouse Receiving Intake', value: fmtCompact(snapshot.kpis.receivingValuationETB), sub: `${fmtNum(snapshot.kpis.receivingUnits)} units • ${fmtNum(snapshot.kpis.receivingConsignments)} entries`, rgb: [13, 148, 136] },
    { label: 'Regional Distribution Value', value: fmtCompact(snapshot.kpis.distributedValueETB), sub: `${fmtNum(snapshot.kpis.distributedUnits)} units • ${snapshot.kpis.nationalCoveragePct}% HF reach`, rgb: [5, 150, 105] },
    { label: 'Avg Stock-Holding Age', value: `${snapshot.kpis.avgHoldingDays} Days`, sub: `Max: ${snapshot.kpis.maxHoldingDays}d • >90d: ${fmtNum(snapshot.kpis.over90DaysUnits)} units`, rgb: [217, 119, 6] },
    { label: 'Expiry Risk Exposure', value: fmtCompact(snapshot.kpis.expiryRiskValueETB), sub: `${fmtNum(snapshot.kpis.expiryRiskBatchesCount)} batches (<=180d / expired)`, rgb: [225, 29, 72] },
    { label: 'Pending DSP / MOH Queue', value: `${snapshot.kpis.pendingDspCount + snapshot.kpis.pendingNoBkdCount} Items`, sub: `${snapshot.kpis.pendingDspCount} DSP workflows • ${snapshot.kpis.pendingNoBkdCount} No-BKD`, rgb: [180, 83, 9] },
    { label: 'Asset Operational Readiness', value: snapshot.kpis.masterTotalUnits > 0 ? `${((snapshot.kpis.functionalUnits / snapshot.kpis.masterTotalUnits) * 100).toFixed(1)}%` : '0.0%', sub: `Defective: ${fmtNum(snapshot.kpis.defectiveUnits)} • Spares: ${fmtNum(snapshot.kpis.needsSpareUnits)}`, rgb: [30, 41, 59] }
  ];

  const cardW = (pageWidth - 28 - 12) / 4;
  const cardH = 22;
  kpiCards.forEach((c, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = 14 + col * (cardW + 4);
    const y = 42 + row * (cardH + 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, cardW, cardH, 2, 2, 'FD');
    doc.setFillColor(c.rgb[0], c.rgb[1], c.rgb[2]);
    doc.rect(x, y, 2.2, cardH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(c.label.toUpperCase(), x + 5, y + 6);
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(c.value, x + 5, y + 13.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(c.sub, x + 5, y + 19);
  });

  // Section 1: Detailed Executive KPI & Portfolio Matrix
  let yPos = drawSectionHeader(
    doc,
    '1. Executive Portfolio & Operational KPI Breakdown',
    'Consolidated stock health, funding stream valuation (RDF vs HP), and logistics pipeline overview',
    96
  );

  autoTable(doc, {
    startY: yPos,
    head: [['Indicator Category', 'Metric', 'Volume / Count', 'Valuation / Rate', 'Operational Note']],
    body: [
      ['Master Inventory', 'Functional Stock Ready for Issue', fmtNum(snapshot.kpis.functionalUnits) + ' units', fmtMoney(snapshot.kpis.masterValuationETB), 'Active medical device stockpile'],
      ['Master Inventory', 'Defective / Needs Spare Parts', fmtNum(snapshot.kpis.defectiveUnits + snapshot.kpis.needsSpareUnits) + ' units', `${fmtNum(snapshot.kpis.nonMovingUnits)} non-moving`, 'Requires biomedical intervention / spares'],
      ['SAP Multiple Stock', 'Unrestricted vs QI vs Blocked', `${fmtNum(snapshot.kpis.unrestrictedUnits)} / ${fmtNum(snapshot.kpis.qualityInspectionUnits)} / ${fmtNum(snapshot.kpis.blockedUnits)}`, fmtMoney(snapshot.kpis.multipleStockValuationETB), `RDF: ${fmtCompact(snapshot.kpis.rdfValuationETB)} | HP: ${fmtCompact(snapshot.kpis.hpValuationETB)}`],
      ['Inbound & Outbound', 'Warehouse Receiving vs Distribution', `${fmtNum(snapshot.kpis.receivingUnits)} in / ${fmtNum(snapshot.kpis.distributedUnits)} out`, `${fmtCompact(snapshot.kpis.receivingValuationETB)} / ${fmtCompact(snapshot.kpis.distributedValueETB)}`, `${fmtNum(snapshot.kpis.distributionCount)} distribution transactions`],
      ['Facility Coverage', 'Health Facilities Reached vs Mapped', `${fmtNum(snapshot.kpis.facilitiesReachedCount)} / ${fmtNum(snapshot.kpis.mappedFacilitiesCount)} HFs`, `${snapshot.kpis.nationalCoveragePct}% coverage`, 'Derived from HF Master & Distribution POD data'],
      ['Bottlenecks & Alerts', 'DSP Queue / No-BKD / Delayed POs', `${snapshot.kpis.pendingDspCount} DSP / ${snapshot.kpis.pendingNoBkdCount} No-BKD`, `${snapshot.kpis.delayedAgreementsCount} delayed agreements`, `${snapshot.kpis.installedCount} installed / ${snapshot.kpis.pendingInstallCount} pending install`]
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 }
  });

  // PAGE 2: REGIONAL DISTRIBUTION COVERAGE
  doc.addPage();
  yPos = drawSectionHeader(
    doc,
    '2. Regional Distribution Coverage & Hub Stock Footprint',
    'Regional Health Bureau facility reach, POD confirmation rates, distributed volume, and hub stock on hand',
    18
  );

  autoTable(doc, {
    startY: yPos,
    head: [[
      'Region',
      'Mapped HFs',
      'HFs Reached',
      'Coverage %',
      'Deliveries',
      'Dist. Units',
      'Dist. Value (ETB)',
      'POD Confirm %',
      'Hub Stock Units'
    ]],
    body: snapshot.regionalCoverage.length > 0
      ? snapshot.regionalCoverage.map(r => [
          r.region,
          fmtNum(r.mappedFacilities),
          fmtNum(r.facilitiesReached),
          `${r.coveragePct.toFixed(1)}%`,
          fmtNum(r.deliveriesCount),
          fmtNum(r.distributedUnits),
          fmtMoney(r.distributedValueETB),
          `${r.podRatePct.toFixed(1)}%`,
          fmtNum(r.regionalHubStockUnits)
        ])
      : [['No regional distribution or facility records available in current scope', '-', '-', '-', '-', '-', '-', '-', '-']],
    theme: 'striped',
    styles: { fontSize: 8, cellPadding: 2.4 },
    headStyles: { fillColor: [11, 111, 184], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' }
    },
    margin: { left: 14, right: 14 }
  });

  // PAGE 3: STOCK-HOLDING DAYS & AGING ANALYSIS
  doc.addPage();
  yPos = drawSectionHeader(
    doc,
    '3. Stock-Holding Days & Warehouse Aging Profile',
    `Average holding duration: ${snapshot.kpis.avgHoldingDays} days | Maximum: ${snapshot.kpis.maxHoldingDays} days`,
    18
  );

  autoTable(doc, {
    startY: yPos,
    head: [['Aging Bucket', 'Consignments', 'Units Held', 'Share of Units (%)', 'Valuation Held (ETB)']],
    body: snapshot.holdingBuckets.map(b => [
      b.bucket,
      fmtNum(b.consignments),
      fmtNum(b.units),
      `${b.sharePct.toFixed(1)}%`,
      fmtMoney(b.valuationETB)
    ]),
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [180, 83, 9], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    margin: { left: 14, right: 14 }
  });

  yPos = ((doc as any).lastAutoTable?.finalY || 70) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Top Longest-Held Warehouse Stock Consignments', 14, yPos);

  autoTable(doc, {
    startY: yPos + 3,
    head: [['PO / Ref', 'Material', 'Device Description', 'Plant', 'Posting Date', 'Holding Days', 'Qty', 'Valuation (ETB)']],
    body: snapshot.longestHeldStock.length > 0
      ? snapshot.longestHeldStock.slice(0, 15).map(s => [
          s.po,
          s.material,
          s.description.slice(0, 48),
          s.plant,
          s.postingDate,
          `${s.holdingDays} d`,
          fmtNum(s.qty),
          fmtMoney(s.valuationETB)
        ])
      : [['No dated receiving records available in current scope', '-', '-', '-', '-', '-', '-', '-']],
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 5: { halign: 'right', fontStyle: 'bold' }, 6: { halign: 'right' }, 7: { halign: 'right' } },
    margin: { left: 14, right: 14 }
  });

  // PAGE 4: EXPIRY RISK REGISTER
  doc.addPage();
  yPos = drawSectionHeader(
    doc,
    '4. Shelf-Life & Expiry Risk Register',
    `Total Batches at Risk (Expired or <= 180 Days): ${fmtNum(snapshot.kpis.expiryRiskBatchesCount)} | Total Value at Risk: ${fmtMoney(snapshot.kpis.expiryRiskValueETB)}`,
    18
  );

  autoTable(doc, {
    startY: yPos,
    head: [['Risk Tier', 'Batches', 'Units at Risk', 'Valuation at Risk (ETB)']],
    body: snapshot.expiryTierSummary.map(t => [
      t.tier,
      fmtNum(t.batches),
      fmtNum(t.units),
      fmtMoney(t.valueAtRiskETB)
    ]),
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [190, 18, 60], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
    margin: { left: 14, right: 14 }
  });

  yPos = ((doc as any).lastAutoTable?.finalY || 70) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Priority Batches Requiring Immediate QA / Redistribution Action', 14, yPos);

  autoTable(doc, {
    startY: yPos + 3,
    head: [['Material', 'Device Description', 'Batch', 'Plant', 'Expiry Date', 'Days Left', 'Risk Tier', 'Qty', 'Value at Risk']],
    body: snapshot.expiryRisks.length > 0
      ? snapshot.expiryRisks.slice(0, 18).map(r => [
          r.material,
          r.description.slice(0, 42),
          r.batch,
          r.plant,
          r.expiryDate,
          `${r.daysRemaining} d`,
          r.tier,
          fmtNum(r.qty),
          fmtMoney(r.valueAtRiskETB)
        ])
      : [['No expired or near-expiry batches (<=180 days) detected in current scope', '-', '-', '-', '-', '-', '-', '-', '-']],
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 5: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right' } },
    margin: { left: 14, right: 14 }
  });

  // PAGE 5: PENDING DSP & MOH BOTTLENECKS
  doc.addPage();
  yPos = drawSectionHeader(
    doc,
    '5. Pending DSP Workflows, MOH Approvals & Procurement Bottlenecks',
    `Pending DSP Archives: ${snapshot.kpis.pendingDspCount} | Pending MOH No-BKD: ${snapshot.kpis.pendingNoBkdCount} | Delayed Agreements: ${snapshot.kpis.delayedAgreementsCount}`,
    18
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Pending DSP Workflow Queue (Not Yet Dispatched to Plants)', 14, yPos);

  autoTable(doc, {
    startY: yPos + 3,
    head: [['DSP Ref', 'Workflow Stage', 'Status', 'Submitted', 'Pending Days', 'Target Regions / Recipient', 'Units', 'Value (ETB)']],
    body: snapshot.dspBottlenecks.length > 0
      ? snapshot.dspBottlenecks.slice(0, 15).map(d => [
          d.dspRef,
          d.stage.slice(0, 32),
          d.status,
          d.dateSubmitted,
          `${d.pendingDays} d`,
          d.targetRegions.slice(0, 34),
          fmtNum(d.units),
          fmtMoney(d.valuationETB)
        ])
      : [['No pending DSP workflow bottlenecks in current scope', '-', '-', '-', '-', '-', '-', '-']],
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 4: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' } },
    margin: { left: 14, right: 14 }
  });

  yPos = ((doc as any).lastAutoTable?.finalY || 85) + 8;
  if (yPos > pageHeight - 50) {
    doc.addPage();
    yPos = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Pending MOH No-BKD Authorizations & Delayed Procurement Agreements', 14, yPos);

  const combinedMohRows: string[][] = [
    ...snapshot.noBkdBottlenecks.slice(0, 10).map(n => [
      'No-BKD Approval',
      n.code,
      n.description.slice(0, 44),
      n.plant,
      n.mohStatus,
      `${fmtNum(n.qty)} units`,
      n.responsibleBody
    ]),
    ...snapshot.procurementBottlenecks.slice(0, 10).map(p => [
      'Agreement Delay',
      p.agreementNumber,
      p.title.slice(0, 44),
      p.supplier.slice(0, 22),
      p.status,
      `${fmtNum(p.pendingUnits)} pending`,
      `EDD: ${p.committedDate}`
    ])
  ];

  autoTable(doc, {
    startY: yPos + 3,
    head: [['Bottleneck Type', 'Ref / Code', 'Item / Package Description', 'Plant / Supplier', 'Current Status', 'Volume', 'Responsible / Target Date']],
    body: combinedMohRows.length > 0
      ? combinedMohRows
      : [['None', '-', 'No pending MOH No-BKD approvals or delayed procurement agreements', '-', 'Clear', '-', '-']],
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [180, 83, 9], textColor: [255, 255, 255], fontStyle: 'bold' },
    margin: { left: 14, right: 14 }
  });

  // Stamp consistent footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, pageHeight - 10, pageWidth - 14, pageHeight - 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`EPSS / MOH Executive Monthly Briefing Pack (${snapshot.reportPeriodLabel}) • Scope: ${snapshot.scopeLabel}`, 14, pageHeight - 5.5);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - 14, pageHeight - 5.5, { align: 'right' });
  }

  const safeScope = snapshot.isScoped ? snapshot.scopeLabel.replace(/[^a-z0-9]+/gi, '_') : 'National';
  const fileName = `EPSS_Executive_Monthly_Briefing_${snapshot.reportMonthKey}_${safeScope}.pdf`;
  doc.save(fileName);
  return fileName;
}

function autoFitSheet(ws: XLSX.WorkSheet, rows: any[][]): void {
  const colWidths: number[] = [];
  rows.forEach(row => {
    row.forEach((cell, idx) => {
      const len = String(cell ?? '').length;
      colWidths[idx] = Math.min(48, Math.max(colWidths[idx] || 10, len + 3));
    });
  });
  ws['!cols'] = colWidths.map(wch => ({ wch }));
}

export function exportExecutiveBriefingExcel(snapshot: ExecutiveBriefingSnapshot): string {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Executive KPIs
  const kpiRows: any[][] = [
    ['EPSS / MOH EXECUTIVE MONTHLY BRIEFING PACK'],
    ['Reporting Period', snapshot.reportPeriodLabel, 'Access Scope', snapshot.scopeLabel],
    ['Prepared By', snapshot.preparedBy, 'Generated At', new Date(snapshot.generatedAt).toLocaleString()],
    ['Active Filters', snapshot.filtersLabel],
    [],
    ['KPI Category', 'Metric', 'Value / Count', 'Notes'],
    ['Master Inventory', 'Active SKUs', snapshot.kpis.masterSkuCount, 'Total distinct master line items'],
    ['Master Inventory', 'Total Stock Units', snapshot.kpis.masterTotalUnits, 'Physical units across scoped plants'],
    ['Master Inventory', 'Total Valuation (ETB)', snapshot.kpis.masterValuationETB, 'Aggregate inventory value'],
    ['Asset Health', 'Functional Units', snapshot.kpis.functionalUnits, 'Ready for operational deployment'],
    ['Asset Health', 'Defective Units', snapshot.kpis.defectiveUnits, 'Requires repair/intervention'],
    ['Asset Health', 'Needs Spare Parts Units', snapshot.kpis.needsSpareUnits, 'Awaiting spare part procurement'],
    ['Asset Health', 'Non-Moving Units', snapshot.kpis.nonMovingUnits, 'Stagnant warehouse stock'],
    ['SAP Multiple Stock', 'Multiple Stock Lines', snapshot.kpis.multipleStockLines, 'Plant-batch stock lines'],
    ['SAP Multiple Stock', 'Unrestricted Stock Units', snapshot.kpis.unrestrictedUnits, 'Available unrestricted stock'],
    ['SAP Multiple Stock', 'Quality Inspection Units', snapshot.kpis.qualityInspectionUnits, 'In QA inspection'],
    ['SAP Multiple Stock', 'Blocked Stock Units', snapshot.kpis.blockedUnits, 'Blocked / hold stock'],
    ['SAP Multiple Stock', 'Total Multiple Stock Value (ETB)', snapshot.kpis.multipleStockValuationETB, `RDF: ${fmtMoney(snapshot.kpis.rdfValuationETB)} | HP: ${fmtMoney(snapshot.kpis.hpValuationETB)}`],
    ['Receiving & Distribution', 'Receiving Consignments', snapshot.kpis.receivingConsignments, `${fmtNum(snapshot.kpis.receivingUnits)} units (${fmtMoney(snapshot.kpis.receivingValuationETB)})`],
    ['Receiving & Distribution', 'Distribution Transactions', snapshot.kpis.distributionCount, `${fmtNum(snapshot.kpis.distributedUnits)} units (${fmtMoney(snapshot.kpis.distributedValueETB)})`],
    ['Coverage & Holding', 'Mapped Health Facilities', snapshot.kpis.mappedFacilitiesCount, `${snapshot.kpis.facilitiesReachedCount} facilities reached (${snapshot.kpis.nationalCoveragePct}%)`],
    ['Coverage & Holding', 'Average Stock-Holding Days', snapshot.kpis.avgHoldingDays, `Max: ${snapshot.kpis.maxHoldingDays} days | >90d units: ${snapshot.kpis.over90DaysUnits}`],
    ['Risks & Bottlenecks', 'Expiry Risk Batches (<=180d / Expired)', snapshot.kpis.expiryRiskBatchesCount, `Value at risk: ${fmtMoney(snapshot.kpis.expiryRiskValueETB)}`],
    ['Risks & Bottlenecks', 'Pending DSP Workflows', snapshot.kpis.pendingDspCount, 'Not yet dispatched to plants'],
    ['Risks & Bottlenecks', 'Pending MOH No-BKD Approvals', snapshot.kpis.pendingNoBkdCount, 'Awaiting MOH review/approval'],
    ['Risks & Bottlenecks', 'Delayed Procurement Agreements', snapshot.kpis.delayedAgreementsCount, 'Delayed, LC/contract issue, or pending units']
  ];
  const wsKpi = XLSX.utils.aoa_to_sheet(kpiRows);
  autoFitSheet(wsKpi, kpiRows);
  XLSX.utils.book_append_sheet(wb, wsKpi, 'Executive_KPIs');

  // Sheet 2: Regional Coverage
  const regHeader = [
    'Region',
    'Mapped Facilities',
    'Facilities Reached',
    'Coverage %',
    'Deliveries Count',
    'Distributed Units',
    'Distributed Value (ETB)',
    'POD Confirmed Count',
    'POD Confirmation %',
    'Regional Hub Stock Units',
    'Regional Hub Stock Value (ETB)'
  ];
  const regRows: any[][] = [
    regHeader,
    ...snapshot.regionalCoverage.map(r => [
      r.region,
      r.mappedFacilities,
      r.facilitiesReached,
      r.coveragePct,
      r.deliveriesCount,
      r.distributedUnits,
      r.distributedValueETB,
      r.podConfirmedCount,
      r.podRatePct,
      r.regionalHubStockUnits,
      r.regionalHubStockValueETB
    ])
  ];
  const wsReg = XLSX.utils.aoa_to_sheet(regRows);
  autoFitSheet(wsReg, regRows);
  XLSX.utils.book_append_sheet(wb, wsReg, 'Regional_Coverage');

  // Sheet 3: Stock-Holding Days
  const holdRows: any[][] = [
    ['STOCK-HOLDING AGING BUCKETS'],
    ['Bucket', 'Consignments', 'Units Held', 'Share %', 'Valuation (ETB)'],
    ...snapshot.holdingBuckets.map(b => [b.bucket, b.consignments, b.units, b.sharePct, b.valuationETB]),
    [],
    ['LONGEST-HELD STOCK CONSIGNMENTS'],
    ['PO / Reference', 'Material Code', 'Device Description', 'Plant', 'Posting Date', 'Holding Days', 'Quantity', 'Valuation (ETB)'],
    ...snapshot.longestHeldStock.map(s => [
      s.po,
      s.material,
      s.description,
      s.plant,
      s.postingDate,
      s.holdingDays,
      s.qty,
      s.valuationETB
    ])
  ];
  const wsHold = XLSX.utils.aoa_to_sheet(holdRows);
  autoFitSheet(wsHold, holdRows);
  XLSX.utils.book_append_sheet(wb, wsHold, 'Stock_Holding_Days');

  // Sheet 4: Expiry Risks
  const expRows: any[][] = [
    ['EXPIRY RISK SUMMARY BY TIER'],
    ['Risk Tier', 'Batches', 'Units at Risk', 'Valuation at Risk (ETB)'],
    ...snapshot.expiryTierSummary.map(t => [t.tier, t.batches, t.units, t.valueAtRiskETB]),
    [],
    ['EXPIRING & EXPIRED BATCH REGISTER'],
    ['Material Code', 'Device Description', 'Batch', 'Plant', 'Expiry Date', 'Days Remaining', 'Risk Tier', 'Quantity', 'Value at Risk (ETB)'],
    ...snapshot.expiryRisks.map(r => [
      r.material,
      r.description,
      r.batch,
      r.plant,
      r.expiryDate,
      r.daysRemaining,
      r.tier,
      r.qty,
      r.valueAtRiskETB
    ])
  ];
  const wsExp = XLSX.utils.aoa_to_sheet(expRows);
  autoFitSheet(wsExp, expRows);
  XLSX.utils.book_append_sheet(wb, wsExp, 'Expiry_Risks');

  // Sheet 5: Pending DSP Workflow Bottlenecks
  const dspRows: any[][] = [
    ['DSP Reference', 'Stage', 'Status', 'Date Submitted', 'Pending Days', 'Target Regions / Recipient', 'Units', 'Valuation (ETB)', 'Owner / Signatory'],
    ...snapshot.dspBottlenecks.map(d => [
      d.dspRef,
      d.stage,
      d.status,
      d.dateSubmitted,
      d.pendingDays,
      d.targetRegions,
      d.units,
      d.valuationETB,
      d.owner
    ])
  ];
  const wsDsp = XLSX.utils.aoa_to_sheet(dspRows);
  autoFitSheet(wsDsp, dspRows);
  XLSX.utils.book_append_sheet(wb, wsDsp, 'DSP_Workflow_Queue');

  // Sheet 6: MOH No-BKD & Procurement Bottlenecks
  const mohRows: any[][] = [
    ['MOH NO-BKD PENDING APPROVALS'],
    ['Material Code', 'Description', 'Plant', 'Quantity', 'BKD Type', 'MOH Approval Status', 'Responsible Body'],
    ...snapshot.noBkdBottlenecks.map(n => [
      n.code,
      n.description,
      n.plant,
      n.qty,
      n.bkdType,
      n.mohStatus,
      n.responsibleBody
    ]),
    [],
    ['DELAYED / PENDING PROCUREMENT AGREEMENTS'],
    ['Agreement No.', 'Title / Package', 'Supplier', 'Status', 'Pending Units', 'Contract Value (ETB)', 'Committed Delivery Date'],
    ...snapshot.procurementBottlenecks.map(p => [
      p.agreementNumber,
      p.title,
      p.supplier,
      p.status,
      p.pendingUnits,
      p.contractValueETB,
      p.committedDate
    ])
  ];
  const wsMoh = XLSX.utils.aoa_to_sheet(mohRows);
  autoFitSheet(wsMoh, mohRows);
  XLSX.utils.book_append_sheet(wb, wsMoh, 'MOH_Bottlenecks');

  const safeScope = snapshot.isScoped ? snapshot.scopeLabel.replace(/[^a-z0-9]+/gi, '_') : 'National';
  const fileName = `EPSS_Executive_Monthly_Briefing_${snapshot.reportMonthKey}_${safeScope}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
