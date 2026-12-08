import { createEffect, createRoot, runWithOwner } from 'solid-js';
import {
	type DarkPaletteId,
	getPaletteById,
	isValidPaletteForMode,
	type LightPaletteId,
	type PaletteId,
	pickRandomPalette,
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
	private _darkPalette = createSyncSignal<DarkPaletteId>(pickRandomPalette('dark'));
	private _lightPalette = createSyncSignal<LightPaletteId>(pickRandomPalette('light'));
	private _activeTab = createSyncSignal<TabValue>('home');
	private _manualDarkPalette = false;
	private _manualLightPalette = false;

	constructor() {
		if (
			typeof window !== 'undefined' &&
			typeof window.localStorage !== 'undefined' &&
			typeof window.localStorage.getItem === 'function'
		) {
			const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
			const initialTheme: ThemeValue = savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : 'dark';
			this._theme.set(initialTheme);

			const bootPalette = typeof document !== 'undefined' ? document.documentElement.dataset.palette : undefined;
			const lastDark = window.localStorage.getItem(DARK_PALETTE_STORAGE_KEY);
			const lastLight = window.localStorage.getItem(LIGHT_PALETTE_STORAGE_KEY);

			const initialDark: DarkPaletteId =
				initialTheme === 'dark' && isValidPaletteForMode(bootPalette, 'dark')
					? bootPalette
					: pickRandomPalette('dark', isValidPaletteForMode(lastDark, 'dark') ? lastDark : null);

			const initialLight: LightPaletteId =
				initialTheme === 'light' && isValidPaletteForMode(bootPalette, 'light')
					? bootPalette
					: pickRandomPalette('light', isValidPaletteForMode(lastLight, 'light') ? lastLight : null);

			this._darkPalette.set(initialDark);
			this._lightPalette.set(initialLight);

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
		if (value !== this._theme.get()) {
			if (value === 'dark' && !this._manualDarkPalette) {
				this._darkPalette.set(pickRandomPalette('dark', this._darkPalette.get()));
			} else if (value === 'light' && !this._manualLightPalette) {
				this._lightPalette.set(pickRandomPalette('light', this._lightPalette.get()));
			}
		}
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
		if (isValidPaletteForMode(def.id, 'dark')) {
			this._manualDarkPalette = true;
			this._darkPalette.set(def.id);
		} else if (isValidPaletteForMode(def.id, 'light')) {
			this._manualLightPalette = true;
			this._lightPalette.set(def.id);
		}
		this._theme.set(def.mode);
	}

	randomizePalette(mode: ThemeValue = this.theme): PaletteId {
		if (mode === 'dark') {
			this._manualDarkPalette = false;
			const next = pickRandomPalette('dark', this._darkPalette.get());
			this._darkPalette.set(next);
			return next;
		}
		this._manualLightPalette = false;
		const next = pickRandomPalette('light', this._lightPalette.get());
		this._lightPalette.set(next);
		return next;
	}

	setActiveTab(tab: TabValue, force = false): void {
		if (force || this.activeTab !== tab) {
			this.activeTab = tab;
		}
	}
}

export const appStore = new AppStore();
export type { AppStore };
