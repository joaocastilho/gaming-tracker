import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gamesStore } from '#lib/stores/games.js';
import { modalStore } from '#lib/stores/modal.js';
import WrappedPage from '../src/pages/WrappedPage.js';
import { createCompletedGame } from './helpers/factories.js';

const navMocks = vi.hoisted(() => ({
	goto: vi.fn(),
}));

vi.mock('#lib/utils/routerBridge.js', () => ({
	goto: navMocks.goto,
	getCurrentPageState: () => ({}),
	getCurrentPathname: () => '/wrapped/2026',
	onUrlChange: () => () => {},
}));

describe('WrappedPage', () => {
	const sample2026Games = [
		createCompletedGame({
			id: 'oot',
			title: 'The Legend of Zelda: Ocarina of Time',
			finishedDate: '2026-01-03T00:00:00.000Z',
			playtime: '38h 8m',
			genre: 'Action Adventure',
			platform: 'N64',
			score: 16,
			tier: 'B - Great',
			ratingPresentation: 9,
			ratingStory: 7,
			ratingGameplay: 8,
			year: 1998,
		}),
		createCompletedGame({
			id: 'alan-wake-2',
			title: 'Alan Wake 2',
			finishedDate: '2026-08-02T00:00:00.000Z',
			playtime: '26h 29m',
			genre: 'Horror',
			platform: 'PC',
			score: 17,
			tier: 'A - Amazing',
			ratingPresentation: 10,
			ratingStory: 8,
			ratingGameplay: 7,
			year: 2023,
		}),
		createCompletedGame({
			id: 'bioshock-infinite',
			title: 'BioShock Infinite',
			finishedDate: '2026-12-30T00:00:00.000Z',
			playtime: '15h 30m',
			genre: 'Shooter',
			platform: 'PC',
			score: 17,
			tier: 'A - Amazing',
			ratingPresentation: 10,
			ratingStory: 8,
			ratingGameplay: 7,
			year: 2013,
		}),
	];

	beforeEach(() => {
		vi.clearAllMocks();
		gamesStore.initializeGames(sample2026Games, { persist: false });
	});

	afterEach(() => {
		cleanup();
		modalStore.reset();
	});

	it('renders the 2026 Wrapped intro and navigates across all 8 slides', async () => {
		render(() => <WrappedPage />);
		flush();

		expect(screen.getByText('2026')).toBeInTheDocument();
		expect(screen.getByText('WRAPPED')).toBeInTheDocument();
		expect(screen.getByText(/1 \/ 8/)).toBeInTheDocument();

		await fireEvent.click(screen.getByRole('button', { name: /start your 2026 wrapped/i }));
		flush();
		expect(screen.getByText(/3 games/i)).toBeInTheDocument();

		// Jump to Timeline Reel (slide 4 / index 3) and verify tier color class
		await fireEvent.click(screen.getByRole('tab', { name: /slide 4/i }));
		flush();
		expect(document.querySelector('.wrapped-tier-pill.tier-b')).toBeInTheDocument();

		// Jump directly to Crown Jewels slide (slide 5 / index 4)
		await fireEvent.click(screen.getByRole('tab', { name: /slide 5/i }));
		flush();
		expect(screen.getByText(/crown jewels/i)).toBeInTheDocument();
		expect(screen.getByText('Alan Wake 2')).toBeInTheDocument();
		expect(document.querySelector('.wrapped-tier-badge.tier-a')).toBeInTheDocument();
		expect(document.querySelector('.wrapped-tier-chip.tier-a')).toBeInTheDocument();

		// Jump directly to Shareable Poster slide (slide 8 / index 7)
		await fireEvent.click(screen.getByRole('tab', { name: /slide 8/i }));
		flush();
		expect(screen.getByText('2026 WRAPPED')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: /copy shareable link/i })).toBeInTheDocument();
	});

	it('copies the shareable /wrapped/2026 URL when Share is clicked', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, 'clipboard', {
			configurable: true,
			value: { writeText },
		});

		render(() => <WrappedPage />);
		flush();

		await fireEvent.click(screen.getByRole('button', { name: /share 2026 wrapped link/i }));
		flush();

		expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/wrapped\/2026$/));
		expect(screen.getByText('Copied!')).toBeInTheDocument();
	});

	it('opens DetailModal when clicking a game inside Wrapped', async () => {
		const openSpy = vi.spyOn(modalStore, 'openViewModal');
		render(() => <WrappedPage />);
		flush();

		await fireEvent.click(screen.getByRole('tab', { name: /slide 8/i }));
		flush();

		await fireEvent.click(screen.getAllByRole('button', { name: /alan wake 2/i })[0]);
		flush();

		expect(openSpy).toHaveBeenCalledTimes(1);
	});

	it('navigates to latest played games and the main website', async () => {
		render(() => <WrappedPage />);
		flush();

		await fireEvent.click(screen.getByRole('button', { name: /go to gaming tracker main website/i }));
		expect(navMocks.goto).toHaveBeenCalledWith('/');

		await fireEvent.click(screen.getByRole('tab', { name: /slide 8/i }));
		flush();

		await fireEvent.click(screen.getByRole('button', { name: /latest played games/i }));
		expect(navMocks.goto).toHaveBeenCalledWith('/completed');

		await fireEvent.click(screen.getByRole('button', { name: /^main website$/i }));
		expect(navMocks.goto).toHaveBeenCalledWith('/');
	});

	it('auto-advances slides when playing and stops when paused', async () => {
		vi.useFakeTimers();
		try {
			render(() => <WrappedPage />);
			flush();

			expect(screen.getByText(/1 \/ 8/)).toBeInTheDocument();

			vi.advanceTimersByTime(4400);
			flush();
			expect(document.querySelector('.wrapped-slide-frame.is-exiting')).toBeInTheDocument();

			vi.advanceTimersByTime(400);
			flush();
			expect(screen.getByText(/2 \/ 8/)).toBeInTheDocument();
			expect(document.querySelector('.wrapped-slide-frame.is-exiting')).toBeNull();

			// On Slide 2, cards start hidden and reveal one by one as elapsedMs advances
			const statCards = Array.from(document.querySelectorAll('.big-stat-card'));
			expect(statCards[0]?.classList.contains('is-revealed')).toBe(false);
			expect(statCards[1]?.classList.contains('is-revealed')).toBe(false);

			vi.advanceTimersByTime(550);
			flush();
			expect(statCards[0]?.classList.contains('is-revealed')).toBe(true);
			expect(statCards[1]?.classList.contains('is-revealed')).toBe(false);

			vi.advanceTimersByTime(1050);
			flush();
			expect(statCards[1]?.classList.contains('is-revealed')).toBe(true);

			await fireEvent.click(screen.getByRole('button', { name: /pause auto-play/i }));
			flush();

			vi.advanceTimersByTime(20000);
			flush();
			expect(screen.getByText(/2 \/ 8/)).toBeInTheDocument();

			// Manual navigation while paused shows the slide fully instead of a blank one
			await fireEvent.click(screen.getByRole('tab', { name: /slide 5/i }));
			flush();
			const crowns = Array.from(document.querySelectorAll('.crown-card'));
			expect(crowns.length).toBeGreaterThan(0);
			expect(crowns.every((el) => el.classList.contains('is-revealed'))).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});
});
