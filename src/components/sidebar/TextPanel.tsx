import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  Copy,
  Italic,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getActiveSections } from '../../core/configHelpers';
import type { TextLayer } from '../../core/types';
import { useConfiguratorStore } from '../../store/useConfiguratorStore';

export const TextPanel: React.FC = () => {
  const {
    product,
    config,
    activeSectionId,
    selectedLayerId,
    setActiveSectionId,
    selectLayer,
    addTextLayer,
    updateLayer,
    bringLayerToFront,
    sendLayerToBack,
    duplicateLayer,
    deleteLayer,
    loadSampleBranding,
  } = useConfiguratorStore();

  const activeSections = getActiveSections(product, config);
  const currentSecState = config.sections[activeSectionId];
  const textLayers = (currentSecState?.layers ?? []).filter(
    (l): l is TextLayer => l.type === 'text'
  );
  const selectedText = textLayers.find((l) => l.id === selectedLayerId) ?? null;

  return (
    <div className="space-y-4">
      {/* Target Section Header */}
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

      {/* Add Text Actions */}
      <div className="grid grid-cols-1 gap-2">
        <button
          type="button"
          onClick={() => addTextLayer(activeSectionId)}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 transition"
        >
          <Plus className="h-4 w-4 text-amber-400" />
          <span>ADD NEW TEXT</span>
        </button>

        <button
          type="button"
          onClick={loadSampleBranding}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 transition"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-600" />
          <span>Apply Sample Full-Canopy Branding</span>
        </button>
      </div>

      {/* Existing Text Layers on Active Section */}
      {textLayers.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Text Layers on Section ({textLayers.length})
          </span>
          <div className="space-y-1">
            {textLayers.map((layer) => {
              const isSel = layer.id === selectedLayerId;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => selectLayer(layer.id, activeSectionId)}
                  className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                    isSel
                      ? 'border-blue-600 bg-blue-50 text-blue-950 font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{layer.text || '(Empty Text)'}</span>
                  <span
                    className="ml-2 h-3.5 w-3.5 shrink-0 rounded border border-black/15"
                    style={{ backgroundColor: layer.color }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Text Editing Controls */}
      {selectedText ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
            Text Editing Controls
          </h4>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-600">Text Value</label>
            <textarea
              rows={2}
              value={selectedText.text}
              onChange={(e) =>
                updateLayer(activeSectionId, selectedText.id, { text: e.target.value })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-600">Font Family</label>
            <select
              value={selectedText.fontFamily}
              onChange={(e) =>
                updateLayer(activeSectionId, selectedText.id, { fontFamily: e.target.value })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {product.fonts.map((f) => (
                <option key={f.id} value={f.family}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-600">Font Size</span>
              <span className="font-mono font-semibold text-slate-800">
                {selectedText.fontSize} px
              </span>
            </div>
            <input
              type="range"
              min={12}
              max={120}
              value={selectedText.fontSize}
              onChange={(e) =>
                updateLayer(activeSectionId, selectedText.id, {
                  fontSize: Number(e.target.value),
                })
              }
              className="w-full accent-slate-900"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={selectedText.color}
                onChange={(e) =>
                  updateLayer(activeSectionId, selectedText.id, { color: e.target.value })
                }
                className="h-8 w-9 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
              />
              <input
                type="text"
                value={selectedText.color}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^#[0-9a-fA-F]{6}$/.test(val)) {
                    updateLayer(activeSectionId, selectedText.id, { color: val.toUpperCase() });
                  } else {
                    updateLayer(activeSectionId, selectedText.id, { color: val }, false);
                  }
                }}
                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] uppercase"
              />
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  updateLayer(activeSectionId, selectedText.id, { bold: !selectedText.bold })
                }
                title="Bold"
                className={`rounded-lg border p-1.5 ${
                  selectedText.bold
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateLayer(activeSectionId, selectedText.id, { italic: !selectedText.italic })
                }
                title="Italic"
                className={`rounded-lg border p-1.5 ${
                  selectedText.italic
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Alignment + Rotation */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
              {(['left', 'center', 'right'] as const).map((al) => {
                const Icon = al === 'left' ? AlignLeft : al === 'center' ? AlignCenter : AlignRight;
                return (
                  <button
                    key={al}
                    type="button"
                    onClick={() => updateLayer(activeSectionId, selectedText.id, { align: al })}
                    className={`flex-1 flex justify-center rounded-md py-1 ${
                      selectedText.align === al
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                updateLayer(activeSectionId, selectedText.id, {
                  x: 0.5,
                  y: activeSectionId.endsWith('peak') ? 0.68 : 0.5,
                  rotation: 0,
                })
              }
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              Center Reset
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-600">Rotation</span>
              <span className="font-mono font-semibold text-slate-800">
                {selectedText.rotation}°
              </span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={selectedText.rotation}
              onChange={(e) =>
                updateLayer(activeSectionId, selectedText.id, {
                  rotation: Number(e.target.value),
                })
              }
              className="w-full accent-slate-900"
            />
          </div>

          {/* Arrangement & Layer Actions */}
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => bringLayerToFront(activeSectionId, selectedText.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowUpToLine className="h-3.5 w-3.5" />
              <span>Front</span>
            </button>
            <button
              type="button"
              onClick={() => sendLayerToBack(activeSectionId, selectedText.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={() => duplicateLayer(activeSectionId, selectedText.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              onClick={() => deleteLayer(activeSectionId, selectedText.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-center text-[11px] text-slate-500">
          Select a text layer on the 2D canvas (or add a new one above) to customize typography,
          color, alignment, and rotation.
        </p>
      )}
    </div>
  );
};
