import React, { useState } from 'react';
import { Check, Info } from 'lucide-react';
import { resolveColorInput } from '../../config/palettes';
import { getActiveSections, resolveTargetSectionIds } from '../../core/configHelpers';
import { useConfiguratorStore } from '../../store/useConfiguratorStore';

export const BackgroundPanel: React.FC = () => {
  const {
    product,
    config,
    backgroundTargetId,
    setBackgroundTargetId,
    setActiveSectionId,
    setTargetBackgroundColor,
  } = useConfiguratorStore();

  const activeSections = getActiveSections(product, config);
  const resolvedIds = resolveTargetSectionIds(product, config, backgroundTargetId);
  const sampleSecId = resolvedIds[0] ?? activeSections[0]?.id ?? 'front_peak';
  const currentHex = config.sections[sampleSecId]?.backgroundColor ?? '#F1B241';
  const currentPantone = config.sections[sampleSecId]?.pantoneCode;

  const [colorInput, setColorInput] = useState('');
  const [inputFeedback, setInputFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleTargetChange = (targetId: string) => {
    setBackgroundTargetId(targetId);
    if (activeSections.some((s) => s.id === targetId)) {
      setActiveSectionId(targetId, true);
    }
  };

  const handleApplyPantoneOrHex = (e: React.FormEvent) => {
    e.preventDefault();
    const resolved = resolveColorInput(colorInput);
    if (!resolved) {
      setInputFeedback({
        ok: false,
        msg: 'Try a Hex code (#e4002b) or Pantone Coated code (e.g. 185 C, 286 C, 348 C).',
      });
      return;
    }
    setTargetBackgroundColor(backgroundTargetId, resolved.hex, resolved.pantone);
    setColorInput(resolved.pantone ? `${resolved.pantone} (${resolved.hex})` : resolved.hex);
    setInputFeedback({
      ok: true,
      msg: `Applied ${resolved.pantone ?? resolved.hex} to ${resolvedIds.length} section(s).`,
    });
  };

  return (
    <div className="space-y-5">
      {/* Section / Group Selector */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
          Select Tent Part to Color
        </label>
        <select
          value={backgroundTargetId}
          onChange={(e) => handleTargetChange(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
        >
          <optgroup label="Quick Groups">
            {product.sectionGroups.map((g) => {
              const count = resolveTargetSectionIds(product, config, g.id).length;
              if (count === 0) return null;
              return (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              );
            })}
          </optgroup>
          <optgroup label="Individual Sections">
            {activeSections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.label}
              </option>
            ))}
          </optgroup>
        </select>
        <p className="text-[11px] text-slate-500">
          Targeting <strong className="text-slate-700">{resolvedIds.length}</strong> section
          {resolvedIds.length > 1 ? 's' : ''} · Current:{' '}
          <span className="font-mono font-semibold text-slate-800">
            {currentPantone ? `${currentPantone} (${currentHex})` : currentHex}
          </span>
        </p>
      </div>

      {/* Preset Swatches */}
      <div className="space-y-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
          Canopy Base Swatches
        </span>
        <div className="grid grid-cols-4 gap-2">
          {product.swatches.map((swatch) => {
            const active = currentHex.toUpperCase() === swatch.hex.toUpperCase();
            const isLight = swatch.hex.toUpperCase() === '#FFFFFF' || swatch.hex.toUpperCase() === '#FACC15';
            return (
              <button
                key={swatch.id}
                type="button"
                title={`${swatch.name}${swatch.pantone ? ` · ${swatch.pantone}` : ''}`}
                onClick={() => setTargetBackgroundColor(backgroundTargetId, swatch.hex, swatch.pantone)}
                className={`group flex flex-col items-center gap-1 rounded-xl border p-1.5 transition ${
                  active
                    ? 'border-slate-900 bg-slate-900/5 ring-1 ring-slate-900'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <span
                  className="flex h-7 w-full items-center justify-center rounded-lg border border-black/10 shadow-inner"
                  style={{ backgroundColor: swatch.hex }}
                >
                  {active && (
                    <Check
                      className={`h-3.5 w-3.5 stroke-[3] ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    />
                  )}
                </span>
                <span className="w-full truncate text-center text-[10px] font-medium text-slate-700">
                  {swatch.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Color Picker & Pantone / Hex Input */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Custom Color / Pantone
          </span>
          <input
            type="color"
            value={currentHex}
            onChange={(e) => setTargetBackgroundColor(backgroundTargetId, e.target.value)}
            aria-label="Custom section color picker"
            className="h-7 w-10 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
          />
        </div>

        <form onSubmit={handleApplyPantoneOrHex} className="space-y-1.5">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={colorInput}
              onChange={(e) => setColorInput(e.target.value)}
              placeholder="e.g. Pantone 185 C or #e4002b"
              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Apply
            </button>
          </div>
          <p className="flex items-start gap-1 text-[10px] text-slate-500">
            <Info className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
            <span>Paste a Pantone Coated code (e.g. 185 C, 286 C) or hex (#e4002b) and press Enter.</span>
          </p>
        </form>

        {inputFeedback && (
          <p
            className={`text-[11px] font-medium ${
              inputFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {inputFeedback.msg}
          </p>
        )}
      </div>
    </div>
  );
};
