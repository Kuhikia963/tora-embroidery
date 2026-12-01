import { VerifiedUpiScreenshot } from '../types/clinical';

export type UpiValidationStage = 'format' | 'signature' | 'image_quality' | 'content' | 'network';

export interface UpiValidationOutcome {
  ok: boolean;
  verified?: VerifiedUpiScreenshot;
  errorTitle?: string;
  errorMessage?: string;
  stage?: UpiValidationStage;
  code?: string;
}

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png']);
const MIN_FILE_BYTES = 1024; // 1 KB minimum to block empty/stub files
const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB maximum
const MIN_IMAGE_DIMENSION = 180; // Minimum width/height in px for a readable screenshot

const PROHIBITED_EXTENSION_LABELS: Record<string, string> = {
  pdf: 'PDF document',
  doc: 'Word document (.doc)',
  docx: 'Word document (.docx)',
  xls: 'Excel spreadsheet (.xls)',
  xlsx: 'Excel spreadsheet (.xlsx)',
  csv: 'CSV spreadsheet',
  gif: 'GIF image',
  bmp: 'BMP image',
  tif: 'TIFF image',
  tiff: 'TIFF image',
  webp: 'WEBP image',
  svg: 'SVG vector image',
  heic: 'HEIC image',
  heif: 'HEIF image',
  ico: 'ICO icon file',
  zip: 'ZIP archive',
  rar: 'RAR archive',
  '7z': '7Z compressed archive',
  tar: 'TAR archive',
  gz: 'GZIP archive',
  txt: 'Text file',
  html: 'HTML file',
  htm: 'HTML file',
};

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function getFileExtension(fileName: string): string {
  const clean = fileName.trim();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === clean.length - 1) return '';
  return clean.slice(lastDot + 1).toLowerCase();
}

/**
 * Inspects actual binary magic bytes of a file to determine its real format,
 * independent of file extension or browser-reported MIME type.
 */
function detectBinaryFormat(bytes: Uint8Array): {
  format: 'image/png' | 'image/jpeg' | 'pdf' | 'zip_or_office' | 'rar' | 'ole_office' | 'gif' | 'webp' | 'bmp' | 'tiff' | 'svg_or_xml' | 'unknown';
  label: string;
} {
  if (bytes.length < 4) {
    return { format: 'unknown', label: 'unknown or truncated file' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { format: 'image/png', label: 'PNG image' };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { format: 'image/jpeg', label: 'JPEG image' };
  }

  // PDF: %PDF (25 50 44 46)
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return { format: 'pdf', label: 'PDF document' };
  }

  // ZIP / DOCX / XLSX: PK\x03\x04 or PK\x05\x06
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) {
    return { format: 'zip_or_office', label: 'ZIP / Office document (DOCX/XLSX)' };
  }

  // RAR: Rar! (52 61 72 21)
  if (bytes[0] === 0x52 && bytes[1] === 0x61 && bytes[2] === 0x72 && bytes[3] === 0x21) {
    return { format: 'rar', label: 'RAR compressed archive' };
  }

  // Legacy DOC/XLS OLE2: D0 CF 11 E0 A1 B1 1A E1
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    return { format: 'ole_office', label: 'Microsoft Office document (DOC/XLS)' };
  }

  // GIF: GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return { format: 'gif', label: 'GIF image' };
  }

  // WEBP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { format: 'webp', label: 'WEBP image' };
  }

  // BMP: BM
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return { format: 'bmp', label: 'BMP image' };
  }

  // TIFF: II*\0 or MM\0*
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
  ) {
    return { format: 'tiff', label: 'TIFF image' };
  }

  // SVG / XML / HTML text headers
  const headerAscii = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trimStart().toLowerCase();
  if (headerAscii.startsWith('<svg') || headerAscii.startsWith('<?xml') || headerAscii.startsWith('<!doctype') || headerAscii.startsWith('<html')) {
    return { format: 'svg_or_xml', label: 'SVG / XML / HTML file' };
  }

  return { format: 'unknown', label: 'unrecognized file format' };
}

/**
 * Decodes the image in the browser to verify it is a valid, non-corrupt, non-blank image
 * with readable screenshot dimensions.
 */
