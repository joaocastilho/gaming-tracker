import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ThemeToggle from '#lib/components/ThemeToggle.js';
import { DEFAULT_DARK_PALETTE, DEFAULT_LIGHT_PALETTE } from '#lib/constants/themes.js';
import { appStore } from '#lib/stores/app.js';

describe('ThemeToggle palette picker', () => {
	beforeEach(() => {
		localStorage.clear();
		appStore.setTheme('dark');
		appStore.setPalette(DEFAULT_DARK_PALETTE);
		appStore.setTheme('light');
		appStore.setPalette(DEFAULT_LIGHT_PALETTE);
		appStore.setTheme('dark');
	});

	afterEach(() => {
		cleanup();
	});

	it('renders all 5 dark and 5 light palettes and switches palette on click', () => {
		render(() => <ThemeToggle />);
		flush();

		fireEvent.click(screen.getByRole('button', { name: /Appearance settings/i }));
		flush();

		expect(screen.getByRole('button', { name: /^Obsidian/i })).toBeTruthy();
		expect(screen.getByRole('button', { name: /^Verdant Noir/i })).toBeTruthy();
		expect(screen.getByRole('button', { name: /^Crimson Dusk/i })).toBeTruthy();
		expect(screen.getByRole('button', { name: /^Amber Hearth/i })).toBeTruthy();
		expect(screen.getByRole('button', { name: /^Midnight Amethyst/i })).toBeTruthy();
		expect(screen.getByRole('button', { name: /^Warm Paper/i })).toBeTruthy();
		expect(screen.getByRole('button', { name: /^Nordic Mist/i })).toBeTruthy();
		expect(screen.getByRole('button', { name: /^Sage Linen/i })).toBeTruthy();
		expect(screen.getByRole('button', { name: /^Terracotta Clay/i })).toBeTruthy();
		expect(screen.getByRole('button', { name: /^Lavender Frost/i })).toBeTruthy();

		fireEvent.click(screen.getByRole('button', { name: /Amber Hearth/i }));
		flush();
		expect(appStore.theme).toBe('dark');
		expect(appStore.palette).toBe('amber-hearth');

		fireEvent.click(screen.getByRole('button', { name: /Lavender Frost/i }));
		flush();
		expect(appStore.theme).toBe('light');
		expect(appStore.palette).toBe('lavender-frost');
	});

	it('switches mode via segmented Dark/Light control while remembering per-mode palette', () => {
		render(() => <ThemeToggle />);
		flush();

		fireEvent.click(screen.getByRole('button', { name: /Appearance settings/i }));
		flush();

		fireEvent.click(screen.getByRole('button', { name: /Crimson Dusk/i }));
		flush();
		fireEvent.click(screen.getByRole('button', { name: 'Light' }));
		flush();
		expect(appStore.theme).toBe('light');
		expect(appStore.palette).toBe('warm-paper');

		fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
		flush();
		expect(appStore.theme).toBe('dark');
		expect(appStore.palette).toBe('crimson-velvet');
	});

	it('renders a clean icon-only trigger without a separate swatch dot and reflects active mode', () => {
		const { container } = render(() => <ThemeToggle />);
		flush();

		const trigger = screen.getByRole('button', { name: /Appearance settings/i });
		expect(trigger.querySelector('.active-swatch-dot')).toBeNull();
		expect(trigger.querySelector('.theme-emblem')).not.toBeNull();
		expect(container.querySelector('.theme-emblem[data-mode="dark"]')).not.toBeNull();

		appStore.setTheme('light');
		flush();
		expect(container.querySelector('.theme-emblem[data-mode="light"]')).not.toBeNull();
	});
});
