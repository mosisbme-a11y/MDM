import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Search,
  Filter,
  Download,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  FileText,
  Edit3,
  Save,
  Plus,
  Send,
  MessageSquare,
  Mail,
  Upload,
  Paperclip,
  ArrowRight
} from 'lucide-react';
import {
  NationalSpecField,
  NationalSpecRecord,
  ProcurementTeamAttachedLetter,
  ProcurementTeamItem,
  ProcurementTeamRecord
} from '../types';
import { downloadCSV, formatNumber } from '../utils/formatters';
import { buildOfficialDispatchSummaryText } from './ProcurementTeamView';

interface NationalSpecViewProps {
  records: NationalSpecRecord[];
  onUpdateRecord?: (record: NationalSpecRecord) => void;
  onClearRecords?: () => void;
  onSendToProcurementTeam?: (record: ProcurementTeamRecord) => void;
  onNavigateToProcurementTeam?: () => void;
  currentUserName?: string;
  isAdmin?: boolean;
}

export type FacilityCategoryKey = 'TH' | 'PH&HC' | 'GH';

const FACILITY_CATEGORY_DEFS: Array<{
  key: FacilityCategoryKey;
  label: string;
  fullTitle: string;
  activeClass: string;
  badgeClass: string;
}> = [
  {
    key: 'TH',
    label: 'TH',
    fullTitle: 'Tertiary Hospital',
    activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-xs',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200'
  },
  {
    key: 'PH&HC',
    label: 'PH&HC',
    fullTitle: 'Primary Hospital & Health Center',
    activeClass: 'bg-teal-600 text-white border-teal-600 shadow-xs',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200'
  },
  {
    key: 'GH',
    label: 'GH',
    fullTitle: 'General Hospital',
    activeClass: 'bg-amber-600 text-white border-amber-600 shadow-xs',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
  }
];

const isCategorized = (rec: NationalSpecRecord): boolean => {
  const cat = String(rec.category || '').trim();
  return cat !== '' && cat.toLowerCase() !== 'uncategorized';
};

export const extractFacilityCategoryTokens = (rawCategory: string): FacilityCategoryKey[] => {
  const raw = String(rawCategory || '').trim().toUpperCase();
  if (!raw) return [];

  // Preserve compound PH&HC / PH & HC / PH/HC / PH and HC before splitting on & or /
  const prepared = raw
    .replace(/PRIMARY\s*HOSPITAL\s*(?:&|AND|\/)?\s*HEALTH\s*CENT(?:ER|RE)S?/g, '__PHHC__')
    .replace(/TERTIARY\s*HOSPITALS?/g, 'TH')
    .replace(/GENERAL\s*HOSPITALS?/g, 'GH')
    .replace(/P\.?\s*H\.?\s*(?:&|AND|\/|\+)\s*H\.?\s*C\.?/g, '__PHHC__')
    .replace(/\bPHHC\b/g, '__PHHC__')
    .replace(/\bT\.?\s*H\.?\b/g, 'TH')
    .replace(/\bG\.?\s*H\.?\b/g, 'GH');

  const tokens = prepared
    .split(/[,;/|&\n+]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const found: FacilityCategoryKey[] = [];
  if (tokens.includes('TH')) found.push('TH');
  if (tokens.includes('__PHHC__') || (tokens.includes('PH') && tokens.includes('HC'))) {
    found.push('PH&HC');
  } else if (tokens.includes('PH') || tokens.includes('HC')) {
    found.push('PH&HC');
  }
  if (tokens.includes('GH')) found.push('GH');
  return found;
};

const matchesSelectedCategory = (rawCategory: string, selectedCategory: string): boolean => {
  if (selectedCategory === 'all') return true;
  if (selectedCategory === 'TH' || selectedCategory === 'PH&HC' || selectedCategory === 'GH') {
    return extractFacilityCategoryTokens(rawCategory).includes(selectedCategory);
  }
  return String(rawCategory || '').trim() === selectedCategory;
};

const toggleFacilityCategoryString = (currentCategory: string, targetKey: FacilityCategoryKey): string => {
  const currentTokens = extractFacilityCategoryTokens(currentCategory);
  const exists = currentTokens.includes(targetKey);
  const nextTokens = exists
    ? currentTokens.filter((t) => t !== targetKey)
    : [...currentTokens, targetKey];

  // Preserve standard ordering TH, PH&HC, GH
  const ordered: FacilityCategoryKey[] = (['TH', 'PH&HC', 'GH'] as FacilityCategoryKey[]).filter((k) =>
    nextTokens.includes(k)
  );
  return ordered.join(', ');
};

const formatCleanItemName = (rawName: string): string => {
  const cleaned = String(rawName || '')
    .replace(/^\s*(?:\d+\s*[.)]\s*)?generic\s*name\s*[:;-]?\s*/i, '')
    .trim();
  return cleaned || String(rawName || '').trim();
};

const renderCategoryBadges = (rawCategory: string) => {
  const trimmed = String(rawCategory || '').trim();
  if (!trimmed) {
    return <span className="text-slate-400 text-xs">Uncategorized</span>;
  }

  const facilityTokens = extractFacilityCategoryTokens(trimmed);
  if (facilityTokens.length > 0) {
    const colorMap: Record<FacilityCategoryKey, string> = {
      TH: 'text-indigo-700',
      'PH&HC': 'text-teal-700',
      GH: 'text-amber-700'
    };
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold tracking-tight">
        {facilityTokens.map((tok, i) => {
          const def = FACILITY_CATEGORY_DEFS.find((d) => d.key === tok);
          return (
            <React.Fragment key={tok}>
              {i > 0 && <span className="text-slate-300 font-normal" aria-hidden="true">/</span>}
              <span title={def?.fullTitle || tok} className={colorMap[tok] || 'text-slate-800'}>
                {tok}
              </span>
            </React.Fragment>
          );
        })}
      </div>
    );
  }

  return <span className="text-xs font-medium text-slate-700">{trimmed}</span>;
};

