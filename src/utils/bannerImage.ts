export const BANNER_TARGET_WIDTH = 1920;
export const BANNER_TARGET_HEIGHT = 600;
export const RECOMMENDED_BANNER_ASPECT_RATIO = BANNER_TARGET_WIDTH / BANNER_TARGET_HEIGHT;
export const BANNER_ASPECT_TOLERANCE_RATIO = 0.2;
export const MAX_BANNER_INPUT_BYTES = 15 * 1024 * 1024;
export const TARGET_BANNER_COMPRESSED_BYTES = 600 * 1024;

export const ALLOWED_BANNER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export interface BannerCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  targetWidth: number;
  targetHeight: number;
}

export interface ProcessedBannerImage {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  mimeType: string;
}

export interface BannerAspectCheck {
  width: number;
  height: number;
  ratio: number;
  ratioLabel: string;
  recommendedRatio: number;
  isFarFromRecommended: boolean;
  direction: 'match' | 'too-tall' | 'too-wide';
  message?: string;
}

export interface OriginalBannerPreview {
  previewUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  mimeType: string;
  aspectCheck: BannerAspectCheck | null;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function formatAspectRatioLabel(width: number, height: number): string {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return '—';
  }
  const divisor = gcd(width, height);
  const simpW = Math.round(width / divisor);
  const simpH = Math.round(height / divisor);
  if (simpW <= 32 && simpH <= 32) {
    return `${simpW}:${simpH}`;
  }
  return `${(width / height).toFixed(2)}:1`;
}

export function evaluateBannerAspectRatio(
  width: number,
  height: number,
  recommendedRatio = RECOMMENDED_BANNER_ASPECT_RATIO,
  toleranceRatio = BANNER_ASPECT_TOLERANCE_RATIO
): BannerAspectCheck | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  const ratio = width / height;
  const ratioLabel = formatAspectRatioLabel(width, height);
  const relativeDiff = (ratio - recommendedRatio) / recommendedRatio;
  const isFarFromRecommended = Math.abs(relativeDiff) > toleranceRatio;

  if (!isFarFromRecommended) {
    return {
      width,
      height,
      ratio,
      ratioLabel,
      recommendedRatio,
      isFarFromRecommended: false,
      direction: 'match',
    };
  }

  const direction = ratio < recommendedRatio ? 'too-tall' : 'too-wide';
  const shapeDesc = direction === 'too-tall' ? 'taller' : 'wider';
  const message = `Image ratio ${ratioLabel} (${width}×${height}) is ${shapeDesc} than the recommended 3.2:1 (e.g. 1920×600). It will be uploaded as-is without auto-cropping, and the homepage slider will crop edges to fill the banner frame.`;

  return {
    width,
    height,
    ratio,
    ratioLabel,
    recommendedRatio,
    isFarFromRecommended: true,
    direction,
    message,
  };
}

export function validateBannerImageFile(file: {
  type: string;
  size: number;
  name?: string;
}): { valid: boolean; error?: string } {
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_BANNER_MIME_TYPES.has(mime)) {
    return {
      valid: false,
      error: 'Unsupported file format. Upload a JPG, PNG, or WebP image.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'Selected image file is empty.' };
  }
  if (file.size > MAX_BANNER_INPUT_BYTES) {
    return {
      valid: false,
      error: 'Image file must be 15 MB or smaller before compression.',
    };
  }
  return { valid: true };
}

export function computeBannerCropRect(
  srcWidth: number,
  srcHeight: number,
  targetWidth = BANNER_TARGET_WIDTH,
  targetHeight = BANNER_TARGET_HEIGHT
): BannerCropRect {
  if (srcWidth <= 0 || srcHeight <= 0 || targetWidth <= 0 || targetHeight <= 0) {
    return {
      sx: 0,
      sy: 0,
      sw: Math.max(1, srcWidth),
      sh: Math.max(1, srcHeight),
      targetWidth,
      targetHeight,
    };
  }

  const targetRatio = targetWidth / targetHeight;
  const srcRatio = srcWidth / srcHeight;

  if (srcRatio > targetRatio) {
    const sw = Math.max(1, Math.round(srcHeight * targetRatio));
    const sx = Math.max(0, Math.round((srcWidth - sw) / 2));
    return {
      sx,
      sy: 0,
      sw,
      sh: srcHeight,
      targetWidth,
      targetHeight,
    };
  }

  const sh = Math.max(1, Math.round(srcWidth / targetRatio));
  const sy = Math.max(0, Math.round((srcHeight - sh) / 2));
  return {
    sx: 0,
    sy,
    sw: srcWidth,
    sh,
    targetWidth,
    targetHeight,
  };
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode the selected image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode compressed banner image.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

/**
 * Validates a banner image file and reads its original dimensions/aspect ratio
 * without cropping, resizing, or re-encoding the image.
 */
export async function inspectBannerImageFile(
  file: File
): Promise<OriginalBannerPreview> {
  const check = validateBannerImageFile(file);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid banner image.');
  }

  const previewUrl = URL.createObjectURL(file);
  try {
    const dims = await new Promise<{ width: number; height: number }>(
      (resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          resolve({
            width: img.naturalWidth || img.width || 0,
            height: img.naturalHeight || img.height || 0,
          });
        };
        img.onerror = () => {
          reject(new Error('Could not decode the selected image file.'));
        };
        img.src = previewUrl;
      }
    );

    return {
      previewUrl,
      width: dims.width,
      height: dims.height,
      originalBytes: file.size,
      mimeType: file.type || 'image/*',
      aspectCheck: evaluateBannerAspectRatio(dims.width, dims.height),
    };
  } catch (err) {
    URL.revokeObjectURL(previewUrl);
    throw err;
  }
}

