import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Map as MapIcon,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import levenshtein from 'fast-levenshtein';
import {
  RegionBreakdownColumn,
  RegionBreakdownMatrixData,
  RegionBreakdownRow,
} from './RegionBreakdownMatrixTable';
import { HealthFacilityRecord } from '../types';
import { downloadCSV, formatNumber } from '../utils/formatters';
import { EPSS_HUBS_REGISTRY, getHubByCode } from '../data/epssHubs';
import { MappingBreakdownUploadModal } from './MappingBreakdownUploadModal';

interface MappingBreakdownViewProps {
  hfListItems: HealthFacilityRecord[];
  onUploadHFData?: (items: HealthFacilityRecord[], mode: 'replace' | 'append') => void;
  isAdmin?: boolean;
  matrixData?: RegionBreakdownMatrixData;
  onUpdateMatrixData?: (data: RegionBreakdownMatrixData) => void;
}

const STORAGE_KEY = 'epss_mapping_breakdown_matrix';
const MAPPED_FLAG_KEY = 'epss_mapping_breakdown_is_mapped';

const GENERIC_FACILITY_WORDS = new Set([
  'hospital',
  'hosp',
  'hsp',
  'health',
  'healt',
  'center',
  'centre',
  'cent',
  'hc',
  'hf',
  'clinic',
  'clin',
  'general',
  'gen',
  'primary',
  'prim',
  'specialized',
  'specialised',
  'spec',
  'comprehensive',
  'comp',
  'referral',
  'ref',
  'medical',
  'med',
  'college',
  'memorial',
  'teaching',
  'university',
  'district',
  'woreda',
  'wereda',
]);

