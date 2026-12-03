import React, { useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  FlipHorizontal,
  Image as ImageIcon,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { getActiveSections } from '../../core/configHelpers';
import type { ImageLayer, UploadedAsset } from '../../core/types';
import { loadImageFileAsDataUrl } from '../../engine/imageCache';
import { useConfiguratorStore } from '../../store/useConfiguratorStore';

const SAMPLE_BADGE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220" width="400" height="220">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="384" height="204" rx="28" fill="url(#g)" stroke="#f1b241" stroke-width="10"/>
  <polygon points="200,34 218,76 264,76 227,102 241,144 200,118 159,144 173,102 136,76 182,76" fill="#f1b241"/>
  <text x="200" y="184" font-family="Arial, sans-serif" font-weight="900" font-size="34" fill="#ffffff" text-anchor="middle" letter-spacing="4">APEX STUDIO</text>
</svg>`;

export const UploadsPanel: React.FC = () => {
  const {
    product,
    config,
    activeSectionId,
    selectedLayerId,
    setActiveSectionId,
    registerUploadedAsset,
    addImageLayer,
    updateLayer,
    bringLayerToFront,
    sendLayerToBack,
    duplicateLayer,
    deleteLayer,
  } = useConfiguratorStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const activeSections = getActiveSections(product, config);
  const currentSecState = config.sections[activeSectionId];
  const selectedImg =
    (currentSecState?.layers.find(
      (l) => l.id === selectedLayerId && l.type === 'image'
    ) as ImageLayer | undefined) ?? null;

  const processFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);

    for (const file of Array.from(files)) {
      if (file.size > 10 * 1024 * 1024) {
        setUploadError(`"${file.name}" exceeds the 10 MB limit.`);
        continue;
      }
      if (!/^image\/(png|jpeg|jpg|svg\+xml|webp)$/i.test(file.type)) {
        setUploadError(`Unsupported format (${file.type || file.name}). Use PNG, JPG, SVG, or WebP.`);
        continue;
      }

      try {
        const loaded = await loadImageFileAsDataUrl(file);
        const asset: UploadedAsset = {
          id: `asset_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          mimeType: file.type,
          fileSizeBytes: file.size,
          src: loaded.src,
          naturalWidth: loaded.naturalWidth,
          naturalHeight: loaded.naturalHeight,
          uploadedAt: new Date().toISOString(),
        };
        registerUploadedAsset(asset);
        addImageLayer(asset, activeSectionId);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Failed to load image');
      }
    }
  };

  const handleInsertSampleLogo = () => {
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SAMPLE_BADGE_SVG)}`;
    const existing = config.uploadedAssets.find((a) => a.fileName === 'apex-studio-badge.svg');
    if (existing) {
      addImageLayer(existing, activeSectionId);
      return;
    }
    const asset: UploadedAsset = {
      id: `asset_sample_${Date.now().toString(36)}`,
      fileName: 'apex-studio-badge.svg',
      mimeType: 'image/svg+xml',
      fileSizeBytes: SAMPLE_BADGE_SVG.length,
      src: dataUrl,
      naturalWidth: 400,
      naturalHeight: 220,
      uploadedAt: new Date().toISOString(),
    };
    registerUploadedAsset(asset);
    addImageLayer(asset, activeSectionId);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
          Target Section
        </label>
        <select
          value={activeSectionId}
          onChange={(e) => setActiveSectionId(e.target.value, true)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
        >
          {activeSections.map((sec) => (
            <option key={sec.id} value={sec.id}>
              {sec.label}
            </option>
          ))}
        </select>
      </div>

      {/* Dropzone & Upload Button */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOver(false);
          processFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-4 text-center transition ${
          isDraggingOver
            ? 'border-amber-500 bg-amber-50'
            : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.svg,.webp"
          multiple
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
        >
          <Upload className="h-4 w-4 text-amber-400" />
          <span>ADD IMAGES / LOGOS</span>
        </button>
        <p className="mt-2 text-[11px] text-slate-500">
          Supports JPG, PNG, SVG, WebP · max 10MB
        </p>
      </div>

      <button
        type="button"
        onClick={handleInsertSampleLogo}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
      >
        <Sparkles className="h-3.5 w-3.5 text-amber-600" />
        <span>Insert Sample Vector Logo (SVG)</span>
      </button>

      {uploadError && (
        <p className="rounded-lg bg-rose-50 px-2.5 py-2 text-[11px] font-medium text-rose-700">
          {uploadError}
        </p>
      )}

      {/* Uploaded Asset Library for quick reuse across sections */}
      {config.uploadedAssets.length > 0 && (
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Uploaded Library (Click to Place)
          </span>
          <div className="grid grid-cols-3 gap-2">
            {config.uploadedAssets.map((asset) => (
              <button
                key={asset.id}
                type="button"
                title={`Place ${asset.fileName} onto ${activeSectionId}`}
                onClick={() => addImageLayer(asset, activeSectionId)}
                className="group flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 hover:border-slate-900"
              >
                <div className="flex h-12 w-full items-center justify-center overflow-hidden rounded-lg bg-slate-100 p-1">
                  <img
                    src={asset.src}
                    alt={asset.fileName}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <span className="w-full truncate text-[9px] font-medium text-slate-600">
                  {asset.fileName}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Image Layer Controls */}
      {selectedImg ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
              <ImageIcon className="h-3.5 w-3.5" />
              <span className="truncate max-w-[160px]">{selectedImg.fileName}</span>
            </h4>
            <button
              type="button"
              onClick={() =>
                updateLayer(activeSectionId, selectedImg.id, {
                  x: 0.5,
                  y: activeSectionId.endsWith('peak') ? 0.62 : 0.5,
                  rotation: 0,
                })
              }
              className="text-[10px] font-semibold text-blue-700 hover:underline"
            >
              Center
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-600">Width Scale</span>
              <span className="font-mono font-semibold text-slate-800">
                {Math.round(selectedImg.width * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={8}
              max={100}
              value={Math.round(selectedImg.width * 100)}
              onChange={(e) => {
                const ratio = Number(e.target.value) / 100 / Math.max(0.05, selectedImg.width);
                updateLayer(activeSectionId, selectedImg.id, {
                  width: selectedImg.width * ratio,
                  height: selectedImg.height * ratio,
                });
              }}
              className="w-full accent-slate-900"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-600">Rotation</span>
              <span className="font-mono font-semibold text-slate-800">
                {selectedImg.rotation}°
              </span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={selectedImg.rotation}
              onChange={(e) =>
                updateLayer(activeSectionId, selectedImg.id, {
                  rotation: Number(e.target.value),
                })
              }
              className="w-full accent-slate-900"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-600">Opacity</span>
              <span className="font-mono font-semibold text-slate-800">
                {Math.round(selectedImg.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              value={Math.round(selectedImg.opacity * 100)}
              onChange={(e) =>
                updateLayer(activeSectionId, selectedImg.id, {
                  opacity: Number(e.target.value) / 100,
                })
              }
              className="w-full accent-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() =>
                updateLayer(activeSectionId, selectedImg.id, { flipX: !selectedImg.flipX })
              }
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              <FlipHorizontal className="h-3.5 w-3.5" />
              <span>Flip H</span>
            </button>
            <button
              type="button"
              onClick={() => duplicateLayer(activeSectionId, selectedImg.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              onClick={() => bringLayerToFront(activeSectionId, selectedImg.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowUpToLine className="h-3.5 w-3.5" />
              <span>Front</span>
            </button>
            <button
              type="button"
              onClick={() => sendLayerToBack(activeSectionId, selectedImg.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => deleteLayer(activeSectionId, selectedImg.id)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Layer</span>
          </button>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-center text-[11px] text-slate-500">
          Select an image layer on the canvas to adjust size, rotation, opacity, depth, or delete
          it.
        </p>
      )}
    </div>
  );
};
