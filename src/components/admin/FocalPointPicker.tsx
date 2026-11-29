'use client';

import { useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type MouseEvent } from 'react';
import {
  cleanupOrphanPortraitAction,
  uploadPortraitAction,
} from '@/app/admin/actions/upload-portrait';
import { SaintPortrait } from '@/components/reader/SaintPortrait';

const MAX_CLIENT_UPLOAD_BYTES = 15 * 1024 * 1024;
const DEFAULT_FOCAL_POINT = { posX: 50, posY: 20 } as const;

export interface FocalPointRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FocalPointPickerProps {
  name: string;
  portraitPath: string | null;
  portraitAlt?: string;
  posX: number;
  posY: number;
  tintPrimary: string;
  tintSecondary: string;
  onFocalPointChange: (pos: { posX: number; posY: number }) => void;
  onPortraitUploaded?: (payload: {
    portraitPath: string;
    tintPrimary: string;
    tintSecondary: string;
  }) => void;
  onPortraitRemoved?: () => void;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Converts pointer/click coordinates inside a bounding rect to clamped 0..100 integer percentages.
 */
export function computeFocalPointFromRect({
  clientX,
  clientY,
  rect,
}: {
  clientX: number;
  clientY: number;
  rect: FocalPointRect;
}): { posX: number; posY: number } {
  if (rect.width <= 0 || rect.height <= 0) {
    return { ...DEFAULT_FOCAL_POINT };
  }

  const rawX = ((clientX - rect.left) / rect.width) * 100;
  const rawY = ((clientY - rect.top) / rect.height) * 100;

  return {
    posX: clampPercent(rawX),
    posY: clampPercent(rawY),
  };
}

export function FocalPointPicker({
  name,
  portraitPath,
  portraitAlt = '',
  posX,
  posY,
  tintPrimary,
  tintSecondary,
  onFocalPointChange,
  onPortraitUploaded,
  onPortraitRemoved,
}: FocalPointPickerProps) {
  const inputId = useId();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const unsavedUploadPathRef = useRef<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const safePosX = clampPercent(posX);
  const safePosY = clampPercent(posY);

  function handleStageClick(event: MouseEvent<HTMLDivElement>) {
    const element = stageRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const nextPos = computeFocalPointFromRect({
      clientX: event.clientX,
      clientY: event.clientY,
      rect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      },
    });
    onFocalPointChange(nextPos);
  }

  function handleStageKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 1 : 5;
    let nextX = safePosX;
    let nextY = safePosY;

    switch (event.key) {
      case 'ArrowLeft':
        nextX = clampPercent(safePosX - step);
        break;
      case 'ArrowRight':
        nextX = clampPercent(safePosX + step);
        break;
      case 'ArrowUp':
        nextY = clampPercent(safePosY - step);
        break;
      case 'ArrowDown':
        nextY = clampPercent(safePosY + step);
        break;
      default:
        return;
    }

    event.preventDefault();
    onFocalPointChange({ posX: nextX, posY: nextY });
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    if (file.size > MAX_CLIENT_UPLOAD_BYTES) {
      setErrorMessage('Portrait must be 15 MB or smaller.');
      return;
    }

    const formData = new FormData();
    formData.set('file', file);
    if (unsavedUploadPathRef.current) {
      formData.set('previousPortraitPath', unsavedUploadPathRef.current);
    }

