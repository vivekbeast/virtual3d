# 3D Interactive Canopy Tent Configurator

> **Confidentiality Notice:** Created exclusively for the Technical Assessment evaluation. Assessment instructions, reference links, and 3D `.glb` model assets remain confidential and are not licensed for public redistribution or portfolio use.

An interactive **React + TypeScript + Three.js** 2D/3D product configurator inspired by the [MVP Visuals 10x10 Custom Canopy Tent](https://mvpvisuals.com/products/10x10-custom-canopy-tent) experience and powered by all three provided 3D GLB models (`5'×5'`, `6.5'×6.5'`, `8'×8'`).

- **Repository:** `https://github.com/vivekbeast/virtual3d` (Branch: `major`)
- **Live Demo:** `[Add deployed Vercel / Netlify URL after running npx vercel --prod]`

---

## Key Features Implemented

- **Real-Time 2D ↔ 3D Synchronization**
  - Edit in **Die-Cut Atlas Mode** (unfolded cruciform canopy print template + active walls) or **Focused Section Upright Mode** (zoomed upright editing with center snap guides & safe-zone margins).
  - Switch seamlessly between **2D** (with floating interactive **3D LIVE** picture-in-picture preview), **Split** (side-by-side 2D + 3D), and **3D** (full viewport with camera presets `Orbit | Front | Back | Left | Right | Top` and `Studio | Outdoor | Night` lighting).
  - Raycast click-to-select directly on the **3D tent** or **2D canvas** to jump straight to any peak, valance, or active wall.
- **All 3 Provided GLB Models + Dynamic Hardware & Wall Variants**
  - Loads `public/models/tent-5x5.glb`, `public/models/tent-6.5x6.5.glb`, and `public/models/tent-8x8.glb` dynamically, preserving customer artwork across sizes via normalized section coordinates mapped onto each model's exact UV islands.
  - Supports **Frame Hardware** (`40mm Hex Aluminum Frame`, `Canopy Top Only`, `LED Light-Up Frame`), **Full Side Walls** (1 or 3 walls, single or double-sided print), **Half Walls** (set of 2, single or double-sided print, with mutual-exclusion constraint enforcement), and **Event Accessories** (`Sandbag Weight Kit`, `Roller Bag`, `24h Rush Production`).
- **Independent Section Customization**
  - Customize all 8 canopy panels (`Front/Back/Left/Right Peak & Valance`) and active walls independently, or bulk-apply colors to `All Canopy Parts (8)`, `Valances (All 4 Sides)`, `Peaks (All 4 Sides)`, or `Active Walls`.
  - Includes **Pantone Coated / Hex / Swatch colors**, **15 Google & system fonts**, **JPG/PNG/SVG/WebP image uploads**, drag/resize/rotate/flip/opacity/layer-depth controls, and **40-step Undo/Redo** history.
- **Service-Driven Dynamic Pricing & Shopify Integration**
  - Pricing is fetched asynchronously via `IPricingService` (`src/services/pricing/PricingService.ts`) — zero hardcoded prices in UI components — combining base size pricing, hardware/wall/accessory deltas, dynamic customization fees (extra customized panels, multi-color dye-sub calibration, extra logo placements), and quantity bulk discounts.
  - Produces a Shopify Cart API (`/cart/add.js`) payload containing variant ID, SKU, dynamic unit/total price, line-item properties, serialized `_config_json`, and `_pdf_order_attachment_key`.
- **Production Summary PDF Export**
  - Generates a 2-page **Production Specification PDF** (`jsPDF`) with variant selections, itemized API pricing quote, multi-angle 3D WebGL snapshots (`Hero`, `Front`, `Back`, `Left`), a 2D die-cut artwork proof, section-by-section layer specs, and Shopify order attachment metadata.
- **Iframe Embeddable + Host `postMessage` Bridge**
  - Supports `/?embed=1&size=6.5x6.5&parent_origin=...` with bidirectional `postMessage` events (`CONFIGURATOR_READY`, `CONFIGURATOR_PRICE_UPDATED`, `CONFIGURATOR_SAVE_EXIT`, `CONFIGURATOR_ADD_TO_CART`, `HOST_SET_OPTIONS`, `HOST_LOAD_CONFIG`), plus an in-app **Iframe Demo** host simulator.

---

## Architecture & Directory Structure

```text
src/
├── core/
│   ├── types.ts                         # Product-agnostic schema, configuration, quote & Shopify types
│   └── configHelpers.ts                 # Active section resolution, constraints, SKU & summary helpers
├── config/
│   ├── palettes.ts                      # Pantone Coated lookup + swatches + 15 web fonts
│   └── products/
│       ├── canopyTent.ts                # Declarative Canopy Tent ProductDefinition & exact GLB UV zones
│       └── index.ts                     # Extensible ProductRegistry for onboarding new products
├── engine/
│   ├── sectionRenderer.ts               # Pure Canvas2D upright section renderer (shared by 2D & 3D)
│   ├── uvAtlasCompositor.ts             # 2048x2048 cruciform UV compositor + neutral seam AO overlay
│   ├── canvas2dCoords.ts                # Normalized section <-> rotated UV island coordinate transforms
│   ├── imageCache.ts                    # Asynchronous image loader & Data URL asset helper
│   └── TentSceneEngine.ts               # Three.js engine: GLB cache, RoomEnv IBL, raycasting, snapshots
├── services/
│   ├── pricing/PricingService.ts        # IPricingService + MockPricingApiService
│   ├── shopify/ShopifyIntegrationService.ts # Shopify Cart API payload builder & host bridge
│   ├── pdf/PdfExportService.ts          # 2-page jsPDF production summary generator
│   └── embed/IframeBridge.ts            # URL param parsing & postMessage bridge
├── store/
│   └── useConfiguratorStore.ts          # Zustand store with snapshot-based Undo/Redo & Cart persistence
└── components/
    ├── editor/Canvas2DEditor.tsx        # Interactive 2D Die-Cut & Focused Upright Canvas editor
    ├── viewer/Viewport3D.tsx            # React wrapper over TentSceneEngine + camera/env controls
    ├── sidebar/{ToolRail,ConfigDrawer,VariantsPanel,BackgroundPanel,TextPanel,UploadsPanel}.tsx
    └── modals/{ShopifyCartDrawer,JsonConfigModal,IframeEmbedDemoModal}.tsx
```

---

## Key Technical Decisions

1. **Normalized Section-Local Coordinates (`[0..1]`) + Declarative UV Zones**
   - Binary inspection of the three provided GLBs (`tent-5x5.glb`, `tent-6.5x6.5.glb`, `tent-8x8.glb`) showed that all three pack the 8 outer canopy sections into a cruciform `2048×2048` UV atlas with rotated side/back islands (`0°`, `180°`, `+90°`, `-90°`) and model-specific UV bounding boxes.
   - Instead of storing coordinates coupled to a single model's pixel map, all layers are stored in **upright normalized section space (`x, y, width, height ∈ [0..1]`)**. `uvAtlasCompositor` maps each upright section onto the active GLB's `uvZones` with seam bleed padding and `CanvasTexture.flipY = false` (matching the glTF top-left UV origin). Switching tent sizes seamlessly preserves every logo and text placement.
2. **Neutral Seam AO Extraction from Baked GLB Textures**
   - Each GLB ships with a golden-yellow baked `fabric_Mat_BaseColor` texture. On load, `buildNeutralSeamOverlay` normalizes the midtone luminance to white while retaining stitched crease/seam shadows, composited via `multiply` over dynamic section colors—keeping custom whites crisp while preserving realistic fabric depth.
3. **Single Persistent WebGL Context Across `2D` PiP, `Split`, and `3D` Modes**
   - One `TentSceneEngine` instance transitions seamlessly via CSS layout between the floating `3D LIVE` PiP card in `2D` mode, `Split` view, and full `3D` mode—preventing duplicate GPU memory, model reloads, or texture sync drift.
4. **Product-Agnostic Schema & Service Boundaries**
   - All UI panels, 2D/3D renderers, pricing quotes, Shopify payloads, and PDF exports operate strictly against `ProductDefinition`, `IPricingService`, and `IShopifyIntegrationService` interfaces. New products can be registered in `src/config/products/` and mock services swapped for live REST/GraphQL endpoints without modifying UI or Three.js code.
5. **Performance & Bundle Optimization**
   - Loaded GLTF scenes and neutral seam overlays are cached in memory per model variant, textures and render targets are explicitly disposed on teardown, `vite.config.ts` splits `three`, `jspdf`, and `react` vendor chunks cleanly, and `vercel.json` serves `/models/*` with immutable cache headers plus `Content-Security-Policy: frame-ancestors *`.

---

## Data Schema & Shopify Integration Flow

### Structured Configuration (`ProductConfiguration`)
```json
{
  "schemaVersion": "1.0",
  "designId": "T-JB7LYQVR",
  "productId": "custom-canopy-tent",
  "selectedOptions": {
    "size": "6.5x6.5",
    "frame": "frame-standard",
    "sideWalls": "walls-1-double",
    "halfWalls": "half-none",
    "accessories": ["acc-sandbags"]
  },
  "quantity": 1,
  "sections": {
    "front_peak": {
      "sectionId": "front_peak",
      "backgroundColor": "#1E3A8A",
      "pantoneCode": "Pantone 281 C",
      "layers": [
        { "id": "txt_1", "type": "text", "text": "APEX EVENTS", "x": 0.5, "y": 0.72, "rotation": 0 }
      ]
    }
  }
}
```

### Pricing API → Shopify Cart → Production PDF Pipeline
1. `pricingService.calculateQuote(product, config)` resolves base variant cost, option deltas, dynamic customization add-ons, and bulk discounts into a `PricingQuote`.
2. `buildProductionPdf(product, config, quote, previews)` captures 3D multi-angle snapshots + the 2D die-cut proof and generates a Shopify order attachment key (`shopify/orders/<designId>/<documentId>.pdf`).
3. `shopifyService.addToCart(...)` constructs a Shopify `/cart/add.js` line-item payload with SKU, numeric variant ID, final unit/total price, line-item properties, compact `_config_json`, and `_pdf_order_attachment_key`, and emits `CONFIGURATOR_ADD_TO_CART` via `postMessage` when embedded in an iframe.

---

## Local Development, Tests & Deployment

```bash
npm install
npm run dev        # Start development server
npm run typecheck  # Strict TypeScript check
npm test           # Run Vitest unit tests (src/__tests__/configurator.test.ts)
npm run build      # Typecheck & production bundle into dist/
npm run preview    # Serve production build locally
```

- **Vercel / Netlify / Cloudflare Pages:** Build command `npm run build`, output directory `dist`. [vercel.json](vercel.json) is preconfigured with `Content-Security-Policy: frame-ancestors *` for external storefront `<iframe>` embedding (`/?embed=1&size=6.5x6.5&parent_origin=https://your-store.com`).
