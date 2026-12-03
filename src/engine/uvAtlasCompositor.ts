import type {
  ModelVariantConfig,
  ProductConfiguration,
  ProductDefinition,
  SectionDefinition,
  UVZone,
} from '../core/types';
import { renderUprightSection } from './sectionRenderer';

export const ATLAS_SIZE = 2048;
export const WALL_TEX_WIDTH = 1024;
export const WALL_TEX_HEIGHT = 768;

/**
 * Converts a GLB's pre-colored fabric_Mat_BaseColor image into a neutral grayscale
 * ambient-occlusion / seam-shading overlay so custom colors keep realistic seam shadows
 * without retaining the baked default yellow tint.
 */
export function buildNeutralSeamOverlay(sourceImage: HTMLImageElement | HTMLCanvasElement): HTMLCanvasElement {
  const w = sourceImage.width || 1024;
  const h = sourceImage.height || 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.drawImage(sourceImage, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample average flat fabric luminance around center-bottom peak (u=0.5, v=0.72)
  const sx = Math.floor(w * 0.5);
  const sy = Math.floor(h * 0.72);
  const sampleIdx = (sy * w + sx) * 4;
  const refLum =
    0.299 * data[sampleIdx] + 0.587 * data[sampleIdx + 1] + 0.114 * data[sampleIdx + 2] || 180;

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    // Normalize relative to reference fabric midtone -> white (255) on flat faces, darker along stitched seams
    const normalized = Math.min(255, Math.max(155, Math.round((lum / refLum) * 255)));
    data[i] = normalized;
    data[i + 1] = normalized;
    data[i + 2] = normalized;
    data[i + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function drawUvDebugOverlay(
  ctx: CanvasRenderingContext2D,
  size: number,
  modelVariant: ModelVariantConfig,
  sections: SectionDefinition[]
): void {
  ctx.save();
  const step = size / 16;
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 16; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  for (const [secId, zone] of Object.entries(modelVariant.uvZones)) {
    const secDef = sections.find((s) => s.id === secId);
    const x = zone.uMin * size;
    const y = zone.vMin * size;
    const w = (zone.uMax - zone.uMin) * size;
    const h = (zone.vMax - zone.vMin) * size;

    ctx.strokeStyle = '#EC4899';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate((zone.rotationDeg * Math.PI) / 180);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.font = `bold ${Math.round(size * 0.013)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`↑ ${secDef?.shortLabel ?? secId}`, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

export function getUprightSizeForZone(zone: UVZone, atlasSize: number): { w: number; h: number } {
  const zw = (zone.uMax - zone.uMin) * atlasSize;
  const zh = (zone.vMax - zone.vMin) * atlasSize;
  if (zone.rotationDeg === 90 || zone.rotationDeg === -90) {
    return { w: zh, h: zw };
  }
  return { w: zw, h: zh };
}

/**
 * Composites all atlas-targeted sections into a 2048x2048 cruciform canopy texture.
 */
export function renderCanopyAtlas(
  targetCanvas: HTMLCanvasElement,
  product: ProductDefinition,
  config: ProductConfiguration,
  modelVariant: ModelVariantConfig,
  options: {
    seamOverlay?: HTMLCanvasElement | null;
    showUvDebug?: boolean;
    showGuides?: boolean;
    onAsyncAssetLoaded?: () => void;
    activeSectionId?: string;
    highlightActiveSection?: boolean;
  } = {}
): void {
  const size = targetCanvas.width;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  // Flood base color from front_peak so gutter seams blend naturally
  const baseFill = config.sections.front_peak?.backgroundColor || '#F1B241';
  ctx.fillStyle = baseFill;
  ctx.fillRect(0, 0, size, size);

  const atlasSections = product.sections.filter((s) => s.surfaceTarget === 'atlas');

  for (const secDef of atlasSections) {
    const zone = modelVariant.uvZones[secDef.id];
    const secState = config.sections[secDef.id];
    if (!zone || !secState) continue;

    const x = zone.uMin * size;
    const y = zone.vMin * size;
    const zw = (zone.uMax - zone.uMin) * size;
    const zh = (zone.vMax - zone.vMin) * size;
    const { w: uprightW, h: uprightH } = getUprightSizeForZone(zone, size);

    ctx.save();
    ctx.translate(x + zw / 2, y + zh / 2);
    ctx.rotate((zone.rotationDeg * Math.PI) / 180);
    ctx.translate(-uprightW / 2, -uprightH / 2);

    renderUprightSection(ctx, uprightW, uprightH, secDef, secState, {
      clipToShape: true,
      bleedPx: Math.round(size * 0.008),
      showGuides: options.showGuides,
      onAsyncAssetLoaded: options.onAsyncAssetLoaded,
    });

    // Subtle crisp seam border on 2D preview or active highlight
    if (options.highlightActiveSection && options.activeSectionId === secDef.id) {
      ctx.save();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = Math.max(3, size * 0.003);
      if (secDef.shape === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(uprightW / 2, 0);
        ctx.lineTo(uprightW, uprightH);
        ctx.lineTo(0, uprightH);
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.strokeRect(0, 0, uprightW, uprightH);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  if (options.seamOverlay) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.52;
    ctx.drawImage(options.seamOverlay, 0, 0, size, size);
    ctx.restore();
  }

  if (options.showUvDebug) {
    drawUvDebugOverlay(ctx, size, modelVariant, product.sections);
  }
}

/**
 * Renders a standalone procedural wall texture (Back/Left/Right Full or Half Wall).
 */
export function renderWallTexture(
  targetCanvas: HTMLCanvasElement,
  secDef: SectionDefinition,
  config: ProductConfiguration,
  options: {
    showGuides?: boolean;
    onAsyncAssetLoaded?: () => void;
  } = {}
): void {
  const ctx = targetCanvas.getContext('2d');
  const secState = config.sections[secDef.id];
  if (!ctx || !secState) return;

  renderUprightSection(ctx, targetCanvas.width, targetCanvas.height, secDef, secState, {
    clipToShape: false,
    bleedPx: 0,
    showGuides: options.showGuides,
    onAsyncAssetLoaded: options.onAsyncAssetLoaded,
  });
}
