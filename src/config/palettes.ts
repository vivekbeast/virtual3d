import type { FontOption, SwatchColor } from '../core/types';

export const CANOPY_SWATCHES: SwatchColor[] = [
  { id: 'mvp-gold', name: 'MVP Gold', hex: '#F1B241', pantone: 'Pantone 143 C' },
  { id: 'pure-white', name: 'White', hex: '#FFFFFF', pantone: 'Pantone White' },
  { id: 'royal-blue', name: 'Royal Blue', hex: '#1D4ED8', pantone: 'Pantone 2736 C' },
  { id: 'forest-green', name: 'Forest Green', hex: '#15803D', pantone: 'Pantone 348 C' },
  { id: 'red-shift', name: 'Red Shift', hex: '#DC2626', pantone: 'Pantone 485 C' },
  { id: 'pitch-black', name: 'Pitch Black', hex: '#111827', pantone: 'Pantone Black 6 C' },
  { id: 'vibrant-orange', name: 'Vibrant Orange', hex: '#EA580C', pantone: 'Pantone 1655 C' },
  { id: 'bright-yellow', name: 'Bright Yellow', hex: '#FACC15', pantone: 'Pantone 108 C' },
  { id: 'hot-pink', name: 'Hot Pink', hex: '#DB2777', pantone: 'Pantone 213 C' },
  { id: 'teal-wave', name: 'Ocean Teal', hex: '#0D9488', pantone: 'Pantone 3272 C' },
  { id: 'navy-ink', name: 'Midnight Navy', hex: '#1E3A8A', pantone: 'Pantone 281 C' },
  { id: 'crimson-burgundy', name: 'Burgundy', hex: '#881337', pantone: 'Pantone 202 C' },
];

/**
 * Curated Pantone Solid Coated lookup dictionary so inputs like "185 C", "Pantone 185 C",
 * "2736 C", or hex codes "#e4002b" resolve cleanly.
 */
export const PANTONE_LOOKUP: Record<string, { code: string; hex: string }> = {
  '143 C': { code: 'Pantone 143 C', hex: '#F1B241' },
  '185 C': { code: 'Pantone 185 C', hex: '#E4002B' },
  '186 C': { code: 'Pantone 186 C', hex: '#C8102E' },
  '485 C': { code: 'Pantone 485 C', hex: '#DC2626' },
  '2736 C': { code: 'Pantone 2736 C', hex: '#1D4ED8' },
  '286 C': { code: 'Pantone 286 C', hex: '#0032A0' },
  '281 C': { code: 'Pantone 281 C', hex: '#1E3A8A' },
  '299 C': { code: 'Pantone 299 C', hex: '#00A3E0' },
  '348 C': { code: 'Pantone 348 C', hex: '#15803D' },
  '355 C': { code: 'Pantone 355 C', hex: '#009639' },
  '3272 C': { code: 'Pantone 3272 C', hex: '#0D9488' },
  '1655 C': { code: 'Pantone 1655 C', hex: '#EA580C' },
  '108 C': { code: 'Pantone 108 C', hex: '#FACC15' },
  '213 C': { code: 'Pantone 213 C', hex: '#DB2777' },
  '202 C': { code: 'Pantone 202 C', hex: '#881337' },
  '2685 C': { code: 'Pantone 2685 C', hex: '#330072' },
  'BLACK 6 C': { code: 'Pantone Black 6 C', hex: '#111827' },
  'COOL GRAY 9 C': { code: 'Pantone Cool Gray 9 C', hex: '#75787B' },
  WHITE: { code: 'Pantone White', hex: '#FFFFFF' },
};

export function resolveColorInput(raw: string): { hex: string; pantone?: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Hex match (#RGB or #RRGGBB)
  const hexCandidate = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(hexCandidate)) {
    let normalized = hexCandidate.toUpperCase();
    if (normalized.length === 4) {
      normalized =
        '#' +
        normalized[1] +
        normalized[1] +
        normalized[2] +
        normalized[2] +
        normalized[3] +
        normalized[3];
    }
    const known = Object.values(PANTONE_LOOKUP).find((p) => p.hex.toUpperCase() === normalized);
    return { hex: normalized, pantone: known?.code };
  }

  // Pantone code match ("185 C", "Pantone 185 C", "pms 185c")
  const cleaned = trimmed
    .toUpperCase()
    .replace(/^PANTONE\s+/i, '')
    .replace(/^PMS\s+/i, '')
    .replace(/(\d)([CU])$/, '$1 $2')
    .trim();

  if (PANTONE_LOOKUP[cleaned]) {
    return { hex: PANTONE_LOOKUP[cleaned].hex, pantone: PANTONE_LOOKUP[cleaned].code };
  }

  const withC = cleaned.endsWith(' C') ? cleaned : `${cleaned} C`;
  if (PANTONE_LOOKUP[withC]) {
    return { hex: PANTONE_LOOKUP[withC].hex, pantone: PANTONE_LOOKUP[withC].code };
  }

  return null;
}

export const CONFIGURATOR_FONTS: FontOption[] = [
  { id: 'outfit', label: 'Outfit (Geometric)', family: 'Outfit, sans-serif', category: 'Geometric' },
  { id: 'inter', label: 'Inter (Sans-serif)', family: 'Inter, sans-serif', category: 'Sans' },
  { id: 'montserrat', label: 'Montserrat (Modern Sans)', family: 'Montserrat, sans-serif', category: 'Sans' },
  { id: 'bebas-neue', label: 'Bebas Neue (Clean Caps)', family: '"Bebas Neue", sans-serif', category: 'Display' },
  { id: 'anton', label: 'Anton (Bold Poster)', family: 'Anton, sans-serif', category: 'Display' },
  { id: 'oswald', label: 'Oswald (Condensed)', family: 'Oswald, sans-serif', category: 'Display' },
  { id: 'playfair', label: 'Playfair Display (Serif)', family: '"Playfair Display", serif', category: 'Serif' },
  { id: 'cinzel', label: 'Cinzel (Classical Roman)', family: 'Cinzel, serif', category: 'Serif' },
  { id: 'lobster', label: 'Lobster (Playful Script)', family: 'Lobster, cursive', category: 'Script' },
  { id: 'pacifico', label: 'Pacifico (Fun Brush)', family: 'Pacifico, cursive', category: 'Script' },
  { id: 'great-vibes', label: 'Great Vibes (Calligraphy)', family: '"Great Vibes", cursive', category: 'Script' },
  { id: 'impact', label: 'Impact (Heavy Block)', family: 'Impact, Charcoal, sans-serif', category: 'Block' },
  { id: 'arial', label: 'Arial (Standard)', family: 'Arial, Helvetica, sans-serif', category: 'System' },
  { id: 'courier', label: 'Courier (Monospace)', family: '"Courier New", monospace', category: 'Mono' },
  { id: 'georgia', label: 'Georgia (Classic Serif)', family: 'Georgia, serif', category: 'Serif' },
];
