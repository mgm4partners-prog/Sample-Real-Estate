import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { ALLOWED_IMAGE_MIME_TYPES, env, uploadDir, type AllowedImageMime } from '../../config';
import { HttpError } from '../../lib/httpError';

export const IMAGE_SUBDIR = 'images';
export const imageDir = path.join(uploadDir, IMAGE_SUBDIR);

const EXTENSIONS: Record<AllowedImageMime, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export function ensureUploadDirs(): void {
  fs.mkdirSync(imageDir, { recursive: true });
}

export function isAllowedImageMime(mime: string): mime is AllowedImageMime {
  return (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime);
}

/** Detects the real image type from the file signature so a renamed executable cannot pass as an image. */
export function sniffImageMime(header: Buffer): AllowedImageMime | null {
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return 'image/jpeg';
  if (header.length >= 8 && header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (header.length >= 6) {
    const sig = header.subarray(0, 6).toString('ascii');
    if (sig === 'GIF87a' || sig === 'GIF89a') return 'image/gif';
  }
  if (header.length >= 12 && header.subarray(0, 4).toString('ascii') === 'RIFF' && header.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

async function readHeader(filePath: string, bytes = 16): Promise<Buffer> {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await handle.read(buf, 0, bytes, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/** Verifies the stored file's signature matches its declared type; deletes it otherwise. */
export async function verifyStoredImage(file: Express.Multer.File): Promise<void> {
  const detected = sniffImageMime(await readHeader(file.path));
  if (!detected || detected !== file.mimetype) {
    await fs.promises.unlink(file.path).catch(() => undefined);
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'File content is not a valid image of the declared type');
  }
}

export function publicUrlFor(filename: string): string {
  return `${env.PUBLIC_URL.replace(/\/$/, '')}/uploads/${IMAGE_SUBDIR}/${encodeURIComponent(filename)}`;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    try {
      ensureUploadDirs();
      cb(null, imageDir);
    } catch (err) {
      cb(err as Error, imageDir);
    }
  },
  filename: (_req, file, cb) => {
    const ext = EXTENSIONS[file.mimetype as AllowedImageMime] ?? '';
    const datePrefix = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    cb(null, `${datePrefix}-${crypto.randomBytes(12).toString('hex')}${ext}`);
  },
});

export const imageUpload = multer({
  storage,
  limits: {
    fileSize: Math.round(env.MAX_UPLOAD_MB * 1024 * 1024),
    files: 1,
    fields: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (!isAllowedImageMime(file.mimetype)) {
      cb(
        new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', `Unsupported file type. Allowed: ${ALLOWED_IMAGE_MIME_TYPES.join(', ')}`),
      );
      return;
    }
    cb(null, true);
  },
});
