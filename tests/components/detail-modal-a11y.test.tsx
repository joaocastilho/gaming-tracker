import { fireEvent, render, screen } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/utils/routerBridge.js', () => ({
	goto: vi.fn(),
	getCurrentPageState: () => ({}),
	getCurrentPathname: () => '/',
	onUrlChange: () => () => {},
}));

vi.mock('#lib/utils/env.js', () => ({
	browser: true,
	dev: false,
}));

import DetailModal from '#lib/components/DetailModal.js';
import { gamesStore } from '#lib/stores/games.js';
import { modalStore } from '#lib/stores/modal.js';
import { windowSize } from '#lib/stores/window.js';
import { createCompletedGame } from '../helpers/factories';

const games = [
	createCompletedGame({ id: '1', title: 'Alpha' }),
	createCompletedGame({ id: '2', title: 'Bravo' }),
	createCompletedGame({ id: '3', title: 'Charlie' }),
];

async function tick(): Promise<void> {
	flush();
	await Promise.resolve();
	flush();
}

describe('DetailModal accessibility', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		gamesStore.initializeGames(games);
		modalStore.reset();
		windowSize.width = 1440;
		windowSize.height = 900;
	});

	afterEach(() => {
		modalStore.reset();
		windowSize.width = 1024;
		windowSize.height = 768;
		vi.useRealTimers();
		document.body.innerHTML = '';
	});

	it('keeps only one element with the modal title id', async () => {
		modalStore.openViewModal(games[1], games);
		const { container } = render(() => <DetailModal />);
		await tick();

		expect(container.querySelectorAll('[id="modal-title"]')).toHaveLength(0);
		const ids = Array.from(container.querySelectorAll('h1[id]')).map((el) => el.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('names the dialog after the active game', async () => {
		modalStore.openViewModal(games[1], games);
		render(() => <DetailModal />);
		await tick();

		expect(screen.getByRole('dialog', { name: 'Game details: Bravo' })).toBeInTheDocument();
	});

	it('moves focus into the dialog when it opens', async () => {
		modalStore.openViewModal(games[1], games);
		render(() => <DetailModal />);
		await tick();

		const dialog = screen.getByRole('dialog');
		expect(document.activeElement).toBe(dialog);
	});

	it('returns focus to the trigger when the dialog unmounts', async () => {
		const trigger = document.createElement('button');
		document.body.appendChild(trigger);
		trigger.focus();

		modalStore.openViewModal(games[1], games);
		const { unmount } = render(() => <DetailModal />);
		await tick();

		expect(document.activeElement).not.toBe(trigger);

		unmount();
		flush();
		expect(document.activeElement).toBe(trigger);
	});

	it('wraps Shift+Tab from the container back to the last control', async () => {
		modalStore.openViewModal(games[1], games);
		render(() => <DetailModal />);
		await tick();

		const dialog = screen.getByRole('dialog');
		dialog.focus();
		await fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });

		expect(dialog.contains(document.activeElement)).toBe(true);
		expect(document.activeElement).not.toBe(dialog);
	});

	it('omits the close button and renders a single integrated share button per card', async () => {
		modalStore.openViewModal(games[1], games);
		const { container } = render(() => <DetailModal />);
		await tick();

		expect(screen.queryByRole('button', { name: 'Close modal' })).not.toBeInTheDocument();

		const activeCard = container.querySelector('[data-continuum-pos="0"] .modal-content');
		const shareButtons = activeCard?.querySelectorAll('.modal-share-btn');
		expect(shareButtons).toHaveLength(1);
		expect(shareButtons?.[0]).toHaveAttribute('aria-label', 'Share Bravo');
		expect(shareButtons?.[0]?.className).not.toContain('rounded-full');
	});

	it('integrates edit and delete actions into the modal header instead of overlaying the cover art', async () => {
		const { editorStore } = await import('#lib/stores/editor.js');
		editorStore.setEditorModeFromSessionCheck(true);
		try {
			modalStore.openViewModal(games[1], games);
			const { container } = render(() => <DetailModal onEditGame={vi.fn()} onDeleteGame={vi.fn()} />);
			await tick();

			const activeCard = container.querySelector('[data-continuum-pos="0"] .modal-content');
			const coverContainer = activeCard?.querySelector('.modal-image-container');
			expect(coverContainer?.querySelector('[title="Edit game"]')).toBeNull();
			expect(coverContainer?.querySelector('[title="Delete game"]')).toBeNull();

			const headerActions = activeCard?.querySelector('.modal-header-actions');
			expect(headerActions?.querySelector('[title="Edit game"]')).toBeTruthy();
			expect(headerActions?.querySelector('[title="Delete game"]')).toBeTruthy();
			expect(headerActions?.querySelector('.modal-share-btn')).toBeTruthy();
		} finally {
			editorStore.setEditorModeFromSessionCheck(false);
		}
	});

	it('allows long titles to wrap cleanly with length tiers instead of shrinking onto a single line', async () => {
		const longGame = createCompletedGame({
			id: 'long-1',
			title: 'Star Wars: Knights of the Old Republic II - The Sith Lords',
			mainTitle: 'Star Wars: Knights of the Old Republic II - The Sith Lords',
		});
		gamesStore.initializeGames([longGame]);
		modalStore.openViewModal(longGame, [longGame]);

		const { container } = render(() => <DetailModal />);
		await tick();

		const titleSpan = container.querySelector('[data-continuum-pos="0"] .modal-title-text');
		expect(titleSpan).toBeTruthy();
		expect(titleSpan?.className).not.toContain('whitespace-nowrap');
		expect(titleSpan).toHaveAttribute('data-title-length', 'long');
	});
});