// Detects section heading lines inside vertical National Spec spreadsheets
const NAMED_SECTION_HEADING_RE =
  /^(GENERIC\s+NAME|GMDN\s*\/\s*UMDN(?:\s+NAME\/CODE)?|CLINICAL\s+PURPOSE(?:\s*\/\s*DESCRIPTION)?|TECHNICAL\s+SPECIFICATIONS?|SYSTEM\s+CONFIGURATION(?:[,\s]+ACCESSORIES)?(?:[,\s]+SPARES)?|OPERATING\s+ENVIRONMENT|UTILITY\s+REQUIREMENTS?|STANDARDS\s+AND\s+SAFETY(?:\s+REQUIREMENTS?)?|INSTALLATION(?:\s*\/\s*TRAINING(?:\s*\/\s*COMMISSIONING)?)?|WARRANTY(?:\s+AND\s+AFTER\s+SALE\s+SERVICE)?|DOCUMENTATION|PACKAGING\s+AND\s+LABELING)\s*[:;]?\s*(.*)$/i;

const NUMBERED_SECTION_HEADING_RE = /^(\d{1,2})\.\s*([^:;]+?)\s*(?:[:;]\s*(.*))?$/;

const isNewItemHeaderRow = (rec: NationalSpecRecord): boolean => {
  if (isCategorized(rec)) return true;
  const name = String(rec.itemName || '').trim();
  return /^\s*1\.\s*generic\s*name\b/i.test(name);
};

/**
 * Reconstructs structured specification sections for a National Spec item.
 * Works both for records with explicit `specFields` / `fullSpecification` AND
 * for vertical multi-row uploads where specification rows follow each `1. Generic Name` row.
 */
function extractSpecSectionsForRecord(
  rec: NationalSpecRecord,
  allRecords: NationalSpecRecord[],
  recordIndexById: Map<string, number>
): NationalSpecField[] {
  if (rec.specFields && rec.specFields.length > 0) {
    return rec.specFields;
  }

  if (rec.fullSpecification && rec.fullSpecification.trim()) {
    return [{ label: 'Full Specification', value: rec.fullSpecification.trim() }];
  }

  const startIdx = recordIndexById.get(rec.id) ?? allRecords.indexOf(rec);
  if (startIdx < 0) return [];

  const rawLines: string[] = [];
  for (let j = startIdx + 1; j < allRecords.length; j++) {
    const candidate = allRecords[j];
    if (!candidate) continue;
    if (isNewItemHeaderRow(candidate)) break;

    const line = String(candidate.itemName || '').trim();
    if (line) rawLines.push(line);

    if (candidate.specFields && candidate.specFields.length > 0) {
      candidate.specFields.forEach((sf) => {
        if (sf.value) rawLines.push(`${sf.label}: ${sf.value}`);
      });
    }
  }

  if (rawLines.length === 0) return [];

  const sections: Array<{ label: string; lines: string[] }> = [];
  let currentSection: { label: string; lines: string[] } | null = null;

  for (const line of rawLines) {
    const namedMatch = line.match(NAMED_SECTION_HEADING_RE);
    const numMatch = !namedMatch ? line.match(NUMBERED_SECTION_HEADING_RE) : null;

    if (namedMatch) {
      const label = namedMatch[1].replace(/[:;]+$/, '').trim();
      const rest = (namedMatch[2] || '').trim();
      currentSection = { label, lines: rest ? [rest] : [] };
      sections.push(currentSection);
      continue;
    }

    if (numMatch) {
      const secNum = parseInt(numMatch[1], 10);
      const headingText = numMatch[2].trim();
      const rest = (numMatch[3] || '').trim();
      // Section headings are typically 2..20 and short labels (avoid treating measurement lines like "10. 5 ml" as headings)
      if (secNum >= 2 && secNum <= 25 && /[a-zA-Z]{3,}/.test(headingText) && headingText.length <= 75) {
        currentSection = {
          label: `${secNum}. ${headingText}`,
          lines: rest ? [rest] : []
        };
        sections.push(currentSection);
        continue;
      }
    }

    if (!currentSection) {
      currentSection = { label: 'Specification Details', lines: [] };
      sections.push(currentSection);
    }
    currentSection.lines.push(line);
  }

  return sections.map((sec) => ({
    label: sec.label,
    value: sec.lines.join('\n')
  }));
}

interface NumberedSpecSection {
  sectionNumber: number | null;
  title: string;
  value: string;
}

const CANONICAL_SECTION_MATCHERS: Array<{ num: number; pattern: RegExp; defaultTitle: string }> = [
  { num: 1, pattern: /\bgeneric\s*name\b/i, defaultTitle: 'Generic Name' },
  { num: 2, pattern: /\b(gmdn|umdn)\b/i, defaultTitle: 'GMDN/UMDN Name/Code' },
  { num: 3, pattern: /\bclinical\s*purpose\b/i, defaultTitle: 'Clinical Purpose/Description' },
  { num: 4, pattern: /\btechnical\s*specifications?\b/i, defaultTitle: 'Technical Specification' },
  { num: 5, pattern: /\bsystem\s*configuration\b/i, defaultTitle: 'System Configuration Accessories, Spares' },
  { num: 6, pattern: /\boperating\s*environment\b/i, defaultTitle: 'Operating Environment' },
  { num: 7, pattern: /\butility\s*requirements?\b/i, defaultTitle: 'Utility Requirements' },
  { num: 8, pattern: /\bstandards?\s*(?:and|&)?\s*safety\b/i, defaultTitle: 'Standards and Safety Requirements' },
  { num: 9, pattern: /\binstallation\b/i, defaultTitle: 'Installation/Training/Commissioning' },
  { num: 10, pattern: /\bwarranty\b/i, defaultTitle: 'Warranty and After Sale Service' },
  { num: 11, pattern: /\bdocumentation\b/i, defaultTitle: 'Documentation' },
  { num: 12, pattern: /\bpackaging\s*(?:and|&)?\s*labeling\b/i, defaultTitle: 'Packaging and Labeling' }
];

function buildNumberedDisplaySections(
  rec: NationalSpecRecord,
  sections: NationalSpecField[]
): NumberedSpecSection[] {
  const cleanedGenericName = String(rec.itemName || '')
    .replace(/^\s*1\.\s*generic\s*name\s*[:;-]?\s*/i, '')
    .trim();

  const mapped: NumberedSpecSection[] = sections.map((sec, idx) => {
    const rawLabel = String(sec.label || '').trim();
    const numMatch = rawLabel.match(/^(\d{1,2})\.\s*(.+)$/);
    if (numMatch) {
      return {
        sectionNumber: parseInt(numMatch[1], 10),
        title: numMatch[2].replace(/[:;]+$/, '').trim(),
        value: sec.value || ''
      };
    }

    const canonical = CANONICAL_SECTION_MATCHERS.find((m) => m.pattern.test(rawLabel));
    if (canonical) {
      return {
        sectionNumber: canonical.num,
        title: rawLabel.replace(/[:;]+$/, '').trim() || canonical.defaultTitle,
        value: sec.value || ''
      };
    }

    return {
      sectionNumber: sections.length > 1 ? idx + 2 : null,
      title: rawLabel.replace(/[:;]+$/, '').trim(),
      value: sec.value || ''
    };
  });

  const hasGenericSection = mapped.some(
    (s) => s.sectionNumber === 1 || /\bgeneric\s*name\b/i.test(s.title)
  );

  if (!hasGenericSection && cleanedGenericName && mapped.length > 0) {
    return [
      {
        sectionNumber: 1,
        title: 'Generic Name',
        value: cleanedGenericName
      },
      ...mapped
    ];
  }

  return mapped;
}

