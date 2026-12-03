import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Loader2, Maximize2, MousePointerClick, RotateCcw, Sun } from 'lucide-react';
import type { CameraPreset, RenderedPreviews } from '../../core/types';
import { TentSceneEngine } from '../../engine/TentSceneEngine';
import { useConfiguratorStore, type EnvironmentPreset } from '../../store/useConfiguratorStore';

export interface Viewport3DHandle {
  captureSnapshots: () => RenderedPreviews['views3D'];
}

interface Viewport3DProps {
  compactPiP?: boolean;
  onExpandFromPiP?: () => void;
}

const CAMERA_PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'orbit', label: 'Orbit' },
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'top', label: 'Top' },
];

const ENV_OPTIONS: Array<{ id: EnvironmentPreset; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'daylight', label: 'Outdoor' },
  { id: 'showroom', label: 'Night' },
];

export const Viewport3D = React.forwardRef<Viewport3DHandle, Viewport3DProps>(
  ({ compactPiP = false, onExpandFromPiP }, ref) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<TentSceneEngine | null>(null);
    const [loadingModel, setLoadingModel] = useState(true);

    const {
      product,
      config,
      cameraPreset,
      cameraTriggerNonce,
      autoOrbit,
      showUvDebug,
      environmentPreset,
      setCameraPreset,
      setActiveSectionId,
      setEnvironmentPreset,
    } = useConfiguratorStore();

    useImperativeHandle(ref, () => ({
      captureSnapshots: () => {
        if (!engineRef.current) return {};
        return engineRef.current.captureMultiAngleSnapshots();
      },
    }));

    // Mount Three.js engine once
    useEffect(() => {
      const el = mountRef.current;
      if (!el) return;

      const engine = new TentSceneEngine(el, {
        onSectionPicked: (secId) => {
          setActiveSectionId(secId, false);
        },
        onModelLoadingState: (loading) => setLoadingModel(loading),
      });
      engineRef.current = engine;

      const obs = new ResizeObserver((entries) => {
        for (const entry of entries) {
          engine.resize(entry.contentRect.width, entry.contentRect.height);
        }
      });
      obs.observe(el);

      return () => {
        obs.disconnect();
        engine.dispose();
        engineRef.current = null;
      };
    }, [setActiveSectionId]);

    // Sync configuration & dynamic textures to Three.js whenever state updates
    useEffect(() => {
      engineRef.current?.syncConfiguration(product, config, showUvDebug);
    }, [product, config, showUvDebug]);

    // Sync camera presets
    useEffect(() => {
      engineRef.current?.applyCameraPreset(cameraPreset, false);
    }, [cameraPreset, cameraTriggerNonce]);

    // Sync auto-orbit
    useEffect(() => {
      engineRef.current?.setAutoOrbit(autoOrbit);
    }, [autoOrbit]);

    // Sync environment lighting
    useEffect(() => {
      engineRef.current?.setEnvironment(environmentPreset);
    }, [environmentPreset]);

    return (
      <div className="relative h-full w-full overflow-hidden bg-slate-100">
        <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

        {/* Loading Overlay */}
        {loadingModel && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/10 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-xs font-semibold text-slate-800 shadow-lg">
              <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
              <span>Loading 3D Canopy Model...</span>
            </div>
          </div>
        )}

        {/* PiP Compact Header when in 2D mode */}
        {compactPiP ? (
          <>
            <div className="pointer-events-none absolute top-2 left-2.5 flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>3D LIVE</span>
            </div>
            {onExpandFromPiP && (
              <button
                type="button"
                onClick={onExpandFromPiP}
                title="Expand 3D View"
                className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-lg bg-white/90 text-slate-700 shadow hover:bg-white hover:text-slate-900"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            )}
          </>
        ) : (
          <>
            {/* Top Camera Preset Bar (matches reference Orbit/Front/Back/Left/Right/Top) */}
            <div className="pointer-events-none absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
              <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-slate-200/80 bg-white/92 p-1 shadow-md backdrop-blur-md">
                {CAMERA_PRESETS.map((preset) => {
                  const active =
                    preset.id === 'orbit' ? autoOrbit : !autoOrbit && cameraPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setCameraPreset(preset.id)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <div className="mx-0.5 h-3.5 w-px bg-slate-200" />
                <button
                  type="button"
                  onClick={() => setCameraPreset('hero')}
                  title="Reset 3/4 View"
                  className="rounded-full p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Environment Switcher Pill */}
            <div className="pointer-events-auto absolute top-3 right-3 z-10 hidden sm:flex items-center gap-1 rounded-full border border-slate-200/80 bg-white/92 p-1 shadow-md backdrop-blur-md">
              <Sun className="ml-1.5 h-3.5 w-3.5 text-amber-500" />
              {ENV_OPTIONS.map((env) => (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => setEnvironmentPreset(env.id)}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                    environmentPreset === env.id
                      ? 'bg-amber-100 text-amber-900'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {env.label}
                </button>
              ))}
            </div>

            {/* Bottom Control Hint Bar */}
            <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2">
              <div className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 px-3.5 py-1 text-[11px] font-medium text-slate-600 shadow backdrop-blur-md whitespace-nowrap">
                <MousePointerClick className="h-3.5 w-3.5 text-amber-600" />
                <span>Click section to select · Drag to rotate · Scroll to zoom · Right-drag to pan</span>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }
);

Viewport3D.displayName = 'Viewport3D';
