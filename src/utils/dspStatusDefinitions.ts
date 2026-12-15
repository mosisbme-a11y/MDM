import { DspDossierStatus } from '../types';

export type DspHighLevelCategory = 'In Progress' | 'Completed' | 'On Hold / Revision';

export interface DspStatusDefinition {
  status: DspDossierStatus;
  label: DspDossierStatus;
  description: string;
  badgeClasses: string;
  dotColor: string;
  chartColor: string;
  category: DspHighLevelCategory;
  isTerminal?: boolean;
}

export const DSP_STATUS_ORDER: DspDossierStatus[] = [
  'Draft',
  'Sent to MOH',
  'Received by MOH',
  'Sent to RHB',
  'Received by RHB',
  'Returned to MOH',
  'Verified by MOH',
  'Sent to EPSS HO',
  'Received by EPSS HO',
  'Sent to Branch',
  'Received by Branch',
  'Completed',
  'Revision Requested',
  'On Hold',
  'Cancelled',
  'Superseded',
];

export const DSP_STATUS_DEFINITIONS: Record<DspDossierStatus, DspStatusDefinition> = {
  'Draft': {
    status: 'Draft',
    label: 'Draft',
    description: 'Breakdown is being prepared and has not yet been sent.',
    badgeClasses: 'bg-slate-100 text-slate-800 border-slate-300',
    dotColor: 'bg-slate-500',
    chartColor: '#64748b',
    category: 'In Progress',
  },
  'Sent to MOH': {
    status: 'Sent to MOH',
    label: 'Sent to MOH',
    description: 'EPSS has transmitted the breakdown to the Ministry of Health.',
    badgeClasses: 'bg-blue-50 text-blue-800 border-blue-200',
    dotColor: 'bg-blue-500',
    chartColor: '#2563eb',
    category: 'In Progress',
  },
  'Received by MOH': {
    status: 'Received by MOH',
    label: 'Received by MOH',
    description: 'MOH has logged receipt of the breakdown for review.',
    badgeClasses: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dotColor: 'bg-indigo-500',
    chartColor: '#4f46e5',
    category: 'In Progress',
  },
  'Sent to RHB': {
    status: 'Sent to RHB',
    label: 'Sent to RHB',
    description: 'MOH has forwarded the breakdown to the Regional Health Bureau.',
    badgeClasses: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    dotColor: 'bg-cyan-500',
    chartColor: '#06b6d4',
    category: 'In Progress',
  },
  'Received by RHB': {
    status: 'Received by RHB',
    label: 'Received by RHB',
    description: 'RHB has received the breakdown for regional allocation.',
    badgeClasses: 'bg-teal-50 text-teal-800 border-teal-200',
    dotColor: 'bg-teal-500',
    chartColor: '#0d9488',
    category: 'In Progress',
  },
  'Returned to MOH': {
    status: 'Returned to MOH',
    label: 'Returned to MOH',
    description: 'RHB has completed allocation and sent the breakdown back to MOH.',
    badgeClasses: 'bg-amber-50 text-amber-800 border-amber-200',
    dotColor: 'bg-amber-500',
    chartColor: '#0284c7',
    category: 'In Progress',
  },
  'Verified by MOH': {
    status: 'Verified by MOH',
    label: 'Verified by MOH',
    description: 'MOH has consolidated and approved the regional responses.',
    badgeClasses: 'bg-violet-50 text-violet-800 border-violet-200',
    dotColor: 'bg-violet-500',
    chartColor: '#7c3aed',
    category: 'In Progress',
  },
  'Sent to EPSS HO': {
    status: 'Sent to EPSS HO',
    label: 'Sent to EPSS HO',
    description: 'MOH has sent the final approved breakdown to EPSS Head Office.',
    badgeClasses: 'bg-purple-50 text-purple-800 border-purple-200',
    dotColor: 'bg-purple-500',
    chartColor: '#a855f7',
    category: 'In Progress',
  },
  'Received by EPSS HO': {
    status: 'Received by EPSS HO',
    label: 'Received by EPSS HO',
    description: 'EPSS Head Office has received the approved breakdown for execution.',
    badgeClasses: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200',
    dotColor: 'bg-fuchsia-500',
    chartColor: '#d946ef',
    category: 'In Progress',
  },
  'Sent to Branch': {
    status: 'Sent to Branch',
    label: 'Sent to Branch',
    description: 'EPSS Head Office has issued the distribution breakdown to the EPSS Branch.',
    badgeClasses: 'bg-sky-50 text-sky-800 border-sky-200',
    dotColor: 'bg-sky-500',
    chartColor: '#38bdf8',
    category: 'In Progress',
  },
  'Received by Branch': {
    status: 'Received by Branch',
    label: 'Received by Branch',
    description: 'The EPSS Branch has received the breakdown for fulfillment.',
    badgeClasses: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotColor: 'bg-emerald-500',
    chartColor: '#84cc16',
    category: 'In Progress',
  },
  'Completed': {
    status: 'Completed',
    label: 'Completed',
    description: 'Stock distribution based on the breakdown is finished.',
    badgeClasses: 'bg-green-100 text-green-900 border-green-300 font-bold',
    dotColor: 'bg-green-600',
    chartColor: '#10b981',
    category: 'Completed',
    isTerminal: true,
  },
  'Revision Requested': {
    status: 'Revision Requested',
    label: 'Revision Requested',
    description: 'Returned to the previous tier for data or quantity corrections.',
    badgeClasses: 'bg-rose-50 text-rose-800 border-rose-200',
    dotColor: 'bg-rose-500',
    chartColor: '#f43f5e',
    category: 'On Hold / Revision',
  },
  'On Hold': {
    status: 'On Hold',
    label: 'On Hold',
    description: 'Temporarily paused pending verification or sign-off.',
    badgeClasses: 'bg-orange-50 text-orange-800 border-orange-200',
    dotColor: 'bg-orange-500',
    chartColor: '#f59e0b',
    category: 'On Hold / Revision',
  },
  'Cancelled': {
    status: 'Cancelled',
    label: 'Cancelled',
    description: 'Breakdown request has been withdrawn and will not proceed.',
    badgeClasses: 'bg-red-50 text-red-800 border-red-200 line-through',
    dotColor: 'bg-red-600',
    chartColor: '#dc2626',
    category: 'On Hold / Revision',
    isTerminal: true,
  },
  'Superseded': {
    status: 'Superseded',
    label: 'Superseded',
    description: 'Replaced by a newer version of the breakdown.',
    badgeClasses: 'bg-slate-200 text-slate-700 border-slate-300',
    dotColor: 'bg-slate-400',
    chartColor: '#94a3b8',
    category: 'On Hold / Revision',
    isTerminal: true,
  },
};