type ParsedSpecLine =
  | { type: 'subheading'; text: string }
  | { type: 'keyValue'; key: string; value: string }
  | { type: 'spec'; text: string };

function classifySpecLine(rawLine: string): ParsedSpecLine {
  const cleaned = rawLine.replace(/^[•●▪▫–—*]\s+/, '').replace(/^-\s+(?!\d)/, '').trim();
  if (!cleaned) return { type: 'spec', text: '' };

  if (/^[^:]{2,48}:\s*$/.test(cleaned)) {
    return { type: 'subheading', text: cleaned.slice(0, -1).trim() };
  }

  const colonMatch = cleaned.match(/^([^:]{2,48}):\s+(.+)$/);
  if (colonMatch) {
    const keyPart = colonMatch[1].trim();
    const valPart = colonMatch[2].trim();
    const isUrlOrRatio = /^(https?|ftp)$/i.test(keyPart) || /^\d+$/.test(keyPart);
    if (!isUrlOrRatio && valPart) {
      return { type: 'keyValue', key: keyPart, value: valPart };
    }
  }

  const words = cleaned.split(/\s+/);
  const looksLikeSubheading =
    cleaned.length <= 42 &&
    words.length >= 1 &&
    words.length <= 4 &&
    !/\d/.test(cleaned) &&
    !/[.,;()\/]/.test(cleaned) &&
    !/\b(should|must|shall|include|includes|including|with|without|minimum|maximum|less|more|than|have|has|built|equipped|provided|capable|suitable|standard|yes|no|optional|free|auto|automatic)\b/i.test(
      cleaned
    ) &&
    words.every((w) => /^[A-Z][a-zA-Z&-]*$/.test(w));

  if (looksLikeSubheading) {
    return { type: 'subheading', text: cleaned };
  }

  return { type: 'spec', text: cleaned };
}

