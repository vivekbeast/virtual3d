import { create } from 'zustand';
import { getProductDefinition } from '../config/products';
import {
  createInitialConfiguration,
  generateDesignId,
  getActiveConstraintConflicts,
  getActiveSections,
  resolveTargetSectionIds,
} from '../core/configHelpers';
import type {
  CameraPreset,
  DesignLayer,
  ImageLayer,
  PricingQuote,
  ProductConfiguration,
  ProductDefinition,
  RenderedPreviews,
  ShopifyCartSubmission,
  TextLayer,
  UploadedAsset,
} from '../core/types';

export type ViewportMode = '2d' | 'split' | '3d';
export type Editor2DMode = 'atlas' | 'focus';
export type SidebarToolTab = 'variants' | 'uploads' | 'text' | 'background';
export type EnvironmentPreset = 'studio' | 'daylight' | 'showroom';

const MAX_HISTORY = 40;
const CART_STORAGE_KEY = 'mvp_configurator_shopify_cart_v1';

function loadSavedCart(): ShopifyCartSubmission[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistCart(items: ShopifyCartSubmission[]): void {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors with large base64 previews
  }
}

function cloneConfig(config: ProductConfiguration): ProductConfiguration {
  return JSON.parse(JSON.stringify(config)) as ProductConfiguration;
}

function nextZIndex(layers: DesignLayer[]): number {
  if (layers.length === 0) return 1;
  return Math.max(...layers.map((l) => l.zIndex)) + 1;
}

export interface ConfiguratorStore {
  product: ProductDefinition;
  config: ProductConfiguration;
  past: ProductConfiguration[];
  future: ProductConfiguration[];

  // UI & Workspace State
  viewMode: ViewportMode;
  editor2DMode: Editor2DMode;
  activeTool: SidebarToolTab;
  drawerOpen: boolean;
  activeSectionId: string;
  backgroundTargetId: string;
  selectedLayerId: string | null;
  cameraPreset: CameraPreset;
  cameraTriggerNonce: number;
  autoOrbit: boolean;
  showUvDebug: boolean;
  showSnapGuides: boolean;
  environmentPreset: EnvironmentPreset;
  zoom2D: number;

  // Pricing & Shopify & Modals
  pricingQuote: PricingQuote | null;
  pricingLoading: boolean;
  pricingError: string | null;
  cartItems: ShopifyCartSubmission[];
  cartDrawerOpen: boolean;
  embedModalOpen: boolean;
  jsonModalOpen: boolean;
  lastSavedProof: { designId: string; savedAt: string; previews: RenderedPreviews } | null;

  // Actions
  setProduct: (productId: string, optionOverrides?: Partial<Record<string, string | string[]>>) => void;
  loadConfiguration: (config: ProductConfiguration) => void;
  resetConfiguration: () => void;

  setViewMode: (mode: ViewportMode) => void;
  setEditor2DMode: (mode: Editor2DMode) => void;
  setActiveTool: (tool: SidebarToolTab) => void;
  setDrawerOpen: (open: boolean) => void;
  setActiveSectionId: (sectionId: string, syncCamera?: boolean) => void;
  setBackgroundTargetId: (targetId: string) => void;
  selectLayer: (layerId: string | null, sectionId?: string) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setAutoOrbit: (orbit: boolean) => void;
  toggleUvDebug: () => void;
  toggleSnapGuides: () => void;
  setEnvironmentPreset: (env: EnvironmentPreset) => void;
  setZoom2D: (zoom: number) => void;

  // Option & Variant mutations
  setSingleOption: (groupId: string, choiceId: string) => { ok: boolean; error?: string };
  toggleMultiOption: (groupId: string, choiceId: string) => void;
  setQuantity: (qty: number) => void;
  setDesignNotes: (notes: string) => void;

  // Background color mutations
  setTargetBackgroundColor: (targetId: string, hex: string, pantoneCode?: string) => void;

  // Layer mutations
  addTextLayer: (sectionId?: string, initialText?: string) => TextLayer;
  registerUploadedAsset: (asset: UploadedAsset) => void;
  addImageLayer: (asset: UploadedAsset, sectionId?: string) => ImageLayer;
  updateLayer: (
    sectionId: string,
    layerId: string,
    patch: Partial<DesignLayer>,
    recordHistory?: boolean
  ) => void;
  commitLayerSnapshot: (beforeSnapshot: ProductConfiguration) => void;
  bringLayerToFront: (sectionId: string, layerId: string) => void;
  sendLayerToBack: (sectionId: string, layerId: string) => void;
  duplicateLayer: (sectionId: string, layerId: string) => void;
  deleteLayer: (sectionId: string, layerId: string) => void;
  loadSampleBranding: () => void;

