import type { JSX } from '@solidjs/web';
import { createEffect, createSignal, Show, untrack } from 'solid-js';
import { editorStore } from '#lib/stores/editor.js';
import { dev } from '#lib/utils/env.js';
import './LoginModal.css';

export interface LoginModalProps {
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

function isOutsideDialog(event: MouseEvent, dialog: HTMLDialogElement): boolean {
	const r = dialog.getBoundingClientRect();
	if (r.width === 0 && r.height === 0) return event.target === dialog;
	return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
}

export default function LoginModal(props: LoginModalProps): JSX.Element {
	const [dialogEl, setDialogEl] = createSignal<HTMLDialogElement | null>(null);
	const [username, setUsername] = createSignal('');
	const [password, setPassword] = createSignal('');
	let pressedOutside = false;

	createEffect(
		() => ({ el: dialogEl(), open: Boolean(props.open) }),
		({ el, open }) => {
			if (open) {
				setUsername('');
				setPassword('');
				untrack(() => editorStore.clearLoginError());
			}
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

	function closeModal(): void {
		if (editorStore.loginPending) return;
		props.onOpenChange?.(false);
	}

	function handleDialogCancel(event: Event): void {
		event.preventDefault();
		closeModal();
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
			closeModal();
		}
		pressedOutside = false;
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape' && typeof dialogEl()?.showModal !== 'function') {
			event.preventDefault();
			closeModal();
		}
	}

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!username() || !password() || editorStore.loginPending) return;

		const ok = await editorStore.login(username(), password());
		if (ok) {
			props.onOpenChange?.(false);
		}
	}

	function enableDevMode(): void {
		editorStore.setEditorModeFromSessionCheck(true);
		props.onOpenChange?.(false);
	}

	return (
		<Show when={props.open}>
			<dialog
				ref={setDialogEl}
				class="login-modal"
				aria-labelledby="login-title"
				aria-describedby="login-description"
				{...({ closedby: 'any' } as Record<string, string>)}
				onCancel={handleDialogCancel}
				onPointerDown={handlePointerDown}
				onPointerUp={handlePointerUp}
				onKeyDown={handleKeydown}
			>
				<h1 id="login-title">Owner Login</h1>
				<p id="login-description" class="hint">
					Sign in to enable editor mode.
				</p>
				<form onSubmit={(e) => void handleSubmit(e)}>
					<label>
						<span>Username</span>
						<input
							type="text"
							value={username()}
							onInput={(e) => setUsername(e.currentTarget.value)}
							autocomplete="username"
							required
							autofocus
							placeholder="Username"
						/>
					</label>
					<label>
						<span>Password</span>
						<input
							type="password"
							value={password()}
							onInput={(e) => setPassword(e.currentTarget.value)}
							autocomplete="current-password"
							required
							placeholder="Password"
						/>
					</label>

					<Show when={editorStore.loginError}>
						<div class="error" role="alert">
							{editorStore.loginError}
						</div>
					</Show>

					<div class="actions">
						<button type="button" class="secondary" onClick={closeModal} disabled={editorStore.loginPending}>
							Cancel
						</button>
						<button type="submit" class="primary" disabled={editorStore.loginPending}>
							{editorStore.loginPending ? 'Signing in...' : 'Sign in'}
						</button>
					</div>

					<Show when={dev}>
						<button type="button" class="dev-mode-btn" onClick={enableDevMode}>
							🛠️ Enable Dev Mode (skip login)
						</button>
					</Show>
				</form>
			</dialog>
		</Show>
	);
}