async function inspectImageDimensionsAndBlankness(
  file: File
): Promise<{ ok: true; width: number; height: number } | { ok: false; title: string; message: string }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;

      if (width < MIN_IMAGE_DIMENSION || height < MIN_IMAGE_DIMENSION) {
        URL.revokeObjectURL(objectUrl);
        resolve({
          ok: false,
          title: 'Image Too Small or Unreadable',
          message: `Uploaded image (${width}×${height}px) is too small to be a readable UPI payment confirmation screenshot. Please upload a full, clear screenshot.`,
        });
        return;
      }

      try {
        const canvas = document.createElement('canvas');
        const sampleW = 64;
        const sampleH = 64;
        canvas.width = sampleW;
        canvas.height = sampleH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, sampleW, sampleH);
          const pixels = ctx.getImageData(0, 0, sampleW, sampleH).data;
          let sumLum = 0;
          let sumSqLum = 0;
          const totalPixels = sampleW * sampleH;
          for (let i = 0; i < pixels.length; i += 4) {
            const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
            sumLum += lum;
            sumSqLum += lum * lum;
          }
          const mean = sumLum / totalPixels;
          const variance = Math.max(0, sumSqLum / totalPixels - mean * mean);
          const stdDev = Math.sqrt(variance);

          if (stdDev < 5) {
            URL.revokeObjectURL(objectUrl);
            resolve({
              ok: false,
              title: 'Blank or Solid-Color Image Rejected',
              message:
                'The uploaded image appears blank or contains no visible UPI payment confirmation details. Please upload a genuine screenshot of your successful UPI payment.',
            });
            return;
          }
        }
      } catch {
        // Canvas readback unavailable; server-side inspection will still verify image content
      }

      URL.revokeObjectURL(objectUrl);
      resolve({ ok: true, width, height });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        ok: false,
        title: 'Corrupted or Invalid Image File',
        message:
          'This file could not be decoded as a valid JPG or PNG image. Please upload an uncorrupted UPI payment confirmation screenshot.',
      });
    };

    img.src = objectUrl;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Full dual-layer UPI payment screenshot validation:
 * 1. Frontend strict extension, MIME, size, binary magic-byte cross-match, and blank-image check.
 * 2. Backend independent format/magic-byte verification + multimodal UPI payment confirmation check.
 */
