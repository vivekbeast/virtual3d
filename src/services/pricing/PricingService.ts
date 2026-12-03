import type { PriceLineItem, PricingQuote, ProductConfiguration, ProductDefinition } from '../../core/types';
import {
  getSelectedChoice,
  getSelectedChoicesMulti,
  summarizeCustomizations,
} from '../../core/configHelpers';

export interface OptionPricingCatalog {
  baseByChoiceId: Record<string, number>;
  deltaByChoiceId: Record<string, number>;
  customizationRules: {
    includedCustomizedSections: number;
    extraSectionFee: number;
    multiColorSetupFee: number;
    extraArtworkPlacementFee: number;
  };
}

export interface IPricingService {
  getCatalogPricing(productId: string): Promise<OptionPricingCatalog>;
  calculateQuote(product: ProductDefinition, config: ProductConfiguration): Promise<PricingQuote>;
}

const CATALOG_PRICING: Record<string, OptionPricingCatalog> = {
  'custom-canopy-tent': {
    baseByChoiceId: {
      '5x5': 399,
      '6.5x6.5': 479,
      '8x8': 549,
    },
    deltaByChoiceId: {
      // Frame options
      'frame-standard': 0,
      'canopy-only': -150,
      'frame-led': 220,
      // Side walls
      'walls-none': 0,
      'walls-1-single': 129,
      'walls-1-double': 199,
      'walls-3-single': 349,
      'walls-3-double': 549,
      // Half walls
      'half-none': 0,
      'half-2-single': 189,
      'half-2-double': 259,
      // Accessories
      'acc-sandbags': 49,
      'acc-rollerbag': 59,
      'acc-rush': 75,
    },
    customizationRules: {
      includedCustomizedSections: 2,
      extraSectionFee: 15,
      multiColorSetupFee: 25,
      extraArtworkPlacementFee: 12,
    },
  },
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MockPricingApiService implements IPricingService {
  private simulatedLatencyMs: number;

  constructor(simulatedLatencyMs = 45) {
    this.simulatedLatencyMs = simulatedLatencyMs;
  }

  public async getCatalogPricing(productId: string): Promise<OptionPricingCatalog> {
    if (this.simulatedLatencyMs > 0) await sleep(this.simulatedLatencyMs);
    return (
      CATALOG_PRICING[productId] ?? {
        baseByChoiceId: {},
        deltaByChoiceId: {},
        customizationRules: {
          includedCustomizedSections: 2,
          extraSectionFee: 15,
          multiColorSetupFee: 25,
          extraArtworkPlacementFee: 12,
        },
      }
    );
  }

  public async calculateQuote(
    product: ProductDefinition,
    config: ProductConfiguration
  ): Promise<PricingQuote> {
    if (this.simulatedLatencyMs > 0) await sleep(this.simulatedLatencyMs);

    const catalog = CATALOG_PRICING[product.id];
    if (!catalog) {
      throw new Error(`No pricing catalog found for product: ${product.id}`);
    }

    const qty = Math.max(1, Math.floor(config.quantity || 1));
    const lineItems: PriceLineItem[] = [];

    // 1. Base size variant
    const sizeChoice = getSelectedChoice(product, config, product.sizeOptionGroupId);
    const unitBasePrice = sizeChoice ? catalog.baseByChoiceId[sizeChoice.id] ?? 479 : 479;
    lineItems.push({
      id: 'base-size',
      label: `Base Model: ${sizeChoice?.label ?? 'Standard'}`,
      category: 'base',
      unitAmount: unitBasePrice,
      quantity: qty,
      totalAmount: unitBasePrice * qty,
    });

    // 2. Single-select variant deltas (Frame, Side Walls, Half Walls)
    let unitVariantAddons = 0;
    for (const group of product.optionGroups) {
      if (group.id === product.sizeOptionGroupId || group.selectionMode !== 'single') continue;
      const choice = getSelectedChoice(product, config, group.id);
      if (!choice) continue;
      const delta = catalog.deltaByChoiceId[choice.id] ?? 0;
      if (delta !== 0) {
        unitVariantAddons += delta;
        lineItems.push({
          id: `opt-${group.id}`,
          label: `${group.label}: ${choice.shortLabel}`,
          category: 'variant',
          unitAmount: delta,
          quantity: qty,
          totalAmount: delta * qty,
          meta: choice.shopifyVariantKey,
        });
      }
    }

    // 3. Multi-select accessories
    let unitAccessoryAddons = 0;
    for (const group of product.optionGroups) {
      if (group.selectionMode !== 'multi') continue;
      const choices = getSelectedChoicesMulti(product, config, group.id);
      for (const choice of choices) {
        const delta = catalog.deltaByChoiceId[choice.id] ?? 0;
        unitAccessoryAddons += delta;
        lineItems.push({
          id: `acc-${choice.id}`,
          label: choice.shortLabel,
          category: 'accessory',
          unitAmount: delta,
          quantity: qty,
          totalAmount: delta * qty,
          meta: choice.shopifyVariantKey,
        });
      }
    }

    // 4. Dynamic customization pricing derived from actual 2D/3D artwork state
    const customSummary = summarizeCustomizations(product, config);
    const rules = catalog.customizationRules;
    let unitCustomizationAddons = 0;

    const billableSections = Math.max(
      0,
      customSummary.customizedSectionCount - rules.includedCustomizedSections
    );
    if (billableSections > 0) {
      const fee = billableSections * rules.extraSectionFee;
      unitCustomizationAddons += fee;
      lineItems.push({
        id: 'custom-extra-sections',
        label: `Extra Customized Panels (${billableSections} × $${rules.extraSectionFee})`,
        category: 'customization',
        unitAmount: fee,
        quantity: qty,
        totalAmount: fee * qty,
        meta: `${customSummary.customizedSectionCount} customized sections total (${rules.includedCustomizedSections} included)`,
      });
    }

    if (customSummary.uniqueCustomColors > 1) {
      unitCustomizationAddons += rules.multiColorSetupFee;
      lineItems.push({
        id: 'custom-multicolor',
        label: `Multi-Color Dye-Sub Calibration (${customSummary.uniqueCustomColors} colors)`,
        category: 'customization',
        unitAmount: rules.multiColorSetupFee,
        quantity: qty,
        totalAmount: rules.multiColorSetupFee * qty,
      });
    }

    const extraImageCount = Math.max(0, customSummary.imageLayerCount - 1);
    if (extraImageCount > 0) {
      const imgFee = extraImageCount * rules.extraArtworkPlacementFee;
      unitCustomizationAddons += imgFee;
      lineItems.push({
        id: 'custom-extra-art',
        label: `Additional Logo Placements (${extraImageCount} × $${rules.extraArtworkPlacementFee})`,
        category: 'customization',
        unitAmount: imgFee,
        quantity: qty,
        totalAmount: imgFee * qty,
      });
    }

    const unitSubtotal = Math.max(
      0,
      unitBasePrice + unitVariantAddons + unitAccessoryAddons + unitCustomizationAddons
    );

    // 5. Quantity bulk discount tiers
    let bulkDiscountRate = 0;
    if (qty >= 5) bulkDiscountRate = 0.1;
    else if (qty >= 2) bulkDiscountRate = 0.05;

    const unitDiscount = Math.round(unitSubtotal * bulkDiscountRate * 100) / 100;
    const unitFinalPrice = Math.round((unitSubtotal - unitDiscount) * 100) / 100;
    const bulkDiscountAmount = Math.round(unitDiscount * qty * 100) / 100;
    const totalPrice = Math.round(unitFinalPrice * qty * 100) / 100;

    if (bulkDiscountAmount > 0) {
      lineItems.push({
        id: 'bulk-discount',
        label: `Quantity Discount (${Math.round(bulkDiscountRate * 100)}% off for ${qty} units)`,
        category: 'discount',
        unitAmount: -unitDiscount,
        quantity: qty,
        totalAmount: -bulkDiscountAmount,
      });
    }

    return {
      currency: product.defaultCurrency,
      quoteId: `QT-${Date.now().toString(36).toUpperCase()}`,
      generatedAt: new Date().toISOString(),
      unitBasePrice,
      unitVariantAddons,
      unitCustomizationAddons,
      unitAccessoryAddons,
      unitSubtotal,
      bulkDiscountRate,
      bulkDiscountAmount,
      unitFinalPrice,
      quantity: qty,
      totalPrice,
      lineItems,
      source: 'pricing-api-v1',
    };
  }
}

export const pricingService: IPricingService = new MockPricingApiService();
