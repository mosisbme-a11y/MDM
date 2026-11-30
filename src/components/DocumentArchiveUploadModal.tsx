import React, { useState } from 'react';
import { UploadCloud, X, FileText, Wrench } from 'lucide-react';
import { DeviceDocument } from '../types';
import { uploadAndRecordFile } from '../utils/fileUploadService';

interface DocumentArchiveUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCategory?: 'Official MoH Letters' | 'Breakdown Reports';
  onAddDocument: (doc: DeviceDocument) => void;
}

export const DocumentArchiveUploadModal: React.FC<DocumentArchiveUploadModalProps> = ({
  isOpen,
  onClose,
  defaultCategory = 'Official MoH Letters',
  onAddDocument
}) => {
  const [uploadCategory, setUploadCategory] = useState<'Official MoH Letters' | 'Breakdown Reports'>(defaultCategory);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadRefNumber, setUploadRefNumber] = useState('');
  const [uploadDeviceModel, setUploadDeviceModel] = useState('');
  const [uploadSender, setUploadSender] = useState(
    defaultCategory === 'Official MoH Letters'
      ? 'Ministry of Health - Medical Device Allocation Directorate'
      : 'Regional Referral Hospital - Clinical Engineering'
  );
  const [uploadRecipient, setUploadRecipient] = useState('EPSS Central Inventory & Biomedical Unit');
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploadFileObj, setUploadFileObj] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTitle.trim()) return;
    setIsSubmitting(true);

    try {
      let fileUrl: string | undefined;
      if (uploadFileObj) {
        const diskRec = await uploadAndRecordFile(uploadFileObj, uploadCategory);
        if (diskRec) {
          fileUrl = diskRec.downloadUrl;
        }
      }

      const generatedRef =
        uploadRefNumber.trim() ||
        (uploadCategory === 'Official MoH Letters'
          ? `MoH/EPSS/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`
          : `BKD-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);

      const newDoc: DeviceDocument = {
        id: `DOC-${Date.now().toString().slice(-5)}`,
        referenceNumber: generatedRef,
        title: uploadTitle.trim(),
        deviceModel: uploadDeviceModel.trim() || 'Medical Equipment Fleet',
        type: uploadCategory === 'Official MoH Letters' ? 'Official MoH Allocation Letter' : 'Regional Breakdown Report',
        category: uploadCategory,
        fileSize: uploadFileObj ? `${(uploadFileObj.size / (1024 * 1024)).toFixed(1)} MB` : '1.8 MB',
        fileType: uploadFileObj?.name.endsWith('.xlsx')
          ? 'XLSX'
          : uploadFileObj?.name.endsWith('.docx')
          ? 'DOCX'
          : 'PDF',
        lastUpdated: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        issuedDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        driveLink: 'https://drive.google.com',
        manufacturer: uploadSender.trim(),
        senderFacility: uploadSender.trim(),
        recipientFacility: uploadRecipient.trim(),
        status: uploadCategory === 'Official MoH Letters' ? 'Approved' : 'Action Required',
        officialSeal: true,
        notes: uploadNotes.trim() || undefined,
        contentPreview: `${uploadCategory.toUpperCase()} SUMMARY\nReference: ${generatedRef}\nIssuer: ${uploadSender}\nRecipient: ${uploadRecipient}\nTarget: ${uploadDeviceModel || 'Medical Equipment'}\n\nSUBJECT: ${uploadTitle.toUpperCase()}\n\n${uploadNotes || 'Official archived documentation synchronized into EPSS repository.'}`,
        fileUrl
      };

      onAddDocument(newDoc);
      setUploadTitle('');
      setUploadRefNumber('');
      setUploadDeviceModel('');
      setUploadNotes('');
      setUploadFileObj(null);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs">
              <UploadCloud className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Upload Official MoH Letter / Breakdown Report</h3>
              <p className="text-xs text-slate-500">Archive directives, ministerial allocation letters, and breakdown reports</p>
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

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setUploadCategory('Official MoH Letters');
                setUploadSender('Ministry of Health - Medical Device Allocation Directorate');
              }}
              className={`py-2 px-3 rounded-xl font-bold border flex items-center justify-center gap-2 cursor-pointer transition ${
                uploadCategory === 'Official MoH Letters'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Official MoH Letter</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadCategory('Breakdown Reports');
                setUploadSender('Regional Referral Hospital - Clinical Engineering');
              }}
              className={`py-2 px-3 rounded-xl font-bold border flex items-center justify-center gap-2 cursor-pointer transition ${
                uploadCategory === 'Breakdown Reports'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Wrench className="w-4 h-4" />
              <span>Breakdown Report</span>
            </button>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Document Title *</label>
            <input
              type="text"
              required
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="e.g. MOH Q3 Maternal Equipment Allocation Directive"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Reference Number</label>
              <input
                type="text"
                value={uploadRefNumber}
                onChange={(e) => setUploadRefNumber(e.target.value)}
                placeholder="Auto-generated if blank"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Equipment / Model</label>
              <input
                type="text"
                value={uploadDeviceModel}
                onChange={(e) => setUploadDeviceModel(e.target.value)}
                placeholder="e.g. Digital X-Ray / Ultrasound"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Issuer / Sender</label>
              <input
                type="text"
                value={uploadSender}
                onChange={(e) => setUploadSender(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Recipient</label>
              <input
                type="text"
                value={uploadRecipient}
                onChange={(e) => setUploadRecipient(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Attach File (PDF, DOCX, XLSX, Image)</label>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg"
              onChange={(e) => setUploadFileObj(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Notes / Summary</label>
            <textarea
              rows={3}
              value={uploadNotes}
              onChange={(e) => setUploadNotes(e.target.value)}
              placeholder="Optional summary or directive instructions..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold cursor-pointer"
            >
              {isSubmitting ? 'Uploading...' : 'Archive Document'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
