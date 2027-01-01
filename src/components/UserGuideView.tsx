import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Printer,
  Search,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { AuthUser, HealthFacilityRecord } from '../types';
import {
  RoleLevel,
  SIDEBAR_ACTIVITY_CATALOG,
  SIDEBAR_ACTIVITY_GROUPS,
  SidebarActivityDefinition,
  UserAccessScope,
  resolveUserAccessScope,
  stripViewerRestrictedActivities
} from '../utils/accessScope';
import { AuthorizedUser, fetchAuthorizedUsers } from '../utils/userManager';

const OFFICIAL_SYSTEM_URL = 'https://mdm-gilt.vercel.app/?v=1';

interface UserGuideViewProps {
  currentUser?: AuthUser | null;
  accessScope?: UserAccessScope;
  hfListItems?: HealthFacilityRecord[];
}

type GuideRoleFilter = 'assigned' | 'all' | 'national' | 'region' | 'branch' | 'viewer';

/**
 * Activities excluded from the general End-User Guide because they are reserved
 * for administrators / system configuration rather than daily operational users.
 * Any future activity with `recommendedRoles: []`, or under `Data Upload Center`,
 * or listed here is automatically excluded when the general user guide is updated.
 */
const ADMIN_ONLY_ACTIVITY_IDS = new Set<string>([
  'settings:users',
  'settings:upload-center',
  'settings:backup',
  'settings:diagnostics',
  'settings:logs'
]);

function isEndUserActivity(activity: SidebarActivityDefinition): boolean {
  if (activity.group === 'Data Upload Center') return false;
  if (activity.id.startsWith('upload-center:')) return false;
  if (ADMIN_ONLY_ACTIVITY_IDS.has(activity.id)) return false;
  if (!Array.isArray(activity.recommendedRoles) || activity.recommendedRoles.length === 0) {
    return false;
  }
  return true;
}

function isActivityRecommendedForRole(
  activity: SidebarActivityDefinition,
  role: Exclude<GuideRoleFilter, 'assigned' | 'all'>
): boolean {
  if (!isEndUserActivity(activity)) return false;
  if (role === 'viewer') return true;
  if (role === 'national') {
    return activity.recommendedRoles.includes('national') || activity.recommendedRoles.includes('moh');
  }
  if (role === 'region') {
    return activity.recommendedRoles.includes('region');
  }
  return activity.recommendedRoles.includes('hub');
}

interface RoleSummaryRow {
  role: string;
  levelKey: Exclude<GuideRoleFilter, 'assigned' | 'all'>;
  scope: string;
  access: string;
  summary: string;
}

const END_USER_ROLE_GUIDE: RoleSummaryRow[] = [
  {
    role: 'National Level',
    levelKey: 'national',
    scope: 'All regions, hubs & EPSS serving plants nationwide',
    access: 'Edit & Upload',
    summary: 'View, edit, and upload data across all sidebar activities and upload tools granted by the System Admin.'
  },
  {
    role: 'Regional Level',
    levelKey: 'region',
    scope: 'Assigned region(s) & serving plants',
    access: 'Edit & Upload',
    summary: 'View, edit, and upload data for granted activities strictly within the assigned region(s).'
  },
  {
    role: 'Branch Level',
    levelKey: 'branch',
    scope: 'Assigned EPSS branch hub(s)',
    access: 'Edit & Upload',
    summary: 'View, edit, and upload inventory, facility, and operation data strictly within assigned branch hub(s).'
  },
  {
    role: 'Viewer',
    levelKey: 'viewer',
    scope: 'Assigned national, regional, or branch scope',
    access: 'View Only',
    summary: 'Read-only visibility to review dashboards, archives, and reports — editing, uploading, and deleting are disabled.'
  }
];

interface DspSubStepRow {
  stage: string;
  stageActivityId: string;
  subStep: string;
  title: string;
  menuPath: string;
  roleLabel: string;
  roleKeys: Array<'national' | 'region' | 'branch'>;
}

interface DownloadCatalogRow {
  module: string;
  item: string;
  format: string;
  location: string;
  matchesActivity: (allowedIds: Set<string> | null) => boolean;
}

