export type ThemeMode = 'dark' | 'light';

export type DarkPaletteId = 'obsidian' | 'emerald-noir' | 'crimson-velvet';
export type LightPaletteId = 'warm-paper' | 'nordic-mist' | 'botanical-linen';
export type PaletteId = DarkPaletteId | LightPaletteId;

export interface PaletteDefinition {
	id: PaletteId;
	mode: ThemeMode;
	name: string;
	tagline: string;
	/** [background, surface, accent, highlight] */
	swatches: readonly [string, string, string, string];
	themeColor: string;
}

export const DEFAULT_DARK_PALETTE: DarkPaletteId = 'obsidian';
export const DEFAULT_LIGHT_PALETTE: LightPaletteId = 'warm-paper';

export const DARK_PALETTES: readonly PaletteDefinition[] = [
	{
		id: 'obsidian',
		mode: 'dark',
		name: 'Obsidian',
		tagline: 'Indigo & champagne gold',
		swatches: ['#06070a', '#161a22', '#6366f1', '#e8b64c'],
		themeColor: '#06070a',
	},
	{
		id: 'emerald-noir',
		mode: 'dark',
		name: 'Verdant Noir',
		tagline: 'Deep pine & emerald jade',
		swatches: ['#050a08', '#0f1c17', '#10b981', '#eab308'],
		themeColor: '#050a08',
	},
	{
		id: 'crimson-velvet',
		mode: 'dark',
		name: 'Crimson Dusk',
		tagline: 'Velvet noir & ember rose',
		swatches: ['#0a0608', '#1b1217', '#f43f5e', '#fb923c'],
		themeColor: '#0a0608',
	},
] as const;

export const LIGHT_PALETTES: readonly PaletteDefinition[] = [
	{
		id: 'warm-paper',
		mode: 'light',
		name: 'Warm Paper',
		tagline: 'Ivory linen & royal indigo',
		swatches: ['#efece4', '#fbfaf6', '#4f46e5', '#a67c1c'],
		themeColor: '#efece4',
	},
	{
		id: 'nordic-mist',
		mode: 'light',
		name: 'Nordic Mist',
		tagline: 'Cool stone & cerulean',
		swatches: ['#e8eef4', '#f9fbfd', '#0284c7', '#0d9488'],
		themeColor: '#e8eef4',
	},
	{
		id: 'botanical-linen',
		mode: 'light',
		name: 'Sage Linen',
		tagline: 'Mineral sage & forest',
		swatches: ['#e8eee7', '#f8faf7', '#047857', '#c2410c'],
		themeColor: '#e8eee7',
	},
] as const;

export const PALETTES: readonly PaletteDefinition[] = [...DARK_PALETTES, ...LIGHT_PALETTES];

export function getPalettesByMode(mode: ThemeMode): readonly PaletteDefinition[] {
	return mode === 'dark' ? DARK_PALETTES : LIGHT_PALETTES;
}

export function getPaletteById(id: PaletteId): PaletteDefinition {
	return PALETTES.find((palette) => palette.id === id) ?? DARK_PALETTES[0];
}

export function isValidPaletteForMode(id: string | null, mode: ThemeMode): id is PaletteId {
	if (!id) return false;
	return getPalettesByMode(mode).some((palette) => palette.id === id);
}
