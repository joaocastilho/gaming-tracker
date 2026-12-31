import { Pencil, Trash2, X } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createMemo, createSignal, onSettled, Show } from 'solid-js';
import { editorStore } from '#lib/stores/editor.js';
import { imageErrorStore } from '#lib/stores/imageErrors.js';
import { modalStore } from '#lib/stores/modal.js';
import { offlineStore } from '#lib/stores/offline.js';
import { windowSize } from '#lib/stores/window.js';
import type { Game } from '#lib/types/game.js';
import { browser } from '#lib/utils/env.js';
import { createGameSlug } from '#lib/utils/slugUtils.js';
import ModalHeader from './ModalHeader.js';
import ModalMetadata from './ModalMetadata.js';
import ModalRatings from './ModalRatings.js';
import './GameDetailCard.css';

export interface GameDetailCardProps {
	game: Game;
	onEditGame?: (game: Game) => void;
	onDeleteGame?: (game: Game) => void;
	onImageLoad?: () => void;
	onImageClick?: () => void;
}

const PLACEHOLDER_SRC = '/covers/placeholder_cover.webp';
const PLACEHOLDER_DETAIL_SRC = '/covers/placeholder_cover-detail.webp';
const OFFLINE_FALLBACK_DATA_URI =
	'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600"%3E%3Crect fill="%231a1a2e" width="400" height="600"/%3E%3Ctext x="200" y="300" text-anchor="middle" fill="%23666" font-family="sans-serif" font-size="14"%3EOffline%3C/text%3E%3C/svg%3E';

export default function GameDetailCard(props: GameDetailCardProps): JSX.Element {
	const [linkCopied, setLinkCopied] = createSignal('');
	let modalImageElement: HTMLImageElement | undefined;
	let copiedTimer: ReturnType<typeof setTimeout> | null = null;

	onSettled(() => () => {
		if (copiedTimer) clearTimeout(copiedTimer);
	});

	function showCopiedFeedback(label: string): void {
		setLinkCopied(label);
		if (copiedTimer) clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => {
			setLinkCopied('');
			copiedTimer = null;
		}, 2000);
	}

	const isOffline = createMemo(() => !offlineStore.isOnline);
	const isMobileViewport = createMemo(() => windowSize.width < 768);
	const hasMobileEditorActions = createMemo(
		() => isMobileViewport() && editorStore.editorMode && Boolean(props.onEditGame || props.onDeleteGame)
	);

	const detailImageSrc = createMemo(() => {
		if (isOffline()) return OFFLINE_FALLBACK_DATA_URI;
		const coverImage = props.game.coverImage;
		const src = (coverImage ? `/${coverImage}` : PLACEHOLDER_SRC).replace('.webp', '-detail.webp');
		return imageErrorStore.hasFailed(src) ? PLACEHOLDER_DETAIL_SRC : src;
	});

	async function shareGame(): Promise<void> {
		if (!browser || !props.game) return;
		const url = new URL(window.location.href);
		const slug = createGameSlug(props.game.title);
		url.searchParams.set('game', slug);
		const shareUrl = url.toString();
		const shareData = { title: props.game.title, url: shareUrl };

		try {
			if (navigator.share) {
				await navigator.share(shareData);
			} else {
				await navigator.clipboard.writeText(shareUrl);
				showCopiedFeedback('Copied');
			}
		} catch (error: unknown) {
			if (error instanceof DOMException && error.name === 'AbortError') return;
			showCopiedFeedback('Failed');
		}
	}

	function handleImageError(): void {
		if (!modalImageElement) return;
		const failedSrc = modalImageElement.currentSrc || modalImageElement.src;
		if (failedSrc && !failedSrc.includes('placeholder_cover')) {
			imageErrorStore.markFailed(failedSrc);
		}

		if (!failedSrc || !failedSrc.includes('placeholder_cover')) {
			modalImageElement.src = PLACEHOLDER_DETAIL_SRC;
		} else {
			modalImageElement.src = OFFLINE_FALLBACK_DATA_URI;
		}
	}

	return (
		<div class="modal-layout flex h-full min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain md:flex-row md:overflow-hidden">
			<div class="modal-image-container relative flex shrink-0 flex-col overflow-hidden md:h-auto md:w-[400px] md:min-h-0">
				<div class="modal-image-frame relative flex-1 bg-neutral-950 md:min-h-0">
					<button
						type="button"
						class="modal-cover-btn block h-full w-full border-0 bg-transparent p-0"
						onClick={() => props.onImageClick?.()}
						aria-label="View full screen"
						data-continuum-drag-handle=""
					>
						<img
							ref={(el) => {
								modalImageElement = el;
							}}
							src={detailImageSrc()}
							width={400}
							height={600}
							alt={`${props.game.title} cover`}
							class="modal-cover-image block h-full w-full cursor-pointer object-cover transition-transform select-none md:cursor-grab md:active:cursor-grabbing"
							loading="eager"
							draggable={false}
							onLoad={() => props.onImageLoad?.()}
							onError={handleImageError}
						/>
					</button>

					<Show when={isMobileViewport()}>
						<button
							type="button"
							class="modal-cover-close-btn"
							onClick={(e) => {
								e.stopPropagation();
								modalStore.closeModal();
							}}
							title="Close"
							aria-label="Close modal"
						>
							<X size={18} aria-hidden="true" />
						</button>
					</Show>

					<Show when={hasMobileEditorActions()}>
						<div class="modal-cover-editor-controls">
							<Show when={props.onEditGame}>
								{(editFn) => (
									<button
										type="button"
										class="modal-cover-editor-btn"
										onClick={(e) => {
											e.stopPropagation();
											modalStore.closeModal();
											editFn()(props.game);
										}}
										title="Edit game"
										aria-label={`Edit ${props.game.title}`}
									>
										<Pencil size={15} aria-hidden="true" />
									</button>
								)}
							</Show>
							<Show when={props.onDeleteGame}>
								{(deleteFn) => (
									<button
										type="button"
										class="modal-cover-editor-btn modal-cover-delete-btn"
										onClick={(e) => {
											e.stopPropagation();
											modalStore.closeModal();
											deleteFn()(props.game);
										}}
										title="Delete game"
										aria-label={`Delete ${props.game.title}`}
									>
										<Trash2 size={15} aria-hidden="true" />
									</button>
								)}
							</Show>
						</div>
					</Show>
				</div>
			</div>

			<div class="modal-details-wrapper flex flex-1 flex-col min-h-0 max-h-full">
				<div class="modal-details-section flex-1 overflow-y-auto px-5 pb-5 md:flex md:flex-col md:px-7 md:pb-6 lg:px-8 lg:pt-8 lg:pb-5">
					<ModalHeader
						game={props.game}
						onShare={() => void shareGame()}
						linkCopied={linkCopied()}
						onEdit={
							!isMobileViewport() && editorStore.editorMode && props.onEditGame
								? () => {
										modalStore.closeModal();
										props.onEditGame?.(props.game);
									}
								: undefined
						}
						onDelete={
							!isMobileViewport() && editorStore.editorMode && props.onDeleteGame
								? () => {
										modalStore.closeModal();
										props.onDeleteGame?.(props.game);
									}
								: undefined
						}
					/>
					<ModalMetadata game={props.game} />
					<ModalRatings game={props.game} />
				</div>
			</div>
		</div>
	);
}
