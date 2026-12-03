import { describe, expect, it } from 'vitest';
import { resolveColorInput } from '../config/palettes';
import { CANOPY_TENT_PRODUCT } from '../config/products/canopyTent';
import {
  buildVariantSku,
  createInitialConfiguration,
  getActiveConstraintConflicts,
  getActiveSections,
} from '../core/configHelpers';
import {
  atlasPxToSectionLocal,
  sectionLocalToAtlasPx,
} from '../engine/canvas2dCoords';
import { MockPricingApiService } from '../services/pricing/PricingService';
import { MockShopifyIntegrationService } from '../services/shopify/ShopifyIntegrationService';

describe('Product Schema & Constraints', () => {
  it('supports all three provided GLB size variants (5x5, 6.5x6.5, 8x8)', () => {
    expect(Object.keys(CANOPY_TENT_PRODUCT.modelVariants)).toEqual(['5x5', '6.5x6.5', '8x8']);
    expect(CANOPY_TENT_PRODUCT.modelVariants['5x5'].glbUrl).toBe('/models/tent-5x5.glb');
    expect(CANOPY_TENT_PRODUCT.modelVariants['6.5x6.5'].glbUrl).toBe('/models/tent-6.5x6.5.glb');
    expect(CANOPY_TENT_PRODUCT.modelVariants['8x8'].glbUrl).toBe('/models/tent-8x8.glb');
  });

  it('activates conditional wall sections dynamically when wall options are chosen', () => {
    const config = createInitialConfiguration(CANOPY_TENT_PRODUCT);
    expect(getActiveSections(CANOPY_TENT_PRODUCT, config)).toHaveLength(8);

    config.selectedOptions.sideWalls = 'walls-3-single';
    const withThreeWalls = getActiveSections(CANOPY_TENT_PRODUCT, config);
    expect(withThreeWalls.map((s) => s.id)).toContain('back_wall');
    expect(withThreeWalls.map((s) => s.id)).toContain('left_wall');
    expect(withThreeWalls.map((s) => s.id)).toContain('right_wall');
  });

  it('enforces constraint conflict between 3 full side walls and half walls', () => {
    const conflicts = getActiveConstraintConflicts(CANOPY_TENT_PRODUCT, {
      size: '6.5x6.5',
      frame: 'frame-standard',
      sideWalls: 'walls-3-single',
      halfWalls: 'half-2-single',
    });
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].constraintId).toBe('no-3-walls-with-half-walls');
  });
});

describe('2D <-> UV Atlas Coordinate Transforms', () => {
  it('round-trips upright coordinates cleanly across 0, 180, +90, and -90 UV islands', () => {
    const zones = CANOPY_TENT_PRODUCT.modelVariants['6.5x6.5'].uvZones;
    const atlasSize = 2048;

    for (const secId of ['front_peak', 'back_peak', 'left_peak', 'right_peak']) {
      const zone = zones[secId];
      const testPt = { lx: 0.34, ly: 0.71 };
      const px = sectionLocalToAtlasPx(testPt.lx, testPt.ly, zone, atlasSize);
      const back = atlasPxToSectionLocal(px.x, px.y, zone, atlasSize);
      expect(back.lx).toBeCloseTo(testPt.lx, 4);
      expect(back.ly).toBeCloseTo(testPt.ly, 4);
    }
  });
});

describe('Pantone & Hex Color Resolver', () => {
  it('resolves Pantone codes and shorthand hex strings accurately', () => {
    expect(resolveColorInput('185 C')).toEqual({ code: undefined, hex: '#E4002B', pantone: 'Pantone 185 C' });
    expect(resolveColorInput('Pantone 2736 C')).toEqual({
      hex: '#1D4ED8',
      pantone: 'Pantone 2736 C',
    });
    expect(resolveColorInput('#abc')).toEqual({ hex: '#AABBCC', pantone: undefined });
    expect(resolveColorInput('not-a-color')).toBeNull();
  });
});

describe('Dynamic Pricing API & Shopify Integration', () => {
  it('calculates base, variant, customization add-ons, and quantity bulk discounts', async () => {
    const api = new MockPricingApiService(0);
    const config = createInitialConfiguration(CANOPY_TENT_PRODUCT, {
      size: '8x8',
      frame: 'frame-led',
      sideWalls: 'walls-1-double',
      accessories: ['acc-sandbags'],
    });

    // Customize 4 sections across 2 colors + 2 image placements
    config.sections.front_peak.backgroundColor = '#1D4ED8';
    config.sections.back_peak.backgroundColor = '#1D4ED8';
    config.sections.left_peak.backgroundColor = '#DC2626';
    config.sections.right_peak.backgroundColor = '#DC2626';
    config.sections.front_peak.layers.push(
      {
        id: 'i1',
        sectionId: 'front_peak',
        type: 'image',
        assetId: 'a1',
        fileName: 'logo1.png',
        src: 'data:image/png;base64,AA',
        naturalWidth: 200,
        naturalHeight: 100,
        x: 0.5,
        y: 0.5,
        width: 0.3,
        height: 0.2,
        rotation: 0,
        opacity: 1,
        zIndex: 1,
      },
      {
        id: 'i2',
        sectionId: 'front_peak',
        type: 'image',
        assetId: 'a2',
        fileName: 'logo2.png',
        src: 'data:image/png;base64,BB',
        naturalWidth: 200,
        naturalHeight: 100,
        x: 0.5,
        y: 0.7,
        width: 0.25,
        height: 0.2,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
      }
    );
    config.quantity = 2; // 5% bulk discount

    const quote = await api.calculateQuote(CANOPY_TENT_PRODUCT, config);
    // Base 8x8 ($549) + LED Frame ($220) + 1 Double Wall ($199) + Sandbags ($49) = $1017
    // Dynamic customization: (4 - 2) * $15 ($30) + MultiColor ($25) + 1 extra image ($12) = $67
    // Unit Subtotal = $1084; 5% discount = $54.20; Unit Final = $1029.80; Total (x2) = $2059.60
    expect(quote.unitBasePrice).toBe(549);
    expect(quote.unitVariantAddons).toBe(419);
    expect(quote.unitAccessoryAddons).toBe(49);
    expect(quote.unitCustomizationAddons).toBe(67);
    expect(quote.bulkDiscountRate).toBe(0.05);
    expect(quote.unitFinalPrice).toBe(1029.8);
    expect(quote.totalPrice).toBe(2059.6);
  });

  it('builds a valid Shopify cart line payload with SKU and PDF attachment key', async () => {
    const api = new MockPricingApiService(0);
    const shopify = new MockShopifyIntegrationService();
    const config = createInitialConfiguration(CANOPY_TENT_PRODUCT);
    const quote = await api.calculateQuote(CANOPY_TENT_PRODUCT, config);

    const payload = shopify.buildCartLinePayload(CANOPY_TENT_PRODUCT, config, quote, {
      documentId: 'PDF-TEST-1',
      fileName: 'T-TEST_Production_Summary.pdf',
      orderAttachmentKey: 'shopify/orders/T-TEST/PDF-TEST-1.pdf',
      generatedAt: '2026-12-03T10:00:00Z',
    });

    expect(payload.sku).toBe(buildVariantSku(CANOPY_TENT_PRODUCT, config));
    expect(payload.unitPrice).toBe(quote.unitFinalPrice);
    expect(payload.properties['Design ID']).toBe(config.designId);
    expect(payload.properties._pdf_order_attachment_key).toBe(
      'shopify/orders/T-TEST/PDF-TEST-1.pdf'
    );
    expect(JSON.parse(payload.properties._config_json).designId).toBe(config.designId);
  });
});
