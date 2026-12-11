import sharp from 'sharp';

export interface ProcessedImageVariants {
  width: number | null;
  height: number | null;
  previewBuffer: Buffer;
  previewMime: string;
  thumbBuffer: Buffer;
  thumbMime: string;
}

/**
 * Generates optimized WebP preview (1600px) and thumbnail (480px) variants
 * without altering the original upload buffer.
 */
export async function processImageVariants(
  originalBuffer: Buffer,
  fallbackMime: string,
): Promise<ProcessedImageVariants> {
  try {
    const pipeline = sharp(originalBuffer, { failOn: 'none' }).rotate();
    const metadata = await pipeline.metadata();

    const previewBuffer = await sharp(originalBuffer, { failOn: 'none' })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();

    const thumbBuffer = await sharp(originalBuffer, { failOn: 'none' })
      .rotate()
      .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();

    return {
      width: metadata.width ?? null,
      height: metadata.height ?? null,
      previewBuffer,
      previewMime: 'image/webp',
      thumbBuffer,
      thumbMime: 'image/webp',
    };
  } catch {
    // Graceful fallback (e.g., if a specific HEIC codec variant lacks decoder support):
    // preserve the original image for both preview & thumb rather than rejecting a valid photo.
    return {
      width: null,
      height: null,
      previewBuffer: originalBuffer,
      previewMime: fallbackMime,
      thumbBuffer: originalBuffer,
      thumbMime: fallbackMime,
    };
  }
}

export async function processCoverImage(originalBuffer: Buffer): Promise<Buffer> {
  try {
    return await sharp(originalBuffer, { failOn: 'none' })
      .rotate()
      .resize({ width: 1800, height: 1000, fit: 'cover', position: 'centre' })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    return originalBuffer;
  }
}
