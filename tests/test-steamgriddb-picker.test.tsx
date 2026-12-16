import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameEditorModal from '#lib/components/GameEditorModal.js';
import SteamGridDBPickerModal from '#lib/components/game-editor/SteamGridDBPickerModal.js';
import type { Game } from '#lib/types/game.js';

vi.mock('#lib/stores/editor.js', () => ({
	editorStore: {
		get editorMode() {
			return true;
		},
		addPendingGame: vi.fn(),
		editPendingGame: vi.fn(),
		saveLocally: vi.fn().mockResolvedValue(true),
	},
}));

vi.mock('#lib/stores/games.js', () => ({
	gamesStore: {
		games: [],
	},
}));

vi.mock('#lib/utils/env.js', () => ({
	dev: true,
	browser: true,
}));

const MOCK_GAMES = [
	{ id: 2254, name: 'Hollow Knight', releaseYear: 2017, verified: true },
	{ id: 5289, name: 'Hollow Knight: Silksong', releaseYear: 2025, verified: true },
];

const MOCK_GRIDS_2254 = [
	{
		id: 101,
		url: 'https://cdn2.steamgriddb.com/grid/hk-1.png',
		thumb: 'https://cdn2.steamgriddb.com/thumb/hk-1.jpg',
		width: 600,
		height: 900,
		style: 'alternate',
		author: 'ArtistOne',
		upvotes: 42,
	},
	{
		id: 102,
		url: 'https://cdn2.steamgriddb.com/grid/hk-2.png',
		thumb: 'https://cdn2.steamgriddb.com/thumb/hk-2.jpg',
		width: 600,
		height: 900,
		style: 'no_logo',
		author: 'ArtistTwo',
		upvotes: 18,
	},
];

const MOCK_GRIDS_5289 = [
	{
		id: 201,
		url: 'https://cdn2.steamgriddb.com/grid/silksong-1.png',
		thumb: 'https://cdn2.steamgriddb.com/thumb/silksong-1.jpg',
		width: 600,
		height: 900,
		style: 'alternate',
		author: 'HornetFan',
		upvotes: 99,
	},
];

function createStandardFetchMock() {
	return vi.fn(async (input: RequestInfo | URL) => {
		const url = new URL(String(input), 'http://localhost');
		const action = url.searchParams.get('action');

		if (action === 'search') {
			return new Response(JSON.stringify({ games: MOCK_GAMES }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' },
			});
		}

		if (action === 'grids') {
			const gameId = url.searchParams.get('gameId');
			const grids = gameId === '5289' ? MOCK_GRIDS_5289 : MOCK_GRIDS_2254;
			return new Response(JSON.stringify({ grids, page: 0, hasMore: false }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' },
			});
		}

		return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
	});
}

describe('SteamGridDBPickerModal', () => {
	const originalFetch = globalThis.fetch;

	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		globalThis.fetch = originalFetch;
	});

	it('pre-fills search with initialQuery, searches automatically, and loads covers for top match', async () => {
		const fetchMock = createStandardFetchMock();
		globalThis.fetch = fetchMock as unknown as typeof fetch;
		const onSelect = vi.fn();
		const onClose = vi.fn();

		render(() => <SteamGridDBPickerModal initialQuery="Hollow Knight" onSelect={onSelect} onClose={onClose} />);
		flush();

		const searchInput = screen.getByLabelText(/search steamgriddb/i) as HTMLInputElement;
		expect(searchInput.value).toBe('Hollow Knight');

		await waitFor(() => {
			expect(screen.getByRole('button', { name: /Hollow Knight.*2017/i })).toBeInTheDocument();
			expect(screen.getByRole('button', { name: /Select cover.*ArtistOne/i })).toBeInTheDocument();
			expect(screen.getByRole('button', { name: /Select cover.*ArtistTwo/i })).toBeInTheDocument();
		});

		await fireEvent.click(screen.getByRole('button', { name: /Select cover.*ArtistTwo/i }));
		flush();

		expect(onSelect).toHaveBeenCalledWith('https://cdn2.steamgriddb.com/grid/hk-2.png');
		expect(onClose).toHaveBeenCalled();
	});

	it('switches games when clicking another matched game chip', async () => {
		const fetchMock = createStandardFetchMock();
		globalThis.fetch = fetchMock as unknown as typeof fetch;

		render(() => <SteamGridDBPickerModal initialQuery="Hollow Knight" onSelect={vi.fn()} onClose={vi.fn()} />);
		flush();

		await waitFor(() => {
			expect(screen.getByRole('button', { name: /Hollow Knight: Silksong/i })).toBeInTheDocument();
		});

		await fireEvent.click(screen.getByRole('button', { name: /Hollow Knight: Silksong/i }));
		flush();

		await waitFor(() => {
			expect(screen.getByRole('button', { name: /Select cover.*HornetFan/i })).toBeInTheDocument();
		});
	});

	it('shows API key setup hint and external SteamGridDB link when server returns MISSING_API_KEY', async () => {
		globalThis.fetch = vi.fn(
			async () =>
				new Response(JSON.stringify({ error: 'SteamGridDB API key is not configured.', code: 'MISSING_API_KEY' }), {
					status: 503,
					headers: { 'Content-Type': 'application/json' },
				})
		) as unknown as typeof fetch;

		render(() => <SteamGridDBPickerModal initialQuery="Hades" onSelect={vi.fn()} onClose={vi.fn()} />);
		flush();

		await waitFor(() => {
			expect(screen.getByText(/STEAMGRIDDB_API_KEY/i)).toBeInTheDocument();
		});

		const externalLink = screen.getByRole('link', { name: /open on steamgriddb/i }) as HTMLAnchorElement;
		expect(externalLink.href).toBe('https://www.steamgriddb.com/search/grids?term=Hades');
	});

	it('filters by style chip and appends paginated results with Load more', async () => {
		const requestedUrls: string[] = [];
		globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
			const rawUrl = String(input);
			requestedUrls.push(rawUrl);
			const url = new URL(rawUrl, 'http://localhost');
			const action = url.searchParams.get('action');

			if (action === 'search') {
				return new Response(JSON.stringify({ games: MOCK_GAMES }), {
					status: 200,
					headers: { 'Content-Type': 'application/json' },
				});
			}

			const page = url.searchParams.get('page');
			const style = url.searchParams.get('style');
			if (page === '1') {
				return new Response(
					JSON.stringify({
						grids: [
							{
								id: 103,
								url: 'https://cdn2.steamgriddb.com/grid/hk-3.png',
								thumb: 'https://cdn2.steamgriddb.com/thumb/hk-3.jpg',
								width: 600,
								height: 900,
								style: style || 'all',
								author: 'ArtistThree',
								upvotes: 10,
							},
						],
						page: 1,
						hasMore: false,
					}),
					{ status: 200, headers: { 'Content-Type': 'application/json' } }
				);
			}

			return new Response(
				JSON.stringify({
					grids: style === 'no_logo' ? [MOCK_GRIDS_2254[1]] : MOCK_GRIDS_2254,
					page: 0,
					hasMore: true,
				}),
				{ status: 200, headers: { 'Content-Type': 'application/json' } }
			);
		}) as unknown as typeof fetch;

		render(() => <SteamGridDBPickerModal initialQuery="Hollow Knight" onSelect={vi.fn()} onClose={vi.fn()} />);
		flush();

		await waitFor(() => {
			expect(screen.getByRole('button', { name: /load more covers/i })).toBeInTheDocument();
		});

		await fireEvent.click(screen.getByRole('button', { name: /load more covers/i }));
		flush();

		await waitFor(() => {
			expect(screen.getByRole('button', { name: /Select cover.*ArtistThree/i })).toBeInTheDocument();
		});

		await fireEvent.click(screen.getByRole('button', { name: /^No Logo$/i }));
		flush();

		await waitFor(() => {
			expect(requestedUrls.some((u) => u.includes('style=no_logo'))).toBe(true);
		});
	});
});