export async function validateAndVerifyUpiScreenshot(
  file: File,
  signal?: AbortSignal
): Promise<UpiValidationOutcome> {
  const fileName = file.name || '';
  const ext = getFileExtension(fileName);

  // 1. Extension allowlist check
  if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
    const prohibitedLabel = ext && PROHIBITED_EXTENSION_LABELS[ext] ? PROHIBITED_EXTENSION_LABELS[ext] : null;
    return {
      ok: false,
      stage: 'format',
      code: 'unsupported_extension',
      errorTitle: 'Unsupported File Format',
      errorMessage: prohibitedLabel
        ? `${prohibitedLabel} files are strictly not allowed. Please upload only a JPG, JPEG, or PNG screenshot of your successful UPI payment confirmation.`
        : 'Only JPG, JPEG, and PNG screenshots of successful UPI payment confirmations are accepted.',
    };
  }

  // 2. Reported MIME type check
  const claimedMime = (file.type || '').toLowerCase().trim();
  if (!ALLOWED_MIME_TYPES.has(claimedMime)) {
    return {
      ok: false,
      stage: 'format',
      code: 'unsupported_mime',
      errorTitle: 'Invalid File MIME Type',
      errorMessage:
        'The selected file does not have a valid JPG or PNG image MIME type. Only genuine JPG, JPEG, or PNG UPI payment screenshots are accepted.',
    };
  }

  // 3. File size bounds check
  if (file.size < MIN_FILE_BYTES) {
    return {
      ok: false,
      stage: 'format',
      code: 'file_too_small',
      errorTitle: 'File Too Small or Empty',
      errorMessage:
        'This file is empty or too small to be a valid UPI payment screenshot. Please upload a clear JPG or PNG screenshot.',
    };
  }

  if (file.size > MAX_FILE_BYTES) {
    return {
      ok: false,
      stage: 'format',
      code: 'file_too_large',
      errorTitle: 'File Size Exceeds Limit',
      errorMessage: `This file (${formatFileSize(file.size)}) exceeds the 8 MB limit. Please upload a standard JPG or PNG payment screenshot.`,
    };
  }

  // 4. Binary magic-byte inspection & extension cross-match (blocks renamed files like PDF -> JPG)
  let headerBytes: Uint8Array;
  try {
    const headerBuffer = await file.slice(0, 64).arrayBuffer();
    headerBytes = new Uint8Array(headerBuffer);
  } catch {
    return {
      ok: false,
      stage: 'signature',
      code: 'read_error',
      errorTitle: 'Unable to Inspect File',
      errorMessage: 'Could not read the selected file signature. Please try selecting your screenshot again.',
    };
  }

  const detected = detectBinaryFormat(headerBytes);
  if (detected.format !== 'image/jpeg' && detected.format !== 'image/png') {
    return {
      ok: false,
      stage: 'signature',
      code: 'spoofed_or_renamed_file',
      errorTitle: 'File Format Mismatch Detected',
      errorMessage: `This file has a .${ext} extension, but its actual contents are a ${detected.label}. Renamed or unsupported files are strictly rejected. Please upload a genuine JPG, JPEG, or PNG UPI screenshot.`,
    };
  }

  const expectedMimeForExt = ext === 'png' ? 'image/png' : 'image/jpeg';
  if (detected.format !== expectedMimeForExt || detected.format !== claimedMime) {
    return {
      ok: false,
      stage: 'signature',
      code: 'extension_mime_mismatch',
      errorTitle: 'Extension Does Not Match Image Format',
      errorMessage: `File extension (.${ext}) does not match the actual image format (${detected.label}). Renamed files are not accepted — please upload the original JPG, JPEG, or PNG screenshot.`,
    };
  }

  // 5. Decode image & check dimensions / blankness
  const qualityCheck = await inspectImageDimensionsAndBlankness(file);
  if ('title' in qualityCheck) {
    return {
      ok: false,
      stage: 'image_quality',
      code: 'invalid_image_quality',
      errorTitle: qualityCheck.title,
      errorMessage: qualityCheck.message,
    };
  }

  // 6. Read Data URL and send to server for independent backend format + UPI content verification
  let dataUrl: string;
  try {
    dataUrl = await readFileAsDataUrl(file);
  } catch {
    return {
      ok: false,
      stage: 'network',
      code: 'read_failed',
      errorTitle: 'Could Not Process Screenshot',
      errorMessage: 'Failed to prepare the screenshot for verification. Please try again.',
    };
  }

  const commaIdx = dataUrl.indexOf(',');
  const base64Body = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
  if (!base64Body) {
    return {
      ok: false,
      stage: 'format',
      code: 'invalid_data_url',
      errorTitle: 'Invalid Image Data',
      errorMessage: 'Could not read image data. Please select a valid JPG or PNG screenshot.',
    };
  }

  try {
    const res = await fetch('/api/verify-upi-screenshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        fileName,
        claimedMimeType: claimedMime,
        imageBase64: base64Body,
      }),
    });

    const payload = await res.json().catch(() => ({}));

    if (!res.ok || !payload.verified) {
      return {
        ok: false,
        stage: res.status === 400 ? 'signature' : 'content',
        code: payload.code || 'verification_rejected',
        errorTitle: payload.errorTitle || 'UPI Payment Screenshot Rejected',
        errorMessage:
          payload.error ||
          'This image could not be verified as a genuine successful UPI payment confirmation. Please upload a clear screenshot from Google Pay, PhonePe, Paytm, BHIM, or your banking UPI app.',
      };
    }

    return {
      ok: true,
      verified: {
        dataUrl,
        fileName,
        fileSizeLabel: formatFileSize(file.size),
        mimeType: payload.mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
        verified: true,
        detectedApp: payload.detectedApp || 'UPI App',
        verifiedAt: payload.verifiedAt || new Date().toISOString(),
        verificationToken: payload.verificationToken,
      },
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return {
        ok: false,
        stage: 'network',
        code: 'aborted',
        errorTitle: 'Verification Cancelled',
        errorMessage: 'Verification was interrupted. Please re-upload your screenshot.',
      };
    }
    return {
      ok: false,
      stage: 'network',
      code: 'network_error',
      errorTitle: 'Verification Service Unavailable',
      errorMessage:
        'Could not reach the UPI payment verification server. Please check your connection and try uploading your screenshot again.',
    };
  }
}