    setIsUploading(true);
    try {
      const result = await uploadPortraitAction(formData);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      unsavedUploadPathRef.current = result.portraitPath;
      onPortraitUploaded?.({
        portraitPath: result.portraitPath,
        tintPrimary: result.tintPrimary,
        tintSecondary: result.tintSecondary,
      });
    } catch {
      setErrorMessage('Could not upload portrait. Please try again.');
    } finally {
      setIsUploading(false);
    }
  }

  async function handleRemovePhoto() {
    if (!portraitPath) return;

    setErrorMessage(null);
    const unsavedPath = unsavedUploadPathRef.current;

    if (unsavedPath && unsavedPath === portraitPath) {
      setIsRemoving(true);
      try {
        const result = await cleanupOrphanPortraitAction({ portraitPath: unsavedPath });
        if (!result.ok) {
          setErrorMessage(result.error);
          return;
        }
        unsavedUploadPathRef.current = null;
      } catch {
        setErrorMessage('Could not remove portrait file. Please try again.');
        return;
      } finally {
        setIsRemoving(false);
      }
    } else {
      unsavedUploadPathRef.current = null;
    }

    onPortraitRemoved?.();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="space-y-2">
          <div
            ref={stageRef}
            role="application"
            tabIndex={0}
            aria-label={`Portrait focal point picker. Click or tap to center the portrait, or use arrow keys to adjust. Current focal point ${safePosX}% horizontal, ${safePosY}% vertical.`}
            onClick={handleStageClick}
            onKeyDown={handleStageKeyDown}
            className="relative aspect-[4/5] w-full max-w-[320px] cursor-crosshair overflow-hidden rounded-[var(--radius)] border shadow-[var(--shadow-sm)]"
            style={{ borderColor: 'var(--line)' }}
          >
            <SaintPortrait
              name={name || 'Saint'}
              portraitPath={portraitPath}
              portraitAlt={portraitAlt}
              portraitPosX={safePosX}
              portraitPosY={safePosY}
              tintPrimary={tintPrimary}
              tintSecondary={tintSecondary}
              className="h-full w-full rounded-[var(--radius)]"
              monogramClassName="text-7xl"
            />

            <div
              aria-hidden="true"
              data-testid="focal-point-marker"
              className="pointer-events-none absolute h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-[var(--shadow-sm)]"
              style={{
                left: `${safePosX}%`,
                top: `${safePosY}%`,
                borderColor: 'var(--gold)',
                background: 'rgba(10, 42, 89, 0.28)',
                boxShadow: '0 0 0 2px rgba(255, 255, 255, 0.9)',
              }}
            >
              <span
                className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{ background: 'var(--gold)' }}
              />
            </div>
          </div>

          <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
            Focal point: <span style={{ color: 'var(--ink)' }}>{safePosX}% · {safePosY}%</span>
          </p>
        </div>

        <div className="flex-1 space-y-4">
          <div
            className="rounded-2xl border p-3.5 space-y-2.5"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--line)' }}
          >
            <p className="eyebrow">Framing Check</p>
            <div className="flex items-center gap-3">
              <SaintPortrait
                name={name || 'Saint'}
                portraitPath={portraitPath}
                portraitAlt=""
                portraitPosX={safePosX}
                portraitPosY={safePosY}
                tintPrimary={tintPrimary}
                tintSecondary={tintSecondary}
                className="h-14 w-14 shrink-0 rounded-full border"
                monogramClassName="text-xl"
              />
              <SaintPortrait
                name={name || 'Saint'}
                portraitPath={portraitPath}
                portraitAlt=""
                portraitPosX={safePosX}
                portraitPosY={safePosY}
                tintPrimary={tintPrimary}
                tintSecondary={tintSecondary}
                className="h-14 w-20 shrink-0 rounded-xl border"
                monogramClassName="text-xl"
              />
              <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                Tap the saint&apos;s face on the portrait so card crops and thumbnails stay centered.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <label
              htmlFor={inputId}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full px-4 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--action)',
                color: 'var(--action-ink)',
                opacity: isUploading ? 0.7 : 1,
              }}
            >
              {isUploading ? 'Uploading portrait…' : portraitPath ? 'Replace photo' : 'Upload photo'}
              <input
                id={inputId}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                onChange={handleFileChange}
                disabled={isUploading || isRemoving}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={() => onFocalPointChange({ ...DEFAULT_FOCAL_POINT })}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              Reset focal point
            </button>

            {portraitPath ? (
              <button
                type="button"
                onClick={handleRemovePhoto}
                disabled={isUploading || isRemoving}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--gold-ink)',
                }}
              >
                {isRemoving ? 'Removing…' : 'Remove photo'}
              </button>
            ) : null}
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-2xl border px-3.5 py-2.5 text-sm font-medium"
              style={{
                background: 'var(--gold-soft)',
                borderColor: 'var(--gold-ui)',
                color: 'var(--ink)',
              }}
            >
              {errorMessage}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
