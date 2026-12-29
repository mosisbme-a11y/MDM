import React, { useMemo } from 'react';
import * as XLSX from 'xlsx';
import { Download, Copy, Check } from 'lucide-react';
import { NationalSpecField } from '../types';

export interface SpecExcelSection {
  sectionNumber?: number | null;
  title: string;
  value: string;
}

type ExcelRow =
  | { kind: 'meta'; rowNo: number; label: string; value: string }
  | { kind: 'section'; rowNo: number; badge: string; title: string }
  | { kind: 'subheading'; rowNo: number; text: string }
  | { kind: 'kv'; rowNo: number; key: string; value: string; qty?: string }
  | { kind: 'item'; rowNo: number; text: string; qty?: string }
  | { kind: 'empty'; rowNo: number; text: string };

const NAMED_HEADING_RE =
  /^(?:\d{1,2}\.\s*)?(GENERIC\s+NAME|GMDN\s*\/\s*UMDN(?:\s+NAME\/CODE)?|CLINICAL\s+PURPOSE(?:\s*\/\s*DESCRIPTION)?|TECHNICAL\s+SPECIFICATIONS?|SYSTEM\s+CONFIGURATION(?:[,\s]+ACCESSORIES)?(?:[,\s]+SPARES)?|OPERATING\s+ENVIRONMENT|UTILITY\s+REQUIREMENTS?|STANDARDS?\s+AND\s+SAFETY(?:\s+REQUIREMENTS?)?|INSTALLATION(?:\s*\/\s*TRAINING(?:\s*\/\s*COMMISSIONING)?)?|WARRANTY(?:\s+AND\s+AFTER\s+SALE\s+SERVICE)?|DOCUMENTATION|PACKAGING\s+AND\s+LABELING)\s*[:;]?\s*(.*)$/i;

function splitLabelHeading(rawLabel: string): { badge: string; title: string } {
  const cleaned = String(rawLabel || '').trim().replace(/[:;]+$/, '');
  const m = cleaned.match(/^(\d{1,2})\.\s*(.+)$/);
  if (m) {
    return { badge: m[1], title: m[2].trim() };
  }
  return { badge: '', title: cleaned };
}

function parseRawSpecificationIntoSections(rawText: string): SpecExcelSection[] {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const sections: Array<{ sectionNumber: number | null; title: string; lines: string[] }> = [];
  let current: { sectionNumber: number | null; title: string; lines: string[] } | null = null;

  for (const line of lines) {
    const namedMatch = line.match(NAMED_HEADING_RE);
    if (namedMatch) {
      const prefixNumMatch = line.match(/^(\d{1,2})\.\s*/);
      current = {
        sectionNumber: prefixNumMatch ? parseInt(prefixNumMatch[1], 10) : null,
        title: namedMatch[1].replace(/[:;]+$/, '').trim(),
        lines: namedMatch[2]?.trim() ? [namedMatch[2].trim()] : []
      };
      sections.push(current);
      continue;
    }

    const numMatch = line.match(/^(\d{1,2})\.\s*([^:;]{3,75}?)\s*(?:[:;]\s*(.*))?$/);
    if (numMatch) {
      const secNum = parseInt(numMatch[1], 10);
      const heading = numMatch[2].trim();
      if (secNum >= 1 && secNum <= 25 && /[a-zA-Z]{3,}/.test(heading)) {
        current = {
          sectionNumber: secNum,
          title: heading,
          lines: numMatch[3]?.trim() ? [numMatch[3].trim()] : []
        };
        sections.push(current);
        continue;
      }
    }

    if (!current) {
      current = { sectionNumber: null, title: 'Specification Details', lines: [] };
      sections.push(current);
    }
    current.lines.push(line);
  }

  return sections.map((s) => ({
    sectionNumber: s.sectionNumber,
    title: s.title,
    value: s.lines.join('\n')
  }));
}

