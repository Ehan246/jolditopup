export const CLOUDINARY_CONFIG = {
  cloudName: 'llejx9eu',
  uploadPreset: 'joldi_topup_preset',
  uploadEndpoint: 'https://api.cloudinary.com/v1_1/llejx9eu/image/upload',
} as const;

export interface CloudinaryUploadResponse {
  secure_url: string;
  public_id: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

export interface CloudinaryUploadOptions {
  folder?: string;
  onProgress?: (percent: number) => void;
}

export function isCloudinaryUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return lower.includes('res.cloudinary.com/');
}

/**
 * Inserts a Cloudinary URL transformation segment right after `/upload/`.
 * Example: .../image/upload/v123/img.jpg -> .../image/upload/c_fill,w_1920,h_600/v123/img.jpg
 */
export function applyCloudinaryTransformation(
  url: string,
  transformation: string
): string {
  const cleanUrl = url.trim();
  const cleanTransform = transformation.trim().replace(/^\/+|\/+$/g, '');
  if (!cleanUrl || !cleanTransform) return cleanUrl;

  const marker = '/upload/';
  const idx = cleanUrl.indexOf(marker);
  if (idx === -1) return cleanUrl;

  const prefix = cleanUrl.slice(0, idx + marker.length);
  const rest = cleanUrl.slice(idx + marker.length);
  if (rest.startsWith(`${cleanTransform}/`)) {
    return cleanUrl;
  }
  return `${prefix}${cleanTransform}/${rest}`;
}

/**
 * Transforms a Cloudinary banner URL to exact 1920x600 fill crop (/c_fill,w_1920,h_600/).
 */
export function transformCloudinaryBannerUrl(url: string): string {
  return applyCloudinaryTransformation(url, 'c_fill,w_1920,h_600');
}

/**
 * Transforms a Cloudinary favicon URL to exact 32x32 fill crop (/c_fill,w_32,h_32/).
 */
export function transformCloudinaryFaviconUrl(url: string): string {
  return applyCloudinaryTransformation(url, 'c_fill,w_32,h_32');
}

/**
 * Transforms a Cloudinary game icon URL to exact 256x256 fill crop (/c_fill,w_256,h_256/).
 */
export function transformCloudinaryGameIconUrl(url: string): string {
  return applyCloudinaryTransformation(url, 'c_fill,w_256,h_256');
}

/**
 * Transforms a Cloudinary package icon URL to exact 64x64 fill crop (/c_fill,w_64,h_64/).
 */
export function transformCloudinaryPackageIconUrl(url: string): string {
  return applyCloudinaryTransformation(url, 'c_fill,w_64,h_64');
}

/**
 * Transforms a Cloudinary main logo URL to crisp horizontal proportions (/c_fit,w_320,h_96/).
 */
export function transformCloudinaryLogoUrl(url: string): string {
  return applyCloudinaryTransformation(url, 'c_fit,w_320,h_96');
}

/**
 * Transforms a Cloudinary homepage popup image URL (/c_limit,w_900,h_600/).
 */
export function transformCloudinaryPopupUrl(url: string): string {
  return applyCloudinaryTransformation(url, 'c_limit,w_900,h_600');
}

/**
 * Uploads an image file/blob directly to Cloudinary using unsigned upload preset.
 */
export async function uploadToCloudinary(
  file: File | Blob,
  options?: CloudinaryUploadOptions
): Promise<CloudinaryUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_CONFIG.uploadPreset);
  if (options?.folder) {
    formData.append('folder', options.folder);
  }

  if (options?.onProgress && typeof XMLHttpRequest !== 'undefined') {
    return new Promise<CloudinaryUploadResponse>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', CLOUDINARY_CONFIG.uploadEndpoint);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(
            99,
            Math.round((event.loaded / event.total) * 100)
          );
          options.onProgress?.(pct);
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as Partial<CloudinaryUploadResponse> & {
            error?: { message?: string };
          };
          if (xhr.status >= 200 && xhr.status < 300 && parsed.secure_url) {
            options.onProgress?.(100);
            resolve({
              secure_url: parsed.secure_url,
              public_id: parsed.public_id ?? '',
              width: Number(parsed.width ?? 0),
              height: Number(parsed.height ?? 0),
              format: String(parsed.format ?? ''),
              bytes: Number(parsed.bytes ?? 0),
            });
          } else {
            reject(
              new Error(
                parsed.error?.message ||
                  `Cloudinary upload failed (HTTP ${xhr.status}).`
              )
            );
          }
        } catch {
          reject(new Error(`Cloudinary upload failed (HTTP ${xhr.status}).`));
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error while uploading image to Cloudinary.'));
      };

      xhr.send(formData);
    });
  }

  const response = await fetch(CLOUDINARY_CONFIG.uploadEndpoint, {
    method: 'POST',
    body: formData,
  });

  const data = (await response.json().catch(() => ({}))) as Partial<CloudinaryUploadResponse> & {
    error?: { message?: string };
  };

  if (!response.ok || !data.secure_url) {
    throw new Error(
      data.error?.message || `Cloudinary upload failed (HTTP ${response.status}).`
    );
  }

  options?.onProgress?.(100);
  return {
    secure_url: data.secure_url,
    public_id: data.public_id ?? '',
    width: Number(data.width ?? 0),
    height: Number(data.height ?? 0),
    format: String(data.format ?? ''),
    bytes: Number(data.bytes ?? 0),
  };
}