describe('GameEditorModal + SteamGridDB integration', () => {
	const originalFetch = globalThis.fetch;
	const existingGame: Game = {
		id: 'hollow-knight',
		title: 'Hollow Knight',
		mainTitle: 'Hollow Knight',
		subtitle: null,
		platform: 'PC',
		genre: 'Metroidvania',
		year: 2017,
		coOp: 'No',
		status: 'Completed',
		coverImage: 'covers/hollow-knight.webp',
		playtime: '40h 0m',
		finishedDate: '2024-01-10',
		ratingPresentation: 10,
		ratingStory: 9,
		ratingGameplay: 10,
		score: 19,
		tier: 'S - Masterpiece',
	};

	afterEach(() => {
		globalThis.fetch = originalFetch;
	});

	it('opens picker pre-filled with game title, selects cover URL, keeps Browse upload, and guards Escape', async () => {
		globalThis.fetch = createStandardFetchMock() as unknown as typeof fetch;
		const onClose = vi.fn();

		render(() => (
			<GameEditorModal mode="edit" initialGame={existingGame} allGames={[existingGame]} onClose={onClose} />
		));
		flush();

		// Both Browse (manual upload) and SteamGridDB buttons are present
		expect(screen.getByRole('button', { name: /^Browse$/i })).toBeInTheDocument();
		const sgdbButton = screen.getByRole('button', { name: /SteamGridDB/i });
		expect(sgdbButton).toBeInTheDocument();

		await fireEvent.click(sgdbButton);
		flush();

		// Pre-filled search input inside picker
		const searchInput = screen.getByLabelText(/search steamgriddb/i) as HTMLInputElement;
		expect(searchInput.value).toBe('Hollow Knight');

		// Pressing Escape while picker is open must NOT close GameEditorModal
		await fireEvent.keyDown(window, { key: 'Escape' });
		flush();
		expect(onClose).not.toHaveBeenCalled();

		// Wait for covers and pick one
		await waitFor(() => {
			expect(screen.getByRole('button', { name: /Select cover.*ArtistOne/i })).toBeInTheDocument();
		});
		await fireEvent.click(screen.getByRole('button', { name: /Select cover.*ArtistOne/i }));
		flush();

		// Selecting a cover must NOT dismiss the parent GameEditorModal
		expect(onClose).not.toHaveBeenCalled();

		// Cover URL input updated and preview points to the picked SteamGridDB cover
		const urlInput = screen.getByPlaceholderText(/paste image url/i) as HTMLInputElement;
		expect(urlInput.value).toBe('https://cdn2.steamgriddb.com/grid/hk-1.png');
		const previewImg = screen.getByAltText('Cover preview') as HTMLImageElement;
		expect(previewImg.src).toBe('https://cdn2.steamgriddb.com/grid/hk-1.png');
	});
});
