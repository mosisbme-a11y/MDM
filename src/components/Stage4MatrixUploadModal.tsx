import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, FileSpreadsheet, X, AlertTriangle } from 'lucide-react';
import { Stage4Column, Stage4MatrixData, Stage4Row } from './Stage4MohSubmittedMatrixTable';

interface Stage4MatrixUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadMatrix: (matrixData: Stage4MatrixData) => void;
}

export const Stage4MatrixUploadModal: React.FC<Stage4MatrixUploadModalProps> = ({
  isOpen,
  onClose,
  onUploadMatrix
}) => {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const data: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

        if (!data || data.length < 2) {
          setUploadError('Uploaded sheet does not contain enough header rows.');
          return;
        }

        const row1 = (data[0] || []).map(c => String(c || '').trim());
        const row2 = (data[1] || []).map(c => String(c || '').trim());

        const findHeaderIdx = (patterns: string[]) =>
          row1.findIndex(h => patterns.some(p => h.toLowerCase().includes(p)));

        const dateIdx = findHeaderIdx(['date']);
        const regionIdx = findHeaderIdx(['region']);
        const zoneIdx = findHeaderIdx(['zone']);
        const woredaIdx = findHeaderIdx(['woreda']);
        const facIdx = findHeaderIdx(['health facility', 'facility']);
        const pkgIdx = findHeaderIdx(['packeges', 'packages', 'package']);
        const hubIdx = findHeaderIdx(['hub', 'delivering plant', 'plant']);
        const snIdx = row1.findIndex(h => {
          const l = h.toLowerCase();
          return l === 's/n' || l === 'sn';
        });
        const totalIdx = row1.findIndex(h => h.toLowerCase() === 'total');

        const knownMetaIndices = new Set(
          [snIdx, dateIdx, regionIdx, zoneIdx, woredaIdx, facIdx, pkgIdx, hubIdx, totalIdx].filter(i => i >= 0)
        );

        const newCols: Stage4Column[] = [];
        const colIdxToId = new Map<number, string>();

        if (regionIdx >= 0 || facIdx >= 0) {
          row1.forEach((name, colIdx) => {
            if (knownMetaIndices.has(colIdx)) return;
            const code = row2[colIdx] || `403-MAT-010${colIdx}`;
            if (name || code) {
              const id = `col-${colIdx}-${Date.now()}`;
              newCols.push({ id, name: name || `Equipment ${colIdx}`, code });
              colIdxToId.set(colIdx, id);
            }
          });
        } else {
          for (let colIdx = 5; colIdx < row1.length; colIdx++) {
            const name = row1[colIdx] || '';
            const code = row2[colIdx] || `403-MAT-010${colIdx}`;
            if (name || code) {
              const id = `col-${colIdx}-${Date.now()}`;
              newCols.push({ id, name: name || `Equipment ${colIdx - 4}`, code });
              colIdxToId.set(colIdx, id);
            }
          }
        }

        if (newCols.length === 0) {
          setUploadError('No equipment columns detected in the two-tier header rows.');
          return;
        }

        const today = new Date().toISOString().split('T')[0];
        const parsedRows: Stage4Row[] = [];

        for (let rowIdx = 2; rowIdx < data.length; rowIdx++) {
          const row = data[rowIdx];
          if (!row || row.length === 0) continue;

          const reg = regionIdx >= 0 ? String(row[regionIdx] || '').trim() : String(row[0] || '').trim();
          const zone = zoneIdx >= 0 ? String(row[zoneIdx] || '').trim() : String(row[1] || '').trim();
          const woreda = woredaIdx >= 0 ? String(row[woredaIdx] || '').trim() : String(row[2] || '').trim();
          const facility = facIdx >= 0 ? String(row[facIdx] || '').trim() : String(row[3] || '').trim();
          const pkg = (pkgIdx >= 0 ? String(row[pkgIdx] || '').trim() : String(row[4] || '').trim()) || 'MCH';
          const rowDate = dateIdx >= 0 ? String(row[dateIdx] || '').trim() : today;

          if (reg.toLowerCase().includes('total') || facility.toLowerCase().includes('total')) continue;
          if (!facility && !reg && !zone) continue;

          const quantities: Record<string, number> = {};
          if (colIdxToId.size > 0) {
            colIdxToId.forEach((colId, cIdx) => {
              quantities[colId] = parseInt(row[cIdx], 10) || 0;
            });
          } else {
            newCols.forEach((col, idx) => {
              quantities[col.id] = parseInt(row[5 + idx], 10) || 0;
            });
          }

          parsedRows.push({
            id: `s4-import-${rowIdx}-${Date.now()}`,
            date: rowDate || today,
            region: reg || 'Oromia',
            zone: zone || 'Addis ketema',
            woreda: woreda || '01',
            healthFacility: facility || `Health Center ${rowIdx - 1}`,
            packages: pkg,
            quantities
          });
        }

        if (parsedRows.length === 0) {
          setUploadError('No valid facility rows found in the uploaded matrix.');
          return;
        }

        onUploadMatrix({
          date: parsedRows[0].date || today,
          region: parsedRows[0].region || 'All Regions',
          columns: newCols,
          rows: parsedRows
        });
        onClose();
      } catch {
        setUploadError('Failed to parse uploaded Excel file. Ensure it follows the two-tier matrix template.');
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
            <span className="p-2 rounded-xl bg-purple-600 text-white shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Upload MOH-to-EPSS Breakdown Matrix (Stage 2.5)</h3>
              <p className="text-xs text-slate-500">Two-tier header matrix submitted by MOH PMD to EPSS Head Office</p>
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
          className="border-2 border-dashed border-slate-300 hover:border-purple-500 rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-slate-50 hover:bg-purple-50/30 transition text-center"
        >
          <Upload className="w-8 h-8 text-purple-600" />
          <div>
            <span className="text-xs font-bold text-slate-800 block">Click to browse Stage 2.5 Matrix (.xlsx / .csv)</span>
            <span className="text-[11px] text-slate-500">
              Two-tier equipment headers (Equipment Name row 1 + Material Code row 2)
            </span>
          </div>
        </label>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileUpload}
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