export async function processBannerImageFile(
  file: File
): Promise<ProcessedBannerImage> {
  const check = validateBannerImageFile(file);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid banner image.');
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  const crop = computeBannerCropRect(
    srcWidth,
    srcHeight,
    BANNER_TARGET_WIDTH,
    BANNER_TARGET_HEIGHT
  );

  const canvas = document.createElement('canvas');
  canvas.width = BANNER_TARGET_WIDTH;
  canvas.height = BANNER_TARGET_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas rendering is unavailable.');
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, BANNER_TARGET_WIDTH, BANNER_TARGET_HEIGHT);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    0,
    0,
    BANNER_TARGET_WIDTH,
    BANNER_TARGET_HEIGHT
  );

  const qualities = [0.88, 0.8, 0.72, 0.64];
  let bestBlob = await canvasToBlob(canvas, 'image/jpeg', qualities[0]);
  for (let i = 1; i < qualities.length; i += 1) {
    if (bestBlob.size <= TARGET_BANNER_COMPRESSED_BYTES) break;
    bestBlob = await canvasToBlob(canvas, 'image/jpeg', qualities[i]);
  }

  const previewUrl = URL.createObjectURL(bestBlob);
  return {
    blob: bestBlob,
    previewUrl,
    width: BANNER_TARGET_WIDTH,
    height: BANNER_TARGET_HEIGHT,
    originalBytes: file.size,
    compressedBytes: bestBlob.size,
    mimeType: bestBlob.type || 'image/jpeg',
  };
}

export const FAVICON_TARGET_SIZE = 32;
export const MAX_FAVICON_INPUT_BYTES = 10 * 1024 * 1024;

export const ALLOWED_FAVICON_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/svg+xml',
]);

export interface ProcessedFavicon {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  mimeType: string;
}

export function validateFaviconImageFile(file: {
  type: string;
  size: number;
  name?: string;
}): { valid: boolean; error?: string } {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  const isIcoByName = name.endsWith('.ico');
  if (!ALLOWED_FAVICON_MIME_TYPES.has(mime) && !isIcoByName) {
    return {
      valid: false,
      error: 'Unsupported favicon format. Upload a PNG, JPG, WebP, or ICO file.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'Selected favicon file is empty.' };
  }
  if (file.size > MAX_FAVICON_INPUT_BYTES) {
    return {
      valid: false,
      error: 'Favicon image must be 10 MB or smaller before resizing.',
    };
  }
  return { valid: true };
}

export function computeSquareCropRect(
  srcWidth: number,
  srcHeight: number,
  targetSize = FAVICON_TARGET_SIZE
): BannerCropRect {
  if (srcWidth <= 0 || srcHeight <= 0 || targetSize <= 0) {
    return {
      sx: 0,
      sy: 0,
      sw: Math.max(1, srcWidth),
      sh: Math.max(1, srcHeight),
      targetWidth: targetSize,
      targetHeight: targetSize,
    };
  }

  const side = Math.min(srcWidth, srcHeight);
  const sx = Math.max(0, Math.round((srcWidth - side) / 2));
  const sy = Math.max(0, Math.round((srcHeight - side) / 2));

  return {
    sx,
    sy,
    sw: side,
    sh: side,
    targetWidth: targetSize,
    targetHeight: targetSize,
  };
}

export async function processFaviconFile(file: File): Promise<ProcessedFavicon> {
  const check = validateFaviconImageFile(file);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid favicon file.');
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  const crop = computeSquareCropRect(srcWidth, srcHeight, FAVICON_TARGET_SIZE);

  const canvas = document.createElement('canvas');
  canvas.width = FAVICON_TARGET_SIZE;
  canvas.height = FAVICON_TARGET_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas rendering is unavailable.');
  }

  ctx.clearRect(0, 0, FAVICON_TARGET_SIZE, FAVICON_TARGET_SIZE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    0,
    0,
    FAVICON_TARGET_SIZE,
    FAVICON_TARGET_SIZE
  );

  const blob = await canvasToBlob(canvas, 'image/png', 1.0);
  const previewUrl = URL.createObjectURL(blob);

  return {
    blob,
    previewUrl,
    width: FAVICON_TARGET_SIZE,
    height: FAVICON_TARGET_SIZE,
    originalBytes: file.size,
    compressedBytes: blob.size,
    mimeType: 'image/png',
  };
}

export function formatFileBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
