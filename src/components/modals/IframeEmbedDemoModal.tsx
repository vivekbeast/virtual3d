import React, { useEffect, useRef, useState } from 'react';
import { Check, Code, Copy, ExternalLink, Radio, X } from 'lucide-react';
import { useConfiguratorStore } from '../../store/useConfiguratorStore';

interface BridgeLogEntry {
  id: string;
  time: string;
  type: string;
  summary: string;
}

export const IframeEmbedDemoModal: React.FC = () => {
  const { embedModalOpen, setEmbedModalOpen } = useConfiguratorStore();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [logs, setLogs] = useState<BridgeLogEntry[]>([]);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [hostSelectedSize, setHostSelectedSize] = useState('6.5x6.5');
  const [lastPriceFromIframe, setLastPriceFromIframe] = useState<string>('—');

  const embedUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?embed=1&size=${hostSelectedSize}&parent_origin=${encodeURIComponent(window.location.origin)}`
      : '/?embed=1';

  useEffect(() => {
    if (!embedModalOpen) return;
    setLogs([]);

    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || typeof data !== 'object' || data.source !== 'custom-canopy-configurator') {
        return;
      }

      if (data.type === 'CONFIGURATOR_PRICE_UPDATED' && data.payload) {
        setLastPriceFromIframe(
          `$${Number(data.payload.totalPrice).toFixed(2)} (${data.payload.quantity} unit)`
        );
      }

      setLogs((prev) => [
        {
          id: `${Date.now()}_${Math.random()}`,
          time: new Date().toLocaleTimeString(),
          type: String(data.type),
          summary: JSON.stringify(data.payload).slice(0, 140),
        },
        ...prev.slice(0, 19),
      ]);
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [embedModalOpen]);

  if (!embedModalOpen) return null;

  const sendHostCommand = (sizeId: string) => {
    setHostSelectedSize(sizeId);
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: 'HOST_SET_OPTIONS',
        payload: { size: sizeId },
      },
      '*'
    );
  };

  const snippet = `<iframe\n  src="${embedUrl}"\n  title="3D Product Configurator"\n  style="width:100%;height:780px;border:0;border-radius:12px;"\n  allow="clipboard-write"\n></iframe>`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Modal Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-5 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <Radio className="h-4 w-4 text-emerald-400 animate-pulse" />
            <div>
              <h2 className="text-sm font-bold">
                Mock Shopify Storefront — Live &lt;iframe&gt; Embed &amp; postMessage Bridge
              </h2>
              <p className="text-[11px] text-slate-300">
                Demonstrates embedding the configurator inside an external website with two-way
                Shopify host communication
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={embedUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open Standalone Embed URL</span>
            </a>
            <button
              type="button"
              aria-label="Close iframe embed demo"
              onClick={() => setEmbedModalOpen(false)}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body: Host Storefront Controls + Embedded Iframe + Live Event Log */}
        <div className="flex flex-1 flex-col lg:flex-row overflow-hidden">
          {/* Embedded Configurator Iframe */}
          <div className="flex-1 bg-slate-100 p-3 flex flex-col">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700">Host Storefront Controls:</span>
                {['5x5', '6.5x6.5', '8x8'].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => sendHostCommand(sz)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      hostSelectedSize === sz
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Host Set {sz}
                  </button>
                ))}
              </div>
              <div className="text-xs font-semibold text-emerald-700">
                Live Price Received from Iframe: {lastPriceFromIframe}
              </div>
            </div>

            <iframe
              ref={iframeRef}
              src={embedUrl}
              title="Embedded 3D Canopy Configurator"
              className="w-full flex-1 rounded-xl border border-slate-300 bg-white shadow-inner"
            />
          </div>

          {/* Right Panel: Embed Code + Event Stream */}
          <div className="flex w-full lg:w-80 shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white">
            <div className="border-b border-slate-200 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Code className="h-3.5 w-3.5" />
                  Embed HTML Snippet
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(snippet);
                    setCopiedSnippet(true);
                    setTimeout(() => setCopiedSnippet(false), 1600);
                  }}
                  className="flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                >
                  {copiedSnippet ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedSnippet ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg bg-slate-900 p-2.5 text-[10px] text-amber-200 font-mono">
                {snippet}
              </pre>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Live postMessage Events ({logs.length})
              </span>
              {logs.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  Interact inside the iframe (change color, options, or click Add to Cart) to see
                  cross-frame events here.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {logs.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-[10px]"
                    >
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span className="text-emerald-700">{entry.type}</span>
                        <span className="font-mono text-slate-400">{entry.time}</span>
                      </div>
                      <p className="mt-1 break-all font-mono text-slate-600">{entry.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