export const normalizeDspStatus = (
  statusStr?: string,
  subStage?: string,
  stage?: string
): DspDossierStatus => {
  const trimmed = (statusStr || '').trim();
  if (trimmed && (DSP_STATUS_DEFINITIONS as Record<string, DspStatusDefinition>)[trimmed]) {
    return trimmed as DspDossierStatus;
  }

  const lower = trimmed.toLowerCase();
  for (const key of DSP_STATUS_ORDER) {
    if (key.toLowerCase() === lower) {
      return key;
    }
  }

  // Map legacy status strings cleanly based on workflow context
  if (lower === 'saved draft' || lower === 'draft') return 'Draft';
  if (lower === 'revision requested' || lower.includes('revision')) return 'Revision Requested';
  if (lower === 'on hold' || lower.includes('hold')) return 'On Hold';
  if (lower === 'cancelled' || lower.includes('cancel')) return 'Cancelled';
  if (lower === 'superseded' || lower.includes('supersed')) return 'Superseded';
  if (lower === 'completed' || lower.includes('complet')) return 'Completed';
  if (lower === 'under review' || lower.includes('review')) return 'Received by MOH';

  if (lower === 'dispatched to plants' || lower.includes('dispatched')) {
    if (subStage === '4.1' || stage === 'branches-dsp-management') return 'Received by Branch';
    return 'Sent to Branch';
  }

  if (lower === 'endorsed & approved' || lower.includes('approved') || lower.includes('endorsed')) {
    if (subStage === '1.2' || subStage === '1.3.1') return 'Received by EPSS HO';
    if (subStage === '2.5') return 'Sent to EPSS HO';
    return 'Verified by MOH';
  }

  if (lower === 'submitted & pending' || lower.includes('submitted') || lower.includes('pending') || !trimmed) {
    if (subStage === '1.1' || stage === 'moh-to-epss') return 'Sent to MOH';
    if (subStage === '2.1') return 'Received by MOH';
    if (subStage === '2.2' || stage === 'moh-to-rhb') return 'Sent to RHB';
    if (subStage === '3.1') return 'Received by RHB';
    if (subStage === '3.2' || subStage === '2.3' || stage === 'rhb-to-moh') return 'Returned to MOH';
    if (subStage === '2.4') return 'Verified by MOH';
    if (subStage === '2.5' || stage === 'moh-to-epss-ho') return 'Sent to EPSS HO';
    if (subStage === '1.2' || subStage === '1.3.1' || stage === 'epss-ho-aggregation') return 'Received by EPSS HO';
    if (subStage === '1.3.2' || stage === 'epss-to-branch') return 'Sent to Branch';
    if (subStage === '4.1' || stage === 'branches-dsp-management') return 'Received by Branch';
    return 'Sent to MOH';
  }

  return 'Draft';
};

export const getDspStatusDefinition = (
  statusStr?: string,
  subStage?: string,
  stage?: string
): DspStatusDefinition => {
  const normalized = normalizeDspStatus(statusStr, subStage, stage);
  return DSP_STATUS_DEFINITIONS[normalized];
};

export const DSP_HIGH_LEVEL_CATEGORIES: {
  key: DspHighLevelCategory;
  label: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  description: string;
}[] = [
  {
    key: 'In Progress',
    label: 'In Progress',
    color: '#2563eb',
    bgClass: 'bg-blue-50',
    textClass: 'text-blue-700',
    borderClass: 'border-blue-200',
    description: 'Draft, Sent, Received, Returned, Verified & Branch Fulfillment stages'
  },
  {
    key: 'Completed',
    label: 'Completed',
    color: '#10b981',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-700',
    borderClass: 'border-emerald-200',
    description: 'Stock distribution based on the breakdown is finished'
  },
  {
    key: 'On Hold / Revision',
    label: 'On Hold / Revision',
    color: '#f59e0b',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-700',
    borderClass: 'border-amber-200',
    description: 'Revision Requested, On Hold, Cancelled, or Superseded'
  }
];

export const getDspHighLevelCategory = (
  statusStr?: string,
  subStage?: string,
  stage?: string
): DspHighLevelCategory => {
  const normalized = normalizeDspStatus(statusStr, subStage, stage);
  if (normalized === 'Completed') return 'Completed';
  if (
    normalized === 'Revision Requested' ||
    normalized === 'On Hold' ||
    normalized === 'Cancelled' ||
    normalized === 'Superseded'
  ) {
    return 'On Hold / Revision';
  }
  return 'In Progress';
};