const DSP_SUB_STEPS: DspSubStepRow[] = [
  {
    stage: 'Head Office DSP',
    stageActivityId: 'inventory:dsp:head-office-dsp',
    subStep: '1.1',
    title: 'DSP Request to MOH',
    menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.1',
    roleLabel: 'National Level',
    roleKeys: ['national']
  },
  {
    stage: 'Head Office DSP',
    stageActivityId: 'inventory:dsp:head-office-dsp',
    subStep: '1.2',
    title: 'DSP Received from MOH',
    menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.2',
    roleLabel: 'National Level',
    roleKeys: ['national']
  },
  {
    stage: 'Head Office DSP',
    stageActivityId: 'inventory:dsp:head-office-dsp',
    subStep: '1.3.1',
    title: 'Map HF to Hub',
    menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.3.1',
    roleLabel: 'National Level',
    roleKeys: ['national']
  },
  {
    stage: 'Head Office DSP',
    stageActivityId: 'inventory:dsp:head-office-dsp',
    subStep: '1.3.2',
    title: 'Item Aggregation',
    menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.3.2',
    roleLabel: 'National Level',
    roleKeys: ['national']
  },
  {
    stage: 'Head Office DSP',
    stageActivityId: 'inventory:dsp:head-office-dsp',
    subStep: '1.3.3',
    title: 'Order Process',
    menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.3.3',
    roleLabel: 'National Level',
    roleKeys: ['national']
  },
  {
    stage: 'Head Office DSP',
    stageActivityId: 'inventory:dsp:head-office-dsp',
    subStep: '1.3.4',
    title: 'Send DSP to Hub',
    menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.3.4',
    roleLabel: 'National Level',
    roleKeys: ['national']
  },
  {
    stage: 'MOH DSP',
    stageActivityId: 'inventory:dsp:moh-osp-management',
    subStep: '2.1',
    title: 'DSP Received from EPSS',
    menuPath: 'OUT BOUND OPERATION → DSP Management → MOH DSP Management → 2.1',
    roleLabel: 'National Level (MOH)',
    roleKeys: ['national']
  },
  {
    stage: 'MOH DSP',
    stageActivityId: 'inventory:dsp:moh-osp-management',
    subStep: '2.2',
    title: 'DSP Request to RHB',
    menuPath: 'OUT BOUND OPERATION → DSP Management → MOH DSP Management → 2.2',
    roleLabel: 'National Level (MOH)',
    roleKeys: ['national']
  },
  {
    stage: 'MOH DSP',
    stageActivityId: 'inventory:dsp:moh-osp-management',
    subStep: '2.3',
    title: 'Breakdown Received from RHB',
    menuPath: 'OUT BOUND OPERATION → DSP Management → MOH DSP Management → 2.3',
    roleLabel: 'National Level (MOH)',
    roleKeys: ['national']
  },
  {
    stage: 'MOH DSP',
    stageActivityId: 'inventory:dsp:moh-osp-management',
    subStep: '2.4',
    title: 'Breakdown Aggregation by RHB',
    menuPath: 'OUT BOUND OPERATION → DSP Management → MOH DSP Management → 2.4',
    roleLabel: 'National Level (MOH)',
    roleKeys: ['national']
  },
  {
    stage: 'MOH DSP',
    stageActivityId: 'inventory:dsp:moh-osp-management',
    subStep: '2.5',
    title: 'DSP Aggr. Submitted to EPSS',
    menuPath: 'OUT BOUND OPERATION → DSP Management → MOH DSP Management → 2.5',
    roleLabel: 'National Level (MOH)',
    roleKeys: ['national']
  },
  {
    stage: 'RHB Breakdown',
    stageActivityId: 'inventory:dsp:rhb-breakdown-management',
    subStep: '3.1',
    title: 'Breakdown Received from MOH',
    menuPath: 'OUT BOUND OPERATION → DSP Management → RHB Breakdown Management → 3.1',
    roleLabel: 'Regional Level, National Level',
    roleKeys: ['region', 'national']
  },
  {
    stage: 'RHB Breakdown',
    stageActivityId: 'inventory:dsp:rhb-breakdown-management',
    subStep: '3.2',
    title: 'Submit Breakdown to MOH',
    menuPath: 'OUT BOUND OPERATION → DSP Management → RHB Breakdown Management → 3.2',
    roleLabel: 'Regional Level, National Level',
    roleKeys: ['region', 'national']
  },
  {
    stage: 'Branches DSP',
    stageActivityId: 'inventory:dsp:branches-dsp-management',
    subStep: '4.1',
    title: 'Received DSP',
    menuPath: 'OUT BOUND OPERATION → DSP Management → Branches DSP Management → 4.1',
    roleLabel: 'Branch Level, National Level',
    roleKeys: ['branch', 'national']
  },
  {
    stage: 'Branches DSP',
    stageActivityId: 'inventory:dsp:branches-dsp-management',
    subStep: '4.2',
    title: 'Analysis & Compare with DSP',
    menuPath: 'OUT BOUND OPERATION → DSP Management → Branches DSP Management → 4.2',
    roleLabel: 'Branch Level, National Level',
    roleKeys: ['branch', 'national']
  },
  {
    stage: 'Branches DSP',
    stageActivityId: 'inventory:dsp:branches-dsp-management',
    subStep: '4.3',
    title: 'DSP Distribution Status',
    menuPath: 'OUT BOUND OPERATION → DSP Management → Branches DSP Management → 4.3',
    roleLabel: 'Branch Level, National Level',
    roleKeys: ['branch', 'national']
  }
];

const USER_DOWNLOAD_CATALOG: DownloadCatalogRow[] = [
  {
    module: 'User Guide',
    item: 'Role-Based User Guide & Assigned Activity Directory',
    format: 'Excel (.xlsx), Word (.doc), PDF (Print)',
    location: 'SETTING → User Guide',
    matchesActivity: () => true
  },
  {
    module: 'Master Inventory',
    item: 'Medical Device Inventory Export',
    format: 'Excel (.xlsx) & CSV',
    location: 'Sidebar / Header Export Actions',
    matchesActivity: ids =>
      !ids ||
      ids.has('dashboard') ||
      Array.from(ids).some(id => id.startsWith('dashboard:') || id.startsWith('inventory:'))
  },
  {
    module: 'Specifications',
    item: 'Technical Specification Sheet (Smart Square Excel)',
    format: 'Excel (.xlsx) & Copy',
    location: 'INBOUND OPERATION → Procurement Management → National Spec / Received from DMD → View Spec',
    matchesActivity: ids =>
      !ids ||
      Array.from(ids).some(
        id => id.includes('national-spec') || id.includes('received-dmd') || id.startsWith('procurement:')
      )
  },
  {
    module: 'Procurement Archives',
    item: 'Sender & Receiver Archive Summaries and Letters',
    format: 'Excel (.xlsx), Print & Attachment',
    location: 'INBOUND OPERATION → Procurement Management → Workflow Tabs',
    matchesActivity: ids => !ids || Array.from(ids).some(id => id.startsWith('procurement:'))
  },
  {
    module: 'DSP Archives',
    item: 'Allocation Archives, Breakdowns & Matrices',
    format: 'Excel (.xlsx), CSV & Letter Summary',
    location: 'OUT BOUND OPERATION → DSP Management',
    matchesActivity: ids => !ids || Array.from(ids).some(id => id.startsWith('inventory:dsp:'))
  },
  {
    module: 'MOH Export History',
    item: 'Submitted MOH DSP Export Packages',
    format: 'Excel, PDF & ZIP',
    location: 'SETTING → MOH Export History',
    matchesActivity: ids => !ids || ids.has('settings:moh-history')
  },
  {
    module: 'Operational Reports',
    item: 'Printable Landscape Reports & Charts',
    format: 'PDF (Print)',
    location: 'Print Report (Ctrl+P / Cmd+P)',
    matchesActivity: () => true
  }
];

