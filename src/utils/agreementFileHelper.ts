import { AgreementAttachment } from '../types';
import { uploadAndRecordFile } from './fileUploadService';

const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });

/**
 * Uploads an Agreement file via Supabase Storage when configured, falling back to an
 * inline Data URL for files <= 6 MB so upload, preview, and download always work.
 */
export async function uploadAgreementDocument(
  file: File,
  facilityName?: string
): Promise<AgreementAttachment> {
  const ext = file.name.split('.').pop()?.toUpperCase() || 'FILE';
  const moduleLabel = facilityName
    ? `Agreement Upload (${facilityName})`
    : 'Agreement Procurement';

  try {
    const cloudRecord = await uploadAndRecordFile(file, moduleLabel, 1);
    if (cloudRecord && cloudRecord.downloadUrl) {
      return {
        id: cloudRecord.id,
        fileName: cloudRecord.fileName || file.name,
        fileUrl: cloudRecord.downloadUrl,
        fileType: cloudRecord.fileType || ext,
        fileSize: cloudRecord.sizeStr || formatBytes(file.size),
        mimeType: file.type || undefined,
        uploadedAt: cloudRecord.uploadedAt || new Date().toISOString()
      };
    }
  } catch (err) {
    console.warn('Cloud file upload fallback to local data URL:', err);
  }

  // Fallback for environments where cloud storage bucket is not configured
  const MAX_INLINE_BYTES = 6 * 1024 * 1024;
  if (file.size > MAX_INLINE_BYTES) {
    throw new Error(
      `File "${file.name}" (${formatBytes(file.size)}) exceeds the 6 MB limit when cloud storage is unavailable.`
    );
  }

  const dataUrl = await readFileAsDataUrl(file);
  return {
    id: `agr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fileName: file.name,
    fileUrl: dataUrl,
    fileType: ext,
    fileSize: formatBytes(file.size),
    mimeType: file.type || undefined,
    uploadedAt: new Date().toISOString()
  };
}

/**
 * Triggers a reliable browser download for either `/api/download-file/...` (authenticated)
 * or `data:` / direct URLs.
 */
export async function downloadAgreementFile(file: AgreementAttachment): Promise<void> {
  if (!file?.fileUrl) return;

  if (file.fileUrl.startsWith('/api/download-file/')) {
    const res = await window.fetch(file.fileUrl);
    if (!res.ok) {
      throw new Error(`Download failed (HTTP ${res.status})`);
    }
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = file.fileName || 'agreement-document';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    return;
  }

  const a = document.createElement('a');
  a.href = file.fileUrl;
  a.download = file.fileName || 'agreement-document';
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const dataUrlToBlob = (dataUrl: string): Blob => {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const bstr = atob(parts[1] || '');
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
};

export interface ResolvedPreviewData {
  objectUrl: string;
  revoke: boolean;
  mimeType: string;
  arrayBuffer?: ArrayBuffer;
  textContent?: string;
}

/**
 * Resolves an AgreementAttachment into a safe Blob URL (and optional ArrayBuffer / text)
 * for inline "See" previewing.
 */
export async function resolveAgreementPreview(
  file: AgreementAttachment
): Promise<ResolvedPreviewData> {
  let blob: Blob;

  if (file.fileUrl.startsWith('/api/download-file/')) {
    const res = await window.fetch(file.fileUrl);
    if (!res.ok) {
      throw new Error(`Could not load document (HTTP ${res.status})`);
    }
    blob = await res.blob();
  } else if (file.fileUrl.startsWith('data:')) {
    blob = dataUrlToBlob(file.fileUrl);
  } else {
    const res = await window.fetch(file.fileUrl);
    if (!res.ok) {
      throw new Error(`Could not load document (HTTP ${res.status})`);
    }
    blob = await res.blob();
  }

  const ext = (file.fileType || file.fileName.split('.').pop() || '').toUpperCase();
  const isPdf = ext === 'PDF' || (blob.type || file.mimeType || '').toLowerCase().includes('pdf');
  const mimeType = isPdf ? 'application/pdf' : (blob.type || file.mimeType || '');

  let arrayBuffer: ArrayBuffer | undefined;
  let textContent: string | undefined;

  if (isPdf || ['XLSX', 'XLS', 'CSV'].includes(ext)) {
    arrayBuffer = await blob.arrayBuffer();
  }
  if (['TXT', 'CSV', 'LOG', 'JSON'].includes(ext) || mimeType.startsWith('text/')) {
    textContent = await blob.text();
  }

  const finalBlob = isPdf && arrayBuffer && blob.type !== 'application/pdf'
    ? new Blob([arrayBuffer], { type: 'application/pdf' })
    : blob;
  const objectUrl = URL.createObjectURL(finalBlob);

  return {
    objectUrl,
    revoke: true,
    mimeType,
    arrayBuffer,
    textContent
  };
}
