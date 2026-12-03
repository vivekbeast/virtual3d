import type { DesignLayer, UVZone } from '../core/types';

export interface UprightTransform {
  centerX: number;
  centerY: number;
  widthPx: number;
  heightPx: number;
  totalRotationDeg: number;
}

/**
 * Converts normalized upright section coordinates [0..1] into atlas canvas pixels.
 */
export function sectionLocalToAtlasPx(
  lx: number,
  ly: number,
  zone: UVZone,
  atlasPx: number
): { x: number; y: number } {
  const cx = ((zone.uMin + zone.uMax) / 2) * atlasPx;
  const cy = ((zone.vMin + zone.vMax) / 2) * atlasPx;
  const zw = (zone.uMax - zone.uMin) * atlasPx;
  const zh = (zone.vMax - zone.vMin) * atlasPx;
  const uprightW = zone.rotationDeg === 90 || zone.rotationDeg === -90 ? zh : zw;
  const uprightH = zone.rotationDeg === 90 || zone.rotationDeg === -90 ? zw : zh;

  const xRel = (lx - 0.5) * uprightW;
  const yRel = (ly - 0.5) * uprightH;

  let dx = xRel;
  let dy = yRel;
  if (zone.rotationDeg === 180) {
    dx = -xRel;
    dy = -yRel;
  } else if (zone.rotationDeg === 90) {
    dx = -yRel;
    dy = xRel;
  } else if (zone.rotationDeg === -90) {
    dx = yRel;
    dy = -xRel;
  }

  return { x: cx + dx, y: cy + dy };
}

/**
 * Converts a pointer delta in atlas pixels into normalized upright deltas [dlx, dly].
 */
export function atlasDeltaToSectionDelta(
  dxPx: number,
  dyPx: number,
  zone: UVZone,
  atlasPx: number
): { dlx: number; dly: number } {
  const zw = (zone.uMax - zone.uMin) * atlasPx;
  const zh = (zone.vMax - zone.vMin) * atlasPx;
  const uprightW = zone.rotationDeg === 90 || zone.rotationDeg === -90 ? zh : zw;
  const uprightH = zone.rotationDeg === 90 || zone.rotationDeg === -90 ? zw : zh;

  let xRelDelta = dxPx;
  let yRelDelta = dyPx;
  if (zone.rotationDeg === 180) {
    xRelDelta = -dxPx;
    yRelDelta = -dyPx;
  } else if (zone.rotationDeg === 90) {
    xRelDelta = dyPx;
    yRelDelta = -dxPx;
  } else if (zone.rotationDeg === -90) {
    xRelDelta = -dyPx;
    yRelDelta = dxPx;
  }

  return {
    dlx: xRelDelta / Math.max(1, uprightW),
    dly: yRelDelta / Math.max(1, uprightH),
  };
}

/**
 * Converts atlas pixels into normalized upright coordinates [0..1] for hit testing.
 */
export function atlasPxToSectionLocal(
  px: number,
  py: number,
  zone: UVZone,
  atlasPx: number
): { lx: number; ly: number } {
  const cx = ((zone.uMin + zone.uMax) / 2) * atlasPx;
  const cy = ((zone.vMin + zone.vMax) / 2) * atlasPx;
  const { dlx, dly } = atlasDeltaToSectionDelta(px - cx, py - cy, zone, atlasPx);
  return { lx: 0.5 + dlx, ly: 0.5 + dly };
}

export function isPointInZoneLocal(
  lx: number,
  ly: number,
  shape: 'triangle' | 'rect',
  tolerance = 0.015
): boolean {
  if (lx < -tolerance || lx > 1 + tolerance || ly < -tolerance || ly > 1 + tolerance) {
    return false;
  }
  if (shape === 'rect') return true;
  // Triangle: apex (0.5, 0), base (0..1, 1)
  const clampedY = Math.max(0, Math.min(1, ly));
  const halfSpan = clampedY * 0.5 + tolerance;
  return Math.abs(lx - 0.5) <= halfSpan;
}

export function hitTestLayerLocal(
  lx: number,
  ly: number,
  layer: DesignLayer
): boolean {
  const dx = lx - layer.x;
  const dy = ly - layer.y;
  const rad = (-layer.rotation * Math.PI) / 180;
  const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
  const halfW = Math.max(0.06, layer.width / 2);
  const halfH = Math.max(0.06, layer.height / 2);
  return Math.abs(rx) <= halfW && Math.abs(ry) <= halfH;
}

export function getLayerScreenTransformInAtlas(
  layer: DesignLayer,
  zone: UVZone,
  atlasPx: number
): UprightTransform {
  const zw = (zone.uMax - zone.uMin) * atlasPx;
  const zh = (zone.vMax - zone.vMin) * atlasPx;
  const uprightW = zone.rotationDeg === 90 || zone.rotationDeg === -90 ? zh : zw;
  const uprightH = zone.rotationDeg === 90 || zone.rotationDeg === -90 ? zw : zh;
  const center = sectionLocalToAtlasPx(layer.x, layer.y, zone, atlasPx);

  return {
    centerX: center.x,
    centerY: center.y,
    widthPx: layer.width * uprightW,
    heightPx: layer.height * uprightH,
    totalRotationDeg: zone.rotationDeg + layer.rotation,
  };
}
