import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Code2,
  Columns2,
  ExternalLink,
  FileDown,
  Layers,
  Loader2,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
} from 'lucide-react';
import { Canvas2DEditor } from './components/editor/Canvas2DEditor';
import { IframeEmbedDemoModal } from './components/modals/IframeEmbedDemoModal';
import { JsonConfigModal } from './components/modals/JsonConfigModal';
import { ShopifyCartDrawer } from './components/modals/ShopifyCartDrawer';
import { ConfigDrawer } from './components/sidebar/ConfigDrawer';
import { ToolRail } from './components/sidebar/ToolRail';
import { Viewport3D, type Viewport3DHandle } from './components/viewer/Viewport3D';
import { getActiveModelVariant, getSelectedChoice } from './core/configHelpers';
import type { RenderedPreviews } from './core/types';
import {
  emitToParentHost,
  parseEmbedContext,
  subscribeToHostCommands,
} from './services/embed/IframeBridge';
import { buildProductionPdf, captureDieCutProofDataUrl } from './services/pdf/PdfExportService';
import { pricingService } from './services/pricing/PricingService';
import { shopifyService } from './services/shopify/ShopifyIntegrationService';
import { useConfiguratorStore, type ViewportMode } from './store/useConfiguratorStore';

export function App() {
  const {
    product,
    config,
    viewMode,
    pricingQuote,
    pricingLoading,
    cartItems,
    setViewMode,
    setProduct,
    setSingleOption,
    loadConfiguration,
    resetConfiguration,
    setPricingState,
    addCartSubmission,
    setCartDrawerOpen,
    setEmbedModalOpen,
    setJsonModalOpen,
    setLastSavedProof,
  } = useConfiguratorStore();

  const embedCtx = useMemo(() => parseEmbedContext(), []);
  const viewport3DRef = useRef<Viewport3DHandle>(null);
  const readyEmittedRef = useRef(false);
  const [submittingAction, setSubmittingAction] = useState<'pdf' | 'cart' | 'save' | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Initialize from URL query parameters (?product=..., ?size=...) and notify parent iframe
  useEffect(() => {
    if (embedCtx.productId || embedCtx.initialSize) {
      const targetProd = embedCtx.productId || product.id;
      const validSizes = ['5x5', '6.5x6.5', '8x8'];
      const sizeOverride =
        embedCtx.initialSize && validSizes.includes(embedCtx.initialSize)
          ? { size: embedCtx.initialSize }
          : undefined;
      if (targetProd !== product.id || (sizeOverride && config.selectedOptions.size !== sizeOverride.size)) {
        setProduct(targetProd, sizeOverride);
      }
    }

    if (!readyEmittedRef.current) {
      readyEmittedRef.current = true;
      const latestState = useConfiguratorStore.getState();
      emitToParentHost({
        type: 'CONFIGURATOR_READY',
        payload: { productId: latestState.product.id, designId: latestState.config.designId },
      });
    }
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to inbound commands from a parent iframe host
  useEffect(() => {
    return subscribeToHostCommands((cmd) => {
      if (cmd.type === 'HOST_SET_OPTIONS') {
        for (const [groupId, val] of Object.entries(cmd.payload)) {
          if (typeof val === 'string') setSingleOption(groupId, val);
        }
      } else if (cmd.type === 'HOST_LOAD_CONFIG') {
        loadConfiguration(cmd.payload);
      }
    });
  }, [loadConfiguration, setSingleOption]);

  // Fetch dynamic pricing asynchronously from PricingService API whenever configuration changes
  useEffect(() => {
    let cancelled = false;
    setPricingState({ loading: true, error: null });

    const timer = setTimeout(() => {
      pricingService
        .calculateQuote(product, config)
        .then((quote) => {
          if (cancelled) return;
          setPricingState({ quote, loading: false, error: null });
          emitToParentHost({
            type: 'CONFIGURATOR_PRICE_UPDATED',
            payload: {
              designId: config.designId,
              unitPrice: quote.unitFinalPrice,
              totalPrice: quote.totalPrice,
              quantity: quote.quantity,
              currency: quote.currency,
            },
          });
        })
        .catch((err) => {
          if (cancelled) return;
          setPricingState({
            loading: false,
            error: err instanceof Error ? err.message : 'Pricing API error',
          });
        });
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [product, config, setPricingState]);

  const gatherAllPreviews = (): RenderedPreviews => {
    const views3D = viewport3DRef.current?.captureSnapshots() ?? {};
    const dieCut2DDataUrl = captureDieCutProofDataUrl(product, config);
    return { views3D, dieCut2DDataUrl };
  };

  const handleDownloadPdf = async () => {
    if (!pricingQuote) return;
    setSubmittingAction('pdf');
    try {
      const previews = gatherAllPreviews();
      const res = buildProductionPdf(product, config, pricingQuote, previews, true);
      showToast(`Downloaded ${res.fileName}`);
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleSaveAndExitIframe = async () => {
    setSubmittingAction('save');
    try {
      const previews = gatherAllPreviews();
      setLastSavedProof({
        designId: config.designId,
        savedAt: new Date().toISOString(),
        previews,
      });
      emitToParentHost({
        type: 'CONFIGURATOR_SAVE_EXIT',
        payload: {
          designId: config.designId,
          configuration: config,
          previews,
        },
      });
      showToast(`Design ${config.designId} saved & emitted to parent host`);
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleAddToCart = async () => {
    if (!pricingQuote) return;
    setSubmittingAction('cart');
    try {
      const previews = gatherAllPreviews();
      const pdfRes = buildProductionPdf(product, config, pricingQuote, previews, false);
      const submission = await shopifyService.addToCart(
        product,
        config,
        pricingQuote,
        previews,
        pdfRes.metadata
      );
      addCartSubmission(submission);
      showToast(`Added ${config.designId} to Shopify Cart ($${pricingQuote.totalPrice.toFixed(2)})`);
    } finally {
      setSubmittingAction(null);
    }
  };

  const activeModel = getActiveModelVariant(product, config);
  const frameChoice = getSelectedChoice(product, config, 'frame');

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-100 text-slate-900">
      {/* Top Studio Header Bar */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-4">
        {/* Left: Product Title & Active Variant Pill */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-amber-400 font-black text-xs shadow-xs">
            3D
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold text-slate-900">
                {product.name}
              </h1>
              <span className="hidden md:inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                {activeModel.shortLabel} · {frameChoice?.shortLabel}
              </span>
            </div>
            <p className="hidden sm:block truncate text-[11px] text-slate-500">
              Customize in 2D | Live Sync in 3D · Design ID:{' '}
              <span className="font-mono font-semibold text-slate-700">{config.designId}</span>
            </p>
          </div>
        </div>

        {/* Center: 2D / Split / 3D Viewport Switcher */}
        <div className="flex items-center rounded-full border border-slate-200 bg-slate-100 p-0.5 shadow-inner">
          {(
            [
              { id: '2d', label: '2D', icon: Layers },
              { id: 'split', label: 'Split', icon: Columns2 },
              { id: '3d', label: '3D', icon: Box },
            ] as Array<{
              id: ViewportMode;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
            }>
          ).map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Actions, PDF, Embed Demo & Dynamic Pricing Add to Cart */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={resetConfiguration}
            title="Reset Configuration"
            className="hidden xl:flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setJsonModalOpen(true)}
            title="Inspect Configuration JSON"
            className="hidden md:flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">JSON</span>
          </button>

          {!embedCtx.isEmbedded && (
            <button
              type="button"
              onClick={() => setEmbedModalOpen(true)}
              title="Test Iframe Embed & Host Bridge"
              className="hidden md:flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Iframe Demo</span>
            </button>
          )}

          <button
            type="button"
            disabled={!pricingQuote || submittingAction !== null}
            onClick={handleDownloadPdf}
            title="Download Production Summary PDF"
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
          >
            {submittingAction === 'pdf' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5 text-amber-600" />
            )}
            <span className="hidden sm:inline">PDF</span>
          </button>

          {embedCtx.isEmbedded && (
            <button
              type="button"
              onClick={handleSaveAndExitIframe}
              disabled={submittingAction !== null}
              className="flex items-center gap-1.5 rounded-xl border border-slate-900 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-100"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Save &amp; Exit</span>
            </button>
          )}

          {/* Shopify Cart Drawer Trigger */}
          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            className="relative flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-100"
            title="Open Shopify Cart"
          >
            <ShoppingBag className="h-4 w-4" />
            {cartItems.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
                {cartItems.length}
              </span>
            )}
          </button>

          {/* Primary Add to Cart CTA with live API Price */}
          <button
            type="button"
            disabled={!pricingQuote || pricingLoading || submittingAction !== null}
            onClick={handleAddToCart}
            className="flex items-center gap-2 rounded-xl bg-slate-900 px-3 sm:px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60 transition"
          >
            {submittingAction === 'cart' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
            ) : (
              <ShoppingCart className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span className="hidden sm:inline">Add to Cart</span>
            <span className="rounded-md bg-amber-400 px-1.5 py-0.5 text-[11px] font-extrabold text-slate-950">
              {pricingQuote ? `$${pricingQuote.totalPrice.toFixed(0)}` : '...'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="relative flex flex-1 overflow-hidden">
        <ToolRail />
        <ConfigDrawer />

        {/* Dual / Switchable 2D + 3D Stage */}
        <main className="relative flex flex-1 flex-col md:flex-row overflow-hidden">
          {/* 2D Canvas Stage (mounted in '2d' and 'split' modes) */}
          {viewMode !== '3d' && (
            <div
              className={`relative overflow-hidden ${
                viewMode === 'split'
                  ? 'h-1/2 w-full md:h-full md:w-1/2 border-b md:border-b-0 md:border-r border-slate-200'
                  : 'h-full w-full'
              }`}
            >
              <Canvas2DEditor />
            </div>
          )}

          {/* Persistent Single 3D WebGL Viewport across 2D PiP, Split, and Full 3D */}
          <div
            className={
              viewMode === '2d'
                ? 'absolute right-4 bottom-16 z-30 h-40 w-56 sm:h-48 sm:w-64 overflow-hidden rounded-2xl border-2 border-white shadow-2xl ring-1 ring-slate-900/15 transition-all'
                : viewMode === 'split'
                ? 'relative h-1/2 w-full md:h-full md:w-1/2'
                : 'relative h-full w-full'
            }
          >
            <Viewport3D
              ref={viewport3DRef}
              compactPiP={viewMode === '2d'}
              onExpandFromPiP={() => setViewMode('split')}
            />
          </div>
        </main>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
          <Check className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Drawers & Modals */}
      <ShopifyCartDrawer />
      <JsonConfigModal />
      <IframeEmbedDemoModal />
    </div>
  );
}

export default App;
