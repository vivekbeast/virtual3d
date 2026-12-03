import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Minus, Plus, Sparkles } from 'lucide-react';
import { getActiveConstraintConflicts } from '../../core/configHelpers';
import { pricingService, type OptionPricingCatalog } from '../../services/pricing/PricingService';
import { useConfiguratorStore } from '../../store/useConfiguratorStore';

export const VariantsPanel: React.FC = () => {
  const {
    product,
    config,
    pricingQuote,
    pricingLoading,
    setSingleOption,
    toggleMultiOption,
    setQuantity,
    setDesignNotes,
  } = useConfiguratorStore();

  const [catalogPricing, setCatalogPricing] = useState<OptionPricingCatalog | null>(null);
  const [constraintError, setConstraintError] = useState<{
    groupId: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    pricingService.getCatalogPricing(product.id).then((res) => {
      if (!cancelled) setCatalogPricing(res);
    });
    return () => {
      cancelled = true;
    };
  }, [product.id]);

  const handleSelectSingle = (groupId: string, choiceId: string) => {
    const res = setSingleOption(groupId, choiceId);
    if (!res.ok && res.error) {
      setConstraintError({ groupId, message: res.error });
      setTimeout(() => setConstraintError(null), 5000);
    } else {
      setConstraintError(null);
    }
  };

  return (
    <div className="space-y-5">
      {product.optionGroups.map((group) => {
        const currentVal = config.selectedOptions[group.id];
        return (
          <div key={group.id} className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                {group.label}
              </h3>
              {group.selectionMode === 'multi' && (
                <span className="text-[10px] font-medium text-slate-400">Optional add-ons</span>
              )}
            </div>

            {constraintError && constraintError.groupId === group.id && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{constraintError.message}</span>
              </div>
            )}

            <div className="space-y-1.5">
              {group.choices.map((choice) => {
                const isSelected =
                  group.selectionMode === 'single'
                    ? currentVal === choice.id
                    : Array.isArray(currentVal) && currentVal.includes(choice.id);

                // Check if selecting this option would violate a constraint
                const wouldConflict =
                  group.selectionMode === 'single' && !isSelected
                    ? getActiveConstraintConflicts(product, {
                        ...config.selectedOptions,
                        [group.id]: choice.id,
                      }).length > 0
                    : false;

                // Price label fetched strictly from PricingService catalog
                let priceText = '';
                if (catalogPricing) {
                  if (group.id === product.sizeOptionGroupId) {
                    const base = catalogPricing.baseByChoiceId[choice.id];
                    if (base !== undefined) priceText = `$${base}`;
                  } else {
                    const delta = catalogPricing.deltaByChoiceId[choice.id];
                    if (delta !== undefined) {
                      priceText =
                        delta === 0
                          ? 'Included'
                          : delta > 0
                          ? `+$${delta}`
                          : `-$${Math.abs(delta)}`;
                    }
                  }
                }

                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() =>
                      group.selectionMode === 'single'
                        ? handleSelectSingle(group.id, choice.id)
                        : toggleMultiOption(group.id, choice.id)
                    }
                    className={`flex w-full items-start justify-between gap-2 rounded-xl border p-2.5 text-left transition ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900/5 ring-1 ring-slate-900'
                        : wouldConflict
                        ? 'border-slate-200 bg-slate-50/70 opacity-55 hover:opacity-80'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                          isSelected
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900">
                            {choice.label}
                          </span>
                          {choice.badge && (
                            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              {choice.badge}
                            </span>
                          )}
                        </div>
                        {choice.description && (
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                            {choice.description}
                          </p>
                        )}
                        {wouldConflict && (
                          <p className="mt-0.5 text-[10px] font-medium text-amber-700">
                            Conflicts with active wall choice
                          </p>
                        )}
                      </div>
                    </div>
                    {priceText && (
                      <span
                        className={`shrink-0 text-xs font-semibold ${
                          isSelected ? 'text-slate-900' : 'text-slate-600'
                        }`}
                      >
                        {priceText}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Quantity & Bulk Discount */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="tent-quantity-input"
            className="text-xs font-bold uppercase tracking-wider text-slate-700"
          >
            Quantity
          </label>
          <span className="text-[10px] font-medium text-emerald-700">
            2+ save 5% · 5+ save 10%
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Decrease quantity"
            onClick={() => setQuantity(config.quantity - 1)}
            disabled={config.quantity <= 1}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <input
            id="tent-quantity-input"
            name="quantity"
            type="number"
            min={1}
            max={500}
            value={config.quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            className="h-8 w-16 rounded-lg border border-slate-200 bg-white text-center text-xs font-semibold text-slate-900"
          />
          <button
            type="button"
            aria-label="Increase quantity"
            onClick={() => setQuantity(config.quantity + 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Design Notes */}
      <div className="space-y-1.5">
        <label
          htmlFor="tent-design-notes"
          className="text-xs font-bold uppercase tracking-wider text-slate-700"
        >
          Design / Proofing Notes (Optional)
        </label>
        <textarea
          id="tent-design-notes"
          name="designNotes"
          rows={2}
          value={config.designNotes}
          onChange={(e) => setDesignNotes(e.target.value)}
          placeholder="Pantone notes, seam alignment instructions, or delivery deadline..."
          className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
        />
      </div>

      {/* Live API Pricing Breakdown */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Live API Quote
            </span>
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            {pricingLoading ? 'Updating...' : pricingQuote?.source}
          </span>
        </div>

        {pricingQuote && (
          <div className="space-y-1 border-t border-slate-100 pt-2 text-[11px]">
            {pricingQuote.lineItems.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-2">
                <span className="text-slate-600 leading-tight">{item.label}</span>
                <span
                  className={`shrink-0 font-semibold ${
                    item.totalAmount < 0 ? 'text-emerald-600' : 'text-slate-900'
                  }`}
                >
                  {item.totalAmount < 0
                    ? `-$${Math.abs(item.totalAmount).toFixed(2)}`
                    : `$${item.totalAmount.toFixed(2)}`}
                </span>
              </div>
            ))}
            <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-xs font-bold text-slate-900">
              <span>Total ({pricingQuote.quantity} unit{pricingQuote.quantity > 1 ? 's' : ''})</span>
              <span className="text-sm text-amber-700">${pricingQuote.totalPrice.toFixed(2)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
