import React, { useState } from 'react';
import { CheckCircle2, Code2, FileDown, ShoppingBag, Trash2, X } from 'lucide-react';
import { buildProductionPdf } from '../../services/pdf/PdfExportService';
import { useConfiguratorStore } from '../../store/useConfiguratorStore';

export const ShopifyCartDrawer: React.FC = () => {
  const { product, cartItems, cartDrawerOpen, setCartDrawerOpen, removeCartItem, clearCart } =
    useConfiguratorStore();
  const [expandedPayloadId, setExpandedPayloadId] = useState<string | null>(null);

  if (!cartDrawerOpen) return null;

  const grandTotal = cartItems.reduce((sum, item) => sum + item.payload.totalPrice, 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Shopify Cart & Integration Preview
              </h2>
              <p className="text-[11px] text-slate-500">
                Mock `/cart/add.js` endpoint · Dynamic API pricing & PDF order binding
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Shopify cart drawer"
            onClick={() => setCartDrawerOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cartItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <ShoppingBag className="h-12 w-12 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">Your cart is empty</p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Customize your canopy tent and click &ldquo;Add to Cart&rdquo; to inspect the
                Shopify line-item payload, pricing breakdown, and production PDF attachment.
              </p>
            </div>
          ) : (
            cartItems.map((item) => {
              const showPayload = expandedPayloadId === item.cartItemId;
              return (
                <div
                  key={item.cartItemId}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                >
                  <div className="flex gap-3">
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
                      {item.previews.views3D.hero ? (
                        <img
                          src={item.previews.views3D.hero}
                          alt="Configured Tent Preview"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[10px] text-slate-400">
                          3D Preview
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            <h3 className="text-xs font-bold text-slate-900">
                              {item.payload.title}
                            </h3>
                          </div>
                          <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                            {item.payload.variantTitle}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                            SKU: {item.payload.sku} · Variant #{item.payload.id}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCartItem(item.cartItemId)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="text-slate-500">
                          Qty: <strong className="text-slate-800">{item.payload.quantity}</strong> × $
                          {item.payload.unitPrice.toFixed(2)}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          ${item.payload.totalPrice.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Line Item Properties */}
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-[11px] space-y-1">
                    {Object.entries(item.payload.properties)
                      .filter(([k]) => !k.startsWith('_'))
                      .map(([key, val]) => (
                        <div key={key} className="flex justify-between gap-2">
                          <span className="text-slate-500">{key}:</span>
                          <span className="font-medium text-slate-800 text-right">{val}</span>
                        </div>
                      ))}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        buildProductionPdf(
                          product,
                          item.configurationSnapshot,
                          item.pricingQuote,
                          item.previews,
                          true
                        )
                      }
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <FileDown className="h-3.5 w-3.5 text-amber-400" />
                      <span>Download Production PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPayloadId(showPayload ? null : item.cartItemId)
                      }
                      className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>{showPayload ? 'Hide API Payload' : 'Shopify Payload'}</span>
                    </button>
                  </div>

                  {showPayload && (
                    <pre className="max-h-60 overflow-auto rounded-xl bg-slate-900 p-3 text-[10px] text-emerald-300 font-mono">
                      {JSON.stringify(
                        {
                          endpoint: item.endpoint,
                          cartLinePayload: item.payload,
                          pdfOrderBinding: item.pdfSummaryMetadata,
                        },
                        null,
                        2
                      )}
                    </pre>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {cartItems.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Cart Subtotal ({cartItems.length} item{cartItems.length > 1 ? 's' : ''})
              </span>
              <span className="text-lg font-extrabold text-slate-900">
                ${grandTotal.toFixed(2)} USD
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={clearCart}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() =>
                  alert(
                    `Mock Shopify Checkout Ready!\n\nTotal: $${grandTotal.toFixed(2)}\nLine items & PDF production keys are attached to Shopify cart properties.`
                  )
                }
                className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
              >
                Proceed to Mock Shopify Checkout →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