  // History
  undo: () => void;
  redo: () => void;

  // Pricing & Cart & Modals
  setPricingState: (state: { quote?: PricingQuote | null; loading?: boolean; error?: string | null }) => void;
  addCartSubmission: (submission: ShopifyCartSubmission) => void;
  removeCartItem: (cartItemId: string) => void;
  clearCart: () => void;
  setCartDrawerOpen: (open: boolean) => void;
  setEmbedModalOpen: (open: boolean) => void;
  setJsonModalOpen: (open: boolean) => void;
  setLastSavedProof: (proof: { designId: string; savedAt: string; previews: RenderedPreviews } | null) => void;
}

const defaultProduct = getProductDefinition('custom-canopy-tent');
const initialConfig = createInitialConfiguration(defaultProduct);

const initialViewport: ViewportMode =
  typeof window !== 'undefined' && window.innerWidth >= 1120 ? 'split' : '2d';

export const useConfiguratorStore = create<ConfiguratorStore>((set, get) => {
  const pushHistory = (prev: ProductConfiguration, next: ProductConfiguration) => {
    const past = [...get().past, cloneConfig(prev)].slice(-MAX_HISTORY);
    set({ config: next, past, future: [] });
  };

  return {
    product: defaultProduct,
    config: initialConfig,
    past: [],
    future: [],

    viewMode: initialViewport,
    editor2DMode: 'atlas',
    activeTool: 'variants',
    drawerOpen: true,
    activeSectionId: 'front_peak',
    backgroundTargetId: 'all_parts',
    selectedLayerId: null,
    cameraPreset: 'hero',
    cameraTriggerNonce: 0,
    autoOrbit: false,
    showUvDebug: false,
    showSnapGuides: true,
    environmentPreset: 'studio',
    zoom2D: 1,

    pricingQuote: null,
    pricingLoading: true,
    pricingError: null,
    cartItems: loadSavedCart(),
    cartDrawerOpen: false,
    embedModalOpen: false,
    jsonModalOpen: false,
    lastSavedProof: null,

    setProduct: (productId, optionOverrides) => {
      const product = getProductDefinition(productId);
      const config = createInitialConfiguration(product, optionOverrides);
      const firstSection = getActiveSections(product, config)[0]?.id ?? '';
      set({
        product,
        config,
        past: [],
        future: [],
        activeSectionId: firstSection,
        backgroundTargetId: product.sectionGroups[0]?.id ?? firstSection,
        selectedLayerId: null,
      });
    },

    loadConfiguration: (incoming) => {
      const product = getProductDefinition(incoming.productId);
      const merged = createInitialConfiguration(product, incoming.selectedOptions);
      merged.designId = incoming.designId || generateDesignId();
      merged.quantity = Math.max(1, incoming.quantity || 1);
      merged.designNotes = incoming.designNotes || '';
      merged.uploadedAssets = incoming.uploadedAssets || [];
      for (const [secId, secState] of Object.entries(incoming.sections || {})) {
        if (merged.sections[secId]) {
          merged.sections[secId] = secState;
        }
      }
      set({
        product,
        config: merged,
        past: [],
        future: [],
        selectedLayerId: null,
      });
    },

    resetConfiguration: () => {
      const { product, config } = get();
      const fresh = createInitialConfiguration(product);
      pushHistory(config, fresh);
      set({ selectedLayerId: null });
    },

    setViewMode: (mode) => set({ viewMode: mode }),
    setEditor2DMode: (mode) => set({ editor2DMode: mode }),
    setActiveTool: (tool) => set({ activeTool: tool, drawerOpen: true }),
    setDrawerOpen: (open) => set({ drawerOpen: open }),

    setActiveSectionId: (sectionId, syncCamera = false) => {
      const { product, config } = get();
      const activeIds = new Set(getActiveSections(product, config).map((s) => s.id));
      if (!activeIds.has(sectionId)) return;
      const sec = product.sections.find((s) => s.id === sectionId);
      set((state) => ({
        activeSectionId: sectionId,
        backgroundTargetId: sectionId,
        selectedLayerId:
          state.selectedLayerId &&
          state.config.sections[sectionId]?.layers.some((l) => l.id === state.selectedLayerId)
            ? state.selectedLayerId
            : null,
        ...(syncCamera && sec
          ? {
              cameraPreset: sec.cameraPreset,
              autoOrbit: false,
              cameraTriggerNonce: state.cameraTriggerNonce + 1,
            }
          : {}),
      }));
    },

    setBackgroundTargetId: (targetId) => set({ backgroundTargetId: targetId }),

    selectLayer: (layerId, sectionId) => {
      set((state) => {
        const nextSection = sectionId ?? state.activeSectionId;
        const layer = state.config.sections[nextSection]?.layers.find((l) => l.id === layerId);
        return {
          activeSectionId: nextSection,
          selectedLayerId: layerId,
          activeTool: layer ? (layer.type === 'text' ? 'text' : 'uploads') : state.activeTool,
        };
      });
    },

    setCameraPreset: (preset) =>
      set((state) => ({
        cameraPreset: preset,
        autoOrbit: preset === 'orbit',
        cameraTriggerNonce: state.cameraTriggerNonce + 1,
      })),

    setAutoOrbit: (orbit) =>
      set({
        autoOrbit: orbit,
        cameraPreset: orbit ? 'orbit' : get().cameraPreset,
      }),

    toggleUvDebug: () => set((state) => ({ showUvDebug: !state.showUvDebug })),
    toggleSnapGuides: () => set((state) => ({ showSnapGuides: !state.showSnapGuides })),
    setEnvironmentPreset: (env) => set({ environmentPreset: env }),
    setZoom2D: (zoom) => set({ zoom2D: Math.min(2.5, Math.max(0.5, zoom)) }),

    setSingleOption: (groupId, choiceId) => {
      const { product, config } = get();
      const nextSelected = { ...config.selectedOptions, [groupId]: choiceId };
      const conflicts = getActiveConstraintConflicts(product, nextSelected);
      if (conflicts.length > 0) {
        return { ok: false, error: conflicts[0].message };
      }
      const next = cloneConfig(config);
      next.selectedOptions = nextSelected;
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);

      // Ensure activeSectionId remains active if walls were removed
      const activeIds = new Set(getActiveSections(product, next).map((s) => s.id));
      if (!activeIds.has(get().activeSectionId)) {
        set({ activeSectionId: 'front_peak', selectedLayerId: null });
      }
      return { ok: true };
    },

    toggleMultiOption: (groupId, choiceId) => {
      const { config } = get();
      const current = Array.isArray(config.selectedOptions[groupId])
        ? [...(config.selectedOptions[groupId] as string[])]
        : [];
      const exists = current.includes(choiceId);
      const nextArr = exists ? current.filter((id) => id !== choiceId) : [...current, choiceId];
      const next = cloneConfig(config);
      next.selectedOptions[groupId] = nextArr;
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);
    },

    setQuantity: (qty) => {
      const safeQty = Math.max(1, Math.min(500, Math.floor(qty) || 1));
      const { config } = get();
      if (config.quantity === safeQty) return;
      const next = cloneConfig(config);
      next.quantity = safeQty;
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);
    },

    setDesignNotes: (notes) => {
      const { config } = get();
      const next = cloneConfig(config);
      next.designNotes = notes;
      next.updatedAt = new Date().toISOString();
      set({ config: next });
    },

    setTargetBackgroundColor: (targetId, hex, pantoneCode) => {
      const { product, config } = get();
      const targets = resolveTargetSectionIds(product, config, targetId);
      if (targets.length === 0) return;
      const next = cloneConfig(config);
      for (const secId of targets) {
        if (next.sections[secId]) {
          next.sections[secId].backgroundColor = hex.toUpperCase();
          next.sections[secId].pantoneCode = pantoneCode;
        }
      }
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);
    },

    addTextLayer: (sectionIdOverride, initialText = 'YOUR BRAND') => {
      const { product, config, activeSectionId } = get();
      const targetSecId = sectionIdOverride ?? activeSectionId;
      const secDef = product.sections.find((s) => s.id === targetSecId);
      const secState = config.sections[targetSecId];
      const isPeak = secDef?.category === 'peak';
      const isDarkBg =
        secState?.backgroundColor &&
        parseInt(secState.backgroundColor.slice(1, 3), 16) * 0.299 +
          parseInt(secState.backgroundColor.slice(3, 5), 16) * 0.587 +
          parseInt(secState.backgroundColor.slice(5, 7), 16) * 0.114 <
          125;

      const layer: TextLayer = {
        id: `txt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        sectionId: targetSecId,
        type: 'text',
        text: initialText,
        fontFamily: 'Montserrat, sans-serif',
        fontSize: isPeak ? 42 : 52,
        color: isDarkBg ? '#FFFFFF' : '#18181B',
        bold: true,
        italic: false,
        align: 'center',
        x: 0.5,
        y: isPeak ? 0.68 : 0.5,
        width: isPeak ? 0.44 : 0.65,
        height: isPeak ? 0.22 : 0.54,
        rotation: 0,
        opacity: 1,
        zIndex: nextZIndex(secState?.layers ?? []),
      };

      const next = cloneConfig(config);
      next.sections[targetSecId].layers.push(layer);
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);
      set({ activeSectionId: targetSecId, selectedLayerId: layer.id, activeTool: 'text' });
      return layer;
    },

    registerUploadedAsset: (asset) => {
      const { config } = get();
      const next = cloneConfig(config);
      next.uploadedAssets = [asset, ...next.uploadedAssets];
      set({ config: next });
    },

    addImageLayer: (asset, sectionIdOverride) => {
      const { product, config, activeSectionId } = get();
      const targetSecId = sectionIdOverride ?? activeSectionId;
      const secDef = product.sections.find((s) => s.id === targetSecId);
      const secState = config.sections[targetSecId];
      const isPeak = secDef?.category === 'peak';
      const secAspect = secDef?.aspectRatio ?? 1.5;
      const imgAspect = asset.naturalWidth / Math.max(1, asset.naturalHeight);

      // Fit cleanly inside the section safe area while preserving aspect ratio
      let wNorm = isPeak ? 0.3 : 0.28;
      let hNorm = (wNorm * secAspect) / imgAspect;
      const maxH = isPeak ? 0.34 : 0.72;
      if (hNorm > maxH) {
        hNorm = maxH;
        wNorm = (hNorm * imgAspect) / secAspect;
      }

      const layer: ImageLayer = {
        id: `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        sectionId: targetSecId,
        type: 'image',
        assetId: asset.id,
        fileName: asset.fileName,
        src: asset.src,
        naturalWidth: asset.naturalWidth,
        naturalHeight: asset.naturalHeight,
        x: 0.5,
        y: isPeak ? 0.46 : 0.5,
        width: Math.max(0.08, Math.min(0.9, wNorm)),
        height: Math.max(0.08, Math.min(0.9, hNorm)),
        rotation: 0,
        opacity: 1,
        zIndex: nextZIndex(secState?.layers ?? []),
      };

      const next = cloneConfig(config);
      next.sections[targetSecId].layers.push(layer);
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);
      set({ activeSectionId: targetSecId, selectedLayerId: layer.id, activeTool: 'uploads' });
      return layer;
    },

    updateLayer: (sectionId, layerId, patch, recordHistory = true) => {
      const { config } = get();
      const next = cloneConfig(config);
      const sec = next.sections[sectionId];
      if (!sec) return;
      const idx = sec.layers.findIndex((l) => l.id === layerId);
      if (idx === -1) return;
      sec.layers[idx] = { ...sec.layers[idx], ...patch } as DesignLayer;
      next.updatedAt = new Date().toISOString();
      if (recordHistory) {
        pushHistory(config, next);
      } else {
        set({ config: next });
      }
    },

    commitLayerSnapshot: (beforeSnapshot) => {
      const current = get().config;
      if (JSON.stringify(beforeSnapshot.sections) === JSON.stringify(current.sections)) return;
      const past = [...get().past, cloneConfig(beforeSnapshot)].slice(-MAX_HISTORY);
      set({ past, future: [] });
    },

    bringLayerToFront: (sectionId, layerId) => {
      const { config } = get();
      const sec = config.sections[sectionId];
      if (!sec) return;
      const next = cloneConfig(config);
      const target = next.sections[sectionId].layers.find((l) => l.id === layerId);
      if (!target) return;
      target.zIndex = nextZIndex(next.sections[sectionId].layers);
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);
    },

    sendLayerToBack: (sectionId, layerId) => {
      const { config } = get();
      const sec = config.sections[sectionId];
      if (!sec) return;
      const next = cloneConfig(config);
      const minZ = Math.min(...next.sections[sectionId].layers.map((l) => l.zIndex));
      const target = next.sections[sectionId].layers.find((l) => l.id === layerId);
      if (!target) return;
      target.zIndex = minZ - 1;
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);
    },

    duplicateLayer: (sectionId, layerId) => {
      const { config } = get();
      const sec = config.sections[sectionId];
      const orig = sec?.layers.find((l) => l.id === layerId);
      if (!orig) return;
      const next = cloneConfig(config);
      const copy: DesignLayer = {
        ...JSON.parse(JSON.stringify(orig)),
        id: `${orig.type}_${Date.now().toString(36)}`,
        x: Math.min(0.88, orig.x + 0.05),
        y: Math.min(0.88, orig.y + 0.05),
        zIndex: nextZIndex(next.sections[sectionId].layers),
      };
      next.sections[sectionId].layers.push(copy);
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);
      set({ selectedLayerId: copy.id });
    },

    deleteLayer: (sectionId, layerId) => {
      const { config } = get();
      const next = cloneConfig(config);
      const sec = next.sections[sectionId];
      if (!sec) return;
      sec.layers = sec.layers.filter((l) => l.id !== layerId);
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);
      set((state) => ({
        selectedLayerId: state.selectedLayerId === layerId ? null : state.selectedLayerId,
      }));
    },

    loadSampleBranding: () => {
      const { config } = get();
      const next = cloneConfig(config);
      // Paint royal blue canopy with crisp gold valances and sample text across peaks & valances
      const peaks = ['front_peak', 'back_peak', 'left_peak', 'right_peak'];
      const valances = ['front_valance', 'back_valance', 'left_valance', 'right_valance'];

      for (const p of peaks) {
        next.sections[p] = {
          sectionId: p,
          backgroundColor: '#1E3A8A',
          pantoneCode: 'Pantone 281 C',
          layers: [
            {
              id: `sample_txt_${p}`,
              sectionId: p,
              type: 'text',
              text: 'APEX EVENTS',
              fontFamily: '"Bebas Neue", sans-serif',
              fontSize: 54,
              color: '#FFFFFF',
              bold: true,
              italic: false,
              align: 'center',
              x: 0.5,
              y: 0.72,
              width: 0.48,
              height: 0.2,
              rotation: 0,
              opacity: 1,
              zIndex: 1,
            },
          ],
        };
      }
      for (const v of valances) {
        next.sections[v] = {
          sectionId: v,
          backgroundColor: '#F1B241',
          pantoneCode: 'Pantone 143 C',
          layers: [
            {
              id: `sample_val_${v}`,
              sectionId: v,
              type: 'text',
              text: 'CUSTOM DYE-SUBLIMATION · BOOTH 24',
              fontFamily: 'Montserrat, sans-serif',
              fontSize: 38,
              color: '#111827',
              bold: true,
              italic: false,
              align: 'center',
              x: 0.5,
              y: 0.5,
              width: 0.76,
              height: 0.55,
              rotation: 0,
              opacity: 1,
              zIndex: 1,
            },
          ],
        };
      }
      next.updatedAt = new Date().toISOString();
      pushHistory(config, next);
      set({ activeSectionId: 'front_peak', selectedLayerId: 'sample_txt_front_peak' });
    },

    undo: () => {
      const { past, config, future } = get();
      if (past.length === 0) return;
      const previous = past[past.length - 1];
      set({
        config: previous,
        past: past.slice(0, -1),
        future: [cloneConfig(config), ...future].slice(0, MAX_HISTORY),
        selectedLayerId: null,
      });
    },

    redo: () => {
      const { future, config, past } = get();
      if (future.length === 0) return;
      const next = future[0];
      set({
        config: next,
        past: [...past, cloneConfig(config)].slice(-MAX_HISTORY),
        future: future.slice(1),
        selectedLayerId: null,
      });
    },

    setPricingState: ({ quote, loading, error }) =>
      set((state) => ({
        pricingQuote: quote !== undefined ? quote : state.pricingQuote,
        pricingLoading: loading !== undefined ? loading : state.pricingLoading,
        pricingError: error !== undefined ? error : state.pricingError,
      })),

    addCartSubmission: (submission) =>
      set((state) => {
        const nextCart = [submission, ...state.cartItems];
        persistCart(nextCart);
        return { cartItems: nextCart, cartDrawerOpen: true };
      }),

    removeCartItem: (cartItemId) =>
      set((state) => {
        const nextCart = state.cartItems.filter((c) => c.cartItemId !== cartItemId);
        persistCart(nextCart);
        return { cartItems: nextCart };
      }),

    clearCart: () => {
      persistCart([]);
      set({ cartItems: [] });
    },

    setCartDrawerOpen: (open) => set({ cartDrawerOpen: open }),
    setEmbedModalOpen: (open) => set({ embedModalOpen: open }),
    setJsonModalOpen: (open) => set({ jsonModalOpen: open }),
    setLastSavedProof: (proof) => set({ lastSavedProof: proof }),
  };
});
