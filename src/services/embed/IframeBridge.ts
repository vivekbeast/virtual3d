import type { ProductConfiguration } from '../../core/types';

export interface EmbedContext {
  isEmbedded: boolean;
  parentOrigin: string;
  initialSize?: string;
  initialVariantId?: string;
  productId?: string;
}

export type OutboundBridgeEvent =
  | { type: 'CONFIGURATOR_READY'; payload: { productId: string; designId: string } }
  | {
      type: 'CONFIGURATOR_PRICE_UPDATED';
      payload: { designId: string; unitPrice: number; totalPrice: number; quantity: number; currency: string };
    }
  | {
      type: 'CONFIGURATOR_SAVE_EXIT';
      payload: { designId: string; configuration: ProductConfiguration; previews: unknown };
    }
  | {
      type: 'CONFIGURATOR_ADD_TO_CART';
      payload: unknown;
    };

export type InboundHostCommand =
  | { type: 'HOST_SET_OPTIONS'; payload: Partial<Record<string, string | string[]>> }
  | { type: 'HOST_LOAD_CONFIG'; payload: ProductConfiguration };

export function parseEmbedContext(): EmbedContext {
  if (typeof window === 'undefined') {
    return { isEmbedded: false, parentOrigin: '*' };
  }
  const params = new URLSearchParams(window.location.search);
  const embedFlag = params.get('embed') === '1' || params.get('embed') === 'true';
  const insideIframe = window.self !== window.top;

  return {
    isEmbedded: embedFlag || insideIframe,
    parentOrigin: params.get('parent_origin') || '*',
    initialSize: params.get('size') || undefined,
    initialVariantId: params.get('variant_id') || undefined,
    productId: params.get('product') || undefined,
  };
}

export function emitToParentHost(event: OutboundBridgeEvent): void {
  if (typeof window === 'undefined') return;
  const ctx = parseEmbedContext();
  if (window.parent && window.parent !== window) {
    try {
      window.parent.postMessage(
        {
          source: 'custom-canopy-configurator',
          timestamp: new Date().toISOString(),
          ...event,
        },
        ctx.parentOrigin || '*'
      );
    } catch {
      window.parent.postMessage(
        {
          source: 'custom-canopy-configurator',
          timestamp: new Date().toISOString(),
          ...event,
        },
        '*'
      );
    }
  }
}

export function subscribeToHostCommands(
  handler: (cmd: InboundHostCommand) => void
): () => void {
  const onMessage = (ev: MessageEvent) => {
    const data = ev.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'HOST_SET_OPTIONS' || data.type === 'HOST_LOAD_CONFIG') {
      handler(data as InboundHostCommand);
    }
  };
  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
}
