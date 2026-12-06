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
					<span class="palette-preview-bars">
						<span class="palette-bar palette-bar-primary" style={{ background: palette.swatches[2] }} />
						<span class="palette-bar palette-bar-secondary" style={{ background: palette.swatches[3] }} />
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
				style={{
					'--picker-accent': activePalette().swatches[2],
					'--picker-highlight': activePalette().swatches[3],
				}}
				popovertarget={popoverId}
				onClick={handleTriggerClick}
				aria-label={`Appearance settings (${appStore.theme === 'dark' ? 'Dark' : 'Light'}: ${activePalette().name})`}
				title={`Theme: ${activePalette().name}`}
			>
				<span class="icon-container" aria-hidden="true">
					<Show
						when={appStore.theme === 'dark'}
						fallback={
							<svg
								class="theme-emblem"
								data-mode="light"
								viewBox="0 0 24 24"
								width="20"
								height="20"
								fill="none"
								aria-hidden="true"
							>
								<g class="emblem-sun-rays" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">
									<path d="M12 2.4V4.8M12 19.2V21.6M2.4 12H4.8M19.2 12H21.6M5.21 5.21L6.91 6.91M17.09 17.09L18.79 18.79M18.79 5.21L17.09 6.91M6.91 17.09L5.21 18.79" />
								</g>
								<circle cx="12" cy="12" r="4.2" class="emblem-sun-core" stroke="currentColor" stroke-width="1.9" />
							</svg>
						}
					>
						<svg
							class="theme-emblem"
							data-mode="dark"
							viewBox="0 0 24 24"
							width="20"
							height="20"
							fill="none"
							aria-hidden="true"
						>
							<path
								class="emblem-moon"
								d="M19.5 14.2A7.5 7.5 0 0 1 9.8 4.5a7.5 7.5 0 1 0 9.7 9.7Z"
								stroke="currentColor"
								stroke-width="1.85"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
							<path
								class="emblem-star"
								d="M17.5 3.3L18.35 5.65L20.7 6.5L18.35 7.35L17.5 9.7L16.65 7.35L14.3 6.5L16.65 5.65Z"
							/>
						</svg>
					</Show>
				</span>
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
