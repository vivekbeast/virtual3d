import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getActiveModelVariant, getActiveSections, getSelectedChoice } from '../core/configHelpers';
import type {
  CameraPreset,
  ModelVariantConfig,
  ProductConfiguration,
  ProductDefinition,
  RenderedPreviews,
  SectionDefinition,
} from '../core/types';
import type { EnvironmentPreset } from '../store/useConfiguratorStore';
import {
  ATLAS_SIZE,
  WALL_TEX_HEIGHT,
  WALL_TEX_WIDTH,
  buildNeutralSeamOverlay,
  renderCanopyAtlas,
  renderWallTexture,
} from './uvAtlasCompositor';
import { atlasPxToSectionLocal, isPointInZoneLocal } from './canvas2dCoords';

interface CachedModel {
  gltf: GLTF;
  seamOverlay: HTMLCanvasElement | null;
}

export class TentSceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private loader: GLTFLoader;

  private rootGroup: THREE.Group;
  private modelGroup: THREE.Group | null = null;
  private dynamicGroup: THREE.Group;
  private floorMesh: THREE.Mesh;
  private gridHelper: THREE.GridHelper;

  private modelCache = new Map<string, CachedModel>();
  private loadingModelId: string | null = null;
  private currentModelId: string | null = null;

  private atlasCanvas: HTMLCanvasElement;
  private atlasTexture: THREE.CanvasTexture;
  private fabricMaterial: THREE.MeshStandardMaterial | null = null;
  private fabricMesh: THREE.Mesh | null = null;

  private wallCanvases = new Map<string, HTMLCanvasElement>();
  private wallTextures = new Map<string, THREE.CanvasTexture>();
  private wallRayTargets: THREE.Mesh[] = [];

  private rafId = 0;
  private disposed = false;
  private autoOrbit = false;
  private pointerDownPos: { x: number; y: number } | null = null;

  private lastProduct: ProductDefinition | null = null;
  private lastConfig: ProductConfiguration | null = null;
  private lastShowDebug = false;

  private onSectionPicked?: (sectionId: string) => void;
  private onModelLoadingState?: (loading: boolean) => void;

  // Camera smooth interpolation
  private targetCamPos: THREE.Vector3 | null = null;
  private targetControlsTarget: THREE.Vector3 | null = null;

  constructor(
    container: HTMLElement,
    callbacks: {
      onSectionPicked?: (sectionId: string) => void;
      onModelLoadingState?: (loading: boolean) => void;
    } = {}
  ) {
    this.container = container;
    this.onSectionPicked = callbacks.onSectionPicked;
    this.onModelLoadingState = callbacks.onModelLoadingState;

    const width = Math.max(100, container.clientWidth);
    const height = Math.max(100, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true, // Needed for clean synchronous PDF/Save snapshots
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#EEF2F6');

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    this.camera.position.set(2.9, 2.25, 3.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 12;
    this.controls.target.set(0, 1.05, 0);

    // Studio IBL environment
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.65;

    // Studio lighting rig
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdbeafe, 0.55);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.6);
    keyLight.position.set(4.5, 7.5, 5.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    const d = 3.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    fillLight.position.set(-4, 3, -3.5);
    this.scene.add(fillLight);

    // Floor shadow plane & subtle studio grid
    const floorGeo = new THREE.CircleGeometry(9, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.16 });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    this.gridHelper = new THREE.GridHelper(8, 24, 0xcbd5e1, 0xe2e8f0);
    this.gridHelper.position.y = 0.001;
    this.scene.add(this.gridHelper);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);
    this.dynamicGroup = new THREE.Group();
    this.rootGroup.add(this.dynamicGroup);

    // Persistent 2048x2048 dynamic canopy atlas texture
    this.atlasCanvas = document.createElement('canvas');
    this.atlasCanvas.width = ATLAS_SIZE;
    this.atlasCanvas.height = ATLAS_SIZE;
    this.atlasTexture = new THREE.CanvasTexture(this.atlasCanvas);
    this.atlasTexture.flipY = false; // Crucial: matches glTF top-left UV origin
    this.atlasTexture.colorSpace = THREE.SRGBColorSpace;
    this.atlasTexture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.atlasTexture.generateMipmaps = true;

    this.loader = new GLTFLoader();
    this.bindEvents();
    this.animate();
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    this.controls.addEventListener('start', () => {
      // Cancel preset tween immediately if user grabs camera
      this.targetCamPos = null;
      this.targetControlsTarget = null;
    });
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownPos || !this.lastProduct || !this.lastConfig || !this.onSectionPicked) return;
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    this.pointerDownPos = null;
    if (dist > 5) return; // Was an orbit drag, not a click

    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);

    const targets: THREE.Object3D[] = [...this.wallRayTargets];
    if (this.fabricMesh) targets.push(this.fabricMesh);

    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return;

    const hit = hits[0];
    const wallSectionId = hit.object.userData?.sectionId as string | undefined;
    if (wallSectionId) {
      this.onSectionPicked(wallSectionId);
      return;
    }

    if (hit.uv) {
      const modelVariant = getActiveModelVariant(this.lastProduct, this.lastConfig);
      const u = hit.uv.x;
      const v = hit.uv.y;
      for (const [secId, zone] of Object.entries(modelVariant.uvZones)) {
        const { lx, ly } = atlasPxToSectionLocal(u, v, zone, 1);
        if (isPointInZoneLocal(lx, ly, zone.shape, 0.04)) {
          this.onSectionPicked(secId);
          return;
        }
      }
    }
  };

  public resize(width: number, height: number): void {
    if (this.disposed || width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public setEnvironment(env: EnvironmentPreset): void {
    if (env === 'studio') {
      this.scene.background = new THREE.Color('#EEF2F6');
      this.gridHelper.visible = true;
      this.scene.environmentIntensity = 0.65;
    } else if (env === 'daylight') {
      this.scene.background = new THREE.Color('#DCEEFB');
      this.gridHelper.visible = true;
      this.scene.environmentIntensity = 0.85;
    } else {
      this.scene.background = new THREE.Color('#111827');
      this.gridHelper.visible = false;
      this.scene.environmentIntensity = 0.72;
    }
  }

  public setAutoOrbit(enabled: boolean): void {
    this.autoOrbit = enabled;
    this.controls.autoRotate = enabled;
    this.controls.autoRotateSpeed = 1.8;
  }

  public applyCameraPreset(preset: CameraPreset, immediate = false): void {
    if (preset === 'orbit') {
      this.setAutoOrbit(true);
      return;
    }
    this.setAutoOrbit(false);

    const model =
      this.lastProduct && this.lastConfig
        ? getActiveModelVariant(this.lastProduct, this.lastConfig)
        : null;
    const span = model ? model.physicalDimensions.widthM : 1.8;
    const centerY = model ? model.physicalDimensions.peakHeightM * 0.5 : 1.05;
    const dist = span * 2.05;

    const target = new THREE.Vector3(0, centerY, 0);
    const pos = new THREE.Vector3();

    switch (preset) {
      case 'front':
        pos.set(0, centerY + 0.12, dist);
        break;
      case 'back':
        pos.set(0, centerY + 0.12, -dist);
        break;
      case 'left':
        pos.set(-dist, centerY + 0.12, 0);
        break;
      case 'right':
        pos.set(dist, centerY + 0.12, 0);
        break;
      case 'top':
        pos.set(0, dist * 1.45, 0.01);
        break;
      case 'hero':
      default:
        pos.set(dist * 0.78, centerY + span * 0.58, dist * 0.86);
        break;
    }

    if (immediate) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.targetCamPos = null;
      this.targetControlsTarget = null;
    } else {
      this.targetCamPos = pos;
      this.targetControlsTarget = target;
    }
  }

  public async syncConfiguration(
    product: ProductDefinition,
    config: ProductConfiguration,
    showUvDebug: boolean
  ): Promise<void> {
    this.lastProduct = product;
    this.lastConfig = config;
    this.lastShowDebug = showUvDebug;

    const modelVariant = getActiveModelVariant(product, config);
    if (this.currentModelId !== modelVariant.id) {
      await this.loadModelVariant(modelVariant);
    }

    if (this.disposed) return;

    this.updateFrameAndLedVisibility(product, config, modelVariant);
    this.updateAtlasTexture(product, config, modelVariant, showUvDebug);
    this.updateProceduralWalls(product, config, modelVariant);
  }

  private async loadModelVariant(variant: ModelVariantConfig): Promise<void> {
    if (this.loadingModelId === variant.id) return;
    this.loadingModelId = variant.id;
    this.onModelLoadingState?.(true);

    try {
      let cached = this.modelCache.get(variant.id);
      if (!cached) {
        const gltf = await this.loader.loadAsync(variant.glbUrl);
        let seamOverlay: HTMLCanvasElement | null = null;

        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (
                m instanceof THREE.MeshStandardMaterial &&
                m.name === variant.meshMapping.fabricMaterialName &&
                m.map?.image
              ) {
                seamOverlay = buildNeutralSeamOverlay(m.map.image as HTMLImageElement);
              }
            }
          }
        });

        cached = { gltf, seamOverlay };
        this.modelCache.set(variant.id, cached);
      }

      if (this.disposed) return;

      // Remove old model group
      if (this.modelGroup) {
        this.rootGroup.remove(this.modelGroup);
        this.modelGroup = null;
      }

      const cloned = cached.gltf.scene.clone(true);
      this.fabricMaterial = null;
      this.fabricMesh = null;

      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const nextMats = mats.map((mat) => {
            if (!(mat instanceof THREE.MeshStandardMaterial)) return mat;
            const m = mat.clone();
            if (m.name === variant.meshMapping.fabricMaterialName) {
              // Important: ignore baked yellow texture and vertex color tints
              m.map = this.atlasTexture;
              m.color.setHex(0xffffff);
              m.vertexColors = false;
              m.roughness = 0.88;
              m.metalness = 0.03;
              m.side = THREE.DoubleSide;
              m.needsUpdate = true;
              this.fabricMaterial = m;
              this.fabricMesh = obj;
            } else if (m.name === variant.meshMapping.innerFabricMaterialName) {
              m.color.setHex(0xe5e7eb);
              m.vertexColors = false;
              m.roughness = 0.85;
              m.metalness = 0;
              m.side = THREE.DoubleSide;
            }
            return m;
          });
          obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
        }
      });

      this.modelGroup = cloned;
      this.rootGroup.add(cloned);
      this.currentModelId = variant.id;
      this.applyCameraPreset('hero', false);
    } finally {
      this.loadingModelId = null;
      this.onModelLoadingState?.(false);
    }
  }

  private updateFrameAndLedVisibility(
    product: ProductDefinition,
    config: ProductConfiguration,
    variant: ModelVariantConfig
  ): void {
    if (!this.modelGroup) return;
    const frameChoice = getSelectedChoice(product, config, 'frame');
    const mode = frameChoice?.frameMode ?? 'standard';
    const showFrame = mode !== 'none';

    this.modelGroup.traverse((obj) => {
      if (variant.meshMapping.frameNodeNames.includes(obj.name)) {
        obj.visible = showFrame;
      }
    });

    // Rebuild LED strips when frame mode is 'led'
    const existingLed = this.dynamicGroup.getObjectByName('led_strip_rig');
    if (existingLed) this.dynamicGroup.remove(existingLed);

    if (mode === 'led') {
      const ledGroup = new THREE.Group();
      ledGroup.name = 'led_strip_rig';
      const ext = variant.physicalDimensions.legExtent * 0.96;
      const y = variant.physicalDimensions.valanceBottomY + 0.04;
      const ledMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color('#FEF08A'),
        emissiveIntensity: 2.2,
        roughness: 0.2,
      });

      const barLen = ext * 2;
      const barGeo = new THREE.CylinderGeometry(0.012, 0.012, barLen, 10);

      const positions: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [
        { pos: [0, y, ext], rot: [0, 0, Math.PI / 2] },
        { pos: [0, y, -ext], rot: [0, 0, Math.PI / 2] },
        { pos: [-ext, y, 0], rot: [Math.PI / 2, 0, 0] },
        { pos: [ext, y, 0], rot: [Math.PI / 2, 0, 0] },
      ];
      for (const p of positions) {
        const bar = new THREE.Mesh(barGeo, ledMat);
        bar.position.set(...p.pos);
        bar.rotation.set(...p.rot);
        ledGroup.add(bar);
      }

      const point = new THREE.PointLight(0xfef08a, 1.5, 4.5);
      point.position.set(0, variant.physicalDimensions.peakHeightM * 0.72, 0);
      ledGroup.add(point);

      this.dynamicGroup.add(ledGroup);
    }
  }

  private updateAtlasTexture(
    product: ProductDefinition,
    config: ProductConfiguration,
    variant: ModelVariantConfig,
    showUvDebug: boolean
  ): void {
    const cached = this.modelCache.get(variant.id);
    renderCanopyAtlas(this.atlasCanvas, product, config, variant, {
      seamOverlay: cached?.seamOverlay ?? null,
      showUvDebug,
      showGuides: false,
      onAsyncAssetLoaded: () => {
        if (this.disposed || !this.lastProduct || !this.lastConfig) return;
        const active = getActiveModelVariant(this.lastProduct, this.lastConfig);
        this.updateAtlasTexture(
          this.lastProduct,
          this.lastConfig,
          active,
          this.lastShowDebug
        );
      },
    });

    this.atlasTexture.needsUpdate = true;
    if (this.fabricMaterial) {
      this.fabricMaterial.map = this.atlasTexture;
      this.fabricMaterial.needsUpdate = true;
    }
  }

  private updateProceduralWalls(
    product: ProductDefinition,
    config: ProductConfiguration,
    variant: ModelVariantConfig
  ): void {
    const existingWalls = this.dynamicGroup.getObjectByName('procedural_walls');
    if (existingWalls) this.dynamicGroup.remove(existingWalls);
    this.wallRayTargets = [];

    const activeSections = getActiveSections(product, config);
    const wallSections = activeSections.filter(
      (s): s is SectionDefinition & { wallSpec: NonNullable<SectionDefinition['wallSpec']> } =>
        s.surfaceTarget === 'procedural_wall' && Boolean(s.wallSpec)
    );
    if (wallSections.length === 0) return;

    const sideWallChoice = getSelectedChoice(product, config, 'sideWalls');
    const halfWallChoice = getSelectedChoice(product, config, 'halfWalls');

    const wallsGroup = new THREE.Group();
    wallsGroup.name = 'procedural_walls';

    const ext = variant.physicalDimensions.legExtent * 0.985;
    const width = ext * 2;
    const fullH = variant.physicalDimensions.valanceBottomY - 0.02;
    const halfH = fullH * 0.52;

    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.75,
      roughness: 0.35,
    });

    for (const wall of wallSections) {
      let canvas = this.wallCanvases.get(wall.id);
      let tex = this.wallTextures.get(wall.id);
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.width = WALL_TEX_WIDTH;
        canvas.height = WALL_TEX_HEIGHT;
        this.wallCanvases.set(wall.id, canvas);
      }
      if (!tex) {
        tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        this.wallTextures.set(wall.id, tex);
      }

      renderWallTexture(canvas, wall, config, {
        showGuides: false,
        onAsyncAssetLoaded: () => {
          if (!this.disposed && this.lastProduct && this.lastConfig) {
            this.updateProceduralWalls(
              this.lastProduct,
              this.lastConfig,
              getActiveModelVariant(this.lastProduct, this.lastConfig)
            );
          }
        },
      });
      tex.needsUpdate = true;

      const isHalf = wall.wallSpec.kind === 'half';
      const panelH = isHalf ? halfH : fullH;
      const centerY = isHalf ? halfH / 2 + 0.02 : fullH / 2 + 0.02;
      const isDoubleSided = isHalf
        ? Boolean(halfWallChoice?.doubleSided)
        : Boolean(sideWallChoice?.doubleSided);

      const panelGroup = new THREE.Group();
      if (wall.wallSpec.side === 'back') {
        panelGroup.position.set(0, centerY, -ext);
        panelGroup.rotation.y = Math.PI; // Facing outward (-Z)
      } else if (wall.wallSpec.side === 'left') {
        panelGroup.position.set(-ext, centerY, 0);
        panelGroup.rotation.y = -Math.PI / 2; // Facing outward (-X)
      } else {
        panelGroup.position.set(ext, centerY, 0);
        panelGroup.rotation.y = Math.PI / 2; // Facing outward (+X)
      }

      const geo = new THREE.PlaneGeometry(width, panelH);
      const outerMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.88,
        metalness: 0.02,
      });
      const outerMesh = new THREE.Mesh(geo, outerMat);
      outerMesh.castShadow = true;
      outerMesh.receiveShadow = true;
      outerMesh.userData.sectionId = wall.id;
      panelGroup.add(outerMesh);
      this.wallRayTargets.push(outerMesh);

      const innerMat = isDoubleSided
        ? outerMat
        : new THREE.MeshStandardMaterial({
            color: 0xf1f5f9,
            roughness: 0.9,
            metalness: 0,
          });
      const innerMesh = new THREE.Mesh(geo, innerMat);
      innerMesh.rotation.y = Math.PI;
      innerMesh.position.z = -0.004;
      innerMesh.castShadow = true;
      innerMesh.receiveShadow = true;
      innerMesh.userData.sectionId = wall.id;
      panelGroup.add(innerMesh);
      this.wallRayTargets.push(innerMesh);

      if (isHalf) {
        const railGeo = new THREE.CylinderGeometry(0.014, 0.014, width + 0.02, 10);
        railGeo.rotateZ(Math.PI / 2);
        const rail = new THREE.Mesh(railGeo, trimMat);
        rail.position.y = panelH / 2 + 0.012;
        rail.castShadow = true;
        panelGroup.add(rail);
      }

      wallsGroup.add(panelGroup);
    }

    this.dynamicGroup.add(wallsGroup);
  }

  /**
   * Captures synchronized multi-angle 3D snapshots (Hero, Front, Back, Left, Right)
   * without leaving the user's active camera angle altered.
   */
  public captureMultiAngleSnapshots(): RenderedPreviews['views3D'] {
    const savedPos = this.camera.position.clone();
    const savedTarget = this.controls.target.clone();
    const savedAuto = this.autoOrbit;
    const savedGrid = this.gridHelper.visible;

    this.gridHelper.visible = false;
    const views: RenderedPreviews['views3D'] = {};
    const angles: Array<'hero' | 'front' | 'back' | 'left' | 'right'> = [
      'hero',
      'front',
      'back',
      'left',
      'right',
    ];

    for (const angle of angles) {
      this.applyCameraPreset(angle, true);
      this.renderer.render(this.scene, this.camera);
      views[angle] = this.renderer.domElement.toDataURL('image/jpeg', 0.88);
    }

    // Restore user's live camera immediately
    this.gridHelper.visible = savedGrid;
    this.camera.position.copy(savedPos);
    this.controls.target.copy(savedTarget);
    this.setAutoOrbit(savedAuto);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    return views;
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    if (this.targetCamPos && this.targetControlsTarget) {
      this.camera.position.lerp(this.targetCamPos, 0.12);
      this.controls.target.lerp(this.targetControlsTarget, 0.12);
      if (this.camera.position.distanceTo(this.targetCamPos) < 0.02) {
        this.camera.position.copy(this.targetCamPos);
        this.controls.target.copy(this.targetControlsTarget);
        this.targetCamPos = null;
        this.targetControlsTarget = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.dispose();
    this.atlasTexture.dispose();
    for (const tex of this.wallTextures.values()) tex.dispose();
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
