import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Printer,
  Search
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  SIDEBAR_ACTIVITY_CATALOG,
  SIDEBAR_ACTIVITY_GROUPS,
  SidebarActivityDefinition
} from '../utils/accessScope';

const OFFICIAL_SYSTEM_URL = 'https://mdm-gilt.vercel.app/?v=1';

/**
 * Activities excluded from the public End-User Guide because they are reserved
 * for administrators / system configuration rather than daily operational users.
 * Any future activity with `recommendedRoles: []`, or under `Data Upload Center`,
 * or listed here is automatically excluded when the system is updated.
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

interface DspSubStepRow {
  stage: string;
  subStep: string;
  title: string;
  menuPath: string;
  role: string;
}

interface DownloadCatalogRow {
  module: string;
  item: string;
  format: string;
  location: string;
}

const DSP_SUB_STEPS: DspSubStepRow[] = [
  { stage: 'Head Office DSP', subStep: '1.1', title: 'DSP Request to MOH', menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.1', role: 'National / EPSS HO' },
  { stage: 'Head Office DSP', subStep: '1.2', title: 'DSP Received from MOH', menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.2', role: 'National / EPSS HO' },
  { stage: 'Head Office DSP', subStep: '1.3.1', title: 'Map HF to Hub', menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.3.1', role: 'National / EPSS HO' },
  { stage: 'Head Office DSP', subStep: '1.3.2', title: 'Item Aggregation', menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.3.2', role: 'National / EPSS HO' },
  { stage: 'Head Office DSP', subStep: '1.3.3', title: 'Order Process', menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.3.3', role: 'National / EPSS HO' },
  { stage: 'Head Office DSP', subStep: '1.3.4', title: 'Send DSP to Hub', menuPath: 'OUT BOUND OPERATION → DSP Management → Head Office DSP Management → 1.3.4', role: 'National / EPSS HO' },
  { stage: 'MOH DSP', subStep: '2.1', title: 'DSP Received from EPSS', menuPath: 'OUT BOUND OPERATION → DSP Management → MOH DSP Management → 2.1', role: 'MOH / National' },
  { stage: 'MOH DSP', subStep: '2.2', title: 'DSP Request to RHB', menuPath: 'OUT BOUND OPERATION → DSP Management → MOH DSP Management → 2.2', role: 'MOH / National' },
  { stage: 'MOH DSP', subStep: '2.3', title: 'Breakdown Received from RHB', menuPath: 'OUT BOUND OPERATION → DSP Management → MOH DSP Management → 2.3', role: 'MOH / National' },
  { stage: 'MOH DSP', subStep: '2.4', title: 'Breakdown Aggregation by RHB', menuPath: 'OUT BOUND OPERATION → DSP Management → MOH DSP Management → 2.4', role: 'MOH / National' },
  { stage: 'MOH DSP', subStep: '2.5', title: 'DSP Aggr. Submitted to EPSS', menuPath: 'OUT BOUND OPERATION → DSP Management → MOH DSP Management → 2.5', role: 'MOH / National' },
  { stage: 'RHB Breakdown', subStep: '3.1', title: 'Breakdown Received from MOH', menuPath: 'OUT BOUND OPERATION → DSP Management → RHB Breakdown Management → 3.1', role: 'RHB / National' },
  { stage: 'RHB Breakdown', subStep: '3.2', title: 'Submit Breakdown to MOH', menuPath: 'OUT BOUND OPERATION → DSP Management → RHB Breakdown Management → 3.2', role: 'RHB / National' },
  { stage: 'Branches DSP', subStep: '4.1', title: 'Received DSP', menuPath: 'OUT BOUND OPERATION → DSP Management → Branches DSP Management → 4.1', role: 'Branch Hub / National' },
  { stage: 'Branches DSP', subStep: '4.2', title: 'Analysis & Compare with DSP', menuPath: 'OUT BOUND OPERATION → DSP Management → Branches DSP Management → 4.2', role: 'Branch Hub / National' },
  { stage: 'Branches DSP', subStep: '4.3', title: 'DSP Distribution Status', menuPath: 'OUT BOUND OPERATION → DSP Management → Branches DSP Management → 4.3', role: 'Branch Hub / National' }
];

const USER_DOWNLOAD_CATALOG: DownloadCatalogRow[] = [
  { module: 'User Guide', item: 'End-User Guide & Activity Directory', format: 'Excel (.xlsx), Word (.doc), PDF (Print)', location: 'SETTING → User Guide' },
  { module: 'Master Inventory', item: 'Medical Device Inventory Export', format: 'Excel (.xlsx) & CSV', location: 'Sidebar / Header Export Actions' },
  { module: 'Specifications', item: 'Technical Specification Sheet (Smart Square Excel)', format: 'Excel (.xlsx) & Copy', location: 'INBOUND OPERATION → Procurement Management → National Spec / Received from DMD → View Spec' },
  { module: 'Procurement Archives', item: 'Sender & Receiver Archive Summaries and Letters', format: 'Excel (.xlsx), Print & Attachment', location: 'INBOUND OPERATION → Procurement Management → Workflow Tabs' },
  { module: 'DSP Archives', item: 'Allocation Archives, Breakdowns & Matrices', format: 'Excel (.xlsx), CSV & Letter Summary', location: 'OUT BOUND OPERATION → DSP Management' },
  { module: 'MOH Export History', item: 'Submitted MOH DSP Export Packages', format: 'Excel, PDF & ZIP', location: 'SETTING → MOH Export History' },
  { module: 'Operational Reports', item: 'Printable Landscape Reports & Charts', format: 'PDF (Print)', location: 'Print Report (Ctrl+P / Cmd+P)' }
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
    moh: 'MOH',
    region: 'RHB',
    hub: 'Branch Hub',
    national: 'National'
  };
  return roles.map(r => labels[r] || r).join(', ');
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
  'Personal Settings'
] as const;

export const UserGuideView: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const directoryRows = useMemo(
    () =>
      SIDEBAR_ACTIVITY_CATALOG.filter(isEndUserActivity).map((activity, idx) => ({
        sn: idx + 1,
        group: getUserGroupLabel(activity),
        section: activity.section,
        label: activity.label.replace(/^Setting:\s*/, ''),
        menuPath: getActivityMenuPath(activity),
        description: activity.viewDescription,
        roles: getRoleSummary(activity.recommendedRoles)
      })),
    []
  );

  const activeGroups = useMemo(
    () => [
      ...USER_GROUP_ORDER.filter(g => directoryRows.some(r => r.group === g)),
      ...SIDEBAR_ACTIVITY_GROUPS.filter(
        g =>
          g !== 'Data Upload Center' &&
          g !== 'Standalone & Settings' &&
          !USER_GROUP_ORDER.includes(g as any) &&
          directoryRows.some(r => r.group === g)
      )
    ],
    [directoryRows]
  );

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
        row.roles.toLowerCase().includes(q)
      );
    });
  }, [directoryRows, searchQuery, selectedGroup]);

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

    const overviewSheet = XLSX.utils.aoa_to_sheet([
      ['MEDICAL DEVICE MANAGEMENT SYSTEM — END-USER GUIDE'],
      ['Official System Link', OFFICIAL_SYSTEM_URL],
      ['Document Scope', 'Standard Operational User Guide (MOH, RHB, EPSS Branch Hubs & National Users)'],
      ['Edition Date', today],
      ['Total User Activities', String(directoryRows.length)],
      ['DSP Workflow Sub-Steps', String(DSP_SUB_STEPS.length)],
      ['How to Sign In', 'Open the official link above, enter your assigned email and password, and click Sign In.'],
      ['How to Change Password', 'On the Sign In screen, click "Change password", enter your email, current password, and new password (minimum 8 characters), then save.'],
      ['System Refresh & Loading', 'After signing in or refreshing, the system displays a loading screen until your latest data is fully synchronized.'],
      ['Terminology Note', 'All former "Dossier / Dossiers" records are now named "Archive / Archives" across the system.'],
      ['Visibility Note', 'Each user sees the modules and regional/hub records assigned to their account.']
    ]);
    overviewSheet['!cols'] = [{ wch: 28 }, { wch: 90 }];
    XLSX.utils.book_append_sheet(wb, overviewSheet, 'Quick Start');

    const activitiesSheet = XLSX.utils.json_to_sheet(
      directoryRows.map(r => ({
        'S/N': r.sn,
        'Module Group': r.group,
        'Section': r.section,
        'Activity': r.label,
        'Exact Menu Path': r.menuPath,
        'Primary Users': r.roles,
        'Purpose / Description': r.description
      }))
    );
    activitiesSheet['!cols'] = [
      { wch: 6 },
      { wch: 24 },
      { wch: 28 },
      { wch: 36 },
      { wch: 60 },
      { wch: 24 },
      { wch: 52 }
    ];
    XLSX.utils.book_append_sheet(wb, activitiesSheet, 'User Activity Directory');

    const dspSheet = XLSX.utils.json_to_sheet(
      DSP_SUB_STEPS.map((d, i) => ({
        'S/N': i + 1,
        'Stage Group': d.stage,
        'Sub-Step': d.subStep,
        'Activity Title': d.title,
        'Exact Menu Path': d.menuPath,
        'Primary Users': d.role
      }))
    );
    dspSheet['!cols'] = [{ wch: 6 }, { wch: 20 }, { wch: 10 }, { wch: 30 }, { wch: 62 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, dspSheet, 'DSP Sub-Steps');

    const downloadsSheet = XLSX.utils.json_to_sheet(
      USER_DOWNLOAD_CATALOG.map((d, i) => ({
        'S/N': i + 1,
        'Module': d.module,
        'Available Download / Report': d.item,
        'Format': d.format,
        'Where to Find It': d.location
      }))
    );
    downloadsSheet['!cols'] = [{ wch: 6 }, { wch: 22 }, { wch: 44 }, { wch: 30 }, { wch: 58 }];
    XLSX.utils.book_append_sheet(wb, downloadsSheet, 'User Exports');

    XLSX.writeFile(wb, `MDMS_End_User_Guide_${today}.xlsx`);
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
              <td style="border:1px solid #cbd5e1;padding:6px;font-size:10.5px;">${escapeHtml(r.roles)}</td>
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
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;width:125px;">Primary Users</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>`;
      })
      .join('');

    const dspHtml = DSP_SUB_STEPS.map(
      (d, i) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${i + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(d.stage)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;"><strong>${escapeHtml(d.subStep)}</strong></td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(d.title)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;font-size:10.5px;">${escapeHtml(d.menuPath)}</td>
      </tr>`
    ).join('');

    const downloadsHtml = USER_DOWNLOAD_CATALOG.map(
      (d, i) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${i + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;"><strong>${escapeHtml(d.module)}</strong></td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(d.item)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(d.format)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;font-size:10.5px;">${escapeHtml(d.location)}</td>
      </tr>`
    ).join('');

    const docHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>Medical Device Management System — End-User Guide</title>
</head>
<body style="font-family:Calibri,Arial,sans-serif;color:#0f172a;line-height:1.45;padding:18px;">
  <h1 style="color:#0b4f8c;margin-bottom:4px;">Medical Device Management System</h1>
  <p style="font-size:14px;color:#0e7490;font-weight:bold;margin-top:0;">Official End-User Guide &amp; Activity Directory</p>
  <div style="font-size:11px;background:#f8fafc;border:1px solid #cbd5e1;padding:12px;margin-top:10px;">
    <strong>Official System Link:</strong> <a href="${escapeHtml(OFFICIAL_SYSTEM_URL)}">${escapeHtml(OFFICIAL_SYSTEM_URL)}</a><br/>
    <strong>Edition Date:</strong> ${escapeHtml(today)}<br/>
    <strong>Audience:</strong> Operational Users (MOH, Regional Health Bureaus, EPSS Branch Hubs &amp; National Staff)<br/>
    <strong>Total Activities Covered:</strong> ${directoryRows.length} User Activities &amp; ${DSP_SUB_STEPS.length} DSP Sub-Steps<br/>
    <strong>Terminology Update:</strong> All former <em>Dossier / Dossiers</em> items are now named <em>Archive / Archives</em>.
  </div>

  <h2 style="color:#0b4f8c;border-bottom:2px solid #0e7490;padding-bottom:4px;margin-top:20px;">1. Getting Started</h2>
  <ol style="font-size:11px;line-height:1.6;">
    <li><strong>Open the System:</strong> Visit <strong>${escapeHtml(OFFICIAL_SYSTEM_URL)}</strong> in Chrome, Edge, or any modern browser.</li>
    <li><strong>Sign In:</strong> Enter your assigned email address and password (the email field starts blank by default), then click <strong>Sign In</strong>.</li>
    <li><strong>Change Password:</strong> On the Sign In screen, select <strong>Change password</strong>, enter your email, current password, and a new password (at least 8 characters), confirm it, and click <strong>Update Password</strong>.</li>
    <li><strong>Data Loading:</strong> After login or page refresh, the welcome/sync screen stays visible until your latest operational records are loaded.</li>
    <li><strong>Access Scope:</strong> Each account shows only the operational modules, regions, or hubs assigned to that user.</li>
  </ol>

  ${groupSectionsHtml}

  <h2 style="color:#0b4f8c;border-bottom:2px solid #0e7490;padding-bottom:4px;margin-top:22px;">DSP Workflow Sub-Steps (${DSP_SUB_STEPS.length})</h2>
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
    <tbody>${dspHtml}</tbody>
  </table>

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
    link.download = `MDMS_End_User_Guide_${today}.doc`;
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
                Medical Device Management System — End-User Guide
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Standard operational guide covering all user activities, menu paths, DSP sub-steps, and downloadable reports (administrator tools excluded).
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

        {/* Quick Start Summary */}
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
              Previous <em>Dossier / Dossiers</em> items are named <strong>Archive / Archives</strong>. The screen stays on the loader until data finishes syncing.
            </p>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[10px] font-bold uppercase text-slate-600 block">User Activities</span>
            <span className="text-lg font-black text-slate-900">{directoryRows.length}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[10px] font-bold uppercase text-slate-600 block">DSP Sub-Steps</span>
            <span className="text-lg font-black text-slate-900">{DSP_SUB_STEPS.length}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2 sm:col-span-1">
            <span className="text-[10px] font-bold uppercase text-slate-600 block">Downloadable Reports</span>
            <span className="text-lg font-black text-slate-900">{USER_DOWNLOAD_CATALOG.length}</span>
          </div>
        </div>
      </div>

      {/* Live Searchable End-User Activity Directory */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              End-User Activity Directory ({filteredRows.length})
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Automatically updates with every new standard user activity added to the system.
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
                <th className="py-2.5 px-3 border-b border-slate-200 whitespace-nowrap">Primary Users</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRows.map((row, idx) => (
                <tr key={`${row.group}-${row.label}-${idx}`} className="hover:bg-slate-50 align-top">
                  <td className="py-2 px-3 text-center text-slate-500 font-mono">{idx + 1}</td>
                  <td className="py-2 px-3">
                    <div className="font-bold text-slate-900">{row.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{row.description}</div>
                  </td>
                  <td className="py-2 px-3 font-medium text-cyan-900">{row.menuPath}</td>
                  <td className="py-2 px-3 text-[11px] text-slate-700 whitespace-nowrap">{row.roles}</td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    No matching user activities found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DSP Sub-Steps Table */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-3">
        <h4 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
          DSP Workflow Sub-Steps ({DSP_SUB_STEPS.length})
        </h4>
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-2 px-3 border-b border-slate-200">Stage</th>
                <th className="py-2 px-3 border-b border-slate-200 w-16 text-center">Step</th>
                <th className="py-2 px-3 border-b border-slate-200">Activity Title</th>
                <th className="py-2 px-3 border-b border-slate-200">Exact Menu Path</th>
                <th className="py-2 px-3 border-b border-slate-200 whitespace-nowrap">Primary Users</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {DSP_SUB_STEPS.map(step => (
                <tr key={step.subStep} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">{step.stage}</td>
                  <td className="py-2 px-3 text-center font-mono font-bold text-cyan-800">{step.subStep}</td>
                  <td className="py-2 px-3 font-bold text-slate-900">{step.title}</td>
                  <td className="py-2 px-3 text-slate-600">{step.menuPath}</td>
                  <td className="py-2 px-3 text-slate-700 whitespace-nowrap">{step.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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
              {USER_DOWNLOAD_CATALOG.map((item, idx) => (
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
