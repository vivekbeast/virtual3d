import {
  buildShopifyVariantNumericId,
  buildVariantSku,
  getSelectedChoice,
  getSelectedChoicesMulti,
  summarizeCustomizations,
} from '../../core/configHelpers';
import type {
  PricingQuote,
  ProductConfiguration,
  ProductDefinition,
  RenderedPreviews,
  ShopifyCartLinePayload,
  ShopifyCartSubmission,
} from '../../core/types';
import { emitToParentHost } from '../embed/IframeBridge';

export interface IShopifyIntegrationService {
  buildCartLinePayload(
    product: ProductDefinition,
    config: ProductConfiguration,
    quote: PricingQuote,
    pdfMeta: ShopifyCartSubmission['pdfSummaryMetadata']
  ): ShopifyCartLinePayload;
  addToCart(
    product: ProductDefinition,
    config: ProductConfiguration,
    quote: PricingQuote,
    previews: RenderedPreviews,
    pdfMeta: ShopifyCartSubmission['pdfSummaryMetadata']
  ): Promise<ShopifyCartSubmission>;
}

export class MockShopifyIntegrationService implements IShopifyIntegrationService {
  public buildCartLinePayload(
    product: ProductDefinition,
    config: ProductConfiguration,
    quote: PricingQuote,
    pdfMeta: ShopifyCartSubmission['pdfSummaryMetadata']
  ): ShopifyCartLinePayload {
    const sku = buildVariantSku(product, config);
    const variantId = buildShopifyVariantNumericId(product, config);

    const sizeChoice = getSelectedChoice(product, config, 'size');
    const frameChoice = getSelectedChoice(product, config, 'frame');
    const sideChoice = getSelectedChoice(product, config, 'sideWalls');
    const halfChoice = getSelectedChoice(product, config, 'halfWalls');
    const accessories = getSelectedChoicesMulti(product, config, 'accessories');
    const customSummary = summarizeCustomizations(product, config);

    const variantTitle = [
      sizeChoice?.shortLabel,
      frameChoice?.shortLabel,
      sideChoice && sideChoice.id !== 'walls-none' ? sideChoice.shortLabel : null,
      halfChoice && halfChoice.id !== 'half-none' ? halfChoice.shortLabel : null,
    ]
      .filter(Boolean)
      .join(' / ');

    // Compact serializable configuration JSON for Shopify order fulfillment / webhook
    const compactConfig = {
      schemaVersion: config.schemaVersion,
      designId: config.designId,
      productId: config.productId,
      selectedOptions: config.selectedOptions,
      quoteId: quote.quoteId,
      unitPrice: quote.unitFinalPrice,
      sections: Object.fromEntries(
        Object.entries(config.sections).map(([secId, s]) => [
          secId,
          {
            bg: s.backgroundColor,
            pantone: s.pantoneCode,
            layers: s.layers.map((l) =>
              l.type === 'text'
                ? {
                    type: 'text',
                    text: l.text,
                    font: l.fontFamily,
                    color: l.color,
                    x: +l.x.toFixed(3),
                    y: +l.y.toFixed(3),
                    rot: l.rotation,
                  }
                : {
                    type: 'image',
                    fileName: l.fileName,
                    x: +l.x.toFixed(3),
                    y: +l.y.toFixed(3),
                    w: +l.width.toFixed(3),
                    h: +l.height.toFixed(3),
                    rot: l.rotation,
                  }
            ),
          },
        ])
      ),
    };

    return {
      id: variantId,
      sku,
      title: product.name,
      variantTitle,
      quantity: quote.quantity,
      unitPrice: quote.unitFinalPrice,
      totalPrice: quote.totalPrice,
      currency: quote.currency,
      properties: {
        'Design ID': config.designId,
        Size: sizeChoice?.label ?? '',
        'Frame Package': frameChoice?.label ?? '',
        'Side Walls': sideChoice?.label ?? 'None',
        'Half Walls': halfChoice?.label ?? 'None',
        Accessories: accessories.length > 0 ? accessories.map((a) => a.shortLabel).join(', ') : 'None',
        'Customized Sections': `${customSummary.customizedSectionCount} (${customSummary.textLayerCount} text, ${customSummary.imageLayerCount} artwork)`,
        'Dynamic Customization Fee': `$${quote.unitCustomizationAddons.toFixed(2)}`,
        'Design Notes': config.designNotes || 'None',
        _quote_id: quote.quoteId,
        _unit_final_price: quote.unitFinalPrice.toFixed(2),
        _pdf_document_id: pdfMeta.documentId,
        _pdf_order_attachment_key: pdfMeta.orderAttachmentKey,
        _config_json: JSON.stringify(compactConfig),
      },
    };
  }

  public async addToCart(
    product: ProductDefinition,
    config: ProductConfiguration,
    quote: PricingQuote,
    previews: RenderedPreviews,
    pdfMeta: ShopifyCartSubmission['pdfSummaryMetadata']
  ): Promise<ShopifyCartSubmission> {
    await new Promise((r) => setTimeout(r, 120));

    const payload = this.buildCartLinePayload(product, config, quote, pdfMeta);
    const submission: ShopifyCartSubmission = {
      cartItemId: `cart_${Date.now().toString(36)}`,
      addedAt: new Date().toISOString(),
      endpoint: '/cart/add.js',
      payload,
      configurationSnapshot: JSON.parse(JSON.stringify(config)) as ProductConfiguration,
      pricingQuote: quote,
      pdfSummaryMetadata: pdfMeta,
      previews,
    };

    // Notify host Shopify storefront when running inside an iframe
    emitToParentHost({
      type: 'CONFIGURATOR_ADD_TO_CART',
      payload: {
        cartPayload: payload,
        pdfSummaryMetadata: pdfMeta,
        previews,
      },
    });

    return submission;
  }
}

export const shopifyService: IShopifyIntegrationService = new MockShopifyIntegrationService();
