import { render } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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

import { gamesStore } from '#lib/stores/games.js';
import HomePage from '../src/pages/HomePage.js';
import { createTestGame } from './helpers/factories';

describe('HomePage Now Playing co-op indicator', () => {
	beforeEach(() => {
		gamesStore.initializeGames(
			[
				createTestGame({
					id: 'path-of-exile-2',
					title: 'Path of Exile 2',
					status: 'Playing',
					coOp: 'Yes',
					platform: 'PC',
					genre: 'RPG',
					year: 2026,
				}),
				createTestGame({
					id: 'bioshock-2',
					title: 'BioShock 2',
					status: 'Playing',
					coOp: 'No',
					dlc: 'Yes',
					platform: 'PC',
					genre: 'Shooter',
					year: 2010,
				}),
			],
			{ persist: false }
		);
	});

	it('renders the co-op symbol inside Now Playing cards that support co-op and omits it otherwise', () => {
		const { container } = render(() => <HomePage />);
		flush();

		const cards = Array.from(container.querySelectorAll('.np-card'));
		expect(cards).toHaveLength(2);

		const poeCard = cards.find((c) => c.textContent?.includes('Path of Exile 2'));
		const bioshockCard = cards.find((c) => c.textContent?.includes('BioShock 2'));

		expect(poeCard?.querySelector('.np-meta-right .chip-coop[title="Co-op Available"]')).toBeTruthy();
		expect(poeCard?.querySelector('.np-meta-right .chip-dlc')).toBeNull();
		expect(bioshockCard?.querySelector('.np-meta-right .chip-coop[title="Co-op Available"]')).toBeNull();
		expect(bioshockCard?.querySelector('.np-meta-right .chip-dlc')?.textContent?.trim()).toBe('DLC');
		expect(bioshockCard?.querySelector('.np-meta-right .chip-neutral')?.textContent?.trim()).toBe('2010');
	});
});
