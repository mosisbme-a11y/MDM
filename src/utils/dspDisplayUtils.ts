import { DspWorkflowRecord } from '../types';
import { DspHierarchyTierId, getDspHierarchyInfo } from '../data/defaultDspWorkflows';

export interface DossierDisplayInfo {
  dspName: string;
  authorizedPerson: string;
  organization: string;
  role: string;
  status: 'Pending' | 'Approved' | 'Under Review' | 'Draft' | '';
  hierarchyTier: DspHierarchyTierId;
  hierarchyNumber: 1 | 2 | 3 | 4;
  hierarchyLabel: string;
  hierarchyShortLabel: string;
  subStep: string;
  subStepLabel: string;
  hierarchyBadgeText: string;
  hierarchyBadgeClasses: string;
}

/**
 * Standardizes DSP Workflow Records for the Institutional Table Format
 * with explicit DSP Management Hierarchy Tier & Sub-Step identification.
 */
export const getDossierDisplayInfo = (rec: DspWorkflowRecord, _idx: number = 0): DossierDisplayInfo => {
  // 1. Clean DSP Name (strictly from explicit dossier fields, zero fallbacks)
  let dspName = '';
  if (rec.dspName && rec.dspName.trim()) {
    dspName = rec.dspName.trim();
  } else if (rec.subject && rec.subject.trim()) {
    const match = rec.subject.match(/DSP\s*\[(.*?)\]/i);
    if (match && match[1]) {
      dspName = match[1].trim();
    } else {
      dspName = rec.subject
        .replace(/^DSP\s*:\s*/i, '')
        .replace(/\(.*?Units\)/i, '')
        .replace(/\(.*?Materials\)/i, '')
        .replace(/\(.*?Items\)/i, '')
        .trim();
    }
  }

  // 2. Clean Authorized Person (strictly from record fields, zero fallbacks)
  let authorizedPerson = '';
  if (rec.authorizedPerson && rec.authorizedPerson.trim()) {
    authorizedPerson = rec.authorizedPerson.trim();
  } else if (rec.signatory && rec.signatory.trim()) {
    authorizedPerson = rec.signatory.replace(/\(Authorized User\)/gi, '').trim();
  }

  // 3. Organization (strictly from record fields, zero fallbacks)
  let organization = '';
  if (rec.organization && rec.organization.trim()) {
    organization = rec.organization.trim();
  } else if (rec.senderOrg && rec.senderOrg.trim()) {
    const sOrg = rec.senderOrg.trim().toUpperCase();
    if (sOrg === 'MOH' || sOrg.includes('MINISTRY OF HEALTH') || sOrg.includes('PMD')) {
      organization = 'MOH';
    } else if (sOrg === 'EPSS' || sOrg.includes('PHARMACEUTICAL SUPPLY') || sOrg.includes('HEAD OFFICE')) {
      organization = 'EPSS';
    } else if (sOrg === 'RHB' || sOrg.includes('REGIONAL HEALTH')) {
      organization = 'RHB';
    } else {
      organization = rec.senderOrg.trim();
    }
  }

  // 4. Role (strictly from record fields, zero fallbacks)
  let role = '';
  if (rec.role && rec.role.trim()) {
    role = rec.role.trim();
  } else if (rec.signatoryRole && rec.signatoryRole.trim()) {
    const sRole = rec.signatoryRole.trim();
    const rLower = sRole.toLowerCase();
    if (rLower === 'team leader' || rLower === 'officer' || rLower === 'director general' || rLower === 'director' || rLower === 'manager') {
      role = sRole;
    } else if (rLower.includes('lead') || rLower.includes('leader')) {
      role = 'Team Leader';
    } else if (rLower.includes('general')) {
      role = 'Director General';
    } else if (rLower.includes('director')) {
      role = 'Director';
    } else if (rLower.includes('manager')) {
      role = 'Manager';
    } else if (rLower.includes('officer')) {
      role = 'Officer';
    } else {
      role = sRole.replace(/EPSS|MOH|Directorate/gi, '').trim() || sRole;
    }
  }

  // 5. Status (strictly from rec.status, zero ref-number guessing)
  let status: 'Pending' | 'Approved' | 'Under Review' | 'Draft' | '' = '';
  const sLower = (rec.status || '').toLowerCase().trim();
  if (sLower === 'approved' || sLower.includes('approved') || sLower.includes('endorsed') || sLower.includes('dispatched')) {
    status = 'Approved';
  } else if (sLower === 'under review' || sLower.includes('review')) {
    status = 'Under Review';
  } else if (sLower === 'draft') {
    status = 'Draft';
  } else if (sLower === 'pending' || sLower.includes('pending') || sLower.includes('submitted')) {
    status = 'Pending';
  }

  const hierarchy = getDspHierarchyInfo(rec);

  return {
    dspName,
    authorizedPerson,
    organization,
    role,
    status,
    hierarchyTier: hierarchy.tierId,
    hierarchyNumber: hierarchy.tierNumber,
    hierarchyLabel: hierarchy.tierLabel,
    hierarchyShortLabel: hierarchy.shortTierLabel,
    subStep: hierarchy.subStep,
    subStepLabel: hierarchy.subStepLabel,
    hierarchyBadgeText: hierarchy.badgeText,
    hierarchyBadgeClasses: hierarchy.badgeClasses,
  };
};