function classifyExcelSpecLine(rawLine: string):
  | { kind: 'subheading'; text: string }
  | { kind: 'kv'; key: string; value: string }
  | { kind: 'qtyItem'; qty: string; text: string }
  | { kind: 'item'; text: string } {
  const cleaned = rawLine
    .replace(/^[•●▪▫–—*]\s+/, '')
    .replace(/^-\s+(?!\d)/, '')
    .trim();

  if (!cleaned) return { kind: 'item', text: '' };

  // Trailing colon -> subheading
  if (/^[^:]{2,52}:\s*$/.test(cleaned)) {
    return { kind: 'subheading', text: cleaned.slice(0, -1).trim() };
  }

  // Quantity-prefixed line items like "2x Towel clip forceps", "4 x Retractor...", "2 pcs Gallipots"
  const qtyXMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*[xX×]\s+([A-Za-z].+)$/);
  if (qtyXMatch) {
    return {
      kind: 'qtyItem',
      qty: qtyXMatch[1],
      text: qtyXMatch[2].trim()
    };
  }
  const qtyUnitMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s+(pcs?|nos?|sets?|pairs?|units?|each)\s+([A-Za-z].+)$/i);
  if (qtyUnitMatch) {
    return {
      kind: 'qtyItem',
      qty: `${qtyUnitMatch[1]} ${qtyUnitMatch[2]}`,
      text: qtyUnitMatch[3].trim()
    };
  }

  // Key : Value lines (allow optional space before colon like "Material Type : Stainless-steel 316")
  const colonMatch = cleaned.match(/^([^:]{2,52}?)\s*:\s+(.+)$/);
  if (colonMatch) {
    const keyPart = colonMatch[1].trim();
    const valPart = colonMatch[2].trim();
    const isUrlOrRatio = /^(https?|ftp)$/i.test(keyPart) || /^\d+$/.test(keyPart);
    if (!isUrlOrRatio && valPart) {
      return { kind: 'kv', key: keyPart, value: valPart };
    }
  }

  // Short Title-Case subheading with no numbers/punctuation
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
    return { kind: 'subheading', text: cleaned };
  }

  return { kind: 'item', text: cleaned };
}

export interface SpecExcelSheetProps {
  itemName: string;
  sn?: string | number;
  category?: string;
  referenceNo?: string;
  sections?: SpecExcelSection[];
  specFields?: NationalSpecField[];
  fullSpecification?: string;
  sourceFile?: string;
  showExportToolbar?: boolean;
  onCopy?: () => void;
  copied?: boolean;
}

