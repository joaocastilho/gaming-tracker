import { Share2, X } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createEffect, createSignal, createUniqueId, Show } from 'solid-js';
import { FONT_CONFIG } from '#lib/constants/fonts.js';
import type { Game } from '#lib/types/game.js';
import { browser } from '#lib/utils/env.js';
import './ModalHeader.css';

export interface ModalHeaderProps {
	game: Game;
	onClose?: () => void;
	onShare?: () => void;
	linkCopied?: string;
}

function measureTextWidthNative(text: string, font: string): number {
	const canvas = document.createElement('canvas');
	const ctx = canvas.getContext('2d');
	if (!ctx) return 0;
	ctx.font = font;
	return ctx.measureText(text).width;
}

export default function ModalHeader(props: ModalHeaderProps): JSX.Element {
	const titleId = createUniqueId();
	const [headingEl, setHeadingEl] = createSignal<HTMLHeadingElement | null>(null);
	const [containerWidth, setContainerWidth] = createSignal(0);
	const [titleFontSize, setTitleFontSize] = createSignal('');

	createEffect(
		() => headingEl(),
		(el) => {
			if (!el || typeof ResizeObserver === 'undefined') return;
			if (el.clientWidth > 0) setContainerWidth(el.clientWidth);
			const observer = new ResizeObserver((entries) => {
				const w = entries[0]?.contentRect.width;
				if (typeof w === 'number') setContainerWidth(w);
			});
			observer.observe(el);
			return () => observer.disconnect();
		}
	);

	createEffect(
		() => ({ mainTitle: props.game.mainTitle, width: containerWidth() }),
		({ mainTitle, width }) => {
			if (!browser) return;

			if (window.innerWidth < 768) {
				setTitleFontSize('1.5rem');
				return;
			}

			if (width === 0) return;

			const maxSize = 1.85;
			const minSize = 0.85;
			const fontBase = FONT_CONFIG.modalTitle.replace('1.125rem', '1rem');
			const textWidthAt1Rem = measureTextWidthNative(mainTitle, fontBase);

			if (textWidthAt1Rem > 0) {
				const targetSize = (width - 32) / textWidthAt1Rem;
				const finalSize = Math.max(minSize, Math.min(maxSize, targetSize));
				setTitleFontSize(`${finalSize}rem`);
			} else {
				setTitleFontSize(`${minSize}rem`);
			}
		}
	);

	return (
		<div class="modal-header-bar mb-3 flex items-start gap-3 pt-4 md:pt-5">
			<h1
				id={titleId}
				ref={setHeadingEl}
				class="modal-title flex min-w-0 flex-1 flex-col items-center justify-start text-center md:items-start md:overflow-hidden md:text-left"
				style={{ color: 'var(--color-text-primary)', 'font-family': 'var(--font-display)' }}
			>
				<span
					class="modal-title-text w-full font-bold tracking-[-0.03em] md:whitespace-nowrap"
					style={{ 'font-size': titleFontSize() || (browser && window.innerWidth >= 768 ? '1.85rem' : '1.5rem') }}
				>
					{props.game.mainTitle}
				</span>
				<Show when={props.game.subtitle}>
					<span
						class="mt-0.5 w-full truncate text-sm font-medium md:text-base"
						style={{ 'line-height': '1.25', color: 'var(--color-text-secondary)', 'font-family': 'var(--font-sans)' }}
					>
						{props.game.subtitle}
					</span>
				</Show>
			</h1>

			<div class="hidden md:flex md:shrink-0 md:items-center md:gap-1.5">
				<button
					type="button"
					onClick={(e) => {
						e.stopPropagation();
						props.onShare?.();
					}}
					class={[
						'modal-action-btn flex h-8 cursor-pointer items-center justify-center rounded-lg border transition-colors outline-none',
						props.linkCopied ? 'gap-1.5 px-3' : 'w-8',
					]}
					style={{
						'background-color': 'var(--color-surface-elevated)',
						'border-color': 'var(--color-border)',
						color: 'var(--color-text-secondary)',
					}}
					title="Share"
					aria-label={`Share ${props.game.title}`}
				>
					<Share2 size={16} />
					<Show when={props.linkCopied}>
						<span class="text-xs font-semibold">{props.linkCopied}</span>
					</Show>
				</button>
				<Show when={props.onClose}>
					{(closeFn) => (
						<button
							type="button"
							onClick={() => closeFn()()}
							class="modal-action-btn flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors outline-none"
							style={{
								'background-color': 'var(--color-surface-elevated)',
								'border-color': 'var(--color-border)',
								color: 'var(--color-text-secondary)',
							}}
							aria-label="Close modal"
						>
							<X size={18} />
						</button>
					)}
				</Show>
			</div>
		</div>
	);
}
