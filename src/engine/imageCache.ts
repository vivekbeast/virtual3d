const imageCache = new Map<string, HTMLImageElement>();
const loadingCallbacks = new Map<string, Array<() => void>>();

export function getCachedImage(src: string, onLoad?: () => void): HTMLImageElement | null {
  const existing = imageCache.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }
  if (onLoad) {
    const list = loadingCallbacks.get(src) ?? [];
    list.push(onLoad);
    loadingCallbacks.set(src, list);
  }
  if (!existing) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const cbs = loadingCallbacks.get(src) ?? [];
      loadingCallbacks.delete(src);
      for (const cb of cbs) cb();
    };
    img.onerror = () => {
      loadingCallbacks.delete(src);
    };
    img.src = src;
    imageCache.set(src, img);
  }
  return null;
}

export function loadImageFileAsDataUrl(file: File): Promise<{
  src: string;
  naturalWidth: number;
  naturalHeight: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const src = reader.result as string;
      const img = new Image();
      img.onload = () => {
        resolve({
          src,
          naturalWidth: img.naturalWidth || 512,
          naturalHeight: img.naturalHeight || 512,
        });
      };
      img.onerror = () => reject(new Error('Unsupported or corrupted image format'));
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
