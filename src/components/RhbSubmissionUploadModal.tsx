import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, FileSpreadsheet, X, AlertTriangle } from 'lucide-react';
import { DspWorkflowRecord, RegionBreakdownColumn, RegionBreakdownRow } from '../types';
import { resolveCanonicalEpssDspName } from '../utils/dspDisplayUtils';

interface RhbSubmissionUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingRecords: DspWorkflowRecord[];
  onUploadRecord: (newRecord: DspWorkflowRecord) => void;
}

export const RhbSubmissionUploadModal: React.FC<RhbSubmissionUploadModalProps> = ({
  isOpen,
  onClose,
  existingRecords,
  onUploadRecord
}) => {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleUploadRhbExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target?.result, { type: 'binary' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const raw: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
        if (!raw || raw.length < 2) {
          setUploadError('Uploaded file is empty or invalid.');
          return;
        }

        let headerRowIdx = 0;
        let detectedDate = new Date().toISOString().split('T')[0];

        for (let i = 0; i < Math.min(6, raw.length); i++) {
          const row = raw[i] || [];
          const firstCell = String(row[0] || '').trim().toLowerCase();
          if (firstCell === 'date' && row[1]) {
            detectedDate = String(row[1]).trim();
          }
          const joined = row.map((c) => String(c || '').toLowerCase()).join('|');
          if (joined.includes('region') && (joined.includes('health facility') || joined.includes('customer'))) {
            headerRowIdx = i;
            break;
          }
        }

        const headerRow1 = (raw[headerRowIdx] || []).map((c) => String(c || '').trim());
        const nextRow = (raw[headerRowIdx + 1] || []).map((c) => String(c || '').trim());
        const hasTwoTierCodes =
          nextRow.length > 0 &&
          !nextRow[0] &&
          nextRow.some((c, idx) => idx >= 4 && c.length > 0);

        const dataStartIdx = hasTwoTierCodes ? headerRowIdx + 2 : headerRowIdx + 1;

        const findCol = (patterns: string[]) =>
          headerRow1.findIndex((h) => patterns.some((p) => h.toLowerCase().includes(p)));

        const dateIdx = findCol(['date']);
        const regionIdx = findCol(['region']);
        const zoneIdx = findCol(['zone']);
        const woredaIdx = findCol(['woreda']);
        const facilityIdx = findCol(['name of health facility', 'health facility', 'customer description', 'facility']);
        const pkgIdx = findCol(['list of pack', 'package']);
        const hubIdx = findCol(['hub', 'delivering plant', 'plant']);
        const custIdIdx = findCol(['customer id', 'customer code']);

        const knownMetaIndices = new Set(
          [dateIdx, regionIdx, zoneIdx, woredaIdx, facilityIdx, pkgIdx, hubIdx, custIdIdx].filter((i) => i >= 0)
        );

        const importedColumns: RegionBreakdownColumn[] = [];
        const colIdxToId = new Map<number, string>();

        headerRow1.forEach((colName, idx) => {
          if (knownMetaIndices.has(idx)) return;
          const lower = colName.toLowerCase();
          if (!colName || lower === 's/n' || lower === 'sn' || lower === 'total' || lower === 'row total' || lower === 'status') {
            return;
          }
          const code = (hasTwoTierCodes ? nextRow[idx] : '') || `403-MAT-${idx}`;
          const colId = `rhb-imp-${Date.now()}-${idx}`;
          importedColumns.push({ id: colId, name: colName, code });
          colIdxToId.set(idx, colId);
        });

        const parsedRows: RegionBreakdownRow[] = [];
        for (let r = dataStartIdx; r < raw.length; r++) {
          const row = raw[r];
          if (!row || row.every((cell) => cell === undefined || cell === null || String(cell).trim() === '')) continue;

          const regVal = regionIdx >= 0 ? String(row[regionIdx] || '').trim() : '';
          const facVal = facilityIdx >= 0 ? String(row[facilityIdx] || '').trim() : '';
          if (regVal.toLowerCase().includes('total') || facVal.toLowerCase().includes('total')) continue;
          if (!regVal && !facVal) continue;

          const quantities: Record<string, number> = {};
          colIdxToId.forEach((colId, cIdx) => {
            quantities[colId] = Math.max(0, Number(row[cIdx]) || 0);
          });

          parsedRows.push({
            id: `rhb-row-${Date.now()}-${r}`,
            region: regVal || 'Unspecified',
            zone: zoneIdx >= 0 ? String(row[zoneIdx] || '').trim() || '-' : '-',
            woreda: woredaIdx >= 0 ? String(row[woredaIdx] || '').trim() || '-' : '-',
            hub: hubIdx >= 0 ? String(row[hubIdx] || '').trim() : '',
            healthFacility: facVal || `Health Facility ${r}`,
            customerDescription: facVal || `Health Facility ${r}`,
            customerId: custIdIdx >= 0 ? String(row[custIdIdx] || '').trim() || undefined : undefined,
            packages: pkgIdx >= 0 ? String(row[pkgIdx] || '').trim() || 'MCH' : 'MCH',
            quantities
          });
        }

        if (parsedRows.length === 0 || importedColumns.length === 0) {
          setUploadError('Could not detect valid facility rows and equipment columns in the Excel file.');
          return;
        }

        const primaryRegion = parsedRows[0].region || 'Regional';
        const rowDate = dateIdx >= 0 && raw[dataStartIdx]?.[dateIdx] ? String(raw[dataStartIdx][dateIdx]).trim() : detectedDate;
        const totalUnits = parsedRows.reduce(
          (sum, row) => sum + Object.values(row.quantities).reduce((s, v) => s + (Number(v) || 0), 0),
          0
        );

        const newRecord: DspWorkflowRecord = {
          id: `dsp-rhb-import-${Date.now()}`,
          dspRefNumber: `RHB/MOH-IMP/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`,
          stage: 'rhb-to-moh',
          subStage: '3.2',
          stageTitle: '3.2 Submit Breakdown to MOH',
          senderOrg: `${primaryRegion} Regional Health Bureau`,
          recipientOrg: 'Ministry of Health (PMD Directorate)',
          dspName: resolveCanonicalEpssDspName(existingRecords) || `${primaryRegion} RHB Submitted Breakdown`,
          subject: `${primaryRegion} RHB Facility Breakdown Submitted to MOH (${file.name})`,
          status: 'Submitted & Pending',
          dateSubmitted: rowDate,
          totalDevices: importedColumns.length,
          totalQuantity: totalUnits,
          totalValuationETB: totalUnits * 250000,
          targetedRegions: Array.from(new Set(parsedRows.map((r) => r.region).filter(Boolean))),
          targetedFacilitiesCount: parsedRows.length,
          officialLetterRef: `RHB/${primaryRegion.slice(0, 3).toUpperCase()}/${Date.now().toString().slice(-4)}`,
          signatory: 'Regional Health Bureau Upload',
          signatoryRole: 'RHB Medical Equipment Coordinator',
          itemsIncluded: importedColumns.map((c) => ({
            material: c.code,
            description: c.name,
            quantity: parsedRows.reduce((acc, row) => acc + (Number(row.quantities[c.id]) || 0), 0),
            plant: parsedRows[0].hub || `${primaryRegion} Hub`
          })),
          facilityMatrixData: {
            date: rowDate,
            region: primaryRegion,
            columns: importedColumns,
            rows: parsedRows
          },
          notes: `Imported individual RHB breakdown Excel file (${file.name}) directly into MOH Aggregation (2.4).`
        };

        onUploadRecord(newRecord);
        onClose();
      } catch {
        setUploadError('Failed to parse uploaded RHB Excel file.');
      }
    };
    reader.readAsBinaryString(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-teal-600 text-white shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Upload Individual RHB Breakdown (.xlsx)</h3>
              <p className="text-xs text-slate-500">Imports Regional Health Bureau facility allocations into Sub-step 2.4 &amp; 3.2</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {uploadError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{uploadError}</span>
          </div>
        )}

        <label
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-300 hover:border-teal-500 rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-slate-50 hover:bg-teal-50/30 transition text-center"
        >
          <Upload className="w-8 h-8 text-teal-600" />
          <div>
            <span className="text-xs font-bold text-slate-800 block">Click to browse Individual RHB Excel (.xlsx / .xls)</span>
            <span className="text-[11px] text-slate-500">
              Detects Region, Zone, Woreda, Health Facility, Package &amp; Equipment quantity columns
            </span>
          </div>
        </label>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleUploadRhbExcel}
          className="hidden"
        />

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
