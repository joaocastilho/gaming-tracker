import { beforeEach, describe, expect, it } from 'vitest';
import {
	DARK_PALETTES,
	DEFAULT_DARK_PALETTE,
	DEFAULT_LIGHT_PALETTE,
	getPaletteById,
	getPalettesByMode,
	isValidPaletteForMode,
	LIGHT_PALETTES,
	PALETTES,
} from '#lib/constants/themes.js';
import { appStore } from '#lib/stores/app.js';

describe('Theme palette catalog', () => {
	it('defines exactly 3 dark palettes and 3 light palettes', () => {
		expect(DARK_PALETTES).toHaveLength(3);
		expect(LIGHT_PALETTES).toHaveLength(3);
		expect(PALETTES).toHaveLength(6);
		expect(getPalettesByMode('dark')).toHaveLength(3);
		expect(getPalettesByMode('light')).toHaveLength(3);
	});

	it('provides unique ids, names, 4 swatch colors, and themeColor for every palette', () => {
		const ids = new Set(PALETTES.map((p) => p.id));
		expect(ids.size).toBe(6);

		for (const palette of PALETTES) {
			expect(palette.name.length).toBeGreaterThan(0);
			expect(palette.tagline.length).toBeGreaterThan(0);
			expect(palette.swatches).toHaveLength(4);
			expect(palette.themeColor).toMatch(/^#[0-9a-f]{6}$/i);
			expect(getPaletteById(palette.id)).toEqual(palette);
			expect(isValidPaletteForMode(palette.id, palette.mode)).toBe(true);
			expect(isValidPaletteForMode(palette.id, palette.mode === 'dark' ? 'light' : 'dark')).toBe(false);
		}
	});
});

describe('AppStore palette management', () => {
	beforeEach(() => {
		localStorage.clear();
		appStore.setTheme('dark');
		appStore.setPalette(DEFAULT_DARK_PALETTE);
		appStore.setTheme('light');
		appStore.setPalette(DEFAULT_LIGHT_PALETTE);
		appStore.setTheme('dark');
	});

	it('tracks dark and light palettes independently when toggling theme', () => {
		appStore.setPalette('emerald-noir');
		expect(appStore.theme).toBe('dark');
		expect(appStore.palette).toBe('emerald-noir');
		expect(appStore.darkPalette).toBe('emerald-noir');

		appStore.setPalette('nordic-mist');
		expect(appStore.theme).toBe('light');
		expect(appStore.palette).toBe('nordic-mist');
		expect(appStore.lightPalette).toBe('nordic-mist');

		appStore.toggleTheme();
		expect(appStore.theme).toBe('dark');
		expect(appStore.palette).toBe('emerald-noir');

		appStore.toggleTheme();
		expect(appStore.theme).toBe('light');
		expect(appStore.palette).toBe('nordic-mist');
	});

	it('applies data-palette attribute and persists per-mode palette keys', () => {
		appStore.setPalette('crimson-velvet');
		expect(document.documentElement.dataset.palette).toBe('crimson-velvet');
		expect(document.documentElement.classList.contains('dark')).toBe(true);
		expect(localStorage.getItem('gaming-tracker-dark-palette')).toBe('crimson-velvet');

		appStore.setPalette('botanical-linen');
		expect(document.documentElement.dataset.palette).toBe('botanical-linen');
		expect(document.documentElement.classList.contains('light')).toBe(true);
		expect(localStorage.getItem('gaming-tracker-light-palette')).toBe('botanical-linen');
	});
});
