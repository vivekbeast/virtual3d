import type {
  ModelVariantConfig,
  OptionChoice,
  ProductConfiguration,
  ProductDefinition,
  SectionDefinition,
  SectionDesignState,
} from './types';

export function generateDesignId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `T-${suffix}`;
}

export function createInitialConfiguration(
  product: ProductDefinition,
  overrides?: Partial<Record<string, string | string[]>>
): ProductConfiguration {
  const selectedOptions: Record<string, string | string[]> = {};
  for (const group of product.optionGroups) {
    if (group.selectionMode === 'single') {
      selectedOptions[group.id] =
        (overrides?.[group.id] as string | undefined) ??
        group.defaultChoiceId ??
        group.choices[0]?.id ??
        '';
    } else {
      selectedOptions[group.id] = (overrides?.[group.id] as string[] | undefined) ?? [];
    }
  }

  const sections: Record<string, SectionDesignState> = {};
  for (const sec of product.sections) {
    sections[sec.id] = {
      sectionId: sec.id,
      backgroundColor: sec.defaultColor,
      pantoneCode: sec.defaultPantone,
      layers: [],
    };
  }

  return {
    schemaVersion: '1.0',
    designId: generateDesignId(),
    productId: product.id,
    updatedAt: new Date().toISOString(),
    selectedOptions,
    quantity: 1,
    designNotes: '',
    sections,
    uploadedAssets: [],
  };
}

export function getSelectedChoice(
  product: ProductDefinition,
  config: ProductConfiguration,
  groupId: string
): OptionChoice | undefined {
  const group = product.optionGroups.find((g) => g.id === groupId);
  if (!group) return undefined;
  const val = config.selectedOptions[groupId];
  if (typeof val !== 'string') return undefined;
  return group.choices.find((c) => c.id === val);
}

export function getSelectedChoicesMulti(
  product: ProductDefinition,
  config: ProductConfiguration,
  groupId: string
): OptionChoice[] {
  const group = product.optionGroups.find((g) => g.id === groupId);
  if (!group) return [];
  const val = config.selectedOptions[groupId];
  const ids = Array.isArray(val) ? val : typeof val === 'string' && val ? [val] : [];
  return group.choices.filter((c) => ids.includes(c.id));
}

export function getActiveModelVariant(
  product: ProductDefinition,
  config: ProductConfiguration
): ModelVariantConfig {
  const sizeId = config.selectedOptions[product.sizeOptionGroupId];
  const key = typeof sizeId === 'string' ? sizeId : Object.keys(product.modelVariants)[0];
  return product.modelVariants[key] ?? Object.values(product.modelVariants)[0];
}

export function getActiveSections(
  product: ProductDefinition,
  config: ProductConfiguration
): SectionDefinition[] {
  const activated = new Set<string>();
  for (const group of product.optionGroups) {
    const val = config.selectedOptions[group.id];
    const selectedIds = Array.isArray(val) ? val : typeof val === 'string' ? [val] : [];
    for (const choice of group.choices) {
      if (selectedIds.includes(choice.id) && choice.activatesSections) {
        for (const secId of choice.activatesSections) activated.add(secId);
      }
    }
  }
  return product.sections.filter((sec) => sec.alwaysActive || activated.has(sec.id));
}

export function resolveTargetSectionIds(
  product: ProductDefinition,
  config: ProductConfiguration,
  targetId: string
): string[] {
  const active = getActiveSections(product, config);
  const activeSet = new Set(active.map((s) => s.id));

  const group = product.sectionGroups.find((g) => g.id === targetId);
  if (group) {
    if (group.sectionIds === 'ACTIVE_WALLS') {
      return active.filter((s) => s.surfaceTarget === 'procedural_wall').map((s) => s.id);
    }
    return group.sectionIds.filter((id) => activeSet.has(id));
  }

  return activeSet.has(targetId) ? [targetId] : [];
}

export function getActiveConstraintConflicts(
  product: ProductDefinition,
  selectedOptions: Record<string, string | string[]>
): { constraintId: string; message: string }[] {
  const conflicts: { constraintId: string; message: string }[] = [];
  for (const rule of product.constraints) {
    const whenVal = selectedOptions[rule.when.groupId];
    const whenIds = Array.isArray(whenVal) ? whenVal : typeof whenVal === 'string' ? [whenVal] : [];
    const whenMatched = rule.when.choiceIds.some((id) => whenIds.includes(id));
    if (!whenMatched) continue;

    const confVal = selectedOptions[rule.conflictsWith.groupId];
    const confIds = Array.isArray(confVal) ? confVal : typeof confVal === 'string' ? [confVal] : [];
    if (rule.conflictsWith.choiceIds.some((id) => confIds.includes(id))) {
      conflicts.push({ constraintId: rule.id, message: rule.message });
    }
  }
  return conflicts;
}

export function buildVariantSku(product: ProductDefinition, config: ProductConfiguration): string {
  const parts = [product.skuPrefix];
  for (const group of product.optionGroups) {
    if (group.selectionMode === 'single') {
      const choice = getSelectedChoice(product, config, group.id);
      if (choice?.shopifyVariantKey) parts.push(choice.shopifyVariantKey);
    }
  }
  return parts.join('-');
}

export function buildShopifyVariantNumericId(
  product: ProductDefinition,
  config: ProductConfiguration
): number {
  const sku = buildVariantSku(product, config);
  let hash = 4800000000;
  for (let i = 0; i < sku.length; i++) {
    hash = (hash * 31 + sku.charCodeAt(i)) % 900000000 + 4800000000;
  }
  return Math.abs(hash);
}

/**
 * Counts customized graphic zones (any section with text/image layers or non-default custom color)
 * so the Pricing API can compute dynamic customization add-on pricing cleanly.
 */
export function summarizeCustomizations(
  product: ProductDefinition,
  config: ProductConfiguration
): {
  customizedSectionCount: number;
  textLayerCount: number;
  imageLayerCount: number;
  uniqueCustomColors: number;
  customizedSectionIds: string[];
} {
  const activeIds = new Set(getActiveSections(product, config).map((s) => s.id));
  let textLayerCount = 0;
  let imageLayerCount = 0;
  const customizedIds: string[] = [];
  const colors = new Set<string>();

  for (const sec of product.sections) {
    if (!activeIds.has(sec.id)) continue;
    const state = config.sections[sec.id];
    if (!state) continue;
    colors.add(state.backgroundColor.toUpperCase());
    let hasGraphic = false;
    for (const layer of state.layers) {
      hasGraphic = true;
      if (layer.type === 'text') textLayerCount++;
      else if (layer.type === 'image') imageLayerCount++;
    }
    const colorChanged = state.backgroundColor.toUpperCase() !== sec.defaultColor.toUpperCase();
    if (hasGraphic || colorChanged) {
      customizedIds.push(sec.id);
    }
  }

  return {
    customizedSectionCount: customizedIds.length,
    textLayerCount,
    imageLayerCount,
    uniqueCustomColors: colors.size,
    customizedSectionIds: customizedIds,
  };
}
