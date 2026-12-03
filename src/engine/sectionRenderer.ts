import type {
  DesignLayer,
  ImageLayer,
  SectionDefinition,
  SectionDesignState,
  TextLayer,
} from '../core/types';
import { getCachedImage } from './imageCache';

export interface RenderSectionOptions {
  clipToShape?: boolean;
  bleedPx?: number;
  onAsyncAssetLoaded?: () => void;
  showGuides?: boolean;
}

/**
 * Computes consistent pixel font size relative to section height so 2D editor
 * previews and 2048x2048 3D textures match 1:1.
 */
export function computeTextPixelSize(layer: TextLayer, sectionHeightPx: number): number {
  const refScale = sectionHeightPx / 320;
  return Math.max(8, layer.fontSize * refScale);
}

export function traceSectionShapePath(
  ctx: CanvasRenderingContext2D,
  shape: 'triangle' | 'rect',
  width: number,
  height: number,
  bleedPx = 0
): void {
  ctx.beginPath();
  if (shape === 'triangle') {
    ctx.moveTo(width / 2, -bleedPx);
    ctx.lineTo(width + bleedPx, height + bleedPx);
    ctx.lineTo(-bleedPx, height + bleedPx);
    ctx.closePath();
  } else {
    ctx.rect(-bleedPx, -bleedPx, width + bleedPx * 2, height + bleedPx * 2);
  }
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  width: number,
  height: number
): void {
  const cx = layer.x * width;
  const cy = layer.y * height;
  const pxSize = computeTextPixelSize(layer, height);
  const weight = layer.bold ? '700' : '400';
  const style = layer.italic ? 'italic' : 'normal';
  const lines = (layer.text || ' ').split('\n');
  const lineHeight = pxSize * 1.18;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.globalAlpha = layer.opacity;
  ctx.font = `${style} ${weight} ${pxSize}px ${layer.fontFamily}`;
  ctx.fillStyle = layer.color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = layer.align;

  const boxW = Math.max(20, layer.width * width);
  const xOffset =
    layer.align === 'left' ? -boxW / 2 : layer.align === 'right' ? boxW / 2 : 0;

  const totalH = (lines.length - 1) * lineHeight;
  lines.forEach((line, idx) => {
    const yOffset = -totalH / 2 + idx * lineHeight;
    ctx.fillText(line, xOffset, yOffset);
  });

  ctx.restore();
}

function drawImageLayer(
  ctx: CanvasRenderingContext2D,
  layer: ImageLayer,
  width: number,
  height: number,
  onAsyncLoad?: () => void
): void {
  const img = getCachedImage(layer.src, onAsyncLoad);
  if (!img) return;

  const cx = layer.x * width;
  const cy = layer.y * height;
  const drawW = layer.width * width;
  const drawH = layer.height * height;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
  ctx.globalAlpha = layer.opacity;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

/**
 * Pure upright renderer for any product section. Used identically by both the
 * interactive 2D Canvas Editor and the 3D UV Texture Atlas Compositor.
 */
export function renderUprightSection(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sectionDef: SectionDefinition,
  sectionState: SectionDesignState,
  options: RenderSectionOptions = {}
): void {
  const { clipToShape = true, bleedPx = 0, onAsyncAssetLoaded, showGuides = false } = options;

  ctx.save();

  // Fill background with optional bleed for seamless 3D UV edges
  if (bleedPx > 0) {
    ctx.save();
    traceSectionShapePath(ctx, sectionDef.shape, width, height, bleedPx);
    ctx.fillStyle = sectionState.backgroundColor;
    ctx.fill();
    ctx.restore();
  }

  if (clipToShape) {
    traceSectionShapePath(ctx, sectionDef.shape, width, height, 0);
    ctx.clip();
  }

  ctx.fillStyle = sectionState.backgroundColor;
  ctx.fillRect(0, 0, width, height);

  // Subtle safe-zone dashed border when editing in 2D
  if (showGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    if (sectionDef.shape === 'triangle') {
      const m = 0.08;
      ctx.beginPath();
      ctx.moveTo(width / 2, height * m * 1.6);
      ctx.lineTo(width * (1 - m * 1.15), height * (1 - m));
      ctx.lineTo(width * (m * 1.15), height * (1 - m));
      ctx.closePath();
      ctx.stroke();
    } else {
      const mx = width * 0.04;
      const my = height * 0.1;
      ctx.strokeRect(mx, my, width - mx * 2, height - my * 2);
    }
    ctx.restore();
  }

  // Render layers ordered by zIndex
  const ordered: DesignLayer[] = [...sectionState.layers].sort((a, b) => a.zIndex - b.zIndex);
  for (const layer of ordered) {
    if (layer.type === 'image') {
      drawImageLayer(ctx, layer, width, height, onAsyncAssetLoaded);
    } else {
      drawTextLayer(ctx, layer, width, height);
    }
  }

  ctx.restore();
}
