'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/guards';
import { getPortraitStoragePaths, toPortraitThumbPath } from '@/lib/saints/format';
import {
  detectSupportedImageFormat,
  MAX_PORTRAIT_UPLOAD_BYTES,
  normalizePortraitBuffer,
  PORTRAIT_PATH_PATTERN,
} from '@/lib/saints/tint';

export type UploadPortraitResult =
  | {
      ok: true;
      portraitPath: string;
      portraitUrl: string | null;
      width: number;
      height: number;
      tintPrimary: string;
      tintSecondary: string;
    }
  | { ok: false; error: string };

const PreviousPortraitPathSchema = z.string().trim().regex(PORTRAIT_PATH_PATTERN).nullable().optional();

const CleanupOrphanPortraitSchema = z.object({
  portraitPath: z.string().trim().regex(PORTRAIT_PATH_PATTERN),
});

function buildPublicPortraitUrl(portraitPath: string): string | null {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const cleanPath = portraitPath.trim().replace(/^\/+/, '');
  if (!baseUrl || !cleanPath) return null;
  return `${baseUrl}/storage/v1/object/public/saint-portraits/${cleanPath}`;
}

export async function uploadPortraitAction(formData: FormData): Promise<UploadPortraitResult> {
  const { supabase } = await requireAdmin();

  if (!(formData instanceof FormData)) {
    return { ok: false, error: 'Invalid upload request.' };
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size <= 0) {
    return { ok: false, error: 'Please choose an image file to upload.' };
  }

  if (file.size > MAX_PORTRAIT_UPLOAD_BYTES) {
    return { ok: false, error: 'Portrait must be 15 MB or smaller.' };
  }

  const rawPreviousPath = formData.get('previousPortraitPath');
  const previousParsed = PreviousPortraitPathSchema.safeParse(
    typeof rawPreviousPath === 'string' ? rawPreviousPath : null,
  );
  const previousPortraitPath = previousParsed.success ? previousParsed.data ?? null : null;

  const inputBuffer = Buffer.from(await file.arrayBuffer());
  if (inputBuffer.byteLength <= 0) {
    return { ok: false, error: 'Please choose an image file to upload.' };
  }

  if (inputBuffer.byteLength > MAX_PORTRAIT_UPLOAD_BYTES) {
    return { ok: false, error: 'Portrait must be 15 MB or smaller.' };
  }

  const detectedFormat = detectSupportedImageFormat(inputBuffer);
  if (!detectedFormat) {
    return {
      ok: false,
      error: 'Unsupported image format. Upload a JPEG, PNG, WebP, or HEIC/HEIF photo.',
    };
  }

  let normalized: Awaited<ReturnType<typeof normalizePortraitBuffer>>;
  try {
    normalized = await normalizePortraitBuffer(inputBuffer);
  } catch (error) {
    console.error(
      'uploadPortraitAction normalization failed',
      error instanceof Error ? error.message : 'unknown',
    );
    return {
      ok: false,
      error:
        detectedFormat === 'heic'
          ? 'Could not process that HEIC/HEIF photo. Please try converting it to JPEG or PNG.'
          : 'Could not process that image. Please try another JPEG, PNG, or WebP photo.',
    };
  }

  const portraitPath = `${randomUUID().toLowerCase()}.jpg`;
  const thumbPath = toPortraitThumbPath(portraitPath);

  const { error: uploadError } = await supabase.storage
    .from('saint-portraits')
    .upload(portraitPath, normalized.jpegBuffer, {
      contentType: 'image/jpeg',
      upsert: false,
      cacheControl: '31536000',
    });

  if (uploadError) {
    console.error('uploadPortraitAction storage upload failed', uploadError.message);
    return { ok: false, error: 'Could not upload portrait. Please try again.' };
  }

  if (thumbPath) {
    const { error: thumbUploadError } = await supabase.storage
      .from('saint-portraits')
      .upload(thumbPath, normalized.thumbBuffer, {
        contentType: 'image/jpeg',
        upsert: false,
        cacheControl: '31536000',
      });

    if (thumbUploadError) {
      console.error('uploadPortraitAction thumb storage upload failed', thumbUploadError.message);
      const { error: rollbackError } = await supabase.storage
        .from('saint-portraits')
        .remove([portraitPath]);
      if (rollbackError) {
        console.error('uploadPortraitAction hero rollback failed', rollbackError.message);
      }
      return { ok: false, error: 'Could not upload portrait. Please try again.' };
    }
  }

  if (previousPortraitPath && previousPortraitPath.toLowerCase() !== portraitPath.toLowerCase()) {
    const { data: referencedSaint, error: lookupError } = await supabase
      .from('saints')
      .select('id')
      .eq('portrait_path', previousPortraitPath)
      .limit(1)
      .maybeSingle();

    if (lookupError) {
      console.error('uploadPortraitAction previous portrait lookup failed', lookupError.code);
    } else if (!referencedSaint) {
      const pathsToRemove = getPortraitStoragePaths(previousPortraitPath);
      if (pathsToRemove.length > 0) {
        const { error: removeError } = await supabase.storage
          .from('saint-portraits')
          .remove(pathsToRemove);
        if (removeError) {
          console.error('uploadPortraitAction orphan cleanup failed', removeError.message);
        }
      }
    }
  }

  revalidatePath('/admin');

  return {
    ok: true,
    portraitPath,
    portraitUrl: buildPublicPortraitUrl(portraitPath),
    width: normalized.width,
    height: normalized.height,
    tintPrimary: normalized.tintPrimary,
    tintSecondary: normalized.tintSecondary,
  };
}

export async function cleanupOrphanPortraitAction(
  rawInput: unknown,
): Promise<{ ok: true; deleted: boolean } | { ok: false; error: string }> {
  const { supabase } = await requireAdmin();
  const parsed = CleanupOrphanPortraitSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid portrait path.' };
  }

  const { portraitPath } = parsed.data;
  const { data: referencedSaint, error: lookupError } = await supabase
    .from('saints')
    .select('id')
    .eq('portrait_path', portraitPath)
    .limit(1)
    .maybeSingle();

  if (lookupError) {
    console.error('cleanupOrphanPortraitAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not verify portrait status. Please try again.' };
  }

  if (referencedSaint) {
    return { ok: true, deleted: false };
  }

  const pathsToRemove = getPortraitStoragePaths(portraitPath);
  const { error: removeError } = await supabase.storage
    .from('saint-portraits')
    .remove(pathsToRemove);

  if (removeError) {
    console.error('cleanupOrphanPortraitAction storage remove failed', removeError.message);
    return { ok: false, error: 'Could not remove portrait file. Please try again.' };
  }

  return { ok: true, deleted: true };
}
