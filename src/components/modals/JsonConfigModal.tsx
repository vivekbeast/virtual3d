import React, { useState } from 'react';
import { Check, Copy, Download, Upload, X } from 'lucide-react';
import type { ProductConfiguration } from '../../core/types';
import { useConfiguratorStore } from '../../store/useConfiguratorStore';

export const JsonConfigModal: React.FC = () => {
  const { config, pricingQuote, jsonModalOpen, setJsonModalOpen, loadConfiguration } =
    useConfiguratorStore();
  const [copied, setCopied] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  if (!jsonModalOpen) return null;

  // Exclude large base64 strings from preview view if desired, keep full structure clear
  const structuredPayload = {
    configuration: {
      ...config,
      uploadedAssets: config.uploadedAssets.map((a) => ({
        ...a,
        src: a.src.length > 120 ? `${a.src.slice(0, 64)}...(${a.src.length} chars)` : a.src,
      })),
      sections: Object.fromEntries(
        Object.entries(config.sections).map(([id, s]) => [
          id,
          {
            ...s,
            layers: s.layers.map((l) =>
              l.type === 'image'
                ? {
                    ...l,
                    src: l.src.length > 120 ? `${l.src.slice(0, 48)}...` : l.src,
                  }
                : l
            ),
          },
        ])
      ),
    },
    pricingQuote,
  };

  const jsonText = JSON.stringify(structuredPayload, null, 2);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(JSON.stringify({ configuration: config, pricingQuote }, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.designId}_config.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string) as ProductConfiguration;
        if (!parsed.productId || !parsed.sections) {
          throw new Error('Invalid configuration JSON schema');
        }
        loadConfiguration(parsed);
        setImportError(null);
        setJsonModalOpen(false);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Failed to parse JSON');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Structured Configuration Data (JSON Schema v1.0)
            </h2>
            <p className="text-[11px] text-slate-500">
              Serializable state for persistence, API quoting, PDF generation, and Shopify order
              fulfillment
            </p>
          </div>
          <button
            type="button"
            aria-label="Close JSON inspector modal"
            onClick={() => setJsonModalOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied Full JSON' : 'Copy Full JSON'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export .json</span>
            </button>
          </div>

          <label className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">
            <Upload className="h-3.5 w-3.5 text-amber-400" />
            <span>Import .json</span>
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
          </label>
        </div>

        {importError && (
          <div className="bg-rose-50 px-5 py-2 text-xs font-medium text-rose-700">{importError}</div>
        )}

        <pre className="flex-1 overflow-auto bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-amber-100">
          {jsonText}
        </pre>
      </div>
    </div>
  );
};
