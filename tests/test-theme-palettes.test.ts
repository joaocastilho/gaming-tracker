import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	DARK_PALETTES,
	DEFAULT_DARK_PALETTE,
	DEFAULT_LIGHT_PALETTE,
	getPaletteById,
	getPalettesByMode,
	isValidPaletteForMode,
	LIGHT_PALETTES,
	PALETTES,
	pickRandomPalette,
} from '#lib/constants/themes.js';
import { appStore } from '#lib/stores/app.js';

describe('Theme palette catalog', () => {
	it('defines exactly 5 dark palettes and 5 light palettes', () => {
		expect(DARK_PALETTES).toHaveLength(5);
		expect(LIGHT_PALETTES).toHaveLength(5);
		expect(PALETTES).toHaveLength(10);
		expect(getPalettesByMode('dark')).toHaveLength(5);
		expect(getPalettesByMode('light')).toHaveLength(5);
	});

	it('provides unique ids, names, 4 swatch colors, and themeColor for every palette', () => {
		const ids = new Set(PALETTES.map((p) => p.id));
		expect(ids.size).toBe(10);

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

	it('picks random palettes strictly within the requested theme mode and can avoid repeats', () => {
		const darkIds = new Set(DARK_PALETTES.map((p) => p.id));
		const lightIds = new Set(LIGHT_PALETTES.map((p) => p.id));

		const sampledDark = new Set<string>();
		const sampledLight = new Set<string>();
		for (let i = 0; i < 5; i++) {
			const ratio = i / 5;
			const darkId = pickRandomPalette('dark', null, () => ratio);
			const lightId = pickRandomPalette('light', null, () => ratio);
			expect(darkIds.has(darkId)).toBe(true);
			expect(lightIds.has(lightId)).toBe(true);
			sampledDark.add(darkId);
			sampledLight.add(lightId);
		}
		expect(sampledDark.size).toBe(5);
		expect(sampledLight.size).toBe(5);

		for (let i = 0; i < 4; i++) {
			expect(pickRandomPalette('dark', 'obsidian', () => i / 4)).not.toBe('obsidian');
			expect(pickRandomPalette('light', 'warm-paper', () => i / 4)).not.toBe('warm-paper');
		}
	});

	it('includes all palettes and random selection in the Document boot script', () => {
		const documentSource = readFileSync(resolve(process.cwd(), 'src/Document.tsx'), 'utf8');
		for (const palette of PALETTES) {
			expect(documentSource).toContain(`"${palette.id}"`);
		}
		expect(documentSource).toContain('Math.random()');
	});

	it('meets WCAG AA 4.5:1 contrast for core text and solid accent pairs in every palette', () => {
		const css = readFileSync(resolve(process.cwd(), 'src/app.css'), 'utf8');
		const hexToRgb = (hex: string): [number, number, number] => {
			const n = parseInt(hex.slice(1), 16);
			return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
		};
		const lum = ([r, g, b]: [number, number, number]): number => {
			const f = (c: number) => {
				const s = c / 255;
				return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
			};
			return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
		};
		const contrast = (a: string, b: string): number => {
			const l1 = lum(hexToRgb(a));
			const l2 = lum(hexToRgb(b));
			return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
		};

		const rootBlock = css.match(/:root\s*\{[\s\S]*?\n\}/)?.[0] ?? '';
		const lightBlock = css.match(/\.light\s*\{[\s\S]*?\n\}/)?.[0] ?? '';
		const paletteBlocks = Array.from(
			css.matchAll(/(?::root|\.light)\[data-palette=["']([^"']+)["']\]\s*\{[\s\S]*?\n\}/g)
		).map((m) => [m[1], m[0]] as const);
		const allBlocks = [['obsidian', rootBlock] as const, ['warm-paper', lightBlock] as const, ...paletteBlocks];
		expect(allBlocks).toHaveLength(10);

		for (const [id, body] of allBlocks) {
			const token = (name: string): string => {
				const value = body.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
				expect(value, `${id} missing ${name}`).toBeDefined();
				return value ?? '#000000';
			};
			const bg = token('--color-background');
			const surf = token('--color-surface-solid');
			const elev = token('--color-surface-elevated-solid');
			const accSolid = token('--color-accent-solid');
			const accFg = token('--color-accent-foreground');
			const accText = token('--color-accent-text');
			const t1 = token('--color-text-primary');
			const t2 = token('--color-text-secondary');
			const t3 = token('--color-text-tertiary');

			expect(contrast(accFg, accSolid), `${id} accent-foreground on accent-solid`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(t1, surf), `${id} text-primary on surface`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(t2, surf), `${id} text-secondary on surface`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(t3, surf), `${id} text-tertiary on surface`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(t3, elev), `${id} text-tertiary on elevated`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(accText, surf), `${id} accent-text on surface`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(accText, bg), `${id} accent-text on background`).toBeGreaterThanOrEqual(4.5);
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

	it('tracks dark and light palettes independently when manually selected and toggling theme', () => {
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

	it('supports randomizing palettes strictly within dark or light mode', () => {
		const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.99);
		try {
			const darkId = appStore.randomizePalette('dark');
			expect(isValidPaletteForMode(darkId, 'dark')).toBe(true);
			expect(appStore.darkPalette).toBe(darkId);
			expect(darkId).not.toBe(DEFAULT_DARK_PALETTE);

			const lightId = appStore.randomizePalette('light');
			expect(isValidPaletteForMode(lightId, 'light')).toBe(true);
			expect(appStore.lightPalette).toBe(lightId);
			expect(lightId).not.toBe(DEFAULT_LIGHT_PALETTE);
		} finally {
			randomSpy.mockRestore();
		}
	});

	it('applies data-palette attribute for the new dark and light palettes', () => {
		appStore.setPalette('amber-hearth');
		expect(document.documentElement.dataset.palette).toBe('amber-hearth');
		expect(document.documentElement.classList.contains('dark')).toBe(true);
		expect(localStorage.getItem('gaming-tracker-dark-palette')).toBe('amber-hearth');

		appStore.setPalette('midnight-amethyst');
		expect(document.documentElement.dataset.palette).toBe('midnight-amethyst');
		expect(document.documentElement.classList.contains('dark')).toBe(true);

		appStore.setPalette('terracotta-clay');
		expect(document.documentElement.dataset.palette).toBe('terracotta-clay');
		expect(document.documentElement.classList.contains('light')).toBe(true);
		expect(localStorage.getItem('gaming-tracker-light-palette')).toBe('terracotta-clay');

		appStore.setPalette('lavender-frost');
		expect(document.documentElement.dataset.palette).toBe('lavender-frost');
		expect(document.documentElement.classList.contains('light')).toBe(true);
	});
});
