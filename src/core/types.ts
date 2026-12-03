export type CameraPreset = 'orbit' | 'front' | 'back' | 'left' | 'right' | 'top' | 'hero';

export type LayerType = 'text' | 'image';

export interface BaseLayer {
  id: string;
  sectionId: string;
  type: LayerType;
  /** Normalized center X within the section's upright bounding box [0..1] */
  x: number;
  /** Normalized center Y within the section's upright bounding box [0..1] */
  y: number;
  /** Normalized width as fraction of section width [0.02..1.5] */
  width: number;
  /** Normalized height as fraction of section height [0.02..1.5] */
  height: number;
  /** Degrees clockwise in upright section space */
  rotation: number;
  opacity: number;
  zIndex: number;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  assetId: string;
  fileName: string;
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  flipX?: boolean;
  flipY?: boolean;
}

export type DesignLayer = TextLayer | ImageLayer;

export interface UploadedAsset {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  uploadedAt: string;
}

export interface SectionDesignState {
  sectionId: string;
  backgroundColor: string;
  pantoneCode?: string;
  layers: DesignLayer[];
}

export interface UVZone {
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  /** Rotation needed to turn upright section coords into UV island coords (deg CW in canvas space) */
  rotationDeg: 0 | 90 | -90 | 180;
  shape: 'triangle' | 'rect';
}

export interface WallGeometrySpec {
  id: string;
  side: 'back' | 'left' | 'right';
  kind: 'full' | 'half';
}

export interface ModelVariantConfig {
  id: string;
  label: string;
  shortLabel: string;
  glbUrl: string;
  physicalDimensions: {
    widthFt: number;
    depthFt: number;
    widthM: number;
    depthM: number;
    peakHeightM: number;
    valanceBottomY: number;
    valanceTopY: number;
    legExtent: number;
  };
  meshMapping: {
    fabricMaterialName: string;
    innerFabricMaterialName: string;
    frameNodeNames: string[];
    frameMaterialName: string;
  };
  uvZones: Record<string, UVZone>;
}

export interface OptionChoice {
  id: string;
  label: string;
  shortLabel: string;
  description?: string;
  badge?: string;
  shopifyVariantKey: string;
  activatesSections?: string[];
  doubleSided?: boolean;
  frameMode?: 'standard' | 'none' | 'led';
}

export interface OptionGroup {
  id: string;
  label: string;
  selectionMode: 'single' | 'multi';
  required: boolean;
  defaultChoiceId?: string;
  choices: OptionChoice[];
}

export interface OptionConstraint {
  id: string;
  when: { groupId: string; choiceIds: string[] };
  conflictsWith: { groupId: string; choiceIds: string[] };
  message: string;
}

export interface SectionDefinition {
  id: string;
  label: string;
  shortLabel: string;
  category: 'peak' | 'valance' | 'wall' | 'half_wall';
  shape: 'triangle' | 'rect';
  /** Upright width / height ratio for accurate physical proportions in focused 2D editing */
  aspectRatio: number;
  alwaysActive: boolean;
  surfaceTarget: 'atlas' | 'procedural_wall';
  wallSpec?: WallGeometrySpec;
  cameraPreset: CameraPreset;
  defaultColor: string;
  defaultPantone?: string;
}

export interface SectionGroupDefinition {
  id: string;
  label: string;
  sectionIds: string[] | 'ACTIVE_WALLS';
}

export interface SwatchColor {
  id: string;
  name: string;
  hex: string;
  pantone?: string;
}

export interface FontOption {
  id: string;
  label: string;
  family: string;
  category: string;
}

export interface ProductDefinition {
  id: string;
  name: string;
  subtitle: string;
  skuPrefix: string;
  defaultCurrency: string;
  sizeOptionGroupId: string;
  modelVariants: Record<string, ModelVariantConfig>;
  optionGroups: OptionGroup[];
  constraints: OptionConstraint[];
  sections: SectionDefinition[];
  sectionGroups: SectionGroupDefinition[];
  swatches: SwatchColor[];
  fonts: FontOption[];
  badges: string[];
}

export interface ProductConfiguration {
  schemaVersion: '1.0';
  designId: string;
  productId: string;
  updatedAt: string;
  selectedOptions: Record<string, string | string[]>;
  quantity: number;
  designNotes: string;
  sections: Record<string, SectionDesignState>;
  uploadedAssets: UploadedAsset[];
}

export interface PriceLineItem {
  id: string;
  label: string;
  category: 'base' | 'variant' | 'customization' | 'accessory' | 'discount';
  unitAmount: number;
  quantity: number;
  totalAmount: number;
  meta?: string;
}

export interface PricingQuote {
  currency: string;
  quoteId: string;
  generatedAt: string;
  unitBasePrice: number;
  unitVariantAddons: number;
  unitCustomizationAddons: number;
  unitAccessoryAddons: number;
  unitSubtotal: number;
  bulkDiscountRate: number;
  bulkDiscountAmount: number;
  unitFinalPrice: number;
  quantity: number;
  totalPrice: number;
  lineItems: PriceLineItem[];
  source: 'pricing-api-v1';
}

export interface RenderedPreviews {
  dieCut2DDataUrl?: string;
  views3D: Partial<Record<'hero' | 'front' | 'back' | 'left' | 'right', string>>;
}

export interface ShopifyCartLinePayload {
  id: number | string;
  sku: string;
  title: string;
  variantTitle: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  currency: string;
  properties: Record<string, string>;
}

export interface ShopifyCartSubmission {
  cartItemId: string;
  addedAt: string;
  endpoint: '/cart/add.js';
  payload: ShopifyCartLinePayload;
  configurationSnapshot: ProductConfiguration;
  pricingQuote: PricingQuote;
  pdfSummaryMetadata: {
    documentId: string;
    fileName: string;
    orderAttachmentKey: string;
    generatedAt: string;
  };
  previews: RenderedPreviews;
}
