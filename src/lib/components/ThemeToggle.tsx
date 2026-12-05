import { Check, Moon, Palette, Sun } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createEffect, createMemo, createSignal, createUniqueId, For, Show } from 'solid-js';
import {
	DARK_PALETTES,
	getPaletteById,
	LIGHT_PALETTES,
	type PaletteDefinition,
	type PaletteId,
} from '#lib/constants/themes.js';
import { appStore } from '#lib/stores/app.js';
import './ThemeToggle.css';

export default function ThemeToggle(): JSX.Element {
	const popoverId = `palette-popover-${createUniqueId()}`;
	const [triggerEl, setTriggerEl] = createSignal<HTMLButtonElement | null>(null);
	const [popoverEl, setPopoverEl] = createSignal<HTMLDivElement | null>(null);
	const [fallbackOpen, setFallbackOpen] = createSignal(false);

	const activePalette = createMemo(() => getPaletteById(appStore.palette));
	const supportsNativePopover = typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

	function positionPopoverFallback(panel: HTMLDivElement, trigger: HTMLButtonElement): void {
		const rect = trigger.getBoundingClientRect();
		const panelWidth = Math.min(320, window.innerWidth - 24);
		const left = Math.max(12, Math.min(rect.right - panelWidth, window.innerWidth - panelWidth - 12));
		panel.style.position = 'fixed';
		panel.style.top = `${Math.round(rect.bottom + 8)}px`;
		panel.style.left = `${Math.round(left)}px`;
		panel.style.right = 'auto';
		panel.style.margin = '0';
	}

	createEffect(
		() => ({ panel: popoverEl(), trigger: triggerEl() }),
		({ panel, trigger }) => {
			if (!panel || !trigger) return;

			const onBeforeToggle = (event: Event): void => {
				const toggleEvent = event as ToggleEvent;
				if (toggleEvent.newState !== 'open') return;
				const supportsAnchor =
					typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('position-area: block-end');
				if (!supportsAnchor) {
					positionPopoverFallback(panel, trigger);
				}
			};

			panel.addEventListener('beforetoggle', onBeforeToggle);
			return () => panel.removeEventListener('beforetoggle', onBeforeToggle);
		}
	);

	createEffect(
		() => fallbackOpen(),
		(open) => {
			if (!open || supportsNativePopover) return;
			const onDocClick = (event: MouseEvent): void => {
				const target = event.target;
				if (!(target instanceof Node)) return;
				if (triggerEl()?.contains(target) || popoverEl()?.contains(target)) return;
				setFallbackOpen(false);
			};
			const onKeyDown = (event: KeyboardEvent): void => {
				if (event.key === 'Escape') setFallbackOpen(false);
			};
			document.addEventListener('click', onDocClick);
			document.addEventListener('keydown', onKeyDown);
			return () => {
				document.removeEventListener('click', onDocClick);
				document.removeEventListener('keydown', onKeyDown);
			};
		}
	);

	function handleTriggerClick(): void {
		if (!supportsNativePopover) {
			setFallbackOpen((v) => !v);
		}
	}

	function handleSelectPalette(paletteId: PaletteId): void {
		appStore.setPalette(paletteId);
	}

	function renderPaletteCard(palette: PaletteDefinition): JSX.Element {
		const isSelected = () => appStore.palette === palette.id;
		return (
			<button
				type="button"
				class={['palette-option', { active: isSelected() }]}
				aria-pressed={isSelected() ? 'true' : 'false'}
				onClick={() => handleSelectPalette(palette.id)}
			>
				<span
					class="palette-preview"
					style={{
						background: palette.swatches[0],
						'border-color': palette.swatches[2],
					}}
					aria-hidden="true"
				>
					<span class="palette-preview-surface" style={{ background: palette.swatches[1] }} />
					<span class="palette-preview-dots">
						<span class="palette-dot" style={{ background: palette.swatches[2] }} />
						<span class="palette-dot" style={{ background: palette.swatches[3] }} />
					</span>
				</span>
				<span class="palette-meta">
					<span class="palette-name">{palette.name}</span>
					<span class="palette-tagline">{palette.tagline}</span>
				</span>
				<Show when={isSelected()}>
					<span class="palette-check" aria-hidden="true">
						<Check size={14} />
					</span>
				</Show>
			</button>
		);
	}

	return (
		<div class="theme-picker-root">
			<button
				ref={setTriggerEl}
				type="button"
				class={['theme-toggle', { dark: appStore.theme === 'dark' }]}
				popovertarget={popoverId}
				onClick={handleTriggerClick}
				aria-label={`Appearance settings (${appStore.theme === 'dark' ? 'Dark' : 'Light'}: ${activePalette().name})`}
				title={`Theme: ${activePalette().name}`}
			>
				<span class="icon-container">
					<Show when={appStore.theme === 'dark'} fallback={<Moon size={17} class="mode-icon" aria-hidden="true" />}>
						<Sun size={17} class="mode-icon" aria-hidden="true" />
					</Show>
				</span>
				<span class="active-swatch-dot" style={{ background: activePalette().swatches[2] }} aria-hidden="true" />
			</button>

			<div
				ref={setPopoverEl}
				id={popoverId}
				popover={supportsNativePopover ? 'auto' : undefined}
				class={['palette-popover', { 'fallback-open': !supportsNativePopover && fallbackOpen() }]}
			>
				<div class="palette-popover-header">
					<span class="palette-popover-title">
						<Palette size={15} aria-hidden="true" />
						Appearance
					</span>
					<fieldset class="mode-segmented" aria-label="Color mode">
						<button
							type="button"
							class={['mode-segment-btn', { active: appStore.theme === 'dark' }]}
							aria-pressed={appStore.theme === 'dark' ? 'true' : 'false'}
							onClick={() => appStore.setTheme('dark')}
						>
							<Moon size={13} aria-hidden="true" />
							Dark
						</button>
						<button
							type="button"
							class={['mode-segment-btn', { active: appStore.theme === 'light' }]}
							aria-pressed={appStore.theme === 'light' ? 'true' : 'false'}
							onClick={() => appStore.setTheme('light')}
						>
							<Sun size={13} aria-hidden="true" />
							Light
						</button>
					</fieldset>
				</div>

				<div class="palette-group">
					<span class="palette-group-label">Dark palettes</span>
					<div class="palette-list">
						<For each={DARK_PALETTES}>{(palette) => renderPaletteCard(palette)}</For>
					</div>
				</div>

				<div class="palette-group">
					<span class="palette-group-label">Light palettes</span>
					<div class="palette-list">
						<For each={LIGHT_PALETTES}>{(palette) => renderPaletteCard(palette)}</For>
					</div>
				</div>
			</div>
		</div>
	);
}
