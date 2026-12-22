import { HealthFacilityRecord } from '../types';

const INVALID_REGION_LABELS = new Set([
  '',
  '-',
  '--',
  '—',
  'n/a',
  'na',
  'none',
  'null',
  'undefined',
  'all',
  'all regions',
  'unassigned',
  'unspecified',
  'unspecified region',
  'unknown',
  'unknown region',
  'ethiopia',
  'federal',
  'national'
]);

export function normalizeRegionText(value?: string | null): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isValidFacilityRegionLabel(value?: string | null): boolean {
  const norm = normalizeRegionText(value);
  if (!norm) return false;
  return !INVALID_REGION_LABELS.has(norm);
}

function getRegionAliases(region: string): string[] {
  const n = normalizeRegionText(region);
  const aliases = new Set<string>([n]);
  if (n.includes('benishangul')) {
    aliases.add('benishangul gumuz');
    aliases.add('benishangul');
    aliases.add('bgr');
  }
  if (n.includes('south ethiopia') || n.includes('southern ethiopia') || n === 'snnpr' || n.includes('snnp')) {
    aliases.add('south ethiopia');
    aliases.add('southern ethiopia');
    aliases.add('snnpr');
  }
  if (n.includes('south west') || n.includes('southwest') || n === 'swepr') {
    aliases.add('south west ethiopia');
    aliases.add('southwest ethiopia');
    aliases.add('swepr');
  }
  if (n.includes('central ethiopia') || n === 'cepr') {
    aliases.add('central ethiopia');
    aliases.add('cepr');
  }
  if (n.includes('somali')) {
    aliases.add('somali');
    aliases.add('jijiga');
    aliases.add('jigjiga');
  }
  if (n.includes('oromia') || n.includes('oromiya')) {
    aliases.add('oromia');
    aliases.add('oromiya');
  }
  if (n.includes('harari') || n.includes('hareri')) {
    aliases.add('harari');
    aliases.add('hareri');
  }
  if (n.includes('gambela') || n.includes('gambella')) {
    aliases.add('gambela');
    aliases.add('gambella');
  }
  if (n.includes('addis ababa') || n.includes('addis abeba')) {
    aliases.add('addis ababa');
    aliases.add('addis abeba');
  }
  if (n.includes('dire dawa') || n.includes('diredawa')) {
    aliases.add('dire dawa');
    aliases.add('diredawa');
  }
  return Array.from(aliases);
}

export function regionNamesMatch(a?: string | null, b?: string | null): boolean {
  const na = normalizeRegionText(a);
  const nb = normalizeRegionText(b);
  if (!na || !nb) return false;
  if (!isValidFacilityRegionLabel(na) || !isValidFacilityRegionLabel(nb)) return false;
  if (na === nb) return true;

  const aliasesA = getRegionAliases(na);
  const aliasesB = getRegionAliases(nb);

  // Avoid matching "south ethiopia" against "south west ethiopia"
  const aIsSw = na.includes('south west') || na.includes('southwest') || na === 'swepr';
  const bIsSw = nb.includes('south west') || nb.includes('southwest') || nb === 'swepr';
  if (aIsSw !== bIsSw) return false;

  return aliasesA.some(aa =>
    aliasesB.some(
      ab =>
        aa === ab ||
        (aa.length >= 4 && ab.length >= 4 && (aa.includes(ab) || ab.includes(aa)))
    )
  );
}

/**
 * Extracts unique, canonical Region names strictly from the Health Facility Master List.
 * Deduplicates case-insensitively (picking the most common HF casing) and excludes placeholder/out-of-facility labels.
 */
export function extractHfRegions(hfListItems: HealthFacilityRecord[] = []): string[] {
  if (!Array.isArray(hfListItems) || hfListItems.length === 0) return [];

  const buckets = new Map<string, Map<string, number>>();

  hfListItems.forEach(hf => {
    const raw = String(hf?.region || '').trim();
    if (!isValidFacilityRegionLabel(raw)) return;
    const key = normalizeRegionText(raw);
    if (!buckets.has(key)) {
      buckets.set(key, new Map<string, number>());
    }
    const counts = buckets.get(key)!;
    counts.set(raw, (counts.get(raw) || 0) + 1);
  });

  const regions: string[] = [];
  buckets.forEach(counts => {
    let bestLabel = '';
    let bestCount = -1;
    counts.forEach((count, label) => {
      if (count > bestCount) {
        bestCount = count;
        bestLabel = label;
      }
    });
    if (bestLabel) regions.push(bestLabel);
  });

  return regions.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

/**
 * Resolves a raw region label to the matching canonical HF region name.
 * Returns '' if the label is invalid or does not belong to any region in hfRegions (out-of-facility).
 */
export function resolveHfRegionName(rawRegion: string | null | undefined, hfRegions: string[]): string {
  const raw = String(rawRegion || '').trim();
  if (!isValidFacilityRegionLabel(raw) || hfRegions.length === 0) return '';

  const exact = hfRegions.find(r => r.toLowerCase() === raw.toLowerCase());
  if (exact) return exact;

  const normMatch = hfRegions.find(r => normalizeRegionText(r) === normalizeRegionText(raw));
  if (normMatch) return normMatch;

  const aliasMatch = hfRegions.find(r => regionNamesMatch(raw, r));
  return aliasMatch || '';
}

/**
 * Returns unique canonical HF regions from an arbitrary region list, removing any out-of-facility region names.
 */
export function filterToHfRegions(regions: Array<string | null | undefined>, hfRegions: string[]): string[] {
  if (hfRegions.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  regions.forEach(raw => {
    const resolved = resolveHfRegionName(raw, hfRegions);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      result.push(resolved);
    }
  });
  return result.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}
