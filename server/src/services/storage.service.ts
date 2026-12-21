import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { fileTypeFromBuffer } from 'file-type';
import { env } from '../config/env.js';
import { AppError } from '../utils/apiError.js';

const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads-dev');

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DOC_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

if (env.capabilities.cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export interface StoredFile {
  storageMode: 'cloudinary' | 'dev-local';
  publicId: string;
  url: string;
  mimeType: string;
  bytes: number;
  width?: number;
  height?: number;
}

export async function validateFileMagicBytes(
  buffer: Buffer,
  kind: 'image' | 'document',
): Promise<string> {
  const maxBytes = kind === 'image' ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new AppError(
      400,
      'INVALID_FILE_SIZE',
      `File size must be between 1 byte and ${kind === 'image' ? '5 MB' : '10 MB'}`,
    );
  }
  const detected = await fileTypeFromBuffer(buffer);
  const allowed = kind === 'image' ? IMAGE_MIMES : DOC_MIMES;
  if (!detected || !allowed.has(detected.mime)) {
    throw new AppError(
      400,
      'INVALID_FILE_TYPE',
      kind === 'image'
        ? 'Only JPEG, PNG, and WebP images are permitted'
        : 'Only JPEG, PNG, WebP, or PDF documents are permitted',
    );
  }
  return detected.mime;
}

/**
 * Storage abstraction:
 * - Uses Cloudinary when CLOUDINARY_* credentials are configured.
 * - Falls back to a gitignored local dev folder (NEVER pretending it uploaded to Cloudinary)
 *   only outside production, served transparently via /api/v1/uploads/dev/:filename.
 */
export async function storeUploadedFile(
  buffer: Buffer,
  kind: 'image' | 'document',
  folder: string,
): Promise<StoredFile> {
  const mimeType = await validateFileMagicBytes(buffer, kind);

  if (env.capabilities.cloudinaryConfigured) {
    const uploadResult = await new Promise<{
      public_id: string;
      secure_url: string;
      bytes: number;
      width?: number;
      height?: number;
    }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `farm2near/${env.NODE_ENV}/${folder}`,
          resource_type: kind === 'document' ? 'auto' : 'image',
          type: kind === 'document' ? 'authenticated' : 'upload',
          overwrite: false,
        },
        (error, result) => {
          if (error || !result) {
            reject(error ?? new Error('Cloudinary upload returned empty result'));
            return;
          }
          resolve(result);
        },
      );
      stream.end(buffer);
    });

    return {
      storageMode: 'cloudinary',
      publicId: uploadResult.public_id,
      url: uploadResult.secure_url,
      mimeType,
      bytes: uploadResult.bytes,
      width: uploadResult.width,
      height: uploadResult.height,
    };
  }

  if (env.isProd) {
    throw new AppError(
      503,
      'STORAGE_NOT_CONFIGURED',
      'File storage is not configured on this server.',
    );
  }

  await fs.mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  const ext =
    mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/webp'
        ? 'webp'
        : mimeType === 'application/pdf'
          ? 'pdf'
          : 'jpg';
  const filename = `${kind}-${crypto.randomUUID()}.${ext}`;
  const dest = path.join(LOCAL_UPLOAD_DIR, filename);
  await fs.writeFile(dest, buffer);

  return {
    storageMode: 'dev-local',
    publicId: `dev-local/${filename}`,
    url: `/api/v1/uploads/dev/${filename}`,
    mimeType,
    bytes: buffer.length,
  };
}

export function getLocalUploadPath(filename: string): string | null {
  if (!/^(image|document)-[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/i.test(filename)) {
    return null;
  }
  const full = path.resolve(LOCAL_UPLOAD_DIR, filename);
  if (!full.startsWith(LOCAL_UPLOAD_DIR)) {
    return null;
  }
  return full;
}

export async function deleteStoredFile(publicId: string): Promise<void> {
  if (publicId.startsWith('dev-local/')) {
    const filename = publicId.slice('dev-local/'.length);
    const full = getLocalUploadPath(filename);
    if (full) {
      await fs.unlink(full).catch(() => undefined);
    }
    return;
  }
  if (env.capabilities.cloudinaryConfigured && !publicId.startsWith('dev-placeholder/')) {
    await cloudinary.uploader.destroy(publicId).catch(() => undefined);
  }
}
