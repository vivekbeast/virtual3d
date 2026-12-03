import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bug,
  Focus,
  Grid2x2,
  Magnet,
  Maximize2,
  Redo2,
  RotateCw,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getActiveModelVariant, getActiveSections } from '../../core/configHelpers';
import type { DesignLayer, ProductConfiguration, SectionDefinition } from '../../core/types';
import {
  atlasDeltaToSectionDelta,
  atlasPxToSectionLocal,
  getLayerScreenTransformInAtlas,
  hitTestLayerLocal,
  isPointInZoneLocal,
  type UprightTransform,
} from '../../engine/canvas2dCoords';
import { renderUprightSection } from '../../engine/sectionRenderer';
import { renderCanopyAtlas, renderWallTexture } from '../../engine/uvAtlasCompositor';
import { useConfiguratorStore } from '../../store/useConfiguratorStore';

interface DragSession {
  mode: 'move' | 'resize' | 'rotate';
  sectionId: string;
  layerId: string;
  startClientX: number;
  startClientY: number;
  originLayer: DesignLayer;
  beforeSnapshot: ProductConfiguration;
  boxCenterScreenX: number;
  boxCenterScreenY: number;
  startAngleRad: number;
}

const ATLAS_CANVAS_PX = 960;

export const Canvas2DEditor: React.FC = () => {
  const {
    product,
    config,
    past,
    future,
    editor2DMode,
    activeSectionId,
    selectedLayerId,
    showUvDebug,
    showSnapGuides,
    zoom2D,
    setEditor2DMode,
    setActiveSectionId,
    selectLayer,
    updateLayer,
    commitLayerSnapshot,
    toggleUvDebug,
    toggleSnapGuides,
    setZoom2D,
    undo,
    redo,
  } = useConfiguratorStore();

  const activeModel = useMemo(() => getActiveModelVariant(product, config), [product, config]);
  const activeSections = useMemo(() => getActiveSections(product, config), [product, config]);
  const activeSectionDef = useMemo(
    () => activeSections.find((s) => s.id === activeSectionId) ?? activeSections[0],
    [activeSections, activeSectionId]
  );

  const stageWrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wallCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const dragRef = useRef<DragSession | null>(null);

  const [stageSize, setStageSize] = useState({ width: 720, height: 600 });
  const [snapActive, setSnapActive] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });
  const [renderTick, setRenderTick] = useState(0);

  // Measure available stage container
  useEffect(() => {
    const el = stageWrapRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setStageSize({
          width: Math.max(280, entry.contentRect.width),
          height: Math.max(260, entry.contentRect.height),
        });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Re-render when Google fonts finish loading
  useEffect(() => {
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => setRenderTick((t) => t + 1));
    }
  }, []);

  // Determine effective canvas render dimensions
  const isProceduralWall = activeSectionDef?.surfaceTarget === 'procedural_wall';
  const effectiveFocusMode = editor2DMode === 'focus' || isProceduralWall;

  const displayDimensions = useMemo(() => {
    const pad = 48;
    const availW = Math.max(220, stageSize.width - pad);
    const availH = Math.max(220, stageSize.height - pad - (activeSections.some((s) => s.surfaceTarget === 'procedural_wall') && !effectiveFocusMode ? 110 : 0));

    if (!effectiveFocusMode) {
      const baseSide = Math.min(availW, availH) * zoom2D;
      return { width: Math.round(baseSide), height: Math.round(baseSide) };
    }

    const aspect = activeSectionDef?.aspectRatio ?? 1.5;
    let w = availW;
    let h = w / aspect;
    if (h > availH) {
      h = availH;
      w = h * aspect;
    }
    return { width: Math.round(w * zoom2D), height: Math.round(h * zoom2D) };
  }, [stageSize, zoom2D, effectiveFocusMode, activeSectionDef, activeSections]);

  // Draw the main 2D canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeSectionDef) return;

    const bump = () => setRenderTick((t) => t + 1);

    if (!effectiveFocusMode) {
      canvas.width = ATLAS_CANVAS_PX;
      canvas.height = ATLAS_CANVAS_PX;
      renderCanopyAtlas(canvas, product, config, activeModel, {
        showUvDebug,
        showGuides: true,
        activeSectionId,
        highlightActiveSection: true,
        onAsyncAssetLoaded: bump,
      });

      // Draw crisp outer section labels on the die-cut template
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        for (const sec of activeSections.filter((s) => s.surfaceTarget === 'atlas')) {
          const zone = activeModel.uvZones[sec.id];
          if (!zone) continue;
          const cx = ((zone.uMin + zone.uMax) / 2) * ATLAS_CANVAS_PX;
          const cy = ((zone.vMin + zone.vMax) / 2) * ATLAS_CANVAS_PX;
          const isAct = sec.id === activeSectionId;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((zone.rotationDeg * Math.PI) / 180);
          const pillW = sec.category === 'valance' ? 120 : 96;
          const pillH = 20;
          const labelY = sec.category === 'peak' ? -((zone.vMax - zone.vMin) * ATLAS_CANVAS_PX) * 0.28 : 0;
          if ((config.sections[sec.id]?.layers.length ?? 0) === 0 || isAct) {
            ctx.fillStyle = isAct ? 'rgba(245, 158, 11, 0.92)' : 'rgba(15, 23, 42, 0.55)';
            ctx.beginPath();
            ctx.roundRect(-pillW / 2, labelY - pillH / 2, pillW, pillH, 10);
            ctx.fill();
            ctx.fillStyle = isAct ? '#111827' : '#FFFFFF';
            ctx.font = '600 10px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(sec.shortLabel.toUpperCase(), 0, labelY);
          }
          ctx.restore();
        }
        ctx.restore();
      }
    } else {
      const w = 960;
      const h = Math.round(w / Math.max(0.5, activeSectionDef.aspectRatio));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      const secState = config.sections[activeSectionDef.id];
      if (ctx && secState) {
        ctx.clearRect(0, 0, w, h);
        renderUprightSection(ctx, w, h, activeSectionDef, secState, {
          clipToShape: true,
          showGuides: true,
          onAsyncAssetLoaded: bump,
        });
        ctx.save();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
        ctx.lineWidth = 2;
        if (activeSectionDef.shape === 'triangle') {
          ctx.beginPath();
          ctx.moveTo(w / 2, 1);
          ctx.lineTo(w - 1, h - 1);
          ctx.lineTo(1, h - 1);
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.strokeRect(1, 1, w - 2, h - 2);
        }
        ctx.restore();
      }
    }
  }, [
    product,
    config,
    activeModel,
    activeSections,
    activeSectionDef,
    activeSectionId,
    effectiveFocusMode,
    showUvDebug,
    renderTick,
  ]);

  // Draw active wall thumbnail strips when in Atlas mode
  const activeWalls = useMemo(
    () => activeSections.filter((s) => s.surfaceTarget === 'procedural_wall'),
    [activeSections]
  );

  useEffect(() => {
    if (effectiveFocusMode || activeWalls.length === 0) return;
    const bump = () => setRenderTick((t) => t + 1);
    for (const wall of activeWalls) {
      const c = wallCanvasRefs.current[wall.id];
      if (!c) continue;
      renderWallTexture(c, wall, config, { showGuides: true, onAsyncAssetLoaded: bump });
    }
  }, [activeWalls, config, effectiveFocusMode, renderTick]);

  // Compute selection box transform in display pixels for the selected layer
  const selectedLayerTransform: UprightTransform | null = useMemo(() => {
    if (!selectedLayerId || !activeSectionDef) return null;
    const secState = config.sections[activeSectionDef.id];
    const layer = secState?.layers.find((l) => l.id === selectedLayerId);
    if (!layer) return null;

    if (effectiveFocusMode) {
      return {
        centerX: layer.x * displayDimensions.width,
        centerY: layer.y * displayDimensions.height,
        widthPx: Math.max(24, layer.width * displayDimensions.width),
        heightPx: Math.max(22, layer.height * displayDimensions.height),
        totalRotationDeg: layer.rotation,
      };
    }

    const zone = activeModel.uvZones[activeSectionDef.id];
    if (!zone) return null;
    const t = getLayerScreenTransformInAtlas(layer, zone, displayDimensions.width);
    return {
      ...t,
      widthPx: Math.max(22, t.widthPx),
      heightPx: Math.max(18, t.heightPx),
    };
  }, [
    selectedLayerId,
    activeSectionDef,
    config.sections,
    effectiveFocusMode,
    displayDimensions,
    activeModel.uvZones,
  ]);

  // Pointer hit-testing on the 2D canvas
  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas || !activeSectionDef) return;
      const rect = canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * displayDimensions.width;
      const py = ((e.clientY - rect.top) / rect.height) * displayDimensions.height;

      if (effectiveFocusMode) {
        const lx = px / displayDimensions.width;
        const ly = py / displayDimensions.height;
        const layers = [...(config.sections[activeSectionDef.id]?.layers ?? [])].sort(
          (a, b) => b.zIndex - a.zIndex
        );
        const hit = layers.find((l) => hitTestLayerLocal(lx, ly, l));
        if (hit) {
          selectLayer(hit.id, activeSectionDef.id);
          const beforeSnapshot = JSON.parse(JSON.stringify(config)) as ProductConfiguration;
          dragRef.current = {
            mode: 'move',
            sectionId: activeSectionDef.id,
            layerId: hit.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            originLayer: { ...hit },
            beforeSnapshot,
            boxCenterScreenX: rect.left + hit.x * rect.width,
            boxCenterScreenY: rect.top + hit.y * rect.height,
            startAngleRad: 0,
          };
        } else {
          selectLayer(null);
        }
        return;
      }

      // Atlas hit testing: prioritize active section first, then check all atlas sections
      const atlasSections = activeSections.filter((s) => s.surfaceTarget === 'atlas');
      const orderedCandidates: SectionDefinition[] = [
        activeSectionDef,
        ...atlasSections.filter((s) => s.id !== activeSectionDef.id),
      ];

      for (const sec of orderedCandidates) {
        const zone = activeModel.uvZones[sec.id];
        if (!zone) continue;
        const { lx, ly } = atlasPxToSectionLocal(px, py, zone, displayDimensions.width);
        if (!isPointInZoneLocal(lx, ly, zone.shape)) continue;

        const layers = [...(config.sections[sec.id]?.layers ?? [])].sort(
          (a, b) => b.zIndex - a.zIndex
        );
        const hit = layers.find((l) => hitTestLayerLocal(lx, ly, l));
        setActiveSectionId(sec.id, false);
        if (hit) {
          selectLayer(hit.id, sec.id);
          const beforeSnapshot = JSON.parse(JSON.stringify(config)) as ProductConfiguration;
          dragRef.current = {
            mode: 'move',
            sectionId: sec.id,
            layerId: hit.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            originLayer: { ...hit },
            beforeSnapshot,
            boxCenterScreenX: 0,
            boxCenterScreenY: 0,
            startAngleRad: 0,
          };
        } else {
          selectLayer(null);
        }
        return;
      }

      selectLayer(null);
    },
    [
      activeSectionDef,
      activeSections,
      activeModel.uvZones,
      config,
      displayDimensions,
      effectiveFocusMode,
      selectLayer,
      setActiveSectionId,
    ]
  );

  const startHandleDrag = useCallback(
    (mode: 'move' | 'resize' | 'rotate', e: React.PointerEvent) => {
      e.stopPropagation();
      if (!selectedLayerId || !activeSectionDef || !selectedLayerTransform || !canvasRef.current) return;
      const layer = config.sections[activeSectionDef.id]?.layers.find(
        (l) => l.id === selectedLayerId
      );
      if (!layer) return;

      const rect = canvasRef.current.getBoundingClientRect();
      const boxCenterScreenX = rect.left + selectedLayerTransform.centerX;
      const boxCenterScreenY = rect.top + selectedLayerTransform.centerY;
      const startAngleRad = Math.atan2(e.clientY - boxCenterScreenY, e.clientX - boxCenterScreenX);

      dragRef.current = {
        mode,
        sectionId: activeSectionDef.id,
        layerId: layer.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        originLayer: { ...layer },
        beforeSnapshot: JSON.parse(JSON.stringify(config)) as ProductConfiguration,
        boxCenterScreenX,
        boxCenterScreenY,
        startAngleRad,
      };
    },
    [selectedLayerId, activeSectionDef, selectedLayerTransform, config]
  );

  // Global pointer move / up listeners for smooth dragging
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      const dxScreen = e.clientX - drag.startClientX;
      const dyScreen = e.clientY - drag.startClientY;
      const zone = activeModel.uvZones[drag.sectionId];

      if (drag.mode === 'move') {
        let dlx = 0;
        let dly = 0;
        if (effectiveFocusMode || !zone) {
          dlx = dxScreen / displayDimensions.width;
          dly = dyScreen / displayDimensions.height;
        } else {
          const delta = atlasDeltaToSectionDelta(
            dxScreen,
            dyScreen,
            zone,
            displayDimensions.width
          );
          dlx = delta.dlx;
          dly = delta.dly;
        }

        let nextX = Math.max(0.03, Math.min(0.97, drag.originLayer.x + dlx));
        let nextY = Math.max(0.03, Math.min(0.97, drag.originLayer.y + dly));
        let sx = false;
        let sy = false;

        if (showSnapGuides) {
          if (Math.abs(nextX - 0.5) < 0.018) {
            nextX = 0.5;
            sx = true;
          }
          if (Math.abs(nextY - 0.5) < 0.018) {
            nextY = 0.5;
            sy = true;
          }
        }
        setSnapActive({ x: sx, y: sy });
        updateLayer(drag.sectionId, drag.layerId, { x: nextX, y: nextY }, false);
      } else if (drag.mode === 'resize') {
        const distStart = Math.hypot(
          drag.startClientX - drag.boxCenterScreenX,
          drag.startClientY - drag.boxCenterScreenY
        );
        const distNow = Math.hypot(
          e.clientX - drag.boxCenterScreenX,
          e.clientY - drag.boxCenterScreenY
        );
        const ratio = Math.max(0.25, Math.min(3.5, distNow / Math.max(12, distStart)));
        const nextW = Math.max(0.05, Math.min(1.25, drag.originLayer.width * ratio));
        const nextH = Math.max(0.05, Math.min(1.25, drag.originLayer.height * ratio));
        if (drag.originLayer.type === 'text') {
          updateLayer(
            drag.sectionId,
            drag.layerId,
            {
              width: nextW,
              height: nextH,
              fontSize: Math.round(
                Math.max(10, Math.min(140, drag.originLayer.fontSize * ratio))
              ),
            },
            false
          );
        } else {
          updateLayer(drag.sectionId, drag.layerId, { width: nextW, height: nextH }, false);
        }
      } else if (drag.mode === 'rotate') {
        const nowAngle = Math.atan2(
          e.clientY - drag.boxCenterScreenY,
          e.clientX - drag.boxCenterScreenX
        );
        const degDelta = ((nowAngle - drag.startAngleRad) * 180) / Math.PI;
        let nextRot = Math.round(drag.originLayer.rotation + degDelta);
        // Snap every 15 deg near multiples of 45
        for (const target of [0, 90, -90, 180, -180, 45, -45]) {
          if (Math.abs(((nextRot - target + 540) % 360) - 180) < 4) {
            nextRot = target;
            break;
          }
        }
        updateLayer(drag.sectionId, drag.layerId, { rotation: nextRot }, false);
      }
    };

    const onUp = () => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      setSnapActive({ x: false, y: false });
      commitLayerSnapshot(drag.beforeSnapshot);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [
    activeModel.uvZones,
    commitLayerSnapshot,
    displayDimensions,
    effectiveFocusMode,
    showSnapGuides,
    updateLayer,
  ]);

  return (
    <div className="relative flex h-full w-full flex-col bg-[#EEF1F5] select-none overflow-hidden">
      {/* Quick Section Switcher Strip */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white/90 px-3 py-2 backdrop-blur-sm">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {activeSections.map((sec) => {
            const isSelected = sec.id === activeSectionDef?.id;
            const layerCount = config.sections[sec.id]?.layers.length ?? 0;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSectionId(sec.id, true)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{ backgroundColor: config.sections[sec.id]?.backgroundColor ?? sec.defaultColor }}
                />
                <span>{sec.shortLabel}</span>
                {layerCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 text-[10px] font-semibold ${
                      isSelected ? 'bg-amber-400 text-slate-900' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {layerCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Atlas vs Focused Upright View Toggle */}
        <div className="flex shrink-0 items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
          <button
            type="button"
            disabled={isProceduralWall}
            onClick={() => setEditor2DMode('atlas')}
            title="Full 2D Die-Cut Template"
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
              !effectiveFocusMode
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 disabled:opacity-40'
            }`}
          >
            <Grid2x2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Die-Cut</span>
          </button>
          <button
            type="button"
            onClick={() => setEditor2DMode('focus')}
            title="Edit Active Section Upright"
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
              effectiveFocusMode
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Focus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Focus</span>
          </button>
        </div>
      </div>

      {/* Main 2D Interactive Stage */}
      <div
        ref={stageWrapRef}
        className="relative flex flex-1 flex-col items-center justify-center overflow-auto p-4"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(148,163,184,0.28) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        <div
          className="relative shadow-xl ring-1 ring-slate-900/10 bg-white rounded-sm"
          style={{
            width: displayDimensions.width,
            height: displayDimensions.height,
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onDoubleClick={() => {
              if (!effectiveFocusMode) setEditor2DMode('focus');
            }}
            className="block h-full w-full cursor-crosshair touch-none"
          />

          {/* Interactive SVG Selection + Snap Overlay */}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            viewBox={`0 0 ${displayDimensions.width} ${displayDimensions.height}`}
          >
            {/* Snap Guide Lines */}
            {effectiveFocusMode && snapActive.x && (
              <line
                x1={displayDimensions.width / 2}
                y1={0}
                x2={displayDimensions.width / 2}
                y2={displayDimensions.height}
                stroke="#06B6D4"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            )}
            {effectiveFocusMode && snapActive.y && (
              <line
                x1={0}
                y1={displayDimensions.height / 2}
                x2={displayDimensions.width}
                y2={displayDimensions.height / 2}
                stroke="#06B6D4"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            )}

            {/* Selected Layer Bounding Box & Handles */}
            {selectedLayerTransform && (
              <g
                transform={`translate(${selectedLayerTransform.centerX}, ${selectedLayerTransform.centerY}) rotate(${selectedLayerTransform.totalRotationDeg})`}
              >
                {/* Drag Move Hit Area */}
                <rect
                  x={-selectedLayerTransform.widthPx / 2}
                  y={-selectedLayerTransform.heightPx / 2}
                  width={selectedLayerTransform.widthPx}
                  height={selectedLayerTransform.heightPx}
                  fill="rgba(59, 130, 246, 0.06)"
                  stroke="#2563EB"
                  strokeWidth={1.75}
                  strokeDasharray="4 3"
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(e) => startHandleDrag('move', e)}
                />

                {/* Rotation Stem & Handle */}
                <line
                  x1={0}
                  y1={-selectedLayerTransform.heightPx / 2}
                  x2={0}
                  y2={-selectedLayerTransform.heightPx / 2 - 22}
                  stroke="#2563EB"
                  strokeWidth={1.5}
                />
                <circle
                  cx={0}
                  cy={-selectedLayerTransform.heightPx / 2 - 24}
                  r={6.5}
                  fill="#FFFFFF"
                  stroke="#2563EB"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-grab"
                  onPointerDown={(e) => startHandleDrag('rotate', e)}
                />

                {/* 4 Corner Resize Handles */}
                {[
                  [-selectedLayerTransform.widthPx / 2, -selectedLayerTransform.heightPx / 2, 'nwse-resize'],
                  [selectedLayerTransform.widthPx / 2, -selectedLayerTransform.heightPx / 2, 'nesw-resize'],
                  [selectedLayerTransform.widthPx / 2, selectedLayerTransform.heightPx / 2, 'nwse-resize'],
                  [-selectedLayerTransform.widthPx / 2, selectedLayerTransform.heightPx / 2, 'nesw-resize'],
                ].map(([hx, hy, cursor], idx) => (
                  <rect
                    key={idx}
                    x={(hx as number) - 5}
                    y={(hy as number) - 5}
                    width={10}
                    height={10}
                    rx={2}
                    fill="#FFFFFF"
                    stroke="#2563EB"
                    strokeWidth={2}
                    style={{ cursor: cursor as string }}
                    className="pointer-events-auto"
                    onPointerDown={(e) => startHandleDrag('resize', e)}
                  />
                ))}
              </g>
            )}
          </svg>
        </div>

        {/* Active Side/Half Walls Strip when viewing Die-Cut Canopy Atlas */}
        {!effectiveFocusMode && activeWalls.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Active Walls (Click to Edit)
            </span>
            {activeWalls.map((wall) => (
              <button
                key={wall.id}
                type="button"
                onClick={() => {
                  setActiveSectionId(wall.id, true);
                  setEditor2DMode('focus');
                }}
                className="group flex flex-col items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1.5 hover:border-amber-500 hover:bg-amber-50/40"
              >
                <canvas
                  ref={(el) => {
                    wallCanvasRefs.current[wall.id] = el;
                  }}
                  width={160}
                  height={Math.round(160 / wall.aspectRatio)}
                  className="rounded border border-slate-300 bg-white"
                />
                <span className="text-[10px] font-medium text-slate-700 group-hover:text-amber-700">
                  {wall.shortLabel}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Helpful Micro-Hint */}
        <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">
          <RotateCw className="h-3 w-3" />
          <span>
            {effectiveFocusMode
              ? `Editing ${activeSectionDef?.label} upright · Drag handles to move, resize, or rotate`
              : 'Click any section to select · Double-click to focus upright'}
          </span>
        </div>
      </div>

      {/* Bottom Floating Toolbar (Matches MVP Visuals Reference + Zoom/Snap) */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            title="Undo"
            className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Undo</span>
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            title="Redo"
            className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Redo</span>
          </button>

          <div className="mx-1 h-4 w-px bg-slate-200" />

          <button
            type="button"
            onClick={() => setZoom2D(zoom2D - 0.15)}
            title="Zoom Out"
            className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom2D(1)}
            title="Fit to Stage"
            className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Maximize2 className="h-3 w-3" />
            <span>{zoom2D === 1 ? 'Zoom: Fit' : `${Math.round(zoom2D * 100)}%`}</span>
          </button>
          <button
            type="button"
            onClick={() => setZoom2D(zoom2D + 0.15)}
            title="Zoom In"
            className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-4 w-px bg-slate-200" />

          <button
            type="button"
            onClick={toggleSnapGuides}
            title="Toggle Center Snap Guides"
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
              showSnapGuides
                ? 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-300'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Magnet className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Snap</span>
          </button>

          <button
            type="button"
            onClick={toggleUvDebug}
            title="Toggle UV Debug Grid"
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
              showUvDebug
                ? 'bg-pink-50 text-pink-700 ring-1 ring-pink-300'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Bug className="h-3.5 w-3.5" />
            <span>{showUvDebug ? 'Debug Active' : 'Debug'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