export const NationalSpecView: React.FC<NationalSpecViewProps> = ({
  records = [],
  onUpdateRecord,
  onClearRecords,
  onSendToProcurementTeam,
  onNavigateToProcurementTeam,
  currentUserName = 'EPSS Equipment Planning Team',
  isAdmin = false
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [selectedSpecRecord, setSelectedSpecRecord] = useState<NationalSpecRecord | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [copiedSpec, setCopiedSpec] = useState(false);

  // Official Dispatch to Procurement Team (PMD) Modal State
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [dispatchSentRecord, setDispatchSentRecord] = useState<ProcurementTeamRecord | null>(null);
  const [dispatchRefNo, setDispatchRefNo] = useState('');
  const [dispatchSubject, setDispatchSubject] = useState('');
  const [dispatchDate, setDispatchDate] = useState('');
  const [dispatchAuthorizedPersonName, setDispatchAuthorizedPersonName] = useState('');
  const [dispatchAuthorizedPersonRole, setDispatchAuthorizedPersonRole] = useState('');
  const [dispatchRecipient, setDispatchRecipient] = useState('Procurement Team (PMD)');
  const [dispatchCoverNote, setDispatchCoverNote] = useState('');
  const [dispatchAttachedLetter, setDispatchAttachedLetter] = useState<ProcurementTeamAttachedLetter | undefined>(undefined);
  const [dispatchItems, setDispatchItems] = useState<ProcurementTeamItem[]>([]);

  // Editing state inside Full Specification modal
  const [isEditingModal, setIsEditingModal] = useState(false);
  const [editSn, setEditSn] = useState('');
  const [editItemName, setEditItemName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editSections, setEditSections] = useState<NationalSpecField[]>([]);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Fast O(1) index lookup for vertical spec grouping
  const recordIndexById = useMemo(() => {
    const map = new Map<string, number>();
    records.forEach((r, idx) => {
      if (r.id) map.set(r.id, idx);
    });
    return map;
  }, [records]);

  // Show only categorized items whenever categorized rows exist in the uploaded dataset
  const baseRecords = useMemo(() => {
    const categorized = records.filter(isCategorized);
    return categorized.length > 0 ? categorized : records;
  }, [records]);

  const facilityCounts = useMemo(() => {
    const counts: Record<FacilityCategoryKey, number> = {
      TH: 0,
      'PH&HC': 0,
      GH: 0
    };
    baseRecords.forEach((r) => {
      const tokens = extractFacilityCategoryTokens(r.category || '');
      tokens.forEach((t) => {
        counts[t] += 1;
      });
    });
    return counts;
  }, [baseRecords]);

  // Any additional category strings beyond TH / PH&HC / GH (if uploaded)
  const extraCategories = useMemo(() => {
    const set = new Set<string>();
    baseRecords.forEach((r) => {
      const cat = String(r.category || '').trim();
      if (!cat) return;
      if (extractFacilityCategoryTokens(cat).length === 0) {
        set.add(cat);
      }
    });
    return Array.from(set).sort();
  }, [baseRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return baseRecords.filter((r) => {
      const cat = String(r.category || '').trim();
      const matchesCat = matchesSelectedCategory(cat, selectedCategory);
      const matchesSearch =
        !q ||
        String(r.sn || '').toLowerCase().includes(q) ||
        r.itemName.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [baseRecords, searchQuery, selectedCategory]);

  const selectedIndex = useMemo(() => {
    if (!selectedSpecRecord) return -1;
    return filteredRecords.findIndex((r) => r.id === selectedSpecRecord.id);
  }, [filteredRecords, selectedSpecRecord]);

  // Extract full specification sections for whichever item is currently open
  const activeSpecSections = useMemo(() => {
    if (!selectedSpecRecord) return [];
    return extractSpecSectionsForRecord(selectedSpecRecord, records, recordIndexById);
  }, [selectedSpecRecord, records, recordIndexById]);

  const displaySpecSections = useMemo(() => {
    if (!selectedSpecRecord) return [];
    return buildNumberedDisplaySections(selectedSpecRecord, activeSpecSections);
  }, [selectedSpecRecord, activeSpecSections]);

  const openSpecModal = (rec: NationalSpecRecord, startInEditMode = false) => {
    const sections = extractSpecSectionsForRecord(rec, records, recordIndexById);
    setSelectedSpecRecord(rec);
    setEditSn(String(rec.sn ?? ''));
    setEditItemName(rec.itemName || '');
    setEditCategory(rec.category || '');
    setEditSections(sections.length > 0 ? sections.map((s) => ({ ...s })) : [{ label: '4. Technical Specifications', value: '' }]);
    setIsEditingModal(startInEditMode);
    setSavedNotice(null);
  };

  // Sync edit form whenever navigating Previous/Next while modal is open
  const navigateToRecord = (rec: NationalSpecRecord) => {
    openSpecModal(rec, false);
  };

  // Keyboard navigation inside Full Spec Modal (Escape when not typing)
  useEffect(() => {
    if (!selectedSpecRecord) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (e.key === 'Escape') {
        if (isEditingModal) {
          setIsEditingModal(false);
        } else {
          setSelectedSpecRecord(null);
        }
      } else if (!isTyping && !isEditingModal && e.key === 'ArrowLeft' && selectedIndex > 0) {
        navigateToRecord(filteredRecords[selectedIndex - 1]);
      } else if (!isTyping && !isEditingModal && e.key === 'ArrowRight' && selectedIndex >= 0 && selectedIndex < filteredRecords.length - 1) {
        navigateToRecord(filteredRecords[selectedIndex + 1]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSpecRecord, selectedIndex, filteredRecords, isEditingModal]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const allIds = filteredRecords.map((r) => r.id);
      setSelectedRecordIds(Array.from(new Set([...selectedRecordIds, ...allIds])));
    } else {
      const filteredIds = new Set(filteredRecords.map((r) => r.id));
      setSelectedRecordIds(selectedRecordIds.filter((id) => !filteredIds.has(id)));
    }
  };

  const openProcurementTeamDispatchModal = (targetRecords: NationalSpecRecord[]) => {
    if (targetRecords.length === 0) {
      showSavedFeedback('Select one or more items from the table checkboxes below, then click Send to PMD.');
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const randSuffix = Math.floor(100 + Math.random() * 900);
    setDispatchRefNo(`DMD-PROC-${new Date().getFullYear()}-${randSuffix}`);
    setDispatchSubject(
      targetRecords.length === 1
        ? `Procurement Request Received from DMD: ${targetRecords[0].itemName}`
        : `Procurement Request Received from DMD (${targetRecords.length} Items)`
    );
    setDispatchDate(todayStr);
    setDispatchAuthorizedPersonName(
      currentUserName && currentUserName !== 'EPSS Equipment Planning Team'
        ? currentUserName
        : 'Mosis (Biomedical Specialist)'
    );
    setDispatchAuthorizedPersonRole('DMD Directorate Lead / Biomedical Specialist');
    setDispatchRecipient('Procurement Team (PMD)');
    setDispatchCoverNote(
      'Enclosed please find the officially selected National Specification medical equipment items transmitted from the Directorate of Medical Devices (DMD) to the Procurement Team for procurement requisition processing.'
    );
    setDispatchAttachedLetter(undefined);
    setDispatchSentRecord(null);

    const mappedItems: ProcurementTeamItem[] = targetRecords.map((rec, idx) => {
      const sections = extractSpecSectionsForRecord(rec, records, recordIndexById);
      return {
        id: `pt-item-${Date.now()}-${idx}`,
        nationalSpecId: rec.id,
        sn: rec.sn || idx + 1,
        itemName: rec.itemName,
        category: rec.category || 'General',
        quantity: 1,
        unit: 'PCS',
        remarks: '',
        fullSpecification:
          rec.fullSpecification ||
          sections.map((s) => `${s.label}:\n${s.value}`).join('\n\n'),
        specFields: sections
      };
    });
    setDispatchItems(mappedItems);
    setDispatchModalOpen(true);
  };

  const handleSendSelectedToPmd = () => {
    if (selectedRecordIds.length === 0) {
      showSavedFeedback('Select one or more items from the table checkboxes below, then click SEND TO PMD.');
      return;
    }
    const itemsToSend = baseRecords.filter((r) => selectedRecordIds.includes(r.id));
    openProcurementTeamDispatchModal(itemsToSend);
  };

  const handleDispatchLetterUpload = (file: File | null) => {
    if (!file) return;
    const sizeText =
      file.size < 1024
        ? `${file.size} B`
        : file.size < 1024 * 1024
        ? `${(file.size / 1024).toFixed(1)} KB`
        : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
    const reader = new FileReader();
    reader.onload = () => {
      setDispatchAttachedLetter({
        fileName: file.name,
        fileUrl: String(reader.result || ''),
        mimeType: file.type || 'application/octet-stream',
        fileSize: sizeText,
        uploadedAt: new Date().toISOString()
      });
    };
    reader.readAsDataURL(file);
  };

  const buildDraftDispatchRecord = (): ProcurementTeamRecord => ({
    id: `dmd-proc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    referenceNo: dispatchRefNo.trim() || `DMD-PROC-${Date.now()}`,
    subject: dispatchSubject.trim() || 'Procurement Request Received from DMD',
    dispatchDate: dispatchDate || new Date().toISOString().split('T')[0],
    recipientTeam: dispatchRecipient.trim() || 'Procurement Team (PMD)',
    sentBy: currentUserName && currentUserName !== 'EPSS Equipment Planning Team' ? currentUserName : 'Directorate of Medical Devices (DMD)',
    authorizedPersonName: dispatchAuthorizedPersonName.trim() || (currentUserName && currentUserName !== 'EPSS Equipment Planning Team' ? currentUserName : 'Mosis (Biomedical Specialist)'),
    authorizedPersonRole: dispatchAuthorizedPersonRole.trim() || 'DMD Directorate Lead / Biomedical Specialist',
    coverNote: dispatchCoverNote.trim(),
    status: 'Sent to Procurement Team',
    items: dispatchItems,
    attachedLetter: dispatchAttachedLetter,
    createdAt: new Date().toISOString()
  });

  const handleConfirmSendToProcurementTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (dispatchItems.length === 0) return;
    const record = buildDraftDispatchRecord();
    if (onSendToProcurementTeam) {
      onSendToProcurementTeam(record);
    }
    setDispatchSentRecord(record);
    setSelectedRecordIds([]);
    showSavedFeedback(`Recorded ${record.items.length} item(s) in Procurement Received From DMD (${record.referenceNo}).`);
  };

  const showSavedFeedback = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2600);
  };

  const handleQuickCategoryToggle = (catKey: FacilityCategoryKey) => {
    if (!selectedSpecRecord || !onUpdateRecord) return;
    const nextCat = toggleFacilityCategoryString(selectedSpecRecord.category || '', catKey);
    const preservedSections = extractSpecSectionsForRecord(selectedSpecRecord, records, recordIndexById);
    const updatedRecord: NationalSpecRecord = {
      ...selectedSpecRecord,
      category: nextCat,
      specFields: preservedSections,
      fullSpecification:
        selectedSpecRecord.fullSpecification ||
        preservedSections.map((f) => `${f.label}: ${f.value}`).join('\n')
    };
    onUpdateRecord(updatedRecord);
    setSelectedSpecRecord(updatedRecord);
    setEditCategory(nextCat);
    showSavedFeedback(nextCat ? `Category updated to "${nextCat}"` : 'Category cleared');
  };

  const handleSaveModalEdits = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedSpecRecord || !onUpdateRecord) return;

    const cleanedSections = editSections
      .map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
      .filter((s) => s.label !== '' || s.value !== '');

    const updatedRecord: NationalSpecRecord = {
      ...selectedSpecRecord,
      sn: editSn.trim() || selectedSpecRecord.sn,
      itemName: editItemName.trim() || selectedSpecRecord.itemName,
      category: editCategory.trim(),
      specFields: cleanedSections,
      fullSpecification: cleanedSections
        .map((f) => (f.value ? `${f.label}:\n${f.value}` : `${f.label}:`))
        .join('\n\n')
    };

    onUpdateRecord(updatedRecord);
    setSelectedSpecRecord(updatedRecord);
    setIsEditingModal(false);
    showSavedFeedback('Specification & category saved');
  };

  const handleExportCSV = () => {
    const rows = filteredRecords.map((r) => {
      const obj: Record<string, any> = {
        'S/N': r.sn,
        'Item Name': r.itemName,
        'Category': r.category || 'Uncategorized'
      };
      const sections = extractSpecSectionsForRecord(r, records, recordIndexById);
      sections.forEach((f) => {
        obj[f.label] = f.value;
      });
      return obj;
    });
    downloadCSV(`EPSS_National_Spec_${selectedCategory}_${new Date().toISOString().split('T')[0]}.csv`, rows);
  };

  const handleCopyFullSpec = () => {
    if (!selectedSpecRecord) return;
    const lines: string[] = [
      `S/N: ${selectedSpecRecord.sn}`,
      `Item Name: ${selectedSpecRecord.itemName}`,
      `Category: ${selectedSpecRecord.category || 'Uncategorized'}`,
      ''
    ];
    if (displaySpecSections.length > 0) {
      displaySpecSections.forEach((f) => {
        const heading = f.sectionNumber ? `${f.sectionNumber}. ${f.title}` : f.title;
        lines.push(`${heading}:\n${f.value || '—'}\n`);
      });
    } else if (selectedSpecRecord.fullSpecification) {
      lines.push(selectedSpecRecord.fullSpecification);
    }
    try {
      navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSpec(true);
      setTimeout(() => setCopiedSpec(false), 2000);
    } catch {}
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Header Bar */}
      <div className="bg-white border border-slate-200 rounded-none px-5 py-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-emerald-600 text-white rounded-none flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              National Spec
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {formatNumber(filteredRecords.length)} of {formatNumber(baseRecords.length)} items
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {baseRecords.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSendSelectedToPmd}
                className={`px-4 py-2 rounded-none text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  selectedRecordIds.length > 0
                    ? 'bg-amber-500 hover:bg-amber-600 text-white'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
                }`}
                title="Select items below and click to send to PMD"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {selectedRecordIds.length > 0
                    ? `SEND TO PMD (${selectedRecordIds.length})`
                    : 'SEND TO PMD'}
                </span>
              </button>
              {selectedRecordIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedRecordIds([])}
                  className="px-3 py-2 rounded-none bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {baseRecords.length > 0 && (
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-4 py-2 rounded-none bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}

          {isAdmin && records.length > 0 && onClearRecords && (
            confirmClearAll ? (
              <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-none px-2.5 py-1">
                <span className="text-xs font-bold text-rose-800">Clear all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearRecords();
                    setConfirmClearAll(false);
                    setSelectedSpecRecord(null);
                  }}
                  className="px-2 py-1 rounded-none bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-1 rounded-none bg-white border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="p-2 rounded-none bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-600 transition cursor-pointer"
                title="Clear National Spec records"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          )}
        </div>
      </div>

      {savedNotice && !selectedSpecRecord && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-none text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{savedNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Compact Filter Toolbar: Category Dropdown + Search */}
      <div className="bg-white border border-slate-200 rounded-none p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          {/* Category Filter Dropdown */}
          <div className="relative min-w-[230px]">
            <Filter className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full pl-8 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-none text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-emerald-600 focus:bg-white cursor-pointer"
            >
              <option value="all">
                All Categories ({formatNumber(baseRecords.length)})
              </option>
              {FACILITY_CATEGORY_DEFS.map((catDef) => (
                <option key={catDef.key} value={catDef.key}>
                  {catDef.label} — {catDef.fullTitle} ({formatNumber(facilityCounts[catDef.key])})
                </option>
              ))}
              {extraCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search S/N or item name..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-none text-xs text-slate-900 placeholder-slate-400 focus:outline-hidden focus:border-emerald-600 focus:bg-white"
            />
          </div>

          {(searchQuery || selectedCategory !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="px-3 py-2 rounded-none bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Crisp Smart Square Columns Table */}
      <div className="bg-white border border-slate-300 rounded-none shadow-2xs overflow-hidden">
        <div className="overflow-x-auto max-h-[680px]">
          <table className="w-full text-left border-collapse text-xs text-slate-800">
            <thead className="bg-[#0f172a] text-slate-100 font-bold uppercase text-[11px] tracking-wider sticky top-0 z-10 select-none border-b border-slate-700">
              <tr>
                <th className="py-3 px-3 border-r border-slate-700/80 w-12 text-center">
                  <input
                    type="checkbox"
                    checked={filteredRecords.length > 0 && filteredRecords.every((r) => selectedRecordIds.includes(r.id))}
                    onChange={handleSelectAll}
                    className="rounded-none text-amber-500 focus:ring-amber-400 cursor-pointer w-3.5 h-3.5"
                    title="Select all visible items"
                  />
                </th>
                <th className="py-3 px-3 border-r border-slate-700/80 w-16 text-center font-mono">
                  S/N
                </th>
                <th className="py-3 px-4 border-r border-slate-700/80 min-w-[320px]">
                  Item Name
                </th>
                <th className="py-3 px-4 border-r border-slate-700/80 w-44">
                  Category
                </th>
                {onUpdateRecord && (
                  <th className="py-3 px-3 w-24 text-center">
                    Action
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={onUpdateRecord ? 5 : 4} className="py-16 px-4 text-center text-slate-500">
                    <ShieldCheck className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
                    <p className="text-sm font-bold text-slate-700">
                      {records.length === 0
                        ? 'No National Spec Data Uploaded Yet'
                        : selectedCategory !== 'all'
                        ? `No Items Found in ${selectedCategory}`
                        : 'No Matching Items'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec, idx) => {
                  const isChecked = selectedRecordIds.includes(rec.id);
                  const cleanName = formatCleanItemName(rec.itemName);
                  return (
                    <tr
                      key={rec.id || idx}
                      onClick={() => openSpecModal(rec, false)}
                      onDoubleClick={() => openSpecModal(rec, false)}
                      className={`cursor-pointer select-none transition-colors ${
                        isChecked
                          ? 'bg-amber-50/80'
                          : selectedSpecRecord?.id === rec.id
                          ? 'bg-emerald-50'
                          : 'odd:bg-white even:bg-slate-50/45 hover:bg-emerald-50/60'
                      }`}
                    >
                      <td
                        className="py-2.5 px-3 border-r border-slate-200 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            e.stopPropagation();
                            setSelectedRecordIds((prev) =>
                              e.target.checked ? [...prev, rec.id] : prev.filter((id) => id !== rec.id)
                            );
                          }}
                          className="rounded-none text-amber-500 focus:ring-amber-400 cursor-pointer w-3.5 h-3.5"
                        />
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono font-semibold text-slate-600 tabular-nums">
                        {rec.sn || idx + 1}
                      </td>
                      <td className="py-2.5 px-4 border-r border-slate-200 font-semibold text-slate-900">
                        {cleanName}
                      </td>
                      <td className="py-2.5 px-4 border-r border-slate-200">
                        {renderCategoryBadges(rec.category)}
                      </td>
                      {onUpdateRecord && (
                        <td
                          className="py-2 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openSpecModal(rec, true);
                            }}
                            className="px-3 py-1.5 rounded-none bg-white hover:bg-slate-900 text-slate-700 hover:text-white border border-slate-300 hover:border-slate-900 text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Full Specification & Inline Edit Modal */}
      {selectedSpecRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedSpecRecord(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-[#0b132b] px-6 py-4 text-white flex items-start justify-between gap-4 border-b border-slate-800">
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2.5 bg-emerald-500/20 border border-emerald-500/30 rounded-xl text-emerald-400 shrink-0 mt-0.5">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-emerald-300 tabular-nums">
                    <span className="font-semibold">S/N #{selectedSpecRecord.sn}</span>
                    <span className="text-slate-500" aria-hidden="true">&middot;</span>
                    <span className="text-white font-semibold">
                      Category: {selectedSpecRecord.category || 'Uncategorized'}
                    </span>
                    {displaySpecSections.length > 0 && (
                      <>
                        <span className="text-slate-500" aria-hidden="true">&middot;</span>
                        <span className="text-slate-300">
                          {displaySpecSections.length} specification section{displaySpecSections.length === 1 ? '' : 's'}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-white mt-1 leading-snug">
                    {formatCleanItemName(selectedSpecRecord.itemName)}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onUpdateRecord && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isEditingModal) {
                        openSpecModal(selectedSpecRecord, true);
                      } else {
                        setIsEditingModal(false);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      isEditingModal
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{isEditingModal ? 'Cancel Edit' : 'Edit Sections'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedSpecRecord(null)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Quick Category Change & Save Feedback Bar */}
            {onUpdateRecord && (
              <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Category Change:
                  </span>
                  {FACILITY_CATEGORY_DEFS.map((catDef) => {
                    const activeTokens = extractFacilityCategoryTokens(
                      isEditingModal ? editCategory : selectedSpecRecord.category || ''
                    );
                    const isSelected = activeTokens.includes(catDef.key);
                    return (
                      <button
                        key={catDef.key}
                        type="button"
                        title={`Toggle ${catDef.fullTitle} (${catDef.key})`}
                        onClick={() => {
                          if (isEditingModal) {
                            setEditCategory((prev) => toggleFacilityCategoryString(prev, catDef.key));
                          } else {
                            handleQuickCategoryToggle(catDef.key);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? catDef.activeClass
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                        <span>{catDef.label}</span>
                      </button>
                    );
                  })}
                </div>

                {savedNotice && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                    <Check className="w-3.5 h-3.5" />
                    <span>{savedNotice}</span>
                  </span>
                )}
              </div>
            )}

            {/* Modal Specification Body (View Mode vs Edit Sections Mode) */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 text-xs bg-slate-50/70">
              {isEditingModal ? (
                <form id="national-spec-edit-form" onSubmit={handleSaveModalEdits} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">S/N</label>
                      <input
                        type="text"
                        value={editSn}
                        onChange={(e) => setEditSn(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-xs focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Generic / Item Name</label>
                      <input
                        type="text"
                        required
                        value={editItemName}
                        onChange={(e) => setEditItemName(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Category (e.g. TH, PH&amp;HC, GH)</label>
                      <input
                        type="text"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        placeholder="TH, PH&HC, GH"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Specification Sections ({editSections.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() =>
                          setEditSections((prev) => [
                            ...prev,
                            { label: `${prev.length + 2}. Additional Section`, value: '' }
                          ])
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Section</span>
                      </button>
                    </div>

                    {editSections.map((sec, sIdx) => (
                      <div key={sIdx} className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2 shadow-2xs">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={sec.label}
                            onChange={(e) =>
                              setEditSections((prev) =>
                                prev.map((item, idx) => (idx === sIdx ? { ...item, label: e.target.value } : item))
                              )
                            }
                            placeholder="Section Heading (e.g. 4. Technical Specifications)"
                            className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-emerald-900 focus:bg-white focus:outline-none focus:border-emerald-600"
                          />
                          {editSections.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditSections((prev) => prev.filter((_, idx) => idx !== sIdx))
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Remove section"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <textarea
                          rows={Math.min(8, Math.max(2, sec.value.split('\n').length))}
                          value={sec.value}
                          onChange={(e) =>
                            setEditSections((prev) =>
                              prev.map((item, idx) => (idx === sIdx ? { ...item, value: e.target.value } : item))
                            )
                          }
                          placeholder="Enter full technical specifications for this section..."
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 leading-relaxed focus:bg-white focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    ))}
                  </div>
                </form>
              ) : displaySpecSections.length > 0 ? (
                <div className="space-y-4">
                  {displaySpecSections.map((field, fIdx) => {
                    const lines = (field.value || '')
                      .split(/\r?\n/)
                      .map((l) => l.trim())
                      .filter(Boolean);

                    return (
                      <div
                        key={fIdx}
                        className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs"
                      >
                        {/* Section Title Header (Counted only by Section 1–12) */}
                        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center gap-2.5">
                          {field.sectionNumber !== null && (
                            <span className="w-6 h-6 rounded-md bg-emerald-600 text-white font-mono tabular-nums text-xs font-bold flex items-center justify-center shrink-0">
                              {field.sectionNumber}
                            </span>
                          )}
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                            {field.title}
                          </h4>
                        </div>

                        {/* Individual Line Rows (Clean, unnumbered text rows) */}
                        {lines.length > 0 ? (
                          <div className="divide-y divide-slate-100">
                            {lines.map((rawLine, lIdx) => {
                              const parsed = classifySpecLine(rawLine);

                              if (parsed.type === 'subheading') {
                                return (
                                  <div
                                    key={lIdx}
                                    className="px-4 py-2 bg-emerald-50/55 text-[12.5px] font-bold text-emerald-950 tracking-tight"
                                  >
                                    {parsed.text}
                                  </div>
                                );
                              }

                              if (parsed.type === 'keyValue') {
                                return (
                                  <div
                                    key={lIdx}
                                    className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 odd:bg-white even:bg-slate-50/50 hover:bg-emerald-50/25 transition-colors"
                                  >
                                    <div className="text-[13px] font-semibold text-slate-700 sm:w-56 shrink-0">
                                      {parsed.key}
                                    </div>
                                    <div className="text-[13px] font-medium text-slate-900 leading-relaxed flex-1">
                                      {parsed.value}
                                    </div>
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={lIdx}
                                  className="px-4 py-2.5 odd:bg-white even:bg-slate-50/50 hover:bg-emerald-50/25 transition-colors"
                                >
                                  <div className="text-[13px] text-slate-800 leading-relaxed">
                                    {parsed.text}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="px-4 py-3 text-xs text-slate-400 italic">
                            No specification details listed in this section.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center text-slate-500 space-y-2">
                  <p>No additional specification lines were found for this item in the uploaded file.</p>
                  {onUpdateRecord && (
                    <button
                      type="button"
                      onClick={() => openSpecModal(selectedSpecRecord, true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Add Specifications</span>
                    </button>
                  )}
                </div>
              )}

              {selectedSpecRecord.sourceFile && (
                <div className="text-[11px] text-slate-400 font-mono">
                  Source file: {selectedSpecRecord.sourceFile}
                </div>
              )}
            </div>

            {/* Modal Footer: One-by-One Navigation, Copy & Save */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedIndex <= 0}
                  onClick={() => selectedIndex > 0 && navigateToRecord(filteredRecords[selectedIndex - 1])}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition ${
                    selectedIndex > 0
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer'
                      : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums px-1">
                  {selectedIndex >= 0 ? `${selectedIndex + 1} / ${filteredRecords.length}` : 'Filtered'}
                </span>
                <button
                  type="button"
                  disabled={selectedIndex < 0 || selectedIndex >= filteredRecords.length - 1}
                  onClick={() =>
                    selectedIndex >= 0 &&
                    selectedIndex < filteredRecords.length - 1 &&
                    navigateToRecord(filteredRecords[selectedIndex + 1])
                  }
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition ${
                    selectedIndex >= 0 && selectedIndex < filteredRecords.length - 1
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer'
                      : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                {isEditingModal ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsEditingModal(false)}
                      className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      form="national-spec-edit-form"
                      className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openProcurementTeamDispatchModal([selectedSpecRecord])}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                      title="Prepare official dossier for PMD"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>SEND TO PMD</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyFullSpec}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedSpec ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSpec ? 'Copied' : 'Copy Spec'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedSpecRecord(null)}
                      className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Close
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Official Procurement Team Dispatch & Attached Letter Modal */}
      {dispatchModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDispatchModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-[#0b132b] px-6 py-4 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="p-2 rounded-xl bg-amber-500 text-white shadow-xs shrink-0">
                  <Send className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-base font-bold truncate">
                    {dispatchSentRecord
                      ? `Recorded in Procurement Received From DMD — ${dispatchSentRecord.referenceNo}`
                      : `Record Spec List in Procurement Received From DMD (${dispatchItems.length})`}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDispatchModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dispatchSentRecord ? (
              (() => {
                const summaryText = buildOfficialDispatchSummaryText(dispatchSentRecord);
                return (
                  <div className="p-6 space-y-5 overflow-y-auto">
                    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          <Check className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-emerald-950">
                            Recorded in "Procurement Received From DMD" Dossiers!
                          </p>
                          <p className="text-xs text-emerald-700">
                            {dispatchSentRecord.items.length} item(s) saved under Dossier {dispatchSentRecord.referenceNo}
                            {dispatchSentRecord.authorizedPersonName
                              ? ` • Authorized by ${dispatchSentRecord.authorizedPersonName}${dispatchSentRecord.authorizedPersonRole ? ` (${dispatchSentRecord.authorizedPersonRole})` : ''}`
                              : ''}
                            {dispatchSentRecord.attachedLetter
                              ? ` with attached letter "${dispatchSentRecord.attachedLetter.fileName}".`
                              : '.'}
                          </p>
                        </div>
                      </div>
                      {onNavigateToProcurementTeam && (
                        <button
                          type="button"
                          onClick={() => {
                            setDispatchModalOpen(false);
                            onNavigateToProcurementTeam();
                          }}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <span>Open Procurement Received From DMD</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs font-mono text-slate-800 whitespace-pre-line max-h-64 overflow-y-auto leading-relaxed">
                      {summaryText}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <a
                        href={`https://api.whatsapp.com/send?text=${encodeURIComponent(summaryText)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-sm cursor-pointer"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>Send via WhatsApp</span>
                      </a>
                      <a
                        href={`mailto:procurement@epss.gov.et?subject=${encodeURIComponent(`${dispatchSentRecord.referenceNo} — ${dispatchSentRecord.subject}`)}&body=${encodeURIComponent(summaryText)}`}
                        className="px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-sm cursor-pointer"
                      >
                        <Mail className="w-4 h-4" />
                        <span>Send via Email</span>
                      </a>
                    </div>

                    <div className="flex justify-end pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setDispatchModalOpen(false)}
                        className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : (
              <form onSubmit={handleConfirmSendToProcurementTeam} className="flex-1 flex flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                  {/* Letter Metadata Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                        Official Letter Ref No.
                      </label>
                      <input
                        type="text"
                        required
                        value={dispatchRefNo}
                        onChange={(e) => setDispatchRefNo(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-hidden focus:border-amber-500 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                        Dispatch Date
                      </label>
                      <input
                        type="date"
                        required
                        value={dispatchDate}
                        onChange={(e) => setDispatchDate(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-amber-500 focus:bg-white"
                      />
                    </div>

                    {/* Authorized Person Name */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1 flex items-center justify-between">
                        <span>Authorized Person Name</span>
                        <span className="text-[10px] text-amber-600 font-normal">DMD Signatory</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={dispatchAuthorizedPersonName}
                        onChange={(e) => setDispatchAuthorizedPersonName(e.target.value)}
                        placeholder="e.g. Mosis (Biomedical Specialist)"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-amber-500 focus:bg-white"
                      />
                    </div>

                    {/* Authorized Person Role */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1 flex items-center justify-between">
                        <span>Authorized Person Role</span>
                        <span className="text-[10px] text-slate-400 font-normal">Designation / Title</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={dispatchAuthorizedPersonRole}
                        onChange={(e) => setDispatchAuthorizedPersonRole(e.target.value)}
                        placeholder="e.g. DMD Directorate Lead / Biomedical Specialist"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-amber-500 focus:bg-white"
                      />
                      <div className="flex flex-wrap items-center gap-1 mt-1.5">
                        {['DMD Director', 'Lead Biomedical Engineer', 'Medical Device Specialist', 'Planning Team Lead'].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setDispatchAuthorizedPersonRole(r)}
                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 hover:bg-amber-100 hover:text-amber-900 text-slate-600 border border-slate-200 transition cursor-pointer"
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                        Recipient Team
                      </label>
                      <input
                        type="text"
                        required
                        value={dispatchRecipient}
                        onChange={(e) => setDispatchRecipient(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-amber-500 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                        Subject / Title
                      </label>
                      <input
                        type="text"
                        required
                        value={dispatchSubject}
                        onChange={(e) => setDispatchSubject(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-amber-500 focus:bg-white"
                      />
                    </div>
                  </div>

                  {/* Official Attached Letter Upload */}
                  <div className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                          <Paperclip className="w-4 h-4 text-indigo-600" />
                          <span>Attach Official Letter (PDF, Word, or Scanned Image)</span>
                        </p>
                      </div>
                      <label className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{dispatchAttachedLetter ? 'Change Letter' : 'Attach Letter File'}</span>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            handleDispatchLetterUpload(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    {dispatchAttachedLetter && (
                      <div className="flex items-center justify-between bg-white border border-indigo-200 rounded-xl px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                          <span className="font-bold text-slate-900 truncate">{dispatchAttachedLetter.fileName}</span>
                          <span className="text-[11px] font-mono text-slate-500 shrink-0">
                            ({dispatchAttachedLetter.fileSize})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDispatchAttachedLetter(undefined)}
                          className="text-rose-600 hover:text-rose-700 text-[11px] font-bold cursor-pointer ml-2"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Cover Note */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Official Cover Note
                    </label>
                    <textarea
                      rows={2}
                      value={dispatchCoverNote}
                      onChange={(e) => setDispatchCoverNote(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:border-amber-500 focus:bg-white"
                    />
                  </div>

                  {/* Selected Items Preview & Quantity Editor */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-100 px-3.5 py-2 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        Selected Equipment Items ({dispatchItems.length})
                      </span>
                    </div>
                    <div className="max-h-56 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200 sticky top-0">
                          <tr>
                            <th className="py-2 px-3 w-12 text-center">S/N</th>
                            <th className="py-2 px-3">Item Name</th>
                            <th className="py-2 px-3 w-28">Category</th>
                            <th className="py-2 px-3 w-24 text-center">Qty</th>
                            <th className="py-2 px-3 w-44">Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {dispatchItems.map((it, idx) => (
                            <tr key={it.id} className="hover:bg-slate-50">
                              <td className="py-2 px-3 text-center font-mono font-bold text-slate-700">{it.sn}</td>
                              <td className="py-2 px-3 font-semibold text-slate-900">{it.itemName}</td>
                              <td className="py-2 px-3">{renderCategoryBadges(it.category)}</td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  min={1}
                                  value={it.quantity}
                                  onChange={(e) => {
                                    const qty = Math.max(1, parseInt(e.target.value || '1', 10) || 1);
                                    setDispatchItems((prev) =>
                                      prev.map((row, rIdx) => (rIdx === idx ? { ...row, quantity: qty } : row))
                                    );
                                  }}
                                  className="w-20 px-2 py-1 border border-slate-300 rounded text-center font-mono font-bold text-slate-900"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="text"
                                  value={it.remarks || ''}
                                  placeholder="Optional note..."
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDispatchItems((prev) =>
                                      prev.map((row, rIdx) => (rIdx === idx ? { ...row, remarks: val } : row))
                                    );
                                  }}
                                  className="w-full px-2 py-1 border border-slate-300 rounded text-xs text-slate-800"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <a
                      href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                        buildOfficialDispatchSummaryText(buildDraftDispatchRecord())
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                    <a
                      href={`mailto:procurement@epss.gov.et?subject=${encodeURIComponent(
                        `${dispatchRefNo} — ${dispatchSubject}`
                      )}&body=${encodeURIComponent(buildOfficialDispatchSummaryText(buildDraftDispatchRecord()))}`}
                      className="px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email</span>
                    </a>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDispatchModalOpen(false)}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>SEND TO PMD</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
