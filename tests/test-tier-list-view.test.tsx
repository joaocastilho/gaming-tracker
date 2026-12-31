import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { editorStore } from '#lib/stores/editor.js';
import TierListView from '#lib/views/TierListView.js';
import { createCompletedGame, createTestGame } from './helpers/factories.js';

describe('TierListView', () => {
	afterEach(() => {
		cleanup();
	});

	it('renders empty state when no games have tiers', () => {
		const untiered = [createTestGame({ id: 'u1', title: 'Untiered Game', tier: null })];
		render(() => <TierListView filteredGames={untiered} />);
		flush();

		expect(screen.getByText('No tiered games found')).toBeTruthy();
	});

	it('groups games into S-E tiers, hides empty tiers, and displays accurate game counts', () => {
		const games = [
			createCompletedGame({ id: 's1', title: 'Masterpiece One', tier: 'S - Masterpiece' }),
			createCompletedGame({ id: 's2', title: 'Masterpiece Two', tier: 'S - Masterpiece' }),
			createCompletedGame({ id: 'b1', title: 'Great Game', tier: 'B - Great' }),
			createTestGame({ id: 'p1', title: 'Untiered Planned', tier: null }),
		];

		render(() => <TierListView filteredGames={games} />);
		flush();

		const headerEls = Array.from(document.querySelectorAll('.tier-header'));
		const headers = headerEls.map((el) => el.textContent?.replace(/\s+/g, ' ').trim());
		expect(headers).toEqual(['S - Masterpiece 2 games', 'B - Great 1 game']);
		for (const el of headerEls) {
			expect(el.tagName).toBe('H2');
		}

		expect(screen.getByText('Masterpiece One')).toBeTruthy();
		expect(screen.getByText('Masterpiece Two')).toBeTruthy();
		expect(screen.getByText('Great Game')).toBeTruthy();
		expect(screen.queryByText('Untiered Planned')).toBeNull();
	});

	it('invokes onOpenModal with the clicked game and ordered tier games list', () => {
		const onOpenModal = vi.fn();
		const sGame = createCompletedGame({ id: 's1', title: 'S Tier Hit', tier: 'S - Masterpiece' });
		const aGame = createCompletedGame({ id: 'a1', title: 'A Tier Hit', tier: 'A - Amazing' });

		render(() => <TierListView filteredGames={[aGame, sGame]} onOpenModal={onOpenModal} />);
		flush();

		const card = screen.getByText('S Tier Hit').closest('.game-card');
		expect(card).toBeTruthy();
		if (card) {
			fireEvent.click(card);
		}

		expect(onOpenModal).toHaveBeenCalledTimes(1);
		expect(onOpenModal).toHaveBeenCalledWith(sGame, [sGame, aGame]);
	});

	it('renders every game in a large tier upfront so jumping to lower tiers never shifts layout mid-scroll', () => {
		const bGames = Array.from({ length: 28 }, (_, i) =>
			createCompletedGame({ id: `b-${i}`, title: `B Game ${i}`, tier: 'B - Great' })
		);
		const eGame = createCompletedGame({ id: 'e-1', title: 'E Game 1', tier: 'E - Bad' });

		const { container } = render(() => <TierListView filteredGames={[...bGames, eGame]} />);
		flush();

		expect(container.querySelectorAll('#tier-b .game-card')).toHaveLength(28);
		expect(container.querySelector('#tier-b .sentinel')).toBeNull();
		expect(container.querySelector('#tier-e')).toBeTruthy();
	});

	it('forwards onEditGame and onDeleteGame to tier list cards without opening the detail modal', () => {
		const onOpenModal = vi.fn();
		const onEditGame = vi.fn();
		const onDeleteGame = vi.fn();
		const sGame = createCompletedGame({ id: 's1', title: 'S Tier Hit', tier: 'S - Masterpiece' });

		const editorSpy = vi.spyOn(editorStore, 'editorMode', 'get').mockReturnValue(true);
		try {
			render(() => (
				<TierListView
					filteredGames={[sGame]}
					onOpenModal={onOpenModal}
					onEditGame={onEditGame}
					onDeleteGame={onDeleteGame}
				/>
			));
			flush();

			fireEvent.click(screen.getByRole('button', { name: 'Edit S Tier Hit' }));
			fireEvent.click(screen.getByRole('button', { name: 'Delete S Tier Hit' }));
			flush();

			expect(onEditGame).toHaveBeenCalledWith(sGame);
			expect(onDeleteGame).toHaveBeenCalledWith(sGame);
			expect(onOpenModal).not.toHaveBeenCalled();
		} finally {
			editorSpy.mockRestore();
		}
	});
});
