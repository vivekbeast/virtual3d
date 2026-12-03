# 3D Interactive Canopy Tent Configurator

An interactive **React + TypeScript + Three.js** 2D/3D product configurator inspired by the MVP Visuals 10x10 Custom Canopy Tent experience and powered by all three provided 3D GLB models (`5'×5'`, `6.5'×6.5'`, `8'×8'`).

---

## Key Features Implemented

- **Real-Time 2D ↔ 3D Synchronization**
  - Edit in **Die-Cut Atlas Mode** (unfolded cruciform canopy print template + active walls) or **Focused Section Upright Mode** (zoomed upright editing with center snap guides & safe-zone margins).
  - View in **2D** (with interactive floating 3D live PiP), **Split** (side-by-side 2D + 3D), or **3D** (full viewport with camera presets `Orbit | Front | Back | Left | Right | Top` and studio/daylight/night environments).
  - Click any section directly on the **3D model** (raycasted UV + wall selection) or in the **2D canvas** to jump straight to that panel.
- **All 3 Provided GLB Models + Dynamic Variants**
  - Switches live between `tent-5x5.glb`, `tent-6.5x6.5.glb`, and `tent-8x8.glb`, preserving customer artwork across sizes via normalized section coordinates mapped onto each model's exact UV islands.
  - Supports **Frame Hardware** (`40mm Aluminum Frame`, `Canopy Only`, `LED Light-Up Frame`), **Full Side Walls** (1 or 3 walls, single or double-sided), **Half Walls** (set of 2, single or double-sided, with option constraint enforcement), and **Event Accessories**.
- **Independent Section Customization**
  - Customize all 8 canopy panels (`Front/Back/Left/Right Peak & Valance`) and active walls independently, or bulk-apply to `All Canopy Parts`, `All Valances`, `All Peaks`, or `Active Walls`.
  - Supports **Pantone / Hex / Swatch colors**, **15 Google & system fonts**, **JPG/PNG/SVG/WebP image uploads**, drag/resize/rotate/flip/opacity/layer-depth controls, and **40-step Undo/Redo** history.
- **Service-Driven Dynamic Pricing & Shopify Integration**
  - Pricing is fetched asynchronously via `IPricingService` (`src/services/pricing/PricingService.ts`) — zero hardcoded prices in UI components — combining base variant price, option deltas, dynamic customization fees (extra customized sections, multi-color setup, extra logo placements), accessories, and quantity bulk discounts.
  - Generates a Shopify Cart API (`/cart/add.js`) compatible payload with variant ID, SKU, dynamic unit/total price, serialized configuration JSON, and PDF attachment metadata.
- **Production Summary PDF Export**
  - Exports a 2-page **Production Specification PDF** (`jsPDF`) containing order & variant metadata, itemized API pricing breakdown, multi-angle 3D snapshots captured directly from WebGL, a 2D die-cut print proof, section-by-section artwork specifications, and a Shopify order attachment reference.
- **Iframe Embeddable + Host `postMessage` Bridge**
  - Supports `/?embed=1&size=6.5x6.5&parent_origin=...` with bidirectional `postMessage` events (`CONFIGURATOR_READY`, `CONFIGURATOR_PRICE_UPDATED`, `CONFIGURATOR_SAVE_EXIT`, `CONFIGURATOR_ADD_TO_CART`, `HOST_SET_OPTIONS`), plus an in-app **Iframe Demo** simulator.

---

## Architecture & Key Technical Decisions

