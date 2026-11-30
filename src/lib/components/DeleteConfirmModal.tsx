import type { JSX } from '@solidjs/web';
import { createEffect, createSignal, Show } from 'solid-js';
import { editorStore } from '#lib/stores/editor.js';
import { gamesStore } from '#lib/stores/games.js';
import type { Game } from '#lib/types/game.js';
import { dev } from '#lib/utils/env.js';
import './DeleteConfirmModal.css';

export interface DeleteConfirmModalProps {
	game: Game | null;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	onConfirm?: () => void;
	onCancel?: () => void;
}

function isOutsideDialog(event: MouseEvent, dialog: HTMLDialogElement): boolean {
	const r = dialog.getBoundingClientRect();
	if (r.width === 0 && r.height === 0) return event.target === dialog;
	return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
}

export default function DeleteConfirmModal(props: DeleteConfirmModalProps): JSX.Element {
	const [dialogEl, setDialogEl] = createSignal<HTMLDialogElement | null>(null);
	let pressedOutside = false;

	createEffect(
		() => ({ el: dialogEl(), open: Boolean(props.open && props.game) }),
		({ el, open }) => {
			if (!el) return;
			if (open) {
				if (!el.open) {
					if (typeof el.showModal === 'function') {
						el.showModal();
					} else {
						el.setAttribute('open', '');
					}
				}
			} else if (el.open) {
				if (typeof el.close === 'function') {
					el.close();
				} else {
					el.removeAttribute('open');
				}
			}
		}
	);

	async function handleConfirm(): Promise<void> {
		if (props.game) {
			editorStore.deletePendingGame(props.game.id);
			if (dev) {
				await editorStore.saveLocally(gamesStore.games);
			}
		}
		props.onOpenChange?.(false);
		props.onConfirm?.();
	}

	function handleCancel(): void {
		props.onOpenChange?.(false);
		props.onCancel?.();
	}

	function handleDialogCancel(event: Event): void {
		event.preventDefault();
		handleCancel();
	}

	function handlePointerDown(event: PointerEvent): void {
		const el = dialogEl();
		if (!el || 'closedBy' in HTMLDialogElement.prototype) return;
		pressedOutside = isOutsideDialog(event, el);
	}

	function handlePointerUp(event: PointerEvent): void {
		const el = dialogEl();
		if (!el || 'closedBy' in HTMLDialogElement.prototype) return;
		if (pressedOutside && isOutsideDialog(event, el)) {
			handleCancel();
		}
		pressedOutside = false;
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape' && typeof dialogEl()?.showModal !== 'function') {
			event.preventDefault();
			handleCancel();
		}
	}

	return (
		<Show when={props.open && props.game}>
			{(game) => (
				<dialog
					ref={setDialogEl}
					class="delete-modal"
					aria-labelledby="delete-title"
					aria-describedby="delete-description"
					{...({ closedby: 'any' } as Record<string, string>)}
					onCancel={handleDialogCancel}
					onPointerDown={handlePointerDown}
					onPointerUp={handlePointerUp}
					onKeyDown={handleKeydown}
				>
					<h1 id="delete-title">Delete Game?</h1>
					<p id="delete-description">
						Are you sure you want to delete <strong>{game().title}</strong>? This action will be applied when you save
						your changes.
					</p>

					<div class="actions">
						<button type="button" class="secondary" autofocus onClick={handleCancel}>
							Cancel
						</button>
						<button type="button" class="danger" onClick={() => void handleConfirm()}>
							Delete
						</button>
					</div>
				</dialog>
			)}
		</Show>
	);
}