/**
 * Uploads a homepage banner image to Cloudinary as-is and returns the original secure URL
 * (no automatic cropping or resizing transformation applied).
 */
export async function uploadBannerToCloudinary(
  file: File | Blob,
  onProgress?: (percent: number) => void
): Promise<{
  imageUrl: string;
  rawSecureUrl: string;
  publicId: string;
  width: number;
  height: number;
  bytes: number;
}> {
  const result = await uploadToCloudinary(file, {
    folder: 'joldi_banners',
    onProgress,
  });
  return {
    imageUrl: result.secure_url,
    rawSecureUrl: result.secure_url,
    publicId: result.public_id,
    width: result.width,
    height: result.height,
    bytes: result.bytes,
  };
}

/**
 * Uploads a site favicon to Cloudinary and returns the 32x32 transformed URL.
 */
export async function uploadFaviconToCloudinary(
  file: File | Blob,
  onProgress?: (percent: number) => void
): Promise<{ faviconUrl: string; rawSecureUrl: string; publicId: string }> {
  const result = await uploadToCloudinary(file, {
    folder: 'joldi_branding',
    onProgress,
  });
  const faviconUrl = transformCloudinaryFaviconUrl(result.secure_url);
  return {
    faviconUrl,
    rawSecureUrl: result.secure_url,
    publicId: result.public_id,
  };
}

/**
 * Uploads a game icon to Cloudinary and returns the transformed 256x256 URL.
 */
export async function uploadGameIconToCloudinary(
  file: File | Blob,
  onProgress?: (percent: number) => void
): Promise<{ imageUrl: string; rawSecureUrl: string }> {
  const result = await uploadToCloudinary(file, {
    folder: 'joldi_games',
    onProgress,
  });
  const imageUrl = transformCloudinaryGameIconUrl(result.secure_url);
  return { imageUrl, rawSecureUrl: result.secure_url };
}

/**
 * Uploads a package icon to Cloudinary and returns the transformed 64x64 URL.
 */
export async function uploadPackageIconToCloudinary(
  file: File | Blob,
  onProgress?: (percent: number) => void
): Promise<{ imageUrl: string; rawSecureUrl: string }> {
  const result = await uploadToCloudinary(file, {
    folder: 'joldi_packages',
    onProgress,
  });
  const imageUrl = transformCloudinaryPackageIconUrl(result.secure_url);
  return { imageUrl, rawSecureUrl: result.secure_url };
}

/**
 * Uploads a main brand logo to Cloudinary and returns the transformed URL.
 */
export async function uploadLogoToCloudinary(
  file: File | Blob,
  onProgress?: (percent: number) => void
): Promise<{ logoUrl: string; rawSecureUrl: string; publicId: string }> {
  const result = await uploadToCloudinary(file, {
    folder: 'joldi_branding',
    onProgress,
  });
  const logoUrl = transformCloudinaryLogoUrl(result.secure_url);
  return {
    logoUrl,
    rawSecureUrl: result.secure_url,
    publicId: result.public_id,
  };
}

/**
 * Uploads a homepage popup image to Cloudinary and returns the transformed URL.
 */
export async function uploadPopupImageToCloudinary(
  file: File | Blob,
  onProgress?: (percent: number) => void
): Promise<{ imageUrl: string; rawSecureUrl: string }> {
  const result = await uploadToCloudinary(file, {
    folder: 'joldi_popups',
    onProgress,
  });
  const imageUrl = transformCloudinaryPopupUrl(result.secure_url);
  return { imageUrl, rawSecureUrl: result.secure_url };
}
