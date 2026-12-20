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
	getCurrentPathname: () => '/library',
	onUrlChange: () => () => {},
}));

vi.mock('#lib/utils/env.js', () => ({
	browser: true,
	dev: false,
}));

import ModalMetadata from '#lib/components/detail-modal/ModalMetadata.js';
import GameCardBadges from '#lib/components/game-card/GameCardBadges.js';
import CollectionIndexDialog from '#lib/components/parallax/CollectionIndexDialog.js';
import { filtersStore } from '#lib/stores/filters.js';
import { gamesStore } from '#lib/stores/games.js';
import { modalStore } from '#lib/stores/modal.js';
import { transformGameData } from '#lib/utils/dataTransformer.js';
import { extractFilterOptions } from '#lib/utils/filterOptions.js';
import { filterGamesWithBaseFilters } from '#lib/utils/filtering.js';
import { GameSchema } from '#lib/validation/game.js';
import { createCompletedGame, createTestGame } from './helpers/factories';

describe('DLC support', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		filtersStore.resetAllFilters();
	});

	afterEach(() => {
		modalStore.reset();
		filtersStore.resetAllFilters();
	});

	it('defaults dlc to No in transformGameData when omitted', () => {
		const transformed = transformGameData({
			title: 'Hollow Knight',
			platform: 'PC',
			year: 2017,
			genre: 'Metroidvania',
			status: 'Planned',
			coverImage: 'covers/hollow-knight.webp',
			playtime: '30h 0m',
		});
		expect(transformed.dlc).toBe('No');
	});

	it('preserves dlc: Yes in transformGameData and validates in GameSchema', () => {
		const dlcGame = createCompletedGame({
			id: 'phantom-liberty',
			title: 'Cyberpunk 2077: Phantom Liberty',
			ratingPresentation: 8,
			ratingStory: 7,
			ratingGameplay: 7,
			score: 15,
			finishedDate: '2024-01-19T00:00:00.000Z',
			dlc: 'Yes',
		});

		expect(GameSchema.safeParse(dlcGame).success).toBe(true);
		const transformed = transformGameData(dlcGame as unknown as Record<string, unknown>);
		expect(transformed.dlc).toBe('Yes');
	});

	it('filters games by dlc and extracts dlc filter options', () => {
		const baseGame = createTestGame({ id: 'base-game', title: 'The Witcher 3', dlc: 'No' });
		const dlcGame = createTestGame({ id: 'dlc-game', title: 'The Witcher 3: Blood and Wine', dlc: 'Yes' });

		const options = extractFilterOptions([baseGame, dlcGame]);
		expect(options.dlc).toEqual(['Yes', 'No']);

		const filtered = filterGamesWithBaseFilters([baseGame, dlcGame], {
			searchTerm: '',
			platforms: [],
			genres: [],
			statuses: [],
			tiers: [],
			coOp: [],
			dlc: ['Yes'],
		});
		expect(filtered.map((g) => g.id)).toEqual(['dlc-game']);
	});

	it('renders a clickable DLC icon badge on GameCardBadges that toggles the dlc filter', async () => {
		const dlcGame = createTestGame({ id: 'dlc-card', title: 'Outlast: Whistleblower', dlc: 'Yes' });
		const regularGame = createTestGame({ id: 'reg-card', title: 'Outlast', dlc: 'No' });

		const { unmount } = render(() => <GameCardBadges game={dlcGame} />);
		flush();

		const dlcBtn = screen.getByRole('button', { name: /filter by dlc/i });
		expect(dlcBtn).toBeTruthy();
		await fireEvent.click(dlcBtn);
		flush();
		expect(filtersStore.selectedDlc).toEqual(['Yes']);
		unmount();

		render(() => <GameCardBadges game={regularGame} />);
		flush();
		expect(screen.queryByRole('button', { name: /filter by dlc/i })).toBeNull();
	});

	it('renders a clickable DLC pill on ModalMetadata that filters the library', async () => {
		const dlcGame = createCompletedGame({ id: 'dlc-modal', title: 'The Last of Us: Left Behind', dlc: 'Yes' });
		gamesStore.initializeGames([dlcGame], { persist: false });
		modalStore.openViewModal(dlcGame, [dlcGame]);

		render(() => <ModalMetadata game={dlcGame} />);
		flush();

		const dlcBtn = screen.getByRole('button', { name: /filter library by dlc/i });
		await fireEvent.click(dlcBtn);
		flush();

		expect(modalStore.isOpen).toBe(false);
		expect(filtersStore.selectedDlc).toEqual(['Yes']);
		expect(navMocks.navigateTo).toHaveBeenCalledWith('library', expect.any(Object));
	});

	it('shows the DLC symbol on Now Playing cards in CollectionIndexDialog', () => {
		gamesStore.initializeGames(
			[
				createTestGame({
					id: 'dlc-playing',
					title: 'Cyberpunk 2077: Phantom Liberty',
					status: 'Playing',
					dlc: 'Yes',
				}),
				createTestGame({
					id: 'regular-playing',
					title: 'BioShock 2',
					status: 'Playing',
					dlc: 'No',
				}),
			],
			{ persist: false }
		);

		const { container } = render(() => (
			<CollectionIndexDialog open={true} initialSection="playing" onClose={vi.fn()} />
		));
		flush();

		const cards = Array.from(container.querySelectorAll('.index-playing-card'));
		expect(cards).toHaveLength(2);
		const dlcCard = cards.find((c) => c.textContent?.includes('Phantom Liberty'));
		const regularCard = cards.find((c) => c.textContent?.includes('BioShock 2'));

		expect(dlcCard?.querySelector('[title="DLC"]')).toBeTruthy();
		expect(regularCard?.querySelector('[title="DLC"]')).toBeNull();
	});
});
