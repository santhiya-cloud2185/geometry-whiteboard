interface SaveFilePickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface SaveFilePickerOptions {
  suggestedName?: string;
  excludeAcceptAllOption?: boolean;
  types?: SaveFilePickerAcceptType[];
}

interface WritableFileStreamLike {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
}

interface FileSystemFileHandleLike {
  name: string;
  createWritable(): Promise<WritableFileStreamLike>;
}

interface WindowWithSaveFilePicker extends Window {
  showSaveFilePicker?: (
    options?: SaveFilePickerOptions
  ) => Promise<FileSystemFileHandleLike>;
}

export type SavePickerResult =
  | { status: 'saved'; filename: string }
  | { status: 'cancelled' }
  | { status: 'unsupported' };

export function hasFileSystemAccessSupport(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const win = window as WindowWithSaveFilePicker;
  return typeof win.showSaveFilePicker === 'function';
}

export function ensurePngExtension(rawName: string): string {
  const cleaned = rawName.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  const base = cleaned.length > 0 ? cleaned : 'geometry-whiteboard';
  return base.toLowerCase().endsWith('.png') ? base : `${base}.png`;
}

export function dataUrlToPngBlob(dataUrl: string): Blob {
  const commaIndex = dataUrl.indexOf(',');
  const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/png' });
}

export async function savePngWithFilePicker(
  dataUrl: string,
  suggestedName: string
): Promise<SavePickerResult> {
  if (!hasFileSystemAccessSupport()) {
    return { status: 'unsupported' };
  }

  const win = window as WindowWithSaveFilePicker;
  const picker = win.showSaveFilePicker;
  if (!picker) {
    return { status: 'unsupported' };
  }

  try {
    const fileHandle = await picker({
      suggestedName: ensurePngExtension(suggestedName),
      types: [
        {
          description: 'PNG Image',
          accept: { 'image/png': ['.png'] },
        },
      ],
    });

    const blob = dataUrlToPngBlob(dataUrl);
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();

    return {
      status: 'saved',
      filename: fileHandle.name || ensurePngExtension(suggestedName),
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    if (
      error instanceof DOMException &&
      (error.name === 'SecurityError' || error.name === 'NotAllowedError')
    ) {
      return { status: 'unsupported' };
    }
    throw error;
  }
}

export function triggerFallbackPngDownload(
  dataUrl: string,
  filename: string
): string {
  const finalName = ensurePngExtension(filename);
  const blob = dataUrlToPngBlob(dataUrl);
  const objectUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = finalName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);

  return finalName;
}