const GENERIC_PLACEHOLDER_DSP_NAMES = new Set([
  'regional health facility allocation matrix',
  'regional allocation breakdown',
  'national health facility allocation matrix',
  'moh to epss health facility matrix',
  'aggregated rhb breakdown',
  'regional health facility breakdown matrix',
  'medical equipment allocation dossier'
]);

const isRealDspName = (name?: string | null): boolean => {
  if (!name) return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (GENERIC_PLACEHOLDER_DSP_NAMES.has(lower)) return false;
  if (lower.startsWith('consolidated rhb aggregation')) return false;
  if (lower.startsWith('dsp project ')) return false;
  return true;
};

/**
 * Resolves the canonical DSP Name created by the EPSS team during 1.1 DSP Request to MOH,
 * so every downstream section (MOH, RHB, EPSS HO, Branches) auto-displays the exact same name.
 */
export const resolveCanonicalEpssDspName = (
  records: DspWorkflowRecord[],
  preferredRecord?: DspWorkflowRecord | null
): string => {
  if (preferredRecord && isRealDspName(preferredRecord.dspName)) {
    return preferredRecord.dspName!.trim();
  }

  if (preferredRecord?.subject) {
    const match = preferredRecord.subject.match(/DSP\s*\[(.*?)\]/i);
    if (match?.[1] && isRealDspName(match[1])) {
      return match[1].trim();
    }
  }

  // Prefer EPSS 1.1 (DSP Request to MOH) records sorted newest first
  const epss11 = [...(records || [])]
    .filter(r => (r.subStage === '1.1' || r.stage === 'head-office-dsp') && isRealDspName(r.dspName))
    .sort((a, b) => new Date(b.dateSubmitted || 0).getTime() - new Date(a.dateSubmitted || 0).getTime());

  if (epss11.length > 0 && epss11[0].dspName) {
    return epss11[0].dspName.trim();
  }

  // Next check MOH 2.1 (DSP Received from EPSS) records
  const moh21 = [...(records || [])]
    .filter(r => (r.subStage === '2.1' || r.stage === 'moh-osp-management') && isRealDspName(r.dspName))
    .sort((a, b) => new Date(b.dateSubmitted || 0).getTime() - new Date(a.dateSubmitted || 0).getTime());

  if (moh21.length > 0 && moh21[0].dspName) {
    return moh21[0].dspName.trim();
  }

  // Next check any record with a real dspName
  const anyReal = (records || []).find(r => isRealDspName(r.dspName));
  if (anyReal?.dspName) {
    return anyReal.dspName.trim();
  }

  if (preferredRecord) {
    return getDossierDisplayInfo(preferredRecord).dspName;
  }
  return '';
};

