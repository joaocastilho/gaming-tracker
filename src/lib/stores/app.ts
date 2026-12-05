import { createEffect, createRoot, runWithOwner } from 'solid-js';
import {
	type DarkPaletteId,
	DEFAULT_DARK_PALETTE,
	DEFAULT_LIGHT_PALETTE,
	getPaletteById,
	isValidPaletteForMode,
	type LightPaletteId,
	type PaletteId,
	type ThemeMode,
} from '#lib/constants/themes.js';
import { createSyncSignal } from './signalHelpers.js';

export type ThemeValue = ThemeMode;
export type TabValue = 'all' | 'completed' | 'planned' | 'tierlist' | 'stats' | 'home' | 'library';

export interface AppState {
	theme: ThemeValue;
	palette: PaletteId;
	activeTab: TabValue;
}

const THEME_STORAGE_KEY = 'gaming-tracker-theme';
const DARK_PALETTE_STORAGE_KEY = 'gaming-tracker-dark-palette';
const LIGHT_PALETTE_STORAGE_KEY = 'gaming-tracker-light-palette';

class AppStore {
	private _theme = createSyncSignal<ThemeValue>('dark');
	private _darkPalette = createSyncSignal<DarkPaletteId>(DEFAULT_DARK_PALETTE);
	private _lightPalette = createSyncSignal<LightPaletteId>(DEFAULT_LIGHT_PALETTE);
	private _activeTab = createSyncSignal<TabValue>('home');

	constructor() {
		if (
			typeof window !== 'undefined' &&
			typeof window.localStorage !== 'undefined' &&
			typeof window.localStorage.getItem === 'function'
		) {
			const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
			if (savedTheme === 'dark' || savedTheme === 'light') {
				this._theme.set(savedTheme);
			}

			const savedDarkPalette = window.localStorage.getItem(DARK_PALETTE_STORAGE_KEY);
			if (isValidPaletteForMode(savedDarkPalette, 'dark')) {
				this._darkPalette.set(savedDarkPalette as DarkPaletteId);
			}

			const savedLightPalette = window.localStorage.getItem(LIGHT_PALETTE_STORAGE_KEY);
			if (isValidPaletteForMode(savedLightPalette, 'light')) {
				this._lightPalette.set(savedLightPalette as LightPaletteId);
			}

			runWithOwner(null, () => {
				createRoot(() => {
					createEffect(
						() => ({
							theme: this._theme.get(),
							darkPalette: this._darkPalette.get(),
							lightPalette: this._lightPalette.get(),
						}),
						({ theme, darkPalette, lightPalette }) => {
							const activePalette: PaletteId = theme === 'dark' ? darkPalette : lightPalette;
							window.localStorage.setItem(THEME_STORAGE_KEY, theme);
							window.localStorage.setItem(DARK_PALETTE_STORAGE_KEY, darkPalette);
							window.localStorage.setItem(LIGHT_PALETTE_STORAGE_KEY, lightPalette);

							document.documentElement.classList.add('theme-transitioning');
							document.documentElement.classList.remove('light', 'dark');
							document.documentElement.classList.add(theme);
							document.documentElement.dataset.palette = activePalette;

							const timeoutId = setTimeout(() => {
								if (typeof document !== 'undefined') {
									document.documentElement.classList.remove('theme-transitioning');
								}
							}, 250);
							return () => clearTimeout(timeoutId);
						}
					);
				});
			});
		}
	}

	get theme(): ThemeValue {
		return this._theme.get();
	}

	set theme(value: ThemeValue) {
		this._theme.set(value);
	}

	get darkPalette(): DarkPaletteId {
		return this._darkPalette.get();
	}

	get lightPalette(): LightPaletteId {
		return this._lightPalette.get();
	}

	get palette(): PaletteId {
		return this.theme === 'dark' ? this._darkPalette.get() : this._lightPalette.get();
	}

	get activeTab(): TabValue {
		return this._activeTab.get();
	}

	set activeTab(value: TabValue) {
		this._activeTab.set(value);
	}

	get appState(): AppState {
		return {
			theme: this.theme,
			palette: this.palette,
			activeTab: this.activeTab,
		};
	}

	toggleTheme(): void {
		this.theme = this.theme === 'dark' ? 'light' : 'dark';
	}

	setTheme(newTheme: ThemeValue): void {
		this.theme = newTheme;
	}

	setPalette(paletteId: PaletteId): void {
		const def = getPaletteById(paletteId);
		if (def.mode === 'dark') {
			this._darkPalette.set(def.id as DarkPaletteId);
		} else {
			this._lightPalette.set(def.id as LightPaletteId);
		}
		this._theme.set(def.mode);
	}

	setActiveTab(tab: TabValue, force = false): void {
		if (force || this.activeTab !== tab) {
			this.activeTab = tab;
		}
	}
}

export const appStore = new AppStore();
export type { AppStore };
