import { fireEvent, render, screen } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const navMocks = vi.hoisted(() => ({
	navigateTo: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('#lib/utils/navigationUtils.js', () => ({
	navigateTo: navMocks.navigateTo,
}));

vi.mock('#lib/utils/routerBridge.js', () => ({
	goto: vi.fn(),
	getCurrentPageState: () => ({}),
	getCurrentPathname: () => '/completed',
	onUrlChange: () => () => {},
}));

vi.mock('#lib/utils/env.js', () => ({
	browser: true,
	dev: false,
}));

import DetailModal from '#lib/components/DetailModal.js';
import ModalMetadata from '#lib/components/detail-modal/ModalMetadata.js';
import CollectionIndexDialog from '#lib/components/parallax/CollectionIndexDialog.js';
import { editorStore } from '#lib/stores/editor.js';
import { filtersStore } from '#lib/stores/filters.js';
import { gamesStore } from '#lib/stores/games.js';
import { modalStore } from '#lib/stores/modal.js';
import { windowSize } from '#lib/stores/window.js';
import { createCompletedGame, createTestGame } from './helpers/factories';

describe('ModalMetadata clickable platform & genre filtering', () => {
	const game = createCompletedGame({
		id: 'hollow-knight',
		title: 'Hollow Knight',
		platform: 'PC',
		genre: 'Metroidvania',
		coOp: 'Yes',
	});

	beforeEach(() => {
		vi.clearAllMocks();
		gamesStore.initializeGames([game]);
		filtersStore.resetAllFilters();
		filtersStore.setSearchTerm('Hollow');
		modalStore.openViewModal(game, [game]);
	});

	afterEach(() => {
		modalStore.reset();
		filtersStore.resetAllFilters();
	});

	it('filters the library by platform and closes the modal when platform badge is clicked', async () => {
		render(() => <ModalMetadata game={game} />);
		flush();

		const platformBtn = screen.getByRole('button', { name: /filter library by platform: pc/i });
		await fireEvent.click(platformBtn);
		flush();

		expect(modalStore.isOpen).toBe(false);
		expect(filtersStore.selectedPlatforms).toEqual(['PC']);
		expect(filtersStore.selectedGenres).toEqual([]);
		expect(filtersStore.searchQuery).toBe('');
		expect(navMocks.navigateTo).toHaveBeenCalledWith('library', expect.any(Object));
	});

	it('filters the library by genre and closes the modal when genre badge is clicked', async () => {
		render(() => <ModalMetadata game={game} />);
		flush();

		const genreBtn = screen.getByRole('button', { name: /filter library by genre: metroidvania/i });
		await fireEvent.click(genreBtn);
		flush();

		expect(modalStore.isOpen).toBe(false);
		expect(filtersStore.selectedGenres).toEqual(['Metroidvania']);
		expect(filtersStore.selectedPlatforms).toEqual([]);
		expect(filtersStore.searchQuery).toBe('');
		expect(navMocks.navigateTo).toHaveBeenCalledWith('library', expect.any(Object));
	});
});

describe('Now Playing co-op symbol in CollectionIndexDialog', () => {
	beforeEach(() => {
		gamesStore.initializeGames([
			createTestGame({
				id: 'poe-2',
				title: 'Path of Exile 2',
				status: 'Playing',
				coOp: 'Yes',
				platform: 'PC',
				genre: 'RPG',
			}),
			createTestGame({
				id: 'bioshock-2',
				title: 'BioShock 2',
				status: 'Playing',
				coOp: 'No',
				platform: 'PC',
				genre: 'Shooter',
			}),
		]);
	});

	it('shows the co-op symbol on Now Playing cards that support co-op', () => {
		const { container } = render(() => (
			<CollectionIndexDialog open={true} initialSection="playing" onClose={vi.fn()} />
		));
		flush();

		const cards = Array.from(container.querySelectorAll('.index-playing-card'));
		expect(cards).toHaveLength(2);
		const poeCard = cards.find((c) => c.textContent?.includes('Path of Exile 2'));
		const bioshockCard = cards.find((c) => c.textContent?.includes('BioShock 2'));

		expect(poeCard?.querySelector('[title="Co-op Available"]')).toBeTruthy();
		expect(bioshockCard?.querySelector('[title="Co-op Available"]')).toBeNull();
	});
});

describe('DetailModal mobile edit/delete placement', () => {
	const game = createCompletedGame({ id: 'g1', title: 'Hollow Knight' });

	beforeEach(() => {
		gamesStore.initializeGames([game]);
		modalStore.reset();
		editorStore.setEditorModeFromSessionCheck(true);
	});

	afterEach(() => {
		editorStore.setEditorModeFromSessionCheck(false);
		modalStore.reset();
		windowSize.width = 1024;
		windowSize.height = 768;
	});

	it('places edit and delete buttons on the cover overlay on mobile so the header title stays on a single row', async () => {
		windowSize.width = 390;
		windowSize.height = 844;
		modalStore.openViewModal(game, [game]);

		const { container } = render(() => <DetailModal onEditGame={vi.fn()} onDeleteGame={vi.fn()} />);
		flush();
		await Promise.resolve();
		flush();

		const activeCard = container.querySelector('[data-continuum-pos="0"] .modal-content');
		const headerRow = activeCard?.querySelector('.modal-header-row');
		const coverOverlay = activeCard?.querySelector('.modal-cover-editor-controls');

		expect(coverOverlay?.querySelector('[title="Edit game"]')).toBeTruthy();
		expect(coverOverlay?.querySelector('[title="Delete game"]')).toBeTruthy();
		expect(headerRow?.classList.contains('has-editor-actions')).toBe(false);
		expect(headerRow?.querySelector('[title="Edit game"]')).toBeNull();
		expect(headerRow?.querySelector('.modal-share-btn')).toBeTruthy();
	});
});