export const SpecExcelSheet: React.FC<SpecExcelSheetProps> = ({
  itemName,
  sn,
  category,
  referenceNo,
  sections,
  specFields,
  fullSpecification,
  sourceFile,
  showExportToolbar = true,
  onCopy,
  copied = false
}) => {
  const effectiveSections = useMemo<SpecExcelSection[]>(() => {
    if (sections && sections.length > 0) return sections;
    if (specFields && specFields.length > 0) {
      return specFields.map((sf) => {
        const { badge, title } = splitLabelHeading(sf.label);
        return {
          sectionNumber: badge ? parseInt(badge, 10) : null,
          title: title || sf.label,
          value: sf.value || ''
        };
      });
    }
    if (fullSpecification && fullSpecification.trim()) {
      return parseRawSpecificationIntoSections(fullSpecification);
    }
    return [];
  }, [sections, specFields, fullSpecification]);

  const { rows, hasQtyValues, hasKeyValues } = useMemo(() => {
    const out: ExcelRow[] = [];
    let rowNo = 1;
    let foundQty = false;
    let foundKv = false;

    if (sn !== undefined && String(sn).trim() !== '') {
      out.push({ kind: 'meta', rowNo: rowNo++, label: 'S/N', value: String(sn) });
    }
    if (referenceNo) {
      out.push({ kind: 'meta', rowNo: rowNo++, label: 'Reference No', value: referenceNo });
    }
    out.push({ kind: 'meta', rowNo: rowNo++, label: 'Item Name', value: itemName || '—' });
    if (category) {
      out.push({ kind: 'meta', rowNo: rowNo++, label: 'Category', value: category });
    }

    effectiveSections.forEach((sec) => {
      const badge =
        sec.sectionNumber !== null && sec.sectionNumber !== undefined
          ? String(sec.sectionNumber)
          : '';
      out.push({
        kind: 'section',
        rowNo: rowNo++,
        badge,
        title: sec.title || 'Specification'
      });

      const lines = (sec.value || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length === 0 || (lines.length === 1 && (lines[0] === '—' || lines[0] === '-'))) {
        out.push({ kind: 'empty', rowNo: rowNo++, text: '—' });
        return;
      }

      lines.forEach((rawLine) => {
        const parsed = classifyExcelSpecLine(rawLine);
        if (parsed.kind === 'subheading') {
          out.push({ kind: 'subheading', rowNo: rowNo++, text: parsed.text });
        } else if (parsed.kind === 'kv') {
          foundKv = true;
          out.push({ kind: 'kv', rowNo: rowNo++, key: parsed.key, value: parsed.value });
        } else if (parsed.kind === 'qtyItem') {
          foundQty = true;
          out.push({ kind: 'item', rowNo: rowNo++, text: parsed.text, qty: parsed.qty });
        } else if (parsed.text) {
          out.push({ kind: 'item', rowNo: rowNo++, text: parsed.text });
        }
      });
    });

    return { rows: out, hasQtyValues: foundQty, hasKeyValues: foundKv };
  }, [effectiveSections, itemName, sn, category, referenceNo]);

  const handleExportExcel = () => {
    const aoa: Array<Array<string | number>> = [];
    if (hasQtyValues) {
      aoa.push(['Row', 'Parameter / Section', 'Technical Specification / Description', 'Qty']);
    } else {
      aoa.push(['Row', 'Parameter / Section', 'Technical Specification / Description']);
    }

    rows.forEach((r) => {
      if (r.kind === 'meta') {
        aoa.push(hasQtyValues ? [r.rowNo, r.label, r.value, ''] : [r.rowNo, r.label, r.value]);
      } else if (r.kind === 'section') {
        const heading = r.badge ? `${r.badge}. ${r.title.toUpperCase()}` : r.title.toUpperCase();
        aoa.push(hasQtyValues ? [r.rowNo, heading, '', ''] : [r.rowNo, heading, '']);
      } else if (r.kind === 'subheading') {
        aoa.push(hasQtyValues ? [r.rowNo, r.text, '', ''] : [r.rowNo, r.text, '']);
      } else if (r.kind === 'kv') {
        aoa.push(hasQtyValues ? [r.rowNo, r.key, r.value, ''] : [r.rowNo, r.key, r.value]);
      } else if (r.kind === 'item') {
        aoa.push(hasQtyValues ? [r.rowNo, '', r.text, r.qty || ''] : [r.rowNo, '', r.text]);
      } else {
        aoa.push(hasQtyValues ? [r.rowNo, '', '—', ''] : [r.rowNo, '', '—']);
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = hasQtyValues
      ? [{ wch: 6 }, { wch: 30 }, { wch: 64 }, { wch: 10 }]
      : [{ wch: 6 }, { wch: 32 }, { wch: 70 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Technical Spec');
    const safeName = (itemName || 'Specification')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 42);
    XLSX.writeFile(wb, `${safeName}_Spec.xlsx`);
  };

  const colCount = hasQtyValues ? 3 : 2;
  const colLetters = hasQtyValues ? ['A', 'B', 'C'] : ['A', 'B'];

  return (
    <div className="bg-white border border-slate-400 rounded-none overflow-hidden">
      {/* Compact Excel-Style Action Bar */}
      {showExportToolbar && (
        <div className="bg-[#f3f6f4] border-b border-slate-300 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-bold text-[#1d6f42] uppercase tracking-wider">
            <span className="inline-block w-2 h-2 bg-[#1d6f42]" aria-hidden="true" />
            <span>Specification Sheet</span>
            <span className="font-mono font-semibold text-slate-500 normal-case tracking-normal tabular-nums">
              {rows.length} rows
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {onCopy && (
              <button
                type="button"
                onClick={onCopy}
                className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-none text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-2.5 py-1 bg-[#1d6f42] hover:bg-[#165934] border border-[#165934] rounded-none text-[11px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>
      )}

      {/* Square Spreadsheet Grid */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse table-auto text-xs text-slate-900">
          <thead>
            {/* Excel Column Letter Row */}
            <tr className="bg-slate-200/80 text-slate-600 font-mono text-[10px] font-bold select-none">
              <th className="w-10 py-1 px-1.5 border-r border-b border-slate-300 text-center bg-slate-200">
                #
              </th>
              {colLetters.map((letter) => (
                <th
                  key={letter}
                  className={`py-1 px-3 border-b border-slate-300 text-center ${
                    letter !== colLetters[colLetters.length - 1] ? 'border-r' : ''
                  } ${
                    letter === 'A'
                      ? hasKeyValues
                        ? 'w-[220px] sm:w-[250px]'
                        : 'w-[180px] sm:w-[210px]'
                      : letter === 'C'
                      ? 'w-20'
                      : ''
                  }`}
                >
                  {letter}
                </th>
              ))}
            </tr>

            {/* Actual Column Titles Row */}
            <tr className="bg-[#1d6f42] text-white text-[11px] font-bold uppercase tracking-wider">
              <th className="py-2 px-1.5 border-r border-b border-[#165934] text-center font-mono">
                Row
              </th>
              <th className="py-2 px-3 border-r border-b border-[#165934] text-left">
                Parameter / Field
              </th>
              <th
                className={`py-2 px-3 border-b border-[#165934] text-left ${
                  hasQtyValues ? 'border-r' : ''
                }`}
              >
                Specification / Value
              </th>
              {hasQtyValues && (
                <th className="py-2 px-3 border-b border-[#165934] text-center w-20">
                  Qty
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {rows.map((r) => {
              if (r.kind === 'meta') {
                return (
                  <tr key={`meta-${r.rowNo}`} className="bg-slate-50/70 hover:bg-emerald-50/40 transition-colors">
                    <td className="py-1.5 px-1.5 border-r border-b border-slate-300 bg-slate-100 text-center font-mono text-[10px] text-slate-500 tabular-nums select-none">
                      {r.rowNo}
                    </td>
                    <td className="py-1.5 px-3 border-r border-b border-slate-300 font-bold text-slate-700 align-top">
                      {r.label}
                    </td>
                    <td
                      colSpan={hasQtyValues ? 2 : 1}
                      className="py-1.5 px-3 border-b border-slate-300 font-semibold text-slate-900 align-top"
                    >
                      {r.value}
                    </td>
                  </tr>
                );
              }

              if (r.kind === 'section') {
                return (
                  <tr key={`sec-${r.rowNo}`} className="bg-[#e8f3ec]">
                    <td className="py-2 px-1.5 border-r border-b border-slate-300 bg-slate-100 text-center font-mono text-[10px] text-slate-500 tabular-nums select-none">
                      {r.rowNo}
                    </td>
                    <td
                      colSpan={colCount}
                      className="py-2 px-3 border-b border-slate-400 font-extrabold text-[11px] uppercase tracking-wider text-[#14532d]"
                    >
                      <div className="flex items-center gap-2">
                        {r.badge && (
                          <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1 bg-[#1d6f42] text-white font-mono text-[10px] font-bold rounded-none shrink-0">
                            {r.badge}
                          </span>
                        )}
                        <span>{r.title}</span>
                      </div>
                    </td>
                  </tr>
                );
              }

              if (r.kind === 'subheading') {
                return (
                  <tr key={`sub-${r.rowNo}`} className="bg-slate-100/90">
                    <td className="py-1.5 px-1.5 border-r border-b border-slate-300 bg-slate-100 text-center font-mono text-[10px] text-slate-500 tabular-nums select-none">
                      {r.rowNo}
                    </td>
                    <td
                      colSpan={colCount}
                      className="py-1.5 px-3 border-b border-slate-300 font-bold text-slate-800 text-[12px]"
                    >
                      {r.text}
                    </td>
                  </tr>
                );
              }

              if (r.kind === 'kv') {
                return (
                  <tr key={`kv-${r.rowNo}`} className="odd:bg-white even:bg-slate-50/45 hover:bg-emerald-50/40 transition-colors">
                    <td className="py-2 px-1.5 border-r border-b border-slate-300 bg-slate-100 text-center font-mono text-[10px] text-slate-500 tabular-nums select-none">
                      {r.rowNo}
                    </td>
                    <td className="py-2 px-3 border-r border-b border-slate-300 font-semibold text-slate-800 align-top">
                      {r.key}
                    </td>
                    <td
                      className={`py-2 px-3 border-b border-slate-300 text-slate-900 leading-relaxed align-top ${
                        hasQtyValues ? 'border-r' : ''
                      }`}
                    >
                      {r.value}
                    </td>
                    {hasQtyValues && (
                      <td className="py-2 px-3 border-b border-slate-300 text-center font-mono text-slate-400 align-top">
                        —
                      </td>
                    )}
                  </tr>
                );
              }

              if (r.kind === 'empty') {
                return (
                  <tr key={`empty-${r.rowNo}`} className="bg-white">
                    <td className="py-2 px-1.5 border-r border-b border-slate-300 bg-slate-100 text-center font-mono text-[10px] text-slate-500 tabular-nums select-none">
                      {r.rowNo}
                    </td>
                    <td
                      colSpan={colCount}
                      className="py-2 px-3 border-b border-slate-300 text-slate-400 italic"
                    >
                      {r.text}
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={`item-${r.rowNo}`} className="odd:bg-white even:bg-slate-50/45 hover:bg-emerald-50/40 transition-colors">
                  <td className="py-2 px-1.5 border-r border-b border-slate-300 bg-slate-100 text-center font-mono text-[10px] text-slate-500 tabular-nums select-none">
                    {r.rowNo}
                  </td>
                  <td className="py-2 px-3 border-r border-b border-slate-300 text-slate-500 align-top text-[11px]">
                    {r.qty ? 'Component / Item' : 'Requirement'}
                  </td>
                  <td
                    className={`py-2 px-3 border-b border-slate-300 text-slate-900 leading-relaxed align-top ${
                      hasQtyValues ? 'border-r' : ''
                    }`}
                  >
                    {r.text}
                  </td>
                  {hasQtyValues && (
                    <td className="py-2 px-3 border-b border-slate-300 text-center font-mono font-bold text-[#1d6f42] tabular-nums align-top whitespace-nowrap">
                      {r.qty || '—'}
                    </td>
                  )}
                </tr>
              );
            })}

            {effectiveSections.length === 0 && (
              <tr className="bg-white">
                <td className="py-4 px-1.5 border-r border-b border-slate-300 bg-slate-100 text-center font-mono text-[10px] text-slate-400">
                  —
                </td>
                <td colSpan={colCount} className="py-6 px-4 text-center text-xs text-slate-500 italic">
                  No additional technical specification lines attached for this item.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {sourceFile && (
        <div className="bg-slate-50 border-t border-slate-300 px-3 py-1.5 text-[10px] text-slate-500 font-mono">
          Source file: {sourceFile}
        </div>
      )}
    </div>
  );
};