const stripIdSuffix = (val?: string): string =>
  (val || '')
    .replace(/\s*\[ID:\s*[^\]]*\]/gi, '')
    .replace(/\s*\(ID:\s*[^)]*\)/gi, '')
    .replace(/\s+#\d+\b/g, '')
    .trim();

/** Collapse case, spaces, and punctuation completely for space/case-insensitive matching */
const toCompact = (val?: string): string =>
  stripIdSuffix(val)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const toTokens = (val?: string): string[] =>
  stripIdSuffix(val)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

const toCoreTokens = (tokens: string[]): string[] => {
  const core = tokens.filter((t) => !GENERIC_FACILITY_WORDS.has(t));
  return core.length > 0 ? core : tokens;
};

const normalizeHubCode = (rawPlant?: string): string => {
  const pCode = (rawPlant || '').toUpperCase().trim();
  if (!pCode || pCode === 'HO01' || pCode.includes('HEAD')) return '';
  const hub = getHubByCode(pCode);
  if (hub && hub.code !== 'HO01') return hub.code;
  return /^[A-Z]{2,4}\d{1,3}$/.test(pCode) ? pCode : pCode;
};

interface IndexedHfEntry {
  record: HealthFacilityRecord;
  canonicalName: string;
  compactFull: string;
  compactCore: string;
  coreTokens: string[];
  compactRegion: string;
  compactZone: string;
  compactWoreda: string;
  compactCustomer: string;
  hubCode: string;
}

interface HfMasterIndex {
  entries: IndexedHfEntry[];
  byCompactFull: Map<string, IndexedHfEntry[]>;
  byCompactCore: Map<string, IndexedHfEntry[]>;
  byCompactCustomer: Map<string, IndexedHfEntry>;
}

export function buildHfMasterIndex(hfMasterData: HealthFacilityRecord[]): HfMasterIndex {
  const byCompactFull = new Map<string, IndexedHfEntry[]>();
  const byCompactCore = new Map<string, IndexedHfEntry[]>();
  const byCompactCustomer = new Map<string, IndexedHfEntry>();
  const entries: IndexedHfEntry[] = [];

  for (const hf of hfMasterData || []) {
    const canonicalName = stripIdSuffix(hf.customerDescription) || stripIdSuffix(hf.customer) || '';
    const compactFull = toCompact(canonicalName);
    const fullTokens = toTokens(canonicalName);
    const coreTokens = toCoreTokens(fullTokens);
    const compactCore = coreTokens.join('');
    const compactCustomer = toCompact(hf.customer);
    const hubCode = normalizeHubCode(hf.deliveringPlant || (hf as any).hub);

    const entry: IndexedHfEntry = {
      record: hf,
      canonicalName,
      compactFull,
      compactCore,
      coreTokens,
      compactRegion: toCompact(hf.region),
      compactZone: toCompact(hf.zoneDescription || hf.zoneCode),
      compactWoreda: toCompact(hf.woredaDescription || hf.woreda),
      compactCustomer,
      hubCode,
    };

    entries.push(entry);

    if (compactFull) {
      const list = byCompactFull.get(compactFull) || [];
      list.push(entry);
      byCompactFull.set(compactFull, list);
    }
    if (compactCore) {
      const list = byCompactCore.get(compactCore) || [];
      list.push(entry);
      byCompactCore.set(compactCore, list);
    }
    if (compactCustomer && !byCompactCustomer.has(compactCustomer)) {
      byCompactCustomer.set(compactCustomer, entry);
    }
  }

  return { entries, byCompactFull, byCompactCore, byCompactCustomer };
}

export interface NearestHfMatchResult {
  matchedRecord: HealthFacilityRecord | null;
  facilityName: string;
  hubCode: string;
  region: string;
  zone: string;
  woreda: string;
  confidence: number;
  method: 'exact-space-case' | 'core-space-case' | 'nearest-fuzzy' | 'unmatched';
}

const geoAlignmentBonus = (
  entry: IndexedHfEntry,
  cRegion: string,
  cZone: string,
  cWoreda: string
): number => {
  let bonus = 0;
  if (
    cRegion &&
    entry.compactRegion &&
    (entry.compactRegion === cRegion ||
      entry.compactRegion.includes(cRegion) ||
      cRegion.includes(entry.compactRegion))
  ) {
    bonus += 0.08;
  }
  if (
    cZone &&
    entry.compactZone &&
    (entry.compactZone === cZone ||
      entry.compactZone.includes(cZone) ||
      cZone.includes(entry.compactZone))
  ) {
    bonus += 0.06;
  }
  if (
    cWoreda &&
    entry.compactWoreda &&
    (entry.compactWoreda === cWoreda ||
      entry.compactWoreda.includes(cWoreda) ||
      cWoreda.includes(entry.compactWoreda))
  ) {
    bonus += 0.04;
  }
  return bonus;
};

/**
 * Maximum Nearest Health Facility Matcher using HF Master List ONLY.
 * Strictly ignores case sensitivity, spaces, and punctuation, then falls back
 * to fast-levenshtein + token similarity to select the nearest facility name.
 */
export function findNearestHfMasterMatch(
  rawFacilityName: string,
  rawRegion: string = '',
  rawZone: string = '',
  rawWoreda: string = '',
  hfMasterData: HealthFacilityRecord[] = [],
  precomputedIndex?: HfMasterIndex
): NearestHfMatchResult {
  const cleanedRawName = stripIdSuffix(rawFacilityName);
  const cFull = toCompact(cleanedRawName);
  const inputTokens = toTokens(cleanedRawName);
  const inputCoreTokens = toCoreTokens(inputTokens);
  const cCore = inputCoreTokens.join('');

  const cRegion = toCompact(rawRegion);
  const cZone = toCompact(rawZone);
  const cWoreda = toCompact(rawWoreda);

  if (!cFull || !hfMasterData || hfMasterData.length === 0) {
    return {
      matchedRecord: null,
      facilityName: cleanedRawName,
      hubCode: '',
      region: rawRegion.trim(),
      zone: rawZone.trim(),
      woreda: rawWoreda.trim(),
      confidence: 0,
      method: 'unmatched',
    };
  }

  const index = precomputedIndex || buildHfMasterIndex(hfMasterData);

  const pickBestTie = (candidates: IndexedHfEntry[]): IndexedHfEntry => {
    if (candidates.length === 1) return candidates[0];
    let best = candidates[0];
    let bestScore = -1;
    for (const c of candidates) {
      const geo = geoAlignmentBonus(c, cRegion, cZone, cWoreda);
      const maxLen = Math.max(cFull.length, c.compactFull.length, 1);
      const fullSim = 1 - levenshtein.get(cFull, c.compactFull) / maxLen;
      const hubBonus = c.hubCode ? 0.02 : 0;
      const score = geo + fullSim * 0.1 + hubBonus;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  };

  // 1. Exact match ignoring case, spaces & punctuation (or customer code)
  const exactList = index.byCompactFull.get(cFull);
  if (exactList && exactList.length > 0) {
    const winner = pickBestTie(exactList);
    return {
      matchedRecord: winner.record,
      facilityName: winner.canonicalName || cleanedRawName,
      hubCode: winner.hubCode,
      region: rawRegion.trim() || winner.record.region || '',
      zone: rawZone.trim() || winner.record.zoneDescription || winner.record.zoneCode || '',
      woreda: rawWoreda.trim() || winner.record.woredaDescription || winner.record.woreda || '',
      confidence: 100,
      method: 'exact-space-case',
    };
  }

  const customerMatch = index.byCompactCustomer.get(cFull);
  if (customerMatch) {
    return {
      matchedRecord: customerMatch.record,
      facilityName: customerMatch.canonicalName || cleanedRawName,
      hubCode: customerMatch.hubCode,
      region: rawRegion.trim() || customerMatch.record.region || '',
      zone: rawZone.trim() || customerMatch.record.zoneDescription || customerMatch.record.zoneCode || '',
      woreda: rawWoreda.trim() || customerMatch.record.woredaDescription || customerMatch.record.woreda || '',
      confidence: 100,
      method: 'exact-space-case',
    };
  }

  // 2. Core normalized match ignoring case, spaces & generic descriptors (e.g. "Bole 17 HC" <-> "Bole17 Health Center")
  if (cCore.length >= 2) {
    const coreList = index.byCompactCore.get(cCore);
    if (coreList && coreList.length > 0) {
      const winner = pickBestTie(coreList);
      return {
        matchedRecord: winner.record,
        facilityName: winner.canonicalName || cleanedRawName,
        hubCode: winner.hubCode,
        region: rawRegion.trim() || winner.record.region || '',
        zone: rawZone.trim() || winner.record.zoneDescription || winner.record.zoneCode || '',
        woreda: rawWoreda.trim() || winner.record.woredaDescription || winner.record.woreda || '',
        confidence: 96,
        method: 'core-space-case',
      };
    }
  }

  // 3. Nearest facility name scoring (maximum match via fast-levenshtein + token similarity + containment)
  let bestEntry: IndexedHfEntry | null = null;
  let bestNameSim = 0;
  let bestTotalScore = 0;

  for (const entry of index.entries) {
    if (!entry.compactFull) continue;

    // Length ratio guard for ultra-fast filtering only when strings are drastically unrelated and not substrings
    const lenRatio =
      Math.min(cCore.length, entry.compactCore.length) /
      Math.max(cCore.length, entry.compactCore.length, 1);
    const isSubstring =
      (cCore.length >= 3 && entry.compactCore.includes(cCore)) ||
      (entry.compactCore.length >= 3 && cCore.includes(entry.compactCore));

    if (lenRatio < 0.25 && !isSubstring) continue;

    const fullDist = levenshtein.get(cFull, entry.compactFull);
    const fullSim = 1 - fullDist / Math.max(cFull.length, entry.compactFull.length, 1);

    const coreDist = levenshtein.get(cCore, entry.compactCore);
    const coreSim = 1 - coreDist / Math.max(cCore.length, entry.compactCore.length, 1);

    // Fuzzy token overlap (handles reordered words or short typos per word)
    let matchedTokens = 0;
    for (const t of inputCoreTokens) {
      const hit = entry.coreTokens.some((et) => {
        if (et === t) return true;
        if (t.length >= 3 && (et.startsWith(t) || t.startsWith(et))) return true;
        if (t.length >= 4 && et.length >= 4 && levenshtein.get(t, et) <= 1) return true;
        return false;
      });
      if (hit) matchedTokens += 1;
    }
    const unionCount = Math.max(
      new Set([...inputCoreTokens, ...entry.coreTokens]).size,
      1
    );
    const tokenSim = matchedTokens / unionCount;

    const containmentScore = isSubstring
      ? Math.max(0.84, Math.min(0.95, 0.78 + lenRatio * 0.2))
      : 0;

    const nameSim = Math.max(fullSim, coreSim, tokenSim * 0.94, containmentScore);
    const geoBonus = geoAlignmentBonus(entry, cRegion, cZone, cWoreda);
    const hubBonus = entry.hubCode ? 0.01 : 0;
    const totalScore = nameSim + geoBonus + hubBonus;

    if (totalScore > bestTotalScore) {
      bestTotalScore = totalScore;
      bestNameSim = nameSim;
      bestEntry = entry;
    }
  }

  // Require at least 0.54 name similarity (or 0.48 with matching Region/Zone) to avoid bogus matches
  const minThreshold = cRegion && bestEntry && geoAlignmentBonus(bestEntry, cRegion, cZone, cWoreda) > 0 ? 0.48 : 0.54;

  if (bestEntry && bestNameSim >= minThreshold) {
    return {
      matchedRecord: bestEntry.record,
      facilityName: bestEntry.canonicalName || cleanedRawName,
      hubCode: bestEntry.hubCode,
      region: rawRegion.trim() || bestEntry.record.region || '',
      zone: rawZone.trim() || bestEntry.record.zoneDescription || bestEntry.record.zoneCode || '',
      woreda: rawWoreda.trim() || bestEntry.record.woredaDescription || bestEntry.record.woreda || '',
      confidence: Math.round(Math.min(95, bestNameSim * 100)),
      method: 'nearest-fuzzy',
    };
  }

  return {
    matchedRecord: null,
    facilityName: cleanedRawName,
    hubCode: '',
    region: rawRegion.trim(),
    zone: rawZone.trim(),
    woreda: rawWoreda.trim(),
    confidence: 0,
    method: 'unmatched',
  };
}

/**
 * Universal Zero-Fail Analyzer for ANY Uploaded File (Excel, CSV, Text)
 * Reads facility list columns & equipment quantities and resolves maximum nearest
 * facility names + delivering Hubs from HF Master Data (ignoring case & spaces).
 */
export function processAnyFileRows(
  rawInput: any,
  hfMasterData: HealthFacilityRecord[]
): {
  columns: RegionBreakdownColumn[];
  rows: RegionBreakdownRow[];
  detectedFacilityHeader: string;
  detectedRegionHeader: string;
} {
  if (!rawInput) {
    throw new Error('The uploaded file is empty or could not be read.');
  }

  let aoa: any[][] = [];
  if (Array.isArray(rawInput)) {
    if (rawInput.length > 0 && Array.isArray(rawInput[0])) {
      aoa = rawInput as any[][];
    } else if (rawInput.length > 0 && typeof rawInput[0] === 'object') {
      const keys = Object.keys(rawInput[0]);
      aoa = [keys, ...rawInput.map((r) => keys.map((k) => r[k]))];
    }
  }

  if (aoa.length === 0) {
    throw new Error('The uploaded file contains no rows.');
  }

  const extractCodeAndName = (
    rawText: string,
    fallbackCode?: string
  ): { name: string; code: string } => {
    const text = (rawText || '').trim();
    if (!text) return { name: '', code: fallbackCode || '' };

    const bracketMatch = text.match(/[\(\[](?:code:\s*)?([A-Z0-9]{3,}(?:-[A-Z0-9]+)+)[\)\]]/i);
    if (bracketMatch) {
      const code = bracketMatch[1].trim();
      const name = text.replace(bracketMatch[0], '').trim().replace(/[-–—]\s*$/, '').trim();
      return { name: name || text, code };
    }

    const trailingMatch = text.match(/[-–—]\s*([A-Z0-9]{3,}(?:-[A-Z0-9]+)+)$/i);
    if (trailingMatch) {
      const code = trailingMatch[1].trim();
      const name = text.replace(trailingMatch[0], '').trim();
      return { name: name || text, code };
    }

    return { name: text, code: fallbackCode || '' };
  };

  let adminHeaderRowIdx = -1;
  let regionIdx = -1;
  let zoneIdx = -1;
  let woredaIdx = -1;
  let facilityIdx = -1;
  let hubIdx = -1;
  let packagesIdx = -1;
  let detectedFacilityHeader = 'Name of health facility';
  let detectedRegionHeader = 'Region';

  for (let r = 0; r < Math.min(aoa.length, 6); r++) {
    const row = aoa[r];
    if (!Array.isArray(row)) continue;

    let tempRegion = -1;
    let tempZone = -1;
    let tempWoreda = -1;
    let tempFacility = -1;
    let tempHub = -1;
    let tempPackages = -1;
    let matchScore = 0;

    row.forEach((cell, cIdx) => {
      const text = String(cell || '').trim();
      if (!text) return;
      const tLower = text.toLowerCase();

      if (
        /^(?:zone|sub[\s_-]?city|district|administrative[\s_-]?zone)$/i.test(text) ||
        (tLower.includes('zone') &&
          !tLower.includes('facility') &&
          !tLower.includes('item') &&
          !tLower.includes('material'))
      ) {
        if (tempZone === -1) {
          tempZone = cIdx;
          matchScore += 2;
        }
      } else if (
        /^(?:woreda|wereda|subdistrict|sub[\s_-]?district|town)$/i.test(text) ||
        (tLower.includes('woreda') &&
          !tLower.includes('facility') &&
          !tLower.includes('item') &&
          !tLower.includes('material'))
      ) {
        if (tempWoreda === -1) {
          tempWoreda = cIdx;
          matchScore += 2;
        }
      } else if (
        /^(?:region|rhb|state|province)$/i.test(text) ||
        (tLower.includes('region') &&
          !tLower.includes('facility') &&
          !tLower.includes('item') &&
          !tLower.includes('material'))
      ) {
        if (tempRegion === -1) {
          tempRegion = cIdx;
          matchScore += 2;
        }
      } else if (
        /^(?:name\s*of\s*(?:health\s*)?facility|health\s*facility(?:\s*name)?|facility\s*name|hf\s*name|hospital(?:\s*name)?|health\s*center|customer\s*description|customer\s*name|facility|hospital|customer|clinic)$/i.test(
          text
        ) ||
        ((tLower.includes('facility') ||
          tLower.includes('hospital') ||
          tLower.includes('hf') ||
          tLower.includes('customer')) &&
          !tLower.includes('item') &&
          !tLower.includes('code') &&
          !tLower.includes('qty'))
      ) {
        if (tempFacility === -1) {
          tempFacility = cIdx;
          matchScore += 3;
        }
      } else if (/package|packege|list\s*of\s*pack/i.test(text)) {
        if (tempPackages === -1) {
          tempPackages = cIdx;
        }
      } else if (/^(?:hub|delivering[\s_-]?plant|plant)$/i.test(text)) {
        if (tempHub === -1) {
          tempHub = cIdx;
        }
      }
    });

    if (tempFacility !== -1 || (tempRegion !== -1 && tempZone !== -1) || matchScore >= 4) {
      adminHeaderRowIdx = r;
      regionIdx = tempRegion;
      zoneIdx = tempZone;
      woredaIdx = tempWoreda;
      facilityIdx = tempFacility;
      hubIdx = tempHub;
      packagesIdx = tempPackages;
      if (tempFacility !== -1) {
        detectedFacilityHeader = String(row[tempFacility] || 'Name of health facility').trim();
      }
      if (tempRegion !== -1) {
        detectedRegionHeader = String(row[tempRegion] || 'Region').trim();
      }
      break;
    }
  }

  if (adminHeaderRowIdx === -1) {
    adminHeaderRowIdx = 0;
    const row = aoa[0] || [];
    row.forEach((cell, cIdx) => {
      const text = String(cell || '').trim();
      if (!text) return;
      if (regionIdx === -1 && /region|rhb|state/i.test(text)) regionIdx = cIdx;
      if (zoneIdx === -1 && /zone|district/i.test(text)) zoneIdx = cIdx;
      if (woredaIdx === -1 && /woreda|town/i.test(text)) woredaIdx = cIdx;
      if (
        facilityIdx === -1 &&
        /facility|hospital|health|customer|name/i.test(text) &&
        !/item|material|code/i.test(text)
      ) {
        facilityIdx = cIdx;
      }
      if (hubIdx === -1 && /hub|plant/i.test(text)) hubIdx = cIdx;
      if (packagesIdx === -1 && /package|packege/i.test(text)) packagesIdx = cIdx;
    });
  }

  if (packagesIdx === -1 && adminHeaderRowIdx > 0) {
    const prevRow = aoa[adminHeaderRowIdx - 1] || [];
    prevRow.forEach((cell, cIdx) => {
      if (/package|packege|list\s*of\s*pack/i.test(String(cell || ''))) {
        packagesIdx = cIdx;
      }
    });
  }

  if (facilityIdx === -1) {
    const row = aoa[adminHeaderRowIdx] || [];
    for (let c = 0; c < row.length; c++) {
      if (
        c === regionIdx ||
        c === zoneIdx ||
        c === woredaIdx ||
        c === hubIdx ||
        c === packagesIdx
      ) {
        continue;
      }
      facilityIdx = c;
      break;
    }
    if (facilityIdx === -1) facilityIdx = 0;
  }

  const adminColIndices = [
    regionIdx,
    zoneIdx,
    woredaIdx,
    facilityIdx,
    hubIdx,
    packagesIdx,
  ].filter((idx) => idx >= 0);

  const maxRowLength = Math.max(
    ...aoa.slice(0, 10).map((r) => (Array.isArray(r) ? r.length : 0))
  );
  const equipmentCols: { colIdx: number; name: string; code: string }[] = [];

  for (let c = 0; c < maxRowLength; c++) {
    if (adminColIndices.includes(c)) continue;

    const cellAdminRow = String(aoa[adminHeaderRowIdx]?.[c] || '').trim();
    const cellPrevRow =
      adminHeaderRowIdx > 0 ? String(aoa[adminHeaderRowIdx - 1]?.[c] || '').trim() : '';

    if (
      /^(?:s\/?n|no|#|index|date)$/i.test(cellAdminRow) ||
      /^(?:s\/?n|no|#|index|date)$/i.test(cellPrevRow)
    ) {
      continue;
    }

    let itemName = '';
    let itemCode = '';

    if (
      adminHeaderRowIdx > 0 &&
      cellPrevRow &&
      !/^list\s*of\s*pack/i.test(cellPrevRow)
    ) {
      const parsed = extractCodeAndName(cellPrevRow, cellAdminRow || '');
      itemName = parsed.name;
      itemCode = cellAdminRow || parsed.code;
    } else if (cellAdminRow) {
      const parsed = extractCodeAndName(cellAdminRow, '');
      itemName = parsed.name;
      itemCode = parsed.code;
    } else if (cellPrevRow && !/^list\s*of\s*pack/i.test(cellPrevRow)) {
      const parsed = extractCodeAndName(cellPrevRow, '');
      itemName = parsed.name;
      itemCode = parsed.code;
    }

    if (itemName || itemCode) {
      equipmentCols.push({
        colIdx: c,
        name: itemName || itemCode || '',
        code: itemCode || '',
      });
    }
  }

  let dataStartRowIdx = adminHeaderRowIdx + 1;
  if (dataStartRowIdx < aoa.length) {
    const checkCell = String(aoa[dataStartRowIdx]?.[facilityIdx] || '').trim();
    if (!checkCell || /^(?:40[0-9]|item|code|description|s\/?n)/i.test(checkCell)) {
      dataStartRowIdx++;
    }
  }

  const finalColumns: RegionBreakdownColumn[] = equipmentCols.map((col, idx) => ({
    id: `col-adhoc-${idx}`,
    name: col.name,
    code: col.code,
  }));

  const hfIndex = buildHfMasterIndex(hfMasterData || []);
  const finalRows: RegionBreakdownRow[] = [];

  for (let r = dataStartRowIdx; r < aoa.length; r++) {
    const rowData = aoa[r];
    if (!Array.isArray(rowData) || rowData.length === 0) continue;

    const rawFacility = facilityIdx >= 0 ? String(rowData[facilityIdx] ?? '').trim() : '';
    if (
      !rawFacility ||
      /^(?:total|grand\s*total|name\s*of\s*health\s*facility|facility|hf\s*name)$/i.test(
        rawFacility
      )
    ) {
      continue;
    }

    const rawZone = zoneIdx >= 0 ? String(rowData[zoneIdx] ?? '').trim() : '';
    const rawWoreda = woredaIdx >= 0 ? String(rowData[woredaIdx] ?? '').trim() : '';
    const rawRegion = regionIdx >= 0 ? String(rowData[regionIdx] ?? '').trim() : '';
    const rawPkg = packagesIdx >= 0 ? String(rowData[packagesIdx] ?? '').trim() : '';
    const rawHub = hubIdx >= 0 ? String(rowData[hubIdx] ?? '').trim() : '';

    // Maximum nearest match against HF Master Data (ignoring case & spaces)
    const match = findNearestHfMasterMatch(
      rawFacility,
      rawRegion,
      rawZone,
      rawWoreda,
      hfMasterData,
      hfIndex
    );

    const explicitHub = normalizeHubCode(rawHub);
    const resolvedHub = explicitHub || match.hubCode || '';

    // Use nearest canonical HF Master facility name if matched, otherwise trimmed uploaded name
    const resolvedFacilityName = match.matchedRecord ? match.facilityName : rawFacility;

    const quantities: Record<string, number> = {};
    equipmentCols.forEach((col, cIdx) => {
      const cellVal = rowData[col.colIdx];
      const numVal = typeof cellVal === 'number' ? cellVal : Number(String(cellVal ?? '').replace(/,/g, ''));
      quantities[`col-adhoc-${cIdx}`] = Number.isFinite(numVal) ? numVal : 0;
    });

    finalRows.push({
      id: `row-up-${r}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      region: match.region || rawRegion || '',
      zone: match.zone || rawZone || '',
      woreda: match.woreda || rawWoreda || '',
      healthFacility: resolvedFacilityName,
      // Store original uploaded name cleanly in customerDescription if it differed, or canonical name
      customerDescription: rawFacility,
      customerId: match.matchedRecord?.customer,
      packages: rawPkg,
      hub: resolvedHub,
      quantities,
    });
  }

  return {
    columns: finalColumns,
    rows: finalRows,
    detectedFacilityHeader: detectedFacilityHeader || 'Name of health facility',
    detectedRegionHeader: detectedRegionHeader || 'Region',
  };
}

export const MappingBreakdownView: React.FC<MappingBreakdownViewProps> = ({
  hfListItems,
  matrixData: propMatrixData,
  onUpdateMatrixData,
}) => {
  const [matrixData, setMatrixData] = useState<RegionBreakdownMatrixData | undefined>(() => {
    if (propMatrixData) return propMatrixData;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Error reading saved mapping breakdown matrix:', e);
    }
    return undefined;
  });

  const [isHubMapped, setIsHubMapped] = useState<boolean>(() => {
    try {
      if (localStorage.getItem(MAPPED_FLAG_KEY) === '1') return true;
    } catch {
      // ignore
    }
    return Boolean(propMatrixData?.rows?.some((r) => Boolean(r.hub && r.hub.trim())));
  });

  useEffect(() => {
    if (propMatrixData) {
      setMatrixData(propMatrixData);
      const hasMappedHubs = Boolean(propMatrixData.rows?.some((r) => Boolean(r.hub && r.hub.trim())));
      if (propMatrixData.rows.length === 0) {
        setIsHubMapped(false);
      } else if (hasMappedHubs) {
        setIsHubMapped(true);
      }
    }
  }, [propMatrixData]);

  const [activeTab, setActiveTab] = useState<'facility' | 'aggregation'>('facility');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRegionFilter, setSelectedRegionFilter] = useState<string>('all');
  const [selectedHubFilter, setSelectedHubFilter] = useState<string>('all');
  const [pageSize, setPageSize] = useState<number>(100);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isDownloadDropdownOpen, setIsDownloadDropdownOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  const currentRows = useMemo(() => matrixData?.rows || [], [matrixData]);
  const currentCols = useMemo(() => matrixData?.columns || [], [matrixData]);

  // Unique Regions and Hubs in current uploaded/mapped dataset
  const uniqueRegions = useMemo(() => {
    const set = new Set<string>();
    currentRows.forEach((r) => {
      if (r.region && r.region.trim()) set.add(r.region.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [currentRows]);

  const uniqueHubs = useMemo(() => {
    const set = new Set<string>();
    currentRows.forEach((r) => {
      if (r.hub && r.hub.trim()) set.add(r.hub.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [currentRows]);

  // Filtered Facility Rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qCompact = toCompact(searchQuery);

    return currentRows.filter((row) => {
      if (
        selectedRegionFilter !== 'all' &&
        toCompact(row.region) !== toCompact(selectedRegionFilter)
      ) {
        return false;
      }

      if (selectedHubFilter === '__unmapped__') {
        if (row.hub && row.hub.trim() !== '') return false;
      } else if (
        selectedHubFilter !== 'all' &&
        toCompact(row.hub) !== toCompact(selectedHubFilter)
      ) {
        return false;
      }

      if (!q) return true;

      const haystack = [
        row.region,
        row.zone,
        row.woreda,
        row.healthFacility,
        row.customerDescription,
        row.packages,
        row.hub,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (haystack.includes(q)) return true;
      if (qCompact && toCompact(row.healthFacility).includes(qCompact)) return true;
      return false;
    });
  }, [currentRows, searchQuery, selectedRegionFilter, selectedHubFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedRegionFilter, selectedHubFilter, pageSize]);

  const totalPages = useMemo(() => {
    if (pageSize <= 0) return 1;
    return Math.max(1, Math.ceil(filteredRows.length / pageSize));
  }, [filteredRows.length, pageSize]);

  const pagedRows = useMemo(() => {
    if (pageSize <= 0) return filteredRows;
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  // Column totals for Facility Breakdown Matrix
  const columnTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    currentCols.forEach((col) => {
      totals[col.id] = 0;
    });
    filteredRows.forEach((row) => {
      currentCols.forEach((col) => {
        totals[col.id] = (totals[col.id] || 0) + (Number(row.quantities[col.id]) || 0);
      });
    });
    return totals;
  }, [filteredRows, currentCols]);

  const grandTotalUnits = useMemo(
    () => Object.values(columnTotals).reduce((s, n) => s + n, 0),
    [columnTotals]
  );

  // Aggregation Item Breakdown (grouped by HUB, built from filteredRows)
  const hubAggregationRows = useMemo(() => {
    interface AggEntry {
      hubCode: string;
      isUnmapped: boolean;
      regionLabel: string;
      facilitiesCount: number;
      quantities: Record<string, number>;
      totalUnits: number;
    }

    const map = new Map<string, AggEntry>();
    const regionsByHub = new Map<string, Set<string>>();

    filteredRows.forEach((row) => {
      const rawHub = (row.hub || '').trim();
      const key = rawHub || '__UNMAPPED__';
      const isUnmapped = !rawHub;

      if (!map.has(key)) {
        const hubInfo = rawHub ? EPSS_HUBS_REGISTRY.find((h) => h.code === rawHub) : undefined;
        const initQty: Record<string, number> = {};
        currentCols.forEach((col) => {
          initQty[col.id] = 0;
        });
        map.set(key, {
          hubCode: rawHub || 'Unmapped',
          isUnmapped,
          regionLabel: hubInfo?.address
            ? `${hubInfo.address}${hubInfo.region ? ` (${hubInfo.region})` : ''}`
            : hubInfo?.region || '',
          facilitiesCount: 0,
          quantities: initQty,
          totalUnits: 0,
        });
      }

      if (row.region && row.region.trim()) {
        const set = regionsByHub.get(key) || new Set<string>();
        set.add(row.region.trim());
        regionsByHub.set(key, set);
      }

      const agg = map.get(key)!;
      agg.facilitiesCount += 1;

      currentCols.forEach((col) => {
        const q = Number(row.quantities[col.id]) || 0;
        agg.quantities[col.id] = (agg.quantities[col.id] || 0) + q;
        agg.totalUnits += q;
      });
    });

    return Array.from(map.entries())
      .map(([key, agg]) => {
        if (!agg.regionLabel) {
          const regs = Array.from(regionsByHub.get(key) || []);
          agg.regionLabel = regs.length > 0 ? regs.slice(0, 3).join(', ') : '—';
        }
        return agg;
      })
      .sort((a, b) => {
        if (a.isUnmapped !== b.isUnmapped) return a.isUnmapped ? 1 : -1;
        return a.hubCode.localeCompare(b.hubCode);
      });
  }, [filteredRows, currentCols]);

  const mappedFacilitiesCount = useMemo(
    () => currentRows.filter((r) => Boolean(r.hub && r.hub.trim())).length,
    [currentRows]
  );

  const persistMatrix = (next: RegionBreakdownMatrixData | undefined, mapped: boolean) => {
    setMatrixData(next);
    setIsHubMapped(mapped);
    if (next) {
      onUpdateMatrixData?.(next);
    }
    try {
      if (next) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        localStorage.setItem(MAPPED_FLAG_KEY, mapped ? '1' : '0');
      } else {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(MAPPED_FLAG_KEY);
      }
    } catch (e) {
      console.warn('Storage error:', e);
    }
  };

  /**
   * Map uploaded rows to nearest HF Master facilities (ignoring case & spaces)
   * strictly reading from hfListItems without modifying HF Master Data.
   */
  const handleMapWithHubs = () => {
    if (currentRows.length === 0) {
      setUploadFeedback({
        message: 'No breakdown data loaded. Please upload a facility breakdown file (.xlsx / .csv) first.',
        type: 'error',
      });
      return;
    }

    if (!hfListItems || hfListItems.length === 0) {
      setUploadFeedback({
        message: 'HF Master List is currently empty. Please populate HF Master List first.',
        type: 'error',
      });
      return;
    }

    setIsAnalyzing(true);
    setUploadFeedback({
      message: `Matching ${currentRows.length.toLocaleString()} facilities against ${hfListItems.length.toLocaleString()} HF Master records (case- & space-insensitive)...`,
      type: 'info',
    });

    setTimeout(() => {
      const hfIndex = buildHfMasterIndex(hfListItems);
      let matchedCount = 0;

      const updatedRows: RegionBreakdownRow[] = currentRows.map((row) => {
        const candidateName =
          stripIdSuffix(row.customerDescription) || stripIdSuffix(row.healthFacility) || '';
        const fallbackName = stripIdSuffix(row.healthFacility) || candidateName;

        const match = findNearestHfMasterMatch(
          fallbackName || candidateName,
          row.region || '',
          row.zone || '',
          row.woreda || '',
          hfListItems,
          hfIndex
        );

        if (match.matchedRecord && match.hubCode) {
          matchedCount += 1;
        }

        const resolvedHub = match.hubCode || normalizeHubCode(row.hub) || '';
        const resolvedName = match.matchedRecord ? match.facilityName : fallbackName;

        return {
          ...row,
          healthFacility: resolvedName,
          customerDescription: row.customerDescription || fallbackName,
          customerId: match.matchedRecord?.customer || row.customerId,
          region: row.region?.trim() || match.region || '',
          zone: row.zone?.trim() || match.zone || '',
          woreda: row.woreda?.trim() || match.woreda || '',
          hub: resolvedHub,
        };
      });

      const nextMatrix: RegionBreakdownMatrixData = {
        date: matrixData?.date || new Date().toISOString().split('T')[0],
        region: '',
        columns: currentCols,
        rows: updatedRows,
      };

      persistMatrix(nextMatrix, true);

      const hubCount = new Set(updatedRows.map((r) => r.hub).filter(Boolean)).size;
      const unmappedCount = updatedRows.length - matchedCount;
      setUploadFeedback({
        message: `Mapping complete: ${matchedCount.toLocaleString()} of ${updatedRows.length.toLocaleString()} facilities matched to ${hubCount} EPSS Hub(s) from HF Master List${
          unmappedCount > 0 ? ` (${unmappedCount} unmapped)` : ''
        }. Facility Breakdown & Aggregation Item Breakdown tables are locked in read-only view.`,
        type: 'success',
      });
      setIsAnalyzing(false);
    }, 150);
  };

  const handleClearAllData = () => {
    const empty: RegionBreakdownMatrixData = {
      date: new Date().toISOString().split('T')[0],
      region: '',
      columns: [],
      rows: [],
    };
    setMatrixData(empty);
    onUpdateMatrixData?.(empty);
    setIsHubMapped(false);
    setSearchQuery('');
    setSelectedRegionFilter('all');
    setSelectedHubFilter('all');
    setIsDownloadDropdownOpen(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(MAPPED_FLAG_KEY);
    } catch {
      // ignore
    }
    setUploadFeedback({
      message: 'Cleared all breakdown rows and mappings. Ready for a fresh upload.',
      type: 'info',
    });
  };

  const handleDownloadFacilityMatrix = (format: 'xlsx' | 'csv' = 'xlsx') => {
    if (currentRows.length === 0) {
      setUploadFeedback({ message: 'No facility rows available to export.', type: 'error' });
      return;
    }

    const dateStr = new Date().toISOString().split('T')[0];

    if (format === 'xlsx') {
      const aoa: any[][] = [];
      aoa.push([
        'S/N',
        'Region',
        'Zone',
        'Woreda',
        'Name of health facility',
        'List of Packages',
        'HUB',
        ...currentCols.map((c) => c.name),
        'Total',
      ]);
      aoa.push([
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        ...currentCols.map((c) => c.code),
        '',
      ]);

      filteredRows.forEach((r, idx) => {
        const rowTotal = currentCols.reduce((s, c) => s + (Number(r.quantities[c.id]) || 0), 0);
        aoa.push([
          idx + 1,
          r.region || '',
          r.zone || '',
          r.woreda || '',
          r.healthFacility || r.customerDescription || '',
          r.packages || '',
          r.hub || '',
          ...currentCols.map((c) => Number(r.quantities[c.id]) || 0),
          rowTotal,
        ]);
      });

      aoa.push([
        'TOTAL',
        '',
        '',
        '',
        `${filteredRows.length} Facilities`,
        '',
        `${uniqueHubs.length} Hubs`,
        ...currentCols.map((c) => columnTotals[c.id] || 0),
        grandTotalUnits,
      ]);

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 16 },
        { wch: 16 },
        { wch: 14 },
        { wch: 40 },
        { wch: 16 },
        { wch: 10 },
        ...currentCols.map(() => ({ wch: 22 })),
        { wch: 12 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Facility Breakdown');
      XLSX.writeFile(wb, `EPSS_Mapping_Breakdown_Matrix_${dateStr}.xlsx`);
      setUploadFeedback({
        message: `Exported Facility Breakdown Matrix (${filteredRows.length} facilities) to Excel.`,
        type: 'success',
      });
    } else {
      const exportData = filteredRows.map((row, idx) => {
        const rowTotal = currentCols.reduce((s, c) => s + (Number(row.quantities[c.id]) || 0), 0);
        const entry: Record<string, any> = {
          'S/N': idx + 1,
          Region: row.region || '',
          Zone: row.zone || '',
          Woreda: row.woreda || '',
          'Name of health facility': row.healthFacility || row.customerDescription || '',
          'List of Packages': row.packages || '',
          HUB: row.hub || '',
        };
        currentCols.forEach((col) => {
          entry[col.name] = Number(row.quantities[col.id]) || 0;
        });
        entry.Total = rowTotal;
        return entry;
      });
      downloadCSV(`EPSS_Mapping_Breakdown_Matrix_${dateStr}.csv`, exportData);
      setUploadFeedback({
        message: `Exported Facility Breakdown Matrix (${filteredRows.length} facilities) to CSV.`,
        type: 'success',
      });
    }
  };

  const handleDownloadAggregationByHub = (format: 'xlsx' | 'csv' = 'xlsx') => {
    if (hubAggregationRows.length === 0) {
      setUploadFeedback({ message: 'No aggregation data available to export.', type: 'error' });
      return;
    }

    const dateStr = new Date().toISOString().split('T')[0];

    if (format === 'xlsx') {
      const aoa: any[][] = [];
      aoa.push([
        'S/N',
        'HUB',
        'Hub Region / Area',
        'Facilities Count',
        ...currentCols.map((c) => c.name),
        'Total Units',
      ]);
      aoa.push([
        '',
        '',
        '',
        '',
        ...currentCols.map((c) => c.code),
        '',
      ]);

      hubAggregationRows.forEach((agg, idx) => {
        aoa.push([
          idx + 1,
          agg.hubCode,
          agg.regionLabel,
          agg.facilitiesCount,
          ...currentCols.map((c) => agg.quantities[c.id] || 0),
          agg.totalUnits,
        ]);
      });

      aoa.push([
        'TOTAL',
        `${hubAggregationRows.length} Hubs`,
        '',
        filteredRows.length,
        ...currentCols.map((c) => columnTotals[c.id] || 0),
        grandTotalUnits,
      ]);

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 12 },
        { wch: 24 },
        { wch: 16 },
        ...currentCols.map(() => ({ wch: 22 })),
        { wch: 14 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Aggregation Item Breakdown');
      XLSX.writeFile(wb, `EPSS_Item_Aggregation_By_Hub_${dateStr}.xlsx`);
      setUploadFeedback({
        message: `Exported Aggregation Item Breakdown (${hubAggregationRows.length} hubs) to Excel.`,
        type: 'success',
      });
    } else {
      const exportData = hubAggregationRows.map((agg, idx) => {
        const entry: Record<string, any> = {
          'S/N': idx + 1,
          HUB: agg.hubCode,
          'Hub Region / Area': agg.regionLabel,
          'Facilities Count': agg.facilitiesCount,
        };
        currentCols.forEach((col) => {
          entry[col.name] = agg.quantities[col.id] || 0;
        });
        entry['Total Units'] = agg.totalUnits;
        return entry;
      });
      downloadCSV(`EPSS_Item_Aggregation_By_Hub_${dateStr}.csv`, exportData);
      setUploadFeedback({
        message: `Exported Aggregation Item Breakdown (${hubAggregationRows.length} hubs) to CSV.`,
        type: 'success',
      });
    }
  };

  const handleDownloadHubDirectory = () => {
    if (filteredRows.length === 0) {
      setUploadFeedback({ message: 'No facility rows available to export.', type: 'error' });
      return;
    }
    const dateStr = new Date().toISOString().split('T')[0];
    const rows = filteredRows.map((r, idx) => {
      const hubCode = r.hub || '';
      const hubInfo = hubCode ? EPSS_HUBS_REGISTRY.find((h) => h.code === hubCode) : undefined;
      const totalUnits = currentCols.reduce((sum, c) => sum + (Number(r.quantities[c.id]) || 0), 0);
      return {
        'S/N': idx + 1,
        Region: r.region || '',
        Zone: r.zone || '',
        Woreda: r.woreda || '',
        'Health Facility Name': r.healthFacility || r.customerDescription || '',
        Package: r.packages || '',
        'Delivering HUB': hubCode || 'Unmapped',
        'Hub Location': hubInfo?.address || hubInfo?.region || r.region || '',
        'Total Units': totalUnits,
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 16 },
      { wch: 16 },
      { wch: 14 },
      { wch: 40 },
      { wch: 14 },
      { wch: 14 },
      { wch: 24 },
      { wch: 14 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'HF to Hub Directory');
    XLSX.writeFile(wb, `EPSS_HF_to_Hub_Directory_${dateStr}.xlsx`);
    setUploadFeedback({
      message: `Exported HF to Hub Directory (${rows.length} facilities) to Excel.`,
      type: 'success',
    });
  };

  const handleDownloadHfTemplate = () => {
    const sampleHfs = (hfListItems || []).slice(0, 15);
    const header1 = [
      'Region',
      'Zone',
      'Woreda',
      'Name of health facility',
      'List of Packages',
      'Anesthesia Machine',
      'Patient Monitor',
      'Oxygen Concentrator',
    ];
    const header2 = ['', '', '', '', '', '403-XRRD-0101', '401-MON-0102', '401-OXY-0101'];
    const dataRows =
      sampleHfs.length > 0
        ? sampleHfs.map((hf) => [
            hf.region || '',
            hf.zoneDescription || hf.zoneCode || '',
            hf.woredaDescription || hf.woreda || '',
            hf.customerDescription || hf.customer || '',
            '',
            0,
            0,
            0,
          ])
        : [['Oromia', 'East Shewa', 'Adama', 'Adama General Hospital', 'OR', 1, 2, 3]];

    const ws = XLSX.utils.aoa_to_sheet([header1, header2, ...dataRows]);
    ws['!cols'] = [
      { wch: 16 },
      { wch: 16 },
      { wch: 14 },
      { wch: 40 },
      { wch: 16 },
      { wch: 22 },
      { wch: 22 },
      { wch: 22 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Breakdown Template');
    XLSX.writeFile(
      wb,
      `EPSS_Mapping_Breakdown_Template_${new Date().toISOString().split('T')[0]}.xlsx`
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-slate-900 rounded-2xl p-5 text-white border border-slate-800 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-slate-800 rounded-xl border border-slate-700 text-cyan-400 shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                Mapping Breakdown System
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Standalone breakdown upload &amp; Hub mapping using HF Master List ({hfListItems.length.toLocaleString()} facilities)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleClearAllData}
              disabled={isAnalyzing || currentRows.length === 0}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              title="Clear all uploaded rows and mappings"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span>All Clear</span>
            </button>

            <button
              type="button"
              onClick={() => setIsUploadModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Option</span>
            </button>

            <button
              type="button"
              onClick={handleMapWithHubs}
              disabled={isAnalyzing || currentRows.length === 0}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                isHubMapped
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white'
              }`}
            >
              {isAnalyzing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <MapIcon className="w-3.5 h-3.5" />
              )}
              <span>{isHubMapped ? 'Re-Map HF to HUB' : 'Map HF to HUB'}</span>
            </button>

            <div className="relative">
              <button
                type="button"
                disabled={currentRows.length === 0}
                onClick={() => setIsDownloadDropdownOpen((prev) => !prev)}
                className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    isDownloadDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isDownloadDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsDownloadDropdownOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 z-50 text-slate-900">
                    <button
                      type="button"
                      onClick={() => {
                        handleDownloadFacilityMatrix('xlsx');
                        setIsDownloadDropdownOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 text-left text-xs font-semibold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-slate-600 shrink-0" />
                      <div>
                        <div>Facility Breakdown Matrix (.xlsx)</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          All facilities, Hub column &amp; item totals
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleDownloadAggregationByHub('xlsx');
                        setIsDownloadDropdownOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 text-left text-xs font-semibold cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-slate-600 shrink-0" />
                      <div>
                        <div>Aggregation Item Breakdown (.xlsx)</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          Summed quantities grouped by Hub
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleDownloadHubDirectory();
                        setIsDownloadDropdownOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 text-left text-xs font-semibold cursor-pointer"
                    >
                      <MapIcon className="w-4 h-4 text-slate-600 shrink-0" />
                      <div>
                        <div>HF to Hub Directory (.xlsx)</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          Facility list with matched delivering Hub
                        </div>
                      </div>
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      onClick={() => {
                        handleDownloadFacilityMatrix('csv');
                        setIsDownloadDropdownOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 text-left text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Facility Breakdown (.csv)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleDownloadAggregationByHub('csv');
                        setIsDownloadDropdownOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 text-left text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Aggregation Item Breakdown (.csv)</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {uploadFeedback && (
          <div
            className={`mt-3.5 px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-xs font-medium border ${
              uploadFeedback.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-100'
                : uploadFeedback.type === 'info'
                ? 'bg-slate-800 border-slate-700 text-slate-100'
                : 'bg-rose-950/60 border-rose-700/70 text-rose-100'
            }`}
          >
            <div className="flex items-center gap-2">
              {uploadFeedback.type === 'success' ? (
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-slate-300 shrink-0" />
              )}
              <span>{uploadFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setUploadFeedback(null)}
              className="p-1 hover:bg-white/10 rounded cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Empty State or Smart Table Workspace */}
      {currentRows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900">No Breakdown Data Loaded</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Upload an Excel (.xlsx) or CSV spreadsheet with facility allocations. Facility names are matched automatically to the nearest Health Facility in your HF Master List (ignoring case sensitivity and spaces) to assign delivering Hubs and build the Item Aggregation Breakdown.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setIsUploadModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Breakdown File</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadHfTemplate}
              className="px-4 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template (.xlsx)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          {/* Smart Table Controls Bar */}
          <div className="p-3.5 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white">
            {/* Segmented View Tabs: Facility Breakdown vs Aggregation Item Breakdown */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
              <button
                type="button"
                onClick={() => setActiveTab('facility')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'facility'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Facility Breakdown ({filteredRows.length.toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('aggregation')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'aggregation'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Aggregation Item Breakdown ({hubAggregationRows.length.toLocaleString()} Hubs)
              </button>
            </div>

            {/* Filters & Summary Metadata */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search facility, region, hub..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-500"
                />
              </div>

              <select
                value={selectedRegionFilter}
                onChange={(e) => setSelectedRegionFilter(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium cursor-pointer focus:outline-none focus:border-slate-500"
                aria-label="Filter by region"
              >
                <option value="all">All Regions ({uniqueRegions.length})</option>
                {uniqueRegions.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>

              <select
                value={selectedHubFilter}
                onChange={(e) => setSelectedHubFilter(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium cursor-pointer focus:outline-none focus:border-slate-500"
                aria-label="Filter by Hub"
              >
                <option value="all">All Hubs ({uniqueHubs.length})</option>
                <option value="__unmapped__">Unmapped Only</option>
                {uniqueHubs.map((hub) => (
                  <option key={hub} value={hub}>
                    {hub}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() =>
                  activeTab === 'aggregation'
                    ? handleDownloadAggregationByHub('xlsx')
                    : handleDownloadFacilityMatrix('xlsx')
                }
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>
                  {activeTab === 'aggregation' ? 'Export Aggregation (.xlsx)' : 'Export Excel (.xlsx)'}
                </span>
              </button>
            </div>
          </div>

          {/* Unboxed Typographic Metadata Strip (Clean, Zero Pills) */}
          <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
              <span>
                <strong className="text-slate-900 font-sans">
                  {filteredRows.length.toLocaleString()}
                </strong>{' '}
                Facilities
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-slate-900 font-sans">
                  {mappedFacilitiesCount.toLocaleString()}/{currentRows.length.toLocaleString()}
                </strong>{' '}
                Hub Mapped
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-slate-900 font-sans">
                  {currentCols.length}
                </strong>{' '}
                Items
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-slate-900 font-sans">
                  {formatNumber(grandTotalUnits)}
                </strong>{' '}
                Total Units
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
              {isHubMapped && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
              <span>
                {isHubMapped
                  ? 'Non-editable mapped view · Matched from HF Master List'
                  : 'Non-editable preview · Click "Map HF to HUB" to finalize Hub mapping'}
              </span>
            </div>
          </div>

          {/* VIEW 1: Clean Non-Editable Color-Free Smart Facility Breakdown Table */}
          {activeTab === 'facility' ? (
            <>
              <div className="overflow-x-auto max-h-[68vh]">
                <table className="w-full text-left text-xs border-collapse bg-white">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr className="text-slate-700 font-semibold">
                      <th className="py-2.5 px-3 border-r border-slate-200 text-center w-12">
                        S/N
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[115px]">
                        Region
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[120px]">
                        Zone
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[100px]">
                        Woreda
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[240px]">
                        Name of Health Facility
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[110px] text-center">
                        Packages
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[90px] text-center">
                        HUB
                      </th>
                      {currentCols.map((col) => (
                        <th
                          key={col.id}
                          className="py-2 px-3 border-r border-slate-200 min-w-[155px] text-right font-semibold leading-snug align-bottom"
                          title={col.name}
                        >
                          <div className="line-clamp-2">{col.name}</div>
                        </th>
                      ))}
                      <th className="py-2.5 px-3 min-w-[90px] text-right font-bold text-slate-900">
                        Total
                      </th>
                    </tr>

                    {currentCols.some((c) => Boolean(c.code)) && (
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-mono text-slate-500">
                        <th className="py-1 px-3 border-r border-slate-200 font-normal" />
                        <th className="py-1 px-3 border-r border-slate-200 font-normal" />
                        <th className="py-1 px-3 border-r border-slate-200 font-normal" />
                        <th className="py-1 px-3 border-r border-slate-200 font-normal" />
                        <th className="py-1 px-3 border-r border-slate-200 font-normal text-left">
                          Matched via HF Master List
                        </th>
                        <th className="py-1 px-3 border-r border-slate-200 font-normal" />
                        <th className="py-1 px-3 border-r border-slate-200 font-normal text-center">
                          Plant
                        </th>
                        {currentCols.map((col) => (
                          <th
                            key={`code-${col.id}`}
                            className="py-1 px-3 border-r border-slate-200 text-right font-normal text-slate-500"
                          >
                            {col.code || '—'}
                          </th>
                        ))}
                        <th className="py-1 px-3 text-right font-normal text-slate-500">Units</th>
                      </tr>
                    )}
                  </thead>

                  <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
                    {pagedRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={currentCols.length + 8}
                          className="py-10 text-center text-slate-500"
                        >
                          No facility rows match the current filter.
                        </td>
                      </tr>
                    ) : (
                      pagedRows.map((row, idx) => {
                        const rowNum =
                          pageSize > 0 ? (currentPage - 1) * pageSize + idx + 1 : idx + 1;
                        const rowTotal = currentCols.reduce(
                          (s, c) => s + (Number(row.quantities[c.id]) || 0),
                          0
                        );
                        const originalUploaded = (row.customerDescription || '').trim();
                        const hasCanonicalRename =
                          originalUploaded &&
                          toCompact(originalUploaded) !== toCompact(row.healthFacility);

                        return (
                          <tr
                            key={row.id}
                            className="hover:bg-slate-50 transition-colors"
                          >
                            <td className="py-2 px-3 border-r border-slate-200 text-center font-mono tabular-nums text-slate-500">
                              {rowNum}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-slate-800">
                              {row.region || '—'}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-slate-700">
                              {row.zone || '—'}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-slate-700">
                              {row.woreda || '—'}
                            </td>
                            <td
                              className="py-2 px-3 border-r border-slate-200 font-medium text-slate-900"
                              title={
                                hasCanonicalRename
                                  ? `Uploaded as: ${originalUploaded}`
                                  : row.healthFacility
                              }
                            >
                              {row.healthFacility || originalUploaded || '—'}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-center font-mono text-slate-600">
                              {row.packages || '—'}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-semibold text-slate-900">
                              {row.hub || '—'}
                            </td>
                            {currentCols.map((col) => {
                              const qty = Number(row.quantities[col.id]) || 0;
                              return (
                                <td
                                  key={`${row.id}-${col.id}`}
                                  className={`py-2 px-3 border-r border-slate-200 text-right font-mono tabular-nums ${
                                    qty > 0 ? 'font-semibold text-slate-900' : 'text-slate-300'
                                  }`}
                                >
                                  {qty > 0 ? formatNumber(qty) : '–'}
                                </td>
                              );
                            })}
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {formatNumber(rowTotal)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                  <tfoot className="sticky bottom-0 z-10 bg-slate-50 border-t-2 border-slate-300 text-slate-900 font-semibold">
                    <tr>
                      <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono">
                        Σ
                      </td>
                      <td
                        colSpan={4}
                        className="py-2.5 px-3 border-r border-slate-200 font-bold text-slate-900"
                      >
                        Total ({filteredRows.length.toLocaleString()} Facilities)
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-200 text-center text-slate-400">
                        —
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono text-slate-700">
                        {uniqueHubs.length} Hubs
                      </td>
                      {currentCols.map((col) => (
                        <td
                          key={`tot-${col.id}`}
                          className="py-2.5 px-3 border-r border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900"
                        >
                          {formatNumber(columnTotals[col.id] || 0)}
                        </td>
                      ))}
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatNumber(grandTotalUnits)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Clean Pagination Footer */}
              {filteredRows.length > 0 && (
                <div className="px-4 py-2.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <span>Rows per page:</span>
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value))}
                      className="border border-slate-300 rounded-md px-2 py-1 text-xs bg-white text-slate-800 cursor-pointer"
                    >
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                      <option value={250}>250</option>
                      <option value={0}>All</option>
                    </select>
                  </div>

                  {pageSize > 0 && (
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span>
                        Page {currentPage} of {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={currentPage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={currentPage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        aria-label="Next page"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* VIEW 2: Clean Non-Editable Color-Free Smart Aggregation Item Breakdown Table */
            <div className="overflow-x-auto max-h-[68vh]">
              <table className="w-full text-left text-xs border-collapse bg-white">
                <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                  <tr className="text-slate-700 font-semibold">
                    <th className="py-2.5 px-3 border-r border-slate-200 text-center w-12">S/N</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 min-w-[95px]">HUB</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 min-w-[180px]">
                      Hub Region / Area
                    </th>
                    <th className="py-2.5 px-3 border-r border-slate-200 min-w-[100px] text-right">
                      Facilities
                    </th>
                    {currentCols.map((col) => (
                      <th
                        key={`agg-h-${col.id}`}
                        className="py-2 px-3 border-r border-slate-200 min-w-[155px] text-right font-semibold leading-snug align-bottom"
                        title={col.name}
                      >
                        <div className="line-clamp-2">{col.name}</div>
                      </th>
                    ))}
                    <th className="py-2.5 px-3 min-w-[105px] text-right font-bold text-slate-900">
                      Total Units
                    </th>
                  </tr>

                  {currentCols.some((c) => Boolean(c.code)) && (
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-mono text-slate-500">
                      <th className="py-1 px-3 border-r border-slate-200 font-normal" />
                      <th className="py-1 px-3 border-r border-slate-200 font-normal">Plant</th>
                      <th className="py-1 px-3 border-r border-slate-200 font-normal">Location</th>
                      <th className="py-1 px-3 border-r border-slate-200 font-normal text-right">
                        Count
                      </th>
                      {currentCols.map((col) => (
                        <th
                          key={`agg-c-${col.id}`}
                          className="py-1 px-3 border-r border-slate-200 text-right font-normal text-slate-500"
                        >
                          {col.code || '—'}
                        </th>
                      ))}
                      <th className="py-1 px-3 text-right font-normal text-slate-500">Sum</th>
                    </tr>
                  )}
                </thead>

                <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
                  {hubAggregationRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={currentCols.length + 5}
                        className="py-10 text-center text-slate-500"
                      >
                        No aggregated Hub rows match the current filter.
                      </td>
                    </tr>
                  ) : (
                    hubAggregationRows.map((agg, idx) => (
                      <tr key={agg.hubCode} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 font-mono font-semibold text-slate-900">
                          {agg.hubCode}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 text-slate-700">
                          {agg.regionLabel}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-800">
                          {formatNumber(agg.facilitiesCount)}
                        </td>
                        {currentCols.map((col) => {
                          const qty = agg.quantities[col.id] || 0;
                          return (
                            <td
                              key={`${agg.hubCode}-${col.id}`}
                              className={`py-2 px-3 border-r border-slate-200 text-right font-mono tabular-nums ${
                                qty > 0 ? 'font-semibold text-slate-900' : 'text-slate-300'
                              }`}
                            >
                              {qty > 0 ? formatNumber(qty) : '–'}
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                          {formatNumber(agg.totalUnits)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>

                <tfoot className="sticky bottom-0 z-10 bg-slate-50 border-t-2 border-slate-300 text-slate-900 font-semibold">
                  <tr>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono">
                      Σ
                    </td>
                    <td
                      colSpan={2}
                      className="py-2.5 px-3 border-r border-slate-200 font-bold text-slate-900"
                    >
                      Grand Total ({hubAggregationRows.length} Hubs)
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatNumber(filteredRows.length)}
                    </td>
                    {currentCols.map((col) => (
                      <td
                        key={`agg-tot-${col.id}`}
                        className="py-2.5 px-3 border-r border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900"
                      >
                        {formatNumber(columnTotals[col.id] || 0)}
                      </td>
                    ))}
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatNumber(grandTotalUnits)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Upload Matrix Modal for Mapping Breakdown System */}
      {isUploadModalOpen && (
        <MappingBreakdownUploadModal
          isOpen={isUploadModalOpen}
          onClose={() => setIsUploadModalOpen(false)}
          hfMasterData={hfListItems}
          onUploadMatrixData={(uploadedMatrix, mode) => {
            let finalMatrix = uploadedMatrix;
            if (mode === 'append' && matrixData && matrixData.rows.length > 0) {
              finalMatrix = {
                ...matrixData,
                rows: [...matrixData.rows, ...uploadedMatrix.rows],
              };
            }
            const hasAnyHub = finalMatrix.rows.some((r) => Boolean(r.hub && r.hub.trim()));
            persistMatrix(finalMatrix, hasAnyHub);

            const matchedOnUpload = finalMatrix.rows.filter((r) =>
              Boolean(r.hub && r.hub.trim())
            ).length;
            setUploadFeedback({
              message: `Uploaded ${finalMatrix.rows.length.toLocaleString()} facilities (${matchedOnUpload.toLocaleString()} auto-matched to Hubs from HF Master List) across ${finalMatrix.columns.length} item columns.`,
              type: 'success',
            });
          }}
        />
      )}
    </div>
  );
};