function getActivityMenuPath(activity: SidebarActivityDefinition): string {
  if (activity.group === 'Overview') {
    return activity.label;
  }
  if (activity.group === 'Out Bound Operation') {
    return `OUT BOUND OPERATION → ${activity.section} → ${activity.label}`;
  }
  if (activity.group === 'Inbound Operation') {
    if (activity.section === 'Supply Plan') {
      return 'INBOUND OPERATION → Supply Plan Management';
    }
    return `INBOUND OPERATION → ${activity.section} → ${activity.label}`;
  }
  if (activity.group === 'Procurement Management') {
    if (activity.section === 'Procurement Modules' || activity.section === 'Procurement Workflows') {
      return `INBOUND OPERATION → Procurement Management → ${activity.label}`;
    }
    return `INBOUND OPERATION → Procurement Management → ${activity.section} → ${activity.label}`;
  }
  if (activity.group === 'Data Upload Center') {
    return `SETTING → Data Upload Center → ${activity.section} → ${activity.label}`;
  }
  if (activity.id === 'contract-management') {
    return 'INBOUND OPERATION → Contract Management';
  }
  if (activity.id.startsWith('settings:')) {
    return `SETTING → ${activity.label.replace(/^Setting:\s*/, '')}`;
  }
  return activity.label.toUpperCase();
}

function getUserGroupLabel(activity: SidebarActivityDefinition): string {
  if (activity.id === 'contract-management') return 'Inbound Operation';
  if (activity.id.startsWith('settings:')) return 'Personal Settings';
  if (activity.group === 'Standalone & Settings') return 'Standalone Modules';
  return activity.group;
}

function getRoleSummary(roles: SidebarActivityDefinition['recommendedRoles']): string {
  const labels: Record<string, string> = {
    moh: 'National Level (MOH)',
    region: 'Regional Level',
    hub: 'Branch Level',
    national: 'National Level'
  };
  const unique = Array.from(new Set(roles.map(r => labels[r] || r)));
  return unique.length > 0 ? unique.join(', ') : 'Assigned by Admin';
}

function getRoleLevelLabel(level: RoleLevel): string {
  switch (level) {
    case 'admin':
      return 'System Admin';
    case 'national':
      return 'National Level';
    case 'region':
      return 'Regional Level';
    case 'branch':
      return 'Branch Level';
    default:
      return 'Viewer';
  }
}

function getPermissionLabel(level: RoleLevel): string {
  if (level === 'admin') return 'Full Control';
  if (level === 'viewer') return 'View Only';
  return 'Edit & Upload';
}

function getActivityAccessLabel(
  activity: SidebarActivityDefinition,
  mode: GuideRoleFilter,
  targetScope: UserAccessScope | null
): string {
  if (mode === 'viewer') return 'View Only';
  if (mode === 'assigned' && targetScope) {
    if (targetScope.isReadOnly) return 'View Only';
    if (targetScope.isAdmin) return 'Full Control';
    if (activity.group === 'Data Upload Center' || activity.id === 'settings:upload-center') {
      return 'Upload Data';
    }
    if (activity.id.startsWith('settings:')) return 'Personal Settings';
    return 'Edit & Upload';
  }
  if (activity.id.startsWith('settings:')) return 'Personal Settings';
  if (mode === 'all') return 'Edit & Upload / View Only';
  return 'Edit & Upload';
}

