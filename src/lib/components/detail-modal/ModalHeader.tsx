import { Check, Pencil, Share2, Trash2 } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createMemo, createUniqueId, Show } from 'solid-js';
import type { Game } from '#lib/types/game.js';
import './ModalHeader.css';

export interface ModalHeaderProps {
	game: Game;
	onShare?: () => void;
	linkCopied?: string;
	onEdit?: () => void;
	onDelete?: () => void;
}

type TitleLengthTier = 'short' | 'medium' | 'long';

function getTitleLengthTier(title: string): TitleLengthTier {
	const len = title.trim().length;
	if (len > 40) return 'long';
	if (len > 24) return 'medium';
	return 'short';
}

export default function ModalHeader(props: ModalHeaderProps): JSX.Element {
	const titleId = createUniqueId();
	const titleLengthTier = createMemo<TitleLengthTier>(() => getTitleLengthTier(props.game.mainTitle));
	const hasEditorActions = createMemo(() => Boolean(props.onEdit || props.onDelete));

	return (
		<div class={['modal-header-row mb-3 pt-4 md:pt-6 lg:mb-3.5 lg:pt-0', { 'has-editor-actions': hasEditorActions() }]}>
			<h1 id={titleId} class="modal-title flex min-w-0 flex-1 flex-col" style={{ color: 'var(--color-text-primary)' }}>
				<span class="modal-title-text font-semibold" data-title-length={titleLengthTier()}>
					{props.game.mainTitle}
				</span>
				<Show when={props.game.subtitle}>
					<span
						class="modal-subtitle-text mt-0.5 text-sm font-semibold md:text-base"
						style={{ 'line-height': '1.25', color: 'var(--color-text-secondary)' }}
					>
						{props.game.subtitle}
					</span>
				</Show>
			</h1>

			<Show when={props.onEdit || props.onDelete || props.onShare}>
				<div class="modal-header-actions">
					<Show when={props.onEdit}>
						{(editFn) => (
							<button
								type="button"
								onClick={(e) => {
									e.stopPropagation();
									editFn()();
								}}
								class="modal-action-btn"
								title="Edit game"
								aria-label={`Edit ${props.game.title}`}
							>
								<Pencil size={15} aria-hidden="true" />
							</button>
						)}
					</Show>
					<Show when={props.onDelete}>
						{(deleteFn) => (
							<button
								type="button"
								onClick={(e) => {
									e.stopPropagation();
									deleteFn()();
								}}
								class="modal-action-btn modal-delete-btn"
								title="Delete game"
								aria-label={`Delete ${props.game.title}`}
							>
								<Trash2 size={15} aria-hidden="true" />
							</button>
						)}
					</Show>
					<Show when={props.onShare}>
						{(shareFn) => (
							<button
								type="button"
								onClick={(e) => {
									e.stopPropagation();
									shareFn()();
								}}
								class={['modal-share-btn', { 'is-copied': Boolean(props.linkCopied) }]}
								title={props.linkCopied || 'Share'}
								aria-label={`Share ${props.game.title}`}
							>
								<Show when={props.linkCopied === 'Copied'} fallback={<Share2 size={16} aria-hidden="true" />}>
									<Check size={16} aria-hidden="true" />
								</Show>
								<Show when={props.linkCopied}>
									<span class="modal-share-toast" role="status" aria-live="polite">
										{props.linkCopied}
									</span>
								</Show>
							</button>
						)}
					</Show>
				</div>
			</Show>
		</div>
	);
}
