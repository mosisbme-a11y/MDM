import {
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
import { EPSS_HUBS_REGISTRY } from '../data/epssHubs';
import { normalizeDspStatus } from './dspStatusDefinitions';

export type AccessScopeType = 'national' | 'hub' | 'region';

export interface UserAccessScope {
  isNational: boolean;
  scopeType: AccessScopeType;
  assignedLabel: string;
  roleLabel: string;
  plantCodes: string[];
  plantKeywords: string[];
  regions: string[];
  canManageUsers: boolean;
  isAdmin: boolean;
}

export const ETHIOPIAN_REGIONS = [
  'Addis Ababa',
  'Afar',
  'Amhara',
  'Benishangul-Gumuz',
  'Central Ethiopia',
  'Dire Dawa',
  'Gambella',
  'Harari',
  'Oromia',
  'Sidama',
  'Somali',
  'South Ethiopia',
  'South West Ethiopia',
  'Tigray'
] as const;

export const ACCESS_ROLE_PRESETS = [
  {
    id: 'admin',
    label: 'System Admin (National)',
    roleValue: 'System Admin',
    defaultIsAdmin: true,
    defaultHub: 'All Hubs & Warehouses (National)',
    description: 'Full national visibility, user access management, and central data controls'
  },
  {
    id: 'moh',
    label: 'MOH Program Officer (National)',
    roleValue: 'MOH Program Officer',
    defaultIsAdmin: false,
    defaultHub: 'All Hubs & Warehouses (National)',
    description: 'National MOH program oversight, DSP approvals, and briefing exports'
  },
  {
    id: 'hub',
    label: 'EPSS Branch Hub Manager',
    roleValue: 'EPSS Branch Hub Manager',
    defaultIsAdmin: false,
    defaultHub: 'Hawassa Hub (Sidama)',
    description: 'Scoped automatically to assigned EPSS branch hub stock, receiving, and dispatches'
  },
  {
    id: 'rhb',
    label: 'RHB Biomedical Officer',
    roleValue: 'RHB Biomedical Officer',
    defaultIsAdmin: false,
    defaultHub: 'Region: Oromia',
    description: 'Scoped automatically to assigned Regional Health Bureau facilities, coverage, and DSP tasks'
  },
  {
    id: 'viewer',
    label: 'Viewer / Auditor',
    roleValue: 'Viewer',
    defaultIsAdmin: false,
    defaultHub: 'All Hubs & Warehouses (National)',
    description: 'Read-only analytical access based on assigned hub or national scope'
  }
] as const;

// Maps canonical EPSS branch codes + legacy aliases (AddStockDeviceModal / SAP extracts)
const HUB_CODE_ALIASES: Record<string, string[]> = {
  AA01: ['AA01'],
  AA02: ['AA02'],
  AD01: ['AD01'],
  AR01: ['AR01'],
  AS01: ['AS01'],
  BD01: ['BD01'],
  DE01: ['DE01', 'DS01'],
  DI01: ['DI01', 'DD01'],
  GA01: ['GA01', 'GB01'],
  GO01: ['GO01', 'GD01'],
  HA01: ['HA01', 'HW01'],
  JI01: ['JI01', 'JM01'],
  JJ01: ['JJ01', 'JG01'],
  KD01: ['KD01', 'KB01'],
  MK01: ['MK01'],
  NB01: ['NB01', 'NG01'],
  NK01: ['NK01'],
  SE01: ['SE01', 'SM01'],
  SH01: ['SH01', 'SH02'],
  HO01: ['HO01']
};

interface HubDefinition {
  label: string;
  plantCodes: string[];
  keywords: string[];
  regions: string[];
}

const HUB_DEFINITIONS: HubDefinition[] = [
  {
    label: 'Addis Ababa Central Warehouse',
    plantCodes: ['AA01', 'AA02', 'HO01'],
    keywords: ['addis ababa', 'central warehouse', 'head office', 'aa01', 'aa02', 'ho01'],
    regions: ['Addis Ababa']
  },
  {
    label: 'Hawassa Hub (Sidama)',
    plantCodes: ['HA01', 'HW01'],
    keywords: ['hawassa', 'sidama', 'ha01', 'hw01'],
    regions: ['Sidama']
  },
  {
    label: 'Jimma Hub (Oromia)',
    plantCodes: ['JI01', 'JM01'],
    keywords: ['jimma', 'ji01', 'jm01'],
    regions: ['Oromia']
  },
  {
    label: 'Bahir Dar Hub (Amhara)',
    plantCodes: ['BD01'],
    keywords: ['bahir dar', 'bd01'],
    regions: ['Amhara']
  },
  {
    label: 'Mekelle Hub (Tigray)',
    plantCodes: ['MK01'],
    keywords: ['mekelle', 'mk01'],
    regions: ['Tigray']
  },
  {
    label: 'Dire Dawa Hub (Eastern)',
    plantCodes: ['DI01', 'DD01'],
    keywords: ['dire dawa', 'eastern', 'di01', 'dd01'],
    regions: ['Dire Dawa', 'Harari']
  },
  {
    label: 'Adama Hub (Oromia)',
    plantCodes: ['AD01'],
    keywords: ['adama', 'ad01'],
    regions: ['Oromia']
  },
  {
    label: 'Gondar Hub (Amhara)',
    plantCodes: ['GO01', 'GD01'],
    keywords: ['gondar', 'go01', 'gd01'],
    regions: ['Amhara']
  },
  {
    label: 'Dessie Hub (Amhara)',
    plantCodes: ['DE01', 'DS01'],
    keywords: ['dessie', 'de01', 'ds01'],
    regions: ['Amhara']
  },
  {
    label: 'Jigjiga Hub (Somali)',
    plantCodes: ['JJ01', 'JG01'],
    keywords: ['jigjiga', 'jijiga', 'jj01', 'jg01'],
    regions: ['Somali']
  },
  {
    label: 'Gambella Hub (Gambella)',
    plantCodes: ['GA01', 'GB01'],
    keywords: ['gambella', 'ga01', 'gb01'],
    regions: ['Gambella']
  },
  {
    label: 'Asosa Hub (Benishangul-Gumuz)',
    plantCodes: ['AS01'],
    keywords: ['asosa', 'assosa', 'benishangul', 'as01'],
    regions: ['Benishangul-Gumuz']
  },
  {
    label: 'Arba Minch Hub (South Ethiopia)',
    plantCodes: ['AR01'],
    keywords: ['arba minch', 'ar01'],
    regions: ['South Ethiopia', 'SNNPR']
  },
  {
    label: 'Kebri-Dehar Hub (Somali)',
    plantCodes: ['KD01', 'KB01'],
    keywords: ['kebri', 'kd01', 'kb01'],
    regions: ['Somali']
  },
  {
    label: 'Negele Hub (Oromia)',
    plantCodes: ['NB01', 'NG01'],
    keywords: ['negele', 'nb01', 'ng01'],
    regions: ['Oromia']
  },
  {
    label: 'Nekemte Hub (Oromia)',
    plantCodes: ['NK01'],
    keywords: ['nekemte', 'nk01'],
    regions: ['Oromia']
  },
  {
    label: 'Semera Hub (Afar)',
    plantCodes: ['SE01', 'SM01'],
    keywords: ['semera', 'afar', 'se01', 'sm01'],
    regions: ['Afar']
  },
  {
    label: 'Shire Hub (Tigray)',
    plantCodes: ['SH01', 'SH02'],
    keywords: ['shire', 'sh01', 'sh02'],
    regions: ['Tigray']
  }
];

export const ASSIGNABLE_HUB_LABELS = HUB_DEFINITIONS.map(h => h.label);
export const ASSIGNABLE_REGION_LABELS = ETHIOPIAN_REGIONS.map(r => `Region: ${r}`);

function normalizeText(value?: string | null): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getRegionAliases(region: string): string[] {
  const n = normalizeText(region);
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
  if (n.includes('south west')) {
    aliases.add('south west ethiopia');
    aliases.add('southwest ethiopia');
    aliases.add('swepr');
  }
  if (n.includes('central ethiopia')) {
    aliases.add('central ethiopia');
  }
  if (n.includes('somali')) {
    aliases.add('somali');
    aliases.add('jijiga');
    aliases.add('jigjiga');
  }
  return Array.from(aliases);
}

function getRegionalPlantCodes(region: string): { codes: string[]; keywords: string[] } {
  const aliases = getRegionAliases(region);
  const codes = new Set<string>();
  const keywords = new Set<string>();

  EPSS_HUBS_REGISTRY.forEach(hub => {
    if (hub.code === 'HO01') return;
    const hubRegion = normalizeText(hub.region);
    if (aliases.some(a => hubRegion.includes(a) || a.includes(hubRegion))) {
      (HUB_CODE_ALIASES[hub.code] || [hub.code]).forEach(c => codes.add(c));
      if (hub.address) keywords.add(normalizeText(hub.address));
      keywords.add(normalizeText(hub.code));
    }
  });

  // Also check HUB_DEFINITIONS in case of Dire Dawa / Harari / Sidama
  HUB_DEFINITIONS.forEach(def => {
    if (def.plantCodes.includes('HO01')) return;
    if (def.regions.some(r => aliases.some(a => normalizeText(r).includes(a) || a.includes(normalizeText(r))))) {
      def.plantCodes.forEach(c => codes.add(c));
      def.keywords.forEach(k => keywords.add(k));
    }
  });

  return {
    codes: Array.from(codes),
    keywords: Array.from(keywords)
  };
}

export function resolveUserAccessScope(user: AuthUser | null | undefined): UserAccessScope {
  if (!user) {
    return {
      isNational: true,
      scopeType: 'national',
      assignedLabel: 'All Hubs & Warehouses (National)',
      roleLabel: 'Guest',
      plantCodes: [],
      plantKeywords: [],
      regions: [],
      canManageUsers: false,
      isAdmin: false
    };
  }

  const roleStr = String(user.role || 'Viewer').trim();
  const roleLower = roleStr.toLowerCase();
  const isAdmin = Boolean(
    user.isAdmin ||
      roleLower === 'admin' ||
      roleLower.includes('system admin') ||
      roleLower.includes('administrator')
  );

  const rawHub = String(user.hub || '').trim();
  const hubNorm = normalizeText(rawHub);

  // Admins or explicit National assignments get full national visibility
  if (
    isAdmin ||
    !rawHub ||
    hubNorm.includes('all hubs') ||
    hubNorm.includes('national')
  ) {
    return {
      isNational: true,
      scopeType: 'national',
      assignedLabel: rawHub || 'All Hubs & Warehouses (National)',
      roleLabel: roleStr,
      plantCodes: [],
      plantKeywords: [],
      regions: [],
      canManageUsers: isAdmin,
      isAdmin
    };
  }

  // 1. Explicit "Region: <Name>" or "RHB: <Name>" or matching Ethiopian Region name directly
  const strippedRegion = rawHub.replace(/^(region|rhb)\s*[:\-]\s*/i, '').trim();
  const isExplicitRegionPrefix = /^(region|rhb)\s*[:\-]/i.test(rawHub);
  const matchedRegion = ETHIOPIAN_REGIONS.find(r => {
    const rNorm = normalizeText(r);
    const sNorm = normalizeText(strippedRegion);
    return sNorm === rNorm || (isExplicitRegionPrefix && (sNorm.includes(rNorm) || rNorm.includes(sNorm)));
  });

  if (matchedRegion && (isExplicitRegionPrefix || !hubNorm.includes('hub') && !hubNorm.includes('warehouse'))) {
    const regionalPlants = getRegionalPlantCodes(matchedRegion);
    return {
      isNational: false,
      scopeType: 'region',
      assignedLabel: `${matchedRegion} RHB`,
      roleLabel: roleStr,
      plantCodes: regionalPlants.codes,
      plantKeywords: regionalPlants.keywords,
      regions: [matchedRegion],
      canManageUsers: false,
      isAdmin: false
    };
  }

  // 2. Match against known EPSS Hubs
  const matchedHub = HUB_DEFINITIONS.find(def => {
    const defNorm = normalizeText(def.label);
    if (defNorm === hubNorm) return true;
    return def.keywords.some(kw => hubNorm.includes(kw));
  });

  if (matchedHub) {
    const isRhbRole = /\brhb\b|regional health bureau/i.test(roleLower);
    if (isRhbRole) {
      // RHB officer assigned via a regional hub label gets the whole region's hubs & facilities
      const primaryRegion = matchedHub.regions[0];
      const regionalPlants = getRegionalPlantCodes(primaryRegion);
      return {
        isNational: false,
        scopeType: 'region',
        assignedLabel: `${primaryRegion} RHB`,
        roleLabel: roleStr,
        plantCodes: Array.from(new Set([...matchedHub.plantCodes, ...regionalPlants.codes])),
        plantKeywords: Array.from(new Set([...matchedHub.keywords, ...regionalPlants.keywords])),
        regions: matchedHub.regions,
        canManageUsers: false,
        isAdmin: false
      };
    }

    return {
      isNational: false,
      scopeType: 'hub',
      assignedLabel: matchedHub.label,
      roleLabel: roleStr,
      plantCodes: matchedHub.plantCodes,
      plantKeywords: matchedHub.keywords,
      regions: matchedHub.regions,
      canManageUsers: false,
      isAdmin: false
    };
  }

  // 3. Fallback: match against EPSS_HUBS_REGISTRY directly by code/address
  const registryHub = EPSS_HUBS_REGISTRY.find(h => {
    const codeLower = h.code.toLowerCase();
    const addrLower = normalizeText(h.address || '');
    return hubNorm.includes(codeLower) || (addrLower && hubNorm.includes(addrLower));
  });

  if (registryHub) {
    return {
      isNational: false,
      scopeType: 'hub',
      assignedLabel: `${registryHub.address || registryHub.name} Hub (${registryHub.code})`,
      roleLabel: roleStr,
      plantCodes: HUB_CODE_ALIASES[registryHub.code] || [registryHub.code],
      plantKeywords: [normalizeText(registryHub.address || registryHub.name), registryHub.code.toLowerCase()],
      regions: [registryHub.region],
      canManageUsers: false,
      isAdmin: false
    };
  }

  // 4. Fallback: generic region/keyword match from rawHub text
  const fallbackRegion = ETHIOPIAN_REGIONS.find(r => hubNorm.includes(normalizeText(r)));
  if (fallbackRegion) {
    const regionalPlants = getRegionalPlantCodes(fallbackRegion);
    return {
      isNational: false,
      scopeType: 'region',
      assignedLabel: `${fallbackRegion} RHB`,
      roleLabel: roleStr,
      plantCodes: regionalPlants.codes,
      plantKeywords: regionalPlants.keywords,
      regions: [fallbackRegion],
      canManageUsers: false,
      isAdmin: false
    };
  }

  return {
    isNational: false,
    scopeType: 'hub',
    assignedLabel: rawHub,
    roleLabel: roleStr,
    plantCodes: [rawHub.toUpperCase()],
    plantKeywords: [hubNorm],
    regions: [],
    canManageUsers: false,
    isAdmin: false
  };
}

function matchesPlantCodeOrKeyword(value: string | undefined | null, scope: UserAccessScope): boolean {
  if (!value) return false;
  const upper = String(value).trim().toUpperCase();
  const norm = normalizeText(value);
  if (scope.plantCodes.some(code => upper === code || upper.startsWith(code) || upper.includes(code))) {
    return true;
  }
  if (scope.plantKeywords.some(kw => kw.length >= 3 && norm.includes(kw))) {
    return true;
  }
  return false;
}

function matchesRegionText(value: string | undefined | null, scope: UserAccessScope): boolean {
  if (!value || scope.regions.length === 0) return false;
  const norm = normalizeText(value);
  return scope.regions.some(region => {
    const aliases = getRegionAliases(region);
    return aliases.some(a => norm === a || norm.includes(a) || a.includes(norm));
  });
}

export function scopeItems(
  items: MedicalDeviceItem[],
  scope: UserAccessScope,
  hfListItems: HealthFacilityRecord[] = []
): MedicalDeviceItem[] {
  if (scope.isNational) return items;

  const regionalFacilities = new Set(
    scopeHealthFacilities(hfListItems, scope).map(hf => normalizeText(hf.customerDescription))
  );

  return items.filter(item => {
    if (matchesPlantCodeOrKeyword(item.plant, scope) || matchesPlantCodeOrKeyword(item.plantName, scope)) {
      return true;
    }
    const itemRegion = (item as any).region || item.additionalAttributes?.region || '';
    if (matchesRegionText(itemRegion, scope) || matchesRegionText(item.plantName, scope)) {
      return scope.scopeType === 'region' || !item.plant;
    }
    const resp = normalizeText(item.responsibleBody);
    if (regionalFacilities.size > 0 && resp && regionalFacilities.has(resp)) {
      return true;
    }
    return false;
  });
}

export function scopeMultipleStock(
  records: MultipleStockRecord[],
  scope: UserAccessScope
): MultipleStockRecord[] {
  if (scope.isNational) return records;
  return records.filter(rec => matchesPlantCodeOrKeyword(rec.plant, scope));
}

export function scopeReceiving(
  records: ReceivingDataRecord[],
  scope: UserAccessScope
): ReceivingDataRecord[] {
  if (scope.isNational) return records;
  return records.filter(rec => matchesPlantCodeOrKeyword(rec.plant, scope));
}

export function scopeDistribution(
  records: DistributionDataRecord[],
  scope: UserAccessScope
): DistributionDataRecord[] {
  if (scope.isNational) return records;
  return records.filter(rec => {
    if (scope.scopeType === 'region') {
      if (matchesRegionText(rec.regionDescr, scope)) return true;
      if (matchesPlantCodeOrKeyword(rec.plant, scope)) return true;
      return false;
    }
    // Hub scope: match delivering plant primarily, or region if plant is blank
    if (matchesPlantCodeOrKeyword(rec.plant, scope)) return true;
    if (!rec.plant && matchesRegionText(rec.regionDescr, scope)) return true;
    return false;
  });
}

export function scopeHealthFacilities(
  records: HealthFacilityRecord[],
  scope: UserAccessScope
): HealthFacilityRecord[] {
  if (scope.isNational) return records;
  return records.filter(hf => {
    if (scope.scopeType === 'region') {
      if (matchesRegionText(hf.region, scope)) return true;
      if (matchesPlantCodeOrKeyword(hf.deliveringPlant || hf.plant || hf.hub, scope)) return true;
      return false;
    }
    if (
      matchesPlantCodeOrKeyword(hf.deliveringPlant, scope) ||
      matchesPlantCodeOrKeyword(hf.plant, scope) ||
      matchesPlantCodeOrKeyword(hf.hub, scope) ||
      matchesPlantCodeOrKeyword(hf.deliveringPlantDescr, scope)
    ) {
      return true;
    }
    return !hf.deliveringPlant && !hf.plant && matchesRegionText(hf.region, scope);
  });
}

export function scopeDspRecords(
  records: DspWorkflowRecord[],
  scope: UserAccessScope
): DspWorkflowRecord[] {
  if (scope.isNational) return records;
  return records.filter(rec => {
    const regionMatch = (rec.targetedRegions || []).some(r => matchesRegionText(r, scope));
    const itemPlantMatch = (rec.itemsIncluded || []).some(
      it => matchesPlantCodeOrKeyword(it.plant, scope) || matchesPlantCodeOrKeyword(it.dspRequestTo, scope)
    );
    const orgMatch =
      matchesPlantCodeOrKeyword(rec.senderOrg, scope) ||
      matchesPlantCodeOrKeyword(rec.recipientOrg, scope) ||
      matchesRegionText(rec.senderOrg, scope) ||
      matchesRegionText(rec.recipientOrg, scope) ||
      matchesRegionText(rec.subject, scope) ||
      matchesPlantCodeOrKeyword(rec.subject, scope);

    if (scope.scopeType === 'region') {
      return regionMatch || itemPlantMatch || orgMatch;
    }
    return itemPlantMatch || orgMatch || (regionMatch && rec.stage === 'epss-to-branch');
  });
}

export function scopeNoBkdItems(
  items: NoBkdItem[],
  scope: UserAccessScope
): NoBkdItem[] {
  if (scope.isNational) return items;
  return items.filter(item => {
    if (matchesPlantCodeOrKeyword(item.plant, scope)) return true;
    if (matchesRegionText(item.wbsElement, scope) || matchesRegionText(item.remark, scope)) return true;
    return false;
  });
}

export function scopeInstallationRecords(
  records: InstallationWarrantyRecord[],
  scope: UserAccessScope
): InstallationWarrantyRecord[] {
  if (scope.isNational) return records;
  return records.filter(rec => {
    if (matchesRegionText(rec.region, scope)) return true;
    if (matchesPlantCodeOrKeyword(rec.healthFacilityName, scope)) return true;
    return false;
  });
}

export interface ScopePendingTaskSummary {
  pendingDspCount: number;
  pendingNoBkdCount: number;
  pendingInstallationCount: number;
  totalPendingTasks: number;
}

export function getScopePendingTaskSummary(
  dspRecords: DspWorkflowRecord[],
  noBkdItems: NoBkdItem[],
  installationRecords: InstallationWarrantyRecord[]
): ScopePendingTaskSummary {
  const pendingDspCount = (dspRecords || []).filter(r => {
    const s = normalizeDspStatus(r.status, r.subStage, r.stage);
    return (
      s !== 'Verified by MOH' &&
      s !== 'Sent to EPSS HO' &&
      s !== 'Received by EPSS HO' &&
      s !== 'Sent to Branch' &&
      s !== 'Received by Branch' &&
      s !== 'Completed' &&
      s !== 'Cancelled' &&
      s !== 'Superseded'
    );
  }).length;
  const pendingNoBkdCount = (noBkdItems || []).filter(
    i => (i.mohApprovalStatus || 'Pending') === 'Pending'
  ).length;
  const pendingInstallationCount = (installationRecords || []).filter(r => {
    const s = normalizeText(r.installationStatus || r.status);
    return s.includes('pending') || s.includes('not installed') || s.includes('site') || s.includes('commissioning');
  }).length;

  return {
    pendingDspCount,
    pendingNoBkdCount,
    pendingInstallationCount,
    totalPendingTasks: pendingDspCount + pendingNoBkdCount + pendingInstallationCount
  };
}