```text
src/
├── core/
│   ├── types.ts                 # Product-agnostic schema, configuration, quote & Shopify types
│   └── configHelpers.ts         # Active section resolution, constraints, SKU & summary helpers
├── config/
│   ├── palettes.ts              # Pantone Coated lookup + swatches + 15 web fonts
│   └── products/
│       ├── canopyTent.ts        # Declarative Canopy Tent ProductDefinition & exact GLB UV zones
│       └── index.ts             # Extensible ProductRegistry for adding new products
├── engine/
│   ├── sectionRenderer.ts       # Pure Canvas2D upright section renderer (shared by 2D & 3D)
│   ├── uvAtlasCompositor.ts     # 2048x2048 cruciform UV compositor + neutral seam AO overlay
│   ├── canvas2dCoords.ts        # Normalized section <-> rotated UV island coordinate transforms
│   ├── imageCache.ts            # Asynchronous asset loader & cache
│   └── TentSceneEngine.ts       # Three.js engine: GLB cache, RoomEnv IBL, raycasting, snapshots
├── services/
│   ├── pricing/PricingService.ts        # IPricingService + MockPricingApiService
│   ├── shopify/ShopifyIntegrationService.ts # Shopify Cart API payload builder & host bridge
│   ├── pdf/PdfExportService.ts          # 2-page jsPDF production summary generator
│   └── embed/IframeBridge.ts            # URL param parsing & postMessage bridge
├── store/
│   └── useConfiguratorStore.ts  # Zustand store with snapshot-based Undo/Redo & Cart persistence
└── components/
    ├── editor/Canvas2DEditor.tsx
    ├── viewer/Viewport3D.tsx
    ├── sidebar/{ToolRail,ConfigDrawer,VariantsPanel,BackgroundPanel,TextPanel,UploadsPanel}.tsx
    └── modals/{ShopifyCartDrawer,JsonConfigModal,IframeEmbedDemoModal}.tsx
```

### Key Technical Decisions

1. **Normalized Section-Local Coordinates (`[0..1]`) + Declarative UV Zones**
   - Inspecting the three provided GLBs revealed that `Tent_5_5.glb`, `Tent 6.5_6.5.glb`, and `Tent_8_8.glb` each map the 8 outer canopy panels onto a cruciform 2048×2048 UV atlas with rotated side/back islands (`0°`, `180°`, `+90°`, `-90°`) and slightly different UV bounding boxes per model.
   - Instead of storing raw pixel coordinates tied to a single GLB, layers are stored in **upright normalized section coordinates (`x, y, width, height ∈ [0..1]`)**. A pure `uvAtlasCompositor` maps each section into the active GLB's `uvZones` with outward seam bleed and `CanvasTexture.flipY = false` (matching glTF top-left UV origin). Switching tent sizes seamlessly preserves all artwork.
2. **Neutral Seam AO Extraction from Baked GLB Textures**
   - Each GLB ships with a golden-yellow baked `fabric_Mat_BaseColor` texture. On load, `buildNeutralSeamOverlay` normalizes the fabric midtone to white while preserving stitched crease/seam shadows, composited with `multiply` over dynamic colors—keeping Pantone White crisp white while retaining fabric depth.
3. **Single Persistent WebGL Context Across `2D` PiP, `Split`, and `3D` Modes**
   - Rather than creating multiple WebGL renderers, one `TentSceneEngine` instance transitions seamlessly via CSS layout between the floating `2D` PiP card, `Split` view, and full `3D` viewport—eliminating duplicate GLB memory and texture sync drift.
4. **Product-Agnostic Schema & Service Boundaries**
   - All UI panels, renderers, pricing, Shopify payloads, and PDF generators read declaratively from `ProductDefinition` and `IPricingService`/`IShopifyIntegrationService` interfaces, making it straightforward to onboard additional products (banners, flags, table covers) or swap mock APIs for live backend endpoints.

---

## Local Development & Verification

```bash
npm install
npm run dev        # Start development server
npm test           # Run Vitest unit tests
npm run build      # Typecheck & production bundle
```

## Deployment & Iframe Embedding

- Ready for one-command deployment on **Vercel** (`npx vercel --prod`), **Netlify**, or **Cloudflare Pages** (build command: `npm run build`, output directory: `dist`).
- [vercel.json](vercel.json) configures `Content-Security-Policy: frame-ancestors *` so any external Shopify storefront can embed the configurator via `<iframe>` (`/?embed=1&size=6.5x6.5&parent_origin=https://your-store.com`).