function sanitizeFileSlug(text: string): string {
  return text
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const USER_GROUP_ORDER = [
  'Overview',
  'Out Bound Operation',
  'Inbound Operation',
  'Procurement Management',
  'Standalone Modules',
  'Data Upload Center',
  'Personal Settings'
] as const;

export const UserGuideView: React.FC<UserGuideViewProps> = ({
  currentUser = null,
  accessScope,
  hfListItems = []
}) => {
  const effectiveCurrentScope = useMemo(
    () => accessScope || resolveUserAccessScope(currentUser, hfListItems),
    [accessScope, currentUser, hfListItems]
  );

  const isCurrentUserAdmin = effectiveCurrentScope.isAdmin;

  // Non-admin users default to their exact Admin-assigned guide.
  // System Admins default to 'all' (End-User Guide without admin tools) and can switch to any role or specific user!
  const [roleFilter, setRoleFilter] = useState<GuideRoleFilter>(() =>
    isCurrentUserAdmin ? 'all' : 'assigned'
  );
  const [previewUserId, setPreviewUserId] = useState<string>('');
  const [directoryUsers, setDirectoryUsers] = useState<AuthorizedUser[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Only System Admins load the user directory so they can generate personalized guides for any assigned user
  useEffect(() => {
    if (!isCurrentUserAdmin) return;
    let active = true;
    fetchAuthorizedUsers()
      .then(list => {
        if (active) setDirectoryUsers(list);
      })
      .catch(() => {
        if (active) setDirectoryUsers([]);
      });
    return () => {
      active = false;
    };
  }, [isCurrentUserAdmin]);

  const previewTargetUser = useMemo(() => {
    if (!isCurrentUserAdmin || !previewUserId) return null;
    return directoryUsers.find(u => u.id === previewUserId) || null;
  }, [isCurrentUserAdmin, previewUserId, directoryUsers]);

  const targetUserScope = useMemo<UserAccessScope | null>(() => {
    if (previewTargetUser) {
      return resolveUserAccessScope(
        {
          id: previewTargetUser.id,
          username: previewTargetUser.username,
          name: previewTargetUser.name,
          email: previewTargetUser.email,
          role: previewTargetUser.role,
          hub: previewTargetUser.hub,
          isAdmin: previewTargetUser.isAdmin,
          allowedActivities: previewTargetUser.allowedActivities
        },
        hfListItems
      );
    }
    if (roleFilter === 'assigned') return effectiveCurrentScope;
    return null;
  }, [previewTargetUser, roleFilter, effectiveCurrentScope, hfListItems]);

  const effectiveMode: GuideRoleFilter = previewTargetUser ? 'assigned' : roleFilter;

  const targetSubject = useMemo(() => {
    if (previewTargetUser && targetUserScope) {
      return {
        title: `${previewTargetUser.name} — ${getRoleLevelLabel(targetUserScope.roleLevel)} User Guide`,
        subtitle: `Personalized guide based on role and activities assigned by System Admin (${previewTargetUser.email}).`,
        audience: `${previewTargetUser.name} · ${getRoleLevelLabel(targetUserScope.roleLevel)} (${getPermissionLabel(targetUserScope.roleLevel)})`,
        scopeLabel: targetUserScope.assignedLabel,
        permission: getPermissionLabel(targetUserScope.roleLevel),
        roleLabel: getRoleLevelLabel(targetUserScope.roleLevel),
        roleLevel: targetUserScope.roleLevel,
        fileSlug: sanitizeFileSlug(`${previewTargetUser.name}_${getRoleLevelLabel(targetUserScope.roleLevel)}`)
      };
    }
    if (effectiveMode === 'assigned' && targetUserScope) {
      const roleTitle = getRoleLevelLabel(targetUserScope.roleLevel);
      return {
        title: `My Assigned User Guide (${roleTitle})`,
        subtitle: `Tailored to your account role, assigned scope, and the activities granted by your System Admin.`,
        audience: `${currentUser?.name || roleTitle} · ${roleTitle} (${getPermissionLabel(targetUserScope.roleLevel)})`,
        scopeLabel: targetUserScope.assignedLabel,
        permission: getPermissionLabel(targetUserScope.roleLevel),
        roleLabel: roleTitle,
        roleLevel: targetUserScope.roleLevel,
        fileSlug: sanitizeFileSlug(`${roleTitle}_Assigned`)
      };
    }
    if (effectiveMode === 'national') {
      return {
        title: 'National Level — End-User Guide',
        subtitle: 'Standard guide for National Level users with edit and upload access across all granted activities.',
        audience: 'National Level (Edit & Upload — National Scope)',
        scopeLabel: 'All Hubs & Warehouses (National)',
        permission: 'Edit & Upload',
        roleLabel: 'National Level',
        roleLevel: 'national' as RoleLevel,
        fileSlug: 'National_Level'
      };
    }
    if (effectiveMode === 'region') {
      return {
        title: 'Regional Level — End-User Guide',
        subtitle: 'Standard guide for Regional Level users with edit and upload access within their assigned region(s).',
        audience: 'Regional Level (Edit & Upload — Assigned Region)',
        scopeLabel: 'Assigned Region(s) & Serving Plants',
        permission: 'Edit & Upload',
        roleLabel: 'Regional Level',
        roleLevel: 'region' as RoleLevel,
        fileSlug: 'Regional_Level'
      };
    }
    if (effectiveMode === 'branch') {
      return {
        title: 'Branch Level — End-User Guide',
        subtitle: 'Standard guide for Branch Level users with edit and upload access within their assigned EPSS branch hub(s).',
        audience: 'Branch Level (Edit & Upload — Assigned Branch)',
        scopeLabel: 'Assigned EPSS Branch Hub(s)',
        permission: 'Edit & Upload',
        roleLabel: 'Branch Level',
        roleLevel: 'branch' as RoleLevel,
        fileSlug: 'Branch_Level'
      };
    }
    if (effectiveMode === 'viewer') {
      return {
        title: 'Viewer — End-User Guide',
        subtitle: 'Standard read-only guide for Viewer accounts (editing, uploading, and deleting are disabled).',
        audience: 'Viewer (View Only — Assigned Scope)',
        scopeLabel: 'Assigned National, Regional, or Branch Scope',
        permission: 'View Only',
        roleLabel: 'Viewer',
        roleLevel: 'viewer' as RoleLevel,
        fileSlug: 'Viewer'
      };
    }
    return {
      title: 'Medical Device Management System — End-User Guide',
      subtitle: 'Role-based operational guide covering standard user activities, exact menu paths, DSP sub-steps, and downloadable reports.',
      audience: 'All Operational User Roles (National, Regional, Branch & Viewer)',
      scopeLabel: 'Based on each user’s assigned role & scope',
      permission: 'Role-Based (Edit & Upload / View Only)',
      roleLabel: 'All User Roles',
      roleLevel: null as RoleLevel | null,
      fileSlug: 'All_User_Roles'
    };
  }, [previewTargetUser, targetUserScope, effectiveMode, currentUser]);

  const resolvedActivities = useMemo<SidebarActivityDefinition[]>(() => {
    if (effectiveMode === 'assigned' && targetUserScope) {
      if (targetUserScope.isAdmin) {
        return SIDEBAR_ACTIVITY_CATALOG;
      }
      const list = targetUserScope.allowedActivities;
      const candidateIds = list
        ? targetUserScope.isReadOnly
          ? stripViewerRestrictedActivities(list)
          : list
        : null;

      if (!candidateIds) {
        const base = SIDEBAR_ACTIVITY_CATALOG.filter(isEndUserActivity);
        return targetUserScope.isReadOnly
          ? base.filter(a => a.id !== 'settings:users' && a.id !== 'settings:upload-center' && !a.id.startsWith('upload-center:'))
          : base;
      }
      const idSet = new Set(candidateIds);
      const hasLegacyBlanketUpload =
        !targetUserScope.isReadOnly && idSet.has('settings:upload-center');
      const hasExplicitUploadTools = candidateIds.some(id => id.startsWith('upload-center:'));

      return SIDEBAR_ACTIVITY_CATALOG.filter(activity => {
        if (targetUserScope.isReadOnly) {
          if (
            activity.id === 'settings:users' ||
            activity.id === 'settings:upload-center' ||
            activity.id.startsWith('upload-center:')
          ) {
            return false;
          }
        }
        if (idSet.has(activity.id)) return true;
        if (hasLegacyBlanketUpload && !hasExplicitUploadTools && activity.group === 'Data Upload Center') {
          return true;
        }
        return false;
      });
    }

    if (effectiveMode === 'all' || effectiveMode === 'assigned') {
      return SIDEBAR_ACTIVITY_CATALOG.filter(isEndUserActivity);
    }

    return SIDEBAR_ACTIVITY_CATALOG.filter(activity =>
      isActivityRecommendedForRole(activity, effectiveMode)
    );
  }, [effectiveMode, targetUserScope]);

  const directoryRows = useMemo(
    () =>
      resolvedActivities.map((activity, idx) => ({
        sn: idx + 1,
        id: activity.id,
        group: getUserGroupLabel(activity),
        section: activity.section,
        label: activity.label.replace(/^Setting:\s*/, ''),
        menuPath: getActivityMenuPath(activity),
        description: activity.viewDescription,
        roles: getRoleSummary(activity.recommendedRoles),
        accessLevel: getActivityAccessLabel(activity, effectiveMode, targetUserScope)
      })),
    [resolvedActivities, effectiveMode, targetUserScope]
  );

  const allowedIdSet = useMemo<Set<string> | null>(() => {
    if (effectiveMode === 'assigned' && targetUserScope?.isAdmin) return null;
    if (effectiveMode === 'all' || effectiveMode === 'viewer') return null;
    return new Set(resolvedActivities.map(a => a.id));
  }, [effectiveMode, targetUserScope, resolvedActivities]);

  const filteredDspSteps = useMemo(() => {
    if (effectiveMode === 'all' || effectiveMode === 'viewer') return DSP_SUB_STEPS;
    if (effectiveMode === 'assigned') {
      if (!allowedIdSet) return DSP_SUB_STEPS;
      return DSP_SUB_STEPS.filter(step => allowedIdSet.has(step.stageActivityId));
    }
    return DSP_SUB_STEPS.filter(step => step.roleKeys.includes(effectiveMode));
  }, [effectiveMode, allowedIdSet]);

  const filteredDownloads = useMemo(
    () => USER_DOWNLOAD_CATALOG.filter(item => item.matchesActivity(allowedIdSet)),
    [allowedIdSet]
  );

  const activeGroups = useMemo(
    () => [
      ...USER_GROUP_ORDER.filter(g => directoryRows.some(r => r.group === g)),
      ...SIDEBAR_ACTIVITY_GROUPS.filter(
        g =>
          g !== 'Standalone & Settings' &&
          !USER_GROUP_ORDER.includes(g as any) &&
          directoryRows.some(r => r.group === g)
      )
    ],
    [directoryRows]
  );

  useEffect(() => {
    if (selectedGroup !== 'ALL' && !activeGroups.includes(selectedGroup as any)) {
      setSelectedGroup('ALL');
    }
  }, [activeGroups, selectedGroup]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return directoryRows.filter(row => {
      if (selectedGroup !== 'ALL' && row.group !== selectedGroup) return false;
      if (!q) return true;
      return (
        row.label.toLowerCase().includes(q) ||
        row.group.toLowerCase().includes(q) ||
        row.section.toLowerCase().includes(q) ||
        row.menuPath.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q) ||
        row.roles.toLowerCase().includes(q) ||
        row.accessLevel.toLowerCase().includes(q)
      );
    });
  }, [directoryRows, searchQuery, selectedGroup]);

  const assignedUploadToolsCount = useMemo(
    () => resolvedActivities.filter(a => a.group === 'Data Upload Center').length,
    [resolvedActivities]
  );

  const handleCopyUrl = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(OFFICIAL_SYSTEM_URL).catch(() => {});
    }
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleDownloadExcel = () => {
    const today = new Date().toISOString().slice(0, 10);
    const wb = XLSX.utils.book_new();

    const overviewRows: Array<[string, string]> = [
      ['DOCUMENT TITLE', targetSubject.title],
      ['Official System Link', OFFICIAL_SYSTEM_URL],
      ['Audience / Account', targetSubject.audience],
      ['Role Level', targetSubject.roleLabel],
      ['Permission Level', targetSubject.permission],
      ['Assigned Scope', targetSubject.scopeLabel],
      ['Edition Date', today],
      ['Total Listed Activities', String(directoryRows.length)],
      ['DSP Workflow Sub-Steps', String(filteredDspSteps.length)],
      ['How to Sign In', 'Open the official link above, enter your assigned email and password, and click Sign In.'],
      ['How to Change Password', 'On the Sign In screen, click "Change password", enter your email, current password, and new password (minimum 8 characters), then save.'],
      ['System Refresh & Loading', 'After signing in or refreshing, the welcome screen stays visible until your latest data is synchronized.'],
      ['Terminology Note', 'All former "Dossier / Dossiers" records are now named "Archive / Archives" across the system.']
    ];
    if (targetUserScope && !targetUserScope.isNational && targetUserScope.servingPlants.length > 0) {
      overviewRows.splice(6, 0, [
        'Serving Plant(s)',
        targetUserScope.servingPlants.map(p => `${p.code} (${p.name})`).join(', ')
      ]);
    }
    if (assignedUploadToolsCount > 0) {
      overviewRows.push([
        'Assigned Upload Tools',
        `${assignedUploadToolsCount} Data Upload Center tool(s) included in this guide.`
      ]);
    }

    const overviewSheet = XLSX.utils.aoa_to_sheet(overviewRows);
    overviewSheet['!cols'] = [{ wch: 28 }, { wch: 90 }];
    XLSX.utils.book_append_sheet(wb, overviewSheet, 'Quick Start & Role');

    const activitiesSheet = XLSX.utils.json_to_sheet(
      directoryRows.map(r => ({
        'S/N': r.sn,
        'Module Group': r.group,
        'Section': r.section,
        'Activity': r.label,
        'Exact Menu Path': r.menuPath,
        'Access Level': r.accessLevel,
        'Applicable Roles': r.roles,
        'Purpose / Description': r.description
      }))
    );
    activitiesSheet['!cols'] = [
      { wch: 6 },
      { wch: 24 },
      { wch: 28 },
      { wch: 36 },
      { wch: 60 },
      { wch: 18 },
      { wch: 28 },
      { wch: 52 }
    ];
    XLSX.utils.book_append_sheet(wb, activitiesSheet, 'Assigned Activities');

    if (filteredDspSteps.length > 0) {
      const dspSheet = XLSX.utils.json_to_sheet(
        filteredDspSteps.map((d, i) => ({
          'S/N': i + 1,
          'Stage Group': d.stage,
          'Sub-Step': d.subStep,
          'Activity Title': d.title,
          'Exact Menu Path': d.menuPath,
          'Role Scope': d.roleLabel
        }))
      );
      dspSheet['!cols'] = [{ wch: 6 }, { wch: 20 }, { wch: 10 }, { wch: 30 }, { wch: 62 }, { wch: 28 }];
      XLSX.utils.book_append_sheet(wb, dspSheet, 'DSP Sub-Steps');
    }

    const downloadsSheet = XLSX.utils.json_to_sheet(
      filteredDownloads.map((d, i) => ({
        'S/N': i + 1,
        'Module': d.module,
        'Available Download / Report': d.item,
        'Format': d.format,
        'Where to Find It': d.location
      }))
    );
    downloadsSheet['!cols'] = [{ wch: 6 }, { wch: 22 }, { wch: 44 }, { wch: 30 }, { wch: 58 }];
    XLSX.utils.book_append_sheet(wb, downloadsSheet, 'User Exports');

    XLSX.writeFile(wb, `MDMS_User_Guide_${targetSubject.fileSlug}_${today}.xlsx`);
  };

  const handleDownloadWord = () => {
    const today = new Date().toISOString().slice(0, 10);
    const groupSectionsHtml = activeGroups
      .map(groupName => {
        const rows = directoryRows.filter(r => r.group === groupName);
        if (rows.length === 0) return '';
        const rowsHtml = rows
          .map(
            (r, i) => `
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${i + 1}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;"><strong>${escapeHtml(r.label)}</strong><br/><span style="color:#475569;font-size:10px;">${escapeHtml(r.description)}</span></td>
              <td style="border:1px solid #cbd5e1;padding:6px;font-size:10.5px;">${escapeHtml(r.menuPath)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;font-size:10.5px;text-align:center;"><strong>${escapeHtml(r.accessLevel)}</strong></td>
            </tr>`
          )
          .join('');
        return `
          <h2 style="color:#0b4f8c;border-bottom:2px solid #0e7490;padding-bottom:4px;margin-top:20px;">${escapeHtml(groupName)} (${rows.length})</h2>
          <table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:8px;">
            <thead>
              <tr style="background:#e0f2fe;color:#0f172a;">
                <th style="border:1px solid #cbd5e1;padding:6px;width:40px;">S/N</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Activity &amp; Purpose</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Exact Menu Path</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:center;width:120px;">Access Level</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>`;
      })
      .join('');

    const dspSectionHtml =
      filteredDspSteps.length > 0
        ? `
          <h2 style="color:#0b4f8c;border-bottom:2px solid #0e7490;padding-bottom:4px;margin-top:22px;">DSP Workflow Sub-Steps (${filteredDspSteps.length})</h2>
          <table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:8px;">
            <thead>
              <tr style="background:#e0f2fe;">
                <th style="border:1px solid #cbd5e1;padding:6px;width:40px;">S/N</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Stage</th>
                <th style="border:1px solid #cbd5e1;padding:6px;width:64px;">Step</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Activity</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Exact Menu Path</th>
              </tr>
            </thead>
            <tbody>
              ${filteredDspSteps
                .map(
                  (d, i) => `
                  <tr>
                    <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${i + 1}</td>
                    <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(d.stage)}</td>
                    <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;"><strong>${escapeHtml(d.subStep)}</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(d.title)}</td>
                    <td style="border:1px solid #cbd5e1;padding:6px;font-size:10.5px;">${escapeHtml(d.menuPath)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>`
        : '';

    const downloadsHtml = filteredDownloads
      .map(
        (d, i) => `
        <tr>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${i + 1}</td>
          <td style="border:1px solid #cbd5e1;padding:6px;"><strong>${escapeHtml(d.module)}</strong></td>
          <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(d.item)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(d.format)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px;font-size:10.5px;">${escapeHtml(d.location)}</td>
        </tr>`
      )
      .join('');

    const servingPlantsLine =
      targetUserScope && !targetUserScope.isNational && targetUserScope.servingPlants.length > 0
        ? `<strong>Serving Plant(s):</strong> ${escapeHtml(
            targetUserScope.servingPlants.map(p => `${p.code} (${p.name})`).join(', ')
          )}<br/>`
        : '';

    const docHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(targetSubject.title)}</title>
</head>
<body style="font-family:Calibri,Arial,sans-serif;color:#0f172a;line-height:1.45;padding:18px;">
  <h1 style="color:#0b4f8c;margin-bottom:4px;">Medical Device Management System</h1>
  <p style="font-size:14px;color:#0e7490;font-weight:bold;margin-top:0;">${escapeHtml(targetSubject.title)}</p>
  <div style="font-size:11px;background:#f8fafc;border:1px solid #cbd5e1;padding:12px;margin-top:10px;">
    <strong>Official System Link:</strong> <a href="${escapeHtml(OFFICIAL_SYSTEM_URL)}">${escapeHtml(OFFICIAL_SYSTEM_URL)}</a><br/>
    <strong>Role Level:</strong> ${escapeHtml(targetSubject.roleLabel)}<br/>
    <strong>Permission Level:</strong> ${escapeHtml(targetSubject.permission)}<br/>
    <strong>Assigned Scope:</strong> ${escapeHtml(targetSubject.scopeLabel)}<br/>
    ${servingPlantsLine}
    <strong>Edition Date:</strong> ${escapeHtml(today)}<br/>
    <strong>Total Activities Covered:</strong> ${directoryRows.length} Activity Item(s) &amp; ${filteredDspSteps.length} DSP Sub-Step(s)<br/>
    <strong>Terminology Update:</strong> All former <em>Dossier / Dossiers</em> items are now named <em>Archive / Archives</em>.
  </div>

  <h2 style="color:#0b4f8c;border-bottom:2px solid #0e7490;padding-bottom:4px;margin-top:20px;">1. Getting Started</h2>
  <ol style="font-size:11px;line-height:1.6;">
    <li><strong>Open the System:</strong> Visit <strong>${escapeHtml(OFFICIAL_SYSTEM_URL)}</strong> in Chrome, Edge, or any modern browser.</li>
    <li><strong>Sign In:</strong> Enter your assigned email address and password (the email field starts blank by default), then click <strong>Sign In</strong>.</li>
    <li><strong>Change Password:</strong> On the Sign In screen, select <strong>Change password</strong>, enter your email, current password, and a new password (at least 8 characters), confirm it, and save.</li>
    <li><strong>Data Loading:</strong> After login or page refresh, the welcome screen stays visible until your latest operational records are loaded.</li>
    <li><strong>Role &amp; Scope:</strong> ${escapeHtml(targetSubject.roleLabel)} — <strong>${escapeHtml(targetSubject.permission)}</strong> (${escapeHtml(targetSubject.scopeLabel)}).</li>
  </ol>

  ${groupSectionsHtml}
  ${dspSectionHtml}

  <h2 style="color:#0b4f8c;border-bottom:2px solid #0e7490;padding-bottom:4px;margin-top:22px;">What You Can Download in the System</h2>
  <table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:8px;">
    <thead>
      <tr style="background:#e0f2fe;">
        <th style="border:1px solid #cbd5e1;padding:6px;width:40px;">S/N</th>
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Module</th>
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">File / Report</th>
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Format</th>
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Where to Download</th>
      </tr>
    </thead>
    <tbody>${downloadsHtml}</tbody>
  </table>
</body>
</html>`;

    const blob = new Blob([docHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MDMS_User_Guide_${targetSubject.fileSlug}_${today}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header & Download Actions */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-cyan-50 border border-cyan-200 rounded-xl text-cyan-700 shrink-0">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {targetSubject.title}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {targetSubject.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Download Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadWord}
              className="px-3.5 py-2 rounded-xl bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Download Word (.doc)</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </button>
          </div>
        </div>

        {/* Role & Admin Assignment Selector */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-cyan-50/50 border border-cyan-200/90 rounded-xl px-4 py-3 print:hidden">
          <div className="flex items-center gap-2 flex-wrap">
            <ShieldCheck className="w-4 h-4 text-cyan-700 shrink-0" />
            <span className="text-[11px] font-bold text-slate-800 mr-1">Guide View:</span>
            {([
              { id: 'assigned', label: isCurrentUserAdmin ? 'My Assigned' : 'My Assigned Guide' },
              { id: 'all', label: 'All Roles' },
              { id: 'national', label: 'National Level' },
              { id: 'region', label: 'Regional Level' },
              { id: 'branch', label: 'Branch Level' },
              { id: 'viewer', label: 'Viewer' }
            ] as Array<{ id: GuideRoleFilter; label: string }>).map(tab => {
              const active = !previewTargetUser && roleFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setPreviewUserId('');
                    setRoleFilter(tab.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-[#0b6fb8] text-white border-[#0b6fb8] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-cyan-400'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {isCurrentUserAdmin && directoryUsers.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              <UserCheck className="w-4 h-4 text-indigo-700 shrink-0" />
              <select
                value={previewUserId}
                onChange={e => setPreviewUserId(e.target.value)}
                aria-label="Preview guide for assigned user"
                className="bg-white border border-indigo-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer max-w-xs"
              >
                <option value="">Preview for Assigned User...</option>
                {directoryUsers.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Active Role / Scope Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white font-bold text-[11px]">
              {targetSubject.roleLabel}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-md font-bold text-[11px] border ${
                targetSubject.permission === 'Full Control'
                  ? 'bg-cyan-100 text-cyan-900 border-cyan-300'
                  : targetSubject.permission === 'View Only'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {targetSubject.permission}
            </span>
            <span className="text-slate-600">
              Scope: <strong className="text-slate-900">{targetSubject.scopeLabel}</strong>
            </span>
            {targetUserScope && !targetUserScope.isNational && targetUserScope.servingPlants.length > 0 && (
              <span className="text-slate-500">
                · Plants:{' '}
                <strong className="text-cyan-800 font-mono">
                  {targetUserScope.servingPlants.map(p => p.code).join(', ')}
                </strong>
              </span>
            )}
          </div>
          {effectiveMode === 'assigned' && (
            <span className="text-[11px] font-semibold text-indigo-700">
              Synced with Admin-Assigned Activities
            </span>
          )}
        </div>

        {/* Official System Link */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <div className="min-w-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
              Official System Link
            </span>
            <a
              href={OFFICIAL_SYSTEM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-mono font-bold text-cyan-800 hover:text-cyan-600 hover:underline inline-flex items-center gap-1.5 break-all"
            >
              <span>{OFFICIAL_SYSTEM_URL}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          </div>
          <button
            type="button"
            onClick={handleCopyUrl}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 flex items-center gap-1.5 shrink-0 cursor-pointer print:hidden"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
          </button>
        </div>

        {/* Role Responsibilities Overview (shown in All Roles view or matching role card) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {END_USER_ROLE_GUIDE.map(item => {
            const isHighlighted = targetSubject.roleLevel === item.levelKey;
            return (
              <div
                key={item.levelKey}
                className={`p-3 rounded-xl border space-y-1 transition ${
                  isHighlighted
                    ? 'bg-cyan-50/80 border-cyan-400 shadow-xs'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{item.role}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                      item.levelKey === 'viewer'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    {item.access}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">{item.summary}</p>
              </div>
            );
          })}
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[10px] font-bold uppercase text-slate-600 block">Listed Activities</span>
            <span className="text-lg font-black text-slate-900">{directoryRows.length}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[10px] font-bold uppercase text-slate-600 block">Module Groups</span>
            <span className="text-lg font-black text-slate-900">{activeGroups.length}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[10px] font-bold uppercase text-slate-600 block">DSP Sub-Steps</span>
            <span className="text-lg font-black text-slate-900">{filteredDspSteps.length}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[10px] font-bold uppercase text-slate-600 block">Downloadable Reports</span>
            <span className="text-lg font-black text-slate-900">{filteredDownloads.length}</span>
          </div>
        </div>
      </div>

      {/* Quick Start Steps */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-sky-800 block">1. Sign In</span>
          <p className="text-slate-700 leading-relaxed">
            Open the official link, type your assigned email and password (the email field starts blank), and click <strong>Sign In</strong>.
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">2. Change Password</span>
          <p className="text-slate-700 leading-relaxed">
            Click <strong>Change password</strong> on the login screen, verify your current password, and set a new password (minimum 8 characters).
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-indigo-800 block">3. Archives &amp; Sync</span>
          <p className="text-slate-700 leading-relaxed">
            Previous <em>Dossier / Dossiers</em> items are named <strong>Archive / Archives</strong>. The welcome screen stays visible until data finishes syncing.
          </p>
        </div>
      </div>

      {/* Smart Activity Directory */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              {effectiveMode === 'assigned'
                ? `Assigned Activity Directory (${filteredRows.length})`
                : `${targetSubject.roleLabel} Activity Directory (${filteredRows.length})`}
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {effectiveMode === 'assigned'
                ? 'Automatically reflects the exact modules, activities, and permissions granted to this account by the System Admin.'
                : 'Automatically updates whenever new standard user activities are added to the system.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <select
              value={selectedGroup}
              onChange={e => setSelectedGroup(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:border-cyan-600"
            >
              <option value="ALL">All Groups ({directoryRows.length})</option>
              {activeGroups.map(g => (
                <option key={g} value={g}>
                  {g} ({directoryRows.filter(r => r.group === g).length})
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search activity or path..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-600 w-56"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-[540px] overflow-y-auto print:max-h-none">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] tracking-wider sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-3 border-b border-slate-200 w-12 text-center">S/N</th>
                <th className="py-2.5 px-3 border-b border-slate-200">Activity &amp; Purpose</th>
                <th className="py-2.5 px-3 border-b border-slate-200">Exact Menu Path</th>
                <th className="py-2.5 px-3 border-b border-slate-200 whitespace-nowrap text-center">Access</th>
                <th className="py-2.5 px-3 border-b border-slate-200 whitespace-nowrap">Typical Roles</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRows.map((row, idx) => (
                <tr key={`${row.id}-${idx}`} className="hover:bg-slate-50 align-top">
                  <td className="py-2 px-3 text-center text-slate-500 font-mono">{idx + 1}</td>
                  <td className="py-2 px-3">
                    <div className="font-bold text-slate-900">{row.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{row.description}</div>
                  </td>
                  <td className="py-2 px-3 font-medium text-cyan-900">{row.menuPath}</td>
                  <td className="py-2 px-3 text-center whitespace-nowrap">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${
                        row.accessLevel === 'View Only'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : row.accessLevel === 'Full Control'
                          ? 'bg-cyan-100 text-cyan-900 border-cyan-300'
                          : row.accessLevel === 'Upload Data'
                          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      {row.accessLevel}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-[11px] text-slate-700 whitespace-nowrap">{row.roles}</td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No matching activities are assigned or match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DSP Sub-Steps Table */}
      {filteredDspSteps.length > 0 && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-3">
          <h4 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
            DSP Workflow Sub-Steps ({filteredDspSteps.length})
          </h4>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-2 px-3 border-b border-slate-200">Stage</th>
                  <th className="py-2 px-3 border-b border-slate-200 w-16 text-center">Step</th>
                  <th className="py-2 px-3 border-b border-slate-200">Activity Title</th>
                  <th className="py-2 px-3 border-b border-slate-200">Exact Menu Path</th>
                  <th className="py-2 px-3 border-b border-slate-200 whitespace-nowrap">Role Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDspSteps.map(step => (
                  <tr key={step.subStep} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">{step.stage}</td>
                    <td className="py-2 px-3 text-center font-mono font-bold text-cyan-800">{step.subStep}</td>
                    <td className="py-2 px-3 font-bold text-slate-900">{step.title}</td>
                    <td className="py-2 px-3 text-slate-600">{step.menuPath}</td>
                    <td className="py-2 px-3 text-slate-700 whitespace-nowrap">{step.roleLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* What Users Can Download */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <Download className="w-4 h-4 text-emerald-700" />
          <h4 className="text-sm font-bold text-slate-900">What You Can Download in the System</h4>
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-2.5 px-3 border-b border-slate-200">Module</th>
                <th className="py-2.5 px-3 border-b border-slate-200">Downloadable File / Report</th>
                <th className="py-2.5 px-3 border-b border-slate-200">Format</th>
                <th className="py-2.5 px-3 border-b border-slate-200">Where to Find It</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredDownloads.map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">{item.module}</td>
                  <td className="py-2 px-3 text-slate-800">{item.item}</td>
                  <td className="py-2 px-3 text-cyan-800 font-semibold whitespace-nowrap">{item.format}</td>
                  <td className="py-2 px-3 text-slate-600">{item.location}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
