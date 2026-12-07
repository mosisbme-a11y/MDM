import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { 
  Upload, 
  FileSpreadsheet, 
  X, 
  AlertTriangle, 
  CheckCircle2, 
  Download, 
  Layers, 
  MapPin, 
  Building2, 
  Sparkles, 
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import { 
  RegionBreakdownColumn, 
  RegionBreakdownRow, 
  RegionBreakdownMatrixData 
} from './RegionBreakdownMatrixTable';
import { HealthFacilityRecord } from '../types';
import { processAnyFileRows } from './MappingBreakdownView';

interface MappingBreakdownUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  hfMasterData?: HealthFacilityRecord[];
  onUploadMatrixData: (matrixData: RegionBreakdownMatrixData, mode: 'replace' | 'append') => void;
  onNavigateToSystem?: () => void;
}

export const MappingBreakdownUploadModal: React.FC<MappingBreakdownUploadModalProps> = ({
  isOpen,
  onClose,
  hfMasterData = [],
  onUploadMatrixData,
  onNavigateToSystem
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<{
    columns: RegionBreakdownColumn[];
    rows: RegionBreakdownRow[];
    detectedFacilityHeader: string;
    detectedRegionHeader: string;
  } | null>(null);
  const [ingestMode, setIngestMode] = useState<'replace' | 'append'>('replace');
  const [isSuccess, setIsSuccess] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processSelectedFile(file);
  };

  const processSelectedFile = (file: File) => {
    setSelectedFile(file);
    setUploadError(null);
    setParsedResult(null);
    setIsParsing(true);
    setIsSuccess(false);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const data: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

        if (!data || data.length < 2) {
          setUploadError('The uploaded spreadsheet contains no recognizable data rows.');
          setIsParsing(false);
          return;
        }

        const result = processAnyFileRows(data, hfMasterData);

        if (result.rows.length === 0) {
          setUploadError('No valid health facility rows could be identified in the uploaded file.');
          setIsParsing(false);
          return;
        }

        if (result.columns.length === 0) {
          setUploadError('No equipment item columns or quantities were identified in the spreadsheet header.');
          setIsParsing(false);
          return;
        }

        setParsedResult(result);
        setIsParsing(false);
      } catch (err: any) {
        console.error('Mapping breakdown parsing error:', err);
        setUploadError(err.message || 'Failed to read spreadsheet. Ensure file is a valid .xlsx or .csv.');
        setIsParsing(false);
      }
    };

    reader.onerror = () => {
      setUploadError('Error reading file from disk.');
      setIsParsing(false);
    };

    reader.readAsBinaryString(file);
  };

  const handleConfirmIngest = () => {
    if (!parsedResult) return;

    const matrixData: RegionBreakdownMatrixData = {
      date: new Date().toISOString().split('T')[0],
      region: 'National EPSS Network',
      columns: parsedResult.columns,
      rows: parsedResult.rows
    };

    onUploadMatrixData(matrixData, ingestMode);
    setIsSuccess(true);
  };

  const handleDownloadTemplate = () => {
    const sampleHeadersRow1 = [
      'Packages',
      'Region',
      'Zone',
      'Woreda',
      'Name of health facility',
      'Hub / Delivering Plant',
      'Anesthesia machine - with Patient mon (403-XRRD-0101)',
      'Bed - Patient, Fowler, Adult (403-XRRD-0101)',
      'Oxygen Concentrator 10L (401-OXY-0101)',
      'Patient Monitor Multi-parameter (401-MON-0102)',
      'Ultrasound Scanner Digital Color Doppler (403-US-0104)',
      'Infant Incubator Intensive Care (401-INC-0109)'
    ];

    const sampleHeadersRow2 = [
      '',
      '',
      '',
      '',
      '',
      '',
      '403-XRRD-0101',
      '403-XRRD-0101',
      '401-OXY-0101',
      '401-MON-0102',
      '403-US-0104',
      '401-INC-0109'
    ];

    const sampleRows = [
      ['Package 01', 'Addis Ababa', 'Kirkos', 'Woreda 02', 'Tikur Anbessa Specialized Hospital', 'AA01', 4, 12, 6, 8, 2, 3],
      ['Package 01', 'Addis Ababa', 'Yeka', 'Woreda 04', 'Yekatit 12 Hospital Medical College', 'AA01', 2, 8, 4, 5, 1, 2],
      ['Package 01', 'Oromia', 'East Shewa', 'Adama Town', 'Adama General Hospital & Medical College', 'AD01', 3, 10, 5, 6, 2, 2],
      ['Package 01', 'Oromia', 'Bishoftu', 'Woreda 01', 'Bishoftu General Hospital', 'AD01', 2, 6, 3, 4, 1, 1],
      ['Package 01', 'Amhara', 'South Gondar', 'Debre Tabor', 'Debre Tabor Comprehensive Specialized Hospital', 'BH01', 2, 8, 4, 5, 2, 2],
      ['Package 01', 'Amhara', 'West Gojjam', 'Bahir Dar', 'Felege Hiwot Comprehensive Specialized Hospital', 'BH01', 3, 10, 6, 7, 2, 3],
      ['Package 01', 'Sidama', 'Hawassa', 'Tabor', 'Hawassa University Comprehensive Specialized Hospital', 'HW01', 4, 12, 6, 8, 2, 3],
      ['Package 01', 'Tigray', 'Mekelle', 'Ayder', 'Ayder Comprehensive Specialized Hospital', 'MK01', 3, 10, 5, 6, 2, 2],
      ['Package 01', 'Dire Dawa', 'Dire Dawa', 'Kebele 02', 'Dilchora Referral Hospital', 'DD01', 2, 6, 3, 4, 1, 1],
      ['Package 01', 'Harari', 'Harar', 'Jugol', 'Hiwot Fana Specialized University Hospital', 'HR01', 2, 6, 4, 4, 1, 1]
    ];

    const wsData = [sampleHeadersRow1, sampleHeadersRow2, ...sampleRows];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Mapping Breakdown Matrix');
    XLSX.writeFile(wb, `EPSS_Mapping_Breakdown_Matrix_Template_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const uniqueHubsInResult = parsedResult
    ? Array.from(new Set(parsedResult.rows.map(r => r.hub).filter(Boolean))).length
    : 0;

  const totalUnitsInResult = parsedResult
    ? parsedResult.rows.reduce((sum, r) => {
        return sum + parsedResult.columns.reduce((cSum, col) => cSum + (Number(r.quantities[col.id]) || 0), 0);
      }, 0)
    : 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-scale-in max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-cyan-50 text-cyan-700 border border-cyan-200 shadow-2xs">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight">
                  Mapping Breakdown System — Data Upload
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800 border border-cyan-300 font-mono">
                  Data Upload Center
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload Health Facility equipment allocation breakdown spreadsheets (.xlsx, .csv) with automatic Hub mapping
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto space-y-5 pr-1">
          {/* File Picker Area */}
          {!isSuccess ? (
            <>
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) processSelectedFile(file);
                }}
                className="border-2 border-dashed border-cyan-300 hover:border-cyan-500 bg-cyan-50/40 hover:bg-cyan-50/70 rounded-2xl p-6 text-center cursor-pointer transition group"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.ods"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="w-12 h-12 mx-auto rounded-2xl bg-white border border-cyan-200 text-cyan-600 flex items-center justify-center shadow-xs group-hover:scale-105 transition">
                  {isParsing ? (
                    <RefreshCw className="w-6 h-6 animate-spin text-cyan-600" />
                  ) : (
                    <Upload className="w-6 h-6" />
                  )}
                </div>
                <div className="mt-3">
                  <p className="text-sm font-bold text-slate-900">
                    {selectedFile ? selectedFile.name : 'Click to select or drag & drop Breakdown Matrix'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Supports Microsoft Excel (.xlsx, .xls) and CSV spreadsheets
                  </p>
                </div>
                {selectedFile && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-100 text-cyan-800 text-[11px] font-mono font-bold">
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>{(selectedFile.size / 1024).toFixed(1)} KB</span>
                  </div>
                )}
              </div>

              {/* Error Banner */}
              {uploadError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Upload Error: </span>
                    <span>{uploadError}</span>
                  </div>
                </div>
              )}

              {/* Parsed Results Overview */}
              {parsedResult && (
                <div className="space-y-4 animate-in fade-in">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                      <div className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">Facilities</div>
                      <div className="text-xl font-black text-emerald-950 font-mono mt-0.5">
                        {parsedResult.rows.length.toLocaleString()}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-cyan-50 border border-cyan-200 text-center">
                      <div className="text-[10px] font-bold text-cyan-800 uppercase tracking-wider">Equipment Items</div>
                      <div className="text-xl font-black text-cyan-950 font-mono mt-0.5">
                        {parsedResult.columns.length}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-center">
                      <div className="text-[10px] font-bold text-indigo-800 uppercase tracking-wider">Total Units</div>
                      <div className="text-xl font-black text-indigo-950 font-mono mt-0.5">
                        {totalUnitsInResult.toLocaleString()}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-center">
                      <div className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">EPSS Hubs</div>
                      <div className="text-xl font-black text-amber-950 font-mono mt-0.5">
                        {uniqueHubsInResult > 0 ? `${uniqueHubsInResult} Hubs` : 'Auto-Map'}
                      </div>
                    </div>
                  </div>

                  {/* Mode Selector */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="font-bold text-slate-700">Ingestion Mode:</div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIngestMode('replace')}
                        className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                          ingestMode === 'replace'
                            ? 'bg-cyan-600 text-white shadow-xs'
                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        Replace Existing Matrix
                      </button>
                      <button
                        type="button"
                        onClick={() => setIngestMode('append')}
                        className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                          ingestMode === 'append'
                            ? 'bg-cyan-600 text-white shadow-xs'
                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        Append to Existing Matrix
                      </button>
                    </div>
                  </div>

                  {/* Preview Table */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>Preview Detected Rows (First 5 Facilities)</span>
                      <span className="text-[10px] text-slate-500 font-normal">Exact names & quantities preserved</span>
                    </div>
                    <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto max-h-48">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                          <tr>
                            <th className="py-2 px-3">#</th>
                            <th className="py-2 px-3">Region</th>
                            <th className="py-2 px-3">Zone</th>
                            <th className="py-2 px-3">Woreda</th>
                            <th className="py-2 px-3">Health Facility</th>
                            <th className="py-2 px-3">Hub</th>
                            {parsedResult.columns.slice(0, 3).map((col) => (
                              <th key={col.id} className="py-2 px-3 text-right truncate max-w-[120px]" title={col.name}>
                                {col.name}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-800">
                          {parsedResult.rows.slice(0, 5).map((row, idx) => (
                            <tr key={row.id} className="hover:bg-slate-50">
                              <td className="py-1.5 px-3 font-mono text-[11px] text-slate-400">{idx + 1}</td>
                              <td className="py-1.5 px-3 font-medium">{row.region || '—'}</td>
                              <td className="py-1.5 px-3">{row.zone || '—'}</td>
                              <td className="py-1.5 px-3">{row.woreda || '—'}</td>
                              <td className="py-1.5 px-3 font-bold text-slate-900">{row.healthFacility}</td>
                              <td className="py-1.5 px-3 font-mono text-cyan-700 font-bold">{row.hub || 'Auto'}</td>
                              {parsedResult.columns.slice(0, 3).map((col) => (
                                <td key={col.id} className="py-1.5 px-3 text-right font-mono font-bold text-slate-700">
                                  {row.quantities[col.id] || 0}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Success Confirmation View */
            <div className="py-8 text-center space-y-4 animate-in fade-in">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 border border-emerald-300 text-emerald-600 flex items-center justify-center shadow-md">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h4 className="text-lg font-black text-slate-900">
                  Breakdown Matrix Successfully Ingested!
                </h4>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  {parsedResult?.rows.length.toLocaleString()} health facilities and {parsedResult?.columns.length} equipment columns have been ingested into the Mapping Breakdown System.
                </p>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                {onNavigateToSystem && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateToSystem();
                    }}
                    className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs shadow-md transition flex items-center gap-2 cursor-pointer"
                  >
                    <span>Open Mapping Breakdown System</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {!isSuccess && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100 shrink-0">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="text-xs font-bold text-slate-600 hover:text-cyan-800 flex items-center gap-1.5 transition cursor-pointer"
              title="Download empty matrix template with standard columns and health facility samples"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Matrix Template (.xlsx)</span>
            </button>

            <div className="flex items-center gap-2.5 justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmIngest}
                disabled={!parsedResult || isParsing}
                className={`px-5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm ${
                  !parsedResult || isParsing
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-cyan-600 hover:bg-cyan-700 text-white cursor-pointer active:scale-95'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-200" />
                <span>Ingest to Mapping Breakdown System</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
