import { describe, expect, it, vi } from 'vitest';
import {
	buildSteamGridDBExternalSearchUrl,
	handleSteamGridDBRequest,
	normalizeSteamGridDBGames,
	normalizeSteamGridDBGrids,
} from '#lib/utils/steamgriddb.js';

describe('SteamGridDB utilities & proxy handler', () => {
	describe('buildSteamGridDBExternalSearchUrl', () => {
		it('builds a search URL with encoded query', () => {
			expect(buildSteamGridDBExternalSearchUrl('Hollow Knight: Silksong')).toBe(
				'https://www.steamgriddb.com/search/grids?term=Hollow%20Knight%3A%20Silksong'
			);
		});

		it('falls back to SteamGridDB home when query is blank', () => {
			expect(buildSteamGridDBExternalSearchUrl('   ')).toBe('https://www.steamgriddb.com/');
		});
	});

	describe('normalizeSteamGridDBGames', () => {
		it('normalizes valid game entries and converts unix release_date to UTC year', () => {
			const games = normalizeSteamGridDBGames([
				{ id: 2254, name: 'Hollow Knight', release_date: 1487980800, verified: true },
				{ id: 9999, name: 'No Release Date', verified: false },
				{ id: 'bad', name: 'Invalid ID' },
				null,
			]);

			expect(games).toEqual([
				{ id: 2254, name: 'Hollow Knight', releaseYear: 2017, verified: true },
				{ id: 9999, name: 'No Release Date', releaseYear: null, verified: false },
			]);
		});
	});

	describe('normalizeSteamGridDBGrids', () => {
		it('keeps valid http/https grid items and normalizes metadata', () => {
			const grids = normalizeSteamGridDBGrids([
				{
					id: 101,
					url: 'https://cdn2.steamgriddb.com/grid/abc.png',
					thumb: 'https://cdn2.steamgriddb.com/thumb/abc.jpg',
					width: 600,
					height: 900,
					style: 'alternate',
					upvotes: 14,
					author: { name: 'ArtistA' },
				},
				{
					id: 102,
					url: 'javascript:alert(1)',
					thumb: 'https://cdn2.steamgriddb.com/thumb/bad.jpg',
					width: 600,
					height: 900,
				},
			]);

			expect(grids).toEqual([
				{
					id: 101,
					url: 'https://cdn2.steamgriddb.com/grid/abc.png',
					thumb: 'https://cdn2.steamgriddb.com/thumb/abc.jpg',
					width: 600,
					height: 900,
					style: 'alternate',
					author: 'ArtistA',
					upvotes: 14,
				},
			]);
		});
	});

	describe('handleSteamGridDBRequest', () => {
		it('returns 503 with MISSING_API_KEY when apiKey is missing', async () => {
			const result = await handleSteamGridDBRequest({
				searchParams: new URLSearchParams('action=search&q=Hades'),
				apiKey: undefined,
			});

			expect(result.status).toBe(503);
			expect(result.body).toMatchObject({
				code: 'MISSING_API_KEY',
			});
		});

		it('rejects unknown actions and invalid parameters', async () => {
			const badAction = await handleSteamGridDBRequest({
				searchParams: new URLSearchParams('action=heroes&gameId=1'),
				apiKey: 'secret-key',
			});
			expect(badAction.status).toBe(400);

			const emptyQuery = await handleSteamGridDBRequest({
				searchParams: new URLSearchParams('action=search&q=   '),
				apiKey: 'secret-key',
			});
			expect(emptyQuery.status).toBe(400);

			const badGameId = await handleSteamGridDBRequest({
				searchParams: new URLSearchParams('action=grids&gameId=123/../456'),
				apiKey: 'secret-key',
			});
			expect(badGameId.status).toBe(400);

			const badStyle = await handleSteamGridDBRequest({
				searchParams: new URLSearchParams('action=grids&gameId=2254&style=evil'),
				apiKey: 'secret-key',
			});
			expect(badStyle.status).toBe(400);
		});

		it('proxies game autocomplete search with Bearer header', async () => {
			const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
				expect(String(input)).toBe('https://www.steamgriddb.com/api/v2/search/autocomplete/Hollow%20Knight');
				const headers = new Headers(init?.headers);
				expect(headers.get('Authorization')).toBe('Bearer test-api-key');
				return new Response(
					JSON.stringify({
						success: true,
						data: [{ id: 2254, name: 'Hollow Knight', release_date: 1487980800, verified: true }],
					}),
					{ status: 200, headers: { 'Content-Type': 'application/json' } }
				);
			}) as unknown as typeof fetch;

			const result = await handleSteamGridDBRequest({
				searchParams: new URLSearchParams('action=search&q=Hollow Knight'),
				apiKey: 'test-api-key',
				fetchImpl,
			});

			expect(result.status).toBe(200);
			expect(result.body).toEqual({
				games: [{ id: 2254, name: 'Hollow Knight', releaseYear: 2017, verified: true }],
			});
		});

		it('proxies 600x900 static grids and forwards optional style filter', async () => {
			const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
				const url = new URL(String(input));
				expect(url.pathname).toBe('/api/v2/grids/game/2254');
				expect(url.searchParams.get('dimensions')).toBe('600x900');
				expect(url.searchParams.get('types')).toBe('static');
				expect(url.searchParams.get('mimes')).toBe('image/png,image/jpeg');
				expect(url.searchParams.get('nsfw')).toBe('false');
				expect(url.searchParams.get('humor')).toBe('false');
				expect(url.searchParams.get('styles')).toBe('no_logo');
				expect(url.searchParams.get('page')).toBe('1');

				return new Response(
					JSON.stringify({
						success: true,
						data: [
							{
								id: 55,
								url: 'https://cdn2.steamgriddb.com/grid/55.png',
								thumb: 'https://cdn2.steamgriddb.com/thumb/55.jpg',
								width: 600,
								height: 900,
								style: 'no_logo',
								upvotes: 8,
								author: { name: 'Creator' },
							},
						],
					}),
					{ status: 200, headers: { 'Content-Type': 'application/json' } }
				);
			}) as unknown as typeof fetch;

			const result = await handleSteamGridDBRequest({
				searchParams: new URLSearchParams('action=grids&gameId=2254&page=1&style=no_logo'),
				apiKey: 'test-api-key',
				fetchImpl,
			});

			expect(result.status).toBe(200);
			expect(result.body).toEqual({
				grids: [
					{
						id: 55,
						url: 'https://cdn2.steamgriddb.com/grid/55.png',
						thumb: 'https://cdn2.steamgriddb.com/thumb/55.jpg',
						width: 600,
						height: 900,
						style: 'no_logo',
						author: 'Creator',
						upvotes: 8,
					},
				],
				page: 1,
				hasMore: false,
			});
		});

		it('falls back to broader vertical dimensions on page 0 when 600x900 returns empty', async () => {
			let callCount = 0;
			const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
				callCount += 1;
				const url = new URL(String(input));
				if (callCount === 1) {
					expect(url.searchParams.get('dimensions')).toBe('600x900');
					return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
				}
				expect(url.searchParams.get('dimensions')).toBe('600x900,660x930,342x482');
				return new Response(
					JSON.stringify({
						success: true,
						data: [
							{
								id: 77,
								url: 'https://cdn2.steamgriddb.com/grid/77.png',
								thumb: 'https://cdn2.steamgriddb.com/thumb/77.jpg',
								width: 660,
								height: 930,
								style: 'alternate',
								upvotes: 3,
							},
						],
					}),
					{ status: 200 }
				);
			}) as unknown as typeof fetch;

			const result = await handleSteamGridDBRequest({
				searchParams: new URLSearchParams('action=grids&gameId=2254&page=0'),
				apiKey: 'test-api-key',
				fetchImpl,
			});

			expect(callCount).toBe(2);
			expect(result.status).toBe(200);
			expect((result.body.grids as unknown[]).length).toBe(1);
		});

		it('marks hasMore true when SteamGridDB returns a full page of 50 items', async () => {
			const fiftyGrids = Array.from({ length: 50 }, (_, index) => ({
				id: index + 1,
				url: `https://cdn2.steamgriddb.com/grid/${index + 1}.png`,
				thumb: `https://cdn2.steamgriddb.com/thumb/${index + 1}.jpg`,
				width: 600,
				height: 900,
				style: 'alternate',
				upvotes: 1,
			}));
			const fetchImpl = vi.fn(
				async () => new Response(JSON.stringify({ success: true, data: fiftyGrids }))
			) as unknown as typeof fetch;

			const result = await handleSteamGridDBRequest({
				searchParams: new URLSearchParams('action=grids&gameId=2254&page=0'),
				apiKey: 'test-api-key',
				fetchImpl,
			});

			expect(result.status).toBe(200);
			expect(result.body.hasMore).toBe(true);
		});

		it('handles upstream 401/500 cleanly without exposing the API key', async () => {
			const fetchImpl = vi.fn(async () => new Response('Unauthorized', { status: 401 })) as unknown as typeof fetch;

			const result = await handleSteamGridDBRequest({
				searchParams: new URLSearchParams('action=search&q=Hades'),
				apiKey: 'super-secret-value',
				fetchImpl,
			});

			expect(result.status).toBe(502);
			expect(JSON.stringify(result.body)).not.toContain('super-secret-value');
		});
	});
});
